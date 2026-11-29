/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Tests for Real Market Data Aggregation, TSETMC Split/Dividend Adjustment,
 * Window Slicing, and Dynamic Chart Price Precision.
 */

import { describe, it, expect } from 'vitest';
import {
  adjustTseDividendSplits,
  aggregateDailyToWeekly,
  aggregateDailyToMonthly,
  aggregateHourlyTo4H,
  sliceWindowWithPadding,
  type TseDailyRow
} from '../src/engine/marketAggregation';
import {
  getPriceFormatForCandles,
  toHeikinAshi,
  formatScalePrice,
  computeResponsiveChartMetrics
} from '../src/engine/chartToolsEngine';
import { normalizeElliottCandles } from '../src/data/marketDataService';
import type { Candle } from '../src/types/elliott';

describe('TSETMC Split/Dividend Backward Adjustment & OHLC Aggregation', () => {
  it('adjusts pre-split TSETMC candles cleanly using priceYesterday jumps > 8%', () => {
    const rawRowsNewestFirst: TseDailyRow[] = [
      // Post capital-increase (10x share dilution on 20240327)
      { dEven: 20240328, priceFirst: 540, priceMax: 555, priceMin: 530, pClosing: 545, priceYesterday: 537, qTotTran5J: 12000000 },
      { dEven: 20240327, priceFirst: 480, priceMax: 540, priceMin: 472, pClosing: 537, priceYesterday: 472, qTotTran5J: 15000000 },
      // Pre capital-increase (unadjusted closes around 4450 Rial)
      { dEven: 20240326, priceFirst: 4400, priceMax: 4510, priceMin: 4380, pClosing: 4452, priceYesterday: 4410, qTotTran5J: 1000000 },
      { dEven: 20240325, priceFirst: 4350, priceMax: 4460, priceMin: 4320, pClosing: 4410, priceYesterday: 4350, qTotTran5J: 900000 }
    ];

    const adjusted = adjustTseDividendSplits(rawRowsNewestFirst);
    expect(adjusted).toHaveLength(4);
    // Chronological ascending order
    expect(adjusted[0].timestamp).toBeLessThan(adjusted[1].timestamp);
    expect(adjusted[2].timestamp).toBeLessThan(adjusted[3].timestamp);

    // Latest post-split bars keep exact exchange prices
    expect(adjusted[2].close).toBe(537);
    expect(adjusted[3].close).toBe(545);

    // Pre-split close on 20240326 adjusted to match 20240327 priceYesterday (472)
    expect(adjusted[1].close).toBeCloseTo(472, 1);
    // Ratio preserved between 20240325 and 20240326
    expect(adjusted[0].close).toBeCloseTo(4410 * (472 / 4452), 1);

    // Every candle maintains valid OHLC envelope
    for (const c of adjusted) {
      expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
      expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
    }
  });

  it('groups Tehran trading days (Saturday -> Wednesday) into authentic weekly OHLCV candles', () => {
    // 2024-05-11 is Saturday, 2024-05-12 Sun, 2024-05-15 Wed; 2024-05-18 is next Saturday
    const daily: Candle[] = [
      { time: 'sat1', timestamp: Date.UTC(2024, 4, 11, 9), open: 1000, high: 1050, low: 980, close: 1020, volume: 100 },
      { time: 'sun1', timestamp: Date.UTC(2024, 4, 12, 9), open: 1020, high: 1120, low: 1010, close: 1090, volume: 200 },
      { time: 'wed1', timestamp: Date.UTC(2024, 4, 15, 9), open: 1090, high: 1100, low: 950, close: 1060, volume: 300 },
      { time: 'sat2', timestamp: Date.UTC(2024, 4, 18, 9), open: 1065, high: 1200, low: 1060, close: 1180, volume: 400 }
    ];

    const weekly = aggregateDailyToWeekly(daily, true);
    expect(weekly).toHaveLength(2);
    expect(weekly[0]).toMatchObject({ open: 1000, high: 1120, low: 950, close: 1060, volume: 600 });
    expect(weekly[1]).toMatchObject({ open: 1065, high: 1200, low: 1060, close: 1180, volume: 400 });
  });

  it('aggregates hourly Yahoo candles into exact 4H OHLCV bars & slices historical windows cleanly', () => {
    const baseTs = Date.UTC(2025, 0, 10, 0, 0, 0);
    const hourly: Candle[] = Array.from({ length: 8 }, (_, i) => ({
      time: `h${i}`,
      timestamp: baseTs + i * 3600_000,
      open: 2600 + i,
      high: 2610 + i * 2,
      low: 2595 + i,
      close: 2605 + i,
      volume: 1000 + i * 10
    }));

    const fourH = aggregateHourlyTo4H(hourly);
    expect(fourH).toHaveLength(2);
    expect(fourH[0].open).toBe(2600);
    expect(fourH[0].close).toBe(2608);
    expect(fourH[0].high).toBe(2616);
    expect(fourH[0].low).toBe(2595);

    const sliced = sliceWindowWithPadding(hourly, baseTs + 3 * 3600_000, baseTs + 5 * 3600_000, 1, 1);
    expect(sliced.length).toBeGreaterThanOrEqual(4);
    expect(sliced[0].timestamp).toBeLessThanOrEqual(baseTs + 3 * 3600_000);
    expect(sliced[sliced.length - 1].timestamp).toBeGreaterThanOrEqual(baseTs + 5 * 3600_000);
  });

  it('groups Jalali solar months cleanly when useJalaliMonth is enabled', () => {
    // 2024-03-20 = 1403-01-01 (Farvardin 1), 2024-04-18 = 1403-01-30, 2024-04-20 = 1403-02-01 (Ordibehesht 1)
    const daily: Candle[] = [
      { time: 'd1', timestamp: Date.UTC(2024, 2, 20, 9), open: 500, high: 520, low: 490, close: 510, volume: 10 },
      { time: 'd2', timestamp: Date.UTC(2024, 3, 18, 9), open: 510, high: 560, low: 505, close: 550, volume: 20 },
      { time: 'd3', timestamp: Date.UTC(2024, 3, 20, 9), open: 550, high: 600, low: 540, close: 590, volume: 30 }
    ];
    const monthly = aggregateDailyToMonthly(daily, true);
    expect(monthly).toHaveLength(2);
    expect(monthly[0]).toMatchObject({ open: 500, high: 560, low: 490, close: 550, volume: 30 });
    expect(monthly[1]).toMatchObject({ open: 550, high: 600, low: 540, close: 590, volume: 30 });
  });
});

describe('Dynamic Chart Price Precision & Heikin-Ashi Accuracy', () => {
  it('assigns proper decimal precision for Forex, Micro Crypto, Gold/BTC, and TSE Rials', () => {
    const eurCandles: Candle[] = [
      { time: '1', timestamp: 1000, open: 1.0521, high: 1.0568, low: 1.0512, close: 1.0542, volume: 100 }
    ];
    expect(getPriceFormatForCandles(eurCandles, 'EUR/USD')).toEqual({ precision: 4, minMove: 0.0001 });

    const haEur = toHeikinAshi(eurCandles);
    expect(haEur[0].close).toBeCloseTo(1.0536, 4);
    expect(formatScalePrice(1.0542, 'LINEAR')).toBe('1.0542');

    const tseCandles: Candle[] = [
      { time: '1', timestamp: 1000, open: 13400, high: 13520, low: 13350, close: 13470, volume: 50000 }
    ];
    expect(getPriceFormatForCandles(tseCandles, 'شپنا (TSE)')).toEqual({ precision: 0, minMove: 1 });
    expect(formatScalePrice(13470, 'LINEAR')).toBe('13,470');

    const goldCandles: Candle[] = [
      { time: '1', timestamp: 1000, open: 3655.2, high: 3672.8, low: 3650.1, close: 3668.5, volume: 2000 }
    ];
    expect(getPriceFormatForCandles(goldCandles, 'XAU/USD')).toEqual({ precision: 2, minMove: 0.01 });
    expect(formatScalePrice(3668.5, 'LINEAR')).toBe('3,668.5');
  });
});

describe('Elliott-Standard Candle Normalization & Bad-Tick Protection', () => {
  it('filters corrupt rows, sorts timestamps, merges duplicates, and repairs OHLC envelopes', () => {
    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
    const raw: Candle[] = [
      { time: 'c2', timestamp: t0 + 3600_000, open: 102, high: 101, low: 105, close: 104, volume: 500 },
      { time: 'bad-zero', timestamp: t0 + 7200_000, open: 0, high: 100, low: 0, close: 99, volume: 100 },
      { time: 'c1a', timestamp: Math.floor(t0 / 1000), open: 100, high: 103, low: 98, close: 101, volume: 250 },
      { time: 'c1b', timestamp: t0, open: 101, high: 104, low: 99, close: 102, volume: 350 }
    ];

    const normalized = normalizeElliottCandles(raw, { timeframe: '1H', assetSymbol: 'BTCUSDT' });
    expect(normalized).toHaveLength(2);
    expect(normalized[0].timestamp).toBe(t0);
    expect(normalized[0].open).toBe(100);
    expect(normalized[0].high).toBe(104);
    expect(normalized[0].low).toBe(98);
    expect(normalized[0].close).toBe(102);
    expect(normalized[0].volume).toBe(600);

    expect(normalized[1].timestamp).toBe(t0 + 3600_000);
    expect(normalized[1].high).toBe(105);
    expect(normalized[1].low).toBe(101);
  });

  it('neutralizes isolated artificial flash-wicks & bad-tick bars while keeping real Elliott impulses intact', () => {
    const t0 = Date.UTC(2026, 1, 1, 0, 0, 0);
    const baseSeries: Candle[] = Array.from({ length: 12 }, (_, i) => {
      const base = 100 + i * 2.5; // steady Wave 3 rally
      return {
        time: `b${i}`,
        timestamp: t0 + i * 86400_000,
        open: base,
        high: base + 1.8,
        low: base - 1.2,
        close: base + 1.4,
        volume: 1000
      };
    });

    // Inject an artificial bad-tick upper flash wick at index 4 (spiking to 240 while neighbors are ~112)
    baseSeries[4].high = 240;
    // Inject an artificial bad-tick lower flash wick at index 8 (dropping to 25 while neighbors are ~120)
    baseSeries[8].low = 25;

    const cleaned = normalizeElliottCandles(baseSeries, { timeframe: '1D', assetSymbol: 'ETHUSDT' });
    expect(cleaned).toHaveLength(12);
    // Artificial extremes clamped well below 130 / above 110
    expect(cleaned[4].high).toBeLessThan(125);
    expect(cleaned[8].low).toBeGreaterThan(108);
    // Authentic Wave 3 rally progression preserved (close rises cleanly from bar 0 to bar 11)
    expect(cleaned[11].close).toBeGreaterThan(cleaned[0].close + 25);
    expect(cleaned[5].close).toBeCloseTo(baseSeries[5].close, 2);
  });
});

describe('Responsive Chart Scaling & Aspect Ratio Metrics', () => {
  it('scales padding, grid density, vertices, and corridor bounds cleanly across mobile, tablet, and desktop', () => {
    const mobile = computeResponsiveChartMetrics(360, 260, { showVolume: true, showRSI: true });
    expect(mobile.tier).toBe('MOBILE');
    expect(mobile.isCompact).toBe(true);
    expect(mobile.isShort).toBe(true);
    expect(mobile.aspectRatio).toBeCloseTo(360 / 260, 2);
    expect(mobile.gridSteps).toBeLessThanOrEqual(4);
    expect(mobile.xAxisMaxTicks).toBe(3);
    expect(mobile.minPrzWidth).toBeLessThan(mobile.usableWidth);
    expect(mobile.minCorridorWidth).toBeLessThan(mobile.usableWidth);
    expect(mobile.tooltipMaxWidth).toBeLessThan(mobile.usableWidth);

    const tablet = computeResponsiveChartMetrics(768, 460, { showVolume: true });
    expect(tablet.tier).toBe('TABLET');
    expect(tablet.isTablet).toBe(true);
    expect(tablet.gridSteps).toBeGreaterThanOrEqual(5);
    expect(tablet.vertexBadgeW).toBeGreaterThan(mobile.vertexBadgeW);

    const desktop = computeResponsiveChartMetrics(1280, 720, { showVolume: true });
    expect(desktop.tier).toBe('DESKTOP');
    expect(desktop.gridSteps).toBe(6);
    expect(desktop.xAxisMaxTicks).toBe(6);
  });
});

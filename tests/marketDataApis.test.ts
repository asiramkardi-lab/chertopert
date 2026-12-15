/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Tests for TSETMC (ClosingInfo merge, Index B2 history, split-adjustment)
 * and Forex / Yahoo Finance (`yf`) normalization & decimal precision.
 */

import { describe, it, expect } from 'vitest';
import {
  adjustTseDividendSplits,
  convertTseIndexHistoryToCandles,
  isForexSymbolOrPair,
  mergeTseDailyWithClosingInfo,
  normalizeForexOrGlobalQuery
} from '../src/engine/marketAggregation';
import { getPriceFormatForCandles } from '../src/engine/chartToolsEngine';
import { normalizeElliottCandles } from '../src/data/marketDataService';
import { SUPPORTED_ASSETS, generateAllTimeframesForAsset } from '../src/data/sampleMarketData';
import { FractalEngine } from '../src/engine/fractalEngine';
import {
  CURATED_MARKET_CATALOG,
  getMarketHubForType,
  getMarketHubMeta
} from '../src/components/MarketSymbolSelector';

describe('TSETMC & Forex (yf) Market Data Pipelines', () => {
  it('merges live ClosingPriceInfo into GetClosingPriceDailyList before split adjustment', () => {
    const daily = [
      {
        dEven: 20261201,
        priceFirst: 13000,
        priceMax: 13400,
        priceMin: 12900,
        pClosing: 13230,
        priceYesterday: 13000,
        qTotTran5J: 120000
      },
      {
        dEven: 20261202,
        priceFirst: 13360,
        priceMax: 13620,
        priceMin: 13310,
        pClosing: 13610,
        priceYesterday: 13230,
        qTotTran5J: 476814284
      }
    ];

    const merged = mergeTseDailyWithClosingInfo(daily, {
      dEven: 20261205,
      priceFirst: 14010,
      priceMax: 14010,
      priceMin: 13850,
      pClosing: 14010,
      pDrCotVal: 14010,
      priceYesterday: 13610,
      qTotTran5J: 524593600
    });

    expect(merged.length).toBe(3);
    const candles = adjustTseDividendSplits(merged);
    expect(candles.length).toBe(3);
    expect(candles[2].close).toBe(14010);
    expect(candles[2].low).toBe(13850);
  });

  it('converts TSETMC GetIndexB2History rows into chronological OHLC candles', () => {
    const candles = convertTseIndexHistoryToCandles([
      {
        dEven: 20261202,
        xNivInuClMresIbs: 9390582.3,
        xNivInuPbMresIbs: 9310170,
        xNivInuPhMresIbs: 9390580
      },
      {
        dEven: 20261201,
        xNivInuClMresIbs: 9310170,
        xNivInuPbMresIbs: 9250000,
        xNivInuPhMresIbs: 9325000
      }
    ]);

    expect(candles.length).toBe(2);
    expect(candles[0].timestamp).toBeLessThan(candles[1].timestamp);
    expect(candles[1].open).toBe(9310170);
    expect(candles[1].close).toBe(9390582.3);
    expect(candles[1].high).toBeGreaterThanOrEqual(candles[1].close);
  });

  it('normalizes Forex & global queries (EUR/USD, GBPUSD, USDJPY=X, XAU/USD, DXY)', () => {
    const eur = normalizeForexOrGlobalQuery('EUR/USD');
    expect(eur?.assetId).toBe('EURUSD');
    expect(eur?.yahooSymbol).toBe('EURUSD=X');
    expect(eur?.marketType).toBe('FOREX');

    const gbp = normalizeForexOrGlobalQuery('gbpusd');
    expect(gbp?.assetId).toBe('YAHOO_GBPUSD=X');
    expect(gbp?.yahooSymbol).toBe('GBPUSD=X');
    expect(gbp?.pairSymbol).toBe('GBP/USD');
    expect(gbp?.marketType).toBe('FOREX');

    const jpy = normalizeForexOrGlobalQuery('USDJPY=X');
    expect(jpy?.yahooSymbol).toBe('USDJPY=X');
    expect(jpy?.marketType).toBe('FOREX');

    const gold = normalizeForexOrGlobalQuery('XAU/USD');
    expect(gold?.assetId).toBe('XAUUSD');
    expect(gold?.yahooSymbol).toBe('GC=F');
    expect(gold?.marketType).toBe('COMMODITY');

    expect(isForexSymbolOrPair('EURUSD=X')).toBe(true);
    expect(isForexSymbolOrPair('EUR/USD')).toBe(true);
    expect(isForexSymbolOrPair('BTCUSDT')).toBe(false);
  });

  it('preserves 4-decimal Forex pip precision and 3-decimal JPY precision during normalization', () => {
    const fxCandles = [
      { time: '1', timestamp: 1700000000000, open: 1.0812, high: 1.0859, low: 1.0792, close: 1.0814, volume: 0 },
      { time: '2', timestamp: 1700086400000, open: 1.0814, high: 1.0864, low: 1.0801, close: 1.085, volume: 0 }
    ];
    const fmt = getPriceFormatForCandles(fxCandles, 'EUR/USD');
    expect(fmt.precision).toBe(4);
    expect(fmt.minMove).toBe(0.0001);

    const normalizedFx = normalizeElliottCandles(fxCandles, {
      timeframe: '1D',
      assetSymbol: 'EUR/USD',
      marketType: 'FOREX'
    });
    expect(normalizedFx[0].open).toBe(1.0812);
    expect(normalizedFx[1].close).toBe(1.085);

    const jpyFmt = getPriceFormatForCandles(
      [{ time: '1', timestamp: 1700000000000, open: 150.123, high: 150.567, low: 149.891, close: 150.253, volume: 0 }],
      'USD/JPY'
    );
    expect(jpyFmt.precision).toBe(3);
  });

  it('includes FOREX (EURUSD) & TSE Index (TSE_TEDPIX) presets and handles FOREX boundary evaluation', () => {
    const eurusd = SUPPORTED_ASSETS.find(a => a.id === 'EURUSD');
    const tedpix = SUPPORTED_ASSETS.find(a => a.id === 'TSE_TEDPIX');
    expect(eurusd?.marketType).toBe('FOREX');
    expect(tedpix?.marketType).toBe('TSE_IRAN');

    const fxData = generateAllTimeframesForAsset('EURUSD', ['1M', '1W', '1D', '4H', '1H', '15M']);
    const report = FractalEngine.evaluateTimeframeBoundaries('FOREX', ['1M', '1W', '1D', '4H', '1H', '15M'], fxData);
    expect(report.evaluations['15M'].isEligibleForCounting).toBe(true);
    expect(report.evaluations['1D'].candleCount).toBeGreaterThanOrEqual(60);
    expect(fxData['1D'][0].close).toBeLessThan(2);
    expect(fxData['1D'][0].close).toBeGreaterThan(0.8);
  });

  it('provides distinct curated symbol directories for TSE_IRAN, FOREX, CRYPTO, and COMMODITY hubs', () => {
    const tseItems = CURATED_MARKET_CATALOG.filter(a => getMarketHubForType(a.marketType) === 'TSE_IRAN');
    const fxItems = CURATED_MARKET_CATALOG.filter(a => getMarketHubForType(a.marketType) === 'FOREX');
    const cryptoItems = CURATED_MARKET_CATALOG.filter(a => getMarketHubForType(a.marketType) === 'CRYPTO');
    const commodityItems = CURATED_MARKET_CATALOG.filter(a => getMarketHubForType(a.marketType) === 'COMMODITY');
    expect(tseItems.some(a => a.id === 'TSE_SHAPNA')).toBe(true);
    expect(tseItems.some(a => a.symbol === 'فولاد')).toBe(true);
    expect(fxItems.some(a => a.id === 'EURUSD')).toBe(true);
    expect(fxItems.some(a => a.id === 'YAHOO_GBPUSD=X')).toBe(true);
    expect(cryptoItems.some(a => a.id === 'BTCUSDT')).toBe(true);
    expect(cryptoItems.some(a => a.id === 'ETHUSDT')).toBe(true);
    expect(commodityItems.some(a => a.id === 'XAUUSD')).toBe(true);
    expect(getMarketHubMeta('TSE_IRAN').labelFa).toBe('بورس ایران');
    expect(getMarketHubMeta('FOREX').labelFa).toBe('فارکس');
    expect(getMarketHubMeta('CRYPTO').labelFa).toBe('کریپتو');
    expect(getMarketHubMeta('COMMODITY').labelFa).toBe('طلا و جهانی');
  });
});

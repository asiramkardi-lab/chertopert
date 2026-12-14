/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Pivot and Swing Detection Engine with ATR Adaptive Sensitivity,
 * Minimum 3-Candle qualification, and Shadow exception under trend pressure.
 */

import { Candle, WaveVertex } from '../types/elliott';

export interface PivotPoint {
  index: number;
  timestamp: number;
  price: number;
  type: 'HIGH' | 'LOW';
  consecutiveCandles: number;
  isShadowException: boolean;
  strength: number; // 0 to 100
}

export const TIMEFRAME_PIVOT_WINDOWS: Record<string, number> = {
  '1M': 3,
  MONTHLY: 3,
  '1W': 4,
  WEEKLY: 4,
  '1D': 5,
  DAILY: 5,
  '4H': 6,
  '1H': 8,
  '15M': 10
};

/**
 * Step 3.2: Adaptive pivot detection window size per timeframe.
 */
export function getPivotWindowForTimeframe(timeframe: string): number {
  const key = (timeframe || '1D').trim().toUpperCase();
  return TIMEFRAME_PIVOT_WINDOWS[key] ?? 5;
}

export class PivotDetector {
  /**
   * Calculate Average True Range (ATR) to calibrate swing threshold
   */
  public static calculateATR(candles: Candle[], period: number = 14): number[] {
    const atr: number[] = [];
    if (candles.length === 0) return atr;

    let trSum = 0;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      let tr = c.high - c.low;
      if (i > 0) {
        const prevClose = candles[i - 1].close;
        const hl = c.high - c.low;
        const hc = Math.abs(c.high - prevClose);
        const lc = Math.abs(c.low - prevClose);
        tr = Math.max(hl, hc, lc);
      }

      if (i < period) {
        trSum += tr;
        atr.push(trSum / (i + 1));
      } else {
        const currentAtr = (atr[i - 1] * (period - 1) + tr) / period;
        atr.push(currentAtr);
      }
    }
    return atr;
  }

  /**
   * Detect pivots with minimum 3-candle qualification rule
   * and Shadow exception in case of strong trend pressure.
   */
  public static detectPivots(
    candles: Candle[],
    leftBars: number = 3,
    rightBars: number = 3,
    adaptiveAtrMult: number = 1.0
  ): PivotPoint[] {
    const pivots: PivotPoint[] = [];
    if (candles.length < 3) return pivots;

    const requestedLeft = Math.max(1, Math.round(leftBars));
    const requestedRight = Math.max(1, Math.round(rightBars));
    const maxSafeWindow = Math.max(1, Math.floor((candles.length - 1) / 2));
    const effLeft =
      candles.length >= requestedLeft + requestedRight + 1
        ? requestedLeft
        : Math.max(1, Math.min(requestedLeft, maxSafeWindow));
    const effRight =
      candles.length >= requestedLeft + requestedRight + 1
        ? requestedRight
        : Math.max(1, Math.min(requestedRight, Math.max(1, candles.length - 1 - effLeft)));

    if (candles.length < effLeft + effRight + 1) return pivots;

    const atr = this.calculateATR(candles, 14);
    const enforceProminence = adaptiveAtrMult > 0.25;

    for (let i = effLeft; i < candles.length - effRight; i++) {
      const current = candles[i];
      const localAtr = atr[i] || Math.max(current.high - current.low, current.high * 0.005);
      const threshold = localAtr * adaptiveAtrMult;

      // Check Swing High (plateau-safe: strictly greater than right, >= left -> emits exactly one peak on flat tops)
      let isHigh = true;
      let windowMinLow = current.low;
      let windowMaxHigh = current.high;
      for (let j = i - effLeft; j <= i + effRight; j++) {
        if (candles[j].low < windowMinLow) windowMinLow = candles[j].low;
        if (candles[j].high > windowMaxHigh) windowMaxHigh = candles[j].high;
        if (j < i && candles[j].high >= current.high) {
          isHigh = false;
        } else if (j > i && candles[j].high > current.high) {
          isHigh = false;
        }
      }

      // Check Swing Low (plateau-safe: emits exactly one trough on flat bottoms)
      let isLow = true;
      for (let j = i - effLeft; j <= i + effRight; j++) {
        if (j < i && candles[j].low <= current.low) {
          isLow = false;
          break;
        } else if (j > i && candles[j].low < current.low) {
          isLow = false;
          break;
        }
      }

      // Enforce ATR prominence filter against micro-noise wicks on low timeframes (15M / 1H)
      if (isHigh && enforceProminence) {
        const highProminence = current.high - windowMinLow;
        if (highProminence < threshold * 0.55) {
          isHigh = false;
        }
      }
      if (isLow && enforceProminence) {
        const lowProminence = windowMaxHigh - current.low;
        if (lowProminence < threshold * 0.55) {
          isLow = false;
        }
      }

      // If an outside bar qualifies as both high and low, choose the stronger directional extreme
      if (isHigh && isLow) {
        if (current.high - windowMinLow >= windowMaxHigh - current.low) {
          isLow = false;
        } else {
          isHigh = false;
        }
      }

      if (isHigh) {
        // Count consecutive bullish candles leading to high (Bahari C11 minimum 3-candle qualification)
        let consecutiveBullish = 0;
        for (let k = i; k >= Math.max(0, i - 6); k--) {
          if (k === i && candles[k].close < candles[k].open) continue;
          if (candles[k].close >= candles[k].open) {
            consecutiveBullish++;
          } else {
            break;
          }
        }

        // Bahari C11 Shadow exception: strong momentum candle with elongated rejection shadow
        const body = Math.max(1e-8, Math.abs(current.close - current.open));
        const fullRange = Math.max(1e-8, current.high - current.low);
        const upperShadow = Math.max(0, current.high - Math.max(current.close, current.open));
        const isShadowException =
          (upperShadow >= body * 1.8 && fullRange >= localAtr * 1.25) ||
          (upperShadow > body * 2 && consecutiveBullish >= 2);
        const prominenceRatio = (current.high - windowMinLow) / Math.max(1e-8, localAtr);

        pivots.push({
          index: i,
          timestamp: current.timestamp,
          price: current.high,
          type: 'HIGH',
          consecutiveCandles: consecutiveBullish,
          isShadowException,
          strength: Math.min(
            100,
            Math.round(
              45 +
                Math.min(30, consecutiveBullish * 10) +
                Math.min(25, prominenceRatio * 8) +
                (isShadowException ? 5 : 0)
            )
          )
        });
      } else if (isLow) {
        let consecutiveBearish = 0;
        for (let k = i; k >= Math.max(0, i - 6); k--) {
          if (k === i && candles[k].close > candles[k].open) continue;
          if (candles[k].close <= candles[k].open) {
            consecutiveBearish++;
          } else {
            break;
          }
        }

        const body = Math.max(1e-8, Math.abs(current.close - current.open));
        const fullRange = Math.max(1e-8, current.high - current.low);
        const lowerShadow = Math.max(0, Math.min(current.close, current.open) - current.low);
        const isShadowException =
          (lowerShadow >= body * 1.8 && fullRange >= localAtr * 1.25) ||
          (lowerShadow > body * 2 && consecutiveBearish >= 2);
        const prominenceRatio = (windowMaxHigh - current.low) / Math.max(1e-8, localAtr);

        pivots.push({
          index: i,
          timestamp: current.timestamp,
          price: current.low,
          type: 'LOW',
          consecutiveCandles: consecutiveBearish,
          isShadowException,
          strength: Math.min(
            100,
            Math.round(
              45 +
                Math.min(30, consecutiveBearish * 10) +
                Math.min(25, prominenceRatio * 8) +
                (isShadowException ? 5 : 0)
            )
          )
        });
      }
    }

    return pivots;
  }

  /**
   * Find Absolute Bottom (کف مطلق) in chart data
   * and find Valid Low (کف معتبر) which starts after a full 8-wave cycle or validated impulse
   */
  public static findAbsoluteAndValidLows(candles: Candle[]): { absoluteBottom: WaveVertex; validLow?: WaveVertex } {
    if (candles.length === 0) {
      return {
        absoluteBottom: { label: '0', price: 0, timestamp: 0, candleIndex: 0, isConfirmed: false }
      };
    }

    let minIndex = 0;
    let minPrice = candles[0].low;

    for (let i = 1; i < candles.length; i++) {
      if (candles[i].low < minPrice) {
        minPrice = candles[i].low;
        minIndex = i;
      }
    }

    const absoluteBottom: WaveVertex = {
      label: '0 (کف مطلق)',
      price: minPrice,
      timestamp: candles[minIndex].timestamp,
      candleIndex: minIndex,
      isConfirmed: true
    };

    // Find a subsequent valid low that didn't violate the absolute bottom
    let validLow: WaveVertex | undefined;
    if (minIndex < candles.length - 15) {
      // Look for a secondary swing low
      let secondMinPrice = Infinity;
      let secondMinIndex = -1;
      for (let j = minIndex + 10; j < candles.length - 5; j++) {
        if (candles[j].low > minPrice && candles[j].low < secondMinPrice) {
          secondMinPrice = candles[j].low;
          secondMinIndex = j;
        }
      }
      if (secondMinIndex !== -1) {
        validLow = {
          label: '2 (کف معتبر)',
          price: secondMinPrice,
          timestamp: candles[secondMinIndex].timestamp,
          candleIndex: secondMinIndex,
          isConfirmed: true
        };
      }
    }

    return { absoluteBottom, validLow };
  }
}

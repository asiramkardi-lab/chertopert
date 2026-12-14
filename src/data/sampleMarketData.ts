/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Multi-scale Fractal Market Data Generator
 * Guarantees temporal and price consistency across timeframes so drilling down
 * from a higher timeframe wave [startTs, endTs] reveals exact nested subwaves.
 */

import { Candle, MarketType } from '../types/elliott';
import { roundPriceByMagnitude } from '../engine/marketAggregation';

export interface MarketAssetConfig {
  id: string;
  name: string;
  symbol: string;
  marketType: MarketType;
  maxAllowedDegree: number;
  descriptionFa: string;
  timeframes: string[];
}

export const SUPPORTED_ASSETS: MarketAssetConfig[] = [
  {
    id: 'BTCUSDT',
    name: 'Bitcoin / Tether',
    symbol: 'BTC/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بیت‌کوین — نقدشوندگی بالا، تاریخچه عمیق از ماهانه تا ۱۵ دقیقه',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  },
  {
    id: 'TSE_SHAPNA',
    name: 'پالایش نفت اصفهان (شپنا)',
    symbol: 'شپنا (TSE)',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران — حداکثر ۴ درجه موج‌شماری معتبر (V, W, بولد, ساده)، تایم‌های زیر ۴ ساعت نامعتبر',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  },
  {
    id: 'XAUUSD',
    name: 'طلا جهانی (Gold)',
    symbol: 'XAU/USD',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'انس جهانی طلا — ساختار منظم، مناسب برای تحلیل از هفتگی تا یک‌ساعته',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  },
  {
    id: 'EURUSD',
    name: 'یورو / دلار (EUR/USD)',
    symbol: 'EUR/USD',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — جفت‌ارز مرجع EUR/USD از ماهانه تا ۱۵ دقیقه',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  },
  {
    id: 'TSE_TEDPIX',
    name: 'شاخص کل بورس تهران (TEDPIX)',
    symbol: 'شاخص کل (TSE)',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'شاخص کل بورس اوراق بهادار تهران (TSETMC Index API) — تا درجه ۴ مجاز',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  },
  {
    id: 'TSE_ZOB',
    name: 'ذوب‌آهن اصفهان (ذوب)',
    symbol: 'ذوب (TSE)',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'مثال عملی جلسه ۱۴ — مثلث مانع (A-B-C-D-E) در موج ۴ پیش از جهش موج ۵',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  },
  {
    id: 'TSE_FARS',
    name: 'صنایع پتروشیمی خلیج فارس (فارس)',
    symbol: 'فارس (TSE)',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'مثال عملی جلسه ۱۶ — الگوی ترکیبی اصلاحی (Z-X-F-X-Z / W-X-Y) با موج رابط X',
    timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
  }
];

export const TIMEFRAME_MINUTES: Record<string, number> = {
  '1M': 43200,
  '1W': 10080,
  '1D': 1440,
  '4H': 240,
  '1H': 60,
  '15M': 15
};

export const TIMEFRAME_LABELS_FA: Record<string, string> = {
  '1M': 'ماهانه (1M)',
  '1W': 'هفتگی (1W)',
  '1D': 'روزانه (1D)',
  '4H': '۴ ساعته (4H)',
  '1H': '۱ ساعته (1H)',
  '15M': '۱۵ دقیقه (15M)'
};

export function getLowerTimeframe(tf: string): string | null {
  const order = ['1M', '1W', '1D', '4H', '1H', '15M'];
  const idx = order.indexOf(tf);
  if (idx === -1 || idx >= order.length - 1) return null;
  return order[idx + 1];
}

export function getHigherTimeframe(tf: string): string | null {
  const order = ['1M', '1W', '1D', '4H', '1H', '15M'];
  const idx = order.indexOf(tf);
  if (idx <= 0) return null;
  return order[idx - 1];
}

// Piecewise Elliott Wave trajectory over normalized progress u in [0, 1]
// Models: pre-drop into Absolute Bottom at u=0.08, then 5-wave macro structure or partial wave
interface Waypoint {
  u: number;
  p: number; // normalized price level (0 = absolute bottom, 1 = macro peak)
  isMotive: boolean;
}

const ASSET_WAYPOINTS: Record<string, Waypoint[]> = {
  // BTC: Pre-bottom decline -> Absolute Bottom (0.08) -> W1 (0.24) -> W2 (0.16) -> W3 (0.62) -> W4 (0.48) -> W5 (0.86) -> partial A-B
  BTCUSDT: [
    { u: 0.0, p: 0.22, isMotive: false },
    { u: 0.08, p: 0.0, isMotive: false },   // Absolute Bottom
    { u: 0.24, p: 0.34, isMotive: true },   // Wave 1
    { u: 0.35, p: 0.16, isMotive: false },  // Wave 2 (~53% retrace)
    { u: 0.64, p: 0.78, isMotive: true },   // Wave 3 (extended)
    { u: 0.77, p: 0.54, isMotive: false },  // Wave 4 (above W1 peak 0.34 -> Ideal, close to overlap in alternate)
    { u: 0.94, p: 0.96, isMotive: true },   // Wave 5
    { u: 1.0, p: 0.84, isMotive: false }    // Early post-5 pullback
  ],
  // TSE Shapna: Partial higher-TF cycle (Wave 1, Wave 2, Wave 3 developing)
  TSE_SHAPNA: [
    { u: 0.0, p: 0.18, isMotive: false },
    { u: 0.10, p: 0.0, isMotive: false },   // Absolute Bottom
    { u: 0.36, p: 0.42, isMotive: true },   // Wave 1
    { u: 0.56, p: 0.18, isMotive: false },  // Wave 2 (~57% retrace)
    { u: 0.88, p: 0.92, isMotive: true },   // Wave 3 developing / completing
    { u: 1.0, p: 0.78, isMotive: false }    // Wave 4 early start
  ],
  // Gold: Terminal-like overlap or Diagonal structure
  XAUUSD: [
    { u: 0.0, p: 0.15, isMotive: false },
    { u: 0.07, p: 0.0, isMotive: false },   // Absolute Bottom
    { u: 0.26, p: 0.40, isMotive: true },   // Wave 1
    { u: 0.38, p: 0.19, isMotive: false },  // Wave 2
    { u: 0.62, p: 0.72, isMotive: true },   // Wave 3
    { u: 0.78, p: 0.37, isMotive: false },  // Wave 4 overlaps W1 (0.37 < 0.40 -> Terminal / Diagonal candidate!)
    { u: 0.95, p: 0.85, isMotive: true },   // Wave 5 (shorter than W3 -> Terminal!)
    { u: 1.0, p: 0.74, isMotive: false }
  ],
  // Zob Ahan (ذوب): Session 14 Practical Wave 4 Contracting Triangle (A-B-C-D-E) -> Wave 5 breakout
  TSE_ZOB: [
    { u: 0.0, p: 0.14, isMotive: false },
    { u: 0.06, p: 0.0, isMotive: false },   // Absolute Bottom
    { u: 0.20, p: 0.28, isMotive: true },   // Wave 1
    { u: 0.29, p: 0.13, isMotive: false },  // Wave 2
    { u: 0.48, p: 0.72, isMotive: true },   // Wave 3
    { u: 0.56, p: 0.48, isMotive: false },  // Wave 4.A
    { u: 0.63, p: 0.66, isMotive: false },  // Wave 4.B
    { u: 0.70, p: 0.52, isMotive: false },  // Wave 4.C
    { u: 0.76, p: 0.62, isMotive: false },  // Wave 4.D
    { u: 0.82, p: 0.55, isMotive: false },  // Wave 4.E (Triangle End)
    { u: 0.97, p: 0.98, isMotive: true },   // Wave 5 Impulsive breakout
    { u: 1.0, p: 0.91, isMotive: false }
  ],
  // Fars (فارس): Session 16 Practical Complex Combination (W=Zigzag -> X -> Y=Flat -> X2 -> Z=Zigzag)
  TSE_FARS: [
    { u: 0.0, p: 0.18, isMotive: false },
    { u: 0.07, p: 0.0, isMotive: false },   // Absolute Bottom
    { u: 0.22, p: 0.88, isMotive: true },   // Prior Peak (End of Impulse)
    { u: 0.36, p: 0.52, isMotive: false },  // W (Zigzag leg)
    { u: 0.45, p: 0.72, isMotive: true },   // X-Wave 1
    { u: 0.60, p: 0.36, isMotive: false },  // Y (Flat leg)
    { u: 0.69, p: 0.58, isMotive: true },   // X-Wave 2
    { u: 0.85, p: 0.24, isMotive: false },  // Z (Zigzag leg)
    { u: 1.0, p: 0.68, isMotive: true }     // Post-combination recovery
  ]
};

// Evaluates a sub-fractal wave shape inside a segment s in [0, 1]
function subFractalShape(s: number, isMotive: boolean, depth: number): number {
  if (depth <= 0) return s;
  // 5-wave internal oscillation for motive legs, 3-wave for corrective legs
  const points = isMotive
    ? [
        [0, 0],
        [0.18, 0.34],
        [0.30, 0.18],
        [0.64, 0.78],
        [0.78, 0.56],
        [1.0, 1.0]
      ]
    : [
        [0, 0],
        [0.38, 0.58],
        [0.65, 0.24],
        [1.0, 1.0]
      ];

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (s >= x0 && s <= x1) {
      const localS = (s - x0) / Math.max(0.0001, x1 - x0);
      const nestedMotive = isMotive ? i % 2 === 0 : i % 2 === 0;
      const shaped = depth > 1 ? subFractalShape(localS, nestedMotive, depth - 1) : localS;
      return y0 + (y1 - y0) * shaped;
    }
  }
  return s;
}

// Unified Anchor Timeline: 2.5 years ending at a deterministic anchor date
const ANCHOR_END_TS = new Date('2026-11-10T00:00:00Z').getTime();
const TOTAL_SPAN_MS = 900 * 24 * 60 * 60 * 1000; // 900 days (~30 months)
const ANCHOR_START_TS = ANCHOR_END_TS - TOTAL_SPAN_MS;

function evaluatePriceAtTimestamp(
  assetId: string,
  ts: number,
  depth: number,
  jitterScale: number = 1
): number {
  const waypoints = ASSET_WAYPOINTS[assetId] || ASSET_WAYPOINTS.BTCUSDT;
  const isFxLike = assetId === 'EURUSD' || assetId.endsWith('=X');
  const base =
    assetId === 'BTCUSDT'
      ? 42000
      : assetId === 'TSE_SHAPNA'
      ? 3100
      : assetId === 'TSE_TEDPIX'
      ? 2100000
      : assetId === 'TSE_ZOB'
      ? 2400
      : assetId === 'TSE_FARS'
      ? 5200
      : isFxLike
      ? 1.035
      : 1920;
  const scale =
    assetId === 'BTCUSDT'
      ? 46000
      : assetId === 'TSE_SHAPNA'
      ? 3900
      : assetId === 'TSE_TEDPIX'
      ? 1450000
      : assetId === 'TSE_ZOB'
      ? 2800
      : assetId === 'TSE_FARS'
      ? 4400
      : isFxLike
      ? 0.085
      : 880;

  const u = Math.max(0, Math.min(1, (ts - ANCHOR_START_TS) / TOTAL_SPAN_MS));

  for (let i = 0; i < waypoints.length - 1; i++) {
    const w0 = waypoints[i];
    const w1 = waypoints[i + 1];
    if (u >= w0.u && u <= w1.u) {
      const localS = (u - w0.u) / Math.max(0.00001, w1.u - w0.u);
      const frac = subFractalShape(localS, w1.isMotive, depth);
      const normP = w0.p + (w1.p - w0.p) * frac;
      // Scale deterministic micro-jitter proportionally so low-TF drill-down waves stay faithful to Bahari ratios
      const jitter = (Math.sin(ts / 3.7e7) * 0.004 + Math.cos(ts / 1.9e7) * 0.003) * jitterScale;
      return roundPriceByMagnitude(base + (normP + jitter) * scale);
    }
  }
  return base;
}

/**
 * Generates candles for a timeframe.
 * If startTs and endTs are provided (e.g. drilling down into a parent wave),
 * it strictly slices/generates candles for that exact time window [startTs, endTs]
 * so the chart in the lower timeframe faithfully shows the exact parent wave candles!
 */
export function generateRealisticCandles(
  assetId: string,
  timeframe: string,
  count: number = 80,
  windowRange?: { startTs: number; endTs: number }
): Candle[] {
  const tfMin = TIMEFRAME_MINUTES[timeframe] || 1440;
  const intervalMs = tfMin * 60 * 1000;

  // Determine fractal sampling depth by timeframe (deeper nesting on 1H & 15M so subwaves remain visible)
  const depth =
    timeframe === '1M'
      ? 0
      : timeframe === '1W'
      ? 1
      : timeframe === '1D'
      ? 2
      : timeframe === '4H'
      ? 3
      : timeframe === '1H'
      ? 4
      : 5;

  let startOrigin: number;
  let actualCount: number;
  let stepMs = intervalMs;

  if (windowRange) {
    // Drill-down mode: align innerBars strictly to [windowRange.startTs, windowRange.endTs]
    // so candles[startIdx].timestamp === startTs and candles[endIdx].timestamp === endTs
    const rawSpan = windowRange.endTs - windowRange.startTs;
    const span = rawSpan > 0 ? rawSpan : intervalMs * 24;
    const padLeftBars = 3;
    const padRightBars = 3;
    const naturalInner = Math.round(span / intervalMs);
    const innerBars = Math.max(24, Math.min(96, naturalInner));
    stepMs = span / innerBars;
    startOrigin = windowRange.startTs - (padLeftBars + 1) * stepMs;
    actualCount = padLeftBars + innerBars + 1 + padRightBars;
  } else {
    // Full overview mode per timeframe
    // 1M covers full 30 months (~30 bars), 1W covers ~90 weeks (or subset), etc.
    const defaultBars: Record<string, number> = {
      '1M': 30,
      '1W': 68,
      '1D': 90,
      '4H': 90,
      '1H': 85,
      '15M': 80
    };
    actualCount = count || defaultBars[timeframe] || 75;
    // Scale span so 1M shows full 900d, 1W shows full 900d (~128w -> let's span 900d in 68-80 bars or natural window)
    if (timeframe === '1M' || timeframe === '1W') {
      startOrigin = ANCHOR_START_TS;
      stepMs = TOTAL_SPAN_MS / actualCount;
    } else if (timeframe === '1D') {
      // Last ~360 days or full cycle
      startOrigin = ANCHOR_START_TS + TOTAL_SPAN_MS * 0.05;
      stepMs = (TOTAL_SPAN_MS * 0.95) / actualCount;
    } else {
      // Lower TFs in overview show the active recent structure
      const fraction = timeframe === '4H' ? 0.35 : timeframe === '1H' ? 0.16 : 0.08;
      startOrigin = ANCHOR_END_TS - TOTAL_SPAN_MS * fraction;
      stepMs = (TOTAL_SPAN_MS * fraction) / actualCount;
    }
  }

  const candles: Candle[] = [];
  const baseScale =
    assetId === 'BTCUSDT'
      ? 46000
      : assetId === 'TSE_SHAPNA'
      ? 3900
      : assetId === 'TSE_TEDPIX'
      ? 1450000
      : assetId === 'TSE_ZOB'
      ? 2800
      : assetId === 'TSE_FARS'
      ? 4400
      : assetId === 'EURUSD' || assetId.endsWith('=X')
      ? 0.085
      : 880;

  // Compute local price span inside the target window so low-TF wicks & jitter stay proportional (never macro-scale!)
  const windowDurationRatio = Math.max(0.005, Math.min(1, (actualCount * stepMs) / TOTAL_SPAN_MS));
  const jitterScale = windowRange
    ? Math.max(0.03, Math.min(0.45, Math.pow(windowDurationRatio, 0.65)))
    : Math.max(0.12, Math.min(1, Math.pow(windowDurationRatio, 0.5)));

  const rawPoints: Array<{
    tOpen: number;
    tClose: number;
    pOpen: number;
    pClose: number;
    pMid1: number;
    pMid2: number;
  }> = [];
  let localMin = Infinity;
  let localMax = -Infinity;

  for (let i = 0; i < actualCount; i++) {
    const tOpen = startOrigin + i * stepMs;
    const tClose = startOrigin + (i + 1) * stepMs;
    const tMid1 = tOpen + stepMs * 0.33;
    const tMid2 = tOpen + stepMs * 0.66;

    const pOpen = evaluatePriceAtTimestamp(assetId, tOpen, depth, jitterScale);
    const pClose = evaluatePriceAtTimestamp(assetId, tClose, depth, jitterScale);
    const pMid1 = evaluatePriceAtTimestamp(assetId, tMid1, depth, jitterScale);
    const pMid2 = evaluatePriceAtTimestamp(assetId, tMid2, depth, jitterScale);

    localMin = Math.min(localMin, pOpen, pClose, pMid1, pMid2);
    localMax = Math.max(localMax, pOpen, pClose, pMid1, pMid2);
    rawPoints.push({ tOpen, tClose, pOpen, pClose, pMid1, pMid2 });
  }

  const localSpan = Math.max(baseScale * 0.002, localMax - localMin);
  const localWickScale = windowRange
    ? Math.min(baseScale * 0.004, localSpan * 0.035)
    : Math.min(baseScale * (timeframe === '15M' ? 0.006 : timeframe === '1H' ? 0.005 : 0.003), localSpan * 0.045);

  for (let i = 0; i < rawPoints.length; i++) {
    const { tOpen, tClose, pOpen, pClose, pMid1, pMid2 } = rawPoints[i];
    const wickUp = Math.abs(Math.sin(i * 2.1 + tOpen * 1e-6)) * localWickScale;
    const wickDown = Math.abs(Math.cos(i * 1.7 + tClose * 1e-6)) * localWickScale;

    const high = roundPriceByMagnitude(Math.max(pOpen, pClose, pMid1, pMid2) + wickUp);
    const low = roundPriceByMagnitude(Math.min(pOpen, pClose, pMid1, pMid2) - wickDown);
    const move = Math.abs(pClose - pOpen);
    const volume = Math.round(1200 + (move / Math.max(1e-6, localSpan)) * 90000 + Math.abs(Math.sin(i * 1.3)) * 1500);

    const dateObj = new Date(tClose);
    const dateStr =
      tfMin >= 1440
        ? dateObj.toLocaleDateString('fa-IR')
        : `${dateObj.toLocaleDateString('fa-IR')} ${dateObj.getHours().toString().padStart(2, '0')}:00`;

    candles.push({
      time: dateStr,
      timestamp: Math.round(tClose),
      open: pOpen,
      high,
      low,
      close: pClose,
      volume
    });
  }

  return candles;
}

/**
 * Generates multi-timeframe overview dataset for Boundary Evaluation
 */
export function generateAllTimeframesForAsset(assetId: string, timeframes: string[]): Record<string, Candle[]> {
  const result: Record<string, Candle[]> = {};
  for (const tf of timeframes) {
    const barCount = tf === '1M' ? 30 : tf === '1W' ? 68 : tf === '1D' ? 88 : tf === '4H' ? 80 : tf === '1H' ? 75 : 70;
    result[tf] = generateRealisticCandles(assetId, tf, barCount);
  }
  return result;
}

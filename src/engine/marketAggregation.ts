/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Pure Real Market Data Aggregation & Split-Adjustment Helpers
 * Shared cleanly between Express market proxy (server.ts), client services, and Vitest suites.
 */

import type { Candle } from '../types/elliott';

export interface TseDailyRow {
  dEven: number; // YYYYMMDD
  priceFirst: number;
  priceMax: number;
  priceMin: number;
  pClosing: number;
  pDrCotVal?: number;
  priceYesterday: number;
  qTotTran5J: number;
}

export function formatCandleLabel(timestampMs: number, timeframe: string): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return '';
  const isIntraday = timeframe === '15M' || timeframe === '1H' || timeframe === '4H';
  try {
    if (isIntraday) {
      const datePart = d.toLocaleDateString('fa-IR');
      const hh = String(d.getUTCHours()).padStart(2, '0');
      const mm = String(d.getUTCMinutes()).padStart(2, '0');
      return `${datePart} ${hh}:${mm}`;
    }
    return d.toLocaleDateString('fa-IR');
  } catch {
    return d.toISOString().slice(0, isIntraday ? 16 : 10);
  }
}

export function roundPriceByMagnitude(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const abs = Math.abs(val);
  if (abs >= 1000) return Math.round(val * 100) / 100;
  if (abs >= 10) return Math.round(val * 1000) / 1000;
  if (abs >= 0.1) return Math.round(val * 100000) / 100000;
  return Math.round(val * 1e7) / 1e7;
}

export function parseTseDateEvenToUtcMs(dEven: number): number {
  const str = String(Math.trunc(dEven)).padStart(8, '0');
  const year = Number(str.slice(0, 4));
  const month = Number(str.slice(4, 6));
  const day = Number(str.slice(6, 8));
  if (!year || !month || !day) return 0;
  // Tehran market close ~12:30 IRST = 09:00 UTC
  return Date.UTC(year, month - 1, day, 9, 0, 0, 0);
}

/**
 * Applies backward cumulative split & capital-increase/dividend adjustment on TSETMC daily rows.
 * TSETMC `GetClosingPriceDailyList` provides unadjusted historical closes, while row[t].priceYesterday
 * holds the exchange's exact adjusted reference close for day t-1.
 * Whenever |priceYesterday[t] / pClosing[t-1] - 1| exceeds TSE daily price limits (>8%),
 * all prior rows [0 .. t-1] are multiplied by `ratio = priceYesterday[t] / pClosing[t-1]`.
 */
export function adjustTseDividendSplits(rows: TseDailyRow[]): Candle[] {
  const valid = rows
    .filter(
      r =>
        Number.isFinite(r.dEven) &&
        r.dEven > 19900101 &&
        Number.isFinite(r.pClosing) &&
        r.pClosing > 0 &&
        Number.isFinite(r.priceMax) &&
        r.priceMax > 0 &&
        Number.isFinite(r.priceMin) &&
        r.priceMin > 0
    )
    .map(r => ({
      dEven: r.dEven,
      open: r.priceFirst > 0 ? r.priceFirst : r.pDrCotVal && r.pDrCotVal > 0 ? r.pDrCotVal : r.pClosing,
      high: r.priceMax,
      low: r.priceMin,
      close: r.pClosing,
      yesterday: r.priceYesterday,
      volume: Math.max(0, Number(r.qTotTran5J) || 0)
    }));

  // Deduplicate by date and sort chronologically ascending
  const byDate = new Map<number, (typeof valid)[number]>();
  for (const row of valid) {
    byDate.set(row.dEven, row);
  }
  const sorted = Array.from(byDate.values()).sort((a, b) => a.dEven - b.dEven);
  if (sorted.length === 0) return [];

  // Backward cumulative split/dividend factor per bar
  const factors = new Array<number>(sorted.length).fill(1);
  let cumFactor = 1;
  for (let i = sorted.length - 1; i >= 1; i--) {
    const prevClose = sorted[i - 1].close;
    const adjYesterday = sorted[i].yesterday;
    if (prevClose > 0 && adjYesterday > 0) {
      const ratio = adjYesterday / prevClose;
      // TSE daily limit is +/-5%..7% (+ small tick); gaps > 8% indicate capital increase / dividend adjustment
      if (Math.abs(ratio - 1) > 0.08 && ratio >= 0.04 && ratio <= 12) {
        cumFactor *= ratio;
      }
    }
    factors[i - 1] = cumFactor;
  }

  return sorted.map((row, idx) => {
    const f = factors[idx];
    const open = roundPriceByMagnitude(row.open * f);
    const highRaw = roundPriceByMagnitude(row.high * f);
    const lowRaw = roundPriceByMagnitude(row.low * f);
    const close = roundPriceByMagnitude(row.close * f);
    const high = Math.max(open, close, highRaw);
    const low = Math.min(open, close, lowRaw);
    const ts = parseTseDateEvenToUtcMs(row.dEven);
    return {
      time: formatCandleLabel(ts, '1D'),
      timestamp: ts,
      open,
      high,
      low,
      close,
      volume: f > 0 ? Math.round(row.volume / f) : Math.round(row.volume)
    };
  });
}

function getBucketKeyWeekly(timestampMs: number, isTehranWeek: boolean): string {
  const d = new Date(timestampMs);
  const utcMid = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const day = new Date(utcMid).getUTCDay(); // 0=Sun .. 6=Sat
  const offsetDays = isTehranWeek ? (day + 1) % 7 : (day + 6) % 7;
  const weekStartMs = utcMid - offsetDays * 86400000;
  return String(weekStartMs);
}

function getBucketKeyMonthly(timestampMs: number, useJalaliMonth: boolean): string {
  const d = new Date(timestampMs);
  if (useJalaliMonth) {
    try {
      const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
        year: 'numeric',
        month: '2-digit',
        timeZone: 'UTC'
      }).formatToParts(d);
      const y = parts.find(p => p.type === 'year')?.value || String(d.getUTCFullYear());
      const m = parts.find(p => p.type === 'month')?.value || String(d.getUTCMonth() + 1).padStart(2, '0');
      return `J-${y}-${m}`;
    } catch {
      // Fallback to Gregorian if ICU persian calendar unavailable
    }
  }
  return `G-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function aggregateByKey(candles: Candle[], keyFn: (c: Candle) => string, targetTimeframe: string): Candle[] {
  if (candles.length === 0) return [];
  const sorted = [...candles].sort((a, b) => a.timestamp - b.timestamp);
  const groups = new Map<string, Candle[]>();
  for (const c of sorted) {
    const k = keyFn(c);
    const arr = groups.get(k);
    if (arr) arr.push(c);
    else groups.set(k, [c]);
  }

  const out: Candle[] = [];
  for (const bucket of groups.values()) {
    const first = bucket[0];
    const last = bucket[bucket.length - 1];
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (const bar of bucket) {
      if (bar.high > high) high = bar.high;
      if (bar.low < low) low = bar.low;
      volume += Math.max(0, bar.volume || 0);
    }
    out.push({
      time: formatCandleLabel(last.timestamp, targetTimeframe),
      timestamp: last.timestamp,
      open: first.open,
      high,
      low,
      close: last.close,
      volume: Math.round(volume)
    });
  }
  return out.sort((a, b) => a.timestamp - b.timestamp);
}

export function aggregateDailyToWeekly(dailyCandles: Candle[], isTehranWeek: boolean): Candle[] {
  return aggregateByKey(dailyCandles, c => getBucketKeyWeekly(c.timestamp, isTehranWeek), '1W');
}

export function aggregateDailyToMonthly(dailyCandles: Candle[], useJalaliMonth: boolean): Candle[] {
  return aggregateByKey(dailyCandles, c => getBucketKeyMonthly(c.timestamp, useJalaliMonth), '1M');
}

export function aggregateHourlyTo4H(hourlyCandles: Candle[]): Candle[] {
  return aggregateByKey(
    hourlyCandles,
    c => String(Math.floor(c.timestamp / (4 * 3600 * 1000))),
    '4H'
  );
}

export function sliceWindowWithPadding(
  candles: Candle[],
  startTs?: number,
  endTs?: number,
  padLeft: number = 3,
  padRight: number = 3
): Candle[] {
  if (candles.length === 0) return [];
  if (!startTs || !endTs || !Number.isFinite(startTs) || !Number.isFinite(endTs)) {
    return candles;
  }
  const minTs = Math.min(startTs, endTs);
  const maxTs = Math.max(startTs, endTs);

  let firstIdx = candles.findIndex(c => c.timestamp >= minTs);
  if (firstIdx === -1) firstIdx = Math.max(0, candles.length - 1);
  if (firstIdx > 0 && Math.abs(candles[firstIdx - 1].timestamp - minTs) < Math.abs(candles[firstIdx].timestamp - minTs)) {
    firstIdx -= 1;
  }

  let lastIdx = candles.length - 1;
  for (let i = firstIdx; i < candles.length; i++) {
    if (candles[i].timestamp >= maxTs) {
      lastIdx = i;
      break;
    }
  }

  const from = Math.max(0, firstIdx - padLeft);
  const to = Math.min(candles.length, lastIdx + padRight + 1);
  const sliced = candles.slice(from, to);
  return sliced.length >= 2 ? sliced : candles.slice(Math.max(0, candles.length - 30));
}

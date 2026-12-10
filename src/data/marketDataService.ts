/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Client-side Real Market Data Service & Synchronous Cache
 * Fetches real OHLCV candles from Express proxy (/api/market/*),
 * caches multi-timeframe & historical drill-down windows in memory,
 * and exposes synchronous lookup helpers for fractalSyncEngine & Elliott engines.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Candle, MarketType } from '../types/elliott';
import {
  MarketAssetConfig,
  generateAllTimeframesForAsset,
  generateRealisticCandles
} from './sampleMarketData';
import { formatCandleLabel, sliceWindowWithPadding } from '../engine/marketAggregation';
import { getPriceFormatForCandles, roundByPrecision } from '../engine/chartToolsEngine';

const multiTfCache = new Map<string, Record<string, Candle[]>>();
const windowCache = new Map<string, Candle[]>();
const sourceLabelCache = new Map<string, string>();
const inFlightMultiTf = new Map<string, Promise<Record<string, Candle[]> | null>>();
const inFlightWindow = new Map<string, Promise<Candle[] | null>>();
const customAssetMap = new Map<string, MarketAssetConfig>();
const listeners = new Set<() => void>();
const EMPTY_CANDLES: Candle[] = [];

function medianOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Normalizes raw OHLCV candles from external market APIs (Binance, Yahoo, TSETMC)
 * using strict Elliott Wave standards so malformed feeds, duplicate timestamps,
 * or isolated bad-tick flash wicks do not create artificial peaks or troughs.
 */
export function normalizeElliottCandles(
  rawCandles: Candle[],
  options?: {
    timeframe?: string;
    assetSymbol?: string;
    marketType?: MarketAssetConfig['marketType'];
  }
): Candle[] {
  if (!Array.isArray(rawCandles) || rawCandles.length === 0) return [];
  const tf = options?.timeframe || '1D';
  const assetHint =
    options?.assetSymbol ||
    (options?.marketType === 'TSE_IRAN' ? 'TSE' : options?.marketType === 'FOREX' ? 'FOREX' : undefined);

  // 1. Filter corrupt/non-finite/non-positive rows & normalize timestamp units to ms
  const validRows: Candle[] = [];
  for (const raw of rawCandles) {
    if (!raw) continue;
    const rawTs = Number(raw.timestamp);
    if (!Number.isFinite(rawTs) || rawTs <= 0) continue;
    const tsMs = rawTs < 1e11 ? Math.round(rawTs * 1000) : Math.round(rawTs);

    const o = Number(raw.open);
    const h = Number(raw.high);
    const l = Number(raw.low);
    const c = Number(raw.close);
    if (
      !Number.isFinite(o) || o <= 0 ||
      !Number.isFinite(h) || h <= 0 ||
      !Number.isFinite(l) || l <= 0 ||
      !Number.isFinite(c) || c <= 0
    ) {
      continue;
    }

    const high = Math.max(o, h, l, c);
    const low = Math.min(o, h, l, c);
    const vol = Number.isFinite(raw.volume) && raw.volume > 0 ? Math.round(raw.volume) : 0;

    validRows.push({
      time: raw.time || formatCandleLabel(tsMs, tf),
      timestamp: tsMs,
      open: o,
      high,
      low,
      close: c,
      volume: vol
    });
  }

  if (validRows.length === 0) return [];

  // 2. Sort chronologically & merge duplicate timestamps cleanly
  validRows.sort((a, b) => a.timestamp - b.timestamp);
  const merged: Candle[] = [];
  for (const bar of validRows) {
    const prev = merged[merged.length - 1];
    if (prev && prev.timestamp === bar.timestamp) {
      prev.high = Math.max(prev.high, bar.high);
      prev.low = Math.min(prev.low, bar.low);
      prev.close = bar.close;
      prev.volume = Math.round(prev.volume + bar.volume);
      if (bar.time) prev.time = bar.time;
    } else {
      merged.push({ ...bar });
    }
  }

  // 3. Detect & neutralize isolated bad-tick spikes and flash wicks while preserving real trends/swings
  const cleaned = merged.map(c => ({ ...c }));
  const n = cleaned.length;
  if (n >= 5) {
    for (let i = 0; i < n; i++) {
      const bar = cleaned[i];
      const neighborBodies: number[] = [];
      const neighborRanges: number[] = [];
      const neighborWicks: number[] = [];

      const from = Math.max(0, i - 4);
      const to = Math.min(n - 1, i + 4);
      for (let j = from; j <= to; j++) {
        if (j === i) continue;
        const nb = cleaned[j];
        const bodyMid = (nb.open + nb.close) / 2;
        const bodyTopNb = Math.max(nb.open, nb.close);
        const bodyBotNb = Math.min(nb.open, nb.close);
        neighborBodies.push(bodyMid);
        neighborRanges.push(Math.max(0, nb.high - nb.low));
        neighborWicks.push(Math.max(nb.high - bodyTopNb, bodyBotNb - nb.low));
      }

      const localBodyMed = Math.max(1e-8, medianOf(neighborBodies));
      const localRangeMed = Math.max(localBodyMed * 0.0025, medianOf(neighborRanges));
      const localWickMed = Math.max(localRangeMed * 0.35, medianOf(neighborWicks));

      if (i > 0 && i < n - 1) {
        const prev = cleaned[i - 1];
        const next = cleaned[i + 1];
        const prevMid = (prev.open + prev.close) / 2;
        const nextMid = (next.open + next.close) / 2;
        const curMid = (bar.open + bar.close) / 2;
        const bridgeMid = Math.max(1e-8, (prevMid + nextMid) / 2);
        const relVol = localRangeMed / localBodyMed;

        // 3a. Single isolated entire-bar flash print that immediately reverts 100% on bar[i+1]
        const neighborDiff = Math.abs(nextMid - prevMid) / bridgeMid;
        const curDev = Math.abs(curMid - bridgeMid) / bridgeMid;
        if (
          curDev > Math.max(0.22, relVol * 8) &&
          neighborDiff < Math.max(0.06, relVol * 2.5)
        ) {
          const bridgeOpen = prev.close;
          const bridgeClose = next.open;
          bar.open = bridgeOpen;
          bar.close = bridgeClose;
          bar.high = Math.max(bridgeOpen, bridgeClose) + localWickMed * 0.5;
          bar.low = Math.max(1e-8, Math.min(bridgeOpen, bridgeClose) - localWickMed * 0.5);
          continue;
        }

        // 3b. Isolated upper flash-wick spike not supported by either neighbor
        const bodyTop = Math.max(bar.open, bar.close);
        const upperWick = bar.high - bodyTop;
        const neighborMaxHigh = Math.max(prev.high, next.high);
        const upperExcess = bar.high - neighborMaxHigh;
        if (
          upperWick > Math.max(localRangeMed * 6.5, localBodyMed * 0.14) &&
          neighborMaxHigh <= bodyTop + localRangeMed * 2.2 &&
          upperExcess > Math.max(localRangeMed * 4.5, localBodyMed * 0.10)
        ) {
          const maxCap = Math.max(bodyTop, neighborMaxHigh) + Math.min(localRangeMed * 1.8, bodyTop * 0.035);
          bar.high = Math.max(bodyTop, Math.min(bar.high, maxCap));
        }

        // 3c. Isolated lower flash-wick spike not supported by either neighbor
        const bodyBot = Math.min(bar.open, bar.close);
        const lowerWick = bodyBot - bar.low;
        const neighborMinLow = Math.min(prev.low, next.low);
        const lowerExcess = neighborMinLow - bar.low;
        if (
          lowerWick > Math.max(localRangeMed * 6.5, localBodyMed * 0.14) &&
          neighborMinLow >= bodyBot - localRangeMed * 2.2 &&
          lowerExcess > Math.max(localRangeMed * 4.5, localBodyMed * 0.10)
        ) {
          const minFloor = Math.max(
            1e-8,
            Math.min(bodyBot, neighborMinLow) - Math.min(localRangeMed * 1.8, bodyBot * 0.035)
          );
          bar.low = Math.min(bodyBot, Math.max(bar.low, minFloor));
        }
      } else {
        // Conservative boundary guard for first/last bar extreme outlier wicks
        const adj = i === 0 ? cleaned[1] : cleaned[n - 2];
        const bodyTop = Math.max(bar.open, bar.close);
        const bodyBot = Math.min(bar.open, bar.close);
        if (
          bar.high - bodyTop > Math.max(localRangeMed * 10, localBodyMed * 0.25) &&
          adj.high <= bodyTop + localRangeMed * 2.5
        ) {
          bar.high = Math.max(bodyTop, adj.high + Math.min(localRangeMed * 1.8, bodyTop * 0.035));
        }
        if (
          bodyBot - bar.low > Math.max(localRangeMed * 10, localBodyMed * 0.25) &&
          adj.low >= bodyBot - localRangeMed * 2.5
        ) {
          bar.low = Math.max(
            1e-8,
            Math.min(bodyBot, adj.low - Math.min(localRangeMed * 1.8, bodyBot * 0.035))
          );
        }
      }

      // Final OHLC envelope guarantee
      bar.high = Math.max(bar.open, bar.high, bar.close);
      bar.low = Math.min(bar.open, bar.low, bar.close);
    }
  }

  // 4. Precision normalization aligned with market scale & Lightweight Charts formatting
  const { precision } = getPriceFormatForCandles(cleaned, assetHint);
  return cleaned.map(c => {
    const open = roundByPrecision(c.open, precision);
    const close = roundByPrecision(c.close, precision);
    const high = Math.max(open, close, roundByPrecision(c.high, precision));
    const low = Math.min(open, close, roundByPrecision(c.low, precision));
    return {
      ...c,
      open,
      high,
      low,
      close,
      volume: Math.max(0, Math.round(c.volume || 0))
    };
  });
}

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore
    }
  }
}

export function registerCustomMarketAsset(asset: MarketAssetConfig) {
  customAssetMap.set(asset.id, asset);
}

export function getRegisteredAsset(assetId: string, builtInList: MarketAssetConfig[]): MarketAssetConfig {
  return (
    builtInList.find(a => a.id === assetId) ||
    customAssetMap.get(assetId) ||
    builtInList[0]
  );
}

export function makeWindowCacheKey(assetId: string, timeframe: string, startTs: number, endTs: number): string {
  const s = Math.round(Math.min(startTs, endTs) / 60_000);
  const e = Math.round(Math.max(startTs, endTs) / 60_000);
  return `${assetId}::${timeframe}::${s}::${e}`;
}

export function getLiveSourceLabel(assetId: string): string | null {
  return sourceLabelCache.get(assetId) || null;
}

export function hasLiveMultiTfData(assetId: string): boolean {
  const cached = multiTfCache.get(assetId);
  return Boolean(cached && Object.values(cached).some(arr => arr.length >= 10));
}

/**
 * Synchronous reader used by fractalSyncEngine & synchronous UI memos.
 * Returns real cached market candles (or an exact slice from cached real TF candles) whenever available,
 * and falls back cleanly to initial synthetic bars only before network data arrives or in offline unit tests.
 */
export function getRealOrFallbackCandles(
  assetId: string,
  timeframe: string,
  count: number = 80,
  windowRange?: { startTs: number; endTs: number }
): Candle[] {
  if (windowRange) {
    const wKey = makeWindowCacheKey(assetId, timeframe, windowRange.startTs, windowRange.endTs);
    const cachedWin = windowCache.get(wKey);
    if (cachedWin && cachedWin.length >= 2) {
      return cachedWin;
    }
    const tfSeries = multiTfCache.get(assetId)?.[timeframe];
    if (tfSeries && tfSeries.length > 0) {
      const earliest = tfSeries[0].timestamp;
      const latest = tfSeries[tfSeries.length - 1].timestamp;
      const reqStart = Math.min(windowRange.startTs, windowRange.endTs);
      const reqEnd = Math.max(windowRange.startTs, windowRange.endTs);
      // Only slice directly from overview cache if the overview spans the requested historical window
      if (reqStart >= earliest - 14 * 86400_000 && reqEnd <= latest + 14 * 86400_000) {
        const sliced = sliceWindowWithPadding(tfSeries, reqStart, reqEnd, 3, 3);
        if (sliced.length >= 8) {
          return sliced;
        }
      }
      // If TSE or lower TF has 1D cached covering that historical date, slice 1D cleanly until remote arrives
      const dailySeries = multiTfCache.get(assetId)?.['1D'];
      if (dailySeries && dailySeries.length > 0 && reqStart >= dailySeries[0].timestamp - 14 * 86400_000) {
        const dailySliced = sliceWindowWithPadding(dailySeries, reqStart, reqEnd, 3, 3);
        if (dailySliced.length >= 6) {
          return dailySliced;
        }
      }
    }
  } else {
    const tfSeries = multiTfCache.get(assetId)?.[timeframe];
    if (tfSeries && tfSeries.length > 0) {
      return count > 0 && tfSeries.length > count ? tfSeries.slice(-count) : tfSeries;
    }
  }

  return normalizeElliottCandles(
    generateRealisticCandles(assetId, timeframe, count, windowRange),
    { timeframe, assetSymbol: assetId }
  );
}

export function getRealOrFallbackMultiTf(
  assetId: string,
  timeframes: string[]
): Record<string, Candle[]> {
  const cached = multiTfCache.get(assetId);
  if (cached) {
    const out: Record<string, Candle[]> = {};
    for (const tf of timeframes) {
      out[tf] = cached[tf] && cached[tf].length > 0
        ? cached[tf]
        : normalizeElliottCandles(generateRealisticCandles(assetId, tf, 80), {
            timeframe: tf,
            assetSymbol: assetId
          });
    }
    return out;
  }
  const fallback = generateAllTimeframesForAsset(assetId, timeframes);
  const normalizedOut: Record<string, Candle[]> = {};
  for (const tf of timeframes) {
    normalizedOut[tf] = normalizeElliottCandles(fallback[tf] || [], {
      timeframe: tf,
      assetSymbol: assetId
    });
  }
  return normalizedOut;
}

export async function fetchLiveMultiTf(
  asset: MarketAssetConfig,
  forceRefresh = false
): Promise<Record<string, Candle[]> | null> {
  if (!forceRefresh && hasLiveMultiTfData(asset.id)) {
    return multiTfCache.get(asset.id) || null;
  }
  if (!forceRefresh && inFlightMultiTf.has(asset.id)) {
    return inFlightMultiTf.get(asset.id)!;
  }

  const task = (async () => {
    try {
      const qs = new URLSearchParams({
        assetId: asset.id,
        marketType: asset.marketType,
        symbol: asset.symbol,
        timeframes: asset.timeframes.join(',')
      });
      const res = await fetch(`/api/market/multi-tf?${qs.toString()}`);
      if (!res.ok) return null;
      const json = (await res.json()) as {
        ok?: boolean;
        sourceLabel?: string;
        dataByTf?: Record<string, Candle[]>;
      };
      if (!json.ok || !json.dataByTf) return null;

      const normalizedByTf: Record<string, Candle[]> = {};
      for (const [tfKey, series] of Object.entries(json.dataByTf)) {
        normalizedByTf[tfKey] = normalizeElliottCandles(series, {
          timeframe: tfKey,
          assetSymbol: asset.symbol || asset.id,
          marketType: asset.marketType
        });
      }

      multiTfCache.set(asset.id, normalizedByTf);
      if (json.sourceLabel) {
        sourceLabelCache.set(asset.id, json.sourceLabel);
      }
      notifyListeners();
      return normalizedByTf;
    } catch {
      return null;
    } finally {
      inFlightMultiTf.delete(asset.id);
    }
  })();

  inFlightMultiTf.set(asset.id, task);
  return task;
}

export async function fetchLiveWindowCandles(
  asset: MarketAssetConfig,
  timeframe: string,
  windowRange: { startTs: number; endTs: number }
): Promise<Candle[] | null> {
  const wKey = makeWindowCacheKey(asset.id, timeframe, windowRange.startTs, windowRange.endTs);
  const existing = windowCache.get(wKey);
  if (existing && existing.length >= 2) return existing;
  if (inFlightWindow.has(wKey)) return inFlightWindow.get(wKey)!;

  const task = (async () => {
    try {
      const qs = new URLSearchParams({
        assetId: asset.id,
        marketType: asset.marketType,
        symbol: asset.symbol,
        timeframe,
        startTs: String(Math.round(Math.min(windowRange.startTs, windowRange.endTs))),
        endTs: String(Math.round(Math.max(windowRange.startTs, windowRange.endTs)))
      });
      const res = await fetch(`/api/market/candles?${qs.toString()}`);
      if (!res.ok) return null;
      const json = (await res.json()) as {
        ok?: boolean;
        candles?: Candle[];
      };
      if (!json.ok || !Array.isArray(json.candles) || json.candles.length === 0) return null;

      const normalized = normalizeElliottCandles(json.candles, {
        timeframe,
        assetSymbol: asset.symbol || asset.id,
        marketType: asset.marketType
      });
      if (normalized.length === 0) return null;

      windowCache.set(wKey, normalized);
      notifyListeners();
      return normalized;
    } catch {
      return null;
    } finally {
      inFlightWindow.delete(wKey);
    }
  })();

  inFlightWindow.set(wKey, task);
  return task;
}

export async function searchRemoteMarketAssets(query: string): Promise<MarketAssetConfig[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const res = await fetch(`/api/market/search?q=${encodeURIComponent(trimmed)}`);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      ok?: boolean;
      results?: Array<{
        id: string;
        name: string;
        symbol: string;
        marketType: MarketType;
        maxAllowedDegree: number;
        descriptionFa: string;
      }>;
    };
    if (!json.ok || !Array.isArray(json.results)) return [];
    return json.results.map(item => {
      const cfg: MarketAssetConfig = {
        ...item,
        timeframes: ['1M', '1W', '1D', '4H', '1H', '15M']
      };
      registerCustomMarketAsset(cfg);
      return cfg;
    });
  } catch {
    return [];
  }
}

export function useLiveMultiTfAsset(asset: MarketAssetConfig) {
  const [tick, setTick] = useState(0);
  const [isLoading, setIsLoading] = useState<boolean>(() => !hasLiveMultiTfData(asset.id));

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!hasLiveMultiTfData(asset.id)) {
      setIsLoading(true);
    }
    fetchLiveMultiTf(asset, false).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [asset.id]);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      await fetchLiveMultiTf(asset, true);
    } finally {
      setIsLoading(false);
    }
  }, [asset]);

  const tfKey = asset.timeframes.join('|');
  const dataByTf = useMemo(
    () => getRealOrFallbackMultiTf(asset.id, asset.timeframes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick, asset.id, tfKey]
  );
  const isLive = useMemo(() => hasLiveMultiTfData(asset.id), [tick, asset.id]);
  const sourceLabel = useMemo(() => getLiveSourceLabel(asset.id), [tick, asset.id]);

  return useMemo(
    () => ({ dataByTf, isLoading, isLive, sourceLabel, refresh }),
    [dataByTf, isLoading, isLive, sourceLabel, refresh]
  );
}

export function useLiveWindowCandles(
  asset: MarketAssetConfig,
  timeframe: string | null,
  windowRange: { startTs: number; endTs: number } | null
) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  const startTs = windowRange?.startTs ?? 0;
  const endTs = windowRange?.endTs ?? 0;

  useEffect(() => {
    if (!timeframe || !windowRange || !startTs || !endTs) return;
    void fetchLiveWindowCandles(asset, timeframe, { startTs, endTs });
  }, [asset.id, timeframe, startTs, endTs]);

  return useMemo(() => {
    if (!timeframe || !startTs || !endTs) {
      return EMPTY_CANDLES;
    }
    return getRealOrFallbackCandles(asset.id, timeframe, 120, { startTs, endTs });
  }, [tick, asset.id, timeframe, startTs, endTs]);
}

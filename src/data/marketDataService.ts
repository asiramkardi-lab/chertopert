/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Client-side Real Market Data Service & Synchronous Cache
 * Fetches real OHLCV candles from Express proxy (/api/market/*),
 * caches multi-timeframe & historical drill-down windows in memory,
 * and exposes synchronous lookup helpers for fractalSyncEngine & Elliott engines.
 */

import { useState, useEffect, useCallback } from 'react';
import type { Candle } from '../types/elliott';
import {
  MarketAssetConfig,
  generateAllTimeframesForAsset,
  generateRealisticCandles
} from './sampleMarketData';
import { sliceWindowWithPadding } from '../engine/marketAggregation';

const multiTfCache = new Map<string, Record<string, Candle[]>>();
const windowCache = new Map<string, Candle[]>();
const sourceLabelCache = new Map<string, string>();
const inFlightMultiTf = new Map<string, Promise<Record<string, Candle[]> | null>>();
const inFlightWindow = new Map<string, Promise<Candle[] | null>>();
const customAssetMap = new Map<string, MarketAssetConfig>();
const listeners = new Set<() => void>();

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

  return generateRealisticCandles(assetId, timeframe, count, windowRange);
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
        : generateRealisticCandles(assetId, tf, 80);
    }
    return out;
  }
  return generateAllTimeframesForAsset(assetId, timeframes);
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
      multiTfCache.set(asset.id, json.dataByTf);
      if (json.sourceLabel) {
        sourceLabelCache.set(asset.id, json.sourceLabel);
      }
      notifyListeners();
      return json.dataByTf;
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
      windowCache.set(wKey, json.candles);
      notifyListeners();
      return json.candles;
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
        marketType: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY';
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
  const [, setTick] = useState(0);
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

  const dataByTf = getRealOrFallbackMultiTf(asset.id, asset.timeframes);
  const isLive = hasLiveMultiTfData(asset.id);
  const sourceLabel = getLiveSourceLabel(asset.id);

  return { dataByTf, isLoading, isLive, sourceLabel, refresh };
}

export function useLiveWindowCandles(
  asset: MarketAssetConfig,
  timeframe: string | null,
  windowRange: { startTs: number; endTs: number } | null
) {
  const [, setTick] = useState(0);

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

  if (!timeframe || !windowRange || !startTs || !endTs) {
    return [] as Candle[];
  }
  return getRealOrFallbackCandles(asset.id, timeframe, 120, { startTs, endTs });
}

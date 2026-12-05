/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Full-Stack Real Market Data Proxy & Vite Server (Port 3000)
 * Fetches verified live OHLCV from:
 * - Binance Spot API (Crypto)
 * - Yahoo Finance via `yahoo-finance2` (`yf`) + Chart fallback (Forex, Commodities, Global Indices/Equities)
 * - TSETMC API (`https://cdn.tsetmc.com/api` & `https://api.tsetmc.com/api` per api.tsetmc.com/docs)
 *   for Tehran Stock Exchange adjusted daily prices, live closing info, instrument search & indices.
 */

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YahooFinance from 'yahoo-finance2';
import type { Candle, MarketType } from './src/types/elliott.ts';
import {
  adjustTseDividendSplits,
  aggregateDailyToMonthly,
  aggregateDailyToWeekly,
  aggregateHourlyTo4H,
  convertTseIndexHistoryToCandles,
  formatCandleLabel,
  isForexSymbolOrPair,
  mergeTseDailyWithClosingInfo,
  normalizeForexOrGlobalQuery,
  roundPriceByMagnitude,
  sliceWindowWithPadding
} from './src/engine/marketAggregation.ts';
import type { TseClosingInfo, TseDailyRow, TseIndexRow } from './src/engine/marketAggregation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const yf = new YahooFinance({
  suppressNotices: ['yahooSurvey', 'ripHistorical']
});

// Fixed allowlisted upstream hosts (no arbitrary URL forwarding / SSRF)
const TSETMC_API_HOSTS = [
  'https://cdn.tsetmc.com/api',
  'https://api.tsetmc.com/api'
] as const;

const YAHOO_CHART_HOSTS = [
  'https://query1.finance.yahoo.com/v8/finance/chart',
  'https://query2.finance.yahoo.com/v8/finance/chart'
] as const;

const BINANCE_KLINE_HOSTS = [
  'https://data-api.binance.vision/api/v3/klines',
  'https://api.binance.com/api/v3/klines'
] as const;

interface PresetAssetRoute {
  assetId: string;
  marketType: MarketType;
  binanceSymbol?: string;
  yahooSymbol?: string;
  tseInsCode?: string;
  tseIsIndex?: boolean;
  name: string;
  symbol: string;
}

const PRESET_ASSETS: Record<string, PresetAssetRoute> = {
  BTCUSDT: {
    assetId: 'BTCUSDT',
    marketType: 'CRYPTO',
    binanceSymbol: 'BTCUSDT',
    name: 'Bitcoin / Tether',
    symbol: 'BTC/USDT'
  },
  ETHUSDT: {
    assetId: 'ETHUSDT',
    marketType: 'CRYPTO',
    binanceSymbol: 'ETHUSDT',
    name: 'Ethereum / Tether',
    symbol: 'ETH/USDT'
  },
  SOLUSDT: {
    assetId: 'SOLUSDT',
    marketType: 'CRYPTO',
    binanceSymbol: 'SOLUSDT',
    name: 'Solana / Tether',
    symbol: 'SOL/USDT'
  },
  XAUUSD: {
    assetId: 'XAUUSD',
    marketType: 'COMMODITY',
    yahooSymbol: 'GC=F',
    name: 'طلا جهانی (COMEX Gold)',
    symbol: 'XAU/USD'
  },
  EURUSD: {
    assetId: 'EURUSD',
    marketType: 'FOREX',
    yahooSymbol: 'EURUSD=X',
    name: 'یورو / دلار (EUR/USD)',
    symbol: 'EUR/USD'
  },
  TSE_TEDPIX: {
    assetId: 'TSE_TEDPIX',
    marketType: 'TSE_IRAN',
    tseInsCode: '32097828799138957',
    tseIsIndex: true,
    name: 'شاخص کل بورس تهران (TEDPIX)',
    symbol: 'شاخص کل (TSE)'
  },
  TSE_SHAPNA: {
    assetId: 'TSE_SHAPNA',
    marketType: 'TSE_IRAN',
    tseInsCode: '7745894403636165',
    name: 'پالایش نفت اصفهان (شپنا)',
    symbol: 'شپنا (TSE)'
  },
  TSE_ZOB: {
    assetId: 'TSE_ZOB',
    marketType: 'TSE_IRAN',
    tseInsCode: '71483646978964608',
    name: 'ذوب‌آهن اصفهان (ذوب)',
    symbol: 'ذوب (TSE)'
  },
  TSE_FARS: {
    assetId: 'TSE_FARS',
    marketType: 'TSE_IRAN',
    tseInsCode: '25244329144808274',
    name: 'صنایع پتروشیمی خلیج فارس (فارس)',
    symbol: 'فارس (TSE)'
  }
};

const VALID_TIMEFRAMES = new Set(['1M', '1W', '1D', '4H', '1H', '15M']);
const BINANCE_INTERVAL_MAP: Record<string, string> = {
  '1M': '1M',
  '1W': '1w',
  '1D': '1d',
  '4H': '4h',
  '1H': '1h',
  '15M': '15m'
};

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const MAX_CACHE_ENTRIES = 600;
const cacheStore = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const hit = cacheStore.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): T {
  if (cacheStore.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey !== undefined) {
      cacheStore.delete(oldestKey);
    }
  }
  cacheStore.set(key, { expiresAt: Date.now() + ttlMs, data });
  return data;
}

function ttlForTimeframe(tf: string): number {
  if (tf === '15M' || tf === '1H') return 45_000;
  if (tf === '4H' || tf === '1D') return 120_000;
  return 300_000;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 11_000, extraHeaders?: Record<string, string>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        ...(extraHeaders || {})
      }
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTsetmcJson<T>(apiRelativePath: string, timeoutMs = 12_000): Promise<T> {
  const normalizedPath = apiRelativePath.startsWith('/') ? apiRelativePath : `/${apiRelativePath}`;
  let lastErr: Error | null = null;
  for (const host of TSETMC_API_HOSTS) {
    try {
      const data = await fetchJsonWithTimeout<T>(`${host}${normalizedPath}`, timeoutMs, {
        Referer: 'https://cdn.tsetmc.com/'
      });
      if (data && typeof data === 'object') {
        return data;
      }
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('TSETMC fetch failed');
    }
  }
  throw lastErr || new Error('TSETMC request failed across all hosts');
}

function sanitizeAsciiSymbol(raw: string, allowYahooPunct = false): string {
  const cleaned = raw.trim().toUpperCase();
  const pattern = allowYahooPunct ? /^[A-Z0-9.=^_-]{1,24}$/ : /^[A-Z0-9]{2,20}$/;
  return pattern.test(cleaned) ? cleaned : '';
}

function sanitizeTseInsCode(raw: string): string {
  const cleaned = raw.trim();
  return /^\d{10,22}$/.test(cleaned) ? cleaned : '';
}

function sanitizeMarketTypeHint(hint?: string): MarketType | undefined {
  if (hint === 'CRYPTO' || hint === 'TSE_IRAN' || hint === 'COMMODITY' || hint === 'FOREX') {
    return hint;
  }
  return undefined;
}

function resolveRoute(assetIdRaw: string, marketTypeHint?: string, symbolHint?: string): PresetAssetRoute | null {
  const assetId = assetIdRaw.trim().slice(0, 64);
  if (!assetId) return null;
  if (PRESET_ASSETS[assetId]) return PRESET_ASSETS[assetId];

  const validHint = sanitizeMarketTypeHint(marketTypeHint);

  if (assetId.startsWith('TSE_IDX_')) {
    const insCode = sanitizeTseInsCode(assetId.slice('TSE_IDX_'.length));
    if (!insCode) return null;
    return {
      assetId,
      marketType: 'TSE_IRAN',
      tseInsCode: insCode,
      tseIsIndex: true,
      name: symbolHint || `شاخص بورس (${insCode})`,
      symbol: symbolHint || insCode
    };
  }

  if (assetId.startsWith('TSE_INS_')) {
    const insCode = sanitizeTseInsCode(assetId.slice('TSE_INS_'.length));
    if (!insCode) return null;
    return {
      assetId,
      marketType: 'TSE_IRAN',
      tseInsCode: insCode,
      name: symbolHint || `بورس تهران (${insCode})`,
      symbol: symbolHint || insCode
    };
  }

  if (assetId.startsWith('BINANCE_')) {
    const sym = sanitizeAsciiSymbol(assetId.slice('BINANCE_'.length), false);
    if (!sym) return null;
    return {
      assetId,
      marketType: 'CRYPTO',
      binanceSymbol: sym,
      name: symbolHint || sym,
      symbol: symbolHint || sym
    };
  }

  if (assetId.startsWith('YAHOO_')) {
    const sym = sanitizeAsciiSymbol(assetId.slice('YAHOO_'.length), true);
    if (!sym) return null;
    const inferredFx = validHint === 'FOREX' || isForexSymbolOrPair(sym) || sym === 'DX-Y.NYB';
    return {
      assetId,
      marketType: inferredFx ? 'FOREX' : 'COMMODITY',
      yahooSymbol: sym,
      name: symbolHint || sym,
      symbol: symbolHint || (sym.endsWith('=X') && sym.length === 8 ? `${sym.slice(0, 3)}/${sym.slice(3, 6)}` : sym)
    };
  }

  // Direct Forex pair resolution (e.g. GBPUSD, EUR/USD, USDJPY=X)
  const fxNormalized = normalizeForexOrGlobalQuery(assetId);
  if (fxNormalized) {
    return {
      assetId: fxNormalized.assetId,
      marketType: fxNormalized.marketType,
      yahooSymbol: fxNormalized.yahooSymbol,
      name: symbolHint || fxNormalized.name,
      symbol: symbolHint || fxNormalized.pairSymbol
    };
  }

  if (validHint === 'CRYPTO') {
    const sym = sanitizeAsciiSymbol(assetId, false);
    if (sym) {
      return { assetId: sym, marketType: 'CRYPTO', binanceSymbol: sym, name: sym, symbol: sym };
    }
  }
  if (validHint === 'FOREX' || validHint === 'COMMODITY') {
    const sym = sanitizeAsciiSymbol(assetId, true);
    if (sym) {
      return {
        assetId: sym,
        marketType: validHint === 'FOREX' || isForexSymbolOrPair(sym) ? 'FOREX' : 'COMMODITY',
        yahooSymbol: sym,
        name: symbolHint || sym,
        symbol: symbolHint || sym
      };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 1. Binance Spot Klines (Real Multi-TF + Historical Window Support)
// ---------------------------------------------------------------------------
async function fetchBinanceCandles(
  symbol: string,
  timeframe: string,
  limit: number,
  startTs?: number,
  endTs?: number
): Promise<Candle[]> {
  const safeSym = sanitizeAsciiSymbol(symbol, false);
  if (!safeSym) throw new Error('Invalid Binance symbol');

  const interval = BINANCE_INTERVAL_MAP[timeframe] || '1d';
  const safeLimit = Math.max(20, Math.min(1000, Math.round(limit)));
  const cacheKey = `binance:${safeSym}:${timeframe}:${safeLimit}:${startTs || 0}:${endTs || 0}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    symbol: safeSym,
    interval,
    limit: String(safeLimit)
  });

  if (startTs && endTs && Number.isFinite(startTs) && Number.isFinite(endTs)) {
    const minT = Math.min(startTs, endTs);
    const maxT = Math.max(startTs, endTs);
    const span = Math.max(60_000, maxT - minT);
    const pad = Math.round(span * 0.08);
    qs.set('startTime', String(Math.max(0, Math.floor(minT - pad))));
    qs.set('endTime', String(Math.ceil(maxT + pad)));
    qs.set('limit', '500');
  }

  let raw: unknown[] | null = null;
  let lastErr: Error | null = null;

  for (const base of BINANCE_KLINE_HOSTS) {
    try {
      raw = await fetchJsonWithTimeout<unknown[]>(`${base}?${qs.toString()}`);
      if (Array.isArray(raw) && raw.length > 0) break;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Binance fetch failed');
    }
  }

  if (!raw || !Array.isArray(raw) || raw.length === 0) {
    throw lastErr || new Error('No Binance data returned');
  }

  const candles: Candle[] = raw
    .map(row => {
      if (!Array.isArray(row) || row.length < 6) return null;
      const openTime = Number(row[0]);
      const open = roundPriceByMagnitude(Number(row[1]));
      const high = roundPriceByMagnitude(Number(row[2]));
      const low = roundPriceByMagnitude(Number(row[3]));
      const close = roundPriceByMagnitude(Number(row[4]));
      const volume = Math.round(Number(row[5]) || 0);
      if (!Number.isFinite(openTime) || !Number.isFinite(close) || close <= 0) return null;
      return {
        time: formatCandleLabel(openTime, timeframe),
        timestamp: openTime,
        open,
        high,
        low,
        close,
        volume
      };
    })
    .filter((c): c is Candle => c !== null)
    .sort((a, b) => a.timestamp - b.timestamp);

  return setCached(cacheKey, candles, ttlForTimeframe(timeframe));
}

// ---------------------------------------------------------------------------
// 2. Yahoo Finance (`yahoo-finance2` / `yf` + v8 Chart Host Failover)
//    Used for Forex (EURUSD=X, GBPUSD=X, USDJPY=X...), Commodities (GC=F), & Global Symbols
// ---------------------------------------------------------------------------
type YahooInterval = '1mo' | '1wk' | '1d' | '1h' | '15m';

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

function rangeDaysForYahooInterval(range: string): number {
  switch (range) {
    case '10y':
      return 3650;
    case '5y':
      return 1825;
    case '6mo':
      return 175;
    case '60d':
      return 58;
    default:
      return 365;
  }
}

async function fetchYahooRawSeries(
  yahooSymbol: string,
  interval: YahooInterval,
  range: string,
  period1Sec?: number,
  period2Sec?: number
): Promise<Candle[]> {
  const safeSym = sanitizeAsciiSymbol(yahooSymbol, true);
  if (!safeSym) throw new Error('Invalid Yahoo symbol');

  const cacheKey = `yf:${safeSym}:${interval}:${range}:${period1Sec || 0}:${period2Sec || 0}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const tfHint =
    interval === '1mo' ? '1M' : interval === '1wk' ? '1W' : interval === '1d' ? '1D' : interval === '15m' ? '15M' : '1H';

  const nowSec = Math.floor(Date.now() / 1000);
  const p1 = period1Sec && period2Sec ? Math.floor(period1Sec) : nowSec - rangeDaysForYahooInterval(range) * 86400;
  const p2 = period1Sec && period2Sec ? Math.ceil(period2Sec) : nowSec;

  // Primary: official `yahoo-finance2` (`yf.chart`) with cookie/crumb handling
  try {
    const yfRes = await yf.chart(safeSym, {
      period1: p1,
      period2: p2,
      interval,
      includePrePost: false
    });

    const quotes = yfRes?.quotes || [];
    const candles: Candle[] = [];
    for (const q of quotes) {
      const tsMs = q.date instanceof Date ? q.date.getTime() : Number(q.date) * 1000;
      const o = q.open;
      const h = q.high;
      const l = q.low;
      const c = q.close;
      if (
        !Number.isFinite(tsMs) ||
        o == null ||
        h == null ||
        l == null ||
        c == null ||
        !Number.isFinite(c) ||
        c <= 0
      ) {
        continue;
      }
      const openR = roundPriceByMagnitude(o);
      const closeR = roundPriceByMagnitude(c);
      const highR = roundPriceByMagnitude(Math.max(o, h, c));
      const lowR = roundPriceByMagnitude(Math.min(o, l, c));
      candles.push({
        time: formatCandleLabel(tsMs, tfHint),
        timestamp: tsMs,
        open: openR,
        high: highR,
        low: lowR,
        close: closeR,
        volume: Math.max(0, Math.round(q.volume || 0))
      });
    }

    if (candles.length > 0) {
      candles.sort((a, b) => a.timestamp - b.timestamp);
      return setCached(cacheKey, candles, ttlForTimeframe(tfHint));
    }
  } catch (err) {
    console.warn(`[yf.chart fallback -> HTTP v8] ${safeSym} ${interval}:`, err instanceof Error ? err.message : err);
  }

  // Fallback: direct Yahoo v8 Chart hosts
  const qs = new URLSearchParams({ interval, includePrePost: 'false' });
  if (period1Sec && period2Sec) {
    qs.set('period1', String(Math.floor(period1Sec)));
    qs.set('period2', String(Math.ceil(period2Sec)));
  } else {
    qs.set('range', range);
  }

  let json: YahooChartResponse | null = null;
  let lastErr: Error | null = null;
  for (const host of YAHOO_CHART_HOSTS) {
    try {
      json = await fetchJsonWithTimeout<YahooChartResponse>(
        `${host}/${encodeURIComponent(safeSym)}?${qs.toString()}`
      );
      if (json.chart?.result?.[0]?.timestamp?.length) break;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Yahoo v8 fetch failed');
    }
  }

  const result = json?.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) {
    throw lastErr || new Error('Empty Yahoo Finance series');
  }

  const candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const tsMs = Number(timestamps[i]) * 1000;
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    if (o == null || h == null || l == null || c == null || !Number.isFinite(c) || c <= 0) continue;
    candles.push({
      time: formatCandleLabel(tsMs, tfHint),
      timestamp: tsMs,
      open: roundPriceByMagnitude(o),
      high: roundPriceByMagnitude(Math.max(o, h, c)),
      low: roundPriceByMagnitude(Math.min(o, l, c)),
      close: roundPriceByMagnitude(c),
      volume: Math.max(0, Math.round(quote.volume?.[i] || 0))
    });
  }
  if (candles.length === 0) {
    throw new Error('Empty Yahoo Finance OHLCV candles');
  }
  candles.sort((a, b) => a.timestamp - b.timestamp);
  return setCached(cacheKey, candles, ttlForTimeframe(tfHint));
}

async function fetchYahooCandles(
  yahooSymbol: string,
  timeframe: string,
  limit: number,
  startTs?: number,
  endTs?: number
): Promise<Candle[]> {
  let fullSeries: Candle[];
  const hasWindow = Boolean(startTs && endTs && Number.isFinite(startTs) && Number.isFinite(endTs));

  if (timeframe === '1M') {
    fullSeries = await fetchYahooRawSeries(yahooSymbol, '1mo', '10y');
  } else if (timeframe === '1W') {
    fullSeries = await fetchYahooRawSeries(yahooSymbol, '1wk', '5y');
  } else if (timeframe === '1D') {
    fullSeries = await fetchYahooRawSeries(yahooSymbol, '1d', '5y');
  } else if (timeframe === '4H') {
    const hourly = await fetchYahooRawSeries(yahooSymbol, '1h', '6mo');
    fullSeries = aggregateHourlyTo4H(hourly);
  } else if (timeframe === '1H') {
    if (hasWindow && startTs && endTs && Date.now() - Math.min(startTs, endTs) < 700 * 86400000) {
      const span = Math.max(86400_000, Math.abs(endTs - startTs));
      const p1 = Math.floor((Math.min(startTs, endTs) - span * 0.1) / 1000);
      const p2 = Math.ceil((Math.max(startTs, endTs) + span * 0.1) / 1000);
      try {
        fullSeries = await fetchYahooRawSeries(yahooSymbol, '1h', '6mo', p1, p2);
      } catch {
        fullSeries = await fetchYahooRawSeries(yahooSymbol, '1h', '6mo');
      }
    } else {
      fullSeries = await fetchYahooRawSeries(yahooSymbol, '1h', '6mo');
    }
  } else {
    // 15M (Yahoo supports up to 60d lookback for 15m)
    if (hasWindow && startTs && endTs && Date.now() - Math.min(startTs, endTs) < 55 * 86400000) {
      const span = Math.max(3600_000 * 6, Math.abs(endTs - startTs));
      const p1 = Math.floor((Math.min(startTs, endTs) - span * 0.1) / 1000);
      const p2 = Math.ceil((Math.max(startTs, endTs) + span * 0.1) / 1000);
      try {
        fullSeries = await fetchYahooRawSeries(yahooSymbol, '15m', '60d', p1, p2);
      } catch {
        fullSeries = await fetchYahooRawSeries(yahooSymbol, '15m', '60d');
      }
    } else {
      fullSeries = await fetchYahooRawSeries(yahooSymbol, '15m', '60d');
    }
  }

  if (hasWindow && startTs && endTs) {
    // If requested historical window sits outside short intraday retention (e.g. >60d ago for 15M), fallback cleanly to daily for that range
    const earliest = fullSeries[0]?.timestamp ?? Infinity;
    if (Math.min(startTs, endTs) < earliest - 7 * 86400_000 && (timeframe === '15M' || timeframe === '1H' || timeframe === '4H')) {
      const dailyFallback = await fetchYahooRawSeries(yahooSymbol, '1d', '5y');
      return sliceWindowWithPadding(dailyFallback, startTs, endTs, 3, 3);
    }
    return sliceWindowWithPadding(fullSeries, startTs, endTs, 3, 3);
  }

  const safeLimit = Math.max(20, Math.min(500, Math.round(limit)));
  return fullSeries.slice(-safeLimit);
}

// ---------------------------------------------------------------------------
// 3. TSETMC Tehran Stock Exchange (api.tsetmc.com/docs REST APIs)
//    - /ClosingPrice/GetClosingPriceDailyList/:InsCode/:Top
//    - /ClosingPrice/GetClosingPriceInfo/:InsCode (live active session bar)
//    - /Index/GetIndexB2History/:InsCode (TEDPIX شاخص کل & market indices)
//    - /Instrument/GetInstrumentSearch/:query & /Instrument/GetInstrumentInfo/:InsCode
// ---------------------------------------------------------------------------
async function fetchTseAdjustedDaily(insCode: string): Promise<Candle[]> {
  const safeCode = sanitizeTseInsCode(insCode);
  if (!safeCode) throw new Error('Invalid TSE insCode');
  const cacheKey = `tse:daily:${safeCode}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const [dailyJson, infoJson] = await Promise.all([
    fetchTsetmcJson<{ closingPriceDaily?: TseDailyRow[] }>(
      `/ClosingPrice/GetClosingPriceDailyList/${encodeURIComponent(safeCode)}/2000`,
      13_000
    ).catch(() =>
      fetchTsetmcJson<{ closingPriceDaily?: TseDailyRow[] }>(
        `/ClosingPrice/GetClosingPriceDailyList/${encodeURIComponent(safeCode)}/0`,
        13_000
      )
    ),
    fetchTsetmcJson<{ closingPriceInfo?: TseClosingInfo }>(
      `/ClosingPrice/GetClosingPriceInfo/${encodeURIComponent(safeCode)}`,
      8_000
    ).catch(() => null)
  ]);

  const rawRows = dailyJson.closingPriceDaily || [];
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new Error('No TSETMC closing prices returned');
  }

  const mergedRows = mergeTseDailyWithClosingInfo(rawRows, infoJson?.closingPriceInfo);
  const adjusted = adjustTseDividendSplits(mergedRows);
  if (adjusted.length === 0) throw new Error('TSETMC adjustment produced empty series');
  return setCached(cacheKey, adjusted, 120_000);
}

async function fetchTseIndexDaily(indexCode: string): Promise<Candle[]> {
  const safeCode = sanitizeTseInsCode(indexCode);
  if (!safeCode) throw new Error('Invalid TSE index code');
  const cacheKey = `tse:index:${safeCode}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const json = await fetchTsetmcJson<{ indexB2?: TseIndexRow[] }>(
    `/Index/GetIndexB2History/${encodeURIComponent(safeCode)}`,
    13_000
  );
  const rows = json.indexB2 || [];
  const candles = convertTseIndexHistoryToCandles(rows);
  if (candles.length === 0) {
    throw new Error('No TSETMC index history returned');
  }
  return setCached(cacheKey, candles, 180_000);
}

async function fetchTseCandles(
  route: PresetAssetRoute,
  timeframe: string,
  limit: number,
  startTs?: number,
  endTs?: number
): Promise<{ candles: Candle[]; note: string }> {
  const insCode = route.tseInsCode || '';
  const daily = route.tseIsIndex
    ? await fetchTseIndexDaily(insCode)
    : await fetchTseAdjustedDaily(insCode);

  let series: Candle[];
  let note = route.tseIsIndex
    ? 'شاخص بورس تهران (TSETMC Index API)'
    : 'داده واقعی بورس تهران (TSETMC · تعدیل‌شده)';

  if (timeframe === '1M') {
    series = aggregateDailyToMonthly(daily, true);
  } else if (timeframe === '1W') {
    series = aggregateDailyToWeekly(daily, true);
  } else {
    series = daily;
    if (timeframe === '4H' || timeframe === '1H' || timeframe === '15M') {
      note = route.tseIsIndex
        ? 'شاخص بورس تهران (TSETMC · نمای روزانه)'
        : 'بورس تهران (TSETMC · سشن تک‌نوبته تعدیل‌شده)';
    }
  }

  if (startTs && endTs && Number.isFinite(startTs) && Number.isFinite(endTs)) {
    return { candles: sliceWindowWithPadding(series, startTs, endTs, 3, 3), note };
  }

  const safeLimit = Math.max(20, Math.min(500, Math.round(limit)));
  return { candles: series.slice(-safeLimit), note };
}

function defaultLimitForTimeframe(tf: string, marketType: MarketType): number {
  if (tf === '1M') return marketType === 'TSE_IRAN' ? 72 : 84;
  if (tf === '1W') return 140;
  if (tf === '1D') return 200;
  if (tf === '4H') return 180;
  if (tf === '1H') return 180;
  return 160;
}

async function loadCandlesForRoute(
  route: PresetAssetRoute,
  timeframe: string,
  limitRaw?: number,
  startTs?: number,
  endTs?: number
): Promise<{ candles: Candle[]; sourceLabel: string }> {
  const limit = limitRaw && Number.isFinite(limitRaw) ? limitRaw : defaultLimitForTimeframe(timeframe, route.marketType);

  if (route.marketType === 'CRYPTO' && route.binanceSymbol) {
    const candles = await fetchBinanceCandles(route.binanceSymbol, timeframe, limit, startTs, endTs);
    return { candles, sourceLabel: 'Binance Live' };
  }
  if ((route.marketType === 'COMMODITY' || route.marketType === 'FOREX') && route.yahooSymbol) {
    const candles = await fetchYahooCandles(route.yahooSymbol, timeframe, limit, startTs, endTs);
    const sourceLabel =
      route.marketType === 'FOREX'
        ? 'Yahoo Finance (yf · Forex Live)'
        : route.yahooSymbol === 'GC=F'
        ? 'Yahoo Finance (yf · COMEX Live)'
        : 'Yahoo Finance (yf · Global Live)';
    return { candles, sourceLabel };
  }
  if (route.marketType === 'TSE_IRAN' && route.tseInsCode) {
    const { candles, note } = await fetchTseCandles(route, timeframe, limit, startTs, endTs);
    return { candles, sourceLabel: note };
  }
  throw new Error('Unsupported asset route');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/market/candles', async (req, res) => {
    try {
      const assetId = String(req.query.assetId || '').trim().slice(0, 64);
      const tf = String(req.query.timeframe || '1D').trim().toUpperCase();
      const marketHint = typeof req.query.marketType === 'string' ? req.query.marketType : undefined;
      const symbolHint = typeof req.query.symbol === 'string' ? req.query.symbol.slice(0, 48) : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : undefined;
      const startTs = req.query.startTs ? Number(req.query.startTs) : undefined;
      const endTs = req.query.endTs ? Number(req.query.endTs) : undefined;

      if (!assetId || !VALID_TIMEFRAMES.has(tf)) {
        res.status(400).json({ ok: false, error: 'پارامتر نماد یا تایم‌فریم نامعتبر است.' });
        return;
      }

      const route = resolveRoute(assetId, marketHint, symbolHint);
      if (!route) {
        res.status(400).json({ ok: false, error: 'نماد درخواستی پشتیبانی نمی‌شود.' });
        return;
      }

      const { candles, sourceLabel } = await loadCandlesForRoute(route, tf, limit, startTs, endTs);
      res.json({
        ok: true,
        assetId: route.assetId,
        marketType: route.marketType,
        timeframe: tf,
        sourceLabel,
        candles
      });
    } catch (err) {
      console.error('[api/market/candles]', err instanceof Error ? err.message : err);
      res.status(502).json({ ok: false, error: 'خطا در دریافت داده‌های واقعی از سرور بازار' });
    }
  });

  app.get('/api/market/multi-tf', async (req, res) => {
    try {
      const assetId = String(req.query.assetId || '').trim().slice(0, 64);
      const marketHint = typeof req.query.marketType === 'string' ? req.query.marketType : undefined;
      const symbolHint = typeof req.query.symbol === 'string' ? req.query.symbol.slice(0, 48) : undefined;
      const tfParam = String(req.query.timeframes || '1M,1W,1D,4H,1H,15M').slice(0, 64);
      const timeframes = tfParam
        .split(',')
        .map(t => t.trim().toUpperCase())
        .filter(t => VALID_TIMEFRAMES.has(t));

      if (!assetId || timeframes.length === 0) {
        res.status(400).json({ ok: false, error: 'درخواست تایم‌فریم نامعتبر است.' });
        return;
      }

      const route = resolveRoute(assetId, marketHint, symbolHint);
      if (!route) {
        res.status(400).json({ ok: false, error: 'نماد درخواستی نامعتبر است.' });
        return;
      }

      const dataByTf: Record<string, Candle[]> = {};
      let sourceLabel = '';
      if (route.marketType === 'TSE_IRAN') {
        const results = await Promise.all(
          timeframes.map(async tf => {
            const r = await loadCandlesForRoute(route, tf);
            return { tf, ...r };
          })
        );
        for (const r of results) {
          dataByTf[r.tf] = r.candles;
          if (!sourceLabel) sourceLabel = r.sourceLabel;
        }
      } else {
        const settled = await Promise.allSettled(
          timeframes.map(async tf => {
            const r = await loadCandlesForRoute(route, tf);
            return { tf, ...r };
          })
        );
        for (const item of settled) {
          if (item.status === 'fulfilled') {
            dataByTf[item.value.tf] = item.value.candles;
            if (!sourceLabel) sourceLabel = item.value.sourceLabel;
          }
        }
      }

      if (Object.keys(dataByTf).length === 0) {
        res.status(502).json({ ok: false, error: 'دریافت سری‌های زمانی ناموفق بود.' });
        return;
      }

      res.json({
        ok: true,
        assetId: route.assetId,
        marketType: route.marketType,
        sourceLabel,
        dataByTf
      });
    } catch (err) {
      console.error('[api/market/multi-tf]', err instanceof Error ? err.message : err);
      res.status(502).json({ ok: false, error: 'خطا در دریافت داده‌های چندتایم‌فریمی' });
    }
  });

  app.get('/api/market/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 32);
      if (q.length < 1) {
        res.json({ ok: true, results: [] });
        return;
      }

      const cacheKey = `search:v2:${q.toLowerCase()}`;
      const cached = getCached<unknown[]>(cacheKey);
      if (cached) {
        res.json({ ok: true, results: cached });
        return;
      }

      interface SearchResultItem {
        id: string;
        name: string;
        symbol: string;
        marketType: MarketType;
        maxAllowedDegree: number;
        descriptionFa: string;
      }

      const results: SearchResultItem[] = [];
      const seenIds = new Set<string>();
      const pushUnique = (item: SearchResultItem) => {
        if (seenIds.has(item.id)) return;
        seenIds.add(item.id);
        results.push(item);
      };

      const hasPersianChars = /[\u0600-\u06FF]/.test(q);
      const qLower = q.toLowerCase();
      const fxDirect = !hasPersianChars ? normalizeForexOrGlobalQuery(q) : null;
      const numericIns = sanitizeTseInsCode(q);

      // Quick match for Tehran Overall Index (شاخص کل)
      if (
        qLower.includes('شاخص') ||
        qLower.includes('tedpix') ||
        qLower === 'بورس' ||
        q === '32097828799138957'
      ) {
        pushUnique({
          id: 'TSE_TEDPIX',
          name: 'شاخص کل بورس تهران (TEDPIX)',
          symbol: 'شاخص کل (TSE)',
          marketType: 'TSE_IRAN',
          maxAllowedDegree: 4,
          descriptionFa: 'شاخص کل بورس اوراق بهادار تهران — TSETMC Index API'
        });
      }

      // Direct Forex / Global pair normalization (e.g. EURUSD, GBP/USD, USDJPY, DXY)
      if (fxDirect) {
        pushUnique({
          id: fxDirect.assetId,
          name: fxDirect.name,
          symbol: fxDirect.pairSymbol,
          marketType: fxDirect.marketType,
          maxAllowedDegree: fxDirect.marketType === 'FOREX' ? 8 : 6,
          descriptionFa: fxDirect.descriptionFa
        });
      }

      // 1. TSETMC Instrument Search (+ exact InsCode lookup if numeric)
      const tsePromise = numericIns
        ? fetchTsetmcJson<{
            instrumentInfo?: { insCode?: string; lVal18AFC?: string; lVal30?: string };
          }>(`/Instrument/GetInstrumentInfo/${encodeURIComponent(numericIns)}`, 8_000)
            .then(info => ({
              instrumentSearch: info.instrumentInfo?.lVal18AFC
                ? [
                    {
                      insCode: info.instrumentInfo.insCode || numericIns,
                      lVal18AFC: info.instrumentInfo.lVal18AFC,
                      lVal30: info.instrumentInfo.lVal30
                    }
                  ]
                : []
            }))
            .catch(() => null)
        : fetchTsetmcJson<{
            instrumentSearch?: Array<{
              insCode?: string;
              lVal18AFC?: string;
              lVal30?: string;
              cSecVal?: string;
              last?: number;
            }>;
          }>(`/Instrument/GetInstrumentSearch/${encodeURIComponent(q)}`, 8_000).catch(() => null);

      // 2. Yahoo Finance (`yf.search`) for Forex & global equities/indices/commodities
      const yahooQueryTerm = fxDirect ? fxDirect.yahooSymbol : q;
      const yahooPromise = !hasPersianChars
        ? yf
            .search(yahooQueryTerm, { quotesCount: 8, newsCount: 0 })
            .then(r => ({ quotes: r.quotes }))
            .catch(() =>
              fetchJsonWithTimeout<{
                quotes?: Array<{
                  symbol?: string;
                  shortname?: string;
                  longname?: string;
                  quoteType?: string;
                  exchange?: string;
                }>;
              }>(
                `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(yahooQueryTerm)}&quotesCount=8&newsCount=0`,
                8_000
              ).catch(() => null)
            )
        : Promise.resolve(null);

      // 3. Quick Crypto USDT match if ASCII query (skip when query is a direct Forex pair like EURUSD)
      const upperAscii = q.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const candidatePair = upperAscii.endsWith('USDT') ? upperAscii : `${upperAscii}USDT`;
      const binancePromise =
        !hasPersianChars && !fxDirect && /^[A-Z0-9]{4,18}$/.test(candidatePair)
          ? fetchJsonWithTimeout<{ symbol?: string; price?: string }>(
              `https://data-api.binance.vision/api/v3/ticker/price?symbol=${encodeURIComponent(candidatePair)}`,
              5_000
            ).catch(() => null)
          : Promise.resolve(null);

      const [tseData, yahooData, binanceData] = await Promise.all([tsePromise, yahooPromise, binancePromise]);

      if (binanceData?.symbol) {
        pushUnique({
          id: `BINANCE_${binanceData.symbol}`,
          name: `${binanceData.symbol.replace(/USDT$/, '')} / Tether`,
          symbol: `${binanceData.symbol.replace(/USDT$/, '')}/USDT`,
          marketType: 'CRYPTO',
          maxAllowedDegree: 8,
          descriptionFa: `بایننس اسپات — قیمت لحظه‌ای ${binanceData.price || ''}`
        });
      }

      if (tseData?.instrumentSearch) {
        let tseAdded = 0;
        for (const item of tseData.instrumentSearch) {
          const ins = sanitizeTseInsCode(String(item.insCode || ''));
          const ticker = String(item.lVal18AFC || '').trim();
          const title = String(item.lVal30 || ticker).trim();
          if (!ins || !ticker) continue;
          // Skip numbered bond/rights derivatives where ticker ends with digits unless query has digits
          if (/\d+$/.test(ticker) && !/\d+$/.test(q)) continue;
          pushUnique({
            id: `TSE_INS_${ins}`,
            name: title,
            symbol: `${ticker} (TSE)`,
            marketType: 'TSE_IRAN',
            maxAllowedDegree: 4,
            descriptionFa: `بورس تهران (TSETMC) — ${title} (تعدیل‌شده)`
          });
          tseAdded++;
          if (tseAdded >= 6) break;
        }
      }

      if (yahooData?.quotes) {
        for (const qtRaw of yahooData.quotes) {
          const qt = qtRaw as {
            symbol?: string;
            shortname?: string;
            longname?: string;
            quoteType?: string;
            exchange?: string;
          };
          const sym = String(qt.symbol || '').trim();
          if (!sym || !sanitizeAsciiSymbol(sym, true)) continue;
          const isFx = qt.quoteType === 'CURRENCY' || isForexSymbolOrPair(sym) || sym === 'DX-Y.NYB';
          const mappedId = sym === 'EURUSD=X' ? 'EURUSD' : sym === 'GC=F' ? 'XAUUSD' : `YAHOO_${sym}`;
          const prettySym =
            sym.endsWith('=X') && sym.length === 8 ? `${sym.slice(0, 3)}/${sym.slice(3, 6)}` : sym;
          const label = String(qt.shortname || qt.longname || prettySym).trim();
          pushUnique({
            id: mappedId,
            name: label,
            symbol: prettySym,
            marketType: isFx ? 'FOREX' : 'COMMODITY',
            maxAllowedDegree: isFx ? 8 : 6,
            descriptionFa: isFx
              ? `فارکس (${qt.exchange || 'Yahoo Finance · yf'})`
              : `بازار جهانی (${qt.exchange || qt.quoteType || 'Yahoo Finance · yf'})`
          });
          if (results.length >= 12) break;
        }
      }

      setCached(cacheKey, results, 10 * 60_000);
      res.json({ ok: true, results });
    } catch (err) {
      console.error('[api/market/search]', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'جستجوی نماد با خطا مواجه شد.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('[FEI Studio Server] Listening on http://0.0.0.0:3000');
  });
}

startServer().catch(err => {
  console.error('[FEI Studio Server] Fatal startup error:', err);
  process.exit(1);
});

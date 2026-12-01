/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Full-Stack Real Market Data Proxy & Vite Server (Port 3000)
 * Fetches verified live OHLCV from Binance, Yahoo Finance (COMEX/FX/Indices),
 * and TSETMC (Tehran Stock Exchange with backward split/dividend adjustment).
 */

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Candle } from './src/types/elliott.ts';
import {
  adjustTseDividendSplits,
  aggregateDailyToMonthly,
  aggregateDailyToWeekly,
  aggregateHourlyTo4H,
  formatCandleLabel,
  roundPriceByMagnitude,
  sliceWindowWithPadding
} from './src/engine/marketAggregation.ts';
import type { TseDailyRow } from './src/engine/marketAggregation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type MarketType = 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY';

interface PresetAssetRoute {
  assetId: string;
  marketType: MarketType;
  binanceSymbol?: string;
  yahooSymbol?: string;
  tseInsCode?: string;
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
    marketType: 'COMMODITY',
    yahooSymbol: 'EURUSD=X',
    name: 'یورو / دلار (EUR/USD)',
    symbol: 'EUR/USD'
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
  cacheStore.set(key, { expiresAt: Date.now() + ttlMs, data });
  return data;
}

function ttlForTimeframe(tf: string): number {
  if (tf === '15M' || tf === '1H') return 45_000;
  if (tf === '4H' || tf === '1D') return 120_000;
  return 300_000;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 11_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'FEI-Elliott-Studio/1.0'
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

function sanitizeAsciiSymbol(raw: string, allowYahooPunct = false): string {
  const cleaned = raw.trim().toUpperCase();
  const pattern = allowYahooPunct ? /^[A-Z0-9.=^_-]{1,24}$/ : /^[A-Z0-9]{2,20}$/;
  return pattern.test(cleaned) ? cleaned : '';
}

function sanitizeTseInsCode(raw: string): string {
  const cleaned = raw.trim();
  return /^\d{10,22}$/.test(cleaned) ? cleaned : '';
}

function resolveRoute(assetIdRaw: string, marketTypeHint?: string, symbolHint?: string): PresetAssetRoute | null {
  const assetId = assetIdRaw.trim();
  if (PRESET_ASSETS[assetId]) return PRESET_ASSETS[assetId];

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
    return {
      assetId,
      marketType: 'COMMODITY',
      yahooSymbol: sym,
      name: symbolHint || sym,
      symbol: symbolHint || sym
    };
  }

  if (marketTypeHint === 'CRYPTO') {
    const sym = sanitizeAsciiSymbol(assetId, false);
    if (sym) {
      return { assetId: sym, marketType: 'CRYPTO', binanceSymbol: sym, name: sym, symbol: sym };
    }
  }
  if (marketTypeHint === 'COMMODITY') {
    const sym = sanitizeAsciiSymbol(assetId, true);
    if (sym) {
      return { assetId: sym, marketType: 'COMMODITY', yahooSymbol: sym, name: sym, symbol: sym };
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
  const interval = BINANCE_INTERVAL_MAP[timeframe] || '1d';
  const safeLimit = Math.max(20, Math.min(1000, limit));
  const cacheKey = `binance:${symbol}:${timeframe}:${safeLimit}:${startTs || 0}:${endTs || 0}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    symbol: sanitizeAsciiSymbol(symbol),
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

  const hosts = ['https://data-api.binance.vision/api/v3/klines', 'https://api.binance.com/api/v3/klines'];
  let raw: unknown[] | null = null;
  let lastErr: Error | null = null;

  for (const base of hosts) {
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
// 2. Yahoo Finance Chart API (Gold COMEX GC=F, Forex, Global Equities/Indices)
// ---------------------------------------------------------------------------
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

async function fetchYahooRawSeries(yahooSymbol: string, interval: string, range: string, period1Sec?: number, period2Sec?: number): Promise<Candle[]> {
  const safeSym = sanitizeAsciiSymbol(yahooSymbol, true);
  if (!safeSym) throw new Error('Invalid Yahoo symbol');
  const cacheKey = `yahoo:${safeSym}:${interval}:${range}:${period1Sec || 0}:${period2Sec || 0}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({ interval, includePrePost: 'false' });
  if (period1Sec && period2Sec) {
    qs.set('period1', String(Math.floor(period1Sec)));
    qs.set('period2', String(Math.ceil(period2Sec)));
  } else {
    qs.set('range', range);
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(safeSym)}?${qs.toString()}`;
  const json = await fetchJsonWithTimeout<YahooChartResponse>(url);
  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) {
    throw new Error('Empty Yahoo Finance series');
  }

  const tfHint =
    interval === '1mo' ? '1M' : interval === '1wk' ? '1W' : interval === '1d' ? '1D' : interval === '15m' ? '15M' : '1H';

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
    // If requested historical window sits outside short intraday retention (e.g. >60d ago for 15M), fallback cleanly to hourly/daily for that historical range
    const earliest = fullSeries[0]?.timestamp ?? Infinity;
    if (Math.min(startTs, endTs) < earliest - 7 * 86400_000 && (timeframe === '15M' || timeframe === '1H' || timeframe === '4H')) {
      const dailyFallback = await fetchYahooRawSeries(yahooSymbol, '1d', '5y');
      return sliceWindowWithPadding(dailyFallback, startTs, endTs, 3, 3);
    }
    return sliceWindowWithPadding(fullSeries, startTs, endTs, 3, 3);
  }

  const safeLimit = Math.max(20, Math.min(500, limit));
  return fullSeries.slice(-safeLimit);
}

// ---------------------------------------------------------------------------
// 3. TSETMC Tehran Stock Exchange (Split/Dividend Adjusted Real Daily/Weekly/Monthly)
// ---------------------------------------------------------------------------
async function fetchTseAdjustedDaily(insCode: string): Promise<Candle[]> {
  const safeCode = sanitizeTseInsCode(insCode);
  if (!safeCode) throw new Error('Invalid TSE insCode');
  const cacheKey = `tse:daily:${safeCode}`;
  const cached = getCached<Candle[]>(cacheKey);
  if (cached) return cached;

  const url = `https://cdn.tsetmc.com/api/ClosingPrice/GetClosingPriceDailyList/${encodeURIComponent(safeCode)}/1500`;
  const json = await fetchJsonWithTimeout<{ closingPriceDaily?: TseDailyRow[] }>(url, 13_000);
  const rows = json.closingPriceDaily || [];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('No TSETMC closing prices returned');
  }

  const adjusted = adjustTseDividendSplits(rows);
  if (adjusted.length === 0) throw new Error('TSETMC adjustment produced empty series');
  return setCached(cacheKey, adjusted, 180_000);
}

async function fetchTseCandles(
  insCode: string,
  timeframe: string,
  limit: number,
  startTs?: number,
  endTs?: number
): Promise<{ candles: Candle[]; note: string }> {
  const daily = await fetchTseAdjustedDaily(insCode);
  let series: Candle[];
  let note = 'داده واقعی بورس تهران (TSETMC · تعدیل‌شده)';

  if (timeframe === '1M') {
    series = aggregateDailyToMonthly(daily, true);
  } else if (timeframe === '1W') {
    series = aggregateDailyToWeekly(daily, true);
  } else {
    series = daily;
    if (timeframe === '4H' || timeframe === '1H' || timeframe === '15M') {
      note = 'بورس تهران (TSETMC · سشن تک‌نوبته تعدیل‌شده)';
    }
  }

  if (startTs && endTs && Number.isFinite(startTs) && Number.isFinite(endTs)) {
    return { candles: sliceWindowWithPadding(series, startTs, endTs, 3, 3), note };
  }

  const safeLimit = Math.max(20, Math.min(500, limit));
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
  if (route.marketType === 'COMMODITY' && route.yahooSymbol) {
    const candles = await fetchYahooCandles(route.yahooSymbol, timeframe, limit, startTs, endTs);
    return { candles, sourceLabel: route.yahooSymbol === 'GC=F' ? 'COMEX Live' : 'Global Live' };
  }
  if (route.marketType === 'TSE_IRAN' && route.tseInsCode) {
    const { candles, note } = await fetchTseCandles(route.tseInsCode, timeframe, limit, startTs, endTs);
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
      const assetId = String(req.query.assetId || '').trim();
      const tf = String(req.query.timeframe || '1D').trim().toUpperCase();
      const marketHint = typeof req.query.marketType === 'string' ? req.query.marketType : undefined;
      const symbolHint = typeof req.query.symbol === 'string' ? req.query.symbol : undefined;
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
      const assetId = String(req.query.assetId || '').trim();
      const marketHint = typeof req.query.marketType === 'string' ? req.query.marketType : undefined;
      const symbolHint = typeof req.query.symbol === 'string' ? req.query.symbol : undefined;
      const tfParam = String(req.query.timeframes || '1M,1W,1D,4H,1H,15M');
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

      // Deduplicate TSE sub-daily fetches cleanly since they share the same adjusted daily source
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

      const cacheKey = `search:${q.toLowerCase()}`;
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
      const hasPersianChars = /[\u0600-\u06FF]/.test(q);

      // 1. Search TSETMC Tehran Stock Exchange (when Persian or always in parallel)
      const tsePromise = fetchJsonWithTimeout<{
        instrumentSearch?: Array<{
          insCode?: string;
          lVal18AFC?: string;
          lVal30?: string;
          cSecVal?: string;
          last?: number;
        }>;
      }>(`https://cdn.tsetmc.com/api/Instrument/GetInstrumentSearch/${encodeURIComponent(q)}`, 8000).catch(() => null);

      // 2. Search Yahoo Finance global symbols if ASCII query
      const yahooPromise = !hasPersianChars
        ? fetchJsonWithTimeout<{
            quotes?: Array<{
              symbol?: string;
              shortname?: string;
              longname?: string;
              quoteType?: string;
              exchange?: string;
            }>;
          }>(
            `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=6&newsCount=0`,
            8000
          ).catch(() => null)
        : Promise.resolve(null);

      // 3. Quick Crypto USDT match if ASCII query (verify ticker existence on Binance)
      const upperAscii = q.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const candidatePair = upperAscii.endsWith('USDT') ? upperAscii : `${upperAscii}USDT`;
      const binancePromise =
        !hasPersianChars && /^[A-Z0-9]{4,18}$/.test(candidatePair)
          ? fetchJsonWithTimeout<{ symbol?: string; price?: string }>(
              `https://data-api.binance.vision/api/v3/ticker/price?symbol=${encodeURIComponent(candidatePair)}`,
              5000
            ).catch(() => null)
          : Promise.resolve(null);

      const [tseData, yahooData, binanceData] = await Promise.all([tsePromise, yahooPromise, binancePromise]);

      if (binanceData?.symbol) {
        results.push({
          id: `BINANCE_${binanceData.symbol}`,
          name: `${binanceData.symbol.replace(/USDT$/, '')} / Tether`,
          symbol: `${binanceData.symbol.replace(/USDT$/, '')}/USDT`,
          marketType: 'CRYPTO',
          maxAllowedDegree: 8,
          descriptionFa: `بایننس اسپات — قیمت لحظه‌ای ${binanceData.price || ''}`
        });
      }

      if (tseData?.instrumentSearch) {
        const seenIns = new Set<string>();
        for (const item of tseData.instrumentSearch) {
          const ins = String(item.insCode || '').trim();
          const ticker = String(item.lVal18AFC || '').trim();
          const title = String(item.lVal30 || ticker).trim();
          if (!ins || !ticker || seenIns.has(ins)) continue;
          // Skip numbered bond/rights derivatives where ticker ends with digits unless exact match
          if (/\d+$/.test(ticker) && !/\d+$/.test(q)) continue;
          seenIns.add(ins);
          results.push({
            id: `TSE_INS_${ins}`,
            name: title,
            symbol: `${ticker} (TSE)`,
            marketType: 'TSE_IRAN',
            maxAllowedDegree: 4,
            descriptionFa: `بورس تهران — ${title} (تعدیل‌شده)`
          });
          if (results.length >= 6) break;
        }
      }

      if (yahooData?.quotes) {
        for (const qt of yahooData.quotes) {
          const sym = String(qt.symbol || '').trim();
          if (!sym || !sanitizeAsciiSymbol(sym, true)) continue;
          const label = String(qt.shortname || qt.longname || sym).trim();
          results.push({
            id: `YAHOO_${sym}`,
            name: label,
            symbol: sym,
            marketType: 'COMMODITY',
            maxAllowedDegree: 6,
            descriptionFa: `بازار جهانی (${qt.exchange || qt.quoteType || 'Yahoo Finance'})`
          });
          if (results.length >= 10) break;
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

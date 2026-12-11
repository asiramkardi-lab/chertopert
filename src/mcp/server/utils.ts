/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Shared MCP Tool Output & Error Formatting Utilities
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Candle, MarketType } from '../../types/elliott.ts';
import {
  SUPPORTED_ASSETS,
  generateAllTimeframesForAsset,
  generateRealisticCandles
} from '../../data/sampleMarketData.ts';
import {
  PRESET_ASSETS,
  VALID_TIMEFRAMES,
  loadCandlesForRoute,
  loadMultiTfForRoute,
  resolveRoute
} from '../../server/marketProxy.ts';

export function okToolResult(summary: string, data: unknown): CallToolResult {
  const safeJson = JSON.stringify(data, null, 2);
  return {
    content: [
      {
        type: 'text',
        text: `${summary}\n\n${safeJson}`
      }
    ]
  };
}

export function errToolResult(message: string, details?: Record<string, unknown>): CallToolResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: details ? `${message}\n${JSON.stringify(details, null, 2)}` : message
      }
    ]
  };
}

export function inferMarketTypeForAsset(assetId: string, hint?: MarketType): MarketType {
  if (hint) return hint;
  const known = SUPPORTED_ASSETS.find(a => a.id === assetId);
  if (known) return known.marketType;
  const preset = PRESET_ASSETS[assetId];
  if (preset) return preset.marketType;
  if (assetId.startsWith('TSE_')) return 'TSE_IRAN';
  if (assetId.startsWith('BINANCE_') || assetId.endsWith('USDT')) return 'CRYPTO';
  if (assetId === 'XAUUSD' || assetId.startsWith('YAHOO_GC')) return 'COMMODITY';
  return 'FOREX';
}

export async function resolveServerCandles(params: {
  assetId: string;
  timeframe: string;
  count?: number;
  candles?: Candle[];
  useLiveMarket?: boolean;
  marketType?: MarketType;
  symbolHint?: string;
}): Promise<{ candles: Candle[]; source: 'PROVIDED' | 'LIVE_MARKET' | 'SYNTHETIC_FALLBACK'; sourceLabel: string }> {
  if (params.candles && params.candles.length > 0) {
    return { candles: params.candles, source: 'PROVIDED', sourceLabel: 'Caller-provided OHLCV' };
  }
  const tf = VALID_TIMEFRAMES.has(params.timeframe) ? params.timeframe : '1D';
  const count = params.count ?? 160;

  if (params.useLiveMarket) {
    const route = resolveRoute(params.assetId, params.marketType, params.symbolHint);
    if (route) {
      try {
        const live = await loadCandlesForRoute(route, tf, count);
        if (live.candles.length >= 10) {
          return { candles: live.candles, source: 'LIVE_MARKET', sourceLabel: live.sourceLabel };
        }
      } catch {
        // Safe deterministic fallback below
      }
    }
  }

  return {
    candles: generateRealisticCandles(params.assetId, tf, count),
    source: 'SYNTHETIC_FALLBACK',
    sourceLabel: 'FEI Deterministic Fractal Dataset'
  };
}

export async function resolveServerMultiTf(params: {
  assetId: string;
  candlesByTf?: Record<string, Candle[]>;
  useLiveMarket?: boolean;
  marketType?: MarketType;
  timeframes?: string[];
}): Promise<{
  candlesByTf: Record<string, Candle[]>;
  source: 'PROVIDED' | 'LIVE_MARKET' | 'SYNTHETIC_FALLBACK';
  sourceLabel: string;
}> {
  if (params.candlesByTf && Object.keys(params.candlesByTf).length > 0) {
    return {
      candlesByTf: params.candlesByTf,
      source: 'PROVIDED',
      sourceLabel: 'Caller-provided Multi-TF OHLCV'
    };
  }
  const tfs = (params.timeframes && params.timeframes.length > 0
    ? params.timeframes
    : ['1M', '1W', '1D', '4H', '1H', '15M']
  ).filter(t => VALID_TIMEFRAMES.has(t));

  if (params.useLiveMarket) {
    const route = resolveRoute(params.assetId, params.marketType);
    if (route) {
      try {
        const live = await loadMultiTfForRoute(route, tfs);
        if (Object.keys(live.dataByTf).length > 0) {
          // Fill any missing TFs smoothly from deterministic fractal generator
          const fallback = generateAllTimeframesForAsset(params.assetId, tfs);
          return {
            candlesByTf: { ...fallback, ...live.dataByTf },
            source: 'LIVE_MARKET',
            sourceLabel: live.sourceLabel
          };
        }
      } catch {
        // Fallback below
      }
    }
  }

  return {
    candlesByTf: generateAllTimeframesForAsset(params.assetId, tfs),
    source: 'SYNTHETIC_FALLBACK',
    sourceLabel: 'FEI Multi-Timeframe Deterministic Fractal Dataset'
  };
}

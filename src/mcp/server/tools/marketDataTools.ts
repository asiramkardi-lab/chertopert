/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 1: Live & Synthetic Market Data, Symbol Normalization,
 * OHLCV Aggregation, Window Slicing & TSE Dividend/Split Adjustment.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  SUPPORTED_ASSETS,
  TIMEFRAME_LABELS_FA,
  TIMEFRAME_MINUTES,
  generateAllTimeframesForAsset,
  generateRealisticCandles,
  getHigherTimeframe,
  getLowerTimeframe
} from '../../../data/sampleMarketData.ts';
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
  parseTseDateEvenToUtcMs,
  roundPriceByMagnitude,
  sliceWindowWithPadding
} from '../../../engine/marketAggregation.ts';
import {
  PRESET_ASSETS,
  VALID_TIMEFRAMES,
  loadCandlesForRoute,
  loadMultiTfForRoute,
  resolveRoute,
  searchMarketSymbols
} from '../../../server/marketProxy.ts';
import { AssetIdSchema, CandlesArraySchema, MarketTypeSchema, TimeframeSchema } from '../../schemas.ts';
import { errToolResult, okToolResult } from '../utils.ts';

export function registerMarketDataTools(server: McpServer): void {
  server.registerTool(
    'market_list_presets',
    {
      title: 'List Market Presets & Timeframe Metadata',
      description:
        'Returns built-in preset assets (Crypto, Forex, Commodities, TSE Iran), live proxy routing capability, and timeframe interval mappings.',
      inputSchema: {
        marketType: MarketTypeSchema.optional().describe('Optional filter by market type')
      },
      annotations: {
        title: 'List Presets',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ marketType }) => {
      const assets = SUPPORTED_ASSETS.filter(a => !marketType || a.marketType === marketType).map(a => ({
        ...a,
        proxySupported: Boolean(PRESET_ASSETS[a.id])
      }));
      return okToolResult(`Listed ${assets.length} supported market presets.`, {
        assets,
        validTimeframes: Array.from(VALID_TIMEFRAMES),
        timeframeMinutes: TIMEFRAME_MINUTES,
        timeframeLabelsFa: TIMEFRAME_LABELS_FA
      });
    }
  );

  server.registerTool(
    'market_search_assets',
    {
      title: 'Search Live Assets (TSETMC, Binance, Yahoo Finance)',
      description:
        'Searches live tickers across Tehran Stock Exchange (TSETMC + TEDPIX), Binance Spot Crypto, Forex pairs, and global equities/commodities.',
      inputSchema: {
        query: z.string().trim().min(1).max(48).describe('Ticker, Persian name, Forex pair (EURUSD), or TSE insCode')
      },
      annotations: {
        title: 'Search Live Assets',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ query }) => {
      try {
        const results = await searchMarketSymbols(query);
        return okToolResult(`Found ${results.length} matching market instruments for "${query}".`, {
          query,
          count: results.length,
          results
        });
      } catch (err) {
        return errToolResult(`Asset search failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    }
  );

  server.registerTool(
    'market_get_candles',
    {
      title: 'Get OHLCV Candles (Live or Deterministic Fallback)',
      description:
        'Fetches live OHLCV candles from Binance/Yahoo/TSETMC when available, or returns deterministic fractal candles. Supports exact historical [startTs, endTs] window slicing.',
      inputSchema: {
        assetId: AssetIdSchema.default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        limit: z.number().int().min(10).max(500).default(160),
        startTs: z.number().finite().optional().describe('Optional window start Unix timestamp (ms)'),
        endTs: z.number().finite().optional().describe('Optional window end Unix timestamp (ms)'),
        marketType: MarketTypeSchema.optional(),
        symbolHint: z.string().max(48).optional(),
        preferLive: z.boolean().default(true).describe('Try live market API first before synthetic fallback')
      },
      annotations: {
        title: 'Get OHLCV Candles',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ assetId, timeframe, limit, startTs, endTs, marketType, symbolHint, preferLive }) => {
      if (preferLive) {
        const route = resolveRoute(assetId, marketType, symbolHint);
        if (route) {
          try {
            const { candles, sourceLabel } = await loadCandlesForRoute(route, timeframe, limit, startTs, endTs);
            return okToolResult(`Loaded ${candles.length} live ${timeframe} candles for ${route.assetId} (${sourceLabel}).`, {
              assetId: route.assetId,
              marketType: route.marketType,
              timeframe,
              source: 'LIVE_MARKET',
              sourceLabel,
              candleCount: candles.length,
              candles
            });
          } catch {
            // Fall through to deterministic synthetic series
          }
        }
      }
      const fallback = generateRealisticCandles(assetId, timeframe, limit);
      const sliced =
        startTs !== undefined && endTs !== undefined
          ? sliceWindowWithPadding(fallback, startTs, endTs, 3, 3)
          : fallback;
      return okToolResult(`Generated ${sliced.length} deterministic ${timeframe} candles for ${assetId}.`, {
        assetId,
        marketType: marketType || 'CRYPTO',
        timeframe,
        source: 'SYNTHETIC_FALLBACK',
        sourceLabel: 'FEI Deterministic Fractal Generator',
        candleCount: sliced.length,
        candles: sliced
      });
    }
  );

  server.registerTool(
    'market_get_multi_tf',
    {
      title: 'Get Multi-Timeframe OHLCV Dataset',
      description:
        'Retrieves synchronized multi-timeframe OHLCV data (1M, 1W, 1D, 4H, 1H, 15M) plus lower/higher timeframe stepping helpers.',
      inputSchema: {
        assetId: AssetIdSchema.default('BTCUSDT'),
        timeframes: z.array(TimeframeSchema).min(1).max(6).default(['1M', '1W', '1D', '4H', '1H', '15M']),
        marketType: MarketTypeSchema.optional(),
        preferLive: z.boolean().default(true)
      },
      annotations: {
        title: 'Get Multi-TF Data',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ assetId, timeframes, marketType, preferLive }) => {
      let dataByTf: Record<string, ReturnType<typeof generateRealisticCandles>> = {};
      let sourceLabel = 'FEI Deterministic Multi-TF';
      let source: 'LIVE_MARKET' | 'SYNTHETIC_FALLBACK' = 'SYNTHETIC_FALLBACK';

      if (preferLive) {
        const route = resolveRoute(assetId, marketType);
        if (route) {
          try {
            const live = await loadMultiTfForRoute(route, timeframes);
            const base = generateAllTimeframesForAsset(assetId, timeframes);
            dataByTf = { ...base, ...live.dataByTf };
            sourceLabel = live.sourceLabel;
            source = 'LIVE_MARKET';
          } catch {
            dataByTf = generateAllTimeframesForAsset(assetId, timeframes);
          }
        } else {
          dataByTf = generateAllTimeframesForAsset(assetId, timeframes);
        }
      } else {
        dataByTf = generateAllTimeframesForAsset(assetId, timeframes);
      }

      const summary = Object.fromEntries(
        timeframes.map(tf => [
          tf,
          {
            count: dataByTf[tf]?.length ?? 0,
            lowerTimeframe: getLowerTimeframe(tf),
            higherTimeframe: getHigherTimeframe(tf)
          }
        ])
      );

      return okToolResult(`Loaded multi-TF series (${Object.keys(summary).join(', ')}) for ${assetId}.`, {
        assetId,
        source,
        sourceLabel,
        timeframeSummary: summary,
        dataByTf
      });
    }
  );

  server.registerTool(
    'market_generate_fractal_candles',
    {
      title: 'Generate Deterministic Elliott Fractal OHLCV Series',
      description:
        'Generates seeded deterministic multi-wave OHLCV data for offline analysis, testing, and no-lookahead simulation.',
      inputSchema: {
        assetId: AssetIdSchema.default('BTCUSDT'),
        timeframe: TimeframeSchema.optional().describe('If omitted, returns all 6 timeframes'),
        count: z.number().int().min(20).max(500).default(150)
      },
      annotations: {
        title: 'Generate Synthetic Candles',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ assetId, timeframe, count }) => {
      if (timeframe) {
        const candles = generateRealisticCandles(assetId, timeframe, count);
        return okToolResult(`Generated ${candles.length} deterministic ${timeframe} candles for ${assetId}.`, {
          assetId,
          timeframe,
          lowerTimeframe: getLowerTimeframe(timeframe),
          higherTimeframe: getHigherTimeframe(timeframe),
          candles
        });
      }
      const allTfs = ['1M', '1W', '1D', '4H', '1H', '15M'];
      const dataByTf = generateAllTimeframesForAsset(assetId, allTfs);
      return okToolResult(`Generated full 6-timeframe deterministic fractal dataset for ${assetId}.`, {
        assetId,
        countsByTf: Object.fromEntries(Object.entries(dataByTf).map(([k, v]) => [k, v.length])),
        dataByTf
      });
    }
  );

  server.registerTool(
    'market_normalize_symbol',
    {
      title: 'Normalize Forex/Global Symbol & Price Precision',
      description:
        'Normalizes Forex/global instrument queries (e.g. eurusd, GBP/USD, DXY), checks Forex pair formatting, formats candle timestamps, and rounds price by magnitude.',
      inputSchema: {
        query: z.string().trim().min(1).max(64).describe('Raw symbol or currency pair query'),
        samplePrice: z.number().finite().positive().optional(),
        timestampMs: z.number().finite().optional(),
        timeframe: TimeframeSchema.default('1D')
      },
      annotations: {
        title: 'Normalize Market Symbol',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ query, samplePrice, timestampMs, timeframe }) => {
      const normalized = normalizeForexOrGlobalQuery(query);
      const isForex = isForexSymbolOrPair(query);
      const roundedPrice = samplePrice !== undefined ? roundPriceByMagnitude(samplePrice) : undefined;
      const formattedLabel =
        timestampMs !== undefined ? formatCandleLabel(timestampMs, timeframe) : undefined;
      return okToolResult(`Normalized query "${query}".`, {
        query,
        isForexSymbolOrPair: isForex,
        normalized,
        roundedPrice,
        formattedLabel
      });
    }
  );

  server.registerTool(
    'market_aggregate_and_adjust',
    {
      title: 'Aggregate OHLCV Timeframes, Slice Windows & Adjust TSE Splits',
      description:
        'Aggregates Daily->Weekly/Monthly or 1H->4H OHLCV series, slices padded timestamp windows, parses TSETMC dEven dates, converts index rows, and adjusts Tehran Stock Exchange dividend/capital-increase splits.',
      inputSchema: {
        operation: z.enum([
          'AGGREGATE_WEEKLY',
          'AGGREGATE_MONTHLY',
          'AGGREGATE_4H',
          'SLICE_WINDOW',
          'ADJUST_TSE_SPLITS',
          'CONVERT_TSE_INDEX',
          'PARSE_TSE_DATE'
        ]),
        candles: CandlesArraySchema.optional(),
        useJalaliAlignment: z.boolean().default(false),
        startTs: z.number().finite().optional(),
        endTs: z.number().finite().optional(),
        padBefore: z.number().int().min(0).max(50).default(3),
        padAfter: z.number().int().min(0).max(50).default(3),
        tseDailyRows: z
          .array(
            z.object({
              dEven: z.number().int(),
              priceFirst: z.number().optional(),
              pClosing: z.number().optional(),
              pDrCotVal: z.number().optional(),
              priceMin: z.number().optional(),
              priceMax: z.number().optional(),
              priceYesterday: z.number().optional(),
              qTotTran5J: z.number().optional()
            })
          )
          .max(2000)
          .optional(),
        tseClosingInfo: z
          .object({
            dEven: z.number().int().optional(),
            lEven: z.number().int().optional(),
            pClosing: z.number().optional(),
            pDrCotVal: z.number().optional(),
            priceFirst: z.number().optional(),
            priceMin: z.number().optional(),
            priceMax: z.number().optional(),
            priceYesterday: z.number().optional(),
            qTotTran5J: z.number().optional()
          })
          .optional(),
        tseIndexRows: z
          .array(
            z.object({
              dEven: z.number().int(),
              xNivInuClMresIbs: z.number().optional(),
              xNivInuPbMresIbs: z.number().optional(),
              xNivInuPhMresIbs: z.number().optional()
            })
          )
          .max(2000)
          .optional(),
        dEven: z.number().int().optional()
      },
      annotations: {
        title: 'Aggregate & Adjust Market Series',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      switch (params.operation) {
        case 'PARSE_TSE_DATE': {
          if (params.dEven === undefined) return errToolResult('dEven (YYYYMMDD integer) is required.');
          const utcMs = parseTseDateEvenToUtcMs(params.dEven);
          return okToolResult(`Parsed dEven=${params.dEven} -> ${utcMs}`, {
            dEven: params.dEven,
            utcMs,
            iso: utcMs ? new Date(utcMs).toISOString() : null
          });
        }
        case 'AGGREGATE_WEEKLY': {
          if (!params.candles) return errToolResult('candles array is required.');
          const out = aggregateDailyToWeekly(params.candles, params.useJalaliAlignment);
          return okToolResult(`Aggregated ${params.candles.length} daily bars into ${out.length} weekly bars.`, {
            count: out.length,
            candles: out
          });
        }
        case 'AGGREGATE_MONTHLY': {
          if (!params.candles) return errToolResult('candles array is required.');
          const out = aggregateDailyToMonthly(params.candles, params.useJalaliAlignment);
          return okToolResult(`Aggregated ${params.candles.length} daily bars into ${out.length} monthly bars.`, {
            count: out.length,
            candles: out
          });
        }
        case 'AGGREGATE_4H': {
          if (!params.candles) return errToolResult('candles array is required.');
          const out = aggregateHourlyTo4H(params.candles);
          return okToolResult(`Aggregated ${params.candles.length} hourly bars into ${out.length} 4H bars.`, {
            count: out.length,
            candles: out
          });
        }
        case 'SLICE_WINDOW': {
          if (!params.candles || params.startTs === undefined || params.endTs === undefined) {
            return errToolResult('candles, startTs, and endTs are required.');
          }
          const out = sliceWindowWithPadding(
            params.candles,
            params.startTs,
            params.endTs,
            params.padBefore,
            params.padAfter
          );
          return okToolResult(`Sliced ${out.length} candles around [${params.startTs}, ${params.endTs}].`, {
            count: out.length,
            candles: out
          });
        }
        case 'ADJUST_TSE_SPLITS': {
          if (!params.tseDailyRows?.length) return errToolResult('tseDailyRows array is required.');
          const normalizedRows = params.tseDailyRows.map(r => ({
            dEven: r.dEven,
            priceFirst: r.priceFirst ?? r.pClosing ?? 0,
            pClosing: r.pClosing ?? r.pDrCotVal ?? r.priceFirst ?? 0,
            pDrCotVal: r.pDrCotVal ?? r.pClosing ?? 0,
            priceMin: r.priceMin ?? r.pClosing ?? 0,
            priceMax: r.priceMax ?? r.pClosing ?? 0,
            priceYesterday: r.priceYesterday ?? r.pClosing ?? 0,
            qTotTran5J: r.qTotTran5J ?? 0
          }));
          const merged = mergeTseDailyWithClosingInfo(normalizedRows, params.tseClosingInfo);
          const adjusted = adjustTseDividendSplits(merged);
          return okToolResult(`Adjusted ${adjusted.length} TSE daily rows for dividend/capital splits.`, {
            count: adjusted.length,
            candles: adjusted
          });
        }
        case 'CONVERT_TSE_INDEX': {
          if (!params.tseIndexRows?.length) return errToolResult('tseIndexRows array is required.');
          const normalizedIdxRows = params.tseIndexRows.map(r => ({
            dEven: r.dEven,
            xNivInuClMresIbs: r.xNivInuClMresIbs ?? 0,
            xNivInuPbMresIbs: r.xNivInuPbMresIbs ?? r.xNivInuClMresIbs ?? 0,
            xNivInuPhMresIbs: r.xNivInuPhMresIbs ?? r.xNivInuClMresIbs ?? 0
          }));
          const candles = convertTseIndexHistoryToCandles(normalizedIdxRows);
          return okToolResult(`Converted ${candles.length} TSE index rows to OHLCV candles.`, {
            count: candles.length,
            candles
          });
        }
      }
    }
  );
}

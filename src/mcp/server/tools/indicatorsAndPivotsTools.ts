/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 2: Pre-Flight Data Check, ATR Pivots, Absolute Bottom / Valid Lows,
 * Technical Indicators (SMA/EMA/BB/RSI/MACD/VWAP/HA), Trend Regime & Strength, Chart Scale Utils.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { PivotDetector, getPivotWindowForTimeframe } from '../../../engine/pivotDetector.ts';
import { PatternEngines } from '../../../engine/patternEngines.ts';
import { RulesEngine } from '../../../engine/rulesEngine.ts';
import { findAbsoluteBottom, findOptimalPivots, validateAbsoluteBottom } from '../../../engine/topDownPipeline.ts';
import { TrendStrengthIndicator } from '../../../engine/trendStrengthIndicator.ts';
import {
  computeBollingerBands,
  computeEMA,
  computeMACD,
  computeRSI,
  computeResponsiveChartMetrics,
  computeSMA,
  computeVWAP,
  formatCandleAxisTime,
  formatScalePrice,
  getPriceFormatForCandles,
  inverseTransformPrice,
  mapAssetToTradingViewSymbol,
  mapTimeframeToTradingViewInterval,
  roundByPrecision,
  toHeikinAshi,
  transformPrice
} from '../../../engine/chartToolsEngine.ts';
import {
  CandlesArraySchema,
  MarketTypeSchema,
  TimeframeSchema,
  WaveScenarioSchema
} from '../../schemas.ts';
import { errToolResult, okToolResult, resolveServerCandles } from '../utils.ts';

export function registerIndicatorsAndPivotsTools(server: McpServer): void {
  server.registerTool(
    'data_validate_ohlcv_preflight',
    {
      title: 'Step-0 OHLCV Pre-Flight Data Validation',
      description:
        'Runs Advanced Elliott Step-0 pre-flight checks on OHLCV series: min 10 candles, forward-fill missing/NaN (<=10%), High < Low anomalies, duplicate/out-of-order timestamps, zero range/volume, and >50% Doji alerts.',
      inputSchema: {
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        minBarsRequired: z.number().int().min(3).max(200).default(10)
      },
      annotations: {
        title: 'Pre-Flight Data Check',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ candles: rawCandles, assetId, timeframe, useLiveMarket, minBarsRequired }) => {
      const resolved = await resolveServerCandles({
        assetId,
        timeframe,
        candles: rawCandles,
        useLiveMarket
      });
      const validation = PatternEngines.validateInputData(resolved.candles, timeframe);
      const meetsMinBars = resolved.candles.length >= minBarsRequired;
      return okToolResult(
        `Pre-flight status for ${assetId} (${timeframe}): ${
          validation.valid && meetsMinBars ? 'VALID' : 'INVALID'
        } (${resolved.candles.length} bars).`,
        {
          assetId,
          timeframe,
          source: resolved.source,
          candleCount: resolved.candles.length,
          meetsMinBars,
          validation
        }
      );
    }
  );

  server.registerTool(
    'pivot_calculate_atr_and_swings',
    {
      title: 'Calculate ATR & Adaptive Advanced Elliott Swings',
      description:
        'Computes Wilder ATR series, adaptive timeframe pivot window, confirmed swing highs/lows with Advanced Elliott 3-candle rule and trend-pressure shadow exceptions, plus top-down optimal pivots.',
      inputSchema: {
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        atrPeriod: z.number().int().min(2).max(100).default(14),
        atrMultiplier: z.number().finite().min(0.1).max(10).default(0.9),
        window: z.number().int().min(1).max(25).optional().describe('Override adaptive pivot half-window')
      },
      annotations: {
        title: 'ATR & Swing Pivot Detector',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ candles: rawCandles, assetId, timeframe, useLiveMarket, atrPeriod, atrMultiplier, window }) => {
      const resolved = await resolveServerCandles({
        assetId,
        timeframe,
        candles: rawCandles,
        useLiveMarket
      });
      const candles = resolved.candles;
      const adaptiveWindow = window ?? getPivotWindowForTimeframe(timeframe);
      const atrSeries = PivotDetector.calculateATR(candles, atrPeriod);
      const pivots = PivotDetector.detectPivots(candles, adaptiveWindow, atrMultiplier);
      const optimal = findOptimalPivots(candles, timeframe);

      return okToolResult(
        `Detected ${pivots.length} ATR-filtered swing pivots (optimal=${optimal.pivots.length}, window=${adaptiveWindow}) for ${assetId} ${timeframe}.`,
        {
          assetId,
          timeframe,
          adaptiveWindow,
          latestAtr: atrSeries[atrSeries.length - 1] ?? 0,
          atrSeries,
          pivots,
          optimalPivots: optimal
        }
      );
    }
  );

  server.registerTool(
    'pivot_find_lows_and_bottom',
    {
      title: 'Find Absolute Bottom & Valid Higher Lows (C14)',
      description:
        'Identifies historical Absolute Bottom (or Absolute High in BEARISH mode) and subsequent confirmed Valid Lows (Concept C14), validates whether any subsequent Wave 2 broke the bottom, and ranks origin candidates.',
      inputSchema: {
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        direction: z.enum(['BULLISH', 'BEARISH']).default('BULLISH'),
        window: z.number().int().min(1).max(20).optional()
      },
      annotations: {
        title: 'Absolute Bottom & Valid Lows',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ candles: rawCandles, assetId, timeframe, useLiveMarket, direction, window }) => {
      const resolved = await resolveServerCandles({
        assetId,
        timeframe,
        candles: rawCandles,
        useLiveMarket
      });
      const candles = resolved.candles;
      const lowEvaluation = PivotDetector.findAbsoluteAndValidLows(candles);
      const ruleEvaluation = RulesEngine.evaluateAbsoluteBottomAndValidLows(candles, [], direction);
      const bottomIdx = findAbsoluteBottom(candles, direction);
      const bottomValidation = validateAbsoluteBottom(candles, bottomIdx, direction);
      const bottomCandle = bottomIdx !== null ? candles[bottomIdx] : undefined;
      const pipelineBottom = {
        candleIndex: bottomIdx,
        price: bottomCandle ? (direction === 'BULLISH' ? bottomCandle.low : bottomCandle.high) : null,
        timestamp: bottomCandle?.timestamp ?? null
      };

      return okToolResult(
        `Absolute Bottom at index ${pipelineBottom.candleIndex ?? 'N/A'} (${pipelineBottom.price ?? 'N/A'}); validLow=${lowEvaluation.validLow ? lowEvaluation.validLow.price : 'none'}.`,
        {
          assetId,
          timeframe,
          direction,
          lowEvaluation,
          ruleEvaluation,
          pipelineBottom,
          bottomValidation
        }
      );
    }
  );

  server.registerTool(
    'indicator_compute_suite',
    {
      title: 'Compute Technical Indicators (SMA, EMA, Bollinger, RSI, MACD, VWAP, Heikin-Ashi)',
      description:
        'Calculates complete OHLCV overlay & oscillator series using the exact same algorithms powering the FEI TradingView studio canvas.',
      inputSchema: {
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        indicators: z
          .array(z.enum(['SMA', 'EMA', 'BOLLINGER', 'RSI', 'MACD', 'VWAP', 'HEIKIN_ASHI']))
          .min(1)
          .default(['SMA', 'EMA', 'RSI', 'MACD']),
        smaPeriod: z.number().int().min(2).max(200).default(20),
        emaPeriod: z.number().int().min(2).max(200).default(50),
        rsiPeriod: z.number().int().min(2).max(100).default(14),
        bbPeriod: z.number().int().min(5).max(100).default(20),
        bbStdDev: z.number().finite().min(0.5).max(5).default(2)
      },
      annotations: {
        title: 'Technical Indicators Suite',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: params.timeframe,
        candles: params.candles,
        useLiveMarket: params.useLiveMarket
      });
      const candles = resolved.candles;
      const result: Record<string, unknown> = {
        assetId: params.assetId,
        timeframe: params.timeframe,
        candleCount: candles.length
      };

      if (params.indicators.includes('SMA')) {
        result.sma = computeSMA(candles, params.smaPeriod);
      }
      if (params.indicators.includes('EMA')) {
        result.ema = computeEMA(candles, params.emaPeriod);
      }
      if (params.indicators.includes('BOLLINGER')) {
        result.bollinger = computeBollingerBands(candles, params.bbPeriod, params.bbStdDev);
      }
      if (params.indicators.includes('RSI')) {
        result.rsi = computeRSI(candles, params.rsiPeriod);
      }
      if (params.indicators.includes('MACD')) {
        result.macd = computeMACD(candles);
      }
      if (params.indicators.includes('VWAP')) {
        result.vwap = computeVWAP(candles);
      }
      if (params.indicators.includes('HEIKIN_ASHI')) {
        result.heikinAshi = toHeikinAshi(candles);
      }

      return okToolResult(
        `Computed indicators [${params.indicators.join(', ')}] over ${candles.length} candles.`,
        result
      );
    }
  );

  server.registerTool(
    'trend_classify_regime_and_strength',
    {
      title: 'Classify Market Trend Regime (Impulse/Correction/Side) & Wave RSI/Volume Strength',
      description:
        'Runs RulesEngine.classifyMarketTrend (Session 2 Efficiency Ratio + ATR regime) and optionally TrendStrengthIndicator.analyzeScenario for per-leg RSI divergence & volume-weighted momentum.',
      inputSchema: {
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        scenario: WaveScenarioSchema.optional().describe('Optional scenario for per-wave GREEN/YELLOW/RED strength signals'),
        rsiPeriod: z.number().int().min(2).max(50).default(14)
      },
      annotations: {
        title: 'Market Regime & Wave Strength',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ candles: rawCandles, assetId, timeframe, useLiveMarket, scenario, rsiPeriod }) => {
      const resolved = await resolveServerCandles({
        assetId,
        timeframe,
        candles: rawCandles,
        useLiveMarket
      });
      const candles = resolved.candles;
      const trendRegime = RulesEngine.classifyMarketTrend(candles);
      const wilderRsi = TrendStrengthIndicator.calculateRSI(candles, rsiPeriod);
      const scenarioStrength = scenario ? TrendStrengthIndicator.analyzeScenario(scenario, candles) : null;

      return okToolResult(
        `Trend regime: ${trendRegime.regime} (${trendRegime.shortLabelFa}, efficiency=${trendRegime.efficiencyRatio}).`,
        {
          assetId,
          timeframe,
          trendRegime,
          latestWilderRsi: wilderRsi[wilderRsi.length - 1] ?? null,
          scenarioStrength
        }
      );
    }
  );

  server.registerTool(
    'chart_scale_and_tv_mapping',
    {
      title: 'Chart Scale Transformations, TradingView Mapping & Responsive Metrics',
      description:
        'Computes TradingView symbol/interval mapping, price format precision, Linear/Log/Percent scale coordinate conversions, axis time labels, and responsive desktop/mobile geometry.',
      inputSchema: {
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        symbol: z.string().max(48).optional(),
        timeframe: TimeframeSchema.default('1D'),
        scaleMode: z.enum(['LINEAR', 'LOG', 'PERCENT']).default('LINEAR'),
        price: z.number().finite().positive().default(65000),
        basePrice: z.number().finite().positive().default(60000),
        timestampMs: z.number().finite().optional(),
        containerWidth: z.number().finite().min(200).max(4096).default(1280),
        candles: CandlesArraySchema.optional()
      },
      annotations: {
        title: 'Chart Scale & TV Utils',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const candles =
        params.candles ||
        (
          await resolveServerCandles({
            assetId: params.assetId,
            timeframe: params.timeframe
          })
        ).candles;
      const tvSymbol = mapAssetToTradingViewSymbol(params.assetId, params.symbol);
      const tvInterval = mapTimeframeToTradingViewInterval(params.timeframe);
      const priceFormat = getPriceFormatForCandles(candles, params.symbol ?? params.assetId);
      const transformed = transformPrice(params.price, params.scaleMode, params.basePrice);
      const inverted = inverseTransformPrice(transformed, params.scaleMode, params.basePrice);
      const formattedScale = formatScalePrice(params.price, params.scaleMode, params.basePrice);
      const axisTime = formatCandleAxisTime(
        params.timestampMs ?? candles[candles.length - 1]?.timestamp ?? Date.now(),
        params.timeframe
      );
      const responsiveMetrics = computeResponsiveChartMetrics(params.containerWidth, 600);

      return okToolResult(
        `TV Mapping: ${tvSymbol} @ ${tvInterval} (${params.scaleMode} scale).`,
        {
          tvSymbol,
          tvInterval,
          priceFormat,
          roundedSample: roundByPrecision(params.price, priceFormat.precision),
          scaleTransform: {
            mode: params.scaleMode,
            rawPrice: params.price,
            transformedValue: transformed,
            roundTripPrice: inverted,
            formattedLabel: formattedScale
          },
          axisTime,
          responsiveMetrics
        }
      );
    }
  );
}

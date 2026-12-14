/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * FEI MCP Extended Elliott Wave Tools (26 real tools -> total 72 tools!)
 * Exposes Tolerance Layer (0.1% cardinal rule boundaries & manual edit guard),
 * Chart Indicators (SMA, EMA, Bollinger Bands, RSI, MACD, VWAP, Heikin-Ashi),
 * Pattern Drawing Ratio Annotations & Pattern Transition Adapter,
 * Batch Invalidity Scenario Audit, Session 18-19 TMV Calculator,
 * Audit Report Snapshots & Comparison, Invalidation Price Alerts, Smart Auto-Fix Plans,
 * and Complete Neutral Triangle & Complex Corrective Evaluators.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  computeBollingerBands,
  computeEMA,
  computeMACD,
  computeRSI,
  computeSMA,
  computeVWAP,
  toHeikinAshi
} from '../../../engine/chartToolsEngine.ts';
import { calculateTMVTargets } from '../../../engine/extensionEngine.ts';
import {
  adaptVerticesForPatternTransition,
  computePatternRatioAnnotations,
  getLabelSequenceForPattern,
  getPatternLabelShort
} from '../../../engine/patternDrawingTools.ts';
import { auditScenariosForInvalidity } from '../../../engine/scenarioBatchUtils.ts';
import {
  buildAuditSnapshot,
  compareAuditSnapshots
} from '../../../engine/auditReportHistory.ts';
import { evaluateInvalidationAlert } from '../../../engine/invalidationAlertEngine.ts';
import { PATTERN_LABELS_FA, RulesEngine } from '../../../engine/rulesEngine.ts';
import { PatternEngines } from '../../../engine/patternEngines.ts';
import {
  WAVE_NUMERIC_TOLERANCE,
  evaluateFlatWaveB,
  evaluateWave2Retracement,
  evaluateWave3NotShortest,
  evaluateWave4Overlap,
  evaluateZigzagWaveB,
  guardManualVertexEdit
} from '../../../engine/waveToleranceLayer.ts';
import type { Candle, PatternFamily, WaveRole, WaveScenario, WaveVertex } from '../../../types/elliott.ts';
import {
  CandleSchema,
  PatternFamilySchema,
  WaveDirectionSchema,
  WaveRoleSchema,
  WaveVertexSchema
} from '../../schemas.ts';
import { okToolResult } from '../utils.ts';

function normalizeCandles(raw: z.infer<typeof CandleSchema>[]): Candle[] {
  return raw.map(c => ({
    time: c.time || new Date(c.timestamp).toISOString().slice(0, 10),
    timestamp: c.timestamp,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume ?? 0
  }));
}

function normalizeVertices(raw: z.infer<typeof WaveVertexSchema>[]): WaveVertex[] {
  return raw.map(v => ({
    label: v.label,
    price: v.price,
    timestamp: v.timestamp,
    candleIndex: v.candleIndex,
    isConfirmed: v.isConfirmed ?? true
  }));
}

function buildMinimalScenario(params: {
  id: string;
  name?: string;
  patternType: PatternFamily;
  direction: 'BULLISH' | 'BEARISH';
  vertices: WaveVertex[];
  timeframe?: string;
}): WaveScenario {
  return {
    id: params.id,
    name: params.name || params.id,
    color: '#38bdf8',
    isPrimary: false,
    isLocked: false,
    isSelectedForTree: true,
    patternType: params.patternType,
    degree: 'PRIMARY',
    direction: params.direction,
    vertices: params.vertices,
    currentWave: params.vertices[params.vertices.length - 1]?.label || '0',
    completionPercentage: 80,
    validityScore: 100,
    idealnessScore: 100,
    confidenceScore: 100,
    invalidationPrice: params.vertices[0]?.price ?? 0,
    targets: [],
    rulesResults: [],
    source: 'AI',
    timeframe: params.timeframe || '1D'
  };
}

export function registerExtendedElliottTools(server: McpServer): void {
  // 1. Tolerance Layer: Wave 2 Retracement
  server.registerTool(
    'tolerance_check_wave2_retracement',
    {
      title: 'Check Cardinal Rule 1 (Wave 2 Retracement with 0.1% Tolerance)',
      description:
        'Evaluates Wave 2 retracement against Wave 1 using FEI 0.1% float-safe tolerance layer. Flags borderline 99.9% valid vs >=100% hard violations.',
      inputSchema: {
        len1: z.number().positive(),
        retrace2: z.number().nonnegative(),
        tolerance: z.number().min(0).max(0.05).default(WAVE_NUMERIC_TOLERANCE)
      }
    },
    async ({ len1, retrace2, tolerance }) =>
      okToolResult('Wave 2 retracement tolerance check completed.', evaluateWave2Retracement(len1, retrace2, tolerance))
  );

  // 2. Tolerance Layer: Wave 3 Not Shortest
  server.registerTool(
    'tolerance_check_wave3_not_shortest',
    {
      title: 'Check Cardinal Rule 2 (Wave 3 Cannot Be Shortest)',
      description:
        'Evaluates Wave 3 length against Waves 1 and 5 using 0.1% equality tolerance to prevent IEEE-754 false violations.',
      inputSchema: {
        len1: z.number().positive(),
        len3: z.number().nonnegative(),
        len5: z.number().positive(),
        tolerance: z.number().min(0).max(0.05).default(WAVE_NUMERIC_TOLERANCE)
      }
    },
    async ({ len1, len3, len5, tolerance }) =>
      okToolResult('Wave 3 non-shortest tolerance check completed.', evaluateWave3NotShortest(len1, len3, len5, tolerance))
  );

  // 3. Tolerance Layer: Wave 4 Overlap
  server.registerTool(
    'tolerance_check_wave4_overlap',
    {
      title: 'Check Cardinal Rule 3 (Wave 4 / Wave 1 Overlap)',
      description:
        'Checks whether Wave 4 penetrates into Wave 1 price territory using 0.1% tolerance. Ideal Cycle forbids >=0.1% overlap while Diagonal/Terminal allow it.',
      inputSchema: {
        p1: z.number(),
        p4: z.number(),
        len1: z.number().positive(),
        direction: WaveDirectionSchema.default('BULLISH'),
        tolerance: z.number().min(0).max(0.05).default(WAVE_NUMERIC_TOLERANCE)
      }
    },
    async ({ p1, p4, len1, direction, tolerance }) =>
      okToolResult(
        'Wave 4 overlap tolerance check completed.',
        evaluateWave4Overlap(p1, p4, len1, direction === 'BULLISH', tolerance)
      )
  );

  // 4. Tolerance Layer: Zigzag Wave B
  server.registerTool(
    'tolerance_check_zigzag_wave_b',
    {
      title: 'Check Zigzag Wave B Retracement (<100% Wave A)',
      description:
        'Evaluates whether corrective Zigzag Wave B stays below 100% of Wave A using 0.1% tolerance; detects exact boundary for Irregular Flat promotion.',
      inputSchema: {
        lenA: z.number().positive(),
        retraceB: z.number().nonnegative(),
        tolerance: z.number().min(0).max(0.05).default(WAVE_NUMERIC_TOLERANCE)
      }
    },
    async ({ lenA, retraceB, tolerance }) =>
      okToolResult('Zigzag Wave B tolerance check completed.', evaluateZigzagWaveB(lenA, retraceB, tolerance))
  );

  // 5. Tolerance Layer: Flat Wave B
  server.registerTool(
    'tolerance_check_flat_wave_b',
    {
      title: 'Check Flat Wave B Retracement (>=61.8% Wave A)',
      description:
        'Evaluates whether corrective Flat Wave B satisfies the >=61.8% Wave A threshold with 0.1% float-drift cushion.',
      inputSchema: {
        lenA: z.number().positive(),
        retraceB: z.number().nonnegative(),
        tolerance: z.number().min(0).max(0.05).default(WAVE_NUMERIC_TOLERANCE)
      }
    },
    async ({ lenA, retraceB, tolerance }) =>
      okToolResult('Flat Wave B tolerance check completed.', evaluateFlatWaveB(lenA, retraceB, tolerance))
  );

  // 6. Real-time Manual Edit Cardinal Rule Guard
  server.registerTool(
    'tolerance_guard_manual_vertex_edit',
    {
      title: 'Pre-Commit Manual Vertex Edit Guard (Cardinal Rules 1/2/3)',
      description:
        'Tests a candidate manual vertex drag position and clamps it if it would break chronological order or Cardinal Rules 1/2/3.',
      inputSchema: {
        pattern: PatternFamilySchema,
        direction: WaveDirectionSchema.default('BULLISH'),
        vertices: z.array(WaveVertexSchema).min(2),
        editedIndex: z.number().int().min(0),
        candidateCandleIndex: z.number().int().min(0),
        candidatePrice: z.number(),
        candles: z.array(CandleSchema).optional(),
        tolerance: z.number().min(0).max(0.05).default(WAVE_NUMERIC_TOLERANCE)
      }
    },
    async ({
      pattern,
      direction,
      vertices,
      editedIndex,
      candidateCandleIndex,
      candidatePrice,
      candles,
      tolerance
    }) => {
      const normVerts = normalizeVertices(vertices);
      const normCandles = candles ? normalizeCandles(candles) : [];
      return okToolResult(
        'Manual vertex edit guard evaluation completed.',
        guardManualVertexEdit(
          pattern as PatternFamily,
          normVerts,
          editedIndex,
          candidateCandleIndex,
          candidatePrice,
          direction,
          normCandles,
          tolerance
        )
      );
    }
  );

  // 7. Chart Indicators: SMA & EMA
  server.registerTool(
    'chart_compute_sma_ema',
    {
      title: 'Compute SMA & EMA Moving Averages',
      description: 'Computes Simple Moving Average (SMA) and Exponential Moving Average (EMA) series over OHLCV candles.',
      inputSchema: {
        candles: z.array(CandleSchema).min(2),
        smaPeriod: z.number().int().min(1).max(500).default(20),
        emaPeriod: z.number().int().min(1).max(500).default(20)
      }
    },
    async ({ candles, smaPeriod, emaPeriod }) => {
      const norm = normalizeCandles(candles);
      const sma = computeSMA(norm, smaPeriod);
      const ema = computeEMA(norm, emaPeriod);
      return okToolResult('SMA & EMA computed.', {
        count: norm.length,
        smaPeriod,
        emaPeriod,
        latestSma: sma[sma.length - 1] ?? null,
        latestEma: ema[ema.length - 1] ?? null,
        sma,
        ema
      });
    }
  );

  // 8. Chart Indicators: Bollinger Bands
  server.registerTool(
    'chart_compute_bollinger_bands',
    {
      title: 'Compute Bollinger Bands (Upper / Middle / Lower)',
      description: 'Computes Bollinger Bands over candle closing prices for volatility and Wave 4/5 exhaustion inspection.',
      inputSchema: {
        candles: z.array(CandleSchema).min(2),
        period: z.number().int().min(2).max(200).default(20),
        stdDevMult: z.number().positive().max(10).default(2)
      }
    },
    async ({ candles, period, stdDevMult }) => {
      const norm = normalizeCandles(candles);
      const bands = computeBollingerBands(norm, period, stdDevMult);
      return okToolResult('Bollinger Bands computed.', {
        count: norm.length,
        period,
        stdDevMult,
        latest: bands[bands.length - 1] ?? null,
        bands
      });
    }
  );

  // 9. Chart Indicators: RSI
  server.registerTool(
    'chart_compute_rsi',
    {
      title: 'Compute Wilder RSI Oscillator',
      description: 'Computes Wilder Relative Strength Index (RSI) to evaluate momentum divergence between Waves 3 and 5.',
      inputSchema: {
        candles: z.array(CandleSchema).min(3),
        period: z.number().int().min(2).max(100).default(14)
      }
    },
    async ({ candles, period }) => {
      const norm = normalizeCandles(candles);
      const rsi = computeRSI(norm, period);
      const latest = rsi[rsi.length - 1] ?? null;
      return okToolResult('Wilder RSI computed.', {
        count: norm.length,
        period,
        latest,
        regime:
          latest === null
            ? 'INSUFFICIENT_DATA'
            : latest >= 70
            ? 'OVERBOUGHT'
            : latest <= 30
            ? 'OVERSOLD'
            : 'NEUTRAL',
        rsi
      });
    }
  );

  // 10. Chart Indicators: MACD
  server.registerTool(
    'chart_compute_macd',
    {
      title: 'Compute MACD (Line / Signal / Histogram)',
      description: 'Computes MACD line, signal line, and histogram to detect Elliott Wave 3 momentum peaks and Wave 5 divergence.',
      inputSchema: {
        candles: z.array(CandleSchema).min(5),
        fastPeriod: z.number().int().min(1).max(100).default(12),
        slowPeriod: z.number().int().min(2).max(200).default(26),
        signalPeriod: z.number().int().min(1).max(100).default(9)
      }
    },
    async ({ candles, fastPeriod, slowPeriod, signalPeriod }) => {
      const norm = normalizeCandles(candles);
      const macd = computeMACD(norm, fastPeriod, slowPeriod, signalPeriod);
      return okToolResult('MACD computed.', {
        count: norm.length,
        fastPeriod,
        slowPeriod,
        signalPeriod,
        latest: macd[macd.length - 1] ?? null,
        macd
      });
    }
  );

  // 11. Chart Indicators: VWAP
  server.registerTool(
    'chart_compute_vwap',
    {
      title: 'Compute Anchored Cumulative VWAP',
      description: 'Computes cumulative Volume-Weighted Average Price anchored at the first supplied candle.',
      inputSchema: {
        candles: z.array(CandleSchema).min(1)
      }
    },
    async ({ candles }) => {
      const norm = normalizeCandles(candles);
      const vwap = computeVWAP(norm);
      return okToolResult('Anchored VWAP computed.', {
        count: norm.length,
        latestVwap: vwap[vwap.length - 1] ?? null,
        latestClose: norm[norm.length - 1]?.close ?? null,
        vwap
      });
    }
  );

  // 12. Chart Transform: Heikin-Ashi Candles
  server.registerTool(
    'chart_convert_heikin_ashi',
    {
      title: 'Convert OHLCV Candles to Heikin-Ashi',
      description: 'Smooths raw candlestick noise into Heikin-Ashi candles to clarify impulsive vs corrective trend legs.',
      inputSchema: {
        candles: z.array(CandleSchema).min(1)
      }
    },
    async ({ candles }) => {
      const norm = normalizeCandles(candles);
      const ha = toHeikinAshi(norm);
      return okToolResult('Converted candles to Heikin-Ashi.', {
        count: ha.length,
        candles: ha
      });
    }
  );

  // 13. Drawing Tool: Pattern Ratio Annotations
  server.registerTool(
    'drawing_compute_ratio_annotations',
    {
      title: 'Compute Live Fibonacci / Elliott / Harmonic Ratio Annotations',
      description: 'Computes leg-to-leg Fibonacci ratios (AB/XA, BC/AB, W2/W1, W3/W1, etc.) for any drawn pattern point sequence.',
      inputSchema: {
        kind: z
          .enum(['XABCD', 'CYPHER', 'HEAD_AND_SHOULDERS', 'ELLIOTT_IMPULSE', 'ELLIOTT_CORRECTION', 'ELLIOTT_TRIANGLE', 'ELLIOTT_LIVE'])
          .default('ELLIOTT_LIVE'),
        points: z
          .array(
            z.object({
              candleIndex: z.number().int().min(0),
              price: z.number(),
              timestamp: z.number().optional()
            })
          )
          .min(3)
      }
    },
    async ({ kind, points }) => {
      const pts = points.map((p, idx) => ({
        candleIndex: p.candleIndex,
        price: p.price,
        timestamp: p.timestamp ?? 1_700_000_000_000 + idx * 86_400_000
      }));
      return okToolResult('Pattern ratio annotations computed.', {
        kind,
        annotations: computePatternRatioAnnotations(pts, kind as any)
      });
    }
  );

  // 14. Drawing Tool: Pattern Transition Adapter
  server.registerTool(
    'drawing_adapt_pattern_transition',
    {
      title: 'Adapt Vertices When Switching Elliott Pattern Family',
      description:
        'Safely adapts wave vertices and labels when converting between pattern families (e.g. IDEAL_CYCLE -> TERMINAL, ZIGZAG -> FLAT_REGULAR, etc.).',
      inputSchema: {
        fromPattern: PatternFamilySchema,
        toPattern: PatternFamilySchema,
        parentRole: WaveRoleSchema.default('ROOT'),
        vertices: z.array(WaveVertexSchema).min(2)
      }
    },
    async ({ fromPattern, toPattern, parentRole, vertices }) => {
      const normVerts = normalizeVertices(vertices);
      const adapted = adaptVerticesForPatternTransition(
        normVerts,
        fromPattern as PatternFamily,
        toPattern as PatternFamily,
        parentRole as WaveRole
      );
      return okToolResult('Vertices adapted for pattern transition.', {
        fromPattern,
        toPattern,
        toPatternLabelFa: getPatternLabelShort(toPattern),
        expectedLabels: getLabelSequenceForPattern(toPattern as PatternFamily),
        adaptedVertices: adapted
      });
    }
  );

  // 15. Batch Scenario Invalidity Audit
  server.registerTool(
    'scenario_audit_batch_invalidity',
    {
      title: 'Batch Audit Multiple Scenarios for Rule Invalidity',
      description:
        'Audits an array of wave scenarios against FEI RulesEngine, Excluded Flat checks, and Invalid Triangle checks; groups invalid IDs by ALL / MOTIVE / CORRECTIVE / SEQUENTIAL.',
      inputSchema: {
        scenarios: z
          .array(
            z.object({
              id: z.string(),
              name: z.string().optional(),
              patternType: PatternFamilySchema,
              direction: WaveDirectionSchema.default('BULLISH'),
              timeframe: z.string().optional(),
              vertices: z.array(WaveVertexSchema).min(2)
            })
          )
          .min(1),
        candles: z.array(CandleSchema).optional(),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().default('')
      }
    },
    async ({ scenarios, candles, parentRole, parentWaveLabel }) => {
      const normScenarios = scenarios.map(s =>
        buildMinimalScenario({
          id: s.id,
          name: s.name,
          patternType: s.patternType as PatternFamily,
          direction: s.direction,
          timeframe: s.timeframe,
          vertices: normalizeVertices(s.vertices)
        })
      );
      const normCandles = candles ? normalizeCandles(candles) : [];
      return okToolResult(
        'Batch scenario invalidity audit completed.',
        auditScenariosForInvalidity(normScenarios, normCandles, {
          parentRole: parentRole as WaveRole,
          parentWaveLabel
        })
      );
    }
  );

  // 16. Session 18-19 TMV Quick Calculator
  server.registerTool(
    'extension_tmv_quick_calculator',
    {
      title: 'Session 18-19 TMV Prime / Ideal / Alternate Calculator',
      description:
        'Computes exact TMV Prime, TMV Ideal, and TMV Alternate price targets directly from Wave 0, Wave 1, and Wave 2 pivots.',
      inputSchema: {
        wave0Price: z.number(),
        wave1Price: z.number(),
        wave2Price: z.number(),
        direction: WaveDirectionSchema.default('BULLISH')
      }
    },
    async ({ wave0Price, wave1Price, wave2Price, direction }) => {
      const baseTs = 1_700_000_000_000;
      const v0 = { label: '0', candleIndex: 0, price: wave0Price, timestamp: baseTs, isConfirmed: true };
      const v1 = { label: '1', candleIndex: 5, price: wave1Price, timestamp: baseTs + 5 * 86_400_000, isConfirmed: true };
      const v2 = { label: '2', candleIndex: 9, price: wave2Price, timestamp: baseTs + 9 * 86_400_000, isConfirmed: true };
      return okToolResult('TMV quick targets calculated.', {
        direction,
        inputs: { wave0Price, wave1Price, wave2Price },
        tmv: calculateTMVTargets(v0, v1, v2)
      });
    }
  );

  // 17. Audit Report Snapshot Builder (matches localStorage auto-save format)
  server.registerTool(
    'audit_snapshot_build',
    {
      title: 'Build Fingerprinted Audit Report Snapshot',
      description:
        'Validates a scenario and produces a structured, fingerprinted AuditReportSnapshot ready for local history persistence and comparison.',
      inputSchema: {
        scenarioId: z.string().min(1).default('sc_active'),
        scenarioName: z.string().min(1).default('Active Scenario'),
        scenarioColor: z.string().default('#06b6d4'),
        patternType: PatternFamilySchema,
        direction: WaveDirectionSchema.default('BULLISH'),
        timeframe: z.string().default('1D'),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().default(''),
        vertices: z.array(WaveVertexSchema).min(2),
        candles: z.array(CandleSchema).optional()
      }
    },
    async ({
      scenarioId,
      scenarioName,
      scenarioColor,
      patternType,
      direction,
      timeframe,
      parentRole,
      parentWaveLabel,
      vertices,
      candles
    }) => {
      const normVerts = normalizeVertices(vertices);
      const normCandles = candles ? normalizeCandles(candles) : [];
      const summary = RulesEngine.validateStructure(
        patternType as PatternFamily,
        normVerts,
        direction,
        parentRole as WaveRole,
        parentWaveLabel,
        normCandles
      );
      const snapshot = buildAuditSnapshot({
        scenarioId,
        scenarioName,
        scenarioColor,
        patternType: patternType as PatternFamily,
        direction,
        timeframe,
        summary
      });
      return okToolResult('Audit report snapshot built.', snapshot);
    }
  );

  // 18. Side-by-Side Audit Snapshot / Scenario Comparison
  server.registerTool(
    'audit_snapshots_compare',
    {
      title: 'Compare Two Scenario Audit Results Side by Side',
      description:
        'Evaluates two scenarios (or two versions of the same scenario) and returns validity/confidence/error deltas, winner selection, and rule-by-rule diffs.',
      inputSchema: {
        scenarioA: z.object({
          id: z.string().default('sc_a'),
          name: z.string().default('Scenario A'),
          color: z.string().default('#06b6d4'),
          patternType: PatternFamilySchema,
          direction: WaveDirectionSchema.default('BULLISH'),
          timeframe: z.string().default('1D'),
          vertices: z.array(WaveVertexSchema).min(2)
        }),
        scenarioB: z.object({
          id: z.string().default('sc_b'),
          name: z.string().default('Scenario B'),
          color: z.string().default('#8b5cf6'),
          patternType: PatternFamilySchema,
          direction: WaveDirectionSchema.default('BULLISH'),
          timeframe: z.string().default('1D'),
          vertices: z.array(WaveVertexSchema).min(2)
        }),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().default(''),
        candles: z.array(CandleSchema).optional()
      }
    },
    async ({ scenarioA, scenarioB, parentRole, parentWaveLabel, candles }) => {
      const normCandles = candles ? normalizeCandles(candles) : [];
      const sumA = RulesEngine.validateStructure(
        scenarioA.patternType as PatternFamily,
        normalizeVertices(scenarioA.vertices),
        scenarioA.direction,
        parentRole as WaveRole,
        parentWaveLabel,
        normCandles
      );
      const sumB = RulesEngine.validateStructure(
        scenarioB.patternType as PatternFamily,
        normalizeVertices(scenarioB.vertices),
        scenarioB.direction,
        parentRole as WaveRole,
        parentWaveLabel,
        normCandles
      );
      const snapA = buildAuditSnapshot({
        scenarioId: scenarioA.id,
        scenarioName: scenarioA.name,
        scenarioColor: scenarioA.color,
        patternType: scenarioA.patternType as PatternFamily,
        direction: scenarioA.direction,
        timeframe: scenarioA.timeframe,
        summary: sumA
      });
      const snapB = buildAuditSnapshot({
        scenarioId: scenarioB.id,
        scenarioName: scenarioB.name,
        scenarioColor: scenarioB.color,
        patternType: scenarioB.patternType as PatternFamily,
        direction: scenarioB.direction,
        timeframe: scenarioB.timeframe,
        summary: sumB
      });
      return okToolResult(
        'Side-by-side audit comparison completed.',
        compareAuditSnapshots(snapA, snapB)
      );
    }
  );

  // 19. Invalidation Price Alert Evaluator
  server.registerTool(
    'invalidation_alert_evaluate',
    {
      title: 'Evaluate Invalidation Price Alert Status',
      description:
        'Checks whether a live price is SAFE, APPROACHING (within 1% or 2%), or BREACHED relative to a scenario invalidation price.',
      inputSchema: {
        scenarioName: z.string().default('Active Scenario'),
        direction: WaveDirectionSchema.default('BULLISH'),
        invalidationPrice: z.number().positive(),
        currentPrice: z.number().positive(),
        triggerMode: z.enum(['BREAK', 'APPROACH_1PCT', 'APPROACH_2PCT']).default('APPROACH_1PCT')
      }
    },
    async ({ scenarioName, direction, invalidationPrice, currentPrice, triggerMode }) => {
      const result = evaluateInvalidationAlert(
        { scenarioName, direction, invalidationPrice, triggerMode },
        currentPrice
      );
      return okToolResult('Invalidation price alert evaluated.', result);
    }
  );

  // 20. Smart Auto-Fix Plan (Engine Fixes + Synthesized Better Alternative Patterns)
  server.registerTool(
    'audit_smart_autofix_plan',
    {
      title: 'Generate Smart Auto-Fix & Alternative Pattern Morph Plans',
      description:
        'Combines RulesEngine.generateFixSuggestions with top valid higher-scoring or error-reducing hypotheses from evaluateAllPatterns to guarantee actionable corrective suggestions.',
      inputSchema: {
        patternType: PatternFamilySchema,
        direction: WaveDirectionSchema.default('BULLISH'),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().default(''),
        vertices: z.array(WaveVertexSchema).min(2),
        candles: z.array(CandleSchema).optional()
      }
    },
    async ({ patternType, direction, parentRole, parentWaveLabel, vertices, candles }) => {
      const normVerts = normalizeVertices(vertices);
      const normCandles = candles ? normalizeCandles(candles) : [];
      const summary = RulesEngine.validateStructure(
        patternType as PatternFamily,
        normVerts,
        direction,
        parentRole as WaveRole,
        parentWaveLabel,
        normCandles
      );
      const beforeHardFails = summary.rules.filter(r => r.type === 'HARD' && !r.passed).length;
      const allEvals = RulesEngine.evaluateAllPatterns(
        normVerts,
        direction,
        parentRole as WaveRole,
        parentWaveLabel,
        normCandles,
        patternType as PatternFamily
      );
      const rawFixes = RulesEngine.generateFixSuggestions(
        patternType as PatternFamily,
        normVerts,
        direction,
        normCandles,
        parentRole as WaveRole,
        parentWaveLabel
      );

      const seenPatterns = new Set<PatternFamily>();
      const actions: Array<{
        id: string;
        kind: 'MORPH_PATTERN' | 'ADJUST_VERTICES';
        titleFa: string;
        descriptionFa: string;
        targetPattern?: PatternFamily;
        projectedScore: number;
        projectedValid: boolean;
        resolvedErrorCount: number;
      }> = [];

      for (const fix of rawFixes) {
        const nextPattern = (fix.targetPattern || patternType) as PatternFamily;
        const nextVerts =
          fix.updatedVertices ||
          (nextPattern !== patternType
            ? adaptVerticesForPatternTransition(
                normVerts,
                patternType as PatternFamily,
                nextPattern,
                parentRole as WaveRole
              )
            : normVerts);
        const sim = RulesEngine.validateStructure(
          nextPattern,
          nextVerts,
          direction,
          parentRole as WaveRole,
          parentWaveLabel,
          normCandles
        );
        const afterHard = sim.rules.filter(r => r.type === 'HARD' && !r.passed).length;
        if (sim.validityScore < summary.validityScore && afterHard >= beforeHardFails) continue;
        if (fix.targetPattern) seenPatterns.add(fix.targetPattern);
        actions.push({
          id: fix.id,
          kind: fix.kind,
          titleFa: fix.titleFa,
          descriptionFa: fix.descriptionFa,
          targetPattern: fix.targetPattern,
          projectedScore: sim.validityScore,
          projectedValid: sim.isValid && afterHard === 0,
          resolvedErrorCount: Math.max(0, beforeHardFails - afterHard)
        });
      }

      const synthesized = allEvals
        .filter(ev => {
          if (ev.isCurrent || ev.status === 'INVALID' || seenPatterns.has(ev.patternType)) {
            return false;
          }
          const altHard = ev.hardTotalCount - ev.hardPassCount;
          return ev.validityScore > summary.validityScore || altHard < beforeHardFails;
        })
        .sort((a, b) => b.validityScore - a.validityScore)
        .slice(0, actions.length === 0 ? 3 : 2);

      for (const ev of synthesized) {
        const altHard = ev.hardTotalCount - ev.hardPassCount;
        actions.push({
          id: `fix_alt_morph_${ev.patternType}`,
          kind: 'MORPH_PATTERN',
          titleFa: `تبدیل به ${ev.shortLabelFa}`,
          descriptionFa:
            ev.primaryReasonFa ||
            `تبدیل به ${PATTERN_LABELS_FA[ev.patternType]} روی نقاط فعلی اعتبار بالاتری دارد.`,
          targetPattern: ev.patternType,
          projectedScore: ev.validityScore,
          projectedValid: ev.status === 'VALID' && altHard === 0,
          resolvedErrorCount: Math.max(0, beforeHardFails - altHard)
        });
      }

      actions.sort((a, b) => {
        if (a.projectedValid !== b.projectedValid) return a.projectedValid ? -1 : 1;
        if (b.resolvedErrorCount !== a.resolvedErrorCount) {
          return b.resolvedErrorCount - a.resolvedErrorCount;
        }
        return b.projectedScore - a.projectedScore;
      });

      return okToolResult('Smart auto-fix plan generated.', {
        currentPattern: patternType,
        currentScore: summary.validityScore,
        currentHardFails: beforeHardFails,
        actionCount: actions.length,
        actions
      });
    }
  );

  // 21. Neutral / Indecision Triangle Market-State Evaluator
  server.registerTool(
    'triangle_market_indecision_eval',
    {
      title: 'Evaluate Neutral Triangle Market Indecision',
      description:
        'Evaluates whether market state (INDECISIVE vs CONFIDENT_TREND) and subwave counts confirm a neutral/horizontal triangle or keep diagonal alternative open.',
      inputSchema: {
        marketState: z.enum(['CONFIDENT_TREND', 'INDECISIVE']).default('INDECISIVE'),
        subwaves: z.array(z.number().int().min(1).max(9)).max(7).optional(),
        diagonalPossible: z.boolean().default(false)
      }
    },
    async ({ marketState, subwaves, diagonalPossible }) => {
      return okToolResult(
        'Triangle market indecision evaluated.',
        PatternEngines.evaluateTriangleMarketIndecision({
          marketState,
          subwaves,
          diagonalPossible
        })
      );
    }
  );

  // 22. Triangle Largest-Wave Classification (Counter / Irregular / Limited / Unlimited)
  server.registerTool(
    'triangle_largest_wave_classify',
    {
      title: 'Classify Neutral/Horizontal Triangle by Largest Wave',
      description:
        'Classifies a triangle into COUNTER (A largest), IRREGULAR (B largest), LIMITED (C largest), or UNLIMITED (D largest).',
      inputSchema: {
        legA: z.number().positive(),
        legB: z.number().positive(),
        legC: z.number().positive(),
        legD: z.number().positive()
      }
    },
    async ({ legA, legB, legC, legD }) => {
      return okToolResult(
        'Triangle classified by largest wave.',
        PatternEngines.classifyTriangleByLargestWave({ legA, legB, legC, legD })
      );
    }
  );

  // 23. Triangle Trendline Touch Credibility Evaluator
  server.registerTool(
    'triangle_trendline_credibility',
    {
      title: 'Evaluate Triangle Trendline Touch Credibility',
      description:
        'Scores triangle trendline credibility based on touch count (3+ VALID, 2 MODERATE, 1 WEAK, 0 INVALID).',
      inputSchema: {
        touches: z.number().int().min(0).max(20)
      }
    },
    async ({ touches }) => {
      return okToolResult(
        'Triangle trendline credibility evaluated.',
        PatternEngines.evaluateTriangleTrendlineCredibility(touches)
      );
    }
  );

  // 24. Wave 5 Ending Triangle Evaluator
  server.registerTool(
    'triangle_wave5_ending_eval',
    {
      title: 'Evaluate Ending Triangle in Wave 5',
      description:
        'Classifies Wave 5 ending structure (TRIANGLE vs DIAGONAL vs IDEAL) and warns on sharp post-pattern reversals.',
      inputSchema: {
        wave5Structure: z.enum(['TRIANGLE', 'DIAGONAL', 'IDEAL']).default('TRIANGLE')
      }
    },
    async ({ wave5Structure }) => {
      return okToolResult(
        'Wave 5 ending structure evaluated.',
        PatternEngines.evaluateWave5EndingTriangle(wave5Structure)
      );
    }
  );

  // 25. Complex Corrective Credibility & Public Visibility Evaluator
  server.registerTool(
    'complex_credibility_eval',
    {
      title: 'Evaluate Complex Corrective Pattern Credibility',
      description:
        'Evaluates credibility tier and estimated public analyst visibility for complex combinations vs simple counts.',
      inputSchema: {
        isComplex: z.boolean().default(true),
        hasSimpleConfirmation: z.boolean().default(false)
      }
    },
    async ({ isComplex, hasSimpleConfirmation }) => {
      return okToolResult(
        'Complex pattern credibility evaluated.',
        PatternEngines.evaluateComplexCredibility({ isComplex, hasSimpleConfirmation })
      );
    }
  );

  // 26. Complex Corrective Market-End Restriction Check
  server.registerTool(
    'complex_market_end_restriction',
    {
      title: 'Evaluate Complex Corrective Market-End Restriction',
      description:
        'Checks Advanced Elliott Session 16 rules for whether a complex combination is permitted at the live edge of the market or in past structure.',
      inputSchema: {
        isMarketEnd: z.boolean().default(true),
        simplePatternPossible: z.boolean().default(false),
        hasStrongConfirmation: z.boolean().default(false)
      }
    },
    async ({ isMarketEnd, simplePatternPossible, hasStrongConfirmation }) => {
      return okToolResult(
        'Complex market-end restriction evaluated.',
        PatternEngines.evaluateComplexMarketEndRestriction({
          isMarketEnd,
          simplePatternPossible,
          hasStrongConfirmation
        })
      );
    }
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 4: Specialized Pattern Engines (Sessions 9–19)
 * Covers Diagonal (S9), Zigzag (S10), Entry Strategy (S11), Flat 8 Subtypes (S12–13),
 * Triangle Std & Adv (S14–15), Complex W-X-Y & X-Wave (S16–17),
 * Extension & TMV/PRZ Trailing (S18), and 8-Wave Characteristics & Risk Checklist (S19).
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  ExtensionEngine,
  TMVAlternate,
  TMVIdeal,
  TMVPrime,
  calculateTMVTargets,
  detectWave3Extension,
  detectWave5Extension,
  validateWave1Extension,
  validateWaveExtension
} from '../../../engine/extensionEngine.ts';
import {
  calculateZigzagTargets,
  identifyDiagonal,
  identifyZigzag
} from '../../../engine/fractalEngine.ts';
import { PatternEngines } from '../../../engine/patternEngines.ts';
import {
  CandlesArraySchema,
  WaveDirectionSchema,
  WaveRoleSchema,
  WaveScenarioSchema
} from '../../schemas.ts';
import { errToolResult, okToolResult } from '../utils.ts';

export function registerPatternEnginesTools(server: McpServer): void {
  // ── Session 9: Diagonal & Anti-Diagonal ─────────────────────────────────────
  server.registerTool(
    'pattern_diagonal_analyze',
    {
      title: 'Analyze Diagonal & Anti-Diagonal Patterns (Session 9)',
      description:
        'Runs full Session 9 Diagonal/Anti-Diagonal evaluation on a scenario (`PatternEngines.analyzeDiagonal`, `identifyDiagonal`) OR runs granular signature/early/leading/impulsive/strength/ending/post-correction/signal classifiers.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'IDENTIFY_VERTICES_OR_LEGS', 'GRANULAR_SUITE']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        parentWaveLabel: z.string().max(48).default(''),
        legLengths: z.array(z.number().finite().nonnegative()).length(5).optional(),
        subwaveCounts: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]).default([3, 3, 3, 3, 3]),
        waveLocation: z.enum(['1', '3', '5', 'A', 'C']).default('5'),
        hasRule3Overlap: z.boolean().default(true),
        w1Subwaves: z.union([z.literal(3), z.literal(5)]).default(3),
        w2Subwaves: z.union([z.literal(3), z.literal(5)]).default(3),
        w3CoversW2Pct: z.number().finite().default(120),
        postCorrectionPct: z.number().finite().default(61.8),
        postMoveConfirmed: z.boolean().default(true),
        direction: WaveDirectionSchema.default('BULLISH')
      },
      annotations: {
        title: 'Diagonal Analyzer (S9)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeDiagonal(params.scenario, params.candles || [], params.parentWaveLabel);
        const coreIdent = identifyDiagonal(params.scenario.vertices, {
          waveLocation: params.waveLocation,
          subwaveCounts: params.subwaveCounts,
          direction: params.scenario.direction
        });
        return okToolResult(`Session 9 Diagonal verdict: ${report.variantLabelFa} (detected=${report.detected}).`, {
          report,
          identifyDiagonalResult: coreIdent
        });
      }

      if (params.mode === 'IDENTIFY_VERTICES_OR_LEGS') {
        if (params.scenario?.vertices && params.scenario.vertices.length >= 6) {
          const res = identifyDiagonal(params.scenario.vertices, {
            waveLocation: params.waveLocation,
            hasRule3Overlap: params.hasRule3Overlap,
            subwaveCounts: params.subwaveCounts,
            direction: params.direction
          });
          return okToolResult(`Identified diagonal from vertices: ${res.category} (valid=${res.isValid}).`, res);
        }
        const waves = (params.legLengths || [100, 55, 80, 45, 60]).map((len, idx) => ({
          length: len,
          subwaveCount: params.subwaveCounts[idx]
        }));
        const res = identifyDiagonal(waves, {
          waveLocation: params.waveLocation,
          hasRule3Overlap: params.hasRule3Overlap,
          subwaveCounts: params.subwaveCounts,
          direction: params.direction
        });
        return okToolResult(`Identified diagonal from 5 leg lengths: ${res.category} (valid=${res.isValid}).`, res);
      }

      const [l1, , l3, , l5] = params.legLengths || [100, 55, 80, 45, 60];
      const sig = PatternEngines.classifyDiagonalStructureSignature(params.subwaveCounts, {
        hasRule3Overlap: params.hasRule3Overlap
      });
      const early = PatternEngines.detectEarlyDiagonalFromWave1And2(params.w1Subwaves, params.w2Subwaves, {
        w3CoversW2Pct: params.w3CoversW2Pct,
        hasRule3Overlap: params.hasRule3Overlap
      });
      const leadingW3 = PatternEngines.classifyLeadingDiagonalFromWave3({
        w3SubwaveCounts: params.subwaveCounts,
        w1Subwaves: params.w1Subwaves,
        w2Subwaves: params.w2Subwaves
      });
      const impulsiveDiag = PatternEngines.classifyImpulsiveDiagonal(params.subwaveCounts, {
        hasRule3Overlap: params.hasRule3Overlap
      });
      const strengthOrder = PatternEngines.classifyDiagonalStrengthOrder(l1, l3, l5);
      const endingCtx = PatternEngines.classifyEndingDiagonalContext({
        diagonalWaveSlot: params.waveLocation,
        postDropRetracementPct: params.postCorrectionPct
      });
      const postCorr = PatternEngines.evaluatePostDiagonalCorrection(
        strengthOrder.isBroadeningWedge,
        params.postCorrectionPct
      );
      const signal = PatternEngines.getDiagonalTradingSignal({
        diagonalWaveSlot: params.waveLocation,
        postDropConfirmed: params.postMoveConfirmed,
        postRiseConfirmed: params.postMoveConfirmed
      });

      return okToolResult(`Executed full Session 9 Diagonal granular suite.`, {
        classifyDiagonalStructureSignature: sig,
        detectEarlyDiagonalFromWave1And2: early,
        classifyLeadingDiagonalFromWave3: leadingW3,
        classifyImpulsiveDiagonal: impulsiveDiag,
        classifyDiagonalStrengthOrder: strengthOrder,
        classifyEndingDiagonalContext: endingCtx,
        evaluatePostDiagonalCorrection: postCorr,
        getDiagonalTradingSignal: signal
      });
    }
  );

  // ── Session 10: Zigzag ──────────────────────────────────────────────────────
  server.registerTool(
    'pattern_zigzag_analyze',
    {
      title: 'Analyze Zigzag Patterns, Variants (5-3-5/3-3-3/3-5-5), AB=CD & Post Targets (Session 10)',
      description:
        'Runs full Session 10 Zigzag evaluation (`analyzeZigzag`, `identifyZigzag`, `calculateZigzagTargets`) plus every granular Session 10 classifier and full workflow orchestrator.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'IDENTIFY_ABC', 'WORKFLOW_AND_GRANULAR']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        lenA: z.number().finite().positive().default(100),
        lenB: z.number().finite().positive().default(50),
        lenC: z.number().finite().positive().default(110),
        subwaves: z.tuple([z.union([z.literal(3), z.literal(5)]), z.union([z.literal(3), z.literal(5)]), z.union([z.literal(3), z.literal(5)])]).default([5, 3, 5]),
        isMarketEnd: z.boolean().default(false),
        hasExtraConfirmation: z.boolean().default(false)
      },
      annotations: {
        title: 'Zigzag Analyzer (S10)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeZigzag(params.scenario, params.candles || []);
        const targets = calculateZigzagTargets({
          vertices: params.scenario.vertices,
          direction: params.scenario.direction
        });
        return okToolResult(`Session 10 Zigzag report: detected=${report.detected} (${report.subType}).`, {
          report,
          postZigzagTargets: targets
        });
      }

      if (params.mode === 'IDENTIFY_ABC') {
        const ident = identifyZigzag(
          { length: params.lenA, subwaveCount: params.subwaves[0] },
          { length: params.lenB, subwaveCount: params.subwaves[1] },
          { length: params.lenC, subwaveCount: params.subwaves[2] }
        );
        const targets = calculateZigzagTargets(ident);
        return okToolResult(`Identified Zigzag: ${ident.variantLabelFa} (valid=${ident.isValid}).`, {
          identification: ident,
          targets
        });
      }

      const bPctOfA = (params.lenB / params.lenA) * 100;
      const cCoversB100Pct = (params.lenC / params.lenB) * 100;
      const cProjectionPctOfA = (params.lenC / params.lenA) * 100;

      const workflow = PatternEngines.analyzeZigzagWorkflow({
        subwaves: params.subwaves,
        bPctOfA,
        cCoversB100Pct,
        cProjectionPctOfA,
        isMarketEnd: params.isMarketEnd,
        hasExtraConfirmation: params.hasExtraConfirmation
      });
      const structMode = PatternEngines.classifyCorrectiveStructureMode({
        waveCount: params.subwaves[0]
      });
      const sigClass = PatternEngines.classifyCorrectiveSignature(params.subwaves);
      const waveCEval = PatternEngines.evaluateZigzagWaveC(cCoversB100Pct, params.subwaves);
      const simple333 = PatternEngines.classifySimpleZigzag333({
        subwaves: params.subwaves,
        bPctOfA,
        cCoversB100Pct
      });
      const anti355 = PatternEngines.classifyAntiZigzag355({
        subwaves: params.subwaves,
        cCoversB100Pct
      });
      const projClass = PatternEngines.classifyZigzagByWaveCProjection(cProjectionPctOfA);
      const zType = projClass.type === 'INVALID' ? 'NORMAL' : projClass.type;
      const postTarget = PatternEngines.getZigzagPostPatternTarget({
        zigzagType: zType,
        bPctOfA
      });
      const abcd = PatternEngines.evaluateZigzagAsABCD(params.lenA, params.lenC);

      return okToolResult(`Zigzag workflow: ${workflow.structureType} (valid=${workflow.isValid}).`, {
        workflow,
        classifyCorrectiveStructureMode: structMode,
        classifyCorrectiveSignature: sigClass,
        evaluateZigzagWaveC: waveCEval,
        classifySimpleZigzag333: simple333,
        classifyAntiZigzag355: anti355,
        classifyZigzagByWaveCProjection: projClass,
        getZigzagPostPatternTarget: postTarget,
        evaluateZigzagAsABCD: abcd
      });
    }
  );

  // ── Session 11: Entry Strategy, W2 vs A & Pullback ──────────────────────────
  server.registerTool(
    'pattern_entry_strategy_analyze',
    {
      title: 'Analyze Advanced Elliott Entry Strategy, W2 vs Wave A & Two-Step Sizing (Session 11)',
      description:
        'Runs Session 11 `analyzeEntryStrategy` (50% min rule, 61.8%/78.6% PRZ, 50% fallback, 42-49.9% structured exception, R/R, single vs two-step buying) OR granular `evaluateWave2VsWaveAScenario` & `evaluatePullbackEntry`.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'GRANULAR_DECISION']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        retracementPct: z.number().finite().min(0).max(200).default(61.8),
        subwaveSignature: z.string().max(32).default('5-3-5'),
        hasClassicSR: z.boolean().default(true),
        validityScore: z.number().finite().default(85),
        brokeWave1: z.boolean().default(false),
        priorTurnPct: z.number().finite().optional(),
        pullbackToPct: z.number().finite().nullable().optional(),
        hasSignal: z.boolean().default(true)
      },
      annotations: {
        title: 'Entry Strategy Engine (S11)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeEntryStrategy(params.scenario, params.candles || []);
        return okToolResult(
          `Entry Verdict: ${report.entryAction} (${report.entryActionLabelFa}) | W2 Prob=${report.w2ProbabilityPct}% vs A Prob=${report.waveAProbabilityPct}% | StepMode=${report.stepMode}.`,
          report
        );
      }

      const w2VsA = PatternEngines.evaluateWave2VsWaveAScenario({
        retracementPct: params.retracementPct,
        subwaveSignature: params.subwaveSignature,
        hasClassicSR: params.hasClassicSR,
        validityScore: params.validityScore,
        brokeWave1: params.brokeWave1
      });
      const pullback = PatternEngines.evaluatePullbackEntry({
        priorTurnPct: params.priorTurnPct ?? params.retracementPct,
        pullbackToPct: params.pullbackToPct ?? 50,
        rawRetracementPct: params.retracementPct,
        extremeRetracementPct: params.retracementPct,
        brokeWave1: params.brokeWave1,
        hasSignal: params.hasSignal
      });
      return okToolResult(`W2 vs A: ${w2VsA.w2VsAScenario} (${w2VsA.w2ProbabilityPct}%) | Pullback: ${pullback.status}.`, {
        evaluateWave2VsWaveAScenario: w2VsA,
        evaluatePullbackEntry: pullback
      });
    }
  );

  // ── Sessions 12–13: Flat (8 Subtypes) & Wave-4 Knot Untangler ───────────────
  server.registerTool(
    'pattern_flat_analyze',
    {
      title: 'Analyze Flat Patterns (8 Subtypes), Evolution & W4 Knot-Untangler (Sessions 12–13)',
      description:
        'Evaluates all 8 Advanced Elliott Flat subtypes (Regular, B/C/Double-Deficient, Irregular, Irregular-Deficient, Irregular-Extended, Deprecated Running) + Market-End policy + Knot-Untangler & simple counting priority.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'GRANULAR_SUITE']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        analystAdoptionPct: z.number().finite().min(0).max(100).default(45),
        stopClusterDensity: z.enum(['LOW', 'HIGH']).default('HIGH'),
        zigzagCountable: z.boolean().default(false),
        flatCountable: z.boolean().default(true),
        combinationCountable: z.boolean().default(false),
        wave4SubwaveCount: z.number().int().min(1).max(15).default(5),
        hasCountingDeadEnd: z.boolean().default(true),
        subwavesTuple: z.tuple([z.number(), z.number(), z.number()]).default([3, 3, 5]),
        w4PracticalType: z
          .enum(['STANDARD_ZIGZAG', 'IRREGULAR_FLAT', 'DOUBLE_DEFICIENT_FLAT'])
          .default('IRREGULAR_FLAT')
      },
      annotations: {
        title: 'Flat & Knot-Untangler (S12-13)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const evolution = PatternEngines.evaluateCorrectionEvolution({
        analystAdoptionPct: params.analystAdoptionPct
      });
      const psychology = PatternEngines.evaluateActorStopPsychology({
        currentPatternFamily: 'FLAT',
        stopClusterDensity: params.stopClusterDensity
      });
      const priority = PatternEngines.evaluateFlatCountingPriority({
        zigzagCountable: params.zigzagCountable,
        flatCountable: params.flatCountable,
        combinationCountable: params.combinationCountable
      });
      const untangler = PatternEngines.evaluateWave4FlatKnotUntangler({
        wave4SubwaveCount: params.wave4SubwaveCount,
        hasCountingDeadEnd: params.hasCountingDeadEnd
      });
      const simpleClass = PatternEngines.evaluateSimpleCountingClassification({
        subwaves: params.subwavesTuple
      });
      const practicalW4 = PatternEngines.evaluatePracticalWave4Flat({
        w4Pattern: params.w4PracticalType
      });

      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeFlat(params.scenario, params.candles || [], {
          analystAdoptionPct: params.analystAdoptionPct
        });
        return okToolResult(`Session 12–13 Flat Verdict: ${report.subtypeLabelFa} (policy=${report.tradingPolicyAction}).`, {
          report,
          evolution,
          psychology
        });
      }

      return okToolResult(`Flat Granular Suite: recommended=${priority.recommendedChoice}, W4=${untangler.action}.`, {
        evaluateCorrectionEvolution: evolution,
        evaluateActorStopPsychology: psychology,
        evaluateFlatCountingPriority: priority,
        evaluateWave4FlatKnotUntangler: untangler,
        evaluateSimpleCountingClassification: simpleClass,
        evaluatePracticalWave4Flat: practicalW4
      });
    }
  );

  // ── Sessions 14–15: Triangle & Advanced Triangle Suite ──────────────────────
  server.registerTool(
    'pattern_triangle_analyze',
    {
      title: 'Analyze Triangle Patterns (Contracting/Expanding/Limited/Unlimited, Box 3 Timing) (Sessions 14–15)',
      description:
        'Runs full Session 14–15 Triangle analyzer (`analyzeTriangle`) and all 14 granular Triangle evaluators (Tradability, Indecision, Scope, 50% Retracement, Box-3 Timing, Trading Entry, Rarity, Largest-Wave Naming, Trendlines, TSE_ZOB & W5 Ending Triangle).',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'GRANULAR_SUITE']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        parentRole: WaveRoleSchema.default('CORRECTIVE'),
        parentWaveLabel: z.string().max(48).default('4'),
        labels: z.array(z.string().max(16)).max(10).default(['A', 'B', 'C', 'D', 'E']),
        subwaves: z.array(z.number().int().min(1).max(9)).max(10).default([3, 3, 3, 3, 3]),
        triangleType: z.enum(['CONTRACTING', 'EXPANDING']).default('CONTRACTING'),
        mainTrend: WaveDirectionSchema.default('BULLISH'),
        triangleSlope: z.enum(['ASCENDING', 'DESCENDING', 'SYMMETRIC']).default('SYMMETRIC'),
        touches: z.number().int().min(0).max(20).default(3),
        waveAIsTriangle: z.boolean().default(false),
        waveBIsTriangle: z.boolean().default(false),
        retraceRatiosPct: z.array(z.number().finite()).max(10).default([62, 58, 54, 52]),
        boxSpanRatio: z.number().finite().min(0).max(2).default(0.55),
        entryStyle: z
          .enum(['AT_E_BEFORE_BREAKOUT', 'AFTER_BREAKOUT_PULLBACK', 'AFTER_BREAKOUT_NO_PULLBACK'])
          .default('AFTER_BREAKOUT_PULLBACK'),
        legs: z
          .object({
            legA: z.number().positive(),
            legB: z.number().positive(),
            legC: z.number().positive(),
            legD: z.number().positive()
          })
          .default({ legA: 100, legB: 82, legC: 65, legD: 50 }),
        wave5Structure: z.enum(['TRIANGLE', 'DIAGONAL', 'IDEAL']).default('TRIANGLE')
      },
      annotations: {
        title: 'Triangle Analyzer (S14-15)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeTriangle(
          params.scenario,
          params.candles || [],
          params.parentRole,
          params.parentWaveLabel
        );
        return okToolResult(
          `Triangle Analysis: ${report.triangleTypeLabelFa} (positionValid=${report.positionValid}, tradable=${report.tradabilityStatus}).`,
          report
        );
      }

      const correctiveSlot = (['2', '4', 'B'].includes(params.parentWaveLabel)
        ? params.parentWaveLabel
        : '4') as '2' | '4' | 'B';

      const suite = {
        evaluateTriangleTradability: PatternEngines.evaluateTriangleTradability({
          hasClear5Waves: params.labels.length >= 5,
          hasDefinedEnd: true
        }),
        classifyTriangleStructureAndNaming: PatternEngines.classifyTriangleStructureAndNaming({
          labels: params.labels,
          subwaves: params.subwaves,
          declaredAsTriangle: true
        }),
        evaluateTriangleMarketIndecision: PatternEngines.evaluateTriangleMarketIndecision({
          marketState: 'INDECISIVE',
          subwaves: params.subwaves
        }),
        evaluateTriangleContinuationAndExit: PatternEngines.evaluateTriangleContinuationAndExit({
          mainTrend: params.mainTrend,
          correctiveSlot,
          breakoutDirection: 'WITH_TREND',
          isEComplete: true
        }),
        evaluateTriangleCounterTrend: PatternEngines.evaluateTriangleCounterTrend({
          mainTrend: params.mainTrend,
          triangleSlope: params.triangleSlope
        }),
        evaluateZobPracticalTriangle: PatternEngines.evaluateZobPracticalTriangle({
          waveSlot: (['1', '2', '3', '4', '5', 'B'].includes(params.parentWaveLabel)
            ? params.parentWaveLabel
            : '4') as '1' | '2' | '3' | '4' | '5' | 'B',
          triangleType: params.triangleType,
          subwaves: params.subwaves,
          breakoutPullbackConfirmed: params.entryStyle === 'AFTER_BREAKOUT_PULLBACK'
        }),
        evaluateTriangleTrendlineTouches: PatternEngines.evaluateTriangleTrendlineTouches(params.touches),
        evaluateTriangleScope: PatternEngines.evaluateTriangleScope({
          waveAIsTriangle: params.waveAIsTriangle,
          waveBIsTriangle: params.waveBIsTriangle
        }),
        evaluateTriangle50Retracement: PatternEngines.evaluateTriangle50Retracement(params.retraceRatiosPct),
        evaluateTriangleBoxTiming: PatternEngines.evaluateTriangleBoxTiming(params.boxSpanRatio),
        evaluateTriangleTradingEntry: PatternEngines.evaluateTriangleTradingEntry({
          entryStyle: params.entryStyle,
          beforeBox3: params.boxSpanRatio < 0.667
        }),
        evaluateTriangleRarity: PatternEngines.evaluateTriangleRarity({
          triangleType: params.triangleType,
          isUnlimited: params.waveAIsTriangle || params.waveBIsTriangle,
          waveAIsTriangle: params.waveAIsTriangle
        }),
        classifyTriangleByLargestWave: PatternEngines.classifyTriangleByLargestWave(params.legs),
        evaluateTriangleTrendlineCredibility: PatternEngines.evaluateTriangleTrendlineCredibility(params.touches),
        evaluateWave5EndingTriangle: PatternEngines.evaluateWave5EndingTriangle(params.wave5Structure)
      };

      return okToolResult(
        `Triangle Granular Suite: ${suite.evaluateTriangleScope.scope} / ${suite.evaluateTriangleBoxTiming.timingZone} / entryRisk=${suite.evaluateTriangleTradingEntry.riskLevel}.`,
        suite
      );
    }
  );

  // ── Sessions 16–17: Complex Combinations (W-X-Y & X-Wave) ───────────────────
  server.registerTool(
    'pattern_complex_analyze',
    {
      title: 'Analyze Complex Combinations (W-X-Y, X-Wave & Counting Priority) (Sessions 16–17)',
      description:
        'Evaluates standard & non-standard W-X-Y / W-X-Y-X-Z combinations, X-Wave structure (>=3 candles), 7-level priority ranking, market-end restriction, Fars TSE case, OR runs `runSession17ComplexCli`.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'GRANULAR_SUITE', 'SESSION17_CLI']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        signature: z.string().max(48).default('Z-X-Z'),
        xWaveKind: z.enum(['ZIGZAG', 'IMPULSIVE', 'SINGLE', 'AUTO']).default('AUTO'),
        xWaveCandles: z.number().int().min(1).max(200).default(4),
        isMarketEnd: z.boolean().default(false),
        simplePatternPossible: z.boolean().default(false),
        hasStrongConfirmation: z.boolean().default(false),
        cliJsonRequest: z.string().max(8000).optional()
      },
      annotations: {
        title: 'Complex W-X-Y Engine (S16-17)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SESSION17_CLI') {
        const raw =
          params.cliJsonRequest ||
          JSON.stringify({ action: 'detect_standard', payload: { signature: params.signature } });
        const parsed = JSON.parse(PatternEngines.runSession17ComplexCli(raw));
        return okToolResult(`Executed Session 17 Complex CLI (${parsed.action || 'cli'}).`, parsed);
      }

      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeComplexPattern(params.scenario, params.candles || [], {
          signature: params.signature,
          isMarketEnd: params.isMarketEnd,
          hasStrongConfirmation: params.hasStrongConfirmation
        });
        return okToolResult(
          `Complex Combination Report: signature=${report.patternSignature}, priorityRank=${report.priorityRank}, standard=${report.standard}.`,
          report
        );
      }

      const suite = {
        evaluateComplexCombinationSignature: PatternEngines.evaluateComplexCombinationSignature(params.signature),
        evaluateXWave: PatternEngines.evaluateXWave({
          kind: params.xWaveKind,
          candleCount: params.xWaveCandles
        }),
        evaluateComplexThreeCardinalRules: PatternEngines.evaluateComplexThreeCardinalRules({
          wave2RetracePctOf1: 50,
          wave3Len: 140,
          wave1Len: 100,
          wave5Len: 110,
          wave4RetracePctOf3: 38.2
        }),
        selectPatternByCountingPriority: PatternEngines.selectPatternByCountingPriority({
          complex: true,
          flat: false,
          zigzag: params.simplePatternPossible
        }),
        evaluateComplexCredibility: PatternEngines.evaluateComplexCredibility({
          isComplex: true,
          hasSimpleConfirmation: params.hasStrongConfirmation
        }),
        evaluateComplexMarketEndRestriction: PatternEngines.evaluateComplexMarketEndRestriction({
          isMarketEnd: params.isMarketEnd,
          simplePatternPossible: params.simplePatternPossible,
          hasStrongConfirmation: params.hasStrongConfirmation
        }),
        evaluateFarsComplexCase: PatternEngines.evaluateFarsComplexCase({
          signature: params.signature,
          cardinalRulesPassed: true,
          xWaveCandles: params.xWaveCandles
        }),
        recommendSimpleVsComplex: PatternEngines.recommendSimpleVsComplex({
          simplePossible: params.simplePatternPossible,
          complexPossible: true
        }),
        recommendSimpleCountingInComplex: PatternEngines.recommendSimpleCountingInComplex({
          simpleZPossible: params.simplePatternPossible,
          standardZXZPossible: true
        }),
        evaluateFarsWaveStructure: PatternEngines.evaluateFarsWaveStructure({
          signature: params.signature,
          x1Candles: params.xWaveCandles
        })
      };

      return okToolResult(
        `Complex Granular Suite (${params.signature}): tier=${suite.evaluateComplexCombinationSignature.combinationTier}, XWave=${suite.evaluateXWave.xWaveType}.`,
        suite
      );
    }
  );

  // ── Session 18: Extensions, TMV, PRZ & Trailing Stop ────────────────────────
  server.registerTool(
    'pattern_extension_tmv_analyze',
    {
      title: 'Analyze Wave 1/3/5 Extensions, TMV Targets, PRZ & Trailing Stop (Session 18)',
      description:
        'Runs full `ExtensionEngine` (`validateWaveExtension`, `validateWave1Extension`, `detectWave3Extension`, `detectWave5Extension`, `TMVPrime`, `TMVIdeal`, `TMVAlternate`, `calculateTMVTargets`) and `PatternEngines` Session 18 trailing stop & CLI tools.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'CALCULATE_TMV', 'GRANULAR_SUITE', 'SESSION18_CLI']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        x: z.number().finite().default(100),
        y: z.number().finite().default(200),
        z: z.number().finite().default(150),
        direction: WaveDirectionSchema.default('BULLISH'),
        wave1Len: z.number().finite().positive().default(100),
        wave3Len: z.number().finite().positive().default(200),
        wave5Len: z.number().finite().positive().default(100),
        wave2RetracePct: z.number().finite().default(30),
        wave4RetracePct: z.number().finite().default(32),
        retracementPctForPrz: z.number().finite().default(61.8),
        tmvPrimeHit: z.boolean().default(true),
        tmvIdealHit: z.boolean().default(false),
        tmvAlternateHit: z.boolean().default(false),
        cliJsonRequest: z.string().max(8000).optional()
      },
      annotations: {
        title: 'Extension, TMV & Trailing Stop (S18)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SESSION18_CLI') {
        const raw =
          params.cliJsonRequest ||
          JSON.stringify({ action: 'calculate_tmv', payload: { x: params.x, y: params.y, z: params.z } });
        const parsed = JSON.parse(PatternEngines.runSession18ExtensionTmvCli(raw));
        return okToolResult(`Executed Session 18 Extension/TMV CLI (${parsed.action || 'cli'}).`, parsed);
      }

      if (params.mode === 'CALCULATE_TMV') {
        const prime = TMVPrime(params.x, params.y);
        const ideal = TMVIdeal(params.x, params.y, params.z);
        const alt1618 = TMVAlternate(params.x, params.y, params.z, 161.8);
        const alt2618 = TMVAlternate(params.x, params.y, params.z, 261.8);
        const bundle = calculateTMVTargets({ x: params.x, y: params.y, z: params.z, direction: params.direction });
        const fullTmv = ExtensionEngine.calculateTMVTargets({ x: params.x, y: params.y, z: params.z, direction: params.direction });
        return okToolResult(`TMV Targets: Prime=${prime}, Ideal=${ideal}, Alt161.8=${alt1618}.`, {
          tmvPrime: prime,
          tmvIdeal: ideal,
          tmvAlternate1618: alt1618,
          tmvAlternate2618: alt2618,
          calculateTMVTargets: bundle,
          extensionEngineResult: fullTmv
        });
      }

      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const extReport = validateWaveExtension(params.scenario, params.candles || []);
        const w1Only = validateWave1Extension(params.scenario, params.candles || []);
        const w3Only = detectWave3Extension(params.scenario);
        const w5Only = detectWave5Extension(params.scenario);
        const trailingReport = PatternEngines.analyzeExtensionAndTrailing(
          params.scenario,
          params.candles || [],
          extReport.tmvTargets?.tmvPrime ?? undefined,
          extReport.tmvTargets?.tmvIdeal ?? undefined,
          extReport.tmvTargets?.tmvAlternate ?? undefined
        );
        return okToolResult(
          `Extension Analysis: extended=${extReport.extendedWave || 'NONE'}, trailing=${trailingReport.trailingStopStage}.`,
          {
            extensionValidation: extReport,
            wave1Detail: w1Only,
            wave3Detail: w3Only,
            wave5Detail: w5Only,
            trailingReport
          }
        );
      }

      const wave3PctOf1 = (params.wave3Len / params.wave1Len) * 100;
      const wave5PctOf3 = (params.wave5Len / params.wave3Len) * 100;
      const suite = {
        evaluateRelativeWaveExtension: PatternEngines.evaluateRelativeWaveExtension({
          wave1Len: params.wave1Len,
          wave3Len: params.wave3Len,
          wave5Len: params.wave5Len
        }),
        evaluateWave1Extension: PatternEngines.evaluateWave1Extension({
          afterCorrection: true,
          priorMoveCoveragePct: 110,
          wave2RetracePct: params.wave2RetracePct
        }),
        evaluateWave3Extension: PatternEngines.evaluateWave3Extension({
          wave3PctOf1,
          wave4RetracePct: params.wave4RetracePct
        }),
        evaluateWave5Extension: PatternEngines.evaluateWave5Extension({
          wave5PctOf3
        }),
        evaluateTmvTargets: PatternEngines.evaluateTmvTargets({
          x: params.x,
          y: params.y,
          z: params.z,
          direction: params.direction
        }),
        evaluatePrzReversalZone: PatternEngines.evaluatePrzReversalZone({
          retracementPct: params.retracementPctForPrz
        }),
        evaluateTmvTrailingStopStep: PatternEngines.evaluateTmvTrailingStopStep({
          tmvPrimeHit: params.tmvPrimeHit,
          tmvIdealHit: params.tmvIdealHit,
          tmvAlternateHit: params.tmvAlternateHit,
          wave5Extended: wave5PctOf3 > 161.8,
          wave2Low: params.z,
          ret618Level: params.z + (params.y - params.x) * 0.618,
          proj100Level: params.z + (params.y - params.x)
        })
      };

      return okToolResult(
        `Session 18 Granular Suite: extended=${suite.evaluateRelativeWaveExtension.extendedWave || 'NONE'}, stopStage=${suite.evaluateTmvTrailingStopStep.stage}.`,
        suite
      );
    }
  );

  // ── Session 19: Wave Characteristics (1..5, A..C) & Capital/Risk Checklist ─
  server.registerTool(
    'pattern_characteristics_analyze',
    {
      title: 'Analyze 8-Wave Personalities & Capital/Risk Readiness Checklist (Session 19)',
      description:
        'Runs full Session 19 wave personality diagnosis (`analyzeWaveCharacteristics`) and all 14 individual evaluators (`evaluateWave1..CCharacteristics`, Capital Management, Signal Generation, Risk Readiness, Price Action, Post-Course Path & Fit) + `runSession19CharacteristicsCli`.',
      inputSchema: {
        mode: z.enum(['SCENARIO', 'INDIVIDUAL_AND_CHECKLIST', 'SESSION19_CLI']).default('SCENARIO'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional(),
        wave1Len: z.number().finite().positive().default(100),
        wave3Len: z.number().finite().positive().default(180),
        wave5Len: z.number().finite().positive().default(110),
        wave2RetracePct: z.number().finite().default(61.8),
        wave4RetracePctOf3: z.number().finite().default(38.2),
        waveBRetracePctOfA: z.number().finite().default(55),
        waveCPctOf5: z.number().finite().default(100),
        cliJsonRequest: z.string().max(8000).optional()
      },
      annotations: {
        title: '8-Wave Traits & Risk Checklist (S19)',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.mode === 'SESSION19_CLI') {
        const raw =
          params.cliJsonRequest ||
          JSON.stringify({
            action: 'evaluate_wave3',
            payload: { wave1Len: params.wave1Len, wave3Len: params.wave3Len, wave5Len: params.wave5Len, subwaveCount: 5 }
          });
        const parsed = JSON.parse(PatternEngines.runSession19CharacteristicsCli(raw));
        return okToolResult(`Executed Session 19 Characteristics CLI.`, parsed);
      }

      if (params.mode === 'SCENARIO') {
        if (!params.scenario) return errToolResult('scenario is required in SCENARIO mode.');
        const report = PatternEngines.analyzeWaveCharacteristics(params.scenario, params.candles || []);
        return okToolResult(
          `Session 19 Wave Personality Report: ${report.items.length} wave profiles evaluated.`,
          report
        );
      }

      const individualAndChecklist = {
        wave1: PatternEngines.evaluateWave1Characteristics({
          wave1Len: params.wave1Len,
          wave3Len: params.wave3Len,
          wave5Len: params.wave5Len
        }),
        wave2: PatternEngines.evaluateWave2Characteristics({
          retracePct: params.wave2RetracePct,
          structureType: 'ZIGZAG'
        }),
        wave3: PatternEngines.evaluateWave3Characteristics({
          wave1Len: params.wave1Len,
          wave3Len: params.wave3Len,
          wave5Len: params.wave5Len,
          subwaveCount: 5
        }),
        wave4: PatternEngines.evaluateWave4Characteristics({
          retracePctOf3: params.wave4RetracePctOf3,
          structureType: params.wave4RetracePctOf3 > 50 ? 'FLAT' : 'TRIANGLE'
        }),
        wave5: PatternEngines.evaluateWave5Characteristics({
          wave5Len: params.wave5Len,
          wave3Len: params.wave3Len
        }),
        waveA: PatternEngines.evaluateWaveACharacteristics({
          wave5Subwaves: 3,
          waveASubwaves: 5,
          waveARetracePctOf5: 45
        }),
        waveB: PatternEngines.evaluateWaveBCharacteristics({
          subwaves: 3,
          retracePctOfA: params.waveBRetracePctOfA
        }),
        waveC: PatternEngines.evaluateWaveCCharacteristics({
          coversWaveB100Pct: true,
          pctOfWave5: params.waveCPctOf5
        }),
        capitalManagement: PatternEngines.evaluateCapitalManagementPostChart({
          hasWaveCounting: true,
          hasRiskManagement: true,
          hasPositionSizing: true,
          hasExitPlan: true
        }),
        signalMethods: PatternEngines.evaluateSignalGenerationMethods({
          hasWaveCounting: true,
          usesIndicators: true,
          usesClassicPatterns: true
        }),
        riskReadiness: PatternEngines.evaluateRiskManagementReadiness({
          trailingStopActive: true,
          steppedTakeProfit: true
        }),
        priceActionRole: PatternEngines.evaluatePriceActionRole({
          usesPriceAction: true,
          hasWaveCounting: true,
          usesIndicators: true
        }),
        postCoursePath: PatternEngines.evaluatePostCoursePath({
          readsGlennNeelyBook: true,
          studiesPackages: true,
          practicesCharts: true
        }),
        finalFit: PatternEngines.evaluateFinalWaveCountingFit({
          connectsWithWaveCounting: true
        })
      };

      return okToolResult(
        `Evaluated all 8 wave personalities & 6 trading readiness checklists.`,
        individualAndChecklist
      );
    }
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 7: End-to-End (E2E) Workflows
 * Strictly aligned with the canonical FEI step flow:
 *   Step 1: Timeframe Boundaries & Absolute Bottom
 *   Step 2: Higher-TF Macro Scenarios (LIST view)
 *   Step 3: Lower-TF Fractal Tree & Subwave Drill-Down (SCENARIOS/TREE view)
 *   Optional Separate Layer: Audit & Evaluate/Repair Changes ("ممیزی و ارزیابی تغییرات")
 * Plus full Top-Down Pipeline (Steps 0..11) and actionable Trade Setup Brief.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { AnglePenetrationEngine } from '../../../engine/anglePenetrationEngine.ts';
import { ConfluenceZonesEngine } from '../../../engine/confluenceZonesEngine.ts';
import { FractalEngine, getDegreeForTimeframe } from '../../../engine/fractalEngine.ts';
import { buildCompleteElliottTree } from '../../../engine/fractalTreeBuilder.ts';
import { PatternEngines } from '../../../engine/patternEngines.ts';
import { PivotDetector } from '../../../engine/pivotDetector.ts';
import { RulesEngine, inferWaveRole } from '../../../engine/rulesEngine.ts';
import { SmartRuleAlertEngine } from '../../../engine/smartRuleAlertEngine.ts';
import { TargetProjectionEngine } from '../../../engine/targetProjectionEngine.ts';
import {
  TopDownPipelineEngine,
  coarseWaveCount,
  findAbsoluteBottom,
  getMaxDegree,
  selectStartTimeframe,
  validateAbsoluteBottom
} from '../../../engine/topDownPipeline.ts';
import { TrendStrengthIndicator } from '../../../engine/trendStrengthIndicator.ts';
import type { Candle, WaveScenario } from '../../../types/elliott.ts';
import {
  CandlesArraySchema,
  CandlesByTfSchema,
  MarketTypeSchema,
  TimeframeSchema,
  WaveDirectionSchema,
  WaveScenarioSchema
} from '../../schemas.ts';
import { errToolResult, okToolResult, resolveServerCandles, resolveServerMultiTf } from '../utils.ts';

function buildScenariosFromCandleBottom(
  assetId: string,
  timeframe: string,
  candles: Candle[],
  marketType: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX',
  direction: 'BULLISH' | 'BEARISH',
  bottomIndexOverride?: number
): {
  bottomIndex: number;
  bottomValidation: ReturnType<typeof validateAbsoluteBottom>;
  validLowsCount: number;
  coarse: ReturnType<typeof coarseWaveCount>;
  scenarios: WaveScenario[];
} {
  const lowEval = PivotDetector.findAbsoluteAndValidLows(candles);
  const detectedBottomIdx = findAbsoluteBottom(candles, direction);
  const bottomIdx = Math.max(
    0,
    Math.min(Math.max(0, candles.length - 1), bottomIndexOverride ?? detectedBottomIdx ?? 0)
  );
  const bottomValidation = validateAbsoluteBottom(candles, bottomIdx, direction);
  const maxDeg = getMaxDegree(timeframe, marketType);
  const coarse = coarseWaveCount(candles, bottomIdx, maxDeg, timeframe, direction);

  const rawList: WaveScenario[] =
    coarse.scenarios.length > 0
      ? coarse.scenarios
      : coarse.bestScenario
      ? [coarse.bestScenario]
      : [];

  const enriched = rawList.map((sc, idx) => {
    const validation = RulesEngine.validateStructure(
      sc.patternType,
      sc.vertices,
      sc.direction,
      'ROOT',
      '',
      candles
    );
    return RulesEngine.withScenarioValidationMetadata(
      {
        ...sc,
        id: sc.id || `${assetId}_${timeframe}_sc_${idx}`,
        timeframe,
        degree: sc.degree || getDegreeForTimeframe(timeframe)
      },
      validation,
      candles
    );
  });

  return {
    bottomIndex: bottomIdx,
    bottomValidation,
    validLowsCount: lowEval.validLow ? 1 : 0,
    coarse,
    scenarios: enriched
  };
}

export function registerEndToEndWorkflowTools(server: McpServer): void {
  server.registerTool(
    'e2e_run_top_down_pipeline',
    {
      title: 'Run Unified 11-Step Top-Down Pipeline & 15 Edge-Case Boundary Auditor',
      description:
        'Executes TopDownPipelineEngine (`executeFullPipeline` from multi-TF candles OR `run` on an explicit scenario across Steps 0..11 and all 15 edge-case boundary tables).',
      inputSchema: {
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        timeframe: TimeframeSchema.optional(),
        direction: WaveDirectionSchema.default('BULLISH'),
        candlesByTf: CandlesByTfSchema.optional(),
        scenario: WaveScenarioSchema.optional(),
        scenarios: z.array(WaveScenarioSchema).max(20).optional(),
        useLiveMarket: z.boolean().default(false)
      },
      annotations: {
        title: '11-Step Top-Down Pipeline',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerMultiTf({
        assetId: params.assetId,
        marketType: params.marketType,
        timeframes: ['1M', '1W', '1D', '4H', '1H', '15M'],
        candlesByTf: params.candlesByTf,
        useLiveMarket: params.useLiveMarket
      });

      if (params.scenario) {
        const tf = params.timeframe || params.scenario.timeframe || '1D';
        const candles =
          resolved.candlesByTf[tf] || resolved.candlesByTf['1D'] || Object.values(resolved.candlesByTf)[0] || [];
        const report = TopDownPipelineEngine.run({
          candles,
          candlesByTf: resolved.candlesByTf,
          scenario: params.scenario,
          scenarios: params.scenarios ?? [params.scenario],
          marketType: params.marketType,
          timeframe: tf,
          availableTimeframes: Object.keys(resolved.candlesByTf)
        });
        return okToolResult(
          `TopDownPipelineEngine.run: ${report.steps.length} steps audited, overall=${report.overallStatus}, ${report.edgeCasesTriggered.length} edge cases triggered.`,
          { assetId: params.assetId, marketType: params.marketType, report }
        );
      }

      const fullReport = TopDownPipelineEngine.executeFullPipeline({
        candlesByTf: resolved.candlesByTf,
        marketType: params.marketType,
        timeframe: params.timeframe,
        direction: params.direction
      });

      return okToolResult(
        `TopDownPipelineEngine.executeFullPipeline (${params.assetId}): overall=${fullReport.overallStatus}, scenarios=${fullReport.fullPipelineOutput?.scenarios.length ?? 0}.`,
        {
          assetId: params.assetId,
          marketType: params.marketType,
          report: fullReport
        }
      );
    }
  );

  server.registerTool(
    'e2e_wizard_step1_setup',
    {
      title: 'Wizard Step 1: Timeframe Boundaries & Absolute Bottom Identification',
      description:
        'Executes official Wizard Step 1: evaluates valid TF boundaries (Highest/Lowest Valid TF), picks optimal start TF, identifies Absolute Bottom & Valid Higher Lows, and prepares clean handoff directly into Step 2 (Higher-TF Macro Scenarios).',
      inputSchema: {
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        timeframes: z
          .array(TimeframeSchema)
          .default(['1M', '1W', '1D', '4H', '1H', '15M']),
        candlesByTf: CandlesByTfSchema.optional(),
        useLiveMarket: z.boolean().default(false),
        direction: WaveDirectionSchema.default('BULLISH')
      },
      annotations: {
        title: 'Wizard Step 1: TF & Bottom',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerMultiTf({
        assetId: params.assetId,
        marketType: params.marketType,
        timeframes: params.timeframes,
        candlesByTf: params.candlesByTf,
        useLiveMarket: params.useLiveMarket
      });
      const boundaries = FractalEngine.evaluateTimeframeBoundaries(
        params.marketType,
        Object.keys(resolved.candlesByTf),
        resolved.candlesByTf
      );
      const highestTf = boundaries.highestValidTF;
      const highestCandles = resolved.candlesByTf[highestTf] || resolved.candlesByTf['1W'] || resolved.candlesByTf['1D'] || [];
      const recommendedStartTf = selectStartTimeframe(highestCandles, boundaries.recommendedTFs);
      const bottomIdx = findAbsoluteBottom(highestCandles, params.direction);
      const bottomValidation = validateAbsoluteBottom(highestCandles, bottomIdx, params.direction);
      const lowEval = PivotDetector.findAbsoluteAndValidLows(highestCandles);
      const bottomCandle = bottomIdx !== null ? highestCandles[bottomIdx] : undefined;

      return okToolResult(
        `Wizard Step 1 (${params.assetId}): Bounds [${boundaries.highestValidTF} → ${boundaries.lowestValidTF}], Absolute Bottom @ ${bottomCandle?.low ?? 'N/A'} -> Ready for Step 2 (Higher-TF Macro Scenarios).`,
        {
          assetId: params.assetId,
          marketType: params.marketType,
          workflowSequence: [
            'STEP_1_BOUNDARIES_AND_BOTTOM',
            'STEP_2_HIGHER_TF_SCENARIOS',
            'STEP_3_LOWER_TF_FRACTAL_TREE'
          ],
          nextStep: 'STEP_2_HIGHER_TF_SCENARIOS',
          boundaries,
          recommendedStartTf,
          absoluteBottom: {
            candleIndex: bottomIdx,
            price: bottomCandle ? (params.direction === 'BULLISH' ? bottomCandle.low : bottomCandle.high) : null,
            timestamp: bottomCandle?.timestamp ?? null,
            validation: bottomValidation
          },
          validHigherLows: lowEval.validLow ? [lowEval.validLow] : [],
          maxAllowedDegree: getMaxDegree(highestTf, params.marketType)
        }
      );
    }
  );

  server.registerTool(
    'e2e_wizard_step2_macro_discovery',
    {
      title: 'Wizard Step 2: Higher-TF Macro Scenarios Discovery & Ranking',
      description:
        'Executes official Wizard Step 2 immediately after Step 1 Absolute Bottom confirmation: builds coarse Higher-TF macro cycle scenarios anchored on the Absolute Bottom, evaluates rules & TMV/PRZ projections, and returns ranked scenarios ready for Step 3 (Fractal Tree).',
      inputSchema: {
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        highestTimeframe: TimeframeSchema.default('1W'),
        candles: CandlesArraySchema.optional(),
        useLiveMarket: z.boolean().default(false),
        direction: WaveDirectionSchema.default('BULLISH'),
        bottomCandleIndex: z.number().int().min(0).optional()
      },
      annotations: {
        title: 'Wizard Step 2: Higher-TF Scenarios',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: params.highestTimeframe,
        candles: params.candles,
        useLiveMarket: params.useLiveMarket
      });
      const built = buildScenariosFromCandleBottom(
        params.assetId,
        params.highestTimeframe,
        resolved.candles,
        params.marketType,
        params.direction,
        params.bottomCandleIndex
      );

      const projectionsById = Object.fromEntries(
        built.scenarios.map(sc => [
          sc.id,
          TargetProjectionEngine.projectScenario(sc, resolved.candles, 'ROOT', '')
        ])
      );

      return okToolResult(
        `Wizard Step 2 (${params.assetId} @ ${params.highestTimeframe}): discovered ${built.scenarios.length} macro scenarios -> Next step: STEP_3_LOWER_TF_FRACTAL_TREE.`,
        {
          assetId: params.assetId,
          highestTimeframe: params.highestTimeframe,
          step2InitialView: 'LIST',
          nextStep: 'STEP_3_LOWER_TF_FRACTAL_TREE',
          bottomIndex: built.bottomIndex,
          bottomValidation: built.bottomValidation,
          macroScenarios: built.scenarios,
          projectionsById,
          coarseSummary: {
            selectedPattern: built.coarse.selectedPattern,
            selectedPriorityRank: built.coarse.selectedPriorityRank,
            confidence: built.coarse.confidence,
            boundaryFlags: built.coarse.boundaryFlags
          }
        }
      );
    }
  );

  server.registerTool(
    'e2e_wizard_step3_fractal_tree',
    {
      title: 'Wizard Step 3: Lower-TF Fractal Tree & Recursive Subwave Decomposition',
      description:
        'Executes official Wizard Step 3 immediately after Step 2 macro scenarios confirmation (never hijacked by Audit): classifies higher-TF leg natures, refines down through lower timeframes, and constructs the complete recursive ElliottFractalForest.',
      inputSchema: {
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        macroScenarios: z.array(WaveScenarioSchema).min(1).max(20),
        activeMacroScenarioId: z.string().max(128).optional(),
        confirmedLowestTF: TimeframeSchema.default('4H'),
        candlesByTf: CandlesByTfSchema.optional(),
        useLiveMarket: z.boolean().default(false)
      },
      annotations: {
        title: 'Wizard Step 3: Lower-TF Fractal Tree',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerMultiTf({
        assetId: params.assetId,
        marketType: params.marketType,
        timeframes: ['1M', '1W', '1D', '4H', '1H', '15M'],
        candlesByTf: params.candlesByTf,
        useLiveMarket: params.useLiveMarket
      });
      const activeId = params.activeMacroScenarioId || params.macroScenarios[0].id;
      const primary = params.macroScenarios.find(s => s.id === activeId) || params.macroScenarios[0];
      const startTf = primary.timeframe || '1W';

      const refinement = FractalEngine.refineCyclesAcrossTimeframes(
        resolved.candlesByTf,
        params.macroScenarios,
        startTf,
        params.marketType
      );

      const forest = buildCompleteElliottTree({
        rootScenarios: refinement.refinedScenarios,
        activeRootScenarioId: activeId,
        marketType: params.marketType,
        confirmedLowestTF: params.confirmedLowestTF,
        candlesByTf: resolved.candlesByTf
      });

      return okToolResult(
        `Wizard Step 3 (${params.assetId}): Fractal Tree built with ${forest.totalScenarios} scenario nodes & ${forest.totalLegsCount} wave legs down to ${params.confirmedLowestTF}.`,
        {
          assetId: params.assetId,
          step3InitialView: 'SCENARIOS',
          confirmedLowestTF: params.confirmedLowestTF,
          refinementSummary: refinement.summary,
          forest
        }
      );
    }
  );

  server.registerTool(
    'e2e_analyze_asset_from_scratch',
    {
      title: 'Full End-to-End Multi-TF Asset Elliott Wave Analysis',
      description:
        'Single-call complete Elliott Wave analysis from raw asset symbol/candles following Step 1 (Boundaries & Bottom) -> Step 2 (Macro Scenarios) -> Step 3 (Fractal Tree Refinement) + Projections, Entry Strategy & Trend Strength.',
      inputSchema: {
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        timeframes: z
          .array(TimeframeSchema)
          .default(['1M', '1W', '1D', '4H', '1H']),
        candlesByTf: CandlesByTfSchema.optional(),
        useLiveMarket: z.boolean().default(false),
        direction: WaveDirectionSchema.default('BULLISH')
      },
      annotations: {
        title: 'Full E2E Elliott Analysis',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerMultiTf({
        assetId: params.assetId,
        marketType: params.marketType,
        timeframes: params.timeframes,
        candlesByTf: params.candlesByTf,
        useLiveMarket: params.useLiveMarket
      });

      // Step 1: Timeframes & Absolute Bottom
      const boundaries = FractalEngine.evaluateTimeframeBoundaries(
        params.marketType,
        Object.keys(resolved.candlesByTf),
        resolved.candlesByTf
      );
      const highTf = boundaries.highestValidTF;
      const highCandles = resolved.candlesByTf[highTf] || resolved.candlesByTf['1D'] || [];

      // Step 2: Higher-TF Macro Scenarios
      const macroBuilt = buildScenariosFromCandleBottom(
        params.assetId,
        highTf,
        highCandles,
        params.marketType,
        params.direction
      );
      const primary = macroBuilt.scenarios[0];

      // Step 3: Lower-TF Refinement & Fractal Tree
      const refinement =
        macroBuilt.scenarios.length > 0
          ? FractalEngine.refineCyclesAcrossTimeframes(
              resolved.candlesByTf,
              macroBuilt.scenarios,
              highTf,
              params.marketType
            )
          : null;

      const forest =
        primary && refinement
          ? buildCompleteElliottTree({
              rootScenarios: refinement.refinedScenarios,
              activeRootScenarioId: primary.id,
              marketType: params.marketType,
              confirmedLowestTF: boundaries.lowestValidTF,
              candlesByTf: resolved.candlesByTf
            })
          : null;

      const projection = primary ? TargetProjectionEngine.projectScenario(primary, highCandles, 'ROOT', '') : null;
      const entryStrategy = primary ? PatternEngines.analyzeEntryStrategy(primary, highCandles) : null;
      const trendStrength = primary ? TrendStrengthIndicator.analyzeScenario(primary, highCandles) : null;

      return okToolResult(
        `Complete E2E analysis for ${params.assetId}: ${boundaries.highestValidTF}→${boundaries.lowestValidTF}, primary=${primary?.patternType ?? 'NONE'} (score=${primary?.validityScore ?? 0}%).`,
        {
          assetId: params.assetId,
          marketType: params.marketType,
          dataSource: resolved.sourceLabel,
          step1BoundariesAndBottom: {
            boundaries,
            bottomIndex: macroBuilt.bottomIndex,
            bottomValidation: macroBuilt.bottomValidation,
            validLowsCount: macroBuilt.validLowsCount
          },
          step2MacroScenarios: macroBuilt.scenarios,
          step3FractalTree: {
            refinementSummary: refinement?.summary ?? null,
            forest
          },
          primaryProjection: projection,
          entryStrategy,
          trendStrength
        }
      );
    }
  );

  server.registerTool(
    'e2e_evaluate_and_repair_changes',
    {
      title: 'Separate Optional Audit: Evaluate User Edits, Diagnose Edge Cases & Suggest/Apply Repairs',
      description:
        'Implements the standalone floating/dockable Audit Workspace Panel ("ممیزی و ارزیابی تغییرات") as an independent optional MCP workflow (never blocking Wizard Steps 1->2->3). Runs RulesEngine + SmartRuleAlertEngine + TopDownPipelineEngine + ConfluenceZones + AnglePenetration and optionally repairs degree caps or invalid labels.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        timeframe: TimeframeSchema.optional(),
        useLiveMarket: z.boolean().default(false),
        parentRole: z.enum(['ROOT', 'MOTIVE', 'CORRECTIVE']).default('ROOT'),
        parentWaveLabel: z.string().max(48).default(''),
        applySafeRepairs: z.boolean().default(false)
      },
      annotations: {
        title: 'Separate Audit & Repair Workspace',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const tf = params.timeframe || params.scenario.timeframe || '1D';
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: tf,
        candles: params.candles,
        useLiveMarket: params.useLiveMarket
      });
      const candles = resolved.candles;

      const validation = RulesEngine.validateStructure(
        params.scenario.patternType,
        params.scenario.vertices,
        params.scenario.direction,
        params.parentRole,
        params.parentWaveLabel,
        candles
      );
      const smartAlerts = SmartRuleAlertEngine.evaluateScenario(
        params.scenario,
        candles,
        params.parentRole,
        params.parentWaveLabel
      );
      const pipelineAudit = TopDownPipelineEngine.run({
        candles,
        scenario: params.scenario,
        marketType: params.marketType,
        timeframe: tf,
        parentRole: params.parentRole,
        parentWaveLabel: params.parentWaveLabel
      });
      const confluence = ConfluenceZonesEngine.analyze(params.scenario, candles, 1.8);
      const anglePen = AnglePenetrationEngine.analyze(
        params.scenario,
        candles,
        params.parentRole,
        params.parentWaveLabel
      );
      const degreeOpportunity = FractalEngine.detectDegreePromotionOpportunity(params.scenario, candles);

      let repairedScenario: WaveScenario | null = null;
      const appliedRepairs: string[] = [];

      if (params.applySafeRepairs) {
        let next = {
          ...params.scenario,
          vertices: [...params.scenario.vertices].sort((a, b) => a.candleIndex - b.candleIndex),
          rulesResults: validation.rules,
          validityScore: validation.validityScore,
          idealnessScore: validation.idealnessScore,
          confidenceScore: validation.confidenceScore,
          invalidationPrice: validation.invalidationPrice,
          targets: validation.targets
        };
        if (next.vertices.length !== params.scenario.vertices.length ||
          next.vertices.some((v, i) => v.candleIndex !== params.scenario.vertices[i]?.candleIndex)) {
          appliedRepairs.push('Sorted wave vertices chronologically by candleIndex.');
        }
        if (degreeOpportunity.shouldPromote) {
          const promoted = FractalEngine.promoteScenarioDegrees(next, params.marketType, tf);
          if (promoted.promoted) {
            next = promoted.scenario;
            appliedRepairs.push(`Promoted wave degree to ${next.degree} per breakout rule.`);
          }
        }
        repairedScenario = next;
      }

      const hardFailures = validation.rules.filter(r => r.type === 'HARD' && !r.passed);
      const softFailures = validation.rules.filter(r => r.type !== 'HARD' && !r.passed);

      return okToolResult(
        `Separate Audit verdict: validity=${validation.validityScore}%, hardFails=${hardFailures.length}, deviations=${smartAlerts.deviations.length}, severity=${smartAlerts.alertSeverity}.`,
        {
          auditScope: 'SEPARATE_OPTIONAL_AUDIT_WORKSPACE',
          assetId: params.assetId,
          timeframe: tf,
          alertSeverity: smartAlerts.alertSeverity,
          validityScore: validation.validityScore,
          idealnessScore: validation.idealnessScore,
          confidenceScore: validation.confidenceScore,
          invalidationPrice: validation.invalidationPrice,
          hardFailures,
          softFailures,
          smartAlerts,
          pipelineAudit: {
            overallStatus: pipelineAudit.overallStatus,
            edgeCasesCount: pipelineAudit.edgeCasesTriggered.length,
            edgeCasesTriggered: pipelineAudit.edgeCasesTriggered
          },
          confluenceSummary: {
            zoneCount: confluence.zones.length,
            highConfidenceCount: confluence.highConfidenceCount
          },
          angleSummary: {
            activeLegAngle: anglePen.activeLegAngle,
            overallConfidencePct: anglePen.overallConfidencePct
          },
          degreePromotionOpportunity: degreeOpportunity,
          repairedScenario,
          appliedRepairs
        }
      );
    }
  );

  server.registerTool(
    'e2e_full_trade_setup_brief',
    {
      title: 'Full Actionable Elliott Wave Trade Setup Brief (TMV, PRZ, Confluence, Entry & R:R)',
      description:
        'Generates a complete actionable trade brief combining cardinal rule verification, active wave leg TMV/PRZ overlap, multi-wave confluence clusters, Entry Strategy (1-step vs 2-step), Invalidation Stop, TP1/TP2/TP3, and RSI/Volume trend strength.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.optional(),
        useLiveMarket: z.boolean().default(false),
        parentRole: z.enum(['ROOT', 'MOTIVE', 'CORRECTIVE']).default('ROOT'),
        parentWaveLabel: z.string().max(48).default('')
      },
      annotations: {
        title: 'Full E2E Trade Setup Brief',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.scenario.vertices.length < 2) {
        return errToolResult('Scenario must contain at least 2 vertices for a trade brief.');
      }
      const tf = params.timeframe || params.scenario.timeframe || '1D';
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: tf,
        candles: params.candles,
        useLiveMarket: params.useLiveMarket
      });
      const candles = resolved.candles;
      const lastCandle = candles[candles.length - 1];

      const validation = RulesEngine.validateStructure(
        params.scenario.patternType,
        params.scenario.vertices,
        params.scenario.direction,
        params.parentRole,
        params.parentWaveLabel,
        candles
      );
      const projection = TargetProjectionEngine.projectScenario(
        params.scenario,
        candles,
        params.parentRole,
        params.parentWaveLabel
      );
      const activeLegZones = FractalEngine.calculateActiveWaveLegZones(
        params.scenario.vertices,
        Math.max(0, params.scenario.vertices.length - 2),
        params.scenario.direction,
        params.scenario.patternType
      );
      const confluence = ConfluenceZonesEngine.analyze(params.scenario, candles, 1.8);
      const entryStrategy = PatternEngines.analyzeEntryStrategy(params.scenario, candles);
      const trendStrength = TrendStrengthIndicator.analyzeScenario(params.scenario, candles);
      const anglePen = AnglePenetrationEngine.analyze(
        params.scenario,
        candles,
        params.parentRole,
        params.parentWaveLabel
      );
      const nextWaveRole = inferWaveRole(
        params.scenario.currentWave || params.scenario.vertices[params.scenario.vertices.length - 1].label,
        params.scenario.patternType
      );

      return okToolResult(
        `Trade Brief (${params.assetId} ${tf}): action=${entryStrategy.entryAction}, dir=${projection.nextDirection}, invalidation=${projection.invalidationPrice}, targets=${projection.targets.length}.`,
        {
          assetId: params.assetId,
          timeframe: tf,
          currentPrice: lastCandle?.close ?? null,
          nextWaveRole,
          validity: {
            validityScore: validation.validityScore,
            idealnessScore: validation.idealnessScore,
            confidenceScore: validation.confidenceScore,
            hardRulesPassed: validation.rules.filter(r => r.type === 'HARD').every(r => r.passed)
          },
          projection,
          activeLegZones,
          confluence,
          entryStrategy,
          trendStrength: {
            segments: trendStrength.segments,
            vertices: trendStrength.vertices
          },
          anglePenetration: {
            activeLegAngle: anglePen.activeLegAngle,
            shortTermTargets: anglePen.shortTermTargets,
            mediumTermTargets: anglePen.mediumTermTargets,
            overallConfidencePct: anglePen.overallConfidencePct
          }
        }
      );
    }
  );
}

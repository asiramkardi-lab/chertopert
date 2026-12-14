/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 3: Cardinal Rules, 0.1% Float Tolerance Layer, Manual Vertex Edit Guard,
 * Smart Rule Alerts, Batch Audit / Auto-Fix, Special Pattern Validators & Confirmation Reports.
 *
 * NOTE: Audit ("ممیزی") operates as an independent optional inspection/repair layer
 * without altering the strict Wizard workflow sequence (Boundaries & Bottom -> Higher-TF Scenarios -> Lower-TF Tree).
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getDegreeForTimeframe } from '../../../engine/fractalEngine.ts';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  SCENARIO_COLORS,
  classifyAntiCyclePlacement,
  generateWaveConfirmationReport,
  getScenarioCategory,
  inferWaveRole,
  inspectWave3ShortestRule
} from '../../../engine/rulesEngine.ts';
import {
  auditScenariosForInvalidity,
  deleteScenariosByIds,
  getCategoryFilterLabelFa,
  mergeRegeneratedCategoryScenarios
} from '../../../engine/scenarioBatchUtils.ts';
import { SmartRuleAlertEngine } from '../../../engine/smartRuleAlertEngine.ts';
import {
  cleanFloat,
  evaluateFlatWaveB,
  evaluateWave2Retracement,
  evaluateWave3NotShortest,
  evaluateWave4Overlap,
  evaluateZigzagWaveB,
  guardManualVertexEdit,
  safeRatio
} from '../../../engine/waveToleranceLayer.ts';
import {
  CandlesArraySchema,
  PatternFamilySchema,
  TimeframeSchema,
  VerticesArraySchema,
  WaveDirectionSchema,
  WaveRoleSchema,
  WaveScenarioSchema
} from '../../schemas.ts';
import { okToolResult, resolveServerCandles } from '../utils.ts';

export function registerRulesAndAuditTools(server: McpServer): void {
  server.registerTool(
    'tolerance_evaluate_cardinal_rules',
    {
      title: 'Evaluate Advanced Elliott Cardinal Rules with 0.1% Float-Safe Tolerance Layer',
      description:
        'Evaluates R1 (Wave 2 < 100% Wave 1 w/ 99.9% boundary), R2 (Wave 3 not shortest among 1/3/5), R3 (Wave 4 overlap vs Wave 1 w/ 0.1% boundary touch), Zigzag Wave B, Flat Wave B, and cleanFloat/safeRatio helpers.',
      inputSchema: {
        len1: z.number().finite().nonnegative().default(100),
        retrace2: z.number().finite().default(61.8),
        len3: z.number().finite().nonnegative().optional(),
        len5: z.number().finite().nonnegative().optional(),
        p1: z.number().finite().optional(),
        p4: z.number().finite().optional(),
        isBullish: z.boolean().default(true),
        waveALen: z.number().finite().nonnegative().optional(),
        waveBLen: z.number().finite().nonnegative().optional()
      },
      annotations: {
        title: '0.1% Tolerance Rule Evaluator',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const r1 = evaluateWave2Retracement(params.len1, params.retrace2);
      const r2 =
        params.len3 !== undefined && params.len5 !== undefined
          ? evaluateWave3NotShortest(params.len1, params.len3, params.len5)
          : null;
      const r3 =
        params.p1 !== undefined && params.p4 !== undefined
          ? evaluateWave4Overlap(params.p1, params.p4, params.len1, params.isBullish)
          : null;
      const zzB =
        params.waveALen !== undefined && params.waveBLen !== undefined
          ? evaluateZigzagWaveB(params.waveALen, params.waveBLen)
          : null;
      const flatB =
        params.waveALen !== undefined && params.waveBLen !== undefined
          ? evaluateFlatWaveB(params.waveALen, params.waveBLen)
          : null;

      return okToolResult(
        `Tolerance checks: R1=${r1.passed ? 'PASS' : 'FAIL'} (${r1.pct.toFixed(1)}%)${
          r2 ? `, R2=${!r2.isWave3Shortest ? 'PASS' : 'FAIL'}` : ''
        }${r3 ? `, R3(Ideal)=${r3.passedIdealCycle ? 'PASS' : 'FAIL'}` : ''}`,
        {
          cleanLen1: cleanFloat(params.len1),
          safeRetraceRatio: safeRatio(params.retrace2, params.len1),
          wave2Rule1: r1,
          wave3Rule2: r2,
          wave4Rule3: r3,
          zigzagWaveB: zzB,
          flatWaveB: flatB
        }
      );
    }
  );

  server.registerTool(
    'tolerance_guard_vertex_edit',
    {
      title: 'Guard & Audit Manual Vertex Edit (Drag/Drop or Price Update)',
      description:
        'Audits proposed WaveVertex positions against Advanced Elliott Cardinal Rules R1, R2, R3 and Wave B limits BEFORE or AFTER user drags/edits chart vertices, returning actionable breach details.',
      inputSchema: {
        patternType: PatternFamilySchema.default('IDEAL_CYCLE'),
        direction: WaveDirectionSchema.default('BULLISH'),
        vertices: VerticesArraySchema,
        editedIndex: z.number().int().min(0).optional(),
        candidateCandleIndex: z.number().int().min(0).optional(),
        candidatePrice: z.number().finite().positive().optional(),
        candles: CandlesArraySchema.optional()
      },
      annotations: {
        title: 'Guard Manual Vertex Edit',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ patternType, direction, vertices, editedIndex, candidateCandleIndex, candidatePrice, candles = [] }) => {
      const safeIdx = Math.min(editedIndex ?? Math.max(0, vertices.length - 1), Math.max(0, vertices.length - 1));
      const targetVertex = vertices[safeIdx];
      const report = guardManualVertexEdit(
        patternType,
        vertices,
        safeIdx,
        candidateCandleIndex ?? targetVertex?.candleIndex ?? 0,
        candidatePrice ?? targetVertex?.price ?? 1,
        direction,
        candles
      );
      return okToolResult(
        `Vertex edit guard (${patternType}): ${report.clampedByRules.length > 0 ? `CLAMPED (${report.clampedByRules.join(', ')})` : 'VALID'}.`,
        report
      );
    }
  );

  server.registerTool(
    'rules_validate_structure',
    {
      title: 'Full Deterministic Structural Wave Validation (RulesEngine.validateStructure)',
      description:
        'Validates ordered WaveVertex array for any PatternFamily, scoring Validity, Idealness, Confidence, Invalidation Price, Targets, Anti-Cycle placement, 3-Candle Doji rule, and alternative morph recommendations.',
      inputSchema: {
        patternType: PatternFamilySchema.default('IDEAL_CYCLE'),
        vertices: VerticesArraySchema,
        direction: WaveDirectionSchema.default('BULLISH'),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default(''),
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false)
      },
      annotations: {
        title: 'Validate Wave Structure',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const candles = params.candles
        ? params.candles
        : (
            await resolveServerCandles({
              assetId: params.assetId,
              timeframe: params.timeframe,
              useLiveMarket: params.useLiveMarket
            })
          ).candles;

      const validation = RulesEngine.validateStructure(
        params.patternType,
        params.vertices,
        params.direction,
        params.parentRole,
        params.parentWaveLabel,
        candles
      );
      const syntheticScenario = RulesEngine.withScenarioValidationMetadata(
        {
          id: 'sc_validate_probe',
          name: PATTERN_LABELS_FA[params.patternType] || params.patternType,
          color: SCENARIO_COLORS[0],
          isPrimary: true,
          isLocked: false,
          isSelectedForTree: true,
          patternType: params.patternType,
          degree: getDegreeForTimeframe(params.timeframe),
          direction: params.direction,
          vertices: params.vertices,
          currentWave: '',
          completionPercentage: 65,
          validityScore: validation.validityScore,
          idealnessScore: validation.idealnessScore,
          confidenceScore: validation.confidenceScore,
          invalidationPrice: validation.invalidationPrice,
          targets: validation.targets,
          rulesResults: validation.rules,
          source: 'USER_EDITED',
          timeframe: params.timeframe
        },
        validation,
        candles
      );
      const confidenceBreakdown = RulesEngine.evaluateAnalysisConfidence(syntheticScenario, [
        syntheticScenario
      ]);
      const antiCyclePlacement = classifyAntiCyclePlacement(params.parentRole, params.parentWaveLabel);
      const priorityRank = RulesEngine.getPatternPriorityRank(params.patternType);
      const category = getScenarioCategory(syntheticScenario);

      return okToolResult(
        `Validated ${PATTERN_LABELS_FA[params.patternType] || params.patternType}: valid=${validation.isValid}, validity=${validation.validityScore}, confidence=${validation.confidenceScore}.`,
        {
          patternLabelFa: PATTERN_LABELS_FA[params.patternType],
          category,
          priorityRank,
          antiCyclePlacement,
          confidenceBreakdown,
          validation
        }
      );
    }
  );

  server.registerTool(
    'rules_evaluate_all_patterns',
    {
      title: 'Evaluate & Rank All Candidate Pattern Families Across Vertices',
      description:
        'Evaluates a vertex sequence simultaneously across Ideal Cycle, Terminal, Anti-Terminal, Diagonals, Zigzags, Flats, Triangles, and Complex patterns following Advanced Elliott counting priority hierarchy.',
      inputSchema: {
        vertices: VerticesArraySchema,
        direction: WaveDirectionSchema.default('BULLISH'),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default(''),
        candles: CandlesArraySchema.optional(),
        timeframe: TimeframeSchema.default('1D'),
        currentPattern: PatternFamilySchema.optional()
      },
      annotations: {
        title: 'Evaluate All Patterns',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ vertices, direction, parentRole, parentWaveLabel, candles = [], timeframe, currentPattern }) => {
      const ranked = RulesEngine.evaluateAllPatterns(
        vertices,
        direction,
        parentRole,
        parentWaveLabel,
        candles,
        currentPattern
      );
      const best = ranked.find(r => r.isBestFit) || ranked[0];
      const probeScenario = {
        id: 'sc_priority_probe',
        name: best?.patternType ?? 'IDEAL_CYCLE',
        color: SCENARIO_COLORS[0],
        isPrimary: true,
        isLocked: false,
        isSelectedForTree: true,
        patternType: currentPattern ?? best?.patternType ?? 'IDEAL_CYCLE',
        degree: getDegreeForTimeframe(timeframe),
        direction,
        vertices,
        currentWave: '',
        completionPercentage: 60,
        validityScore: best?.validityScore ?? 0,
        idealnessScore: best?.idealnessScore ?? 0,
        confidenceScore: best?.confidenceScore ?? 0,
        invalidationPrice: 0,
        targets: [],
        rulesResults: [],
        source: 'AI' as const,
        timeframe
      };
      const hierarchyStatus = RulesEngine.evaluatePriorityHierarchyStatus(
        probeScenario,
        candles,
        parentRole,
        parentWaveLabel
      );
      return okToolResult(
        `Evaluated ${ranked.length} pattern candidates. Top match: ${best?.patternType} (status=${best?.status}, score=${best?.confidenceScore}).`,
        {
          hierarchyStatus,
          bestMatch: best ?? null,
          allCandidates: ranked
        }
      );
    }
  );

  server.registerTool(
    'rules_generate_candidates_and_fixes',
    {
      title: 'Generate Wave Candidates, Phase Detections & Auto-Fix Suggestions',
      description:
        'Generates full multi-hypothesis WaveScenario candidates from OHLCV candles, detects corrective & unified waves, extracts sequential phases, and proposes morph/relabel fixes for any scenario.',
      inputSchema: {
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        startIndex: z.number().int().min(0).default(0),
        direction: WaveDirectionSchema.default('BULLISH'),
        scenario: WaveScenarioSchema.optional().describe('Optional scenario to inspect for fix suggestions & phase checks'),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default('')
      },
      annotations: {
        title: 'Generate Candidates & Fix Suggestions',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({
      candles: rawCandles,
      assetId,
      timeframe,
      useLiveMarket,
      startIndex,
      direction,
      scenario,
      parentRole,
      parentWaveLabel
    }) => {
      const resolved = await resolveServerCandles({
        assetId,
        timeframe,
        candles: rawCandles,
        useLiveMarket
      });
      const candles = resolved.candles;
      const deg = getDegreeForTimeframe(timeframe);
      const candidates = RulesEngine.generateCandidateScenarios(
        candles,
        timeframe,
        deg,
        Math.min(startIndex, Math.max(0, candles.length - 1)),
        parentRole,
        direction,
        undefined,
        parentWaveLabel
      );
      const refSc = scenario || candidates[0];
      const unified = refSc
        ? RulesEngine.detectUnifiedPatternsAndCorrectiveWaves(
            refSc.vertices,
            refSc.direction,
            parentRole,
            parentWaveLabel,
            candles,
            refSc.patternType
          )
        : null;
      const correctiveInspection = refSc
        ? RulesEngine.inspectCorrectiveAndDrawnWaves(
            refSc.vertices,
            refSc.direction,
            parentRole,
            parentWaveLabel,
            candles,
            refSc.patternType
          )
        : null;
      const fixes = refSc
        ? RulesEngine.generateFixSuggestions(
            refSc.patternType,
            refSc.vertices,
            refSc.direction,
            candles,
            parentRole,
            parentWaveLabel
          )
        : [];
      const sequentialPhases = refSc
        ? RulesEngine.detectSequentialPhasesFromVertices(refSc.patternType, refSc.vertices, refSc.direction)
        : null;

      return okToolResult(
        `Generated ${candidates.length} candidate scenarios and ${fixes.length} fix/morph suggestions for ${assetId} (${timeframe}).`,
        {
          assetId,
          timeframe,
          scenarioColors: SCENARIO_COLORS,
          candidates,
          unifiedDetection: unified,
          correctiveInspection,
          fixSuggestions: fixes,
          sequentialPhases
        }
      );
    }
  );

  server.registerTool(
    'rules_audit_smart_alerts',
    {
      title: 'Run Smart Advanced Elliott Rule Deviation & Invalidation Proximity Audit',
      description:
        'Scans a WaveScenario across all 25 edge-case categories (Cardinal Rules, 0.1% tolerances, degree consistency, Triangle slots, Terminal CB-Wave, Volume profile, Invalidation distance). Separate optional Audit layer.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        candles: CandlesArraySchema.optional(),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default('')
      },
      annotations: {
        title: 'Smart Rule Alert Audit',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ scenario, candles = [], parentRole, parentWaveLabel }) => {
      const report = SmartRuleAlertEngine.evaluateScenario(scenario, candles, parentRole, parentWaveLabel);
      return okToolResult(
        `Alert severity=${report.alertSeverity} (${report.triggeredEdgeCaseCount} triggered checks, deviation=${report.overallDeviationPct}%): ${report.headlineFa}`,
        report
      );
    }
  );

  server.registerTool(
    'rules_validate_specialized_filters',
    {
      title: 'Specialized Validators (Running Flat Exclusion, Triangle, Complex/X-Wave, Terminal, W5)',
      description:
        'Runs targeted validators: Running Flat exclusion (`identifyRunningFlatForExclusion` + `excludeRunningFlats`), 3-3-5 Flat check, Triangle validator, Complex & X-Wave validator, Market Terminal signal, Wave 5 terminal check, and Extension scanner.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        scenariosPool: z.array(WaveScenarioSchema).max(50).optional(),
        candles: CandlesArraySchema.optional(),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default('')
      },
      annotations: {
        title: 'Specialized Validators',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ scenario, scenariosPool, candles = [], parentRole, parentWaveLabel }) => {
      const flatValidator = RulesEngine.FlatPatternValidator(
        scenario.patternType,
        scenario.vertices,
        scenario.direction,
        candles
      );
      const runningFlatExclusion = flatValidator.flag
        ? RulesEngine.identifyRunningFlatForExclusion({
            bRetracePct: flatValidator.flag.bRetracePct,
            cPctOfB: flatValidator.flag.cPctOfB,
            hasCVertex: scenario.vertices.length >= 4,
            pattern: scenario.patternType,
            subtype: flatValidator.flag.subtype
          })
        : {
            isRunningFlat: scenario.patternType === 'FLAT_RUNNING',
            shouldExclude: RulesEngine.isExcludedFlat(scenario, candles),
            isSevereRunning: false,
            reasonFa: ''
          };
      const flat335 = RulesEngine.evaluateFlat335Rule(
        scenario.patternType,
        scenario.vertices,
        scenario.direction,
        candles
      );
      const triangleValidator = RulesEngine.TrianglePatternValidator(
        scenario,
        candles,
        undefined,
        parentRole,
        parentWaveLabel
      );
      const complexValidator = RulesEngine.ComplexPatternValidator(scenario, candles);
      const xWaveCheck = RulesEngine.XWaveValidator(scenario, candles);
      const creationCheck = RulesEngine.validateScenarioCreation(
        {
          patternType: scenario.patternType,
          vertices: scenario.vertices
        },
        candles
      );
      const terminalSignal = RulesEngine.evaluateWave5TerminalSignal(
        scenario.vertices,
        scenario.direction,
        candles,
        parentWaveLabel
      );
      const extensionCheck = RulesEngine.detectWaveExtension(scenario.vertices, scenario.direction);
      const inferredRole = inferWaveRole(
        scenario.currentWave || '3',
        scenario.patternType,
        undefined,
        scenario
      );
      const excludedPoolReport = scenariosPool
        ? RulesEngine.excludeRunningFlats(scenariosPool, candles)
        : undefined;

      return okToolResult(
        `Specialized filters completed for ${scenario.id} (${scenario.patternType}). RunningFlatExcluded=${runningFlatExclusion.shouldExclude}.`,
        {
          inferredWaveRole: inferredRole,
          runningFlatExclusion,
          flat335,
          flatValidator,
          triangleValidator,
          complexValidator,
          xWaveCheck,
          creationCheck,
          terminalSignal,
          extensionCheck,
          filteredNonRunningPoolCount: excludedPoolReport?.retained.length
        }
      );
    }
  );

  server.registerTool(
    'rules_batch_audit_and_export',
    {
      title: 'Batch Audit Scenarios, Merge Categories, Delete & Generate Confirmation Report',
      description:
        'Audits multiple scenarios for invalidity (`auditScenariosForInvalidity`), merges regenerated category batches safely while respecting locked counts (`mergeRegeneratedCategoryScenarios`), deletes IDs, and builds full Persian confirmation report + JSON export.',
      inputSchema: {
        operation: z.enum(['AUDIT', 'MERGE_CATEGORY', 'DELETE_IDS', 'CONFIRMATION_REPORT', 'EXPORT_JSON']).default('AUDIT'),
        scenarios: z.array(WaveScenarioSchema).min(1).max(100),
        regenerated: z.array(WaveScenarioSchema).max(50).optional(),
        category: z.enum(['ALL', 'MOTIVE', 'CORRECTIVE', 'SEQUENTIAL']).default('ALL'),
        deleteIds: z.array(z.string().max(96)).max(50).optional(),
        candles: CandlesArraySchema.optional(),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default(''),
        assetSymbol: z.string().max(48).default('BTC/USDT'),
        timeframe: TimeframeSchema.default('1D')
      },
      annotations: {
        title: 'Batch Audit & Reports',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      switch (params.operation) {
        case 'AUDIT': {
          const audit = auditScenariosForInvalidity(params.scenarios, params.candles || [], {
            parentRole: params.parentRole,
            parentWaveLabel: params.parentWaveLabel
          });
          return okToolResult(
            `Audited ${params.scenarios.length} scenarios (${getCategoryFilterLabelFa(params.category)}): ${audit.invalidItems.length} invalid.`,
            audit
          );
        }
        case 'MERGE_CATEGORY': {
          const merged = mergeRegeneratedCategoryScenarios({
            existingScenarios: params.scenarios,
            freshCandidates: params.regenerated || [],
            category: params.category
          });
          return okToolResult(
            `Merged category=${params.category}: ${merged.scenarios.length} active scenarios (added=${merged.addedCount}, kept=${merged.keptCount}).`,
            merged
          );
        }
        case 'DELETE_IDS': {
          const remaining = deleteScenariosByIds(params.scenarios, params.deleteIds || []);
          return okToolResult(`Deleted IDs; ${remaining.length} scenarios remain.`, {
            remainingCount: remaining.length,
            scenarios: remaining
          });
        }
        case 'CONFIRMATION_REPORT': {
          const target = params.scenarios[0];
          const report = generateWaveConfirmationReport(target, {
            candles: params.candles || [],
            parentRole: params.parentRole,
            parentWaveLabel: params.parentWaveLabel,
            timeframe: params.timeframe,
            direction: target.direction
          });
          return okToolResult(
            `Generated Advanced Elliott confirmation report (${report.confirmationStatus}: ${report.strengths.length} strengths, ${report.weaknesses.length} risks).`,
            report
          );
        }
        case 'EXPORT_JSON': {
          const exported = RulesEngine.exportApprovedScenariosToJson(params.scenarios, {
            candles: params.candles || [],
            assetSymbol: params.assetSymbol,
            timeframe: params.timeframe,
            parentRole: params.parentRole,
            parentWaveLabel: params.parentWaveLabel
          });
          return okToolResult(
            `Exported approved scenarios JSON (${exported.approvedCount} approved, ${exported.excludedCount} excluded).`,
            exported
          );
        }
      }
    }
  );

  server.registerTool(
    'rules_inspect_wave3_shortest',
    {
      title: 'Smart Wave 3 Not-Shortest Rule Inspector (Advanced Elliott Cardinal Rule 2)',
      description:
        'Evaluates Wave 3 shortest-wave rule with 0.1% float-safe tolerance, exact W3/W1 & W3/W5 ratios, longest/middle/equal-boundary/violation status, minimum required W3 length/price target, shortfall %, and Persian remediation steps.',
      inputSchema: {
        len1: z.number().nonnegative().optional(),
        len3: z.number().nonnegative().optional(),
        len5: z.number().nonnegative().optional(),
        vertices: VerticesArraySchema.optional(),
        direction: WaveDirectionSchema.optional()
      },
      annotations: {
        title: 'Wave 3 Shortest-Wave Inspector',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const result = inspectWave3ShortestRule({
        len1: params.len1,
        len3: params.len3,
        len5: params.len5,
        vertices: params.vertices,
        direction: params.direction
      });
      return okToolResult(result.summaryFa, result);
    }
  );
}

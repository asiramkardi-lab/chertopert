/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 6: Fractal Degrees, Multi-TF Boundary & Refinement, Consistency,
 * Bottom-Up & Top-Down Hierarchy Synchronization, Complete Elliott Tree Builder,
 * Drawing/Pattern Templates & Ratios, and Global App Theme & Draft Utilities.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  CONCEPT_CATALOG_C,
  DISAMBIGUATION_NOTES_N,
  PRODUCT_SPECS_P,
  SESSION_DOCS
} from '../../../data/bahariKnowledgeCatalog.ts';
import {
  CHART_THEME_PRESETS,
  CHART_THEME_STORAGE_KEY,
  DEFAULT_CHART_THEME,
  getPresetTheme,
  hexToRgba,
  isLightHexColor,
  normalizeChartTheme
} from '../../../engine/chartTheme.ts';
import {
  CUSTOM_ASSETS_STORAGE_KEY,
  DRAFT_STORAGE_KEY,
  OVERLAY_FLAGS_STORAGE_KEY,
  buildScenarioOverlaySignature,
  hydrateOverlayFlagsMapForScenarios,
  normalizeOverlayFlags
} from '../../../engine/draftStorage.ts';
import {
  DEGREE_CONFIGS,
  DEGREE_ORDER,
  FractalEngine,
  formatVertexLabelForDegree,
  getDegreeForTimeframe,
  getHigherDegree,
  getLowerDegree,
  getNextLowerTimeframe,
  relabelVerticesForDegree
} from '../../../engine/fractalEngine.ts';
import {
  syncFractalHierarchyBottomUp,
  syncFractalHierarchyTopDown
} from '../../../engine/fractalSyncEngine.ts';
import {
  buildCompleteElliottTree,
  collectDescendantSubwaves,
  getExpectedLegElliottRule,
  getPatternSubdivisionSignature,
  resolveCandlesForTimestampSpan
} from '../../../engine/fractalTreeBuilder.ts';
import {
  PATTERN_TOOL_BY_ID,
  SCRATCH_SCENARIO_TEMPLATES,
  TRADINGVIEW_PATTERN_TOOLS,
  computePatternRatioAnnotations,
  convertDrawingToScenarioVertices,
  getLabelSequenceForPattern,
  getNextVertexLabel,
  getScratchTemplateForPattern
} from '../../../engine/patternDrawingTools.ts';
import {
  CandlesArraySchema,
  CandlesByTfSchema,
  DrillDownContextSchema,
  FractalNodeSchema,
  MarketTypeSchema,
  PatternFamilySchema,
  TimeframeSchema,
  WaveRoleSchema,
  WaveScenarioSchema
} from '../../schemas.ts';
import { errToolResult, okToolResult, resolveServerCandles, resolveServerMultiTf } from '../utils.ts';

const DOCK_LAYOUT_PRESET_CATALOG = [
  { id: 'SPLIT_HORIZONTAL', labelEn: 'Split Horizontal', dockPosition: 'BOTTOM', heightRatio: 0.48 },
  { id: 'DOCK_TOP', labelEn: 'Dock Top', dockPosition: 'TOP', verticalPx: 300 },
  { id: 'MAXIMIZED', labelEn: 'Maximized', isFullscreen: true },
  { id: 'DOCK_LEFT', labelEn: 'Dock Left', dockPosition: 'LEFT', horizontalPx: 420 },
  { id: 'DOCK_RIGHT', labelEn: 'Dock Right', dockPosition: 'RIGHT', horizontalPx: 420 },
  { id: 'SPLIT_50', labelEn: 'Split 50/50', dockPosition: 'LEFT', widthRatio: 0.5 }
] as const;

export function registerFractalAndWorkspaceTools(server: McpServer): void {
  server.registerTool(
    'fractal_evaluate_boundaries_and_degrees',
    {
      title: 'Evaluate Timeframe Boundaries, Degree Assignments & Promotions',
      description:
        'Runs FractalEngine timeframe boundary evaluator, degree assignments (V/W/Bold/Simple), 4-degree Red safety validator (Rules 2-11/2-12), and cycle breakout degree promotion.',
      inputSchema: {
        operation: z
          .enum(['BOUNDARIES', 'ASSIGN_AND_VALIDATE_DEGREES', 'PROMOTE_SCENARIO'])
          .default('BOUNDARIES'),
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        timeframe: TimeframeSchema.default('1D'),
        availableTimeframes: z
          .array(TimeframeSchema)
          .default(['1M', '1W', '1D', '4H', '1H', '15M']),
        candlesByTf: CandlesByTfSchema.optional(),
        candles: CandlesArraySchema.optional(),
        useLiveMarket: z.boolean().default(false),
        nestingDepth: z.number().int().min(1).max(15).default(4),
        degreeCount: z.number().int().min(1).max(15).default(4),
        useColors: z.boolean().default(true),
        scenario: WaveScenarioSchema.optional(),
        applyPromotion: z.boolean().default(false)
      },
      annotations: {
        title: 'TF Boundaries & Wave Degrees',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.operation === 'BOUNDARIES') {
        const resolved = await resolveServerMultiTf({
          assetId: params.assetId,
          marketType: params.marketType,
          timeframes: params.availableTimeframes,
          candlesByTf: params.candlesByTf,
          useLiveMarket: params.useLiveMarket
        });
        const report = FractalEngine.evaluateTimeframeBoundaries(
          params.marketType,
          Object.keys(resolved.candlesByTf),
          resolved.candlesByTf
        );
        return okToolResult(
          `Timeframe boundaries for ${params.assetId}: highest=${report.highestValidTF}, lowest=${report.lowestValidTF}.`,
          {
            assetId: params.assetId,
            marketType: params.marketType,
            report,
            degreeConfigs: DEGREE_CONFIGS
          }
        );
      }

      if (params.operation === 'ASSIGN_AND_VALIDATE_DEGREES') {
        const resolved = await resolveServerCandles({
          assetId: params.assetId,
          timeframe: params.timeframe,
          candles: params.candles,
          useLiveMarket: params.useLiveMarket
        });
        const assignment = FractalEngine.assignDegrees(
          params.nestingDepth,
          params.timeframe,
          params.marketType,
          resolved.candles.length
        );
        const colorValidation = FractalEngine.validateDegreeColorScheme({
          degreeCount: params.degreeCount,
          timeframe: params.timeframe,
          marketType: params.marketType,
          useColors: params.useColors
        });
        const tfDegree = getDegreeForTimeframe(params.timeframe);
        return okToolResult(
          `Degree validation (${params.timeframe}/${params.marketType}): valid=${colorValidation.isValid}, maxAllowed=${colorValidation.maxAllowed}.`,
          {
            timeframe: params.timeframe,
            tfDegree,
            higherDegree: getHigherDegree(tfDegree),
            lowerDegree: getLowerDegree(tfDegree),
            nextLowerTimeframe: getNextLowerTimeframe(params.timeframe),
            assignment,
            colorValidation,
            degreeOrder: DEGREE_ORDER,
            degreeConfigs: DEGREE_CONFIGS
          }
        );
      }

      if (!params.scenario) {
        return errToolResult('scenario is required for PROMOTE_SCENARIO.');
      }
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: params.scenario.timeframe || params.timeframe,
        candles: params.candles,
        useLiveMarket: params.useLiveMarket
      });
      const opportunity = FractalEngine.detectDegreePromotionOpportunity(params.scenario, resolved.candles);
      const promotionResult =
        params.applyPromotion || opportunity.shouldPromote
          ? FractalEngine.promoteScenarioDegrees(
              params.scenario,
              params.marketType,
              params.scenario.timeframe || params.timeframe
            )
          : null;
      return okToolResult(
        `Degree promotion check: shouldPromote=${opportunity.shouldPromote}, breakout=${opportunity.breakoutPct}%.`,
        {
          opportunity,
          promotionResult
        }
      );
    }
  );

  server.registerTool(
    'fractal_refine_and_check_consistency',
    {
      title: 'Multi-Timeframe Cycle Refinement, Wave Nature Classification & Parent-Child Consistency',
      description:
        'Refines higher-TF wave counts downward across 1M→1W→1D→4H→1H→15M (respecting TSE Iran <4H rule), classifies legs as IMPULSIVE_MOMENTUM vs FRACTAL_EXTENDED, and enforces C04 parent-child Motive/Corrective consistency.',
      inputSchema: {
        scenarios: z.array(WaveScenarioSchema).min(1).max(30),
        assetId: z.string().max(64).default('BTCUSDT'),
        marketType: MarketTypeSchema.default('CRYPTO'),
        startTf: TimeframeSchema.default('1W'),
        candlesByTf: CandlesByTfSchema.optional(),
        useLiveMarket: z.boolean().default(false),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default('')
      },
      annotations: {
        title: 'Multi-TF Refine & Consistency',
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
      const primary = params.scenarios.find(s => s.isPrimary) || params.scenarios[0];
      const refinement = FractalEngine.refineCyclesAcrossTimeframes(
        resolved.candlesByTf,
        params.scenarios,
        params.startTf,
        params.marketType
      );
      const startCandles =
        resolved.candlesByTf[primary.timeframe] ||
        resolved.candlesByTf[params.startTf] ||
        resolved.candlesByTf['1D'] ||
        [];
      const waveNatures = FractalEngine.classifyScenarioWaveNatures(primary, startCandles);
      const consistencyChecks = params.scenarios.map(sc => ({
        scenarioId: sc.id,
        name: sc.name,
        patternType: sc.patternType,
        ...FractalEngine.checkConsistency(
          params.parentRole,
          params.parentWaveLabel || primary.currentWave || 'Root',
          sc.patternType,
          sc.vertices
        )
      }));

      return okToolResult(
        `Multi-TF refinement reached ${refinement.summary.finalTf} across [${refinement.summary.traversedTimeframes.join('→')}].`,
        {
          refinement,
          waveNatures,
          consistencyChecks
        }
      );
    }
  );

  server.registerTool(
    'fractal_sync_hierarchy',
    {
      title: 'Synchronize Fractal Wave Hierarchy (Bottom-Up & Top-Down)',
      description:
        'Synchronizes edits either Bottom-Up (child sub-scenario endpoints propagate up through drillStack, macroScenarios & fractalTreeNodes) or Top-Down (parent scenario vertices clamp child branches inside exact timestamp bounds), plus cross-TF candle span & descendant projection.',
      inputSchema: {
        mode: z.enum(['BOTTOM_UP', 'TOP_DOWN', 'SPAN_AND_DESCENDANTS']).default('TOP_DOWN'),
        assetId: z.string().max(64).default('BTCUSDT'),
        highestTimeframe: TimeframeSchema.default('1W'),
        highestCandles: CandlesArraySchema.optional(),
        scenario: WaveScenarioSchema,
        macroScenarios: z.array(WaveScenarioSchema).max(30).default([]),
        subScenariosByKey: z.record(z.string(), z.array(WaveScenarioSchema)).default({}),
        drillStack: z.array(DrillDownContextSchema).default([]),
        fractalTreeNodes: z.array(FractalNodeSchema).default([]),
        parentNodeKeyOrId: z.string().max(128).default('ROOT'),
        startTimestamp: z.number().finite().optional(),
        endTimestamp: z.number().finite().optional(),
        maxDepth: z.number().int().min(1).max(6).default(4)
      },
      annotations: {
        title: 'Sync Fractal Hierarchy',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: params.highestTimeframe,
        candles: params.highestCandles
      });

      if (params.mode === 'BOTTOM_UP') {
        const result = syncFractalHierarchyBottomUp({
          assetId: params.assetId,
          highestTimeframe: params.highestTimeframe,
          highestCandles: resolved.candles,
          drillStack: params.drillStack,
          editedScenario: params.scenario,
          subScenariosByKey: params.subScenariosByKey,
          macroScenarios: params.macroScenarios.length > 0 ? params.macroScenarios : [params.scenario],
          fractalTreeNodes: params.fractalTreeNodes
        });
        return okToolResult(`Synchronized fractal hierarchy Bottom-Up across ${params.drillStack.length} levels.`, result);
      }

      if (params.mode === 'TOP_DOWN') {
        const result = syncFractalHierarchyTopDown({
          assetId: params.assetId,
          parentScenario: params.scenario,
          parentNodeKeyOrId: params.parentNodeKeyOrId,
          subScenariosByKey: params.subScenariosByKey,
          fractalTreeNodes: params.fractalTreeNodes
        });
        return okToolResult(`Synchronized fractal hierarchy Top-Down for scenario ${params.scenario.id}.`, result);
      }

      const startTs =
        params.startTimestamp ?? params.scenario.vertices[0]?.timestamp ?? resolved.candles[0]?.timestamp ?? 0;
      const endTs =
        params.endTimestamp ??
        params.scenario.vertices[params.scenario.vertices.length - 1]?.timestamp ??
        resolved.candles[resolved.candles.length - 1]?.timestamp ??
        0;
      const candleSpan = resolveCandlesForTimestampSpan(resolved.candles, startTs, endTs);
      const descendants = collectDescendantSubwaves({
        rootScenario: params.scenario,
        subScenariosByKey: params.subScenariosByKey,
        fractalTreeNodes: params.fractalTreeNodes,
        maxDepth: params.maxDepth
      });

      return okToolResult(
        `Resolved candle span (${candleSpan?.matchedCount ?? 0} bars) and collected ${descendants.length} descendant subwaves.`,
        {
          candleSpan,
          descendants
        }
      );
    }
  );

  server.registerTool(
    'fractal_build_complete_tree',
    {
      title: 'Build Complete Multi-Scenario Recursive Elliott Fractal Tree',
      description:
        'Builds the complete ElliottFractalForest with subdivision signatures (5-3-5-3-5, 3-3-3-3-3, 5-3-5, 3-3-5), per-leg expected rules, impulsive vs fractal classifications, hard/soft rule pass counts, and market/TF degree caps.',
      inputSchema: {
        rootScenarios: z.array(WaveScenarioSchema).min(1).max(30),
        activeRootScenarioId: z.string().max(128).optional(),
        subScenariosByKey: z.record(z.string(), z.array(WaveScenarioSchema)).default({}),
        activeSubIdByKey: z.record(z.string(), z.string()).default({}),
        fractalTreeNodes: z.array(FractalNodeSchema).default([]),
        drillStack: z.array(DrillDownContextSchema).default([]),
        activeSubScenarioId: z.string().max(128).optional(),
        marketType: MarketTypeSchema.default('CRYPTO'),
        confirmedLowestTF: TimeframeSchema.optional(),
        maxAllowedDegree: z.number().int().min(1).max(15).optional(),
        candlesByTf: CandlesByTfSchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        useLiveMarket: z.boolean().default(false)
      },
      annotations: {
        title: 'Build Complete Elliott Tree',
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
      const activeRootId = params.activeRootScenarioId || params.rootScenarios[0].id;
      const primaryCandles =
        resolved.candlesByTf[params.rootScenarios[0].timeframe] || resolved.candlesByTf['1D'] || [];
      const forest = buildCompleteElliottTree({
        rootScenarios: params.rootScenarios,
        activeRootScenarioId: activeRootId,
        subScenariosByKey: params.subScenariosByKey,
        activeSubIdByKey: params.activeSubIdByKey,
        fractalTreeNodes: params.fractalTreeNodes,
        drillStack: params.drillStack,
        activeSubScenarioId: params.activeSubScenarioId,
        marketType: params.marketType,
        confirmedLowestTF: params.confirmedLowestTF,
        maxAllowedDegree: params.maxAllowedDegree,
        candles: primaryCandles,
        candlesByTf: resolved.candlesByTf
      });

      const signaturesByRoot = forest.roots.map(r => ({
        scenarioId: r.scenarioId,
        patternType: r.patternType,
        subdivisionSignature: getPatternSubdivisionSignature(r.patternType),
        sampleLegRule: r.legs[0]
          ? getExpectedLegElliottRule(r.patternType, r.legs[0].shortLabel, 0, r.scenario)
          : null
      }));

      return okToolResult(
        `Built complete Elliott Fractal Tree: ${forest.totalScenarios} scenario nodes, ${forest.totalLegsCount} legs, maxDepth=${forest.maxDepthReached}.`,
        {
          forest,
          signaturesByRoot
        }
      );
    }
  );

  server.registerTool(
    'drawing_pattern_tools_and_ratios',
    {
      title: 'TradingView Harmonic/Elliott Drawing Tools, Ratios & Vertex Labels',
      description:
        'Exposes the 11 TradingView pattern & Elliott drawing tool definitions, scratch wave templates, Harmonic/Elliott Fibonacci ratio annotations, drawing-to-scenario vertex converter, and degree-aware vertex relabeling.',
      inputSchema: {
        operation: z
          .enum(['CATALOG', 'COMPUTE_RATIOS', 'CONVERT_DRAWING', 'VERTEX_LABELS'])
          .default('CATALOG'),
        toolKind: z
          .enum([
            'XABCD',
            'CYPHER',
            'HEAD_AND_SHOULDERS',
            'ABCD',
            'TRIANGLE_PATTERN',
            'THREE_DRIVES',
            'ELLIOTT_IMPULSE',
            'ELLIOTT_CORRECTION',
            'ELLIOTT_TRIANGLE',
            'ELLIOTT_DOUBLE_COMBO',
            'ELLIOTT_TRIPLE_COMBO'
          ])
          .default('ELLIOTT_IMPULSE'),
        points: z
          .array(
            z.object({
              candleIndex: z.number().int().min(0),
              price: z.number().finite().positive(),
              timestamp: z.number().finite().optional()
            })
          )
          .max(20)
          .optional(),
        labels: z.array(z.string().max(16)).max(20).optional(),
        patternType: PatternFamilySchema.default('IDEAL_CYCLE'),
        parentRole: WaveRoleSchema.default('ROOT'),
        scenario: WaveScenarioSchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        candles: CandlesArraySchema.optional()
      },
      annotations: {
        title: 'Drawing Tools & Ratios',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      if (params.operation === 'CATALOG') {
        return okToolResult(
          `Catalog: ${TRADINGVIEW_PATTERN_TOOLS.length} drawing pattern tools & ${SCRATCH_SCENARIO_TEMPLATES.length} scratch scenario templates.`,
          {
            drawingTools: TRADINGVIEW_PATTERN_TOOLS,
            selectedToolMeta: PATTERN_TOOL_BY_ID[params.toolKind],
            scratchTemplates: SCRATCH_SCENARIO_TEMPLATES,
            recommendedScratchTemplate: getScratchTemplateForPattern(params.patternType)
          }
        );
      }

      if (params.operation === 'COMPUTE_RATIOS') {
        if (!params.points || params.points.length < 2) {
          return errToolResult('At least 2 drawing points are required for COMPUTE_RATIOS.');
        }
        const meta = PATTERN_TOOL_BY_ID[params.toolKind];
        const annotations = computePatternRatioAnnotations(params.points, params.toolKind);
        return okToolResult(`Computed ${annotations.length} pattern Fibonacci ratio annotations.`, {
          toolMeta: meta,
          annotations
        });
      }

      if (params.operation === 'CONVERT_DRAWING') {
        if (!params.points || params.points.length < 2) {
          return errToolResult('At least 2 drawing points are required for CONVERT_DRAWING.');
        }
        const resolved = await resolveServerCandles({
          assetId: params.assetId,
          timeframe: params.timeframe,
          candles: params.candles
        });
        const meta = PATTERN_TOOL_BY_ID[params.toolKind];
        const labels = params.labels && params.labels.length > 0 ? params.labels : meta.pointLabels;
        const vertices = convertDrawingToScenarioVertices(params.points, labels, resolved.candles);
        return okToolResult(`Converted ${vertices.length} drawing points to chronological WaveVertex[].`, {
          toolKind: params.toolKind,
          scenarioPattern: meta.scenarioPattern ?? params.patternType,
          vertices
        });
      }

      const sequence = getLabelSequenceForPattern(
        params.patternType,
        params.parentRole,
        params.scenario?.vertices.map(v => v.label) ?? []
      );
      const nextLabel = params.scenario
        ? getNextVertexLabel(params.patternType, params.scenario.vertices, params.parentRole)
        : sequence[0];
      const relabeledByDegree = params.scenario
        ? {
            SUPER_CYCLE: relabelVerticesForDegree(params.scenario.vertices, 'SUPER_CYCLE'),
            CYCLE: relabelVerticesForDegree(params.scenario.vertices, 'CYCLE'),
            PRIMARY: relabelVerticesForDegree(params.scenario.vertices, 'PRIMARY'),
            INTERMEDIATE: relabelVerticesForDegree(params.scenario.vertices, 'INTERMEDIATE')
          }
        : null;

      return okToolResult(`Label sequence for ${params.patternType}: [${sequence.join(', ')}]`, {
        patternType: params.patternType,
        parentRole: params.parentRole,
        sequence,
        nextLabel,
        sampleFormatted0to5: sequence.slice(0, 6).map(lbl => ({
          raw: lbl,
          superCycle: formatVertexLabelForDegree(lbl, 'SUPER_CYCLE'),
          cycle: formatVertexLabelForDegree(lbl, 'CYCLE'),
          primary: formatVertexLabelForDegree(lbl, 'PRIMARY'),
          intermediate: formatVertexLabelForDegree(lbl, 'INTERMEDIATE')
        })),
        relabeledByDegree
      });
    }
  );

  server.registerTool(
    'workspace_theme_and_draft_utils',
    {
      title: 'Global Light/Dark App Theme, Chart Theme Presets, Dock Layout Presets, Overlay Flags & SDD Catalog',
      description:
        'Exposes global Light/Dark app color mode config (`fei_app_color_mode_v1`), ChartStudio graphical themes (`CHART_THEME_PRESETS`), 6 Dock layout presets (Split Horizontal, Dock Top, Maximized, etc.), overlay flags normalization, and Advanced Elliott SDD Knowledge Catalog lookup.',
      inputSchema: {
        section: z
          .enum(['ALL', 'APP_AND_CHART_THEMES', 'DOCK_PRESETS', 'OVERLAY_FLAGS', 'SDD_KNOWLEDGE'])
          .default('ALL'),
        chartPresetId: z
          .enum(['minimal-dark', 'wave-focus', 'trading-classic', 'soft-ice', 'daylight-clean'])
          .optional(),
        rawTheme: z.record(z.string(), z.unknown()).optional(),
        hexColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
        scenario: WaveScenarioSchema.optional(),
        scopeKey: z.string().max(120).default('STUDIO::BTCUSDT::1D'),
        rawOverlayFlags: z.record(z.string(), z.unknown()).optional(),
        sddQuery: z.string().max(80).optional()
      },
      annotations: {
        title: 'Workspace Theme & SDD Utils',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const payload: Record<string, unknown> = {};

      if (params.section === 'ALL' || params.section === 'APP_AND_CHART_THEMES') {
        const selectedChartTheme = params.chartPresetId
          ? getPresetTheme(params.chartPresetId)
          : params.rawTheme
          ? normalizeChartTheme(params.rawTheme)
          : DEFAULT_CHART_THEME;
        payload.globalAppTheme = {
          storageKey: 'fei_app_color_mode_v1',
          supportedModes: ['light', 'dark'],
          headerToggleLocation: 'Global App Header (Zone 3)',
          notes:
            'Theme is global across the entire application (Wizard, Studio, Audit panel, and SDD/MCP Explorer). Dock panels inherit global light/dark tokens rather than maintaining an isolated dock-only theme.'
        };
        payload.chartThemes = {
          storageKey: CHART_THEME_STORAGE_KEY,
          presets: CHART_THEME_PRESETS.map(p => ({ id: p.id, nameFa: p.nameFa, descriptionFa: p.descriptionFa })),
          resolvedTheme: selectedChartTheme,
          hexColorPreview: params.hexColor
            ? {
                hex: params.hexColor,
                rgba80: hexToRgba(params.hexColor, 0.8),
                isLight: isLightHexColor(params.hexColor)
              }
            : null
        };
      }

      if (params.section === 'ALL' || params.section === 'DOCK_PRESETS') {
        payload.dockLayoutPresets = {
          presets: DOCK_LAYOUT_PRESET_CATALOG,
          dockDirections: ['LEFT', 'RIGHT', 'TOP', 'BOTTOM'],
          supportsSeparateAuditWindow: true
        };
      }

      if (params.section === 'ALL' || params.section === 'OVERLAY_FLAGS') {
        payload.storageKeys = {
          draftKey: DRAFT_STORAGE_KEY,
          overlayFlagsKey: OVERLAY_FLAGS_STORAGE_KEY,
          customAssetsKey: CUSTOM_ASSETS_STORAGE_KEY
        };
        if (params.rawOverlayFlags) {
          payload.normalizedFlags = normalizeOverlayFlags(params.rawOverlayFlags);
        }
        if (params.scenario) {
          payload.overlaySignature = buildScenarioOverlaySignature(
            params.scenario,
            [params.scenario],
            params.scopeKey
          );
          payload.hydratedFlags = hydrateOverlayFlagsMapForScenarios(
            [params.scenario],
            params.scopeKey,
            params.rawOverlayFlags ? { [params.scenario.id]: params.rawOverlayFlags } : undefined
          );
        }
      }

      if (params.section === 'ALL' || params.section === 'SDD_KNOWLEDGE') {
        const q = params.sddQuery?.trim().toLowerCase() ?? '';
        const match = (txt: string) => !q || txt.toLowerCase().includes(q);
        payload.sddKnowledge = {
          concepts: CONCEPT_CATALOG_C.filter(c => match(`${c.id} ${c.source} ${c.titleFa} ${c.summaryFa}`)),
          productSpecs: PRODUCT_SPECS_P.filter(p => match(`${p.id} ${p.source} ${p.titleFa} ${p.summaryFa}`)),
          disambiguations: DISAMBIGUATION_NOTES_N.filter(n => match(`${n.id} ${n.titleFa} ${n.decisionFa}`)),
          sessions: SESSION_DOCS.filter(s => match(`${s.sessionId} ${s.branchId} ${s.titleFa} ${s.summaryMarkdown}`))
        };
      }

      return okToolResult(`Workspace theme, layout presets, overlay persistence & SDD catalog (${params.section}).`, payload);
    }
  );
}

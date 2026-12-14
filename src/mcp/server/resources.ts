/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * FEI MCP Resources & URI Templates (13 resources)
 */

import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  CONCEPT_CATALOG_C,
  DISAMBIGUATION_NOTES_N,
  PRODUCT_SPECS_P,
  SESSION_DOCS
} from '../../data/bahariKnowledgeCatalog.ts';
import { SUPPORTED_ASSETS } from '../../data/sampleMarketData.ts';
import { CHART_THEME_PRESETS, CHART_THEME_STORAGE_KEY } from '../../engine/chartTheme.ts';
import { DEGREE_CONFIGS, DEGREE_ORDER, MAX_DEGREES_BY_TF } from '../../engine/fractalEngine.ts';
import {
  SCRATCH_SCENARIO_TEMPLATES,
  TRADINGVIEW_PATTERN_TOOLS
} from '../../engine/patternDrawingTools.ts';
import { PATTERN_LABELS_FA, RulesEngine } from '../../engine/rulesEngine.ts';
import { TargetProjectionEngine } from '../../engine/targetProjectionEngine.ts';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_PROTOCOL_META,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG
} from '../catalog.ts';

function jsonResource(uri: string, data: unknown) {
  return {
    contents: [
      {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

export function registerMcpResources(server: McpServer): void {
  server.registerResource(
    'registry-manifest',
    'fei://registry/manifest',
    {
      title: 'FEI MCP Full Registry Manifest',
      description: 'Complete manifest of FEI MCP tools, resources, prompts/skills, and workflow invariants.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        meta: MCP_PROTOCOL_META,
        counts: {
          tools: MCP_TOOLS_CATALOG.length,
          resources: MCP_RESOURCES_CATALOG.length,
          promptsAndSkills: MCP_PROMPTS_SKILLS_CATALOG.length
        },
        tools: MCP_TOOLS_CATALOG,
        resources: MCP_RESOURCES_CATALOG,
        promptsAndSkills: MCP_PROMPTS_SKILLS_CATALOG
      })
  );

  server.registerResource(
    'sdd-concepts',
    'fei://docs/concepts',
    {
      title: 'Advanced Elliott SDD Concepts (C01–C14)',
      description: 'Core conceptual rules of Fractal Elliott Intelligence.',
      mimeType: 'application/json'
    },
    async uri => jsonResource(uri.href, CONCEPT_CATALOG_C)
  );

  server.registerResource(
    'sdd-product-specs',
    'fei://docs/product-specs',
    {
      title: 'Advanced Elliott Product Specifications (P01–P12)',
      description: 'Product specifications governing engines, boundaries & projections.',
      mimeType: 'application/json'
    },
    async uri => jsonResource(uri.href, PRODUCT_SPECS_P)
  );

  server.registerResource(
    'sdd-disambiguations',
    'fei://docs/disambiguations',
    {
      title: 'Elliott Wave Disambiguation Notes (N01–N10)',
      description: 'Critical disambiguation guidance between superficially similar structures.',
      mimeType: 'application/json'
    },
    async uri => jsonResource(uri.href, DISAMBIGUATION_NOTES_N)
  );

  server.registerResource(
    'sdd-session-doc',
    new ResourceTemplate('fei://docs/sessions/{sessionId}', {
      list: async () => ({
        resources: SESSION_DOCS.map(s => ({
          uri: `fei://docs/sessions/${s.sessionId}`,
          name: `session-${s.sessionId}`,
          title: s.titleFa,
          mimeType: 'application/json'
        }))
      })
    }),
    {
      title: 'Advanced Elliott Course Session Specification',
      description: 'Lookup session documentation by sessionId (e.g. 01, 09, 12, 18-19).',
      mimeType: 'application/json'
    },
    async (uri, variables) => {
      const id = String(variables.sessionId ?? '').trim();
      const found =
        SESSION_DOCS.find(s => s.sessionId === id || s.sessionId.toLowerCase() === id.toLowerCase()) || null;
      return jsonResource(uri.href, {
        sessionId: id,
        found: Boolean(found),
        session: found,
        availableSessionIds: SESSION_DOCS.map(s => s.sessionId)
      });
    }
  );

  server.registerResource(
    'catalog-assets',
    'fei://catalog/assets',
    {
      title: 'Market Assets Catalog',
      description: 'Default Crypto, Forex, Commodity & Tehran Stock Exchange presets.',
      mimeType: 'application/json'
    },
    async uri => jsonResource(uri.href, SUPPORTED_ASSETS)
  );

  server.registerResource(
    'catalog-patterns',
    'fei://catalog/patterns',
    {
      title: 'Elliott Pattern Priority Hierarchy & Labels',
      description: 'Official pattern families ranked by priority (1..7) plus Persian descriptions.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        labelsFa: PATTERN_LABELS_FA,
        patterns: Object.keys(PATTERN_LABELS_FA).map(pattern => ({
          pattern,
          labelFa: PATTERN_LABELS_FA[pattern as keyof typeof PATTERN_LABELS_FA],
          priorityRank: RulesEngine.getPatternPriorityRank(pattern as keyof typeof PATTERN_LABELS_FA)
        }))
      })
  );

  server.registerResource(
    'catalog-timeframes',
    'fei://catalog/timeframes',
    {
      title: 'Timeframe Hierarchy & Market Degree Limits',
      description: 'Official 1M->15M cascade and maximum degree limits by market type.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        orderedTimeframes: ['1M', '1W', '1D', '4H', '1H', '15M'],
        maxDegreesByTimeframe: MAX_DEGREES_BY_TF,
        tseIranMinimumTimeframe: '4H'
      })
  );

  server.registerResource(
    'catalog-degrees',
    'fei://catalog/degrees',
    {
      title: 'Wave Degree Hierarchy (V, W, Bold, Simple Red)',
      description: '4 visual degrees and labels configuration.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        degreeOrder: DEGREE_ORDER,
        degreeConfigs: DEGREE_CONFIGS
      })
  );

  server.registerResource(
    'catalog-fibonacci-tools',
    'fei://catalog/fibonacci-tools',
    {
      title: 'Fibonacci Tool Catalog & Ratios',
      description: 'Retracement, Extension & 3-Point Projection ratios plus usage guardrails.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        tools: TargetProjectionEngine.getFibonacciToolCatalog(),
        sampleNormalizedUnit100Basis: {
          retracementImportance: TargetProjectionEngine.getRetracementImportanceLevels(0, 100, 'BULLISH'),
          extensionLevels: TargetProjectionEngine.getExtensionLevels(100, 0, 'BULLISH'),
          threePointProjectionLevels: TargetProjectionEngine.getThreePointProjectionLevels(0, 100, 38.2, 'BULLISH')
        }
      })
  );

  server.registerResource(
    'catalog-draw-templates',
    'fei://catalog/draw-templates',
    {
      title: 'TradingView Pattern Drawing Tools & Scratch Wave Templates',
      description: '11 TradingView pattern & Elliott drawing tools plus scratch scenario presets.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        drawingTools: TRADINGVIEW_PATTERN_TOOLS,
        scratchTemplates: SCRATCH_SCENARIO_TEMPLATES
      })
  );

  server.registerResource(
    'catalog-themes',
    'fei://catalog/themes',
    {
      title: 'Global App Light/Dark Theme & Chart Presets & Dock Layouts',
      description: 'Global Light/Dark theme configuration across the entire app plus chart & dock presets.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        globalAppTheme: {
          storageKey: 'fei_app_color_mode_v1',
          modes: ['light', 'dark'],
          scope: 'ENTIRE_APPLICATION'
        },
        chartThemeStorageKey: CHART_THEME_STORAGE_KEY,
        chartThemePresets: CHART_THEME_PRESETS.map(p => ({
          id: p.id,
          nameFa: p.nameFa,
          descriptionFa: p.descriptionFa
        }))
      })
  );

  server.registerResource(
    'skill-specification',
    new ResourceTemplate('fei://skills/{skillId}', {
      list: async () => ({
        resources: MCP_PROMPTS_SKILLS_CATALOG.map(sk => ({
          uri: `fei://skills/${sk.name}`,
          name: sk.name,
          title: sk.title,
          mimeType: 'application/json'
        }))
      })
    }),
    {
      title: 'FEI Executable Skill Specification',
      description: 'Detailed playbook and recommended MCP tool sequence for each skill.',
      mimeType: 'application/json'
    },
    async (uri, variables) => {
      const skillId = String(variables.skillId ?? '').trim();
      const found = MCP_PROMPTS_SKILLS_CATALOG.find(s => s.name === skillId) || null;
      return jsonResource(uri.href, {
        skillId,
        found: Boolean(found),
        skill: found,
        availableSkills: MCP_PROMPTS_SKILLS_CATALOG.map(s => s.name)
      });
    }
  );

  // 14. Tolerance Layer Reference Rules (0.1% IEEE-754 float-safe cardinal rules)
  server.registerResource(
    'rules-tolerance-layer',
    'fei://rules/tolerance-layer',
    {
      title: 'Cardinal Rule Tolerance Layer (0.1% Boundary Spec)',
      description: 'Official FEI 0.1% float-safe tolerance cushion for Wave 2, Wave 3, Wave 4, Zigzag B, Flat B, and manual vertex edit guards.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        numericTolerance: 0.001,
        percentTolerance: '0.1%',
        rules: [
          {
            id: 'RULE_1_WAVE_2',
            tool: 'tolerance_check_wave2_retracement',
            strictLimit: '< 100% of Wave 1',
            borderlineZone: '[99.9%, 100%)',
            violationCondition: '>= 100% of Wave 1'
          },
          {
            id: 'RULE_2_WAVE_3',
            tool: 'tolerance_check_wave3_not_shortest',
            strictLimit: 'Wave 3 >= min(Wave 1, Wave 5)',
            borderlineZone: 'Within 0.1% equality cushion',
            violationCondition: 'Wave 3 strictly shorter than BOTH Wave 1 and Wave 5 by > 0.1%'
          },
          {
            id: 'RULE_3_WAVE_4',
            tool: 'tolerance_check_wave4_overlap',
            strictLimit: 'Wave 4 does not enter Wave 1 price territory (Ideal Cycle)',
            exceptions: ['LEADING_DIAGONAL', 'ENDING_DIAGONAL', 'TERMINAL'],
            violationCondition: 'Overlap depth >= 0.1% of Wave 1 length'
          },
          {
            id: 'ZIGZAG_WAVE_B',
            tool: 'tolerance_check_zigzag_wave_b',
            strictLimit: 'Wave B retracement < 100% of Wave A'
          },
          {
            id: 'FLAT_WAVE_B',
            tool: 'tolerance_check_flat_wave_b',
            strictLimit: 'Wave B retracement >= 61.8% of Wave A'
          }
        ]
      })
  );

  // 15. Extension & TMV Formulas Reference
  server.registerResource(
    'reference-extension-tmv',
    'fei://reference/extension-tmv',
    {
      title: 'Sessions 15–19 Extension & TMV Target Formulas',
      description: 'Exact ratios and formulas for TMV Prime, Ideal, Alternate, Wave 1/3/5 extensions, and Failure Wave 5.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        tmvTool: 'extension_tmv_quick_calculator',
        fullAnalyzerTool: 'pattern_extension_tmv_analyze',
        tmvLevels: [
          { name: 'TMV_ALTERNATE', formula: 'W2 + 1.000 * |W1 - W0|', role: 'Equality / Conservative Target' },
          { name: 'TMV_IDEAL', formula: 'W2 + 1.618 * |W1 - W0|', role: 'Primary Golden Ratio Wave 3 Target' },
          { name: 'TMV_PRIME', formula: 'W2 + 2.618 * |W1 - W0|', role: 'Extended Wave 3 Target' }
        ],
        extendedWaveThresholds: {
          minimumExtensionRatio: 1.618,
          doubleExtensionSupport: true,
          failureWave5Condition: 'Wave 5 ends below/above Wave 3 terminus after exhaustion divergence'
        }
      })
  );

  // 16. Drawing Tools & Pattern Transition Matrix
  server.registerResource(
    'reference-drawing-tools',
    'fei://reference/drawing-tools',
    {
      title: 'Pattern Drawing Ratio Annotations & Transition Matrix',
      description: 'Reference guide for live ratio annotations, supported drawing kinds, and safe pattern family transitions.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        drawingKinds: [
          'XABCD',
          'CYPHER',
          'HEAD_AND_SHOULDERS',
          'ELLIOTT_IMPULSE',
          'ELLIOTT_CORRECTION',
          'ELLIOTT_TRIANGLE',
          'ELLIOTT_LIVE'
        ],
        tools: {
          catalog: 'drawing_pattern_tools_and_ratios',
          ratioAnnotations: 'drawing_compute_ratio_annotations',
          patternTransition: 'drawing_adapt_pattern_transition'
        },
        catalogCount: TRADINGVIEW_PATTERN_TOOLS.length,
        scratchTemplatesCount: SCRATCH_SCENARIO_TEMPLATES.length
      })
  );

  // 17. Slope Angle, Velocity & Confluence Zones Reference
  server.registerResource(
    'reference-angle-and-confluence',
    'fei://reference/angle-and-confluence',
    {
      title: 'Scale-Invariant Angle, Divergence & PRZ Confluence Reference',
      description: 'Reference specification for multi-wave PRZ confluence clustering, slope angle divergence, and penetration depth.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        angleEngineTool: 'projection_angle_penetration',
        confluenceTool: 'projection_confluence_zones',
        defaultConfluenceTolerancePct: 1.8,
        interpretation: {
          steepeningSlope: 'Accelerating momentum consistent with Wave 3 extension',
          flatteningSlope: 'Momentum decay warning consistent with Wave 5 / Ending Diagonal',
          confluenceCluster: 'Overlapping retracement, extension, and equality levels forming a high-probability PRZ'
        }
      })
  );

  // 18. Independent Audit Workspace Guide
  server.registerResource(
    'docs-audit-workspace-guide',
    'fei://docs/audit-workspace-guide',
    {
      title: 'Independent Audit Workspace Guide (ممیزی و ارزیابی تغییرات)',
      description: 'Architecture, window modes (floating, 4-way dock, fullscreen, minimized), animations, and validation tools for the separate Audit workspace.',
      mimeType: 'application/json'
    },
    async uri =>
      jsonResource(uri.href, {
        workspaceTitleFa: 'ممیزی و ارزیابی تغییرات',
        isolationInvariant:
          'Strictly separate floating/dockable/fullscreen panel; NEVER blocks or alters Wizard Step 1 -> Step 2 -> Step 3 progression.',
        windowModes: ['floating', 'dock-bottom', 'dock-top', 'dock-left', 'dock-right', 'fullscreen', 'minimized'],
        animations: {
          curve: 'cubic-bezier(0.22, 1, 0.36, 1)',
          reducedMotionSupported: true,
          gpuComposited: true
        },
        relatedMcpTools: [
          'e2e_evaluate_and_repair_changes',
          'tolerance_evaluate_cardinal_rules',
          'tolerance_guard_vertex_edit',
          'tolerance_guard_manual_vertex_edit',
          'scenario_audit_batch_invalidity',
          'rules_audit_smart_alerts'
        ]
      })
  );
}


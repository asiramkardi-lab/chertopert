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
      title: 'Bahari SDD Concepts (C01–C14)',
      description: 'Core conceptual rules of Fractal Elliott Intelligence.',
      mimeType: 'application/json'
    },
    async uri => jsonResource(uri.href, CONCEPT_CATALOG_C)
  );

  server.registerResource(
    'sdd-product-specs',
    'fei://docs/product-specs',
    {
      title: 'Bahari Product Specifications (P01–P12)',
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
      title: 'Bahari Course Session Specification',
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
}

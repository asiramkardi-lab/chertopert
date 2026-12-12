/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Complete Sample Request & Response (JSON) generator for all FEI Studio MCP methods:
 * - 72 MCP Tools (JSON-RPC 2.0 `tools/call` + REST `/api/mcp/tools/:name`)
 * - 18 MCP Resources & URI Templates (JSON-RPC 2.0 `resources/read`)
 * - 18 MCP Prompts / Skills (JSON-RPC 2.0 `prompts/get`)
 *
 * Browser-safe and Node-safe. Used by McpWorkspaceViewer, McpSwaggerExplorer,
 * and automated tests to ensure every method exposes concrete request/response examples.
 */

import type {
  McpPromptSkillCatalogItem,
  McpResourceCatalogItem,
  McpToolCatalogItem
} from './catalog';

export interface McpSampleEnvelope {
  restMethod: 'GET' | 'POST';
  restPath: string;
  jsonRpcRequest: Record<string, unknown>;
  restBody: Record<string, unknown>;
  jsonRpcResponse: Record<string, unknown>;
  structuredPayload: Record<string, unknown>;
}

const TOOL_RESPONSE_OVERRIDES: Record<string, Record<string, unknown>> = {
  market_list_presets: {
    count: 4,
    marketType: 'CRYPTO',
    assets: [
      { id: 'BTCUSDT', name: 'Bitcoin / USDT', marketType: 'CRYPTO', precision: 2 },
      { id: 'ETHUSDT', name: 'Ethereum / USDT', marketType: 'CRYPTO', precision: 2 },
      { id: 'SOLUSDT', name: 'Solana / USDT', marketType: 'CRYPTO', precision: 2 },
      { id: 'BNBUSDT', name: 'BNB / USDT', marketType: 'CRYPTO', precision: 2 }
    ]
  },
  triangle_market_indecision_eval: {
    isValidNeutralTriangle: true,
    patternClass: 'HORIZONTAL_TRIANGLE',
    marketIndecisionConfirmed: true,
    subwaveSignature: '3-3-3-3-3',
    diagonalConflict: false,
    guidanceFa: 'ساختار ۳-۳-۳-۳-۳ در وضعیت بی‌تصمیمی بازار، مثلث خنثی را تأیید می‌کند.'
  },
  triangle_largest_wave_classify: {
    largestWave: 'B',
    classification: 'IRREGULAR',
    lengths: { legA: 42, legB: 55, legC: 31, legD: 24 },
    labelFa: 'مثلث نامنظم (Irregular) — بزرگ‌ترین ضلع موج B است.'
  },
  triangle_trendline_credibility: {
    touches: 3,
    tier: 'HIGH_CREDIBILITY',
    confidenceScore: 92,
    isConfirmedBoundary: true,
    labelFa: 'خط روند با ۳ برخورد یا بیشتر دارای اعتبار بالا است.'
  },
  triangle_wave5_ending_eval: {
    wave5Structure: 'TRIANGLE',
    isEndingTriangle: true,
    sharpReversalExpected: true,
    riskLevel: 'HIGH',
    labelFa: 'مثلث پایانی در موج ۵ معمولاً با بازگشت تند (Thrust/Reversal) همراه می‌شود.'
  },
  complex_credibility_eval: {
    isComplex: true,
    hasSimpleConfirmation: false,
    credibilityTier: 'LOW_VISIBILITY',
    score: 48,
    labelFa: 'الگوی مرکب بدون تأیید الگوی ساده، اعتبار کمتری در دید عمومی بازار دارد.'
  },
  complex_market_end_restriction: {
    isMarketEnd: true,
    simplePatternPossible: false,
    hasStrongConfirmation: false,
    restricted: true,
    labelFa: 'طبق محدودیت پایان بازار (جلسه ۱۶)، استفاده از الگوی مرکب نیازمند تأیید قوی است.'
  },
  audit_snapshot_build: {
    snapshotId: 'snap_1734000000000',
    scenarioId: 'sc_macro_1',
    patternType: 'IDEAL_CYCLE',
    validityScore: 86,
    completionPct: 80,
    passedRules: 7,
    totalRules: 8,
    fingerprint: 'IDEAL_CYCLE|BULLISH|86|80'
  },
  audit_snapshots_compare: {
    scoreDelta: 14,
    completionDelta: 20,
    improvedRules: ['RULE_3_NO_OVERLAP', 'ALTERNATION_W2_W4'],
    regressedRules: [],
    winner: 'SNAPSHOT_B'
  },
  invalidation_alert_evaluate: {
    status: 'APPROACHING',
    distancePct: 0.85,
    severity: 'APPROACH_1PCT',
    shouldTriggerAudio: true,
    messageFa: 'قیمت در فاصله کمتر از ۱٪ تا سطح ابطال موج قرار دارد.'
  },
  audit_smart_autofix_plan: {
    suggestionsCount: 2,
    actions: [
      {
        actionId: 'morph_leading_diagonal',
        type: 'MORPH_PATTERN',
        targetPattern: 'LEADING_DIAGONAL',
        expectedScoreGain: 18,
        descriptionFa: 'تبدیل به دیاگونال پیشرو برای رفع همپوشانی موج ۴ و ۱'
      }
    ]
  },
  e2e_wizard_step1_setup: {
    workflowSequence: [
      'STEP_1_BOUNDARIES_AND_BOTTOM',
      'STEP_2_HIGHER_TF_SCENARIOS',
      'STEP_3_LOWER_TF_FRACTAL_TREE'
    ],
    nextStep: 'STEP_2_HIGHER_TF_SCENARIOS',
    recommendedStartTf: '1W',
    absoluteBottom: { candleIndex: 14, price: 15476, timestamp: 1669000000000 }
  },
  e2e_wizard_step2_macro_discovery: {
    step2InitialView: 'LIST',
    nextStep: 'STEP_3_LOWER_TF_FRACTAL_TREE',
    highestTimeframe: '1W',
    macroScenariosCount: 3,
    macroScenarios: [
      { id: 'sc_macro_1', patternType: 'IDEAL_CYCLE', direction: 'BULLISH', validityScore: 88 }
    ]
  },
  e2e_wizard_step3_fractal_tree: {
    step3InitialView: 'SCENARIOS',
    confirmedLowestTF: '4H',
    activeMacroScenarioId: 'sc_macro_1',
    forest: { rootCount: 1, totalNodes: 6, consistent: true }
  },
  e2e_evaluate_and_repair_changes: {
    auditScope: 'SEPARATE_OPTIONAL_AUDIT_WORKSPACE',
    validityScore: 89,
    appliedRepairsCount: 1,
    pipelineAudit: { passedAllCardinalRules: true, warnings: 0 }
  }
};

function buildDefaultToolPayload(tool: McpToolCatalogItem): Record<string, unknown> {
  const override = TOOL_RESPONSE_OVERRIDES[tool.name];
  if (override) return override;

  switch (tool.domain) {
    case 'MARKET_DATA':
      return {
        ok: true,
        tool: tool.name,
        assetId: String(tool.sampleInput?.assetId ?? 'BTCUSDT'),
        sourceLabel: 'FEI Market Feed',
        count: 120,
        summary: { latestClose: 68420.5, high: 69150, low: 67210 }
      };
    case 'INDICATORS_PIVOTS':
      return {
        ok: true,
        tool: tool.name,
        count: 7,
        latest: 58.42,
        regime: 'NEUTRAL',
        seriesSample: [51.2, 54.8, 58.42]
      };
    case 'RULES_TOLERANCE':
      return {
        ok: true,
        tool: tool.name,
        passed: true,
        tolerancePct: 0.1,
        scoreImpact: 0,
        violations: [],
        noteFa: 'قانون بر اساس لایه تلورانس ۰.۱٪ بررسی و تأیید شد.'
      };
    case 'PATTERN_ENGINES':
      return {
        ok: true,
        tool: tool.name,
        matched: true,
        confidenceScore: 84,
        engineSource: tool.engineSource,
        findings: ['ساختار موجی با معیارهای تخصصی موتور الگوها همخوانی دارد.']
      };
    case 'PROJECTIONS_GEOMETRY':
      return {
        ok: true,
        tool: tool.name,
        targets: { t1: 72450, t2: 76800, t3: 81200 },
        invalidationPrice: 61900,
        riskRewardRatio: 2.85,
        confluenceCount: 3
      };
    case 'FRACTAL_WORKSPACE':
      return {
        ok: true,
        tool: tool.name,
        consistent: true,
        hierarchyLevels: ['1W', '1D', '4H'],
        syncedNodes: 5,
        warnings: []
      };
    case 'E2E_WORKFLOWS':
    default:
      return {
        ok: true,
        tool: tool.name,
        granularity: tool.granularity,
        workflowSequence: [
          'STEP_1_BOUNDARIES_AND_BOTTOM',
          'STEP_2_HIGHER_TF_SCENARIOS',
          'STEP_3_LOWER_TF_FRACTAL_TREE'
        ],
        summary: 'خروجی ساختاریافته جریان سرتاسری با موفقیت تولید شد.'
      };
  }
}

export function buildMcpToolSampleEnvelope(tool: McpToolCatalogItem): McpSampleEnvelope {
  const args = tool.sampleInput ?? {};
  const structuredPayload = buildDefaultToolPayload(tool);

  return {
    restMethod: 'POST',
    restPath: `/api/mcp/tools/${tool.name}`,
    restBody: args,
    jsonRpcRequest: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: tool.name,
        arguments: args
      }
    },
    structuredPayload,
    jsonRpcResponse: {
      jsonrpc: '2.0',
      id: 1,
      result: {
        isError: false,
        structuredContent: structuredPayload,
        content: [
          {
            type: 'text',
            text: `${tool.title}\n\n${JSON.stringify(structuredPayload, null, 2)}`
          }
        ]
      }
    }
  };
}

export function buildMcpResourceSampleEnvelope(res: McpResourceCatalogItem): McpSampleEnvelope {
  const resolvedUri = res.uri.includes('{sessionId}')
    ? 'fei://docs/sessions/09'
    : res.uri.includes('{skillId}')
    ? 'fei://skills/skill_full_top_down_analysis'
    : res.uri;

  const sampleTextPayload =
    resolvedUri === 'fei://registry/manifest'
      ? {
          server: 'fractal-elliott-intelligence',
          counts: { tools: 72, resources: 18, promptsAndSkills: 18 },
          protocolStandard: 'MCP 2025-03-26'
        }
      : {
          uri: resolvedUri,
          title: res.title,
          mimeType: res.mimeType,
          summary: res.description
        };

  return {
    restMethod: 'POST',
    restPath: '/api/mcp/resources/read',
    restBody: { uri: resolvedUri },
    jsonRpcRequest: {
      jsonrpc: '2.0',
      id: 2,
      method: 'resources/read',
      params: { uri: resolvedUri }
    },
    structuredPayload: sampleTextPayload,
    jsonRpcResponse: {
      jsonrpc: '2.0',
      id: 2,
      result: {
        contents: [
          {
            uri: resolvedUri,
            mimeType: res.mimeType,
            text: JSON.stringify(sampleTextPayload, null, 2)
          }
        ]
      }
    }
  };
}

export function buildMcpPromptSampleEnvelope(prompt: McpPromptSkillCatalogItem): McpSampleEnvelope {
  const sampleArgs = prompt.sampleArgs ?? {};
  const structuredPayload = {
    name: prompt.name,
    category: prompt.category,
    arguments: sampleArgs,
    messagesCount: 1
  };

  return {
    restMethod: 'POST',
    restPath: `/api/mcp/prompts/${prompt.name}`,
    restBody: sampleArgs,
    jsonRpcRequest: {
      jsonrpc: '2.0',
      id: 3,
      method: 'prompts/get',
      params: {
        name: prompt.name,
        arguments: sampleArgs
      }
    },
    structuredPayload,
    jsonRpcResponse: {
      jsonrpc: '2.0',
      id: 3,
      result: {
        description: prompt.description,
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `[${prompt.title}]\nاجرای اسکیل ${prompt.name} با پارامترهای ${JSON.stringify(sampleArgs)} با رعایت ترتیب گام ۱ ← گام ۲ ← گام ۳ و ممیزی مستقل.`
            }
          }
        ]
      }
    }
  };
}

export function buildSwaggerSampleResponse(
  method: string,
  path: string,
  toolsCatalog: readonly McpToolCatalogItem[],
  resourcesCatalog: readonly McpResourceCatalogItem[],
  promptsCatalog: readonly McpPromptSkillCatalogItem[]
): Record<string, unknown> {
  if (path === '/api/health') {
    return { ok: true, service: 'fei-studio', timestamp: new Date('2026-12-12T12:00:00Z').toISOString() };
  }
  if (path === '/api/openapi.json') {
    return { openapi: '3.1.0', info: { title: 'FEI Studio — REST & MCP API', version: '2.0.0' }, paths: { '...': {} } };
  }
  if (path === '/api/mcp/manifest') {
    return {
      ok: true,
      counts: { tools: toolsCatalog.length, resources: resourcesCatalog.length, promptsAndSkills: promptsCatalog.length }
    };
  }
  if (path === '/api/mcp/resources') {
    return { ok: true, count: resourcesCatalog.length, resources: resourcesCatalog.slice(0, 2).map(r => ({ name: r.name, uri: r.uri })) };
  }
  if (path === '/api/mcp/prompts') {
    return { ok: true, count: promptsCatalog.length, prompts: promptsCatalog.slice(0, 2).map(p => ({ name: p.name, title: p.title })) };
  }
  if (path === '/api/mcp/resources/read') {
    return buildMcpResourceSampleEnvelope(resourcesCatalog[0]).jsonRpcResponse;
  }
  if (path.startsWith('/api/mcp/tools/')) {
    const toolName = path.replace('/api/mcp/tools/', '');
    const found = toolsCatalog.find(t => t.name === toolName);
    if (found) return { ok: true, tool: toolName, result: buildMcpToolSampleEnvelope(found).structuredPayload };
  }
  if (path.startsWith('/api/mcp/prompts/')) {
    const promptName = path.replace('/api/mcp/prompts/', '');
    const found = promptsCatalog.find(p => p.name === promptName);
    if (found) return { ok: true, prompt: promptName, result: buildMcpPromptSampleEnvelope(found).jsonRpcResponse };
  }
  if (path === '/mcp' && method === 'POST') {
    return {
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-03-26',
        serverInfo: { name: 'fractal-elliott-intelligence', version: '2.0.0' },
        capabilities: { tools: {}, resources: {}, prompts: {} }
      }
    };
  }
  if (path === '/api/market/candles') {
    return {
      ok: true,
      assetId: 'BTCUSDT',
      timeframe: '1D',
      sourceLabel: 'Binance',
      candles: [{ timestamp: 1734000000000, open: 67800, high: 68950, low: 67210, close: 68420, volume: 18420 }]
    };
  }
  if (path === '/api/market/search') {
    return { ok: true, results: [{ id: 'BTCUSDT', name: 'Bitcoin / USDT', marketType: 'CRYPTO' }] };
  }
  return { ok: true, method, path, message: 'پاسخ JSON نمونه سرور' };
}

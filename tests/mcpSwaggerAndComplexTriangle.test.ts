import { describe, it, expect } from 'vitest';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG
} from '../src/mcp/catalog';
import { buildFeiOpenApiSpec, buildSwaggerEndpointCatalog } from '../src/mcp/openapi';
import { executeMcpAction, withMcpClient } from '../src/mcp/server/bridge';

function parseMcpToolJson(result: unknown): Record<string, unknown> {
  const res = result as {
    structuredContent?: Record<string, unknown>;
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  expect(res.isError).not.toBe(true);
  if (res.structuredContent && typeof res.structuredContent === 'object') {
    return res.structuredContent;
  }
  const textBlock = res.content?.find(c => c.type === 'text')?.text ?? '{}';
  const separatorIdx = textBlock.indexOf('\n\n');
  const jsonPayload = separatorIdx >= 0 ? textBlock.slice(separatorIdx + 2) : textBlock;
  return JSON.parse(jsonPayload) as Record<string, unknown>;
}

describe('Comprehensive Automated Sweep: All 72 MCP Tools via Protocol Client', () => {
  it('executes every single one of the 72 catalog tools with valid inputs without errors', async () => {
    expect(MCP_TOOLS_CATALOG).toHaveLength(72);

    const failures: Array<{ name: string; reason: string }> = [];

    await withMcpClient(async client => {
      // Derive a real Elliott macro scenario so scenario-scoped tools execute against genuine data
      const step2Raw = await client.callTool({
        name: 'e2e_wizard_step2_macro_discovery',
        arguments: {
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          highestTimeframe: '1W',
          direction: 'BULLISH',
          useLiveMarket: false
        }
      });
      const step2Json = parseMcpToolJson(step2Raw);
      const macroScenarios = (step2Json.macroScenarios as Array<Record<string, unknown>>) ?? [];
      const primaryScenario = macroScenarios[0];
      expect(primaryScenario).toBeDefined();

      const sampleOverrides: Record<string, Record<string, unknown>> = {
        market_normalize_symbol: { query: 'eurusd', samplePrice: 1.08425, timeframe: '1D' },
        market_aggregate_and_adjust: {
          operation: 'AGGREGATE_WEEKLY',
          candles: [
            { timestamp: 1_700_000_000_000, open: 100, high: 108, low: 99, close: 105, volume: 1000 },
            { timestamp: 1_700_086_400_000, open: 105, high: 112, low: 103, close: 110, volume: 1200 },
            { timestamp: 1_700_691_200_000, open: 110, high: 118, low: 108, close: 115, volume: 1500 }
          ]
        },
        rules_validate_specialized_filters: { scenario: primaryScenario },
        projection_project_scenario: { scenario: primaryScenario },
        projection_confluence_zones: { scenario: primaryScenario },
        projection_angle_penetration: { scenario: primaryScenario },
        fractal_refine_and_check_consistency: { scenarios: macroScenarios.slice(0, 2), parentTimeframe: '1W', childTimeframe: '1D' },
        fractal_sync_hierarchy: { scenario: primaryScenario },
        fractal_build_complete_tree: {
          rootScenarios: macroScenarios.slice(0, 1),
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          confirmedLowestTF: '4H',
          useLiveMarket: false
        },
        e2e_wizard_step3_fractal_tree: {
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          macroScenarios: macroScenarios.slice(0, 1),
          activeMacroScenarioId: String(primaryScenario.id ?? ''),
          confirmedLowestTF: '4H',
          useLiveMarket: false
        },
        e2e_evaluate_and_repair_changes: {
          scenario: primaryScenario,
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          applySafeRepairs: true,
          useLiveMarket: false
        },
        e2e_full_trade_setup_brief: {
          scenario: primaryScenario,
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          useLiveMarket: false
        }
      };

      const patternToolsNeedingScenario = new Set([
        'pattern_diagonal_analyze',
        'pattern_zigzag_analyze',
        'pattern_entry_strategy_analyze',
        'pattern_flat_analyze',
        'pattern_triangle_analyze',
        'pattern_complex_analyze',
        'pattern_extension_tmv_analyze',
        'pattern_characteristics_analyze'
      ]);

      for (const tool of MCP_TOOLS_CATALOG) {
        try {
          const baseArgs = { ...(tool.sampleInput ?? {}) };
          const args = sampleOverrides[tool.name]
            ? { ...baseArgs, ...sampleOverrides[tool.name] }
            : patternToolsNeedingScenario.has(tool.name)
            ? { ...baseArgs, scenario: primaryScenario }
            : baseArgs;

          const res = (await client.callTool({
            name: tool.name,
            arguments: args
          })) as {
            isError?: boolean;
            structuredContent?: Record<string, unknown>;
            content?: Array<{ type: string; text?: string }>;
          };

          if (res.isError === true) {
            const msg = res.content?.find(c => c.type === 'text')?.text ?? 'isError=true';
            failures.push({ name: tool.name, reason: msg.slice(0, 200) });
            continue;
          }

          const hasStructured =
            res.structuredContent !== undefined &&
            typeof res.structuredContent === 'object' &&
            res.structuredContent !== null;
          const hasText = Boolean(res.content?.some(c => c.type === 'text' && (c.text || '').trim().length > 0));

          if (!hasStructured && !hasText) {
            failures.push({ name: tool.name, reason: 'Empty response (no structuredContent or text)' });
          }
        } catch (err) {
          failures.push({
            name: tool.name,
            reason: err instanceof Error ? err.message : String(err)
          });
        }
      }
    });

    expect(failures).toEqual([]);
  }, 30_000);
});

describe('OpenAPI 3.1.0 / Swagger Endpoint Schema Integrity (All Tabs & Domains)', () => {
  it('validates every Swagger endpoint definition and OpenAPI 3.1.0 operation schema', () => {
    const endpoints = buildSwaggerEndpointCatalog();
    const spec = buildFeiOpenApiSpec('https://fei.example.com');

    expect(spec.openapi).toBe('3.1.0');
    expect(spec.servers[0].url).toBe('https://fei.example.com');
    expect(spec.tags.map(t => t.name)).toEqual([
      'System',
      'Market Data',
      'MCP Protocol',
      'MCP Tools (72)',
      'MCP Resources (18)',
      'MCP Skills & Prompts (18)'
    ]);

    // Required core routes exist
    const requiredCore: Array<{ method: string; path: string }> = [
      { method: 'GET', path: '/api/health' },
      { method: 'GET', path: '/api/openapi.json' },
      { method: 'GET', path: '/api/market/candles' },
      { method: 'GET', path: '/api/market/multi-tf' },
      { method: 'GET', path: '/api/market/search' },
      { method: 'GET', path: '/api/mcp/manifest' },
      { method: 'POST', path: '/api/mcp/execute' },
      { method: 'POST', path: '/mcp' },
      { method: 'GET', path: '/mcp' },
      { method: 'DELETE', path: '/mcp' },
      { method: 'GET', path: '/api/mcp/resources' },
      { method: 'POST', path: '/api/mcp/resources/read' },
      { method: 'GET', path: '/api/mcp/prompts' }
    ];

    for (const req of requiredCore) {
      expect(
        endpoints.some(ep => ep.method === req.method && ep.path === req.path),
        `Missing core endpoint ${req.method} ${req.path}`
      ).toBe(true);
    }

    // Unique endpoint IDs and valid metadata across the entire Swagger catalog
    const seenIds = new Set<string>();
    for (const ep of endpoints) {
      expect(seenIds.has(ep.id), `Duplicate Swagger endpoint id: ${ep.id}`).toBe(false);
      seenIds.add(ep.id);
      expect(['GET', 'POST', 'DELETE']).toContain(ep.method);
      expect(ep.path.startsWith('/')).toBe(true);
      expect(ep.summary.trim().length).toBeGreaterThan(2);
      expect(Object.keys(ep.responses).length).toBeGreaterThanOrEqual(1);

      const pathObj = spec.paths[ep.path] as Record<string, Record<string, unknown>> | undefined;
      expect(pathObj, `Path missing in OpenAPI spec: ${ep.path}`).toBeDefined();
      const op = pathObj?.[ep.method.toLowerCase()];
      expect(op, `Method ${ep.method} missing for ${ep.path} in OpenAPI spec`).toBeDefined();
      expect(op?.operationId).toBe(ep.id);
      expect(Array.isArray(op?.tags)).toBe(true);
      expect((op?.tags as string[])[0]).toBe(ep.tag);

      if (ep.method === 'POST' && ep.sampleBody) {
        const reqBody = op?.requestBody as
          | { required?: boolean; content?: { 'application/json'?: { schema?: unknown; example?: unknown } } }
          | undefined;
        expect(reqBody?.required).toBe(true);
        expect(reqBody?.content?.['application/json']?.schema).toBeDefined();
        expect(reqBody?.content?.['application/json']?.example).toEqual(ep.sampleBody);
      }
    }

    // Exact endpoint count: 10 core + 72 tools + 2 resources + (1 list + 18 prompts) = 103
    expect(endpoints).toHaveLength(10 + MCP_TOOLS_CATALOG.length + 2 + 1 + MCP_PROMPTS_SKILLS_CATALOG.length);
    expect(MCP_RESOURCES_CATALOG).toHaveLength(18);
  });
});

describe('New Neutral Triangle & Complex Corrective MCP Tools (6 Tools)', () => {
  it('evaluates neutral triangle market indecision and subwave structure', async () => {
    const out = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_market_indecision_eval',
        args: { marketState: 'INDECISIVE', subwaves: [3, 3, 3, 3, 3], diagonalPossible: false }
      })
    );
    expect(out).toBeDefined();
    expect(typeof out).toBe('object');
  });

  it('classifies neutral/horizontal triangle by largest wave (A/B/C/D)', async () => {
    const counter = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_largest_wave_classify',
        args: { legA: 80, legB: 50, legC: 40, legD: 30 }
      })
    );
    expect(counter).toBeDefined();

    const irregular = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_largest_wave_classify',
        args: { legA: 42, legB: 65, legC: 35, legD: 25 }
      })
    );
    expect(irregular).toBeDefined();
    expect(JSON.stringify(counter)).not.toEqual(JSON.stringify(irregular));
  });

  it('rates triangle trendline touch credibility from 0 to 3+ touches', async () => {
    const low = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_trendline_credibility',
        args: { touches: 1 }
      })
    );
    const high = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_trendline_credibility',
        args: { touches: 3 }
      })
    );
    expect(low).toBeDefined();
    expect(high).toBeDefined();
    expect(JSON.stringify(low)).not.toEqual(JSON.stringify(high));
  });

  it('evaluates Wave 5 ending triangle structure and reversal risk', async () => {
    const tri = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_wave5_ending_eval',
        args: { wave5Structure: 'TRIANGLE' }
      })
    );
    const ideal = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'triangle_wave5_ending_eval',
        args: { wave5Structure: 'IDEAL' }
      })
    );
    expect(tri).toBeDefined();
    expect(ideal).toBeDefined();
  });

  it('evaluates complex corrective credibility and market-end restriction rules', async () => {
    const credComplex = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'complex_credibility_eval',
        args: { isComplex: true, hasSimpleConfirmation: false }
      })
    );
    const credSimple = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'complex_credibility_eval',
        args: { isComplex: false, hasSimpleConfirmation: true }
      })
    );
    expect(credComplex).toBeDefined();
    expect(credSimple).toBeDefined();
    expect(JSON.stringify(credComplex)).not.toEqual(JSON.stringify(credSimple));

    const endRestricted = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'complex_market_end_restriction',
        args: { isMarketEnd: true, simplePatternPossible: true, hasStrongConfirmation: false }
      })
    );
    const endAllowed = parseMcpToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'complex_market_end_restriction',
        args: { isMarketEnd: false, simplePatternPossible: false, hasStrongConfirmation: true }
      })
    );
    expect(endRestricted).toBeDefined();
    expect(endAllowed).toBeDefined();
  });
});

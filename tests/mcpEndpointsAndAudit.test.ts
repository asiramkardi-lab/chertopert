import { describe, it, expect } from 'vitest';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG
} from '../src/mcp/catalog';
import { buildFeiOpenApiSpec, buildSwaggerEndpointCatalog } from '../src/mcp/openapi';
import { executeMcpAction, withMcpClient } from '../src/mcp/server/bridge';

function parseToolOutput(result: Awaited<ReturnType<typeof executeMcpAction>>): Record<string, unknown> {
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

const SAMPLE_CANDLES = [
  { timestamp: 1_700_000_000_000, open: 100, high: 106, low: 98, close: 104, volume: 1200 },
  { timestamp: 1_700_086_400_000, open: 104, high: 112, low: 102, close: 110, volume: 1500 },
  { timestamp: 1_700_172_800_000, open: 110, high: 115, low: 107, close: 108, volume: 1100 },
  { timestamp: 1_700_259_200_000, open: 108, high: 120, low: 106, close: 118, volume: 2100 },
  { timestamp: 1_700_345_600_000, open: 118, high: 124, low: 115, close: 122, volume: 1800 },
  { timestamp: 1_700_432_000_000, open: 122, high: 125, low: 116, close: 119, volume: 1600 },
  { timestamp: 1_700_518_400_000, open: 119, high: 128, low: 118, close: 126, volume: 2300 }
];

describe('MCP 62/18/18 Full Registry & OpenAPI 3.1.0 / Swagger Parity', () => {
  it('matches catalog counts (62 tools, 18 resources, 18 skills) with zero duplicates', async () => {
    expect(MCP_TOOLS_CATALOG).toHaveLength(62);
    expect(MCP_RESOURCES_CATALOG).toHaveLength(18);
    expect(MCP_PROMPTS_SKILLS_CATALOG).toHaveLength(18);

    const toolNames = MCP_TOOLS_CATALOG.map(t => t.name);
    const resourceUris = MCP_RESOURCES_CATALOG.map(r => r.uri);
    const skillNames = MCP_PROMPTS_SKILLS_CATALOG.map(s => s.name);

    expect(new Set(toolNames).size).toBe(62);
    expect(new Set(resourceUris).size).toBe(18);
    expect(new Set(skillNames).size).toBe(18);

    await withMcpClient(async client => {
      const [toolsRes, resourcesRes, templatesRes, promptsRes] = await Promise.all([
        client.listTools(),
        client.listResources(),
        client.listResourceTemplates(),
        client.listPrompts()
      ]);

      expect(toolsRes.tools.map(t => t.name).sort()).toEqual([...toolNames].sort());
      expect(promptsRes.prompts.map(p => p.name).sort()).toEqual([...skillNames].sort());

      const registeredStatic = resourcesRes.resources.map(r => r.uri);
      const registeredTemplates = templatesRes.resourceTemplates.map(t => t.uriTemplate);

      for (const r of MCP_RESOURCES_CATALOG) {
        if (r.isTemplate) {
          expect(registeredTemplates).toContain(r.uri);
        } else {
          expect(registeredStatic).toContain(r.uri);
        }
      }
    });
  });

  it('exposes every MCP tool, resource endpoint, and skill endpoint inside OpenAPI 3.1.0 & Swagger catalog', () => {
    const swaggerEndpoints = buildSwaggerEndpointCatalog();
    const spec = buildFeiOpenApiSpec('http://localhost:3000');

    expect(spec.openapi).toBe('3.1.0');
    const paths = Object.keys(spec.paths);

    // Every single one of the 62 tools has its own POST /api/mcp/tools/:toolName route
    for (const tool of MCP_TOOLS_CATALOG) {
      const expectedPath = `/api/mcp/tools/${tool.name}`;
      expect(paths).toContain(expectedPath);
      expect(swaggerEndpoints.some(ep => ep.method === 'POST' && ep.path === expectedPath)).toBe(true);
    }

    // Every single one of the 18 skills/prompts has its own POST /api/mcp/prompts/:name route
    for (const skill of MCP_PROMPTS_SKILLS_CATALOG) {
      const expectedPath = `/api/mcp/prompts/${skill.name}`;
      expect(paths).toContain(expectedPath);
      expect(swaggerEndpoints.some(ep => ep.method === 'POST' && ep.path === expectedPath)).toBe(true);
    }

    // Core REST resources & docs endpoints
    expect(paths).toContain('/api/mcp/resources');
    expect(paths).toContain('/api/mcp/resources/read');
    expect(paths).toContain('/api/mcp/prompts');
    expect(paths).toContain('/api/openapi.json');
    expect(spec.tags.some(t => t.name === 'MCP Tools (62)')).toBe(true);
    expect(spec.tags.some(t => t.name === 'MCP Resources (18)')).toBe(true);
    expect(spec.tags.some(t => t.name === 'MCP Skills & Prompts (18)')).toBe(true);
  });
});

describe('Extended Elliott Wave MCP Tools Execution (16 New Real Tools)', () => {
  it('validates Cardinal Rule 1/2/3 & corrective Wave B 0.1% tolerance edge cases', async () => {
    // Rule 1: Wave 2 retracement (borderline valid vs violation)
    const w2Valid = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_wave2_retracement',
        args: { len1: 100, retrace2: 99.8 }
      })
    );
    expect(w2Valid.passed).toBe(true);

    const w2Violation = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_wave2_retracement',
        args: { len1: 100, retrace2: 100.5 }
      })
    );
    expect(w2Violation.passed).toBe(false);

    // Rule 2: Wave 3 not shortest (valid vs shortest violation)
    const w3Valid = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_wave3_not_shortest',
        args: { len1: 100, len3: 100, len5: 140 }
      })
    );
    expect(w3Valid.isWave3Shortest).toBe(false);

    const w3Violation = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_wave3_not_shortest',
        args: { len1: 100, len3: 70, len5: 120 }
      })
    );
    expect(w3Violation.isWave3Shortest).toBe(true);

    // Rule 3: Wave 4 overlap
    const w4Clean = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_wave4_overlap',
        args: { p1: 120, p4: 125, len1: 50, direction: 'BULLISH' }
      })
    );
    expect(w4Clean.passedIdealCycle).toBe(true);

    const w4Overlap = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_wave4_overlap',
        args: { p1: 120, p4: 112, len1: 50, direction: 'BULLISH' }
      })
    );
    expect(w4Overlap.passedIdealCycle).toBe(false);

    // Zigzag B & Flat B thresholds
    const zigzagOk = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_zigzag_wave_b',
        args: { lenA: 100, retraceB: 61.8 }
      })
    );
    expect(zigzagOk.passed).toBe(true);

    const zigzagFail = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_zigzag_wave_b',
        args: { lenA: 100, retraceB: 102 }
      })
    );
    expect(zigzagFail.passed).toBe(false);

    const flatOk = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_flat_wave_b',
        args: { lenA: 100, retraceB: 85 }
      })
    );
    expect(flatOk.passed).toBe(true);

    const flatFail = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_check_flat_wave_b',
        args: { lenA: 100, retraceB: 45 }
      })
    );
    expect(flatFail.passed).toBe(false);
  });

  it('guards manual vertex drags that would violate Cardinal Rules', async () => {
    const blocked = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_guard_manual_vertex_edit',
        args: {
          pattern: 'IDEAL_CYCLE',
          direction: 'BULLISH',
          editedIndex: 2,
          candidateCandleIndex: 35,
          candidatePrice: 38000,
          vertices: [
            { label: '0', price: 40000, timestamp: 1_700_000_000_000, candleIndex: 5, isConfirmed: true },
            { label: '1', price: 52000, timestamp: 1_700_086_400_000, candleIndex: 20, isConfirmed: true },
            { label: '2', price: 45000, timestamp: 1_700_172_800_000, candleIndex: 35, isConfirmed: true },
            { label: '3', price: 70000, timestamp: 1_700_259_200_000, candleIndex: 60, isConfirmed: true }
          ]
        }
      })
    );
    expect(Array.isArray(blocked.clampedByRules)).toBe(true);
    expect((blocked.clampedByRules as string[]).length).toBeGreaterThanOrEqual(1);
    expect(Number(blocked.price)).toBeGreaterThan(40000);

    const allowed = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_guard_manual_vertex_edit',
        args: {
          pattern: 'IDEAL_CYCLE',
          direction: 'BULLISH',
          editedIndex: 2,
          candidateCandleIndex: 35,
          candidatePrice: 44000,
          vertices: [
            { label: '0', price: 40000, timestamp: 1_700_000_000_000, candleIndex: 5, isConfirmed: true },
            { label: '1', price: 52000, timestamp: 1_700_086_400_000, candleIndex: 20, isConfirmed: true },
            { label: '2', price: 45000, timestamp: 1_700_172_800_000, candleIndex: 35, isConfirmed: true },
            { label: '3', price: 70000, timestamp: 1_700_259_200_000, candleIndex: 60, isConfirmed: true }
          ]
        }
      })
    );
    expect(allowed.clampedByRules).toEqual([]);
    expect(allowed.price).toBe(44000);
  });

  it('executes all 6 new technical indicator & Heikin-Ashi tools cleanly', async () => {
    const smaEma = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'chart_compute_sma_ema',
        args: { candles: SAMPLE_CANDLES, smaPeriod: 3, emaPeriod: 3 }
      })
    );
    expect(Array.isArray(smaEma.sma)).toBe(true);
    expect(typeof smaEma.latestSma).toBe('number');
    expect(typeof smaEma.latestEma).toBe('number');

    const bb = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'chart_compute_bollinger_bands',
        args: { candles: SAMPLE_CANDLES, period: 3, stdDevMult: 2 }
      })
    );
    expect((bb.bands as unknown[]).length).toBe(SAMPLE_CANDLES.length);

    const rsi = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'chart_compute_rsi',
        args: { candles: SAMPLE_CANDLES, period: 3 }
      })
    );
    expect(typeof rsi.latest).toBe('number');
    expect(['OVERBOUGHT', 'OVERSOLD', 'NEUTRAL']).toContain(rsi.regime);

    const macd = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'chart_compute_macd',
        args: { candles: SAMPLE_CANDLES, fastPeriod: 2, slowPeriod: 4, signalPeriod: 2 }
      })
    );
    expect((macd.macd as unknown[]).length).toBe(SAMPLE_CANDLES.length);

    const vwap = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'chart_compute_vwap',
        args: { candles: SAMPLE_CANDLES }
      })
    );
    expect(typeof vwap.latestVwap).toBe('number');

    const ha = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'chart_convert_heikin_ashi',
        args: { candles: SAMPLE_CANDLES }
      })
    );
    expect(ha.count).toBe(SAMPLE_CANDLES.length);
  });

  it('executes drawing ratio annotations, pattern transition adapter, batch audit & TMV calculator', async () => {
    const ratios = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'drawing_compute_ratio_annotations',
        args: {
          kind: 'ELLIOTT_IMPULSE',
          points: [
            { candleIndex: 0, price: 100 },
            { candleIndex: 10, price: 130 },
            { candleIndex: 18, price: 112 },
            { candleIndex: 35, price: 160 }
          ]
        }
      })
    );
    expect(Array.isArray(ratios.annotations)).toBe(true);

    const adapted = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'drawing_adapt_pattern_transition',
        args: {
          fromPattern: 'IDEAL_CYCLE',
          toPattern: 'TERMINAL',
          parentRole: 'ROOT',
          vertices: [
            { label: '0', price: 100, timestamp: 1_700_000_000_000, candleIndex: 0, isConfirmed: true },
            { label: '1', price: 130, timestamp: 1_700_086_400_000, candleIndex: 10, isConfirmed: true },
            { label: '2', price: 112, timestamp: 1_700_172_800_000, candleIndex: 20, isConfirmed: true },
            { label: '3', price: 160, timestamp: 1_700_259_200_000, candleIndex: 35, isConfirmed: true }
          ]
        }
      })
    );
    expect(Array.isArray(adapted.adaptedVertices)).toBe(true);
    expect(Array.isArray(adapted.expectedLabels)).toBe(true);

    const batchAudit = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'scenario_audit_batch_invalidity',
        args: {
          parentRole: 'ROOT',
          parentWaveLabel: '',
          scenarios: [
            {
              id: 'sc_valid',
              patternType: 'IDEAL_CYCLE',
              direction: 'BULLISH',
              vertices: [
                { label: '0', price: 100, timestamp: 1_700_000_000_000, candleIndex: 0, isConfirmed: true },
                { label: '1', price: 120, timestamp: 1_700_086_400_000, candleIndex: 10, isConfirmed: true },
                { label: '2', price: 108, timestamp: 1_700_172_800_000, candleIndex: 20, isConfirmed: true },
                { label: '3', price: 150, timestamp: 1_700_259_200_000, candleIndex: 35, isConfirmed: true }
              ]
            },
            {
              id: 'sc_invalid_w2',
              patternType: 'IDEAL_CYCLE',
              direction: 'BULLISH',
              vertices: [
                { label: '0', price: 100, timestamp: 1_700_000_000_000, candleIndex: 0, isConfirmed: true },
                { label: '1', price: 120, timestamp: 1_700_086_400_000, candleIndex: 10, isConfirmed: true },
                { label: '2', price: 90, timestamp: 1_700_172_800_000, candleIndex: 20, isConfirmed: true },
                { label: '3', price: 140, timestamp: 1_700_259_200_000, candleIndex: 35, isConfirmed: true }
              ]
            }
          ]
        }
      })
    );
    expect(batchAudit).toBeDefined();
    expect(typeof batchAudit).toBe('object');

    const tmv = parseToolOutput(
      await executeMcpAction({
        kind: 'tool',
        name: 'extension_tmv_quick_calculator',
        args: { wave0Price: 100, wave1Price: 150, wave2Price: 120, direction: 'BULLISH' }
      })
    );
    expect(tmv.tmv).toBeDefined();
  });
});

describe('New MCP Resources (5) & New Skills / Prompts (6)', () => {
  it('reads all 5 newly added Elliott reference & Audit workspace resources', async () => {
    const newUris = [
      'fei://rules/tolerance-layer',
      'fei://reference/extension-tmv',
      'fei://reference/drawing-tools',
      'fei://reference/angle-and-confluence',
      'fei://docs/audit-workspace-guide'
    ];
    for (const uri of newUris) {
      const res = (await executeMcpAction({ kind: 'resource', name: uri })) as {
        contents: Array<{ text: string; mimeType?: string }>;
      };
      expect(res.contents.length).toBeGreaterThanOrEqual(1);
      const parsed = JSON.parse(res.contents[0].text);
      expect(parsed).toBeDefined();
    }
  });

  it('renders all 6 newly added MCP skills/prompts cleanly', async () => {
    const newSkills: Array<{ name: string; args: Record<string, string> }> = [
      { name: 'skill_tolerance_boundary_audit', args: { assetId: 'BTCUSDT' } },
      { name: 'skill_pattern_conversion_wizard', args: { fromPattern: 'IDEAL_CYCLE', toPattern: 'TERMINAL' } },
      { name: 'skill_tmv_extension_forecast', args: { assetId: 'BTCUSDT', direction: 'BULLISH' } },
      { name: 'skill_batch_scenario_cleanup', args: { assetId: 'BTCUSDT' } },
      { name: 'skill_indicator_confluence_scan', args: { assetId: 'BTCUSDT', timeframe: '1D' } },
      { name: 'skill_heikin_ashi_trend_filter', args: { assetId: 'ETHUSDT', timeframe: '4H' } }
    ];
    for (const sk of newSkills) {
      const res = (await executeMcpAction({ kind: 'prompt', name: sk.name, args: sk.args })) as {
        messages: Array<{ role: string; content: { text: string } }>;
      };
      expect(res.messages.length).toBeGreaterThanOrEqual(1);
      expect(res.messages[0].content.text.trim().length).toBeGreaterThan(20);
    }
  });
});

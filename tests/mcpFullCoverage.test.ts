import { describe, it, expect, beforeEach } from 'vitest';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_PROTOCOL_META,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG,
  buildMcpClientConfigs
} from '../src/mcp/catalog';
import { executeMcpAction, withMcpClient } from '../src/mcp/server/bridge';
import {
  APP_COLOR_MODE_STORAGE_KEY,
  applyColorModeToDocument,
  loadSavedAppColorMode
} from '../src/components/AppThemeContext';
import fs from 'node:fs';
import path from 'node:path';

function parseToolJson(result: Awaited<ReturnType<typeof executeMcpAction>>): Record<string, unknown> {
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

describe('FEI MCP Full-Coverage Protocol Compliance & Registry Parity', () => {
  it('registers all 62 tools, 18 resources/templates, and 18 skills/prompts with 100% catalog parity', async () => {
    expect(MCP_TOOLS_CATALOG).toHaveLength(62);
    expect(MCP_RESOURCES_CATALOG).toHaveLength(18);
    expect(MCP_PROMPTS_SKILLS_CATALOG).toHaveLength(18);

    await withMcpClient(async client => {
      const [toolsRes, resourcesRes, templatesRes, promptsRes] = await Promise.all([
        client.listTools(),
        client.listResources(),
        client.listResourceTemplates(),
        client.listPrompts()
      ]);

      const registeredToolNames = toolsRes.tools.map(t => t.name).sort();
      const catalogToolNames = MCP_TOOLS_CATALOG.map(t => t.name).sort();
      expect(registeredToolNames).toEqual(catalogToolNames);

      // Every tool exposes an explicit JSON schema object and description
      for (const tool of toolsRes.tools) {
        expect(tool.inputSchema).toBeDefined();
        expect(tool.inputSchema.type).toBe('object');
        expect((tool.description || '').trim().length).toBeGreaterThan(10);
      }

      const staticUris = resourcesRes.resources.map(r => r.uri);
      const templateUris = templatesRes.resourceTemplates.map(t => t.uriTemplate);
      const catalogStatic = MCP_RESOURCES_CATALOG.filter(r => !r.isTemplate).map(r => r.uri);
      const catalogTempl = MCP_RESOURCES_CATALOG.filter(r => r.isTemplate).map(r => r.uri);

      for (const uri of catalogStatic) {
        expect(staticUris).toContain(uri);
      }
      for (const tmpl of catalogTempl) {
        expect(templateUris).toContain(tmpl);
      }

      const promptNames = promptsRes.prompts.map(p => p.name).sort();
      const catalogPromptNames = MCP_PROMPTS_SKILLS_CATALOG.map(p => p.name).sort();
      expect(promptNames).toEqual(catalogPromptNames);
    });
  });

  it('builds valid Streamable HTTP and Stdio MCP client configurations', () => {
    const cfgs = buildMcpClientConfigs('https://fei.example.com');
    expect(cfgs.streamableHttp.mcpServers['fractal-elliott-intelligence'].url).toBe(
      'https://fei.example.com/mcp'
    );
    expect(cfgs.streamableHttp.mcpServers['fractal-elliott-intelligence'].transport).toBe(
      'streamable-http'
    );
    expect(cfgs.stdioCli.mcpServers['fractal-elliott-intelligence'].command).toBe('npm');
    expect(MCP_PROTOCOL_META.workflowInvariant).toContain('Step 1');
    expect(MCP_PROTOCOL_META.workflowInvariant).toContain('Step 2');
    expect(MCP_PROTOCOL_META.workflowInvariant).toContain('Step 3');
  });
});

describe('FEI MCP Live Tool, Resource & Skill Execution Across All Domains', () => {
  it('executes granular market, tolerance, and rules tools accurately', async () => {
    const presetsOut = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'market_list_presets',
        args: { marketType: 'CRYPTO' }
      })
    );
    expect(Array.isArray(presetsOut.assets)).toBe(true);
    expect((presetsOut.assets as unknown[]).length).toBeGreaterThanOrEqual(1);

    const allPresetsOut = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'market_list_presets',
        args: {}
      })
    );
    expect((allPresetsOut.assets as unknown[]).length).toBeGreaterThanOrEqual(2);

    const tolPass = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'tolerance_evaluate_cardinal_rules',
        args: { len1: 100, retrace2: 61.8, len3: 161.8, len5: 100, p1: 120, p4: 135, isBullish: true }
      })
    );
    expect((tolPass.wave2Rule1 as { passed: boolean }).passed).toBe(true);
    expect((tolPass.wave3Rule2 as { isWave3Shortest: boolean }).isWave3Shortest).toBe(false);
    expect((tolPass.wave4Rule3 as { passedIdealCycle: boolean }).passedIdealCycle).toBe(true);

    const flatOut = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'pattern_flat_analyze',
        args: { mode: 'GRANULAR_SUITE', analystAdoptionPct: 45, stopClusterDensity: 'HIGH' }
      })
    );
    expect(flatOut.evaluateCorrectionEvolution).toBeDefined();
    expect(flatOut.evaluateFlatCountingPriority).toBeDefined();
    expect(flatOut.evaluateWave4FlatKnotUntangler).toBeDefined();
  });

  it('executes Wizard Step 1 -> Step 2 -> Step 3 E2E workflow in exact order + separate Audit tool', async () => {
    const step1 = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'e2e_wizard_step1_setup',
        args: { assetId: 'BTCUSDT', marketType: 'CRYPTO', direction: 'BULLISH', useLiveMarket: false }
      })
    );
    expect(step1.workflowSequence).toEqual([
      'STEP_1_BOUNDARIES_AND_BOTTOM',
      'STEP_2_HIGHER_TF_SCENARIOS',
      'STEP_3_LOWER_TF_FRACTAL_TREE'
    ]);
    expect(step1.nextStep).toBe('STEP_2_HIGHER_TF_SCENARIOS');
    const absBottom = step1.absoluteBottom as { candleIndex: number | null; price: number | null };
    expect(typeof absBottom.candleIndex).toBe('number');
    expect(typeof step1.recommendedStartTf).toBe('string');

    const step2 = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'e2e_wizard_step2_macro_discovery',
        args: {
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          highestTimeframe: String(step1.recommendedStartTf || '1W'),
          direction: 'BULLISH',
          useLiveMarket: false
        }
      })
    );
    expect(step2.step2InitialView).toBe('LIST');
    expect(step2.nextStep).toBe('STEP_3_LOWER_TF_FRACTAL_TREE');
    const macroScenarios = step2.macroScenarios as Array<{ id: string }>;
    expect(Array.isArray(macroScenarios)).toBe(true);
    expect(macroScenarios.length).toBeGreaterThanOrEqual(1);

    const step3 = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'e2e_wizard_step3_fractal_tree',
        args: {
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          macroScenarios: macroScenarios.slice(0, 2),
          activeMacroScenarioId: macroScenarios[0].id,
          confirmedLowestTF: '4H',
          useLiveMarket: false
        }
      })
    );
    expect(step3.step3InitialView).toBe('SCENARIOS');
    expect(step3.confirmedLowestTF).toBe('4H');
    expect(step3.forest).toBeDefined();

    // Independent optional Audit & Repair workflow ("ممیزی")
    const auditOut = parseToolJson(
      await executeMcpAction({
        kind: 'tool',
        name: 'e2e_evaluate_and_repair_changes',
        args: {
          scenario: macroScenarios[0],
          assetId: 'BTCUSDT',
          marketType: 'CRYPTO',
          applySafeRepairs: true,
          useLiveMarket: false
        }
      })
    );
    expect(auditOut.auditScope).toBe('SEPARATE_OPTIONAL_AUDIT_WORKSPACE');
    expect(auditOut.pipelineAudit).toBeDefined();
    expect(typeof auditOut.validityScore).toBe('number');
  });

  it('reads static and templated MCP resources and renders Wizard/Audit skills cleanly', async () => {
    const manifestRes = (await executeMcpAction({
      kind: 'resource',
      name: 'fei://registry/manifest'
    })) as { contents: Array<{ text: string; mimeType?: string }> };
    const manifestJson = JSON.parse(manifestRes.contents[0].text);
    expect(manifestJson.counts.tools).toBe(62);
    expect(manifestJson.counts.resources).toBe(18);
    expect(manifestJson.counts.promptsAndSkills).toBe(18);

    const sessionDocRes = (await executeMcpAction({
      kind: 'resource',
      name: 'fei://docs/sessions/09'
    })) as { contents: Array<{ text: string }> };
    expect(sessionDocRes.contents[0].text).toContain('09');

    const promptRes = (await executeMcpAction({
      kind: 'prompt',
      name: 'skill_full_top_down_analysis',
      args: { assetId: 'BTCUSDT', direction: 'BULLISH' }
    })) as { messages: Array<{ role: string; content: { text: string } }> };
    const promptBody = promptRes.messages[0].content.text;
    expect(promptBody).toContain('e2e_wizard_step1_setup');
    expect(promptBody).toContain('e2e_wizard_step2_macro_discovery');
    expect(promptBody).toContain('e2e_wizard_step3_fractal_tree');
    expect(promptBody).toContain('Do NOT insert Audit');
  });
});

describe('Architectural Regressions: Global Light/Dark Theme & Restored Step Flow', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const classSet = new Set<string>(['dark']);
    (globalThis as unknown as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k)
      }
    };
    (globalThis as unknown as { document?: unknown }).document = {
      documentElement: {
        dataset: {} as Record<string, string>,
        style: { colorScheme: 'dark' },
        classList: {
          add: (cls: string) => classSet.add(cls),
          remove: (cls: string) => classSet.delete(cls),
          toggle: (cls: string, force?: boolean) => {
            if (force) classSet.add(cls);
            else classSet.delete(cls);
          },
          contains: (cls: string) => classSet.has(cls)
        }
      }
    };
  });

  it('switches global Light and Dark theme modes across documentElement and localStorage', () => {
    expect(loadSavedAppColorMode()).toBe('dark');
    window.localStorage.setItem(APP_COLOR_MODE_STORAGE_KEY, 'light');
    applyColorModeToDocument('light');
    expect(loadSavedAppColorMode()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');

    window.localStorage.setItem(APP_COLOR_MODE_STORAGE_KEY, 'dark');
    applyColorModeToDocument('dark');
    expect(loadSavedAppColorMode()).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('light')).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('keeps DockableWorkspacePanel free of dock-only panelTheme props and preserves Wizard 1->2->3 step sequence', () => {
    const dockCode = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/DockableWorkspacePanel.tsx'),
      'utf8'
    );
    expect(dockCode).not.toContain('GLASSMORPHISM');
    expect(dockCode).not.toContain('DARK_OBSIDIAN');
    expect(dockCode).not.toContain('MIDNIGHT_BLUE');
    expect(dockCode).not.toContain('data-panel-theme');

    const wizardCode = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/WizardWorkspace.tsx'),
      'utf8'
    );
    expect(wizardCode).not.toContain('onOpenSidebarAudit');
    expect(wizardCode).not.toContain('openAuditNonce');
    // Step 1 -> Step 2 -> Step 3 sequence preserved
    expect(wizardCode).toContain('WizardStep1Timeframes');
    expect(wizardCode).toContain('WizardStep2Scenarios');
    expect(wizardCode).toContain('WizardStep3DrillDown');
  });
});

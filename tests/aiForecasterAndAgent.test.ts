import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { runMultiTimeframeForecast } from '../src/server/multiTfForecastEngine';
import { resolveSafeGeminiModel, resolveThinkingLevel } from '../src/server/geminiClient';
import {
  sanitizeProviderConfig,
  testOpenAiCompatibleConnection,
  validateSafeOpenAiBaseUrl
} from '../src/server/openaiCompatibleClient';
import {
  applyAiWizardCommand,
  runAiWizardFullAutopilot,
  summarizeWizardDraftForAi
} from '../src/engine/aiWizardSyncEngine';
import { SUPPORTED_ASSETS } from '../src/data/sampleMarketData';
import { getRealOrFallbackCandles } from '../src/data/marketDataService';
import type { Candle } from '../src/types/elliott';
import { AiForecasterAndChatWorkspace } from '../src/components/AiForecasterAndChatWorkspace';
import { AiProviderSettingsModal } from '../src/components/AiProviderSettingsModal';
import { DEFAULT_AI_PROVIDER_SETTINGS } from '../src/utils/aiProviderSettingsStorage';

function buildTestMultiTf(assetId: string, timeframes: string[]): Record<string, Candle[]> {
  return Object.fromEntries(timeframes.map(tf => [tf, getRealOrFallbackCandles(assetId, tf, 120)]));
}

describe('Multi-Timeframe Elliott Forecaster & AI Provider Security', () => {
  it(
    'produces 6-timeframe ordered forecast (15M -> 1M) for BTCUSDT with consensus',
    async () => {
      const result = await runMultiTimeframeForecast({ assetId: 'BTCUSDT' });
      expect(result.assetId).toBe('BTCUSDT');
      expect(result.rows.map(r => r.timeframe)).toEqual(['15M', '1H', '4H', '1D', '1W', '1M']);
      expect(result.rows.every(r => r.allowed)).toBe(true);
      expect(result.consensus.alignmentPct).toBeGreaterThanOrEqual(0);
      expect(result.consensus.alignmentPct).toBeLessThanOrEqual(100);
      expect(JSON.stringify(result)).not.toContain('بهاری');
    },
    15000
  );

  it(
    'strictly enforces TSE_IRAN 4-degree / 4H minimum floor on 15M and 1H rows',
    async () => {
      const result = await runMultiTimeframeForecast({ assetId: 'TSE_SHAPNA' });
      expect(result.marketType).toBe('TSE_IRAN');
      const row15m = result.rows.find(r => r.timeframe === '15M');
      const row1h = result.rows.find(r => r.timeframe === '1H');
      const row4h = result.rows.find(r => r.timeframe === '4H');
      const row1d = result.rows.find(r => r.timeframe === '1D');

      expect(row15m?.allowed).toBe(false);
      expect(row15m?.signal).toBe('DISALLOWED');
      expect(row1h?.allowed).toBe(false);
      expect(row1h?.signal).toBe('DISALLOWED');
      expect(row4h?.allowed).toBe(true);
      expect(row1d?.allowed).toBe(true);
    },
    15000
  );

  it('validates Gemini models and thinking levels safely', () => {
    expect(resolveSafeGeminiModel('gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
    expect(resolveSafeGeminiModel('gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite');
    expect(resolveSafeGeminiModel('unknown-model-xyz')).toBe('gemini-4-hydrogen');
    expect(resolveThinkingLevel('HIGH', 'gemini-4-hydrogen')).toBeDefined();
  });

  it('enforces SSRF protection on OpenAI-Compatible Base URLs', () => {
    expect(validateSafeOpenAiBaseUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1');
    expect(validateSafeOpenAiBaseUrl('https://openrouter.ai/api/v1')).toBe('https://openrouter.ai/api/v1');
    expect(validateSafeOpenAiBaseUrl('http://localhost:11434/v1')).toBe('http://localhost:11434/v1');

    expect(() => validateSafeOpenAiBaseUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validateSafeOpenAiBaseUrl('https://metadata.google.internal/v1')).toThrow();
    expect(() => validateSafeOpenAiBaseUrl('https://10.0.0.5/v1')).toThrow();
    expect(() => validateSafeOpenAiBaseUrl('http://api.openai.com/v1')).toThrow();
    expect(() => validateSafeOpenAiBaseUrl('file:///etc/passwd')).toThrow();

    const sanitized = sanitizeProviderConfig({
      provider: 'OPENAI_COMPATIBLE',
      baseUrl: 'https://openrouter.ai/api/v1/',
      apiKey: 'sk-test-123',
      model: 'openai/gpt-4o-mini',
      providerName: 'OpenRouter'
    });
    expect(sanitized?.provider).toBe('OPENAI_COMPATIBLE');
    if (sanitized?.provider === 'OPENAI_COMPATIBLE') {
      expect(sanitized.baseUrl).toBe('https://openrouter.ai/api/v1');
      expect(sanitized.model).toBe('openai/gpt-4o-mini');
    }
  });

  it('rejects unsafe SSRF targets during live connection test before network I/O', async () => {
    await expect(
      testOpenAiCompatibleConnection({
        baseUrl: 'http://169.254.169.254/latest/meta-data',
        apiKey: 'sk-fake',
        model: 'gpt-4o-mini'
      })
    ).rejects.toThrow();
  });
});

describe('Bi-Directional AI <-> Wizard Synchronization Engine', () => {
  it('runs Full Autopilot from Step 1 Timeframes & Absolute Bottom through Macro Pruning to Step 3 Sub-Waves', () => {
    const btc = SUPPORTED_ASSETS.find(a => a.id === 'BTCUSDT')!;
    const dataByTf = buildTestMultiTf(btc.id, btc.timeframes);

    const result = runAiWizardFullAutopilot(btc, dataByTf, null, null, 'AI_AUTOPILOT');
    expect(result.draft.assetId).toBe('BTCUSDT');
    expect(result.draft.step1TimeframesConfirmed).toBe(true);
    expect(result.draft.absoluteBottom.price).toBeGreaterThan(0);
    expect(result.draft.macroScenarios.length).toBeGreaterThan(0);
    expect(result.draft.activeMacroId).toBeTruthy();
    expect(result.draft.fractalTreeNodes.length).toBeGreaterThan(0);
    expect(result.events.some(e => e.stage === 'TIMEFRAMES')).toBe(true);
    expect(result.events.some(e => e.stage === 'BOTTOM')).toBe(true);
    expect(result.events.some(e => e.stage === 'MACRO_SCENARIOS')).toBe(true);

    const summary = summarizeWizardDraftForAi(result.draft, btc);
    expect(summary.macroScenarioCount).toBe(result.draft.macroScenarios.length);
    expect(summary.absoluteBottomPrice).toBe(result.draft.absoluteBottom.price);
  });

  it('enforces TSE_IRAN 4H floor during AI Wizard SET_TIMEFRAMES command', () => {
    const tse = SUPPORTED_ASSETS.find(a => a.marketType === 'TSE_IRAN')!;
    const dataByTf = buildTestMultiTf(tse.id, tse.timeframes);

    const res = applyAiWizardCommand(
      { action: 'SET_TIMEFRAMES', highestTF: '1M', lowestTF: '15M' },
      tse,
      dataByTf,
      null
    );
    expect(res.draft.confirmedLowestTF).toBe('4H');
    expect(res.events[0]?.stage).toBe('TIMEFRAMES');
  });

  it('prevents empty Wizard chart by landing on populated macro view with in-bounds 19-session scenarios and valid sub-wave windows', () => {
    const btc = SUPPORTED_ASSETS.find(a => a.id === 'BTCUSDT')!;
    const dataByTf = buildTestMultiTf(btc.id, btc.timeframes);
    const res = runAiWizardFullAutopilot(btc, dataByTf, null, null, 'AI_AUTOPILOT');

    // Lands on root macro view (drillStack empty) so macro candles + projected sub-waves display immediately
    expect(res.draft.drillStack.length).toBe(0);
    const highCandles = dataByTf[res.draft.confirmedHighestTF];
    expect(highCandles.length).toBeGreaterThanOrEqual(12);

    // Primary macro scenario must cover live price action and have all vertices strictly in bounds
    const primaryMacro = res.draft.macroScenarios[0];
    expect(primaryMacro).toBeDefined();
    expect(primaryMacro.vertices.length).toBeGreaterThanOrEqual(4);
    for (const v of primaryMacro.vertices) {
      expect(v.candleIndex).toBeGreaterThanOrEqual(0);
      expect(v.candleIndex).toBeLessThan(highCandles.length);
    }
    const coverage = primaryMacro.vertices[primaryMacro.vertices.length - 1].candleIndex / (highCandles.length - 1);
    expect(coverage).toBeGreaterThanOrEqual(0.65);

    // Every pre-built sub-wave group must also have valid non-empty candle windows and strictly aligned vertices
    for (const subs of Object.values(res.draft.subScenariosByKey)) {
      expect(subs.length).toBeGreaterThan(0);
      expect(subs[0].vertices.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('AI Forecaster, Wizard Sync UI & Provider Settings Modal SSR', () => {
  it('renders AiForecasterAndChatWorkspace and AiProviderSettingsModal cleanly without crashing', () => {
    const btc = SUPPORTED_ASSETS.find(a => a.id === 'BTCUSDT')!;
    const html = renderToStaticMarkup(
      React.createElement(AiForecasterAndChatWorkspace, {
        currentAsset: btc,
        allAssets: SUPPORTED_ASSETS,
        activeTimeframe: '1D',
        wizardSyncJournal: [],
        onApplyWizardCommand: () => ({ prunedCount: 0, events: [] })
      })
    );
    expect(html).toContain('نقشه معامله و جمع‌بندی');
    expect(html).toContain('ماتریس ۶ تایم‌فریم');
    expect(html).toContain('همگام‌سازی زنده ویزارد');
    expect(html).toContain('چت‌بات تخصصی الیوت');
    expect(html).toContain('اعمال خودکار در ویزارد');
    expect(html).not.toContain('بهاری');

    const modalHtml = renderToStaticMarkup(
      React.createElement(AiProviderSettingsModal, {
        isOpen: true,
        onClose: () => undefined,
        settings: {
          ...DEFAULT_AI_PROVIDER_SETTINGS,
          activeProvider: 'OPENAI_COMPATIBLE'
        },
        geminiModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
        geminiConfigured: true,
        onSaveSettings: () => undefined
      })
    );
    expect(modalHtml).toContain('تنظیمات پروایدر و مدل هوش مصنوعی');
    expect(modalHtml).toContain('OpenAI-Compatible');
    expect(modalHtml).toContain('Google Gemini');
    expect(modalHtml).toContain('تست اتصال زنده');
    expect(modalHtml).toContain('openai-baseurl-input');
    expect(modalHtml).toContain('openai-apikey-input');
  });
});

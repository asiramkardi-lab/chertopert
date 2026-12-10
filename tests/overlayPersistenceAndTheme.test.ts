import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildScopedScenarioIdKey,
  clearScenarioOverlayFlagsStore,
  hydrateOverlayFlagsMapForScenarios,
  loadScenarioOverlayFlagsStore,
  migrateOverlayFlagsAcrossScenarioRefresh,
  OVERLAY_FLAGS_STORAGE_KEY,
  persistScenarioOverlayFlags,
  resolveScenarioOverlayFlags
} from '../src/engine/draftStorage';
import {
  CHART_THEME_PRESETS,
  DEFAULT_CHART_THEME,
  getPresetTheme,
  hexToRgba,
  loadChartTheme,
  normalizeChartTheme,
  resetChartTheme,
  saveChartTheme
} from '../src/engine/chartTheme';
import { RulesEngine, generateWaveConfirmationReport } from '../src/engine/rulesEngine';
import { generateRealisticCandles } from '../src/data/sampleMarketData';
import { DEFAULT_SCENARIO_OVERLAY_FLAGS, PatternFamily, WaveScenario, WaveVertex } from '../src/types/elliott';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    }
  };
  (globalThis as unknown as { window?: { localStorage: typeof mockLocalStorage } }).window = {
    localStorage: mockLocalStorage as unknown as Storage
  };
  return store;
}

function makeMinimalScenario(
  id: string,
  patternType: PatternFamily,
  verts: Array<{ label: string; idx: number; price: number }>,
  timeframe = '1D'
): WaveScenario {
  const vertices: WaveVertex[] = verts.map(v => ({
    label: v.label,
    candleIndex: v.idx,
    price: v.price,
    timestamp: 1735689600 + v.idx * 86400,
    isConfirmed: true
  }));
  const direction = vertices[vertices.length - 1].price >= vertices[0].price ? 'BULLISH' : 'BEARISH';
  return {
    id,
    name: `Scenario ${id}`,
    color: '#38bdf8',
    isPrimary: true,
    isLocked: false,
    isSelectedForTree: true,
    isDiscarded: false,
    patternType,
    degree: 'PRIMARY',
    direction,
    vertices,
    currentWave: vertices[vertices.length - 1].label,
    completionPercentage: 100,
    validityScore: 85,
    idealnessScore: 80,
    confidenceScore: 82,
    invalidationPrice: vertices[0].price,
    targets: [],
    rulesResults: [],
    source: 'AI',
    timeframe
  };
}

describe('ScenarioChartOverlayFlags persistence & strict per-scenario/per-scope isolation', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('defaults unseen scenarios to all-false flags', () => {
    const map = hydrateOverlayFlagsMapForScenarios([], 'STUDIO::BTC::1D');
    expect(resolveScenarioOverlayFlags(map, 'STUDIO::BTC::1D', 'unknown_sc')).toEqual(DEFAULT_SCENARIO_OVERLAY_FLAGS);
  });

  it('persists toggles separately per scenario and strictly isolates identical IDs across scopes', () => {
    const sc1 = makeMinimalScenario('sc_1', 'IMPULSE', [
      { label: '0', idx: 0, price: 100 },
      { label: '1', idx: 10, price: 130 },
      { label: '2', idx: 16, price: 114 },
      { label: '3', idx: 30, price: 175 },
      { label: '4', idx: 38, price: 156 },
      { label: '5', idx: 48, price: 198 }
    ]);
    const sc2 = makeMinimalScenario('sc_2', 'ZIGZAG', [
      { label: '0', idx: 0, price: 198 },
      { label: 'A', idx: 12, price: 160 },
      { label: 'B', idx: 20, price: 178 },
      { label: 'C', idx: 34, price: 132 }
    ]);

    const btcScope = 'STUDIO::BTCUSDT::1D';
    const ethScope = 'STUDIO::ETHUSDT::1D';

    persistScenarioOverlayFlags(
      'sc_1',
      { ...DEFAULT_SCENARIO_OVERLAY_FLAGS, prz: true, targets: true, fibTimeZones: true },
      [sc1, sc2],
      btcScope
    );

    const hydratedBtc = hydrateOverlayFlagsMapForScenarios([sc1, sc2], btcScope);
    expect(resolveScenarioOverlayFlags(hydratedBtc, btcScope, 'sc_1')).toEqual({
      ...DEFAULT_SCENARIO_OVERLAY_FLAGS,
      prz: true,
      targets: true,
      fibTimeZones: true
    });
    // sc_2 in same scope remains completely off
    expect(resolveScenarioOverlayFlags(hydratedBtc, btcScope, 'sc_2')).toEqual(DEFAULT_SCENARIO_OVERLAY_FLAGS);

    // Identical ID 'sc_1' in another asset scope must NOT inherit BTC's flags
    const hydratedEth = hydrateOverlayFlagsMapForScenarios([sc1, sc2], ethScope);
    expect(resolveScenarioOverlayFlags(hydratedEth, ethScope, 'sc_1')).toEqual(DEFAULT_SCENARIO_OVERLAY_FLAGS);
  });

  it('ignores legacy unscoped v1 localStorage keys so stale flags never bleed across scopes', () => {
    window.localStorage.setItem(
      OVERLAY_FLAGS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        byId: { sc_1: { prz: true, tmv: true, fibLayers: true, targets: true, expectedPath: true, patternGuides: true } },
        bySignature: {}
      })
    );
    const store = loadScenarioOverlayFlagsStore();
    expect(store.version).toBe(2);
    expect(Object.keys(store.byId)).toHaveLength(0);
  });

  it('migrates per-scenario overlay flags across candle/ID refresh via structural signature within the same scope', () => {
    const oldSc = makeMinimalScenario('old_gen_1', 'IMPULSE', [
      { label: '0', idx: 0, price: 100 },
      { label: '1', idx: 10, price: 130 },
      { label: '2', idx: 16, price: 114 },
      { label: '3', idx: 30, price: 175 },
      { label: '4', idx: 38, price: 156 },
      { label: '5', idx: 48, price: 198 }
    ]);
    const regeneratedSc = makeMinimalScenario('new_gen_99', 'IMPULSE', [
      { label: '0', idx: 0, price: 100 },
      { label: '1', idx: 10, price: 130 },
      { label: '2', idx: 16, price: 114 },
      { label: '3', idx: 30, price: 175 },
      { label: '4', idx: 38, price: 156 },
      { label: '5', idx: 48, price: 198 }
    ]);
    const scopeKey = 'WIZARD::BTCUSDT::1W::ROOT';
    const prevMap = {
      [buildScopedScenarioIdKey(scopeKey, oldSc.id)]: {
        ...DEFAULT_SCENARIO_OVERLAY_FLAGS,
        tmv: true,
        fibLayers: true
      }
    };

    const migrated = migrateOverlayFlagsAcrossScenarioRefresh([oldSc], [regeneratedSc], prevMap, scopeKey);
    expect(resolveScenarioOverlayFlags(migrated, scopeKey, regeneratedSc.id)).toEqual({
      ...DEFAULT_SCENARIO_OVERLAY_FLAGS,
      tmv: true,
      fibLayers: true
    });

    clearScenarioOverlayFlagsStore('WIZARD::BTCUSDT::');
    const afterClear = hydrateOverlayFlagsMapForScenarios([regeneratedSc], scopeKey);
    expect(resolveScenarioOverlayFlags(afterClear, scopeKey, regeneratedSc.id)).toEqual(DEFAULT_SCENARIO_OVERLAY_FLAGS);
  });
});

describe('ChartStudio Graphical Theme Manager', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('provides 4 valid presets and persists custom theme slices cleanly', () => {
    expect(CHART_THEME_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(loadChartTheme()).toEqual(DEFAULT_CHART_THEME);

    const waveFocus = getPresetTheme('wave-focus');
    waveFocus.presetId = 'custom';
    waveFocus.priceAction.candleOpacity = 0.4;
    waveFocus.elliottWaves.motiveColor = '#ff00ff';
    waveFocus.analyticalLayers.layerOpacity = 0.55;

    expect(saveChartTheme(waveFocus)).toBe(true);
    const loaded = loadChartTheme();
    expect(loaded.presetId).toBe('custom');
    expect(loaded.priceAction.candleOpacity).toBe(0.4);
    expect(loaded.elliottWaves.motiveColor).toBe('#ff00ff');
    expect(loaded.analyticalLayers.layerOpacity).toBe(0.55);

    const reset = resetChartTheme();
    expect(reset).toEqual(DEFAULT_CHART_THEME);
    expect(loadChartTheme()).toEqual(DEFAULT_CHART_THEME);
  });

  it('sanitizes malformed hex/opacity values and converts hex colors to rgba', () => {
    const normalized = normalizeChartTheme({
      presetId: 'unknown',
      priceAction: { bullCandleColor: 'not-a-color', candleOpacity: 99 },
      elliottWaves: { strokeWidthOffset: -10 }
    });
    expect(normalized.presetId).toBe('minimal-dark');
    expect(normalized.priceAction.bullCandleColor).toBe(DEFAULT_CHART_THEME.priceAction.bullCandleColor);
    expect(normalized.priceAction.candleOpacity).toBe(1);
    expect(normalized.elliottWaves.strokeWidthOffset).toBe(-0.5);
    expect(hexToRgba('#10b981', 0.5)).toBe('rgba(16, 185, 129, 0.5)');
  });
});

describe('Per-Scenario Independent Wave Confirmation Reports', () => {
  it('generates separate scenario-specific confirmation reports for each scenario on the same market dataset', () => {
    const candles = generateRealisticCandles('BTCUSDT', '1D', 90);
    const candidates = RulesEngine.generateCandidateScenarios(candles, '1D', 'PRIMARY', 0, 'ROOT');
    expect(candidates.length).toBeGreaterThanOrEqual(2);

    const first = candidates[0];
    const second = candidates.find(c => c.id !== first.id && c.patternType !== first.patternType) || candidates[1];

    const reportA = generateWaveConfirmationReport(first, { candles, timeframe: '1D' });
    const reportB = generateWaveConfirmationReport(second, { candles, timeframe: '1D' });

    expect(reportA.scenarioId).toBe(first.id);
    expect(reportB.scenarioId).toBe(second.id);
    expect(reportA.scenarioId).not.toBe(reportB.scenarioId);
  });
});

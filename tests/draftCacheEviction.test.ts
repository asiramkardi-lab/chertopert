import { describe, expect, it } from 'vitest';
import {
  DRAFT_MAX_AGE_MS,
  evictStaleDrafts,
  FeiAutoSaveDraft,
  makeStudioKey,
  StudioDraftPayload,
  WizardAssetDraftPayload
} from '../src/engine/draftStorage';

function makeStudioPayload(assetId: string, tf: string, lastAccessedAt: number): StudioDraftPayload {
  return {
    assetId,
    timeframe: tf,
    scenarios: [],
    activeScenarioId: '',
    drillStack: [],
    subScenariosByKey: {},
    activeSubIdByKey: {},
    lastAccessedAt
  };
}

function makeWizardPayload(assetId: string, lastAccessedAt: number): WizardAssetDraftPayload {
  return {
    assetId,
    step: 1,
    confirmedHighestTF: '1W',
    confirmedLowestTF: '1H',
    previewTF: '1D',
    isInspectingLowerWindow: false,
    absoluteBottom: { id: 'v0', label: '0', price: 100, candleIndex: 0, timestamp: 1 },
    macroScenarios: [],
    activeMacroId: '',
    overlayIds: [],
    fractalTreeNodes: [],
    activeRootNodeId: '',
    drillStack: [],
    subScenariosByKey: {},
    activeSubIdByKey: {},
    lastAccessedAt
  };
}

describe('Draft localStorage Cache Eviction', () => {
  it('evicts expired studio and wizard entries past TTL while preserving the active workspace', () => {
    const now = 1_700_000_000_000;
    const stale = now - DRAFT_MAX_AGE_MS - 60_000;
    const recent = now - 60_000;

    const draft: FeiAutoSaveDraft = {
      version: 1,
      savedAt: recent,
      appMode: 'STUDIO',
      selectedAssetId: 'BTCUSDT',
      selectedTimeframe: '1D',
      studioByAssetTf: {
        [makeStudioKey('BTCUSDT', '1D')]: makeStudioPayload('BTCUSDT', '1D', stale), // active -> must survive
        [makeStudioKey('ETHUSDT', '4H')]: makeStudioPayload('ETHUSDT', '4H', stale), // expired -> evict
        [makeStudioKey('SOLUSDT', '1D')]: makeStudioPayload('SOLUSDT', '1D', recent) // fresh -> keep
      },
      wizardByAsset: {
        BTCUSDT: makeWizardPayload('BTCUSDT', stale), // active -> must survive
        XAUUSD: makeWizardPayload('XAUUSD', stale), // expired -> evict
        EURUSD: makeWizardPayload('EURUSD', recent) // fresh -> keep
      }
    };

    const res = evictStaleDrafts(draft, now);
    expect(res.evictedStudioCount).toBe(1);
    expect(res.evictedWizardCount).toBe(1);
    expect(Object.keys(res.draft.studioByAssetTf)).toContain(makeStudioKey('BTCUSDT', '1D'));
    expect(Object.keys(res.draft.studioByAssetTf)).toContain(makeStudioKey('SOLUSDT', '1D'));
    expect(Object.keys(res.draft.studioByAssetTf)).not.toContain(makeStudioKey('ETHUSDT', '4H'));
    expect(Object.keys(res.draft.wizardByAsset)).toContain('BTCUSDT');
    expect(Object.keys(res.draft.wizardByAsset)).toContain('EURUSD');
    expect(Object.keys(res.draft.wizardByAsset)).not.toContain('XAUUSD');
  });

  it('evicts least-recently-used entries beyond the configured cap while pinning the active key', () => {
    const now = 1_700_000_000_000;
    const studioByAssetTf: Record<string, StudioDraftPayload> = {};
    for (let i = 1; i <= 9; i++) {
      const sym = `ASSET${i}`;
      studioByAssetTf[makeStudioKey(sym, '1D')] = makeStudioPayload(sym, '1D', now - (10 - i) * 1000);
    }
    // Make active key the oldest timestamp to verify pinning
    studioByAssetTf[makeStudioKey('ASSET1', '1D')].lastAccessedAt = now - 99_000;

    const draft: FeiAutoSaveDraft = {
      version: 1,
      savedAt: now,
      appMode: 'STUDIO',
      selectedAssetId: 'ASSET1',
      selectedTimeframe: '1D',
      studioByAssetTf,
      wizardByAsset: {}
    };

    const res = evictStaleDrafts(draft, now, { maxStudioEntries: 4 });
    const keys = Object.keys(res.draft.studioByAssetTf);
    expect(keys.length).toBe(4);
    expect(res.evictedStudioCount).toBe(5);
    expect(keys).toContain(makeStudioKey('ASSET1', '1D'));
    expect(keys).toContain(makeStudioKey('ASSET9', '1D'));
    expect(keys).not.toContain(makeStudioKey('ASSET2', '1D'));
  });
});

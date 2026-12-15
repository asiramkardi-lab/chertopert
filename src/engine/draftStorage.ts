/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Draft Auto-Save Storage Engine
 * Persists edited/unsaved Studio & Wizard Elliott Wave analysis in localStorage
 * so accidental page refreshes never discard user wave counts, pattern choices, or fractal trees.
 */

import {
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  DrillDownContext,
  FractalNode,
  ScenarioChartOverlayFlags,
  WaveDegree,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';

export const DRAFT_STORAGE_KEY = 'fei_studio_autosave_draft_v1';
export const OVERLAY_FLAGS_STORAGE_KEY = 'fei_scenario_overlay_flags_v1';
export const CUSTOM_ASSETS_STORAGE_KEY = 'fei_custom_market_assets_v1';

/** Cache eviction policies to keep localStorage fast on app startup. */
export const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days TTL
export const MAX_CACHED_STUDIO_ENTRIES = 6;
export const MAX_CACHED_WIZARD_ENTRIES = 6;
export const DRAFT_MAX_BYTES = 1_500_000; // ~1.5 MB serialized budget

export interface StoredMarketAssetConfig {
  id: string;
  name: string;
  symbol: string;
  marketType: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  maxAllowedDegree: number;
  descriptionFa: string;
  timeframes: string[];
}

export function loadSavedCustomAssets(): StoredMarketAssetConfig[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_ASSETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredMarketAssetConfig =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.symbol === 'string' &&
        (item.marketType === 'CRYPTO' ||
          item.marketType === 'TSE_IRAN' ||
          item.marketType === 'COMMODITY' ||
          item.marketType === 'FOREX') &&
        Array.isArray(item.timeframes)
    );
  } catch {
    return [];
  }
}

export function saveCustomAssetsList(assets: StoredMarketAssetConfig[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_ASSETS_STORAGE_KEY, JSON.stringify(assets.slice(0, 16)));
  } catch {
    // Ignore storage access errors
  }
}

export type DraftAppMode = 'WIZARD' | 'AI_ADVISOR' | 'STUDIO' | 'MCP_API' | 'DOCS';

export interface StudioDrillEntryDraft {
  key: string;
  parentScenarioId: string;
  parentScenarioName: string;
  parentTimeframe: string;
  targetTimeframe: string;
  waveLabel: string;
  role: WaveRole;
  direction: 'BULLISH' | 'BEARISH';
  degree: WaveDegree;
  startTimestamp: number;
  endTimestamp: number;
  legIndex: number;
}

export interface StudioDraftPayload {
  assetId: string;
  timeframe: string;
  scenarios: WaveScenario[];
  activeScenarioId: string;
  drillStack: StudioDrillEntryDraft[];
  subScenariosByKey: Record<string, WaveScenario[]>;
  activeSubIdByKey: Record<string, string>;
  overlayFlagsByScenarioId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
  lastAccessedAt?: number;
}

export interface WizardAssetDraftPayload {
  assetId: string;
  step: 1 | 2 | 3;
  step1Phase?: 'TIMEFRAMES' | 'BOTTOM';
  step1TimeframesConfirmed?: boolean;
  confirmedHighestTF: string;
  confirmedLowestTF: string;
  previewTF: string;
  isInspectingLowerWindow: boolean;
  absoluteBottom: WaveVertex;
  macroScenarios: WaveScenario[];
  activeMacroId: string;
  overlayIds: string[];
  fractalTreeNodes: FractalNode[];
  activeRootNodeId: string;
  drillStack: DrillDownContext[];
  subScenariosByKey: Record<string, WaveScenario[]>;
  activeSubIdByKey: Record<string, string>;
  showPRZ?: boolean;
  showTMV?: boolean;
  overlayFlagsByScenarioId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
  lastAccessedAt?: number;
}

export interface FeiAutoSaveDraft {
  version: 1;
  savedAt: number;
  appMode: DraftAppMode;
  selectedAssetId: string;
  selectedTimeframe: string;
  studioByAssetTf: Record<string, StudioDraftPayload>;
  wizardByAsset: Record<string, WizardAssetDraftPayload>;
}

export function makeStudioKey(assetId: string, timeframe: string): string {
  return `${assetId}::${timeframe}`;
}

function sanitizeSequentialText(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.replace(/پشت[‌\s]*سر[‌\s]*هم/g, 'توالی موجی');
}

function sanitizeScenarioList(list: WaveScenario[] | undefined): WaveScenario[] {
  if (!Array.isArray(list)) return [];
  return list.map(sc => ({
    ...sc,
    name: sanitizeSequentialText(sc.name),
    currentWave: sanitizeSequentialText(sc.currentWave)
  }));
}

function sanitizeScenarioMap(map: Record<string, WaveScenario[]> | undefined): Record<string, WaveScenario[]> {
  if (!map || typeof map !== 'object') return {};
  return Object.fromEntries(
    Object.entries(map).map(([k, arr]) => [k, sanitizeScenarioList(arr)])
  );
}

export function loadDraft(): FeiAutoSaveDraft | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FeiAutoSaveDraft> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.savedAt !== 'number' ||
      typeof parsed.selectedAssetId !== 'string' ||
      typeof parsed.selectedTimeframe !== 'string'
    ) {
      return null;
    }
    const rawAppMode = parsed.appMode as string | undefined;
    const appMode: DraftAppMode =
      rawAppMode === 'AI_ADVISOR' ||
      rawAppMode === 'STUDIO' ||
      rawAppMode === 'MCP_API' ||
      rawAppMode === 'DOCS'
        ? rawAppMode
        : rawAppMode === 'SDD'
        ? 'DOCS'
        : 'WIZARD';

    const cleanStudio: Record<string, StudioDraftPayload> = {};
    if (parsed.studioByAssetTf && typeof parsed.studioByAssetTf === 'object') {
      for (const [key, st] of Object.entries(parsed.studioByAssetTf)) {
        if (!st || typeof st !== 'object') continue;
        cleanStudio[key] = {
          ...st,
          scenarios: sanitizeScenarioList(st.scenarios),
          subScenariosByKey: sanitizeScenarioMap(st.subScenariosByKey)
        };
      }
    }

    const cleanWizard: Record<string, WizardAssetDraftPayload> = {};
    if (parsed.wizardByAsset && typeof parsed.wizardByAsset === 'object') {
      for (const [key, w] of Object.entries(parsed.wizardByAsset)) {
        if (!w || typeof w !== 'object') continue;
        cleanWizard[key] = {
          ...w,
          step1Phase: w.step1Phase === 'BOTTOM' || w.step > 1 ? 'BOTTOM' : 'TIMEFRAMES',
          step1TimeframesConfirmed: Boolean(
            w.step1TimeframesConfirmed || w.step1Phase === 'BOTTOM' || w.step > 1
          ),
          macroScenarios: sanitizeScenarioList(w.macroScenarios),
          subScenariosByKey: sanitizeScenarioMap(w.subScenariosByKey),
          fractalTreeNodes: Array.isArray(w.fractalTreeNodes)
            ? w.fractalTreeNodes.map(n => ({
                ...n,
                scenarioName: sanitizeSequentialText(n.scenarioName)
              }))
            : []
        };
      }
    }

    // Evict completely expired drafts immediately on startup to avoid slow hydration
    const now = Date.now();
    if (now - parsed.savedAt > DRAFT_MAX_AGE_MS) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      return null;
    }

    const baseDraft: FeiAutoSaveDraft = {
      version: 1,
      savedAt: parsed.savedAt,
      appMode,
      selectedAssetId: parsed.selectedAssetId,
      selectedTimeframe: parsed.selectedTimeframe,
      studioByAssetTf: cleanStudio,
      wizardByAsset: cleanWizard
    };

    const evicted = evictStaleDrafts(baseDraft, now);
    if (evicted.evictedStudioCount > 0 || evicted.evictedWizardCount > 0) {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(evicted.draft));
      } catch {
        // Ignore background compaction write errors
      }
    }

    return evicted.draft;
  } catch {
    return null;
  }
}

export interface DraftEvictionResult {
  draft: FeiAutoSaveDraft;
  evictedStudioCount: number;
  evictedWizardCount: number;
}

function evictEntryMap<T extends { lastAccessedAt?: number }>(
  map: Record<string, T>,
  activeKey: string,
  now: number,
  maxAgeMs: number,
  maxEntries: number,
  fallbackTimestamp: number
): { next: Record<string, T>; evictedCount: number } {
  const entries = Object.entries(map);
  if (entries.length === 0) return { next: {}, evictedCount: 0 };

  // 1) Drop entries past TTL (always protect the currently active key)
  const fresh = entries.filter(([key, value]) => {
    if (key === activeKey) return true;
    const ts = typeof value.lastAccessedAt === 'number' ? value.lastAccessedAt : fallbackTimestamp;
    return now - ts <= maxAgeMs;
  });

  // 2) Sort remaining by recency (oldest first), keeping activeKey pinned to the end
  fresh.sort((a, b) => {
    if (a[0] === activeKey) return 1;
    if (b[0] === activeKey) return -1;
    const tsA = typeof a[1].lastAccessedAt === 'number' ? a[1].lastAccessedAt : fallbackTimestamp;
    const tsB = typeof b[1].lastAccessedAt === 'number' ? b[1].lastAccessedAt : fallbackTimestamp;
    return tsA - tsB;
  });

  const keepCount = Math.max(1, maxEntries);
  const kept = fresh.length > keepCount ? fresh.slice(fresh.length - keepCount) : fresh;
  const evictedCount = entries.length - kept.length;

  return {
    next: Object.fromEntries(kept),
    evictedCount
  };
}

/**
 * Removes expired or least-recently-used scenario drafts while protecting the active workspace.
 */
export function evictStaleDrafts(
  draft: FeiAutoSaveDraft,
  now: number = Date.now(),
  options?: {
    maxAgeMs?: number;
    maxStudioEntries?: number;
    maxWizardEntries?: number;
  }
): DraftEvictionResult {
  const maxAgeMs = options?.maxAgeMs ?? DRAFT_MAX_AGE_MS;
  const maxStudioEntries = options?.maxStudioEntries ?? MAX_CACHED_STUDIO_ENTRIES;
  const maxWizardEntries = options?.maxWizardEntries ?? MAX_CACHED_WIZARD_ENTRIES;
  const activeStudioKey = makeStudioKey(draft.selectedAssetId, draft.selectedTimeframe);

  const studioRes = evictEntryMap(
    draft.studioByAssetTf,
    activeStudioKey,
    now,
    maxAgeMs,
    maxStudioEntries,
    draft.savedAt
  );
  const wizardRes = evictEntryMap(
    draft.wizardByAsset,
    draft.selectedAssetId,
    now,
    maxAgeMs,
    maxWizardEntries,
    draft.savedAt
  );

  return {
    draft: {
      ...draft,
      studioByAssetTf: studioRes.next,
      wizardByAsset: wizardRes.next
    },
    evictedStudioCount: studioRes.evictedCount,
    evictedWizardCount: wizardRes.evictedCount
  };
}

function estimateSerializedBytes(json: string): number {
  return json.length * 2;
}

export function saveDraft(draft: FeiAutoSaveDraft): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const now = Date.now();
  const activeStudioKey = makeStudioKey(draft.selectedAssetId, draft.selectedTimeframe);

  // Stamp active entries with fresh access timestamp for accurate LRU eviction
  const stampedStudio: Record<string, StudioDraftPayload> = { ...draft.studioByAssetTf };
  if (stampedStudio[activeStudioKey]) {
    stampedStudio[activeStudioKey] = {
      ...stampedStudio[activeStudioKey],
      lastAccessedAt: now
    };
  }
  const stampedWizard: Record<string, WizardAssetDraftPayload> = { ...draft.wizardByAsset };
  if (stampedWizard[draft.selectedAssetId]) {
    stampedWizard[draft.selectedAssetId] = {
      ...stampedWizard[draft.selectedAssetId],
      lastAccessedAt: now
    };
  }

  let { draft: compacted } = evictStaleDrafts(
    { ...draft, studioByAssetTf: stampedStudio, wizardByAsset: stampedWizard },
    now
  );

  try {
    let serialized = JSON.stringify(compacted);

    // Progressive LRU shrink if serialized draft exceeds the fast-startup byte budget
    if (estimateSerializedBytes(serialized) > DRAFT_MAX_BYTES) {
      for (const cap of [4, 2, 1]) {
        compacted = evictStaleDrafts(compacted, now, {
          maxStudioEntries: cap,
          maxWizardEntries: cap
        }).draft;
        serialized = JSON.stringify(compacted);
        if (estimateSerializedBytes(serialized) <= DRAFT_MAX_BYTES) break;
      }
    }

    window.localStorage.setItem(DRAFT_STORAGE_KEY, serialized);
    return true;
  } catch {
    // QuotaExceededError fallback: persist only the active asset/timeframe draft
    try {
      const minimalDraft: FeiAutoSaveDraft = {
        ...compacted,
        studioByAssetTf: compacted.studioByAssetTf[activeStudioKey]
          ? { [activeStudioKey]: compacted.studioByAssetTf[activeStudioKey] }
          : {},
        wizardByAsset: compacted.wizardByAsset[draft.selectedAssetId]
          ? { [draft.selectedAssetId]: compacted.wizardByAsset[draft.selectedAssetId] }
          : {}
      };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(minimalDraft));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearDraft(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Checks whether a loaded draft contains meaningful analysis or user edits
 * worth surfacing a recovery notice for on page load.
 */
export function hasMeaningfulDraftWork(draft: FeiAutoSaveDraft | null): boolean {
  if (!draft) return false;

  const wizardPayloads = Object.values(draft.wizardByAsset);
  const hasWizardProgress = wizardPayloads.some(
    w =>
      w.step > 1 ||
      w.macroScenarios.length > 0 ||
      w.fractalTreeNodes.length > 0 ||
      Object.keys(w.subScenariosByKey).length > 0
  );
  if (hasWizardProgress) return true;

  const studioPayloads = Object.values(draft.studioByAssetTf);
  const hasStudioEdits = studioPayloads.some(
    st =>
      st.drillStack.length > 0 ||
      Object.keys(st.subScenariosByKey).length > 0 ||
      st.scenarios.some(sc => sc.source !== 'AI' || sc.isLocked)
  );
  return hasStudioEdits || draft.appMode === 'STUDIO';
}

// ─── Dedicated Per-Scenario Overlay Flags Persistence Store ───────────────────────

export interface PersistedOverlayFlagsStore {
  version: 2;
  byId: Record<string, ScenarioChartOverlayFlags>;
  bySignature: Record<string, ScenarioChartOverlayFlags>;
}

export function buildScopedScenarioIdKey(scopeKey: string, scenarioId: string): string {
  return `${scopeKey}::${scenarioId}`;
}

export function normalizeOverlayFlags(raw?: Partial<ScenarioChartOverlayFlags> | null): ScenarioChartOverlayFlags {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SCENARIO_OVERLAY_FLAGS };
  return {
    prz: Boolean(raw.prz),
    tmv: Boolean(raw.tmv),
    fibLayers: Boolean(raw.fibLayers),
    fibTimeZones: Boolean(raw.fibTimeZones),
    targets: Boolean(raw.targets),
    expectedPath: Boolean(raw.expectedPath),
    patternGuides: Boolean(raw.patternGuides),
    subwaves: Boolean(raw.subwaves)
  };
}

export function resolveScenarioOverlayFlags(
  flagsMap: Record<string, ScenarioChartOverlayFlags> | null | undefined,
  scopeKey: string,
  scenarioId: string
): ScenarioChartOverlayFlags {
  if (!flagsMap || !scenarioId) return { ...DEFAULT_SCENARIO_OVERLAY_FLAGS };
  const scoped = flagsMap[buildScopedScenarioIdKey(scopeKey, scenarioId)];
  if (scoped) return normalizeOverlayFlags(scoped);
  const direct = flagsMap[scenarioId];
  return direct ? normalizeOverlayFlags(direct) : { ...DEFAULT_SCENARIO_OVERLAY_FLAGS };
}

type ScenarioOverlayKeyInput = Pick<
  WaveScenario,
  'patternType' | 'direction' | 'degree' | 'timeframe' | 'isPartial' | 'parentLegLabel' | 'metadata'
> & {
  name?: string;
  vertices?: Array<{ label: string; candleIndex: number }>;
};

export function buildScenarioOverlayBaseKey(
  sc: ScenarioOverlayKeyInput,
  scopeKey: string
): string {
  const seqKind = sc.metadata?.sequenceKind || 'SINGLE';
  const verts = sc.vertices || [];
  const structFp =
    verts.length > 0
      ? `v${verts.length}:${verts[0].label}@${verts[0].candleIndex}->${verts[verts.length - 1].label}@${verts[verts.length - 1].candleIndex}`
      : `n:${sc.name || ''}`;
  return `${scopeKey}::${sc.timeframe}::${sc.degree}::${sc.patternType}::${sc.direction}::${
    sc.isPartial ? 'P' : 'C'
  }::${seqKind}::${sc.parentLegLabel || ''}::${structFp}`;
}

export function buildScenarioOverlaySignature(
  sc: ScenarioOverlayKeyInput & { id: string },
  siblings: Array<ScenarioOverlayKeyInput & { id: string }>,
  scopeKey: string
): string {
  const baseKey = buildScenarioOverlayBaseKey(sc, scopeKey);
  let ordinal = 0;
  for (const sib of siblings) {
    if (sib.id === sc.id) break;
    if (buildScenarioOverlayBaseKey(sib, scopeKey) === baseKey) {
      ordinal += 1;
    }
  }
  return `${baseKey}#${ordinal}`;
}

export function loadScenarioOverlayFlagsStore(): PersistedOverlayFlagsStore {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { version: 2, byId: {}, bySignature: {} };
  }
  try {
    const raw = window.localStorage.getItem(OVERLAY_FLAGS_STORAGE_KEY);
    if (!raw) return { version: 2, byId: {}, bySignature: {} };
    const parsed = JSON.parse(raw) as {
      version?: number;
      byId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
      bySignature?: Record<string, Partial<ScenarioChartOverlayFlags>>;
    } | null;
    if (!parsed || typeof parsed !== 'object') {
      return { version: 2, byId: {}, bySignature: {} };
    }
    const byId: Record<string, ScenarioChartOverlayFlags> = {};
    // Only load scoped keys (v2+ or explicitly containing '::' scope prefix) so legacy unscoped IDs never bleed across scopes
    if (parsed.byId && typeof parsed.byId === 'object') {
      for (const [k, v] of Object.entries(parsed.byId)) {
        if (parsed.version === 2 || k.includes('::')) {
          byId[k] = normalizeOverlayFlags(v);
        }
      }
    }
    const bySignature: Record<string, ScenarioChartOverlayFlags> = {};
    if (parsed.bySignature && typeof parsed.bySignature === 'object') {
      for (const [k, v] of Object.entries(parsed.bySignature)) {
        bySignature[k] = normalizeOverlayFlags(v);
      }
    }
    return { version: 2, byId, bySignature };
  } catch {
    return { version: 2, byId: {}, bySignature: {} };
  }
}

export function saveScenarioOverlayFlagsStore(store: PersistedOverlayFlagsStore): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    // Keep up to 240 recent entries per map to stay lightweight
    const trimMap = (m: Record<string, ScenarioChartOverlayFlags>) => {
      const entries = Object.entries(m);
      return entries.length > 240 ? Object.fromEntries(entries.slice(entries.length - 240)) : m;
    };
    const payload: PersistedOverlayFlagsStore = {
      version: 2,
      byId: trimMap(store.byId),
      bySignature: trimMap(store.bySignature)
    };
    window.localStorage.setItem(OVERLAY_FLAGS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearScenarioOverlayFlagsStore(scopePrefix?: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!scopePrefix) {
      window.localStorage.removeItem(OVERLAY_FLAGS_STORAGE_KEY);
      return;
    }
    const store = loadScenarioOverlayFlagsStore();
    const nextById = Object.fromEntries(
      Object.entries(store.byId).filter(([k]) => !k.startsWith(scopePrefix))
    );
    const nextBySig = Object.fromEntries(
      Object.entries(store.bySignature).filter(([k]) => !k.startsWith(scopePrefix))
    );
    saveScenarioOverlayFlagsStore({
      version: 2,
      byId: nextById,
      bySignature: nextBySig
    });
  } catch {
    // Ignore storage access errors
  }
}

export function hydrateOverlayFlagsMapForScenarios(
  scenarios: WaveScenario[],
  scopeKey: string,
  draftMap?: Record<string, Partial<ScenarioChartOverlayFlags>> | null,
  store: PersistedOverlayFlagsStore = loadScenarioOverlayFlagsStore()
): Record<string, ScenarioChartOverlayFlags> {
  const result: Record<string, ScenarioChartOverlayFlags> = {};
  // Preserve already-scoped entries in draftMap for other scopes within the same workspace
  if (draftMap && typeof draftMap === 'object') {
    for (const [k, v] of Object.entries(draftMap)) {
      if (k.includes('::')) {
        result[k] = normalizeOverlayFlags(v);
      }
    }
  }
  for (const sc of scenarios) {
    const scopedId = buildScopedScenarioIdKey(scopeKey, sc.id);
    if (draftMap?.[scopedId]) {
      result[scopedId] = normalizeOverlayFlags(draftMap[scopedId]);
      continue;
    }
    if (draftMap?.[sc.id]) {
      result[scopedId] = normalizeOverlayFlags(draftMap[sc.id]);
      continue;
    }
    if (store.byId[scopedId]) {
      result[scopedId] = normalizeOverlayFlags(store.byId[scopedId]);
      continue;
    }
    const sig = buildScenarioOverlaySignature(sc, scenarios, scopeKey);
    if (store.bySignature[sig]) {
      result[scopedId] = normalizeOverlayFlags(store.bySignature[sig]);
    }
  }
  return result;
}

export function persistScenarioOverlayFlags(
  scenarioId: string,
  flags: ScenarioChartOverlayFlags,
  scenarios: WaveScenario[],
  scopeKey: string
): void {
  const normalized = normalizeOverlayFlags(flags);
  const store = loadScenarioOverlayFlagsStore();
  const scopedId = buildScopedScenarioIdKey(scopeKey, scenarioId);
  const nextById = { ...store.byId, [scopedId]: normalized };
  const nextBySignature = { ...store.bySignature };
  const target = scenarios.find(s => s.id === scenarioId);
  if (target) {
    const sig = buildScenarioOverlaySignature(target, scenarios, scopeKey);
    nextBySignature[sig] = normalized;
  }
  saveScenarioOverlayFlagsStore({
    version: 2,
    byId: nextById,
    bySignature: nextBySignature
  });
}

export function migrateOverlayFlagsAcrossScenarioRefresh(
  prevScenarios: WaveScenario[],
  nextScenarios: WaveScenario[],
  prevFlagsById: Record<string, ScenarioChartOverlayFlags>,
  scopeKey: string
): Record<string, ScenarioChartOverlayFlags> {
  const store = loadScenarioOverlayFlagsStore();
  const nextMap: Record<string, ScenarioChartOverlayFlags> = {};
  for (const [k, v] of Object.entries(prevFlagsById)) {
    if (k.includes('::') && !k.startsWith(`${scopeKey}::`)) {
      nextMap[k] = normalizeOverlayFlags(v);
    }
  }
  const prevBySig = new Map<string, ScenarioChartOverlayFlags>();
  const nextByIdUpdate: Record<string, ScenarioChartOverlayFlags> = { ...store.byId };
  const nextBySigUpdate: Record<string, ScenarioChartOverlayFlags> = { ...store.bySignature };

  for (const prevSc of prevScenarios) {
    const scopedPrevId = buildScopedScenarioIdKey(scopeKey, prevSc.id);
    const prevFlags =
      prevFlagsById[scopedPrevId] ||
      prevFlagsById[prevSc.id] ||
      store.byId[scopedPrevId];
    if (prevFlags) {
      const normalizedPrev = normalizeOverlayFlags(prevFlags);
      const sig = buildScenarioOverlaySignature(prevSc, prevScenarios, scopeKey);
      prevBySig.set(sig, normalizedPrev);
      // Also retain direct ID mapping if nextScenarios preserves ID
      nextMap[scopedPrevId] = normalizedPrev;
    }
  }

  for (const nextSc of nextScenarios) {
    const scopedNextId = buildScopedScenarioIdKey(scopeKey, nextSc.id);
    const sig = buildScenarioOverlaySignature(nextSc, nextScenarios, scopeKey);
    const matched =
      nextMap[scopedNextId] ||
      prevBySig.get(sig) ||
      store.byId[scopedNextId] ||
      store.bySignature[sig];
    if (matched) {
      const normalized = normalizeOverlayFlags(matched);
      nextMap[scopedNextId] = normalized;
      nextByIdUpdate[scopedNextId] = normalized;
      nextBySigUpdate[sig] = normalized;
    }
  }

  saveScenarioOverlayFlagsStore({
    version: 2,
    byId: nextByIdUpdate,
    bySignature: nextBySigUpdate
  });

  return nextMap;
}


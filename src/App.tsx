/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Fractal Elliott Wave Intelligence Copilot (FEI Studio)
 * Modes: Guided 3-Phase Wizard | Free Analysis Studio | SDD & Reference Code
 */

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  WaveScenario,
  WaveVertex,
  PatternFamily,
  WaveDegree,
  WaveDirection,
  WaveRole,
  Candle,
  MarketType,
  DrillDownContext,
  ScenarioCategory,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  TreeHoverHighlight
} from './types/elliott';
import { RulesEngine, ValidationSummary, SCENARIO_COLORS, inferWaveRole } from './engine/rulesEngine';
import { adaptVerticesForPatternTransition } from './engine/patternDrawingTools';
import { deleteScenariosByIds, mergeRegeneratedCategoryScenarios } from './engine/scenarioBatchUtils';
import {
  alignSubwaveToParentInterval,
  alignAndRevalidateSubwaveScenarios,
  resolveWindowCandleBounds,
  syncFractalHierarchyBottomUp,
  syncFractalHierarchyTopDown,
  isPatternAllowedForRole
} from './engine/fractalSyncEngine';
import {
  ElliottTreeLegBranch,
  ElliottTreeScenarioNode
} from './engine/fractalTreeBuilder';
import {
  FractalEngine,
  getDegreeForTimeframe,
  getLowerDegree,
  getHigherDegree,
  relabelVerticesForDegree,
  DEGREE_CONFIGS
} from './engine/fractalEngine';
import { SUPPORTED_ASSETS, MarketAssetConfig } from './data/sampleMarketData';
import { roundPriceByMagnitude } from './engine/marketAggregation';
import {
  useLiveMultiTfAsset,
  useLiveWindowCandles,
  getRealOrFallbackCandles,
  fetchLiveWindowCandles,
  registerCustomMarketAsset
} from './data/marketDataService';
import {
  loadDraft,
  saveDraft,
  clearDraft,
  makeStudioKey,
  hasMeaningfulDraftWork,
  hydrateOverlayFlagsMapForScenarios,
  persistScenarioOverlayFlags,
  migrateOverlayFlagsAcrossScenarioRefresh,
  clearScenarioOverlayFlagsStore,
  normalizeOverlayFlags,
  buildScopedScenarioIdKey,
  resolveScenarioOverlayFlags,
  loadSavedCustomAssets,
  saveCustomAssetsList,
  FeiAutoSaveDraft,
  StudioDraftPayload,
  WizardAssetDraftPayload
} from './engine/draftStorage';
import { ChartStudio, ChartInteractionMode } from './components/ChartStudio';
import { SleekSidebar, SidebarTab } from './components/SleekSidebar';
import {
  DockableWorkspacePanel,
  CollapsedRailItem,
  getFlexDirectionForDock,
  useDockablePanelState
} from './components/DockableWorkspacePanel';
import { WizardWorkspace } from './components/WizardWorkspace';
import { SddAndCodeViewer } from './components/SddAndCodeViewer';
import { MarketSymbolSelector, CURATED_MARKET_CATALOG } from './components/MarketSymbolSelector';
import { AppThemeProvider, useAppTheme } from './components/AppThemeContext';
import {
  AuditWorkspaceProvider,
  AppAuditWorkspaceHost,
  useOptionalAuditWorkspace,
  useRegisterAppAuditBinding
} from './components/AuditWorkspaceContext';
import { McpWorkspaceViewer } from './components/McpWorkspaceViewer';
import { McpDocsReference } from './components/McpDocsReference';
import { ProCommandPalette } from './components/ProCommandPalette';
import { PositionSizeModal } from './components/PositionSizeModal';
import {
  ScenarioExportImportModal,
  ImportedWorkspaceApplyPayload
} from './components/ScenarioExportImportModal';
import {
  ScenarioImageAsset,
  prepareImportedScenariosForWorkspace
} from './engine/scenarioArchiveEngine';
import { AiForecasterAndChatWorkspace } from './components/AiForecasterAndChatWorkspace';
import { AiProviderSettingsModal } from './components/AiProviderSettingsModal';
import { applyAiWizardCommand } from './engine/aiWizardSyncEngine';
import {
  loadAiProviderSettings,
  resolveActiveProviderPayload,
  saveAiProviderSettings
} from './utils/aiProviderSettingsStorage';
import type {
  AiCapabilitiesDto,
  AiChatConclusionDto,
  AiProviderSettingsState,
  AiWizardSyncCommand,
  AiWizardSyncEvent,
  MultiTimeframeForecastDto
} from './types/aiForecast';
import {
  BrainCircuit,
  Compass,
  LayoutGrid,
  FileCode2,
  RotateCcw,
  ArchiveRestore,
  CandlestickChart,
  SlidersHorizontal,
  Columns2,
  X,
  LayoutDashboard,
  FolderGit2,
  GitBranch,
  ClipboardCheck,
  Layers,
  Crosshair,
  Sun,
  Moon,
  PlugZap,
  BookOpen,
  Search,
  Calculator,
  AlertTriangle,
  Minimize2,
  Maximize2,
  Sparkles,
  Settings2,
  Archive
} from 'lucide-react';

type AppMode = 'WIZARD' | 'AI_ADVISOR' | 'STUDIO' | 'MCP_API' | 'DOCS';
type DocsSubSection = 'GUIDE' | 'EDUCATION_SDD';

const TF_ORDER = ['1M', '1W', '1D', '4H', '1H', '15M'];

interface StudioDrillEntry {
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
  startPrice?: number;
  endPrice?: number;
  legIndex: number;
}

function AppWorkspaceShell() {
  const { isDark, toggleColorMode } = useAppTheme();
  const auditCtx = useOptionalAuditWorkspace();
  const initialSavedDraft = useMemo(() => loadDraft(), []);
  const initialSavedCustomAssets = useMemo(() => {
    const loaded = loadSavedCustomAssets();
    for (const a of loaded) registerCustomMarketAsset(a);
    return loaded;
  }, []);
  const validInitialAsset =
    initialSavedDraft &&
    (SUPPORTED_ASSETS.some(a => a.id === initialSavedDraft.selectedAssetId) ||
      CURATED_MARKET_CATALOG.some(a => a.id === initialSavedDraft.selectedAssetId) ||
      initialSavedCustomAssets.some(a => a.id === initialSavedDraft.selectedAssetId))
      ? initialSavedDraft.selectedAssetId
      : 'BTCUSDT';
  const validInitialTF = initialSavedDraft?.selectedTimeframe || '1D';

  const [appMode, setAppMode] = useState<AppMode>(() => initialSavedDraft?.appMode || 'WIZARD');
  const [docsSection, setDocsSection] = useState<DocsSubSection>('GUIDE');
  const [isNavCompact, setIsNavCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('fei_header_nav_compact_v1') === '1';
    } catch {
      return false;
    }
  });
  const toggleNavCompact = useCallback(() => {
    setIsNavCompact(prev => {
      const next = !prev;
      try {
        window.localStorage.setItem('fei_header_nav_compact_v1', next ? '1' : '0');
      } catch {
        // Ignore storage write errors in restricted contexts
      }
      return next;
    });
  }, []);
  const [selectedAssetId, setSelectedAssetId] = useState<string>(() => validInitialAsset);
  const [selectedTimeframe, setSelectedTimeframe] = useState<string>(() => validInitialTF);
  const [wizardResetCounter, setWizardResetCounter] = useState<number>(0);
  const [studioInteractionMode, setStudioInteractionMode] = useState<ChartInteractionMode>('EDIT');

  const [wizardDraftByAsset, setWizardDraftByAsset] = useState<Record<string, WizardAssetDraftPayload>>(
    () => initialSavedDraft?.wizardByAsset || {}
  );
  const [studioCacheByAssetTf, setStudioCacheByAssetTf] = useState<Record<string, StudioDraftPayload>>(
    () => initialSavedDraft?.studioByAssetTf || {}
  );
  const [restoredDraftNotice, setRestoredDraftNotice] = useState<{ savedAt: number } | null>(() =>
    hasMeaningfulDraftWork(initialSavedDraft) && initialSavedDraft
      ? { savedAt: initialSavedDraft.savedAt }
      : null
  );
  const [scenarioCreationError, setScenarioCreationError] = useState<string | null>(null);
  const [studioHoveredLegIndex, setStudioHoveredLegIndex] = useState<number | null>(null);
  const [studioMobileView, setStudioMobileView] = useState<'SPLIT' | 'CHART' | 'PANEL'>('CHART');
  const [studioSidebarTab, setStudioSidebarTab] = useState<SidebarTab>('SCENARIOS');
  const studioDock = useDockablePanelState('fei-studio-dock-v1', 'LEFT');
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [symbolExplorerOpenNonce, setSymbolExplorerOpenNonce] = useState(0);
  const openGlobalSymbolExplorer = useCallback(() => setSymbolExplorerOpenNonce(n => n + 1), []);
  const [isPositionCalcOpen, setIsPositionCalcOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [wizardExternalSyncNonce, setWizardExternalSyncNonce] = useState<number>(0);
  const [aiWizardSyncJournal, setAiWizardSyncJournal] = useState<AiWizardSyncEvent[]>([]);
  const [latestAiForecastByAsset, setLatestAiForecastByAsset] = useState<
    Record<string, MultiTimeframeForecastDto>
  >({});
  const [latestAiChatConclusionByAsset, setLatestAiChatConclusionByAsset] = useState<
    Record<string, AiChatConclusionDto>
  >({});
  const [queuedAiChatPrompt, setQueuedAiChatPrompt] = useState<{ nonce: number; prompt: string } | null>(null);
  const [aiProviderSettings, setAiProviderSettings] = useState<AiProviderSettingsState>(() =>
    loadAiProviderSettings()
  );
  const [isAiSettingsModalOpen, setIsAiSettingsModalOpen] = useState(false);
  const [aiCapabilities, setAiCapabilities] = useState<AiCapabilitiesDto | null>(null);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [archiveModalTab, setArchiveModalTab] = useState<'EXPORT' | 'IMPORT'>('EXPORT');
  const [attachedScenarioImages, setAttachedScenarioImages] = useState<ScenarioImageAsset[]>([]);
  const [archiveImportNotice, setArchiveImportNotice] = useState<string | null>(null);

  const openArchiveModal = useCallback((tab: 'EXPORT' | 'IMPORT' = 'EXPORT') => {
    setArchiveModalTab(tab);
    setIsArchiveModalOpen(true);
  }, []);

  const activeAiProviderResolved = useMemo(
    () => resolveActiveProviderPayload(aiProviderSettings),
    [aiProviderSettings]
  );

  const handleSaveAiProviderSettings = useCallback((next: AiProviderSettingsState) => {
    setAiProviderSettings(next);
    saveAiProviderSettings(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai/capabilities')
      .then(r => (r.ok ? r.json() : null))
      .then((data: AiCapabilitiesDto | null) => {
        if (cancelled || !data || !data.ok) return;
        setAiCapabilities(data);
      })
      .catch(() => {
        // Fallback defaults remain active
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChangeStudioInteractionMode = useCallback((mode: ChartInteractionMode) => {
    setStudioInteractionMode(mode);
    if (mode === 'ADD_VERTEX' || mode === 'DRAW_SCRATCH' || mode === 'PICK_BOTTOM') {
      setStudioMobileView('CHART');
    }
  }, []);

  const [customAssets, setCustomAssets] = useState<MarketAssetConfig[]>(() => initialSavedCustomAssets);

  useEffect(() => {
    saveCustomAssetsList(customAssets);
  }, [customAssets]);

  const allAvailableAssets = useMemo(() => {
    const map = new Map<string, MarketAssetConfig>();
    for (const a of SUPPORTED_ASSETS) map.set(a.id, a);
    for (const a of CURATED_MARKET_CATALOG) {
      if (!map.has(a.id)) map.set(a.id, a);
    }
    for (const a of customAssets) map.set(a.id, a);
    return Array.from(map.values());
  }, [customAssets]);

  const currentAsset = useMemo(() => {
    return allAvailableAssets.find(a => a.id === selectedAssetId) || SUPPORTED_ASSETS[0];
  }, [allAvailableAssets, selectedAssetId]);

  const {
    dataByTf: multiTfData,
    isLoading: isMarketLoading,
    isLive: isLiveMarketData,
    sourceLabel: liveSourceLabel,
    refresh: refreshMarketData
  } = useLiveMultiTfAsset(currentAsset);

  const candles = useMemo(() => {
    return multiTfData[selectedTimeframe] || multiTfData['1D'] || [];
  }, [multiTfData, selectedTimeframe]);

  const globalPriceMeta = useMemo(() => {
    const refSeries =
      (multiTfData['1D'] && multiTfData['1D'].length >= 2 ? multiTfData['1D'] : null) ||
      (candles.length >= 1 ? candles : null);
    if (!refSeries || refSeries.length === 0) {
      return { latestPrice: null as number | null, priceChangePct: null as number | null };
    }
    const last = refSeries[refSeries.length - 1];
    const prev = refSeries.length >= 2 ? refSeries[refSeries.length - 2] : null;
    const latestPrice = Number.isFinite(last.close) && last.close > 0 ? last.close : null;
    const baseRef = prev && prev.close > 0 ? prev.close : last.open > 0 ? last.open : null;
    const priceChangePct =
      latestPrice !== null && baseRef !== null && baseRef > 0
        ? ((latestPrice - baseRef) / baseRef) * 100
        : null;
    return { latestPrice, priceChangePct };
  }, [multiTfData, candles]);

  const boundaryReport = useMemo(() => {
    return FractalEngine.evaluateTimeframeBoundaries(
      currentAsset.marketType,
      currentAsset.timeframes,
      multiTfData
    );
  }, [currentAsset, multiTfData]);

  // Free Studio scenarios generated dynamically when asset or TF changes
  const buildStudioScenarios = useCallback((assetCandles: Candle[], tf: string): WaveScenario[] => {
    const deg = getDegreeForTimeframe(tf);
    const candidates = RulesEngine.generateCandidateScenarios(assetCandles, tf, deg, 0, 'ROOT', 'BULLISH');
    if (candidates.length > 0) return candidates;
    const baseP = assetCandles[0]?.open || 50000;
    const verts: WaveVertex[] = [
      { label: '0', price: roundPriceByMagnitude(baseP * 0.98), timestamp: Date.now() - 60 * 86400000, candleIndex: 4, isConfirmed: true },
      { label: '1', price: roundPriceByMagnitude(baseP * 1.07), timestamp: Date.now() - 48 * 86400000, candleIndex: 18, isConfirmed: true },
      { label: '2', price: roundPriceByMagnitude(baseP * 1.02), timestamp: Date.now() - 36 * 86400000, candleIndex: 28, isConfirmed: true },
      { label: '3', price: roundPriceByMagnitude(baseP * 1.21), timestamp: Date.now() - 20 * 86400000, candleIndex: 48, isConfirmed: true },
      { label: '4', price: roundPriceByMagnitude(baseP * 1.13), timestamp: Date.now() - 10 * 86400000, candleIndex: 60, isConfirmed: true },
      { label: '5', price: roundPriceByMagnitude(baseP * 1.26), timestamp: Date.now() - 2 * 86400000, candleIndex: 72, isConfirmed: false }
    ];
    const val = RulesEngine.validateStructure('IDEAL_CYCLE', verts, 'BULLISH');
    return [
      {
        id: 'sc_fallback',
        name: 'سیکل ایده‌آل ۵ موجی',
        color: SCENARIO_COLORS[0],
        isPrimary: true,
        isLocked: false,
        isSelectedForTree: true,
        patternType: 'IDEAL_CYCLE',
        degree: deg,
        direction: 'BULLISH',
        vertices: verts,
        currentWave: 'موج ۵ در حال توسعه',
        completionPercentage: 85,
        validityScore: val.validityScore,
        idealnessScore: val.idealnessScore,
        confidenceScore: val.confidenceScore,
        invalidationPrice: val.invalidationPrice,
        targets: val.targets,
        rulesResults: val.rules,
        source: 'AI',
        timeframe: tf
      }
    ];
  }, []);

  const initialStudioDraft = initialSavedDraft?.studioByAssetTf?.[makeStudioKey(validInitialAsset, validInitialTF)];

  const [scenarios, setScenarios] = useState<WaveScenario[]>(() =>
    initialStudioDraft?.scenarios?.length
      ? initialStudioDraft.scenarios
      : buildStudioScenarios(candles, selectedTimeframe)
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string>(
    () => initialStudioDraft?.activeScenarioId || scenarios[0]?.id || ''
  );

  // Free Studio Drill-Down state (multi-level fractal stack & cached sub-scenarios)
  const [studioDrillStack, setStudioDrillStack] = useState<StudioDrillEntry[]>(
    () => initialStudioDraft?.drillStack || []
  );
  const [studioSubScenariosByKey, setStudioSubScenariosByKey] = useState<Record<string, WaveScenario[]>>(
    () => initialStudioDraft?.subScenariosByKey || {}
  );
  const [studioActiveSubIdByKey, setStudioActiveSubIdByKey] = useState<Record<string, string>>(
    () => initialStudioDraft?.activeSubIdByKey || {}
  );
  const [studioOverlayFlagsByScenarioId, setStudioOverlayFlagsByScenarioId] = useState<
    Record<string, ScenarioChartOverlayFlags>
  >(() =>
    hydrateOverlayFlagsMapForScenarios(
      scenarios,
      makeStudioKey(validInitialAsset, validInitialTF),
      initialStudioDraft?.overlayFlagsByScenarioId
    )
  );
  const [studioOverlayIds, setStudioOverlayIds] = useState<string[]>([]);
  const [hoveredStudioScenarioId, setHoveredStudioScenarioId] = useState<string | null>(null);
  const [studioHoveredTreeHighlight, setStudioHoveredTreeHighlight] = useState<TreeHoverHighlight | null>(null);
  const [studioSelectedTreeHighlight, setStudioSelectedTreeHighlight] = useState<TreeHoverHighlight | null>(null);

  const prevStudioAssetTfRef = useRef<{ assetId: string; tf: string }>({
    assetId: selectedAssetId,
    tf: selectedTimeframe
  });
  const studioCacheRef = useRef(studioCacheByAssetTf);
  studioCacheRef.current = studioCacheByAssetTf;
  const scenariosRef = useRef(scenarios);
  scenariosRef.current = scenarios;
  const studioSubScenariosByKeyRef = useRef(studioSubScenariosByKey);
  studioSubScenariosByKeyRef.current = studioSubScenariosByKey;
  const studioDrillStackRef = useRef(studioDrillStack);
  studioDrillStackRef.current = studioDrillStack;
  const activeScenarioIdRef = useRef(activeScenarioId);
  activeScenarioIdRef.current = activeScenarioId;
  const studioOverlayFlagsRef = useRef(studioOverlayFlagsByScenarioId);
  studioOverlayFlagsRef.current = studioOverlayFlagsByScenarioId;
  const lastLiveStudioSyncKeyRef = useRef<string>('');

  useEffect(() => {
    const prev = prevStudioAssetTfRef.current;
    if (prev.assetId === selectedAssetId && prev.tf === selectedTimeframe) {
      return;
    }
    prevStudioAssetTfRef.current = { assetId: selectedAssetId, tf: selectedTimeframe };

    const key = makeStudioKey(selectedAssetId, selectedTimeframe);
    const cached = studioCacheRef.current[key];
    if (cached && cached.scenarios.length > 0) {
      setScenarios(cached.scenarios);
      setActiveScenarioId(cached.activeScenarioId || cached.scenarios[0].id);
      setStudioDrillStack(cached.drillStack || []);
      setStudioSubScenariosByKey(cached.subScenariosByKey || {});
      setStudioActiveSubIdByKey(cached.activeSubIdByKey || {});
      setStudioOverlayFlagsByScenarioId(
        hydrateOverlayFlagsMapForScenarios(cached.scenarios, key, cached.overlayFlagsByScenarioId)
      );
      setStudioOverlayIds([]);
      setHoveredStudioScenarioId(null);
      setStudioHoveredTreeHighlight(null);
      setStudioSelectedTreeHighlight(null);
      return;
    }

    const next = buildStudioScenarios(candles, selectedTimeframe);
    setScenarios(next);
    setActiveScenarioId(next[0]?.id || '');
    setStudioDrillStack([]);
    setStudioSubScenariosByKey({});
    setStudioActiveSubIdByKey({});
    setStudioOverlayFlagsByScenarioId(hydrateOverlayFlagsMapForScenarios(next, key, null));
    setStudioOverlayIds([]);
    setHoveredStudioScenarioId(null);
    setStudioHoveredTreeHighlight(null);
    setStudioSelectedTreeHighlight(null);
  }, [selectedAssetId, selectedTimeframe, candles, buildStudioScenarios]);

  // Re-run automatic AI discovery cleanly once real live candles arrive for an untouched Studio view,
  // preserving active selection and per-scenario overlay flags across regenerated scenario IDs.
  useEffect(() => {
    if (!isLiveMarketData || candles.length < 10) return;
    const syncKey = `${selectedAssetId}::${selectedTimeframe}::${candles[0]?.timestamp ?? 0}::${
      candles[candles.length - 1]?.timestamp ?? 0
    }::${candles.length}`;
    if (lastLiveStudioSyncKeyRef.current === syncKey) return;
    lastLiveStudioSyncKeyRef.current = syncKey;

    const prevList = scenariosRef.current;
    const hasUserEdits = prevList.some(s => s.source !== 'AI' || s.isLocked);
    if (hasUserEdits) return;

    const refreshed = buildStudioScenarios(candles, selectedTimeframe);
    const scopeKey = makeStudioKey(selectedAssetId, selectedTimeframe);
    const migratedFlags = migrateOverlayFlagsAcrossScenarioRefresh(
      prevList,
      refreshed,
      studioOverlayFlagsRef.current,
      scopeKey
    );

    const prevActive = prevList.find(s => s.id === activeScenarioIdRef.current);
    const matchedActive = prevActive
      ? refreshed.find(
          r =>
            r.id === prevActive.id ||
            (r.patternType === prevActive.patternType &&
              r.direction === prevActive.direction &&
              Boolean(r.isPartial) === Boolean(prevActive.isPartial) &&
              (r.metadata?.sequenceKind || 'SINGLE') === (prevActive.metadata?.sequenceKind || 'SINGLE'))
        )
      : null;

    setScenarios(refreshed);
    setStudioOverlayFlagsByScenarioId(migratedFlags);
    if (matchedActive) {
      setActiveScenarioId(matchedActive.id);
    } else if (refreshed[0]) {
      setActiveScenarioId(curr => (refreshed.some(r => r.id === curr) ? curr : refreshed[0].id));
    }
  }, [isLiveMarketData, selectedAssetId, selectedTimeframe, candles, buildStudioScenarios]);

  // Keep studioCacheByAssetTf synced and persist full Draft Auto-Save (debounced + beforeunload/pagehide flush)
  const currentStudioPayload: StudioDraftPayload = useMemo(
    () => ({
      assetId: selectedAssetId,
      timeframe: selectedTimeframe,
      scenarios,
      activeScenarioId,
      drillStack: studioDrillStack,
      subScenariosByKey: studioSubScenariosByKey,
      activeSubIdByKey: studioActiveSubIdByKey,
      overlayFlagsByScenarioId: studioOverlayFlagsByScenarioId
    }),
    [
      selectedAssetId,
      selectedTimeframe,
      scenarios,
      activeScenarioId,
      studioDrillStack,
      studioSubScenariosByKey,
      studioActiveSubIdByKey,
      studioOverlayFlagsByScenarioId
    ]
  );

  useEffect(() => {
    const key = makeStudioKey(selectedAssetId, selectedTimeframe);
    setStudioCacheByAssetTf(prev =>
      prev[key] === currentStudioPayload ? prev : { ...prev, [key]: currentStudioPayload }
    );
  }, [selectedAssetId, selectedTimeframe, currentStudioPayload]);

  const latestDraftRef = useRef<FeiAutoSaveDraft | null>(null);
  latestDraftRef.current = {
    version: 1,
    savedAt: Date.now(),
    appMode,
    selectedAssetId,
    selectedTimeframe,
    studioByAssetTf: {
      ...studioCacheByAssetTf,
      [makeStudioKey(selectedAssetId, selectedTimeframe)]: currentStudioPayload
    },
    wizardByAsset: wizardDraftByAsset
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (latestDraftRef.current) {
        saveDraft({ ...latestDraftRef.current, savedAt: Date.now() });
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [appMode, selectedAssetId, selectedTimeframe, currentStudioPayload, studioCacheByAssetTf, wizardDraftByAsset]);

  useEffect(() => {
    const flushNow = () => {
      if (latestDraftRef.current) {
        saveDraft({ ...latestDraftRef.current, savedAt: Date.now() });
      }
    };
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    return () => {
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
    };
  }, []);

  const handleWizardDraftChange = useCallback((payload: WizardAssetDraftPayload) => {
    setWizardDraftByAsset(prev => ({ ...prev, [payload.assetId]: payload }));
  }, []);

  const activeScenario = useMemo(() => {
    return scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  }, [scenarios, activeScenarioId]);

  const currentStudioDrill = studioDrillStack.length > 0 ? studioDrillStack[studioDrillStack.length - 1] : null;
  const effectiveTimeframe = currentStudioDrill ? currentStudioDrill.targetTimeframe : selectedTimeframe;

  const emptyStudioScenarioFallback: WaveScenario = useMemo(
    () => ({
      id: '__studio_empty__',
      name: 'بدون سناریو (آماده ترسیم یا ایجاد مجدد)',
      color: '#38bdf8',
      isPrimary: false,
      isLocked: false,
      isSelectedForTree: false,
      patternType: currentStudioDrill?.role === 'CORRECTIVE' ? 'ZIGZAG' : 'IDEAL_CYCLE',
      degree: getDegreeForTimeframe(effectiveTimeframe),
      direction: currentStudioDrill?.direction || 'BULLISH',
      vertices: [],
      currentWave: 'بدون موج',
      completionPercentage: 0,
      validityScore: 0,
      idealnessScore: 0,
      confidenceScore: 0,
      invalidationPrice: 0,
      targets: [],
      rulesResults: [],
      source: 'MANUAL_DRAW',
      timeframe: effectiveTimeframe
    }),
    [currentStudioDrill?.role, currentStudioDrill?.direction, effectiveTimeframe]
  );

  const activeStudioDrillRange = useMemo(
    () =>
      currentStudioDrill
        ? { startTs: currentStudioDrill.startTimestamp, endTs: currentStudioDrill.endTimestamp }
        : null,
    [currentStudioDrill]
  );

  const liveStudioDrillCandles = useLiveWindowCandles(
    currentAsset,
    currentStudioDrill ? currentStudioDrill.targetTimeframe : null,
    activeStudioDrillRange
  );

  const effectiveCandles = useMemo(() => {
    if (!currentStudioDrill) return candles;
    return liveStudioDrillCandles;
  }, [currentStudioDrill, candles, liveStudioDrillCandles]);

  const effectiveScenarios = useMemo(() => {
    if (!currentStudioDrill) return scenarios;
    return studioSubScenariosByKey[currentStudioDrill.key] || [];
  }, [currentStudioDrill, studioSubScenariosByKey, scenarios]);

  const effectiveActiveScenario = useMemo(() => {
    if (!currentStudioDrill) return activeScenario || emptyStudioScenarioFallback;
    const list = studioSubScenariosByKey[currentStudioDrill.key] || [];
    const targetId = studioActiveSubIdByKey[currentStudioDrill.key];
    return list.find(s => s.id === targetId) || list[0] || emptyStudioScenarioFallback;
  }, [currentStudioDrill, studioSubScenariosByKey, studioActiveSubIdByKey, activeScenario, emptyStudioScenarioFallback]);

  const studioOverlayScopeKey = useMemo(() => {
    const base = makeStudioKey(selectedAssetId, selectedTimeframe);
    return currentStudioDrill ? `${base}::${currentStudioDrill.key}` : base;
  }, [selectedAssetId, selectedTimeframe, currentStudioDrill]);

  // Hydrate persisted flags whenever effective scenarios change (e.g. entering/exiting drill-down)
  useEffect(() => {
    if (effectiveScenarios.length === 0) return;
    const hydrated = hydrateOverlayFlagsMapForScenarios(
      effectiveScenarios,
      studioOverlayScopeKey,
      studioOverlayFlagsRef.current
    );
    const changed = effectiveScenarios.some(sc => {
      const scopedId = buildScopedScenarioIdKey(studioOverlayScopeKey, sc.id);
      const next = hydrated[scopedId];
      const curr = studioOverlayFlagsRef.current[scopedId];
      if (!next) return false;
      if (!curr) return true;
      return (
        curr.prz !== next.prz ||
        curr.tmv !== next.tmv ||
        curr.fibLayers !== next.fibLayers ||
        curr.fibTimeZones !== next.fibTimeZones ||
        curr.targets !== next.targets ||
        curr.expectedPath !== next.expectedPath ||
        curr.patternGuides !== next.patternGuides ||
        curr.subwaves !== next.subwaves
      );
    });
    if (changed) {
      setStudioOverlayFlagsByScenarioId(prev => ({ ...prev, ...hydrated }));
    }
  }, [effectiveScenarios, studioOverlayScopeKey]);

  const effectiveScopeOverlayFlagsByScenarioId: Record<string, ScenarioChartOverlayFlags> = useMemo(() => {
    const map: Record<string, ScenarioChartOverlayFlags> = {};
    for (const sc of effectiveScenarios) {
      map[sc.id] = resolveScenarioOverlayFlags(studioOverlayFlagsByScenarioId, studioOverlayScopeKey, sc.id);
    }
    return map;
  }, [effectiveScenarios, studioOverlayFlagsByScenarioId, studioOverlayScopeKey]);

  const activeStudioOverlayFlags: ScenarioChartOverlayFlags = useMemo(() => {
    return (
      effectiveScopeOverlayFlagsByScenarioId[effectiveActiveScenario.id] ||
      resolveScenarioOverlayFlags(studioOverlayFlagsByScenarioId, studioOverlayScopeKey, effectiveActiveScenario.id)
    );
  }, [
    effectiveScopeOverlayFlagsByScenarioId,
    studioOverlayFlagsByScenarioId,
    studioOverlayScopeKey,
    effectiveActiveScenario.id
  ]);

  const handleToggleStudioOverlay = useCallback(
    (layer: keyof ScenarioChartOverlayFlags, targetId?: string) => {
      const id = targetId || effectiveActiveScenario.id;
      if (!id) return;
      const scopedId = buildScopedScenarioIdKey(studioOverlayScopeKey, id);
      setStudioOverlayFlagsByScenarioId(prev => {
        const curr = prev[scopedId] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
        const nextFlags: ScenarioChartOverlayFlags = { ...curr, [layer]: !curr[layer] };
        persistScenarioOverlayFlags(id, nextFlags, effectiveScenarios, studioOverlayScopeKey);
        return {
          ...prev,
          [scopedId]: nextFlags
        };
      });
    },
    [effectiveActiveScenario.id, effectiveScenarios, studioOverlayScopeKey]
  );

  const handleResetStudioOverlays = useCallback(
    (targetId?: string) => {
      const id = targetId || effectiveActiveScenario.id;
      if (!id) return;
      const scopedId = buildScopedScenarioIdKey(studioOverlayScopeKey, id);
      const resetFlags = { ...DEFAULT_SCENARIO_OVERLAY_FLAGS };
      persistScenarioOverlayFlags(id, resetFlags, effectiveScenarios, studioOverlayScopeKey);
      setStudioOverlayFlagsByScenarioId(prev => ({
        ...prev,
        [scopedId]: resetFlags
      }));
    },
    [effectiveActiveScenario.id, effectiveScenarios, studioOverlayScopeKey]
  );

  const handleToggleStudioComparisonOverlay = useCallback((id: string) => {
    setStudioOverlayIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }, []);

  const hoveredStudioScenario = useMemo(() => {
    if (!hoveredStudioScenarioId) return null;
    return effectiveScenarios.find(s => s.id === hoveredStudioScenarioId) || null;
  }, [hoveredStudioScenarioId, effectiveScenarios]);

  const getNextValidLowerTF = useCallback(
    (currentTf: string): string | null => {
      const currentIdx = TF_ORDER.indexOf(currentTf);
      const lowestIdx = TF_ORDER.indexOf(boundaryReport.lowestValidTF);
      if (currentIdx === -1 || lowestIdx === -1 || currentIdx >= lowestIdx) return null;
      return (
        TF_ORDER.slice(currentIdx + 1, lowestIdx + 1).find(tf => boundaryReport.recommendedTFs.includes(tf)) ||
        null
      );
    },
    [boundaryReport]
  );

  const drillIntoStudioScenarioLeg = useCallback(
    (
      parentSc: WaveScenario,
      legIndex: number,
      baseStack: StudioDrillEntry[],
      parentTfOverride?: string
    ) => {
      const vStart = parentSc?.vertices[legIndex];
      const vEnd = parentSc?.vertices[legIndex + 1];
      if (!parentSc || !vStart || !vEnd) return;

      const fromTf = parentTfOverride || parentSc.timeframe || effectiveTimeframe;
      const targetTF = getNextValidLowerTF(fromTf);
      if (!targetTF) return;
      if (DEGREE_CONFIGS[parentSc.degree].level >= currentAsset.maxAllowedDegree) return;

      const startTimestamp = Math.min(vStart.timestamp, vEnd.timestamp);
      const endTimestamp = Math.max(vStart.timestamp, vEnd.timestamp);
      const waveLabel = `موج ${vStart.label}→${vEnd.label}`;
      const role = inferWaveRole(vEnd.label, parentSc.patternType, legIndex, parentSc);
      const direction: 'BULLISH' | 'BEARISH' = vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH';
      const targetDegree = getLowerDegree(parentSc.degree);
      const lastBase = baseStack.length > 0 ? baseStack[baseStack.length - 1] : null;
      const parentPrefix = lastBase ? lastBase.key : 'ROOT';
      const key = `${parentPrefix}__${parentSc.id}__${legIndex}__${targetTF}`;

      if (!studioSubScenariosByKey[key]) {
        const buildAlignedSubList = (legCandles: Candle[]) => {
          const { startIdx, endIdx } = resolveWindowCandleBounds(legCandles, startTimestamp, endTimestamp);
          const rawGenerated = RulesEngine.generateCandidateScenarios(
            legCandles,
            targetTF,
            targetDegree,
            startIdx,
            role,
            direction,
            parentSc.id,
            waveLabel,
            endIdx
          );
          return alignAndRevalidateSubwaveScenarios({
            rawScenarios: rawGenerated,
            startIdx,
            endIdx,
            candles: legCandles,
            role,
            direction,
            waveLabel,
            parentStartPrice: vStart.price,
            parentEndPrice: vEnd.price,
            parentNodeId: parentSc.id,
            strictRoleIsolation: true
          });
        };

        const legCandles = getRealOrFallbackCandles(selectedAssetId, targetTF, 120, {
          startTs: startTimestamp,
          endTs: endTimestamp
        });
        const generated = buildAlignedSubList(legCandles);
        setStudioSubScenariosByKey(prev => ({ ...prev, [key]: generated }));
        if (generated[0]) {
          setStudioActiveSubIdByKey(prev => ({ ...prev, [key]: generated[0].id }));
        }

        void fetchLiveWindowCandles(currentAsset, targetTF, {
          startTs: startTimestamp,
          endTs: endTimestamp
        }).then(remoteCandles => {
          if (!remoteCandles || remoteCandles.length < 2) return;
          const nextList = buildAlignedSubList(remoteCandles);
          setStudioSubScenariosByKey(prev => {
            const curr = prev[key];
            if (!curr || curr.some(s => s.source !== 'AI')) return prev;
            return { ...prev, [key]: nextList };
          });
          if (nextList[0]) {
            setStudioActiveSubIdByKey(prev => {
              const currId = prev[key];
              if (currId && nextList.some(s => s.id === currId)) return prev;
              return { ...prev, [key]: nextList[0].id };
            });
          }
        });
      }

      setStudioDrillStack([
        ...baseStack,
        {
          key,
          parentScenarioId: parentSc.id,
          parentScenarioName: parentSc.name,
          parentTimeframe: fromTf,
          targetTimeframe: targetTF,
          waveLabel,
          role,
          direction,
          degree: targetDegree,
          startTimestamp,
          endTimestamp,
          startPrice: vStart.price,
          endPrice: vEnd.price,
          legIndex
        }
      ]);
      setStudioInteractionMode('EDIT');
    },
    [
      effectiveTimeframe,
      getNextValidLowerTF,
      currentAsset,
      studioSubScenariosByKey,
      selectedAssetId
    ]
  );

  const handleStudioDoubleClickWaveLeg = useCallback(
    (legIndex: number) => {
      drillIntoStudioScenarioLeg(effectiveActiveScenario, legIndex, studioDrillStack, effectiveTimeframe);
    },
    [drillIntoStudioScenarioLeg, effectiveActiveScenario, studioDrillStack, effectiveTimeframe]
  );

  const handleStudioJumpToNode = useCallback((node: ElliottTreeScenarioNode) => {
    if (node.depth === 0) {
      setStudioDrillStack([]);
      setActiveScenarioId(node.scenarioId);
      setStudioInteractionMode('EDIT');
      return;
    }
    if (node.studioPathKeys && node.studioPathKeys.length > 0) {
      setStudioDrillStack(node.studioPathKeys);
      if (node.drillKey) {
        setStudioActiveSubIdByKey(prev => ({ ...prev, [node.drillKey!]: node.scenarioId }));
      }
      setStudioInteractionMode('EDIT');
    }
  }, []);

  const handleStudioDrillNodeLeg = useCallback(
    (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => {
      if (parentNode.depth === 0) {
        setActiveScenarioId(parentNode.scenarioId);
        drillIntoStudioScenarioLeg(parentNode.scenario, leg.legIndex, [], parentNode.timeframe);
      } else {
        const baseStack: StudioDrillEntry[] = parentNode.studioPathKeys || [];
        if (parentNode.drillKey) {
          setStudioActiveSubIdByKey(prev => ({ ...prev, [parentNode.drillKey!]: parentNode.scenarioId }));
        }
        drillIntoStudioScenarioLeg(parentNode.scenario, leg.legIndex, baseStack, parentNode.timeframe);
      }
    },
    [drillIntoStudioScenarioLeg]
  );

  const handleStudioSwitchDrillTimeframe = useCallback(
    (newTf: string) => {
      if (!currentStudioDrill) return;
      // Bahari C02 / N4: TSE Iran strictly disallows counting below 4H (1H & 15M invalid)
      if (currentAsset.marketType === 'TSE_IRAN' && (newTf === '1H' || newTf === '15M')) {
        return;
      }
      const baseKey = currentStudioDrill.key.replace(/__[^_]+$/, '');
      const nextKey = `${baseKey}__${newTf}`;
      const nextDegree = getDegreeForTimeframe(newTf);

      if (!studioSubScenariosByKey[nextKey]) {
        const buildSwitchedSubList = (legCandles: Candle[]) => {
          const { startIdx, endIdx } = resolveWindowCandleBounds(
            legCandles,
            currentStudioDrill.startTimestamp,
            currentStudioDrill.endTimestamp
          );
          const rawGenerated = RulesEngine.generateCandidateScenarios(
            legCandles,
            newTf,
            nextDegree,
            startIdx,
            currentStudioDrill.role,
            currentStudioDrill.direction,
            currentStudioDrill.parentScenarioId,
            currentStudioDrill.waveLabel,
            endIdx
          );
          return alignAndRevalidateSubwaveScenarios({
            rawScenarios: rawGenerated,
            startIdx,
            endIdx,
            candles: legCandles,
            role: currentStudioDrill.role,
            direction: currentStudioDrill.direction,
            waveLabel: currentStudioDrill.waveLabel,
            parentStartPrice: currentStudioDrill.startPrice,
            parentEndPrice: currentStudioDrill.endPrice,
            parentNodeId: currentStudioDrill.parentScenarioId,
            strictRoleIsolation: true
          });
        };

        const legCandles = getRealOrFallbackCandles(selectedAssetId, newTf, 120, {
          startTs: currentStudioDrill.startTimestamp,
          endTs: currentStudioDrill.endTimestamp
        });
        const generated = buildSwitchedSubList(legCandles);
        setStudioSubScenariosByKey(prev => ({ ...prev, [nextKey]: generated }));
        if (generated[0]) {
          setStudioActiveSubIdByKey(prev => ({ ...prev, [nextKey]: generated[0].id }));
        }

        void fetchLiveWindowCandles(currentAsset, newTf, {
          startTs: currentStudioDrill.startTimestamp,
          endTs: currentStudioDrill.endTimestamp
        }).then(remoteCandles => {
          if (!remoteCandles || remoteCandles.length < 2) return;
          const nextList = buildSwitchedSubList(remoteCandles);
          setStudioSubScenariosByKey(prev => {
            const curr = prev[nextKey];
            if (!curr || curr.some(s => s.source !== 'AI')) return prev;
            return { ...prev, [nextKey]: nextList };
          });
          if (nextList[0]) {
            setStudioActiveSubIdByKey(prev => {
              const currId = prev[nextKey];
              if (currId && nextList.some(s => s.id === currId)) return prev;
              return { ...prev, [nextKey]: nextList[0].id };
            });
          }
        });
      }

      setStudioDrillStack(prev =>
        prev.map((item, idx) =>
          idx === prev.length - 1
            ? { ...item, key: nextKey, targetTimeframe: newTf, degree: nextDegree }
            : item
        )
      );
      setStudioInteractionMode('EDIT');
    },
    [currentAsset, currentStudioDrill, studioSubScenariosByKey, selectedAssetId]
  );

  const handleStudioJumpDrillLevel = useCallback((levelIndex: number) => {
    if (levelIndex < 0) {
      setStudioDrillStack([]);
    } else {
      setStudioDrillStack(prev => prev.slice(0, levelIndex + 1));
    }
    setStudioInteractionMode('EDIT');
  }, []);

  const updateEffectiveScenarios = (updater: (list: WaveScenario[]) => WaveScenario[]) => {
    if (currentStudioDrill) {
      const drillKey = currentStudioDrill.key;
      setStudioSubScenariosByKey(prev => ({
        ...prev,
        [drillKey]: updater(prev[drillKey] || [])
      }));
    } else {
      setScenarios(updater);
    }
  };

  const toDrillContexts = (stack: StudioDrillEntry[]): DrillDownContext[] =>
    stack.map(entry => ({
      nodeId: entry.key,
      parentScenarioId: entry.parentScenarioId,
      parentScenarioName: entry.parentScenarioName,
      parentTimeframe: entry.parentTimeframe,
      targetTimeframe: entry.targetTimeframe,
      waveLabel: entry.waveLabel,
      role: entry.role,
      direction: entry.direction,
      startTimestamp: entry.startTimestamp,
      endTimestamp: entry.endTimestamp,
      startPrice: 0,
      endPrice: 0,
      degree: entry.degree,
      legIndex: entry.legIndex
    }));

  const applyStudioBottomUpSync = (editedChild: WaveScenario, updatedSubList: WaveScenario[]) => {
    const stackSnapshot = studioDrillStackRef.current;
    const drillEntry = stackSnapshot.length > 0 ? stackSnapshot[stackSnapshot.length - 1] : currentStudioDrill;
    if (!drillEntry) return;
    const synced = syncFractalHierarchyBottomUp({
      assetId: selectedAssetId,
      highestTimeframe: selectedTimeframe,
      highestCandles: candles,
      drillStack: toDrillContexts(stackSnapshot),
      editedScenario: editedChild,
      subScenariosByKey: {
        ...studioSubScenariosByKeyRef.current,
        [drillEntry.key]: updatedSubList
      },
      macroScenarios: scenariosRef.current
    });
    scenariosRef.current = synced.macroScenarios;
    studioSubScenariosByKeyRef.current = synced.subScenariosByKey;
    const nextStack = stackSnapshot.map((item, idx) =>
      synced.drillStack[idx]
        ? {
            ...item,
            startTimestamp: synced.drillStack[idx].startTimestamp,
            endTimestamp: synced.drillStack[idx].endTimestamp
          }
        : item
    );
    studioDrillStackRef.current = nextStack;
    setScenarios(synced.macroScenarios);
    setStudioSubScenariosByKey(synced.subScenariosByKey);
    setStudioDrillStack(nextStack);
  };

  const handleUpdateVertices = (newVertices: WaveVertex[], targetScenarioId?: string) => {
    const targetId = targetScenarioId || effectiveActiveScenario?.id;
    const latestRoots = scenariosRef.current;
    const latestSubMap = studioSubScenariosByKeyRef.current;

    if (currentStudioDrill && (latestSubMap[currentStudioDrill.key] || []).some(s => s.id === targetId)) {
      const list = latestSubMap[currentStudioDrill.key] || [];
      const bounds = resolveWindowCandleBounds(
        effectiveCandles,
        currentStudioDrill.startTimestamp,
        currentStudioDrill.endTimestamp
      );
      let editedChild: WaveScenario | null = null;
      let skipSyncForScratch = false;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId) return sc;
        const isManualScratch = studioInteractionMode === 'DRAW_SCRATCH' && sc.source === 'MANUAL_DRAW';
        if (isManualScratch) skipSyncForScratch = true;
        const alignedVerts = isManualScratch
          ? newVertices
          : alignSubwaveToParentInterval(
              newVertices,
              bounds.startIdx,
              bounds.endIdx,
              effectiveCandles
            );
        const val = RulesEngine.validateStructure(
          sc.patternType,
          alignedVerts,
          sc.direction,
          currentStudioDrill.role,
          currentStudioDrill.waveLabel,
          effectiveCandles
        );
        editedChild = RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            vertices: alignedVerts,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          effectiveCandles
        );
        return editedChild;
      });
      if (editedChild && !skipSyncForScratch) {
        applyStudioBottomUpSync(editedChild, updatedList);
      } else {
        const nextSub = { ...latestSubMap, [currentStudioDrill.key]: updatedList };
        studioSubScenariosByKeyRef.current = nextSub;
        setStudioSubScenariosByKey(nextSub);
      }
      return;
    }

    if (latestRoots.some(s => s.id === targetId)) {
      let editedRoot: WaveScenario | null = null;
      const nextRoots = latestRoots.map(sc => {
        if (sc.id !== targetId) return sc;
        const val = RulesEngine.validateStructure(sc.patternType, newVertices, sc.direction, 'ROOT', '', candles);
        editedRoot = RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            vertices: newVertices,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          candles
        );
        return editedRoot;
      });
      scenariosRef.current = nextRoots;
      setScenarios(nextRoots);
      if (editedRoot) {
        const topDown = syncFractalHierarchyTopDown({
          assetId: selectedAssetId,
          parentScenario: editedRoot,
          parentNodeKeyOrId: 'ROOT',
          subScenariosByKey: latestSubMap
        });
        studioSubScenariosByKeyRef.current = topDown.subScenariosByKey;
        setStudioSubScenariosByKey(topDown.subScenariosByKey);
      }
      return;
    }

    // Fallback: targetScenarioId lives in another drilled sub-branch
    for (const [key, list] of Object.entries(latestSubMap)) {
      if (!list.some(s => s.id === targetId)) continue;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId) return sc;
        const branchCandles = multiTfData[sc.timeframe] || effectiveCandles;
        const role = sc.parentLegLabel ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel) : 'ROOT';
        const val = RulesEngine.validateStructure(sc.patternType, newVertices, sc.direction, role, sc.parentLegLabel || '', branchCandles);
        return RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            vertices: newVertices,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          branchCandles
        );
      });
      const nextSub = { ...latestSubMap, [key]: updatedList };
      studioSubScenariosByKeyRef.current = nextSub;
      setStudioSubScenariosByKey(nextSub);
      return;
    }
  };

  const handlePatternChange = (newPattern: PatternFamily, targetScenarioId?: string) => {
    const targetId = targetScenarioId || effectiveActiveScenario.id;
    const latestRoots = scenariosRef.current;
    const latestSubMap = studioSubScenariosByKeyRef.current;
    setScenarioCreationError(null);

    if (currentStudioDrill && (latestSubMap[currentStudioDrill.key] || []).some(s => s.id === targetId)) {
      const list = latestSubMap[currentStudioDrill.key] || [];
      let editedChild: WaveScenario | null = null;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId || sc.isLocked) return sc;
        const adaptedVertices = adaptVerticesForPatternTransition(
          sc.vertices,
          sc.patternType,
          newPattern,
          currentStudioDrill.role
        );
        const val = RulesEngine.validateStructure(
          newPattern,
          adaptedVertices,
          sc.direction,
          currentStudioDrill.role,
          currentStudioDrill.waveLabel,
          effectiveCandles
        );
        editedChild = RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: newPattern,
            vertices: adaptedVertices,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: 'USER_EDITED'
          },
          val,
          effectiveCandles
        );
        return editedChild;
      });
      if (editedChild) {
        applyStudioBottomUpSync(editedChild, updatedList);
      } else {
        const nextSub = { ...latestSubMap, [currentStudioDrill.key]: updatedList };
        studioSubScenariosByKeyRef.current = nextSub;
        setStudioSubScenariosByKey(nextSub);
      }
      return;
    }

    if (latestRoots.some(s => s.id === targetId)) {
      const nextRoots = latestRoots.map(sc => {
        if (sc.id !== targetId || sc.isLocked) return sc;
        const adaptedVertices = adaptVerticesForPatternTransition(sc.vertices, sc.patternType, newPattern, 'ROOT');
        const val = RulesEngine.validateStructure(newPattern, adaptedVertices, sc.direction, 'ROOT', '', candles);
        return RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: newPattern,
            vertices: adaptedVertices,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: 'USER_EDITED'
          },
          val,
          candles
        );
      });
      scenariosRef.current = nextRoots;
      setScenarios(nextRoots);
      return;
    }

    // Fallback: targetScenarioId lives in another drilled sub-branch
    for (const [key, list] of Object.entries(latestSubMap)) {
      if (!list.some(s => s.id === targetId)) continue;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId || sc.isLocked) return sc;
        const branchCandles = multiTfData[sc.timeframe] || effectiveCandles;
        const role = sc.parentLegLabel ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel) : 'ROOT';
        const adaptedVertices = adaptVerticesForPatternTransition(sc.vertices, sc.patternType, newPattern, role);
        const val = RulesEngine.validateStructure(newPattern, adaptedVertices, sc.direction, role, sc.parentLegLabel || '', branchCandles);
        return RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: newPattern,
            vertices: adaptedVertices,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: 'USER_EDITED'
          },
          val,
          branchCandles
        );
      });
      const nextSub = { ...latestSubMap, [key]: updatedList };
      studioSubScenariosByKeyRef.current = nextSub;
      setStudioSubScenariosByKey(nextSub);
      return;
    }
  };

  const handleValidateScenario = (id: string, summary: ValidationSummary) => {
    const latestRoots = scenariosRef.current;
    const latestSubMap = studioSubScenariosByKeyRef.current;

    if (currentStudioDrill && (latestSubMap[currentStudioDrill.key] || []).some(s => s.id === id)) {
      const list = latestSubMap[currentStudioDrill.key] || [];
      let validatedChild: WaveScenario | null = null;
      const updatedList = list.map(sc => {
        if (sc.id !== id) return sc;
        validatedChild = RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: summary.patternType,
            validityScore: summary.validityScore,
            idealnessScore: summary.idealnessScore,
            confidenceScore: summary.confidenceScore,
            invalidationPrice: summary.invalidationPrice,
            targets: summary.targets,
            rulesResults: summary.rules
          },
          summary,
          effectiveCandles
        );
        return validatedChild;
      });
      if (validatedChild) {
        applyStudioBottomUpSync(validatedChild, updatedList);
      } else {
        const nextSub = { ...latestSubMap, [currentStudioDrill.key]: updatedList };
        studioSubScenariosByKeyRef.current = nextSub;
        setStudioSubScenariosByKey(nextSub);
      }
      return;
    }

    if (latestRoots.some(s => s.id === id)) {
      const nextRoots = latestRoots.map(sc =>
        sc.id === id
          ? RulesEngine.withScenarioValidationMetadata(
              {
                ...sc,
                patternType: summary.patternType,
                validityScore: summary.validityScore,
                idealnessScore: summary.idealnessScore,
                confidenceScore: summary.confidenceScore,
                invalidationPrice: summary.invalidationPrice,
                targets: summary.targets,
                rulesResults: summary.rules
              },
              summary,
              candles
            )
          : sc
      );
      scenariosRef.current = nextRoots;
      setScenarios(nextRoots);
      return;
    }

    for (const [key, list] of Object.entries(latestSubMap)) {
      if (!list.some(s => s.id === id)) continue;
      const updatedList = list.map(sc => {
        if (sc.id !== id) return sc;
        const branchCandles = multiTfData[sc.timeframe] || effectiveCandles;
        return RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: summary.patternType,
            validityScore: summary.validityScore,
            idealnessScore: summary.idealnessScore,
            confidenceScore: summary.confidenceScore,
            invalidationPrice: summary.invalidationPrice,
            targets: summary.targets,
            rulesResults: summary.rules
          },
          summary,
          branchCandles
        );
      });
      const nextSub = { ...latestSubMap, [key]: updatedList };
      studioSubScenariosByKeyRef.current = nextSub;
      setStudioSubScenariosByKey(nextSub);
      return;
    }
  };

  const handleToggleLock = (id?: string) => {
    const targetId = id || effectiveActiveScenario.id;
    updateEffectiveScenarios(prev => prev.map(sc => (sc.id === targetId ? { ...sc, isLocked: !sc.isLocked } : sc)));
  };

  const handleTogglePin = (id: string) => {
    updateEffectiveScenarios(prev =>
      prev.map(sc => (sc.id === id ? { ...sc, isPinned: !sc.isPinned } : sc))
    );
  };

  const handleRenameScenario = (id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    updateEffectiveScenarios(prev =>
      prev.map(sc => (sc.id === id ? { ...sc, name: trimmed } : sc))
    );
  };

  const handleSetPrimaryScenario = (id: string) => {
    updateEffectiveScenarios(prev =>
      prev.map(sc => ({ ...sc, isPrimary: sc.id === id }))
    );
    if (currentStudioDrill) {
      setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: id }));
    } else {
      setActiveScenarioId(id);
    }
  };

  const handleDiscardSavedDraftAndResetAll = () => {
    clearDraft();
    clearScenarioOverlayFlagsStore();
    setRestoredDraftNotice(null);
    setWizardDraftByAsset({});
    setStudioCacheByAssetTf({});
    setStudioOverlayFlagsByScenarioId({});
    setWizardResetCounter(c => c + 1);
    const next = buildStudioScenarios(candles, selectedTimeframe);
    setScenarios(next);
    setActiveScenarioId(next[0]?.id || '');
    setStudioDrillStack([]);
    setStudioSubScenariosByKey({});
    setStudioActiveSubIdByKey({});
  };

  const handleReset = () => {
    setRestoredDraftNotice(null);
    if (appMode === 'WIZARD') {
      clearScenarioOverlayFlagsStore(`wizard::${selectedAssetId}::`);
      setWizardDraftByAsset(prev => {
        const next = { ...prev };
        delete next[selectedAssetId];
        return next;
      });
      setWizardResetCounter(c => c + 1);
    } else if (appMode === 'STUDIO') {
      const key = makeStudioKey(selectedAssetId, selectedTimeframe);
      clearScenarioOverlayFlagsStore(key);
      setStudioCacheByAssetTf(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setStudioOverlayFlagsByScenarioId({});
      const next = buildStudioScenarios(candles, selectedTimeframe);
      setScenarios(next);
      setActiveScenarioId(next[0]?.id || '');
      setStudioDrillStack([]);
      setStudioSubScenariosByKey({});
      setStudioActiveSubIdByKey({});
    }
    setIsResetConfirmOpen(false);
  };

  const handleSelectDegree = (degree: WaveDegree) => {
    const targetId = effectiveActiveScenario.id;
    updateEffectiveScenarios(prev => prev.map(sc => (sc.id === targetId ? { ...sc, degree } : sc)));
  };

  const handlePromoteScenarioDegree = (scenarioId?: string) => {
    const targetId = scenarioId || effectiveActiveScenario?.id;
    if (!targetId) return;
    updateEffectiveScenarios(prev =>
      prev.map(sc => {
        if (sc.id !== targetId || sc.degree === 'SUPER_CYCLE') return sc;
        const promotedDegree = getHigherDegree(sc.degree);
        const relabeledVertices = relabelVerticesForDegree(sc.vertices, promotedDegree);
        const val = currentStudioDrill
          ? RulesEngine.validateStructure(
              sc.patternType,
              relabeledVertices,
              sc.direction,
              currentStudioDrill.role,
              currentStudioDrill.waveLabel,
              effectiveCandles
            )
          : RulesEngine.validateStructure(sc.patternType, relabeledVertices, sc.direction, 'ROOT', '', effectiveCandles);
        return {
          ...sc,
          degree: promotedDegree,
          vertices: relabeledVertices,
          validityScore: val.validityScore,
          idealnessScore: val.idealnessScore,
          confidenceScore: val.confidenceScore,
          invalidationPrice: val.invalidationPrice,
          targets: val.targets,
          rulesResults: val.rules,
          source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
        };
      })
    );
  };

  const handleBranchScenario = (branchName: string, degree: WaveDegree) => {
    const creationCheck = RulesEngine.validateScenarioCreation(
      {
        patternType: effectiveActiveScenario.patternType,
        vertices: effectiveActiveScenario.vertices
      },
      effectiveCandles
    );
    if (!creationCheck.allowed) {
      setScenarioCreationError(creationCheck.reasonFa);
      return;
    }
    setScenarioCreationError(null);
    const newId = `sc_branch_${Date.now()}`;
    const newScenario: WaveScenario = {
      ...effectiveActiveScenario,
      id: newId,
      name: `${effectiveActiveScenario.name} (${branchName})`,
      color: SCENARIO_COLORS[effectiveScenarios.length % SCENARIO_COLORS.length],
      isPrimary: false,
      isLocked: false,
      degree,
      source: 'USER_EDITED'
    };
    updateEffectiveScenarios(prev => [...prev, newScenario]);
    if (currentStudioDrill) {
      setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: newId }));
    } else {
      setActiveScenarioId(newId);
    }
  };

  const handleDuplicateScenario = (id: string) => {
    const target = effectiveScenarios.find(s => s.id === id);
    if (!target) return;
    const creationCheck = RulesEngine.validateScenarioCreation(
      { patternType: target.patternType, vertices: target.vertices },
      effectiveCandles
    );
    if (!creationCheck.allowed) {
      setScenarioCreationError(creationCheck.reasonFa);
      return;
    }
    setScenarioCreationError(null);
    const newId = `sc_${Date.now()}`;
    const copy: WaveScenario = {
      ...target,
      id: newId,
      name: `${target.name} (نسخه کپی)`,
      color: SCENARIO_COLORS[effectiveScenarios.length % SCENARIO_COLORS.length],
      isPrimary: false,
      isLocked: false
    };
    updateEffectiveScenarios(prev => [...prev, copy]);
    if (currentStudioDrill) {
      setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: newId }));
    } else {
      setActiveScenarioId(newId);
    }
  };

  const handleDeleteScenario = (id: string) => {
    if (effectiveScenarios.length <= 1) return;
    const remaining = effectiveScenarios.filter(s => s.id !== id);
    updateEffectiveScenarios(() => remaining);
    setStudioOverlayIds(prev => prev.filter(x => x !== id));
    if (effectiveActiveScenario.id === id && remaining[0]) {
      if (currentStudioDrill) {
        setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: remaining[0].id }));
      } else {
        setActiveScenarioId(remaining[0].id);
      }
    }
  };

  const handleDeleteBatchScenarios = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const remaining = deleteScenariosByIds(effectiveScenarios, ids);
    updateEffectiveScenarios(() => remaining);
    setStudioOverlayIds(prev => prev.filter(x => !idSet.has(x)));
    if (idSet.has(effectiveActiveScenario.id) || !remaining.some(s => s.id === effectiveActiveScenario.id)) {
      const nextActiveId = remaining[0]?.id || '';
      if (currentStudioDrill) {
        setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: nextActiveId }));
      } else {
        setActiveScenarioId(nextActiveId);
      }
    }
  };

  const handleValidateBatchScenarios = (
    items: Array<{ id: string; summary: ValidationSummary }>
  ) => {
    if (items.length === 0) return;
    const summaryById = new Map<string, ValidationSummary>(
      items.map(item => [item.id, item.summary])
    );

    if (currentStudioDrill) {
      const list = studioSubScenariosByKey[currentStudioDrill.key] || [];
      let syncTarget: WaveScenario | null = null;
      const updatedList = list.map(sc => {
        const summary = summaryById.get(sc.id);
        if (!summary) return sc;
        const nextSc = RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: summary.patternType,
            validityScore: summary.validityScore,
            idealnessScore: summary.idealnessScore,
            confidenceScore: summary.confidenceScore,
            invalidationPrice: summary.invalidationPrice,
            targets: summary.targets,
            rulesResults: summary.rules
          },
          summary,
          effectiveCandles
        );
        if (sc.id === effectiveActiveScenario.id || !syncTarget) {
          syncTarget = nextSc;
        }
        return nextSc;
      });
      if (syncTarget) {
        applyStudioBottomUpSync(syncTarget, updatedList);
      } else {
        setStudioSubScenariosByKey(prev => ({ ...prev, [currentStudioDrill.key]: updatedList }));
      }
      return;
    }

    setScenarios(prev =>
      prev.map(sc => {
        const summary = summaryById.get(sc.id);
        if (!summary) return sc;
        return RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            patternType: summary.patternType,
            validityScore: summary.validityScore,
            idealnessScore: summary.idealnessScore,
            confidenceScore: summary.confidenceScore,
            invalidationPrice: summary.invalidationPrice,
            targets: summary.targets,
            rulesResults: summary.rules
          },
          summary,
          candles
        );
      })
    );
  };

  const handleRegenerateScenarios = (
    category: 'ALL' | ScenarioCategory = 'ALL',
    options?: { replaceOnlyIds?: string[]; preferValidCandidates?: boolean }
  ) => {
    setScenarioCreationError(null);
    if (currentStudioDrill) {
      const { startIdx, endIdx } = resolveWindowCandleBounds(
        effectiveCandles,
        currentStudioDrill.startTimestamp,
        currentStudioDrill.endTimestamp
      );
      const rawGenerated = RulesEngine.generateCandidateScenarios(
        effectiveCandles,
        currentStudioDrill.targetTimeframe,
        currentStudioDrill.degree,
        startIdx,
        currentStudioDrill.role,
        currentStudioDrill.direction,
        currentStudioDrill.parentScenarioId,
        currentStudioDrill.waveLabel,
        endIdx
      );
      const freshSubs = alignAndRevalidateSubwaveScenarios({
        rawScenarios: rawGenerated,
        startIdx,
        endIdx,
        candles: effectiveCandles,
        role: currentStudioDrill.role,
        direction: currentStudioDrill.direction,
        waveLabel: currentStudioDrill.waveLabel,
        parentStartPrice: currentStudioDrill.startPrice,
        parentEndPrice: currentStudioDrill.endPrice,
        parentNodeId: currentStudioDrill.parentScenarioId,
        strictRoleIsolation: true
      });

      const merged = mergeRegeneratedCategoryScenarios({
        existingScenarios: effectiveScenarios,
        freshCandidates: freshSubs,
        category,
        replaceOnlyIds: options?.replaceOnlyIds,
        preferValidCandidates: options?.preferValidCandidates
      });
      setStudioSubScenariosByKey(prev => ({
        ...prev,
        [currentStudioDrill.key]: merged.scenarios
      }));
      if (merged.scenarios[0]) {
        const activeStillExists = merged.scenarios.some(s => s.id === effectiveActiveScenario.id);
        if (!activeStillExists) {
          setStudioActiveSubIdByKey(prev => ({
            ...prev,
            [currentStudioDrill.key]: merged.scenarios[0].id
          }));
        }
      }
      return;
    }

    const freshRoots = buildStudioScenarios(candles, selectedTimeframe);
    const merged = mergeRegeneratedCategoryScenarios({
      existingScenarios: scenarios,
      freshCandidates: freshRoots,
      category,
      replaceOnlyIds: options?.replaceOnlyIds,
      preferValidCandidates: options?.preferValidCandidates
    });
    const scopeKey = makeStudioKey(selectedAssetId, selectedTimeframe);
    const migratedFlags = migrateOverlayFlagsAcrossScenarioRefresh(
      scenarios,
      merged.scenarios,
      studioOverlayFlagsRef.current,
      scopeKey
    );
    setStudioOverlayFlagsByScenarioId(migratedFlags);
    setScenarios(merged.scenarios);
    if (merged.scenarios[0]) {
      setActiveScenarioId(prev =>
        merged.scenarios.some(s => s.id === prev) ? prev : merged.scenarios[0].id
      );
    } else {
      setActiveScenarioId('');
    }
  };

  const handleNewScenario = (scratch = false) => {
    const newId = `sc_user_${Date.now()}`;
    const verts = scratch ? [] : effectiveActiveScenario.vertices;
    const parentRole = currentStudioDrill?.role || 'ROOT';
    const parentDir = currentStudioDrill?.direction || 'BULLISH';
    const defaultPattern: PatternFamily = parentRole === 'CORRECTIVE' ? 'ZIGZAG' : 'IDEAL_CYCLE';
    if (!scratch && verts.length >= 3) {
      const creationCheck = RulesEngine.validateScenarioCreation(
        {
          patternType: effectiveActiveScenario.patternType === 'COMPLEX_COMBINATION' ? 'COMPLEX_COMBINATION' : defaultPattern,
          vertices: verts
        },
        effectiveCandles
      );
      if (!creationCheck.allowed) {
        setScenarioCreationError(creationCheck.reasonFa);
        return;
      }
    }
    setScenarioCreationError(null);
    const val = currentStudioDrill
      ? RulesEngine.validateStructure(defaultPattern, verts, parentDir, parentRole, currentStudioDrill.waveLabel)
      : RulesEngine.validateStructure(defaultPattern, verts, parentDir);
    const newSc: WaveScenario = {
      id: newId,
      name: `سناریوی دستی ${effectiveScenarios.length + 1}`,
      color: SCENARIO_COLORS[effectiveScenarios.length % SCENARIO_COLORS.length],
      isPrimary: false,
      isLocked: false,
      isSelectedForTree: true,
      patternType: defaultPattern,
      degree: getDegreeForTimeframe(effectiveTimeframe),
      direction: parentDir,
      vertices: verts,
      currentWave: 'شمارش دستی کاربر',
      completionPercentage: 50,
      validityScore: val.validityScore,
      idealnessScore: val.idealnessScore,
      confidenceScore: val.confidenceScore,
      invalidationPrice: val.invalidationPrice,
      targets: val.targets,
      rulesResults: val.rules,
      source: 'MANUAL_DRAW',
      timeframe: effectiveTimeframe,
      parentNodeId: currentStudioDrill?.parentScenarioId,
      parentLegLabel: currentStudioDrill?.waveLabel
    };
    updateEffectiveScenarios(prev => [...prev, newSc]);
    if (currentStudioDrill) {
      setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: newId }));
    } else {
      setActiveScenarioId(newId);
    }
    if (scratch) setStudioInteractionMode('DRAW_SCRATCH');
  };

  const handleDirectionChange = (newDirection: WaveDirection) => {
    const targetId = effectiveActiveScenario.id;
    if (currentStudioDrill) {
      const list = studioSubScenariosByKey[currentStudioDrill.key] || [];
      let editedChild: WaveScenario | null = null;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId) return sc;
        const val = RulesEngine.validateStructure(
          sc.patternType,
          sc.vertices,
          newDirection,
          currentStudioDrill.role,
          currentStudioDrill.waveLabel,
          effectiveCandles
        );
        editedChild = RulesEngine.withScenarioValidationMetadata(
          {
            ...sc,
            direction: newDirection,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          effectiveCandles
        );
        return editedChild;
      });
      if (editedChild) {
        applyStudioBottomUpSync(editedChild, updatedList);
      } else {
        setStudioSubScenariosByKey(prev => ({ ...prev, [currentStudioDrill.key]: updatedList }));
      }
      return;
    }

    let editedRoot: WaveScenario | null = null;
    const nextRoots = scenarios.map(sc => {
      if (sc.id !== targetId) return sc;
      const val = RulesEngine.validateStructure(sc.patternType, sc.vertices, newDirection, 'ROOT', '', candles);
      editedRoot = RulesEngine.withScenarioValidationMetadata(
        {
          ...sc,
          direction: newDirection,
          validityScore: val.validityScore,
          idealnessScore: val.idealnessScore,
          confidenceScore: val.confidenceScore,
          invalidationPrice: val.invalidationPrice,
          targets: val.targets,
          rulesResults: val.rules,
          source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
        },
        val,
        candles
      );
      return editedRoot;
    });
    setScenarios(nextRoots);
    if (editedRoot) {
      const topDown = syncFractalHierarchyTopDown({
        assetId: selectedAssetId,
        parentScenario: editedRoot,
        parentNodeKeyOrId: 'ROOT',
        subScenariosByKey: studioSubScenariosByKey
      });
      setStudioSubScenariosByKey(topDown.subScenariosByKey);
    }
  };

  const handleCreateCustomScenarioWithPattern = (
    pattern: PatternFamily,
    vertices: WaveVertex[],
    customName?: string
  ) => {
    if (pattern === 'COMPLEX_COMBINATION' && vertices.length >= 3) {
      const check = RulesEngine.validateScenarioCreation(
        { patternType: pattern, vertices },
        effectiveCandles
      );
      if (!check.allowed) {
        setScenarioCreationError(check.reasonFa);
        return;
      }
    }
    setScenarioCreationError(null);
    const parentRole = currentStudioDrill?.role || 'ROOT';
    const safePattern: PatternFamily =
      currentStudioDrill && !isPatternAllowedForRole(pattern, parentRole)
        ? parentRole === 'CORRECTIVE'
          ? 'ZIGZAG'
          : 'IDEAL_CYCLE'
        : pattern;
    const inferDir: WaveDirection =
      vertices.length >= 2
        ? vertices[1].price >= vertices[0].price
          ? 'BULLISH'
          : 'BEARISH'
        : currentStudioDrill?.direction || effectiveActiveScenario.direction || 'BULLISH';
    const newId = `sc_tv_${Date.now()}`;
    const val = currentStudioDrill
      ? RulesEngine.validateStructure(
          safePattern,
          vertices,
          inferDir,
          parentRole,
          currentStudioDrill.waveLabel,
          effectiveCandles
        )
      : RulesEngine.validateStructure(safePattern, vertices, inferDir, 'ROOT', '', effectiveCandles);
    const baseSc: WaveScenario = {
      id: newId,
      name: customName
        ? `${customName} (${effectiveScenarios.length + 1})`
        : `سناریوی دستی ${effectiveScenarios.length + 1}`,
      color: SCENARIO_COLORS[effectiveScenarios.length % SCENARIO_COLORS.length],
      isPrimary: false,
      isLocked: false,
      isSelectedForTree: true,
      patternType: safePattern,
      degree: getDegreeForTimeframe(effectiveTimeframe),
      direction: inferDir,
      vertices,
      currentWave: vertices.length >= 2 ? 'الگوی ترسیم‌شده' : 'ترسیم نقطه به نقطه',
      completionPercentage: vertices.length >= 2 ? 75 : 15,
      validityScore: val.validityScore,
      idealnessScore: val.idealnessScore,
      confidenceScore: val.confidenceScore,
      invalidationPrice: val.invalidationPrice,
      targets: val.targets,
      rulesResults: val.rules,
      source: 'MANUAL_DRAW',
      timeframe: effectiveTimeframe,
      parentNodeId: currentStudioDrill?.parentScenarioId,
      parentLegLabel: currentStudioDrill?.waveLabel
    };
    const finalSc = RulesEngine.withScenarioValidationMetadata(baseSc, val, effectiveCandles);
    updateEffectiveScenarios(prev => [...prev, finalSc]);
    if (currentStudioDrill) {
      setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: newId }));
    } else {
      setActiveScenarioId(newId);
    }
    setStudioInteractionMode(vertices.length === 0 ? 'DRAW_SCRATCH' : 'EDIT');
  };

  const studioAuditBindingPayload = useMemo(
    () =>
      appMode === 'STUDIO'
        ? {
            bindingKey: `studio::${selectedAssetId}::${effectiveTimeframe}::${currentStudioDrill?.key || 'ROOT'}::${effectiveActiveScenario.id}`,
            scenario: effectiveActiveScenario,
            scenarios: effectiveScenarios,
            candles: effectiveCandles,
            candlesByTf: multiTfData,
            marketType: currentAsset.marketType,
            timeframe: effectiveTimeframe,
            parentRole: (currentStudioDrill?.role || 'ROOT') as WaveRole,
            parentWaveLabel: currentStudioDrill?.waveLabel || '',
            onSelectScenario: (id: string) => {
              if (currentStudioDrill) {
                setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: id }));
              } else {
                setActiveScenarioId(id);
              }
            },
            onApplyPattern: (pattern: PatternFamily, targetId?: string) =>
              handlePatternChange(pattern, targetId),
            onApplyVertices: (verts: WaveVertex[], targetId?: string) =>
              handleUpdateVertices(verts, targetId),
            onValidationComplete: (summary: ValidationSummary, targetId?: string) =>
              handleValidateScenario(targetId || effectiveActiveScenario.id, summary),
            onHighlightLeg: setStudioHoveredLegIndex,
            onPromoteDegree: () => handlePromoteScenarioDegree(effectiveActiveScenario.id),
            onSelectTimeframe: (tf: string) => {
              setStudioDrillStack([]);
              setSelectedTimeframe(tf);
            },
            onUnlock: () => handleToggleLock()
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      appMode,
      selectedAssetId,
      effectiveTimeframe,
      currentStudioDrill,
      effectiveActiveScenario,
      effectiveScenarios,
      effectiveCandles,
      multiTfData,
      currentAsset.marketType
    ]
  );
  useRegisterAppAuditBinding(appMode === 'STUDIO', studioAuditBindingPayload);

  useEffect(() => {
    if (appMode !== 'STUDIO') {
      auditCtx?.clearLiveBindingByPrefix('studio::');
    }
  }, [appMode, auditCtx]);

  const isAuditHorizontalDock =
    auditCtx?.isOpen &&
    (auditCtx.prefs.mode === 'DOCK_TOP' || auditCtx.prefs.mode === 'DOCK_BOTTOM');

  const handleToggleAuditPanel = useCallback(() => {
    auditCtx?.toggleAudit();
  }, [auditCtx]);

  // Global Pro Trader Keyboard Shortcuts (ignored while typing inside form inputs)
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
        return;
      }

      if (isEditable || e.ctrlKey || e.metaKey) return;

      if (e.altKey) {
        const k = e.key.toLowerCase();
        if (k === '1') {
          e.preventDefault();
          setAppMode('WIZARD');
        } else if (k === '2') {
          e.preventDefault();
          setAppMode('AI_ADVISOR');
        } else if (k === '3') {
          e.preventDefault();
          setAppMode('STUDIO');
        } else if (k === '4') {
          e.preventDefault();
          setAppMode('MCP_API');
        } else if (k === '5') {
          e.preventDefault();
          setAppMode('DOCS');
        } else if (k === 'a') {
          e.preventDefault();
          handleToggleAuditPanel();
        } else if (k === 't') {
          e.preventDefault();
          toggleColorMode();
        } else if (k === 'r') {
          e.preventDefault();
          setIsPositionCalcOpen(prev => !prev);
        } else if (k === 'e') {
          e.preventDefault();
          openArchiveModal('EXPORT');
        }
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [handleToggleAuditPanel, toggleColorMode, openArchiveModal]);

  const handleApplyAiWizardCommand = useCallback(
    (
      command: AiWizardSyncCommand,
      opts?: { forecast?: MultiTimeframeForecastDto | null; source?: AiWizardSyncEvent['source'] }
    ) => {
      const existingDraft = wizardDraftByAsset[currentAsset.id] || null;
      const effectiveForecast = opts?.forecast ?? latestAiForecastByAsset[currentAsset.id] ?? null;
      const res = applyAiWizardCommand(
        command,
        currentAsset,
        multiTfData,
        existingDraft,
        effectiveForecast,
        opts?.source || 'AI_AUTOPILOT'
      );
      setWizardDraftByAsset(prev => ({ ...prev, [currentAsset.id]: res.draft }));
      setWizardExternalSyncNonce(n => n + 1);
      if (res.events.length > 0) {
        setAiWizardSyncJournal(prev => [...res.events, ...prev].slice(0, 60));
      }
      return { prunedCount: res.prunedCount, events: res.events };
    },
    [currentAsset, latestAiForecastByAsset, multiTfData, wizardDraftByAsset]
  );

  const handleSelectAssetFromAi = useCallback(
    (incoming: { assetId: string; symbol: string; name: string; marketType: MarketType }) => {
      const existing = allAvailableAssets.find(a => a.id === incoming.assetId);
      if (!existing) {
        const isTse = incoming.marketType === 'TSE_IRAN';
        const dynamicAsset: MarketAssetConfig = {
          id: incoming.assetId,
          symbol: incoming.symbol,
          name: incoming.name,
          marketType: incoming.marketType,
          timeframes: isTse ? ['1M', '1W', '1D', '4H'] : ['1M', '1W', '1D', '4H', '1H', '15M'],
          maxAllowedDegree: isTse ? 4 : 6,
          descriptionFa: `نماد همگام‌شده از پیش‌بین هوش مصنوعی (${incoming.symbol})`
        };
        registerCustomMarketAsset(dynamicAsset);
        setCustomAssets(prev => [dynamicAsset, ...prev.filter(a => a.id !== dynamicAsset.id)].slice(0, 12));
      }
      setSelectedAssetId(incoming.assetId);
      if (incoming.marketType === 'TSE_IRAN' && (selectedTimeframe === '1H' || selectedTimeframe === '15M')) {
        setSelectedTimeframe('1D');
      }
    },
    [allAvailableAssets, selectedTimeframe]
  );

  const handleOpenWizardAtStepFromAi = useCallback(
    (targetStep?: 1 | 2 | 3) => {
      if (targetStep) {
        const existing = wizardDraftByAsset[currentAsset.id];
        const needsAutopilotForTarget =
          targetStep >= 2 &&
          (!existing ||
            existing.macroScenarios.length === 0 ||
            (targetStep === 3 && existing.fractalTreeNodes.length === 0));

        if (needsAutopilotForTarget) {
          const effectiveForecast = latestAiForecastByAsset[currentAsset.id] ?? null;
          const res = applyAiWizardCommand(
            {
              action: 'FULL_AUTOPILOT',
              reasonFa: `آماده‌سازی خودکار ساختار و نمودار برای گام ${targetStep} ویزارد`
            },
            currentAsset,
            multiTfData,
            existing || null,
            effectiveForecast,
            'AI_AUTOPILOT'
          );
          const resolvedStep: 1 | 2 | 3 =
            targetStep === 3 && res.draft.fractalTreeNodes.length === 0
              ? res.draft.macroScenarios.length > 0
                ? 2
                : 1
              : targetStep === 2 && res.draft.macroScenarios.length === 0
              ? 1
              : targetStep;
          setWizardDraftByAsset(prev => ({
            ...prev,
            [currentAsset.id]: {
              ...res.draft,
              step: resolvedStep,
              drillStack: [],
              lastAccessedAt: Date.now()
            }
          }));
          setWizardExternalSyncNonce(n => n + 1);
          if (res.events.length > 0) {
            setAiWizardSyncJournal(prev => [...res.events, ...prev].slice(0, 60));
          }
        } else if (existing && existing.step !== targetStep) {
          setWizardDraftByAsset(prev => ({
            ...prev,
            [currentAsset.id]: { ...existing, step: targetStep, lastAccessedAt: Date.now() }
          }));
          setWizardExternalSyncNonce(n => n + 1);
        }
      }
      setAppMode('WIZARD');
    },
    [currentAsset, latestAiForecastByAsset, multiTfData, wizardDraftByAsset]
  );

  const handleOpenInStudioFromAi = useCallback(
    (assetId: string, timeframe: string, marketType?: MarketType, symbol?: string, name?: string) => {
      const resolvedAsset =
        allAvailableAssets.find(a => a.id === assetId) ||
        (marketType && symbol
          ? {
              id: assetId,
              symbol,
              name: name || symbol,
              marketType,
              timeframes: marketType === 'TSE_IRAN' ? ['1M', '1W', '1D', '4H'] : ['1M', '1W', '1D', '4H', '1H', '15M'],
              maxAllowedDegree: marketType === 'TSE_IRAN' ? 4 : 6,
              descriptionFa: `نماد همگام‌شده از پیش‌بین هوش مصنوعی (${symbol})`
            }
          : currentAsset);

      if (marketType && symbol) {
        handleSelectAssetFromAi({ assetId, symbol, name: name || symbol, marketType });
      } else {
        setSelectedAssetId(assetId);
      }

      const existingDraft = wizardDraftByAsset[assetId] || null;
      const effectiveForecast = latestAiForecastByAsset[assetId] ?? null;

      // Ensure Wizard has populated macro scenarios & fractal tree before opening
      let targetDraft = existingDraft;
      let syncEvents: AiWizardSyncEvent[] = [];
      const needsHydration =
        !targetDraft ||
        targetDraft.macroScenarios.length === 0 ||
        targetDraft.fractalTreeNodes.length === 0;

      if (needsHydration) {
        const tfData = assetId === currentAsset.id ? multiTfData : {};
        const res = applyAiWizardCommand(
          {
            action: 'FULL_AUTOPILOT',
            reasonFa: `نمایش مستقیم ساختار امواج تایم‌فریم ${timeframe} در تب ویزارد`
          },
          resolvedAsset,
          tfData,
          targetDraft,
          effectiveForecast,
          'AI_FORECAST'
        );
        targetDraft = res.draft;
        syncEvents = res.events;
      }

      if (targetDraft) {
        // Find if the fractal tree already contains a drilled branch matching the clicked timeframe
        const findBranchForTf = (nodes: typeof targetDraft.fractalTreeNodes): (typeof targetDraft.fractalTreeNodes)[number] | null => {
          for (const node of nodes) {
            if (node.timeframe === timeframe && node.drillStackPath && node.drillStackPath.length > 0) {
              return node;
            }
            if (node.children && node.children.length > 0) {
              const found = findBranchForTf(node.children);
              if (found) return found;
            }
          }
          return null;
        };

        const matchedSubBranch = findBranchForTf(targetDraft.fractalTreeNodes || []);
        const nextStep: 1 | 2 | 3 =
          targetDraft.fractalTreeNodes.length > 0
            ? 3
            : targetDraft.macroScenarios.length > 0
            ? 2
            : 1;

        const nextActiveSubIdByKey = { ...(targetDraft.activeSubIdByKey || {}) };
        if (matchedSubBranch?.drillKey && matchedSubBranch.scenarioId) {
          nextActiveSubIdByKey[matchedSubBranch.drillKey] = matchedSubBranch.scenarioId;
        }

        setWizardDraftByAsset(prev => ({
          ...prev,
          [assetId]: {
            ...targetDraft!,
            step: nextStep,
            previewTF: timeframe,
            drillStack: matchedSubBranch?.drillStackPath ? [...matchedSubBranch.drillStackPath] : [],
            activeSubIdByKey: nextActiveSubIdByKey,
            lastAccessedAt: Date.now()
          }
        }));
        setWizardExternalSyncNonce(n => n + 1);
        if (syncEvents.length > 0) {
          setAiWizardSyncJournal(prev => [...syncEvents, ...prev].slice(0, 60));
        }
      }

      setSelectedTimeframe(timeframe);
      setAppMode('WIZARD');
    },
    [allAvailableAssets, currentAsset, handleSelectAssetFromAi, latestAiForecastByAsset, multiTfData, wizardDraftByAsset]
  );

  const handleSendWizardStateToChat = useCallback((prompt: string) => {
    setQueuedAiChatPrompt({ nonce: Date.now(), prompt });
    setAppMode('AI_ADVISOR');
  }, []);

  const handleRunAiWizardAutopilotFromWizard = useCallback(() => {
    handleApplyAiWizardCommand(
      {
        action: 'FULL_AUTOPILOT',
        reasonFa: 'اجرای خودکار ویزارد از گام ۱ تا ۳ با پالایش سناریوهای نامناسب'
      },
      { source: 'AI_AUTOPILOT' }
    );
  }, [handleApplyAiWizardCommand]);

  const calcSeedPrices = useMemo(() => {
    const latestClose = effectiveCandles[effectiveCandles.length - 1]?.close;
    const invPrice = effectiveActiveScenario?.invalidationPrice;
    const firstTarget = effectiveActiveScenario?.targets?.find(t => !t.isInvalidation)?.price;
    return {
      entry: latestClose && latestClose > 0 ? latestClose : undefined,
      stop: invPrice && invPrice > 0 ? invPrice : undefined,
      target: firstTarget && firstTarget > 0 ? firstTarget : undefined
    };
  }, [effectiveCandles, effectiveActiveScenario]);

  const handleApplyImportedArchive = useCallback(
    (payload: ImportedWorkspaceApplyPayload) => {
      const { parsed, selectedScenarioIds, mode, switchToImportedAssetTf, restoreWizard, selectedImages } =
        payload;
      const selectedSet = new Set(selectedScenarioIds);
      const chosenIncoming = parsed.scenarios.filter(s => selectedSet.has(s.id));
      if (chosenIncoming.length === 0) return;

      let targetAssetId = selectedAssetId;
      let targetTf = selectedTimeframe;

      if (switchToImportedAssetTf && parsed.asset) {
        const matchedExisting = allAvailableAssets.find(
          a => a.id === parsed.asset!.id || a.symbol === parsed.asset!.symbol
        );
        if (matchedExisting) {
          targetAssetId = matchedExisting.id;
        } else {
          const importedAssetConfig: MarketAssetConfig = {
            id: parsed.asset.id,
            symbol: parsed.asset.symbol,
            name: parsed.asset.name,
            marketType: parsed.asset.marketType,
            maxAllowedDegree: parsed.asset.maxAllowedDegree || 4,
            descriptionFa: parsed.asset.descriptionFa || parsed.asset.name,
            timeframes:
              parsed.asset.timeframes?.length > 0
                ? parsed.asset.timeframes
                : ['1M', '1W', '1D', '4H', '1H']
          };
          registerCustomMarketAsset(importedAssetConfig);
          setCustomAssets(prev => [
            importedAssetConfig,
            ...prev.filter(a => a.id !== importedAssetConfig.id)
          ].slice(0, 12));
          targetAssetId = importedAssetConfig.id;
        }

        if (parsed.timeframe) {
          targetTf = parsed.timeframe;
        }
      }

      const targetStudioKey = makeStudioKey(targetAssetId, targetTf);
      const existingForTarget =
        targetAssetId === selectedAssetId && targetTf === selectedTimeframe
          ? scenarios
          : studioCacheRef.current[targetStudioKey]?.scenarios || [];

      const prepared = prepareImportedScenariosForWorkspace({
        importedScenarios: chosenIncoming,
        existingScenarios: existingForTarget,
        mode,
        candles: targetTf === selectedTimeframe ? candles : multiTfData[targetTf] || candles,
        subScenariosByKey: parsed.subScenariosByKey,
        overlayFlagsByScenarioId: parsed.overlayFlagsByScenarioId,
        images: selectedImages
      });

      const mergedSubMap =
        mode === 'MERGE'
          ? {
              ...(targetAssetId === selectedAssetId && targetTf === selectedTimeframe
                ? studioSubScenariosByKey
                : studioCacheRef.current[targetStudioKey]?.subScenariosByKey || {}),
              ...prepared.remappedSubScenarios
            }
          : prepared.remappedSubScenarios;

      const mergedOverlayFlags = hydrateOverlayFlagsMapForScenarios(
        prepared.nextScenarios,
        targetStudioKey,
        mode === 'MERGE'
          ? {
              ...(targetAssetId === selectedAssetId && targetTf === selectedTimeframe
                ? studioOverlayFlagsByScenarioId
                : studioCacheRef.current[targetStudioKey]?.overlayFlagsByScenarioId || {}),
              ...prepared.remappedOverlayFlags
            }
          : prepared.remappedOverlayFlags
      );

      const nextDrillStack = mode === 'REPLACE' ? parsed.drillStack || [] : [];

      const nextPayload: StudioDraftPayload = {
        assetId: targetAssetId,
        timeframe: targetTf,
        scenarios: prepared.nextScenarios,
        activeScenarioId: prepared.nextActiveScenarioId,
        drillStack: nextDrillStack,
        subScenariosByKey: mergedSubMap,
        activeSubIdByKey:
          mode === 'REPLACE' ? parsed.activeSubIdByKey || {} : studioActiveSubIdByKey,
        overlayFlagsByScenarioId: mergedOverlayFlags,
        lastAccessedAt: Date.now()
      };

      // Update studio cache immediately before switching asset/tf so useEffect picks up imported state
      studioCacheRef.current = {
        ...studioCacheRef.current,
        [targetStudioKey]: nextPayload
      };
      setStudioCacheByAssetTf(prev => ({
        ...prev,
        [targetStudioKey]: nextPayload
      }));

      if (targetAssetId === selectedAssetId && targetTf === selectedTimeframe) {
        setScenarios(prepared.nextScenarios);
        setActiveScenarioId(prepared.nextActiveScenarioId);
        setStudioDrillStack(nextDrillStack);
        setStudioSubScenariosByKey(mergedSubMap);
        setStudioActiveSubIdByKey(nextPayload.activeSubIdByKey);
        setStudioOverlayFlagsByScenarioId(mergedOverlayFlags);
      } else {
        setSelectedAssetId(targetAssetId);
        setSelectedTimeframe(targetTf);
        setStudioDrillStack(nextDrillStack);
      }

      if (restoreWizard && parsed.wizardDraft) {
        setWizardDraftByAsset(prev => ({
          ...prev,
          [targetAssetId]: {
            ...parsed.wizardDraft!,
            assetId: targetAssetId,
            lastAccessedAt: Date.now()
          }
        }));
        setWizardExternalSyncNonce(n => n + 1);
      }

      if (prepared.remappedImages.length > 0) {
        setAttachedScenarioImages(prev => [...prepared.remappedImages, ...prev].slice(0, 24));
      }

      setArchiveImportNotice(
        `${chosenIncoming.length} سناریو${
          prepared.remappedImages.length > 0 ? ` و ${prepared.remappedImages.length} تصویر` : ''
        } با موفقیت ${mode === 'MERGE' ? 'ادغام' : 'بازیابی'} شد.`
      );
      window.setTimeout(() => setArchiveImportNotice(null), 5500);
    },
    [
      allAvailableAssets,
      candles,
      multiTfData,
      scenarios,
      selectedAssetId,
      selectedTimeframe,
      studioActiveSubIdByKey,
      studioOverlayFlagsByScenarioId,
      studioSubScenariosByKey
    ]
  );

  return (
    <div
      className="fei-app-shell min-h-dvh md:h-dvh w-full bg-slate-50 dark:bg-[#070b14] text-slate-900 dark:text-slate-100 flex flex-col overflow-x-hidden md:overflow-hidden font-sans selection:bg-indigo-500 selection:text-white transition-colors duration-200"
      dir="rtl"
    >
      {/* Top 3-Zone Header Bar (Two-row full-grid nav on small mobile <640px; sleek single-row on mobile/tablet landscape & desktop) */}
      <header
        data-testid="app-header"
        className="fei-app-header fei-header-safe pb-1.5 sm:pb-0 sm:h-12 bg-white/95 dark:bg-[#0a101f]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-2 md:gap-3 shrink-0 transition-colors duration-200"
      >
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <BrainCircuit className="w-4 h-4 text-white" />
          </div>
          <span dir="ltr" className="font-display text-xs sm:text-[13px] md:text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
            <span className="hidden min-[340px]:inline">FEI Studio</span>
            <span className="min-[340px]:hidden">FEI</span>
          </span>
        </div>

        {/* Zone 2: Primary Mode Navigation (fluid hover/label transitions + persisted Compact Mode) */}
        <nav
          aria-label="ناوبری اصلی"
          data-testid="primary-nav"
          data-compact={isNavCompact ? 'true' : 'false'}
          className={`fei-app-nav order-3 sm:order-none w-full sm:w-auto sm:flex-initial bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 whitespace-nowrap overflow-x-auto scrollbar-none min-w-0 ${
            isNavCompact
              ? 'flex items-center justify-between sm:justify-start gap-0.5 rounded-lg p-0.5'
              : 'grid grid-cols-[1fr_1fr_1fr_1fr_1fr_auto] sm:flex sm:items-center gap-0.5 md:gap-1 rounded-xl p-0.5 sm:p-1'
          }`}
        >
          <button
            type="button"
            data-testid="nav-tab-wizard"
            aria-label="ویزارد گام‌به‌گام"
            aria-current={appMode === 'WIZARD' ? 'page' : undefined}
            title="ویزارد گام‌به‌گام (Alt+1)"
            onClick={() => setAppMode('WIZARD')}
            className={`fei-nav-btn flex items-center justify-center rounded-lg font-semibold whitespace-nowrap sm:shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isNavCompact
                ? appMode === 'WIZARD'
                  ? 'min-h-[30px] sm:min-h-[26px] gap-1 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                  : 'min-h-[30px] min-w-[32px] sm:min-h-[26px] sm:min-w-[28px] gap-0 px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                : appMode === 'WIZARD'
                ? 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                : 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Compass
              className={`fei-nav-btn-icon w-3.5 h-3.5 shrink-0 ${
                appMode === 'WIZARD' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span
              className="fei-nav-label-wrap"
              data-collapsed={isNavCompact && appMode !== 'WIZARD' ? 'true' : 'false'}
            >
              <span className="truncate">ویزارد</span>
            </span>
            {appMode === 'WIZARD' && (
              <span aria-hidden="true" className="fei-nav-active-bar bg-indigo-500 dark:bg-indigo-400" />
            )}
          </button>

          <button
            type="button"
            data-testid="nav-tab-ai-advisor"
            aria-label="پیش‌بین چندتایم‌فریمی و چت‌بات تخصصی هوش مصنوعی"
            aria-current={appMode === 'AI_ADVISOR' ? 'page' : undefined}
            title="پیش‌بین چندتایم‌فریمی و چت‌بات تخصصی AI (Alt+2)"
            onClick={() => setAppMode('AI_ADVISOR')}
            className={`fei-nav-btn flex items-center justify-center rounded-lg font-semibold whitespace-nowrap sm:shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
              isNavCompact
                ? appMode === 'AI_ADVISOR'
                  ? 'min-h-[30px] sm:min-h-[26px] gap-1 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                  : 'min-h-[30px] min-w-[32px] sm:min-h-[26px] sm:min-w-[28px] gap-0 px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                : appMode === 'AI_ADVISOR'
                ? 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                : 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Sparkles
              className={`fei-nav-btn-icon w-3.5 h-3.5 shrink-0 ${
                appMode === 'AI_ADVISOR' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span
              className="fei-nav-label-wrap"
              data-collapsed={isNavCompact && appMode !== 'AI_ADVISOR' ? 'true' : 'false'}
            >
              <span className="truncate">
                {isNavCompact ? (
                  'هوش مصنوعی'
                ) : (
                  <>
                    <span className="hidden md:inline">پیش‌بین و چت AI</span>
                    <span className="md:hidden">هوش مصنوعی</span>
                  </>
                )}
              </span>
            </span>
            {appMode === 'AI_ADVISOR' && (
              <span aria-hidden="true" className="fei-nav-active-bar bg-violet-500 dark:bg-violet-400" />
            )}
          </button>

          <button
            type="button"
            data-testid="nav-tab-studio"
            aria-label="میزکار آزاد و چارت استودیو"
            aria-current={appMode === 'STUDIO' ? 'page' : undefined}
            title="میزکار آزاد و چارت استودیو (Alt+3)"
            onClick={() => setAppMode('STUDIO')}
            className={`fei-nav-btn flex items-center justify-center rounded-lg font-semibold whitespace-nowrap sm:shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isNavCompact
                ? appMode === 'STUDIO'
                  ? 'min-h-[30px] sm:min-h-[26px] gap-1 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                  : 'min-h-[30px] min-w-[32px] sm:min-h-[26px] sm:min-w-[28px] gap-0 px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                : appMode === 'STUDIO'
                ? 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                : 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <LayoutGrid
              className={`fei-nav-btn-icon w-3.5 h-3.5 shrink-0 ${
                appMode === 'STUDIO' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span
              className="fei-nav-label-wrap"
              data-collapsed={isNavCompact && appMode !== 'STUDIO' ? 'true' : 'false'}
            >
              <span className="truncate">
                {isNavCompact ? (
                  'میزکار'
                ) : (
                  <>
                    <span className="hidden md:inline">میزکار آزاد</span>
                    <span className="md:hidden">میزکار</span>
                  </>
                )}
              </span>
            </span>
            {appMode === 'STUDIO' && (
              <span aria-hidden="true" className="fei-nav-active-bar bg-indigo-500 dark:bg-indigo-400" />
            )}
          </button>

          <span
            aria-hidden="true"
            className={`${
              isNavCompact ? 'block mx-0.5 h-3.5' : 'hidden sm:block mx-0.5 md:mx-1 h-4'
            } w-px bg-slate-200 dark:bg-slate-700/80 shrink-0 transition-all duration-200`}
          />

          <button
            type="button"
            data-testid="nav-tab-mcp-api"
            aria-label="کاوشگر MCP و Swagger API"
            aria-current={appMode === 'MCP_API' ? 'page' : undefined}
            title="کاوشگر MCP و Swagger API (Alt+4)"
            onClick={() => setAppMode('MCP_API')}
            className={`fei-nav-btn flex items-center justify-center rounded-lg font-semibold whitespace-nowrap sm:shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isNavCompact
                ? appMode === 'MCP_API'
                  ? 'min-h-[30px] sm:min-h-[26px] gap-1 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                  : 'min-h-[30px] min-w-[32px] sm:min-h-[26px] sm:min-w-[28px] gap-0 px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                : appMode === 'MCP_API'
                ? 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                : 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <PlugZap
              className={`fei-nav-btn-icon w-3.5 h-3.5 shrink-0 ${
                appMode === 'MCP_API' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span
              className="fei-nav-label-wrap"
              data-collapsed={isNavCompact && appMode !== 'MCP_API' ? 'true' : 'false'}
            >
              <span className="truncate">
                {isNavCompact ? (
                  'MCP/API'
                ) : (
                  <>
                    <span className="hidden md:inline">MCP و API</span>
                    <span className="hidden min-[380px]:inline md:hidden">MCP/API</span>
                    <span className="min-[380px]:hidden">API</span>
                  </>
                )}
              </span>
            </span>
            {appMode === 'MCP_API' && (
              <span aria-hidden="true" className="fei-nav-active-bar bg-cyan-500 dark:bg-cyan-400" />
            )}
          </button>

          <button
            type="button"
            data-testid="nav-tab-docs"
            aria-label="مستندات، راهنما و مراجع آموزشی SDD"
            aria-current={appMode === 'DOCS' ? 'page' : undefined}
            title="مستندات، راهنما و مراجع آموزشی SDD (Alt+5)"
            onClick={() => setAppMode('DOCS')}
            className={`fei-nav-btn flex items-center justify-center rounded-lg font-semibold whitespace-nowrap sm:shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isNavCompact
                ? appMode === 'DOCS'
                  ? 'min-h-[30px] sm:min-h-[26px] gap-1 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                  : 'min-h-[30px] min-w-[32px] sm:min-h-[26px] sm:min-w-[28px] gap-0 px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                : appMode === 'DOCS'
                ? 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/90 dark:ring-slate-700/90'
                : 'min-h-[36px] sm:min-h-[30px] gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <BookOpen
              className={`fei-nav-btn-icon w-3.5 h-3.5 shrink-0 ${
                appMode === 'DOCS' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span
              className="fei-nav-label-wrap"
              data-collapsed={isNavCompact && appMode !== 'DOCS' ? 'true' : 'false'}
            >
              <span className="truncate">مستندات</span>
            </span>
            {appMode === 'DOCS' && (
              <span aria-hidden="true" className="fei-nav-active-bar bg-emerald-500 dark:bg-emerald-400" />
            )}
          </button>

          <span
            aria-hidden="true"
            className="hidden sm:block mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700/80 shrink-0"
          />

          <button
            type="button"
            data-testid="nav-compact-toggle"
            aria-pressed={isNavCompact}
            aria-label={isNavCompact ? 'بازگشت به نمای استاندارد نوار ناوبری' : 'فعال‌سازی حالت فشرده نوار ناوبری'}
            title={isNavCompact ? 'نمای استاندارد نوار ناوبری' : 'حالت فشرده نوار ناوبری (Compact)'}
            onClick={toggleNavCompact}
            className={`fei-nav-btn flex items-center justify-center rounded-lg shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isNavCompact
                ? 'min-h-[30px] min-w-[30px] sm:min-h-[26px] sm:min-w-[26px] p-1 bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 ring-1 ring-indigo-200/80 dark:ring-indigo-800/70'
                : 'min-h-[36px] min-w-[30px] sm:min-h-[30px] sm:min-w-[28px] p-1 text-slate-400 hover:text-slate-700 hover:bg-white/75 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-800/60'
            }`}
          >
            {isNavCompact ? (
              <Maximize2 className="fei-nav-btn-icon w-3.5 h-3.5 shrink-0" />
            ) : (
              <Minimize2 className="fei-nav-btn-icon w-3.5 h-3.5 shrink-0" />
            )}
          </button>
        </nav>

        {/* Zone 3: Quick Command Palette + R:R Calc + Global Theme + Safe Reset */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="command-palette-trigger"
            onClick={() => setIsCommandPaletteOpen(true)}
            aria-label="جستجو و فرمان سریع (Ctrl+K)"
            title="فرمان سریع تریدر (Ctrl+K)"
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <kbd dir="ltr" className="hidden lg:inline font-mono text-[10px] opacity-80">Ctrl+K</kbd>
          </button>
          <button
            type="button"
            data-testid="header-ai-settings-btn"
            onClick={() => setIsAiSettingsModalOpen(true)}
            aria-label="تنظیمات پیشرفته هوش مصنوعی و مدل‌های OpenAI-Compatible"
            title={`تنظیمات هوش مصنوعی (${activeAiProviderResolved.displayProvider}: ${activeAiProviderResolved.displayModel})`}
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/50 dark:hover:bg-violet-900/60 border border-violet-200 dark:border-violet-500/40 text-[11px] font-bold text-violet-700 dark:text-violet-200 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <Settings2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">مدل AI</span>
          </button>
          <button
            type="button"
            data-testid="header-export-import-btn"
            onClick={() => openArchiveModal('EXPORT')}
            aria-label="خروجی و ورودی سناریوها و تصاویر چارت"
            title="خروجی و ورودی سناریوها و تصاویر چارت (ZIP / JSON / PNG) — Alt+E"
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-indigo-950/60 border border-slate-200/90 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">خروجی / ورودی</span>
          </button>
          <button
            type="button"
            data-testid="position-calc-trigger"
            onClick={() => setIsPositionCalcOpen(true)}
            aria-label="ماشین‌حساب مدیریت سرمایه و R:R"
            title="ماشین‌حساب مدیریت سرمایه و R:R (Alt+R)"
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-[11px] font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">R:R</span>
          </button>
          <button
            type="button"
            data-testid="global-theme-toggle"
            onClick={toggleColorMode}
            aria-label={isDark ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
            title={isDark ? 'تغییر تم برنامه به روشن (Light) — Alt+T' : 'تغییر تم برنامه به تیره (Dark) — Alt+T'}
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center gap-1.5 px-2 lg:px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {isDark ? (
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            )}
            <span className="hidden lg:inline">{isDark ? 'تم روشن' : 'تم تیره'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsResetConfirmOpen(true)}
            aria-label="شروع مجدد تحلیل"
            title="شروع مجدد تحلیل نماد جاری"
            className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center gap-1.5 px-2 lg:px-2.5 xl:px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 dark:bg-slate-900 dark:hover:bg-rose-950/50 border border-slate-200/90 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-500/40 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-200 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">شروع مجدد تحلیل</span>
            <span className="hidden lg:inline xl:hidden">شروع مجدد</span>
          </button>
        </div>
      </header>

      {/* Global Market-First Symbol Switcher & Mobile-First Bottom Sheet (Active Across Entire App) */}
      <MarketSymbolSelector
        currentAsset={currentAsset}
        allAssets={allAvailableAssets}
        customAssets={customAssets}
        isMarketLoading={isMarketLoading}
        liveSourceLabel={liveSourceLabel}
        latestPrice={globalPriceMeta.latestPrice}
        priceChangePct={globalPriceMeta.priceChangePct}
        externalOpenNonce={symbolExplorerOpenNonce}
        onRefreshMarketData={() => void refreshMarketData()}
        onSelectAsset={asset => {
          registerCustomMarketAsset(asset);
          const isBuiltInCurated =
            SUPPORTED_ASSETS.some(a => a.id === asset.id) ||
            CURATED_MARKET_CATALOG.some(a => a.id === asset.id);
          if (!isBuiltInCurated) {
            setCustomAssets(prev => [asset, ...prev.filter(a => a.id !== asset.id)].slice(0, 12));
          }
          setSelectedAssetId(asset.id);
          if (asset.marketType === 'TSE_IRAN' && (selectedTimeframe === '1H' || selectedTimeframe === '15M')) {
            setSelectedTimeframe('1D');
          }
          setStudioDrillStack([]);
        }}
        rightSlot={
          appMode === 'STUDIO' ? (
            <div className="flex items-center bg-slate-100/90 dark:bg-slate-900/90 rounded-lg p-0.5 font-mono text-[11.5px] overflow-x-auto scrollbar-none max-w-full">
              {currentAsset.timeframes.map(tf => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => {
                    setStudioDrillStack([]);
                    setSelectedTimeframe(tf);
                  }}
                  className={`px-2 py-1 rounded-md font-bold whitespace-nowrap shrink-0 transition-colors ${
                    effectiveTimeframe === tf
                      ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />

      {/* Import Confirmation Notice */}
      {archiveImportNotice && (
        <div
          role="status"
          className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span>{archiveImportNotice}</span>
          <button
            type="button"
            onClick={() => setArchiveImportNotice(null)}
            aria-label="بستن اعلان"
            className="p-0.5 rounded hover:bg-emerald-500/15"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Restored Local Draft Recovery Notice (shown only in analysis workspaces) */}
      {restoredDraftNotice && (appMode === 'WIZARD' || appMode === 'STUDIO') && (
        <div className="bg-cyan-50 dark:bg-cyan-950/35 border-b border-cyan-300 dark:border-cyan-500/30 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 text-cyan-900 dark:text-cyan-100">
            <ArchiveRestore className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span>
              آخرین وضعیت ذخیره‌شده موج‌شماری شما به‌صورت خودکار بازیابی شد
            </span>
            <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300/90 tabular-nums">
              ({new Date(restoredDraftNotice.savedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardSavedDraftAndResetAll}
              className="px-2.5 py-0.5 rounded-md bg-white hover:bg-rose-50 dark:bg-slate-900/90 dark:hover:bg-rose-950/80 border border-slate-300 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-500/40 text-slate-700 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-200 text-[11px] font-medium transition-colors"
            >
              حذف پیش‌نویس و شروع تازه
            </button>
            <button
              type="button"
              onClick={() => setRestoredDraftNotice(null)}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-cyan-600/15 hover:bg-cyan-600/25 dark:bg-cyan-600/25 dark:hover:bg-cyan-600/40 border border-cyan-500/40 text-cyan-800 dark:text-cyan-200 text-[11px] font-semibold transition-colors"
            >
              <span>ادامه تحلیل</span>
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content + Separate Optional Audit Workspace */}
      <div
        className={`flex-1 min-h-0 flex ${
          isAuditHorizontalDock ? 'flex-col' : 'flex-col md:flex-row'
        } md:overflow-hidden`}
      >
        <div className="order-2 flex-1 min-w-0 min-h-0 flex flex-col md:overflow-hidden">
      {appMode === 'WIZARD' && (
        <main className="flex-1 min-h-0 flex flex-col p-1.5 sm:p-2.5 md:p-3 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-3 md:overflow-hidden">
          <WizardWorkspace
            asset={currentAsset}
            resetSignal={wizardResetCounter}
            externalSyncNonce={wizardExternalSyncNonce}
            savedDraftByAsset={wizardDraftByAsset}
            onDraftChange={handleWizardDraftChange}
            aiSyncJournal={aiWizardSyncJournal}
            latestAiForecast={latestAiForecastByAsset[currentAsset.id] || null}
            latestAiChatConclusion={latestAiChatConclusionByAsset[currentAsset.id] || null}
            activeAiProviderLabel={`${activeAiProviderResolved.displayProvider} · ${activeAiProviderResolved.displayModel}`}
            onOpenAiAdvisor={() => setAppMode('AI_ADVISOR')}
            onOpenAiSettings={() => setIsAiSettingsModalOpen(true)}
            onRunAiWizardAutopilot={handleRunAiWizardAutopilotFromWizard}
            onSendWizardStateToChat={handleSendWizardStateToChat}
          />
        </main>
      )}

      {appMode === 'AI_ADVISOR' && (
        <AiForecasterAndChatWorkspace
          currentAsset={currentAsset}
          allAssets={allAvailableAssets}
          activeTimeframe={effectiveTimeframe}
          activeScenario={effectiveActiveScenario}
          currentPrice={effectiveCandles[effectiveCandles.length - 1]?.close}
          wizardDraft={wizardDraftByAsset[currentAsset.id] || null}
          wizardSyncJournal={aiWizardSyncJournal}
          providerSettings={aiProviderSettings}
          capabilities={aiCapabilities}
          queuedChatPrompt={queuedAiChatPrompt}
          onSaveProviderSettings={handleSaveAiProviderSettings}
          onOpenProviderSettings={() => setIsAiSettingsModalOpen(true)}
          onChatConclusionUpdated={conclusion =>
            setLatestAiChatConclusionByAsset(prev => ({ ...prev, [conclusion.assetId]: conclusion }))
          }
          onApplyWizardCommand={handleApplyAiWizardCommand}
          onForecastUpdated={fc =>
            setLatestAiForecastByAsset(prev => ({ ...prev, [fc.assetId]: fc }))
          }
          onSelectGlobalAsset={handleSelectAssetFromAi}
          onOpenGlobalSymbolExplorer={openGlobalSymbolExplorer}
          onOpenWizardAtStep={handleOpenWizardAtStepFromAi}
          onOpenInStudio={handleOpenInStudioFromAi}
        />
      )}

      {appMode === 'STUDIO' && (() => {
        const studioRailItems: CollapsedRailItem[] = [
          {
            id: 'SCENARIOS',
            label: '۱. سناریوها و تایم‌فریم',
            icon: FolderGit2,
            isActive:
              studioSidebarTab === 'SCENARIOS' ||
              studioSidebarTab === 'DASHBOARD' ||
              studioSidebarTab === 'TF_BOUNDARY',
            onClick: () => {
              setStudioSidebarTab('SCENARIOS');
              studioDock.setIsCollapsed(false);
            }
          },
          {
            id: 'FRACTAL_TREE',
            label: '۲. درخت فرکتالی',
            icon: GitBranch,
            isActive: studioSidebarTab === 'FRACTAL_TREE',
            onClick: () => {
              setStudioSidebarTab('FRACTAL_TREE');
              studioDock.setIsCollapsed(false);
            }
          },
          {
            id: 'CONFIRMATION_REPORT',
            label: '۳. تأییدیه و بازرس الگو',
            icon: ClipboardCheck,
            isActive:
              studioSidebarTab === 'CONFIRMATION_REPORT' ||
              studioSidebarTab === 'PATTERN_INSPECTOR' ||
              studioSidebarTab === 'FLAT_ANALYSIS' ||
              studioSidebarTab === 'TRIANGLE_ANALYSIS' ||
              studioSidebarTab === 'COMPLEX_ANALYSIS',
            onClick: () => {
              setStudioSidebarTab('CONFIRMATION_REPORT');
              studioDock.setIsCollapsed(false);
            }
          },
          {
            id: 'ANGLE_TARGETS',
            label: '۴. تارگت و برنامه ورود',
            icon: Crosshair,
            isActive: studioSidebarTab === 'ANGLE_TARGETS',
            onClick: () => {
              setStudioSidebarTab('ANGLE_TARGETS');
              studioDock.setIsCollapsed(false);
            }
          }
        ];

        const isVerticalDock = studioDock.dockPosition === 'TOP' || studioDock.dockPosition === 'BOTTOM';

        return (
        <main className="flex-1 min-h-0 flex flex-col gap-2 p-1.5 sm:p-2.5 md:p-3 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-3 md:overflow-hidden">
          <div className={`flex-1 min-h-0 flex ${isAuditHorizontalDock ? 'flex-col' : 'flex-col md:flex-row'} gap-2.5 md:gap-3 md:overflow-hidden`}>
          <div className={`order-2 flex-1 min-w-0 min-h-0 flex flex-col ${getFlexDirectionForDock(studioDock.dockPosition)} gap-2.5 md:gap-3 md:overflow-hidden`}>
            <section
              className={`fei-chart-workspace-section flex-1 shrink-0 md:shrink min-h-0 flex-col min-w-0 gap-2 ${
                isVerticalDock ? 'md:min-h-[260px]' : ''
              } ${
                studioMobileView === 'PANEL'
                  ? 'hidden md:flex md:h-full'
                  : studioMobileView === 'CHART'
                  ? 'flex h-[calc(100dvh-10rem)] min-h-[580px] sm:min-h-[620px] md:h-full md:min-h-0'
                  : 'flex h-[60dvh] min-h-[460px] sm:h-[62dvh] sm:min-h-[500px] md:h-full md:min-h-0'
              }`}
            >
              {scenarioCreationError && (
                <div
                  data-testid="xwave-creation-blocked-alert"
                  role="alert"
                  className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/55 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2 shrink-0"
                >
                  <span>{scenarioCreationError}</span>
                  <button
                    type="button"
                    onClick={() => setScenarioCreationError(null)}
                    className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/60 dark:hover:bg-rose-800/70 text-[11px] font-bold shrink-0"
                  >
                    بستن
                  </button>
                </div>
              )}
              <ChartStudio
                candles={effectiveCandles}
                activeScenario={effectiveActiveScenario}
                overlayScenarios={effectiveScenarios.filter(s => studioOverlayIds.includes(s.id) && s.id !== effectiveActiveScenario.id)}
                onUpdateVertices={handleUpdateVertices}
                onPatternChange={handlePatternChange}
                onDirectionChange={handleDirectionChange}
                onToggleLock={() => handleToggleLock()}
                onResetToAI={handleReset}
                timeframe={effectiveTimeframe}
                assetSymbol={currentAsset.symbol}
                interactionMode={studioInteractionMode}
                onChangeInteractionMode={handleChangeStudioInteractionMode}
                onStartScratchDraw={() => {
                  handleNewScenario(true);
                  setStudioMobileView('CHART');
                }}
                onCreateCustomScenarioWithPattern={(pattern, verts, name) => {
                  handleCreateCustomScenarioWithPattern(pattern, verts, name);
                  setStudioMobileView('CHART');
                }}
                lowestValidTimeframe={boundaryReport.lowestValidTF}
                validTimeframes={boundaryReport.recommendedTFs}
                onDoubleClickWaveLeg={handleStudioDoubleClickWaveLeg}
                parentWindowHighlight={
                  currentStudioDrill
                    ? {
                        startTs: currentStudioDrill.startTimestamp,
                        endTs: currentStudioDrill.endTimestamp,
                        label: `${currentStudioDrill.waveLabel} (${currentStudioDrill.parentTimeframe})`
                      }
                    : null
                }
                drillTrail={studioDrillStack.map(d => ({
                  label: d.waveLabel,
                  timeframe: d.targetTimeframe
                }))}
                onJumpDrillLevel={handleStudioJumpDrillLevel}
                onSwitchDrillTimeframe={handleStudioSwitchDrillTimeframe}
                hoveredScenario={hoveredStudioScenario}
                highlightedLegIndex={studioHoveredLegIndex}
                hoveredTreeHighlight={studioHoveredTreeHighlight}
                selectedTreeHighlight={studioSelectedTreeHighlight}
                onClearSelectedTreeHighlight={() => {
                  setStudioSelectedTreeHighlight(null);
                  setStudioHoveredLegIndex(null);
                }}
                subScenariosByKey={studioSubScenariosByKey}
                candlesByTf={multiTfData}
                parentRole={currentStudioDrill?.role || 'ROOT'}
                parentWaveLabel={currentStudioDrill?.waveLabel || ''}
                onValidateActiveScenario={handleValidateScenario}
                scenarioOverlayFlags={activeStudioOverlayFlags}
                allScenarios={effectiveScenarios}
                overlayFlagsByScenarioId={effectiveScopeOverlayFlagsByScenarioId}
                onToggleScenarioOverlay={handleToggleStudioOverlay}
                onResetScenarioOverlays={handleResetStudioOverlays}
              />
            </section>

            <DockableWorkspacePanel
              dockPosition={studioDock.dockPosition}
              onChangeDockPosition={studioDock.setDockPosition}
              sizePx={studioDock.currentSizePx}
              onChangeSizePx={studioDock.setSizePx}
              onResetSize={studioDock.resetSize}
              isFullscreen={studioDock.isFullscreen}
              onToggleFullscreen={studioDock.toggleFullscreen}
              isCollapsed={studioDock.isCollapsed}
              onToggleCollapse={() => studioDock.setIsCollapsed(prev => !prev)}
              onApplyPreset={studioDock.applyPresetLayout}
              collapsedRailItems={studioRailItems}
              title="پنل تحلیل و سناریوها"
              mobileHidden={studioMobileView === 'CHART'}
              testIdPrefix="studio-dock"
            >
              <SleekSidebar
                embeddedInDockPanel
                controlledTab={studioSidebarTab}
                onChangeTab={setStudioSidebarTab}
                activeScenario={effectiveActiveScenario}
                scenarios={effectiveScenarios}
                activeScenarioId={effectiveActiveScenario.id}
                onSelectScenario={id => {
                  if (currentStudioDrill) {
                    setStudioActiveSubIdByKey(prev => ({ ...prev, [currentStudioDrill.key]: id }));
                  } else {
                    setActiveScenarioId(id);
                  }
                }}
                onDuplicateScenario={handleDuplicateScenario}
                onToggleLock={handleToggleLock}
                onTogglePin={handleTogglePin}
                onRenameScenario={handleRenameScenario}
                onSetPrimaryScenario={handleSetPrimaryScenario}
                onDeleteScenario={handleDeleteScenario}
                onDeleteBatchScenarios={handleDeleteBatchScenarios}
                onValidateBatchScenarios={handleValidateBatchScenarios}
                onRegenerateScenarios={handleRegenerateScenarios}
                onNewScenario={() => handleNewScenario(false)}
                onStartScratchDraw={() => {
                  handleNewScenario(true);
                  setStudioMobileView('CHART');
                }}
                onCreateCustomScenario={(pattern, name) =>
                  handleCreateCustomScenarioWithPattern(pattern, [], name)
                }
                onPatternChange={handlePatternChange}
                onDirectionChange={handleDirectionChange}
                currentDegree={effectiveActiveScenario.degree}
                onSelectDegree={handleSelectDegree}
                onBranchScenario={handleBranchScenario}
                boundaryReport={boundaryReport}
                activeTimeframe={effectiveTimeframe}
                onSelectTimeframe={tf => {
                  setStudioDrillStack([]);
                  setSelectedTimeframe(tf);
                }}
                onValidateScenario={handleValidateScenario}
                onHoverScenario={setHoveredStudioScenarioId}
                onHoverLeg={(legIndex, scenarioId) => {
                  if (legIndex !== null && scenarioId === effectiveActiveScenario.id) {
                    setStudioHoveredLegIndex(legIndex);
                  } else {
                    setStudioHoveredLegIndex(null);
                  }
                }}
                onHoverTreeNode={highlight => {
                  setStudioHoveredTreeHighlight(highlight);
                  if (
                    highlight &&
                    highlight.kind === 'LEG' &&
                    typeof highlight.legIndex === 'number' &&
                    highlight.scenarioId === effectiveActiveScenario.id
                  ) {
                    setStudioHoveredLegIndex(highlight.legIndex);
                  } else if (
                    studioSelectedTreeHighlight &&
                    studioSelectedTreeHighlight.kind === 'LEG' &&
                    typeof studioSelectedTreeHighlight.legIndex === 'number' &&
                    studioSelectedTreeHighlight.scenarioId === effectiveActiveScenario.id
                  ) {
                    setStudioHoveredLegIndex(studioSelectedTreeHighlight.legIndex);
                  } else {
                    setStudioHoveredLegIndex(null);
                  }
                }}
                onSelectTreeLeg={highlight => {
                  setStudioSelectedTreeHighlight(highlight);
                  if (
                    highlight &&
                    highlight.kind === 'LEG' &&
                    typeof highlight.legIndex === 'number' &&
                    highlight.scenarioId === effectiveActiveScenario.id
                  ) {
                    setStudioHoveredLegIndex(highlight.legIndex);
                  } else {
                    setStudioHoveredLegIndex(null);
                  }
                  setStudioMobileView('CHART');
                }}
                selectedHighlightNodeId={studioSelectedTreeHighlight?.nodeId ?? null}
                onUpdateVertices={handleUpdateVertices}
                interactionMode={studioInteractionMode}
                onChangeInteractionMode={handleChangeStudioInteractionMode}
                drillContext={
                  currentStudioDrill
                    ? {
                        key: currentStudioDrill.key,
                        waveLabel: currentStudioDrill.waveLabel,
                        parentTimeframe: currentStudioDrill.parentTimeframe,
                        targetTimeframe: currentStudioDrill.targetTimeframe,
                        role: currentStudioDrill.role,
                        candleCount: effectiveCandles.length
                      }
                    : null
                }
                onExitDrill={
                  currentStudioDrill
                    ? () => handleStudioJumpDrillLevel(studioDrillStack.length - 2)
                    : undefined
                }
                candles={effectiveCandles}
                candlesByTf={multiTfData}
                marketType={currentAsset.marketType}
                onPromoteDegree={handlePromoteScenarioDegree}
                liveTreeContext={{
                  rootScenarios: scenarios,
                  activeRootScenarioId: activeScenarioId,
                  subScenariosByKey: studioSubScenariosByKey,
                  activeSubIdByKey: studioActiveSubIdByKey,
                  drillStack: studioDrillStack,
                  candlesByTf: multiTfData,
                  lowestValidTimeframe: boundaryReport.lowestValidTF,
                  maxAllowedDegree: currentAsset.maxAllowedDegree,
                  onJumpToLevel: handleStudioJumpDrillLevel,
                  onSelectRootScenario: scId => {
                    setStudioDrillStack([]);
                    setActiveScenarioId(scId);
                  },
                  onJumpToNode: handleStudioJumpToNode,
                  onDrillNodeLeg: handleStudioDrillNodeLeg
                }}
                overlayScenarioIds={studioOverlayIds}
                onToggleOverlay={handleToggleStudioComparisonOverlay}
                scenarioOverlayFlags={activeStudioOverlayFlags}
                overlayFlagsByScenarioId={effectiveScopeOverlayFlagsByScenarioId}
                onToggleScenarioOverlay={handleToggleStudioOverlay}
                onResetScenarioOverlays={handleResetStudioOverlays}
                onOpenExportImport={openArchiveModal}
              />
            </DockableWorkspacePanel>
          </div>
          <AppAuditWorkspaceHost />
          </div>

          {/* Mobile Thumb-Zone Bottom Navigation Bar (<768px) */}
          <nav
            aria-label="نوار ناوبری سریع موبایل"
            data-testid="studio-mobile-bottom-bar"
            className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#090f1d]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/90 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] grid grid-cols-3 gap-1.5"
          >
            <button
              type="button"
              onClick={() => setStudioMobileView('CHART')}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                studioMobileView === 'CHART'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CandlestickChart className="w-4 h-4 shrink-0" />
              <span>چارت</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMobileView('SPLIT')}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                studioMobileView === 'SPLIT'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Columns2 className="w-4 h-4 shrink-0" />
              <span>دوپنجره</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMobileView('PANEL')}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                studioMobileView === 'PANEL'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>پنل تحلیل</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">({effectiveScenarios.length})</span>
            </button>
          </nav>
        </main>
        );
      })()}

      {appMode === 'MCP_API' && (
        <main className="flex-1 overflow-y-auto p-2.5 sm:p-4">
          <div className="max-w-7xl mx-auto bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 shadow-xl dark:shadow-2xl">
            <McpWorkspaceViewer />
          </div>
        </main>
      )}

      {appMode === 'DOCS' && (
        <main className="flex-1 overflow-y-auto p-2.5 sm:p-4" data-testid="standalone-docs-view">
          <div className="max-w-7xl mx-auto bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 shadow-xl dark:shadow-2xl space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    مستندات، راهنمای کاربری و مراجع آموزشی
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    تمامی راهنماها، مرجع ابزارهای MCP، جلسات آموزشی الیوت پیشرفته و مشخصات فنی SDD در یک بخش یکپارچه
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                <div
                  role="tablist"
                  aria-label="بخش‌های مستندات"
                  className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="docs-subtab-guide"
                    aria-selected={docsSection === 'GUIDE'}
                    onClick={() => setDocsSection('GUIDE')}
                    className={`min-h-[36px] sm:min-h-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap min-w-0 ${
                      docsSection === 'GUIDE'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-slate-700'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">راهنما و مرجع MCP</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="docs-subtab-sdd"
                    aria-selected={docsSection === 'EDUCATION_SDD'}
                    onClick={() => setDocsSection('EDUCATION_SDD')}
                    className={`min-h-[36px] sm:min-h-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap min-w-0 ${
                      docsSection === 'EDUCATION_SDD'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-slate-700'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span className="truncate">آموزش الیوت پیشرفته و SDD</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setAppMode('MCP_API')}
                  className="min-h-[36px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <PlugZap className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span>کاوشگر زنده MCP و API</span>
                </button>
              </div>
            </div>

            {docsSection === 'GUIDE' ? <McpDocsReference /> : <SddAndCodeViewer embedded />}
          </div>
        </main>
      )}
        </div>
      </div>

      {/* Pro Trader Command Palette (Ctrl/Cmd + K) */}
      <ProCommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        isDark={isDark}
        appMode={appMode}
        currentTimeframes={currentAsset.timeframes}
        quickAssets={allAvailableAssets}
        onNavigateMode={mode => setAppMode(mode)}
        onToggleAudit={handleToggleAuditPanel}
        onToggleTheme={toggleColorMode}
        onOpenCalculator={() => setIsPositionCalcOpen(true)}
        onOpenSymbolExplorer={openGlobalSymbolExplorer}
        onSelectTimeframe={tf => {
          setStudioDrillStack([]);
          setSelectedTimeframe(tf);
        }}
        onSelectAsset={asset => {
          registerCustomMarketAsset(asset);
          setSelectedAssetId(asset.id);
          if (asset.marketType === 'TSE_IRAN' && (selectedTimeframe === '1H' || selectedTimeframe === '15M')) {
            setSelectedTimeframe('1D');
          }
          setStudioDrillStack([]);
        }}
      />

      {/* Live Position Sizing & R:R Calculator Modal (Alt + R) */}
      <PositionSizeModal
        isOpen={isPositionCalcOpen}
        onClose={() => setIsPositionCalcOpen(false)}
        assetSymbol={currentAsset.symbol}
        initialEntryPrice={calcSeedPrices.entry}
        initialStopPrice={calcSeedPrices.stop}
        initialTargetPrice={calcSeedPrices.target}
      />

      {/* Global Advanced AI Provider Settings Modal (accessible from Wizard, Studio Workbench, Header & AI Tab) */}
      <AiProviderSettingsModal
        isOpen={isAiSettingsModalOpen}
        onClose={() => setIsAiSettingsModalOpen(false)}
        settings={aiProviderSettings}
        geminiModels={
          aiCapabilities?.models?.length
            ? aiCapabilities.models
            : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']
        }
        geminiConfigured={aiCapabilities?.geminiConfigured ?? true}
        onSaveSettings={handleSaveAiProviderSettings}
      />

      {/* Global Scenario & Chart Images Export/Import Center Modal (Alt + E) */}
      <ScenarioExportImportModal
        isOpen={isArchiveModalOpen}
        initialTab={archiveModalTab}
        onClose={() => setIsArchiveModalOpen(false)}
        currentAsset={currentAsset}
        activeTimeframe={effectiveTimeframe}
        defaultTheme={isDark ? 'dark' : 'light'}
        scenarios={effectiveScenarios}
        activeScenarioId={effectiveActiveScenario?.id || ''}
        candles={effectiveCandles}
        candlesByTf={multiTfData}
        subScenariosByKey={studioSubScenariosByKey}
        activeSubIdByKey={studioActiveSubIdByKey}
        drillStack={studioDrillStack}
        overlayFlagsByScenarioId={effectiveScopeOverlayFlagsByScenarioId}
        wizardDraft={wizardDraftByAsset[currentAsset.id] || null}
        attachedImages={attachedScenarioImages}
        onAddAttachedImages={imgs =>
          setAttachedScenarioImages(prev => [...imgs, ...prev].slice(0, 24))
        }
        onRemoveAttachedImage={id =>
          setAttachedScenarioImages(prev => prev.filter(item => item.id !== id))
        }
        onApplyImport={handleApplyImportedArchive}
      />

      {/* Safe In-App Confirmation Modal for Single-Asset Reset */}
      {isResetConfirmOpen && (
        <div
          className="fixed inset-0 z-[1110] flex items-center justify-center p-3 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs fei-audit-backdrop-in"
          onClick={() => setIsResetConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="تأیید شروع مجدد تحلیل"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 shadow-2xl p-4 sm:p-5 space-y-4 fei-audit-enter-float"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                  شروع مجدد تحلیل نماد «{currentAsset.symbol}»؟
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  سناریوها و موج‌شماری ذخیره‌شده‌ی این نماد در حالت فعلی ({appMode === 'WIZARD' ? 'ویزارد' : 'میزکار آزاد'}) بازنشانی می‌شود.
                  <br />
                  پیش‌نویس سایر نمادها بدون تغییر باقی می‌ماند.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white transition-colors"
              >
                بله، بازنشانی شود
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppThemeProvider>
      <AuditWorkspaceProvider>
        <AppWorkspaceShell />
      </AuditWorkspaceProvider>
    </AppThemeProvider>
  );
}

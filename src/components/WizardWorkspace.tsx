/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Guided 3-Phase Elliott Wave Wizard Workspace
 * Phase 1: Timeframe Boundaries & Absolute Bottom Refinement
 * Phase 2: Macro Scenario Discovery, Multi-Color Overlays & Full Editing
 * Phase 3: Recursive Fractal Tree & Double-Click Lower-TF Drill-Down
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Candle,
  WaveVertex,
  WaveScenario,
  WaveDirection,
  PatternFamily,
  FractalNode,
  DrillDownContext,
  TimeframeBoundaryReport,
  ScenarioCategory,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  TreeHoverHighlight
} from '../types/elliott';
import {
  MarketAssetConfig,
  getLowerTimeframe
} from '../data/sampleMarketData';
import {
  useLiveMultiTfAsset,
  useLiveWindowCandles,
  getRealOrFallbackCandles,
  fetchLiveWindowCandles
} from '../data/marketDataService';
import {
  FractalEngine,
  getDegreeForTimeframe,
  getLowerDegree,
  DEGREE_CONFIGS
} from '../engine/fractalEngine';
import {
  RulesEngine,
  ValidationSummary,
  SCENARIO_COLORS,
  inferWaveRole
} from '../engine/rulesEngine';
import { adaptVerticesForPatternTransition } from '../engine/patternDrawingTools';
import {
  alignSubwaveToParentInterval,
  alignAndRevalidateSubwaveScenarios,
  resolveWindowCandleBounds,
  syncFractalHierarchyBottomUp,
  syncFractalHierarchyTopDown,
  isPatternAllowedForRole
} from '../engine/fractalSyncEngine';
import {
  deleteScenariosByIds,
  mergeRegeneratedCategoryScenarios
} from '../engine/scenarioBatchUtils';
import { ChartStudio, ChartInteractionMode } from './ChartStudio';
import {
  DockableWorkspacePanel,
  getFlexDirectionForDock,
  useDockablePanelState
} from './DockableWorkspacePanel';
import { WizardStep1Timeframes, Step1Phase } from './WizardStep1Timeframes';
import { WizardStep2Scenarios } from './WizardStep2Scenarios';
import { WizardStep3DrillDown } from './WizardStep3DrillDown';
import {
  AppAuditWorkspaceHost,
  useOptionalAuditWorkspace,
  useRegisterAppAuditBinding
} from './AuditWorkspaceContext';
import { AuditBranchDescriptor } from './RealtimeScenarioAuditDeck';
import { ElliottTreeLegBranch, ElliottTreeScenarioNode } from '../engine/fractalTreeBuilder';
import { TargetProjectionBranchItem } from './TargetProjectionPanel';
import {
  WizardAssetDraftPayload,
  hydrateOverlayFlagsMapForScenarios,
  persistScenarioOverlayFlags,
  migrateOverlayFlagsAcrossScenarioRefresh,
  normalizeOverlayFlags,
  buildScopedScenarioIdKey,
  resolveScenarioOverlayFlags
} from '../engine/draftStorage';
import {
  Check,
  Compass,
  Anchor,
  Layers,
  GitBranch,
  Lock,
  CandlestickChart,
  Columns2,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  Bot,
  Settings2,
  Wand2,
  X
} from 'lucide-react';
import type {
  AiChatConclusionDto,
  AiWizardSyncEvent,
  MultiTimeframeForecastDto
} from '../types/aiForecast';

const TF_ORDER = ['1M', '1W', '1D', '4H', '1H', '15M'];

interface WizardWorkspaceProps {
  asset: MarketAssetConfig;
  resetSignal?: number;
  externalSyncNonce?: number;
  savedDraftByAsset?: Record<string, WizardAssetDraftPayload>;
  onDraftChange?: (payload: WizardAssetDraftPayload) => void;
  aiSyncJournal?: AiWizardSyncEvent[];
  latestAiForecast?: MultiTimeframeForecastDto | null;
  latestAiChatConclusion?: AiChatConclusionDto | null;
  activeAiProviderLabel?: string;
  onOpenAiAdvisor?: () => void;
  onOpenAiSettings?: () => void;
  onRunAiWizardAutopilot?: () => void;
  onSendWizardStateToChat?: (prompt: string) => void;
}

function findAutoAbsoluteBottom(candles: Candle[]): WaveVertex {
  if (candles.length === 0) {
    return { label: '0 (کف مطلق)', price: 0, timestamp: Date.now(), candleIndex: 0, isConfirmed: true };
  }
  const searchEnd = Math.max(2, Math.floor(candles.length * 0.5));
  let bestIdx = 0;
  let bestLow = candles[0].low;
  for (let i = 1; i < searchEnd; i++) {
    if (candles[i].low < bestLow) {
      bestLow = candles[i].low;
      bestIdx = i;
    }
  }
  return {
    label: '0 (کف مطلق)',
    price: bestLow,
    timestamp: candles[bestIdx].timestamp,
    candleIndex: bestIdx,
    isConfirmed: true
  };
}

export const WizardWorkspace: React.FC<WizardWorkspaceProps> = ({
  asset,
  resetSignal = 0,
  externalSyncNonce = 0,
  savedDraftByAsset,
  onDraftChange,
  aiSyncJournal = [],
  latestAiForecast = null,
  latestAiChatConclusion = null,
  activeAiProviderLabel,
  onOpenAiAdvisor,
  onOpenAiSettings,
  onRunAiWizardAutopilot,
  onSendWizardStateToChat
}) => {
  const [isAiMenuOpen, setIsAiMenuOpen] = useState(false);
  const aiMenuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAiMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (aiMenuRef.current && !aiMenuRef.current.contains(event.target as Node)) {
        setIsAiMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAiMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAiMenuOpen]);

  const initialDraft = savedDraftByAsset?.[asset.id] || null;

  // Full real multi-TF candles for current asset
  const { dataByTf, isLive: isLiveMarketData } = useLiveMultiTfAsset(asset);

  const boundaryReport: TimeframeBoundaryReport = useMemo(() => {
    return FractalEngine.evaluateTimeframeBoundaries(asset.marketType, asset.timeframes, dataByTf);
  }, [asset.marketType, asset.timeframes, dataByTf]);

  const [step, setStep] = useState<1 | 2 | 3>(() => initialDraft?.step || 1);
  const [step1Phase, setStep1Phase] = useState<Step1Phase>(() =>
    initialDraft?.step1Phase || (initialDraft && initialDraft.step > 1 ? 'BOTTOM' : 'TIMEFRAMES')
  );
  const [step1TimeframesConfirmed, setStep1TimeframesConfirmed] = useState<boolean>(() =>
    Boolean(
      initialDraft?.step1TimeframesConfirmed ||
        initialDraft?.step1Phase === 'BOTTOM' ||
        (initialDraft && initialDraft.step > 1)
    )
  );
  const [confirmedHighestTF, setConfirmedHighestTF] = useState<string>(
    () => initialDraft?.confirmedHighestTF || boundaryReport.highestValidTF
  );
  const [confirmedLowestTF, setConfirmedLowestTF] = useState<string>(
    () => initialDraft?.confirmedLowestTF || boundaryReport.lowestValidTF
  );
  const [previewTF, setPreviewTF] = useState<string>(
    () => initialDraft?.previewTF || boundaryReport.highestValidTF
  );
  const [isInspectingLowerWindow, setIsInspectingLowerWindow] = useState<boolean>(
    () => initialDraft?.isInspectingLowerWindow || false
  );
  const [wizardMobileView, setWizardMobileView] = useState<'SPLIT' | 'CHART' | 'PANEL'>(() =>
    initialDraft && initialDraft.step >= 2 ? 'SPLIT' : 'PANEL'
  );
  const wizardDock = useDockablePanelState('fei-wizard-dock-v1', 'LEFT');

  const highestTfCandles = useMemo(() => {
    return dataByTf[confirmedHighestTF] || dataByTf[asset.timeframes[0]] || [];
  }, [dataByTf, confirmedHighestTF, asset.timeframes]);

  const [absoluteBottom, setAbsoluteBottom] = useState<WaveVertex>(() =>
    initialDraft?.absoluteBottom || findAutoAbsoluteBottom(highestTfCandles)
  );
  const [interactionMode, setInteractionMode] = useState<ChartInteractionMode>('EDIT');

  const handleWizardInteractionMode = useCallback((mode: ChartInteractionMode) => {
    setInteractionMode(mode);
    if (mode === 'PICK_BOTTOM' || mode === 'ADD_VERTEX' || mode === 'DRAW_SCRATCH') {
      setWizardMobileView('CHART');
    }
  }, []);

  // Step 2 macro scenarios
  const [macroScenarios, setMacroScenarios] = useState<WaveScenario[]>(
    () => initialDraft?.macroScenarios || []
  );
  const [activeMacroId, setActiveMacroId] = useState<string>(() => initialDraft?.activeMacroId || '');
  const [overlayIds, setOverlayIds] = useState<string[]>([]);

  // Step 3 recursive fractal state
  const [fractalTreeNodes, setFractalTreeNodes] = useState<FractalNode[]>(
    () => initialDraft?.fractalTreeNodes || []
  );
  const [activeRootNodeId, setActiveRootNodeId] = useState<string>(
    () => initialDraft?.activeRootNodeId || ''
  );
  const [drillStack, setDrillStack] = useState<DrillDownContext[]>(
    () => initialDraft?.drillStack || []
  );
  const [subScenariosByKey, setSubScenariosByKey] = useState<Record<string, WaveScenario[]>>(
    () => initialDraft?.subScenariosByKey || {}
  );
  const [activeSubIdByKey, setActiveSubIdByKey] = useState<Record<string, string>>(
    () => initialDraft?.activeSubIdByKey || {}
  );
  const [hoveredWizardScenarioId, setHoveredWizardScenarioId] = useState<string | null>(null);
  const [highlightedLegIndex, setHighlightedLegIndex] = useState<number | null>(null);
  const [hoveredTreeHighlight, setHoveredTreeHighlight] = useState<TreeHoverHighlight | null>(null);
  const [selectedTreeHighlight, setSelectedTreeHighlight] = useState<TreeHoverHighlight | null>(null);
  const [overlayFlagsByScenarioId, setOverlayFlagsByScenarioId] = useState<
    Record<string, ScenarioChartOverlayFlags>
  >(() =>
    hydrateOverlayFlagsMapForScenarios(
      initialDraft?.macroScenarios || [],
      `wizard::${asset.id}::MACRO`,
      initialDraft?.overlayFlagsByScenarioId
    )
  );

  const macroScenariosRef = React.useRef(macroScenarios);
  macroScenariosRef.current = macroScenarios;
  const subScenariosByKeyRef = React.useRef(subScenariosByKey);
  subScenariosByKeyRef.current = subScenariosByKey;
  const drillStackRef = React.useRef(drillStack);
  drillStackRef.current = drillStack;
  const fractalTreeNodesRef = React.useRef(fractalTreeNodes);
  fractalTreeNodesRef.current = fractalTreeNodes;

  const prevResetDepsRef = React.useRef({ assetId: asset.id, resetSignal, externalSyncNonce });
  const savedDraftByAssetRef = React.useRef(savedDraftByAsset);
  savedDraftByAssetRef.current = savedDraftByAsset;
  const userCustomBottomRef = React.useRef<boolean>(Boolean(initialDraft?.absoluteBottom));
  const syncedLiveAssetRef = React.useRef<string>(isLiveMarketData && !initialDraft ? asset.id : '');

  // Auto-snap Step 1 bottom & timeframe bounds once live real candles arrive (if not overridden by user/draft)
  useEffect(() => {
    if (!isLiveMarketData) return;
    if (syncedLiveAssetRef.current === asset.id) return;
    syncedLiveAssetRef.current = asset.id;

    const hasDraft = Boolean(savedDraftByAssetRef.current?.[asset.id]);
    if (hasDraft || step !== 1 || userCustomBottomRef.current) return;

    const highTF = boundaryReport.highestValidTF;
    const lowTF = boundaryReport.lowestValidTF;
    const realHighCandles = dataByTf[highTF] || [];
    setConfirmedHighestTF(highTF);
    setConfirmedLowestTF(lowTF);
    setPreviewTF(highTF);
    if (realHighCandles.length > 0) {
      setAbsoluteBottom(findAutoAbsoluteBottom(realHighCandles));
    }
  }, [isLiveMarketData, asset.id, step, boundaryReport.highestValidTF, boundaryReport.lowestValidTF, dataByTf]);

  // Hydrate or reset wizard when asset changes, resetSignal increments, OR AI Advisor pushes a live sync update
  useEffect(() => {
    const prev = prevResetDepsRef.current;
    if (
      prev.assetId === asset.id &&
      prev.resetSignal === resetSignal &&
      prev.externalSyncNonce === externalSyncNonce
    ) {
      return;
    }
    const isExplicitReset = prev.resetSignal !== resetSignal;
    prevResetDepsRef.current = { assetId: asset.id, resetSignal, externalSyncNonce };
    if (isExplicitReset) {
      syncedLiveAssetRef.current = '';
    }

    const nextDraft = !isExplicitReset ? savedDraftByAssetRef.current?.[asset.id] : null;
    if (nextDraft) {
      userCustomBottomRef.current = true;
      setStep(nextDraft.step);
      setStep1Phase(nextDraft.step1Phase || (nextDraft.step > 1 ? 'BOTTOM' : 'TIMEFRAMES'));
      setStep1TimeframesConfirmed(
        Boolean(nextDraft.step1TimeframesConfirmed || nextDraft.step1Phase === 'BOTTOM' || nextDraft.step > 1)
      );
      setConfirmedHighestTF(nextDraft.confirmedHighestTF);
      setConfirmedLowestTF(nextDraft.confirmedLowestTF);
      setPreviewTF(nextDraft.previewTF);
      setIsInspectingLowerWindow(nextDraft.isInspectingLowerWindow);
      setAbsoluteBottom(nextDraft.absoluteBottom);
      setInteractionMode('EDIT');
      setMacroScenarios(nextDraft.macroScenarios);
      setActiveMacroId(nextDraft.activeMacroId);
      setOverlayIds([]);
      setFractalTreeNodes(nextDraft.fractalTreeNodes);
      setActiveRootNodeId(nextDraft.activeRootNodeId);
      setDrillStack(nextDraft.drillStack);
      setSubScenariosByKey(nextDraft.subScenariosByKey);
      setActiveSubIdByKey(nextDraft.activeSubIdByKey);
      setHoveredWizardScenarioId(null);
      setHighlightedLegIndex(null);
      const nextMacroList = nextDraft.macroScenarios || [];
      setOverlayFlagsByScenarioId(
        hydrateOverlayFlagsMapForScenarios(
          nextMacroList,
          `wizard::${asset.id}::MACRO`,
          nextDraft.overlayFlagsByScenarioId
        )
      );
      return;
    }

    userCustomBottomRef.current = false;
    syncedLiveAssetRef.current = isLiveMarketData ? asset.id : '';
    const highTF = boundaryReport.highestValidTF;
    const lowTF = boundaryReport.lowestValidTF;
    const initialHighCandles = dataByTf[highTF] || [];
    setStep(1);
    setStep1Phase('TIMEFRAMES');
    setStep1TimeframesConfirmed(false);
    setConfirmedHighestTF(highTF);
    setConfirmedLowestTF(lowTF);
    setPreviewTF(highTF);
    setIsInspectingLowerWindow(false);
    setAbsoluteBottom(findAutoAbsoluteBottom(initialHighCandles));
    setInteractionMode('EDIT');
    setMacroScenarios([]);
    setActiveMacroId('');
    setOverlayIds([]);
    setFractalTreeNodes([]);
    setActiveRootNodeId('');
    setDrillStack([]);
    setSubScenariosByKey({});
    setActiveSubIdByKey({});
    setHoveredWizardScenarioId(null);
    setHighlightedLegIndex(null);
    setHoveredTreeHighlight(null);
    setSelectedTreeHighlight(null);
    setOverlayFlagsByScenarioId({});
  }, [asset.id, resetSignal, externalSyncNonce, isLiveMarketData, boundaryReport.highestValidTF, boundaryReport.lowestValidTF, dataByTf]);

  const onDraftChangeRef = React.useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;

  useEffect(() => {
    onDraftChangeRef.current?.({
      assetId: asset.id,
      step,
      step1Phase,
      step1TimeframesConfirmed,
      confirmedHighestTF,
      confirmedLowestTF,
      previewTF,
      isInspectingLowerWindow,
      absoluteBottom,
      macroScenarios,
      activeMacroId,
      overlayIds,
      fractalTreeNodes,
      activeRootNodeId,
      drillStack,
      subScenariosByKey,
      activeSubIdByKey,
      overlayFlagsByScenarioId
    });
  }, [
    asset.id,
    step,
    step1Phase,
    step1TimeframesConfirmed,
    confirmedHighestTF,
    confirmedLowestTF,
    previewTF,
    isInspectingLowerWindow,
    absoluteBottom,
    macroScenarios,
    activeMacroId,
    overlayIds,
    fractalTreeNodes,
    activeRootNodeId,
    drillStack,
    subScenariosByKey,
    activeSubIdByKey,
    overlayFlagsByScenarioId
  ]);

  // Keep absoluteBottom aligned if user changes confirmedHighestTF in Step 1
  const handleChangeHighestTF = (newHighTF: string) => {
    setConfirmedHighestTF(newHighTF);
    setPreviewTF(newHighTF);
    setIsInspectingLowerWindow(false);
    userCustomBottomRef.current = false;
    const candles = dataByTf[newHighTF] || [];
    setAbsoluteBottom(findAutoAbsoluteBottom(candles));
  };

  const handleChangeStep1Phase = useCallback(
    (nextPhase: Step1Phase) => {
      if (nextPhase === 'BOTTOM' && !step1TimeframesConfirmed) return;
      setInteractionMode('EDIT');
      setIsInspectingLowerWindow(false);
      if (nextPhase === 'BOTTOM') {
        setPreviewTF(confirmedHighestTF);
      }
      setStep1Phase(nextPhase);
    },
    [step1TimeframesConfirmed, confirmedHighestTF]
  );

  const handleConfirmTimeframesPhase = useCallback(() => {
    const highIdx = TF_ORDER.indexOf(confirmedHighestTF);
    const lowIdx = TF_ORDER.indexOf(confirmedLowestTF);
    if (highIdx === -1 || lowIdx === -1 || highIdx > lowIdx) return;

    setStep1TimeframesConfirmed(true);
    setPreviewTF(confirmedHighestTF);
    setIsInspectingLowerWindow(false);
    setInteractionMode('EDIT');
    if (!userCustomBottomRef.current) {
      setAbsoluteBottom(findAutoAbsoluteBottom(highestTfCandles));
    }
    setStep1Phase('BOTTOM');
  }, [confirmedHighestTF, confirmedLowestTF, highestTfCandles]);

  // Lower TF corresponding candles for Step 1 inspection (fetches real historical lower-TF bars on demand)
  const lowerTfForStep1 = getLowerTimeframe(confirmedHighestTF);
  const step1WindowRange = useMemo(() => {
    if (!isInspectingLowerWindow || !lowerTfForStep1 || highestTfCandles.length === 0) return null;
    const endTs = highestTfCandles[highestTfCandles.length - 1].timestamp;
    return { startTs: absoluteBottom.timestamp, endTs };
  }, [isInspectingLowerWindow, lowerTfForStep1, highestTfCandles, absoluteBottom.timestamp]);

  const step1LowerWindowCandles = useLiveWindowCandles(
    asset,
    isInspectingLowerWindow ? lowerTfForStep1 : null,
    step1WindowRange
  );

  // Proceed Step 1 -> Step 2: Generate all macro scenarios from confirmedHighestTF & absoluteBottom
  const handleProceedToStep2 = useCallback(() => {
    const deg = getDegreeForTimeframe(confirmedHighestTF);
    const generated = RulesEngine.generateCandidateScenarios(
      highestTfCandles,
      confirmedHighestTF,
      deg,
      absoluteBottom.candleIndex,
      'ROOT',
      'BULLISH'
    );
    const scopeKey = `wizard::${asset.id}::MACRO`;
    const migrated = migrateOverlayFlagsAcrossScenarioRefresh(
      macroScenarios,
      generated,
      overlayFlagsByScenarioId,
      scopeKey
    );
    setOverlayFlagsByScenarioId(migrated);
    setMacroScenarios(generated);
    const primary = generated[0];
    if (primary) {
      setActiveMacroId(primary.id);
    }
    // Keep chart comparison overlays OFF by default until user explicitly toggles them via the Eye icon
    setOverlayIds([]);
    setInteractionMode('EDIT');
    setIsInspectingLowerWindow(false);
    setStep(2);
  }, [asset.id, confirmedHighestTF, highestTfCandles, absoluteBottom.candleIndex, macroScenarios, overlayFlagsByScenarioId]);

  // Build Level 1 Fractal Tree and proceed Step 2 -> Step 3
  const handleProceedToStep3 = useCallback(() => {
    const kept = macroScenarios.filter(s => s.isSelectedForTree && !s.isDiscarded);
    if (kept.length === 0) return;

    const nodes: FractalNode[] = kept.map(sc => {
      const firstV = sc.vertices[0];
      const lastV = sc.vertices[sc.vertices.length - 1];
      const hardValid = sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
      return {
        id: `node_${sc.id}`,
        scenarioId: sc.id,
        scenarioName: sc.name,
        color: sc.color,
        timeframe: sc.timeframe,
        degree: sc.degree,
        patternType: sc.patternType,
        waveLabel: 'ساختار کلان',
        role: 'ROOT',
        startTimestamp: firstV?.timestamp ?? highestTfCandles[0]?.timestamp ?? 0,
        endTimestamp: lastV?.timestamp ?? highestTfCandles[highestTfCandles.length - 1]?.timestamp ?? 0,
        startPrice: firstV?.price ?? 0,
        endPrice: lastV?.price ?? 0,
        vertices: sc.vertices,
        validityScore: sc.validityScore,
        isValid: hardValid,
        children: []
      };
    });

    fractalTreeNodesRef.current = nodes;
    setFractalTreeNodes(nodes);
    setActiveRootNodeId(nodes[0].id);
    setActiveMacroId(kept[0].id);
    setDrillStack([]);
    setInteractionMode('EDIT');
    setStep(3);
  }, [macroScenarios, highestTfCandles]);

  // Sync children into fractalTreeNodes recursively whenever sub-scenarios are updated
  const syncChildrenInTree = useCallback(
    (
      parentNodeId: string,
      subScenarios: WaveScenario[],
      drillCtx: DrillDownContext,
      nextDrillStack?: DrillDownContext[]
    ) => {
      const keptSubs = subScenarios.filter(s => s.isSelectedForTree && !s.isDiscarded);
      const childNodes: FractalNode[] = keptSubs.map(sc => {
        const hardValid = sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        return {
          id: `node_${drillCtx.nodeId}__${sc.id}`,
          scenarioId: sc.id,
          scenarioName: sc.name,
          color: sc.color,
          timeframe: sc.timeframe,
          degree: sc.degree,
          patternType: sc.patternType,
          waveLabel: drillCtx.waveLabel,
          role: drillCtx.role,
          startTimestamp: drillCtx.startTimestamp,
          endTimestamp: drillCtx.endTimestamp,
          startPrice: drillCtx.startPrice,
          endPrice: drillCtx.endPrice,
          vertices: sc.vertices,
          validityScore: sc.validityScore,
          isValid: hardValid,
          parentNodeId,
          legIndex: drillCtx.legIndex,
          drillKey: drillCtx.nodeId,
          drillStackPath: nextDrillStack,
          children: []
        };
      });

      const attachRecursively = (list: FractalNode[]): FractalNode[] =>
        list.map(node => {
          const matchesRootOrParent =
            node.id === parentNodeId ||
            (node.drillKey === parentNodeId && node.scenarioId === drillCtx.parentScenarioId);

          if (matchesRootOrParent) {
            const otherLegs = node.children.filter(c =>
              drillCtx.legIndex !== undefined && c.legIndex !== undefined
                ? c.legIndex !== drillCtx.legIndex
                : c.waveLabel !== drillCtx.waveLabel
            );
            const merged = [...otherLegs, ...childNodes].sort(
              (a, b) => (a.legIndex ?? 99) - (b.legIndex ?? 99)
            );
            return { ...node, children: merged };
          }
          if (node.children.length > 0) {
            return { ...node, children: attachRecursively(node.children) };
          }
          return node;
        });

      const nextNodes = attachRecursively(fractalTreeNodesRef.current);
      fractalTreeNodesRef.current = nextNodes;
      setFractalTreeNodes(nextNodes);
    },
    []
  );

  // Drill into a specific wave leg (triggered by button, tree leg click, or chart segment click)
  const handleDrillIntoLeg = useCallback(
    (
      parentNodeId: string,
      parentScenario: WaveScenario,
      legIndex: number,
      baseDrillStack?: DrillDownContext[]
    ) => {
      const vStart = parentScenario.vertices[legIndex];
      const vEnd = parentScenario.vertices[legIndex + 1];
      if (!vStart || !vEnd) return;

      const currentIdx = TF_ORDER.indexOf(parentScenario.timeframe);
      const lowestIdx = TF_ORDER.indexOf(confirmedLowestTF);
      if (currentIdx === -1 || lowestIdx === -1 || currentIdx >= lowestIdx) return;

      const targetTF =
        TF_ORDER.slice(currentIdx + 1, lowestIdx + 1).find(tf => boundaryReport.recommendedTFs.includes(tf)) ||
        getLowerTimeframe(parentScenario.timeframe);
      if (!targetTF) return;

      const targetIdx = TF_ORDER.indexOf(targetTF);
      const currentDegLevel = DEGREE_CONFIGS[parentScenario.degree].level;
      if (targetIdx > lowestIdx || currentDegLevel >= asset.maxAllowedDegree) return;

      const legLabel = `موج ${vStart.label}→${vEnd.label}`;
      const role = inferWaveRole(vEnd.label, parentScenario.patternType, legIndex, parentScenario);
      const direction = vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH';
      const targetDegree = getLowerDegree(parentScenario.degree);
      const key = `${parentNodeId}__${parentScenario.id}__leg${legIndex}__${targetTF}`;

      const drillCtx: DrillDownContext = {
        nodeId: key,
        parentScenarioId: parentScenario.id,
        parentScenarioName: parentScenario.name,
        parentTimeframe: parentScenario.timeframe,
        targetTimeframe: targetTF,
        waveLabel: legLabel,
        role,
        direction,
        startTimestamp: Math.min(vStart.timestamp, vEnd.timestamp),
        endTimestamp: Math.max(vStart.timestamp, vEnd.timestamp),
        startPrice: vStart.price,
        endPrice: vEnd.price,
        degree: targetDegree,
        legIndex
      };

      const nextStack = baseDrillStack ? [...baseDrillStack, drillCtx] : [...drillStack, drillCtx];

      if (!subScenariosByKey[key]) {
        const buildAlignedSubs = (legCandles: Candle[]) => {
          const { startIdx, endIdx } = resolveWindowCandleBounds(
            legCandles,
            drillCtx.startTimestamp,
            drillCtx.endTimestamp
          );

          const rawGenerated = RulesEngine.generateCandidateScenarios(
            legCandles,
            targetTF,
            targetDegree,
            startIdx,
            role,
            direction,
            parentNodeId,
            legLabel,
            endIdx
          );

          return alignAndRevalidateSubwaveScenarios({
            rawScenarios: rawGenerated,
            startIdx,
            endIdx,
            candles: legCandles,
            role,
            direction,
            waveLabel: legLabel,
            parentStartPrice: vStart.price,
            parentEndPrice: vEnd.price,
            parentNodeId,
            strictRoleIsolation: true
          });
        };

        const initialLegCandles = getRealOrFallbackCandles(asset.id, targetTF, 120, {
          startTs: drillCtx.startTimestamp,
          endTs: drillCtx.endTimestamp
        });
        const generated = buildAlignedSubs(initialLegCandles);

        setSubScenariosByKey(prev => ({ ...prev, [key]: generated }));
        if (generated[0]) {
          setActiveSubIdByKey(prev => ({ ...prev, [key]: generated[0].id }));
        }
        syncChildrenInTree(parentNodeId, generated, drillCtx, nextStack);

        // Fetch exact remote historical window candles if needed and re-align AI scenarios if untouched
        void fetchLiveWindowCandles(asset, targetTF, {
          startTs: drillCtx.startTimestamp,
          endTs: drillCtx.endTimestamp
        }).then(remoteCandles => {
          if (!remoteCandles || remoteCandles.length < 2) return;
          setSubScenariosByKey(prev => {
            const curr = prev[key];
            if (!curr || curr.some(s => s.source !== 'AI')) return prev;
            const refined = buildAlignedSubs(remoteCandles);
            syncChildrenInTree(parentNodeId, refined, drillCtx, nextStack);
            return { ...prev, [key]: refined };
          });
        });
      }

      setDrillStack(nextStack);
      setHighlightedLegIndex(null);
      setInteractionMode('EDIT');
    },
    [
      asset,
      confirmedLowestTF,
      boundaryReport.recommendedTFs,
      subScenariosByKey,
      syncChildrenInTree,
      drillStack
    ]
  );

  const handleDrillFromStep2 = useCallback(
    (legIndex: number) => {
      const currentActive = macroScenarios.find(s => s.id === activeMacroId) || macroScenarios[0];
      if (!currentActive) return;

      const keptPool = macroScenarios.filter(s => (s.isSelectedForTree && !s.isDiscarded) || s.id === currentActive.id);
      const nodes: FractalNode[] = keptPool.map(sc => {
        const firstV = sc.vertices[0];
        const lastV = sc.vertices[sc.vertices.length - 1];
        const hardValid = sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        return {
          id: `node_${sc.id}`,
          scenarioId: sc.id,
          scenarioName: sc.name,
          color: sc.color,
          timeframe: sc.timeframe,
          degree: sc.degree,
          patternType: sc.patternType,
          waveLabel: 'ساختار کلان',
          role: 'ROOT',
          startTimestamp: firstV?.timestamp ?? highestTfCandles[0]?.timestamp ?? 0,
          endTimestamp: lastV?.timestamp ?? highestTfCandles[highestTfCandles.length - 1]?.timestamp ?? 0,
          startPrice: firstV?.price ?? 0,
          endPrice: lastV?.price ?? 0,
          vertices: sc.vertices,
          validityScore: sc.validityScore,
          isValid: hardValid,
          children: []
        };
      });

      const rootId = `node_${currentActive.id}`;
      fractalTreeNodesRef.current = nodes;
      setFractalTreeNodes(nodes);
      setActiveRootNodeId(rootId);
      setStep(3);
      handleDrillIntoLeg(rootId, currentActive, legIndex, []);
    },
    [macroScenarios, activeMacroId, highestTfCandles, handleDrillIntoLeg]
  );

  // Direct jump to ANY fractal tree branch (root or nested sub-branch at any depth)
  const handleJumpToTreeBranch = useCallback(
    (node: FractalNode, rootNodeId: string) => {
      setActiveRootNodeId(rootNodeId);
      const rootNode = fractalTreeNodes.find(n => n.id === rootNodeId);
      if (rootNode) setActiveMacroId(rootNode.scenarioId);

      if (!node.drillKey || !node.drillStackPath || node.drillStackPath.length === 0) {
        setDrillStack([]);
      } else {
        setDrillStack(node.drillStackPath);
        setActiveSubIdByKey(prev => ({ ...prev, [node.drillKey!]: node.scenarioId }));
      }
      setHighlightedLegIndex(null);
      setInteractionMode('EDIT');
    },
    [fractalTreeNodes]
  );

  // Activate ANY root macro scenario (even if not originally pinned to tree)
  const handleSelectRootScenario = useCallback(
    (scenarioId: string) => {
      const target = macroScenarios.find(s => s.id === scenarioId);
      if (!target) return;

      const nodeId = `node_${target.id}`;
      setFractalTreeNodes(prev => {
        if (prev.some(n => n.scenarioId === target.id || n.id === nodeId)) {
          return prev;
        }
        const firstV = target.vertices[0];
        const lastV = target.vertices[target.vertices.length - 1];
        const hardValid = target.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        return [
          ...prev,
          {
            id: nodeId,
            scenarioId: target.id,
            scenarioName: target.name,
            color: target.color,
            timeframe: target.timeframe,
            degree: target.degree,
            patternType: target.patternType,
            waveLabel: 'ساختار کلان',
            role: 'ROOT',
            startTimestamp: firstV?.timestamp ?? highestTfCandles[0]?.timestamp ?? 0,
            endTimestamp: lastV?.timestamp ?? highestTfCandles[highestTfCandles.length - 1]?.timestamp ?? 0,
            startPrice: firstV?.price ?? 0,
            endPrice: lastV?.price ?? 0,
            vertices: target.vertices,
            validityScore: target.validityScore,
            isValid: hardValid,
            children: []
          }
        ];
      });

      setMacroScenarios(prev =>
        prev.map(s => (s.id === scenarioId ? { ...s, isSelectedForTree: true, isDiscarded: false } : s))
      );
      setActiveRootNodeId(nodeId);
      setActiveMacroId(scenarioId);
      setDrillStack([]);
      setHighlightedLegIndex(null);
      setInteractionMode('EDIT');
    },
    [macroScenarios, highestTfCandles]
  );

  // Jump directly to any node inside InteractiveElliottTree (root or drilled depth)
  const handleJumpToForestNode = useCallback(
    (node: ElliottTreeScenarioNode) => {
      if (node.depth === 0 || !node.drillStackPath || node.drillStackPath.length === 0) {
        handleSelectRootScenario(node.scenarioId);
        return;
      }
      const rootScId = node.drillStackPath[0]?.parentScenarioId;
      if (rootScId) {
        setActiveMacroId(rootScId);
        setActiveRootNodeId(`node_${rootScId}`);
      }
      setDrillStack(node.drillStackPath);
      if (node.drillKey) {
        setActiveSubIdByKey(prev => ({ ...prev, [node.drillKey!]: node.scenarioId }));
      }
      setHighlightedLegIndex(null);
      setInteractionMode('EDIT');
    },
    [handleSelectRootScenario]
  );

  // Drill into any leg of any scenario from the InteractiveElliottTree forest
  const handleDrillForestLeg = useCallback(
    (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => {
      if (parentNode.depth === 0) {
        const sc = macroScenarios.find(s => s.id === parentNode.scenarioId);
        if (sc) {
          const rootNodeId = parentNode.fractalNodeRef?.id || `node_${sc.id}`;
          handleSelectRootScenario(sc.id);
          handleDrillIntoLeg(rootNodeId, sc, leg.legIndex, []);
          return;
        }
      }
      const scopeParentId = parentNode.drillKey || parentNode.fractalNodeRef?.id || `node_${parentNode.scenarioId}`;
      const basePath = parentNode.drillStackPath || [];
      handleDrillIntoLeg(scopeParentId, parentNode.scenario, leg.legIndex, basePath);
    },
    [macroScenarios, handleSelectRootScenario, handleDrillIntoLeg]
  );

  // Current active context in Step 3
  const currentDrill = drillStack.length > 0 ? drillStack[drillStack.length - 1] : null;
  const currentDrillKey = currentDrill?.nodeId || '';

  const activeSubScenarios = currentDrill ? subScenariosByKey[currentDrillKey] || [] : [];
  const activeSubScenarioId = currentDrill ? activeSubIdByKey[currentDrillKey] || activeSubScenarios[0]?.id || '' : '';

  // Determine active chart candles & active scenario based on Wizard Step
  const step1DummyScenario: WaveScenario = useMemo(() => {
    const tf = isInspectingLowerWindow && lowerTfForStep1 ? lowerTfForStep1 : previewTF;
    return {
      id: `step1_${step1Phase.toLowerCase()}`,
      name: step1Phase === 'TIMEFRAMES' ? 'تعیین مرزهای تایم‌فریم' : 'انتخاب کف مطلق و کندل شروع',
      color: step1Phase === 'TIMEFRAMES' ? '#22d3ee' : '#f59e0b',
      isPrimary: true,
      isLocked: false,
      isSelectedForTree: true,
      patternType: 'IDEAL_CYCLE',
      degree: getDegreeForTimeframe(tf),
      direction: 'BULLISH',
      vertices: [],
      currentWave: step1Phase === 'TIMEFRAMES' ? 'فاز ۱: تایم‌فریم' : 'فاز ۲: کف مطلق',
      completionPercentage: 0,
      validityScore: 100,
      idealnessScore: 100,
      confidenceScore: 100,
      invalidationPrice: absoluteBottom.price,
      targets: [],
      rulesResults: [],
      source: 'AI',
      timeframe: tf
    };
  }, [isInspectingLowerWindow, lowerTfForStep1, previewTF, step1Phase, absoluteBottom.price]);

  const activeDrillWindowRange = useMemo(
    () =>
      step === 3 && currentDrill
        ? { startTs: currentDrill.startTimestamp, endTs: currentDrill.endTimestamp }
        : null,
    [step, currentDrill]
  );

  const step3LiveDrillCandles = useLiveWindowCandles(
    asset,
    step === 3 && currentDrill ? currentDrill.targetTimeframe : null,
    activeDrillWindowRange
  );

  const activeChartCandles: Candle[] = useMemo(() => {
    if (step === 1) {
      if (isInspectingLowerWindow && lowerTfForStep1) {
        return step1LowerWindowCandles.length >= 2
          ? step1LowerWindowCandles
          : dataByTf[lowerTfForStep1] || highestTfCandles;
      }
      return dataByTf[previewTF] || highestTfCandles;
    }
    if (step === 2) {
      return highestTfCandles;
    }
    // Step 3: never allow a 0-bar or 1-bar window to blank out the chart
    if (currentDrill) {
      if (step3LiveDrillCandles.length >= 4) {
        return step3LiveDrillCandles;
      }
      const tfFallback = dataByTf[currentDrill.targetTimeframe];
      if (tfFallback && tfFallback.length >= 4) {
        return tfFallback;
      }
      return highestTfCandles;
    }
    return highestTfCandles;
  }, [
    step,
    isInspectingLowerWindow,
    lowerTfForStep1,
    step1LowerWindowCandles,
    dataByTf,
    previewTF,
    highestTfCandles,
    currentDrill,
    step3LiveDrillCandles
  ]);

  // Keep Step 3 drilled sub-wave vertices aligned with activeChartCandles if live remote window bars arrive
  // or if an external AI sync hydrated sub-scenarios whose indices fall outside the active window.
  useEffect(() => {
    if (step !== 3 || !currentDrill || !currentDrillKey || activeChartCandles.length < 6) return;
    const list = subScenariosByKeyRef.current[currentDrillKey];
    if (!list || list.length === 0) return;
    const maxIdx = activeChartCandles.length - 1;
    const hasOutOfBounds = list.some(sc =>
      sc.vertices.some(v => v.candleIndex < 0 || v.candleIndex > maxIdx)
    );
    if (!hasOutOfBounds) return;

    const { startIdx, endIdx } = resolveWindowCandleBounds(
      activeChartCandles,
      currentDrill.startTimestamp,
      currentDrill.endTimestamp
    );
    const aligned = alignAndRevalidateSubwaveScenarios({
      rawScenarios: list,
      startIdx,
      endIdx,
      candles: activeChartCandles,
      role: currentDrill.role,
      direction: currentDrill.direction,
      waveLabel: currentDrill.waveLabel,
      parentStartPrice: currentDrill.startPrice,
      parentEndPrice: currentDrill.endPrice,
      parentNodeId: currentDrill.nodeId,
      strictRoleIsolation: true
    });
    subScenariosByKeyRef.current = { ...subScenariosByKeyRef.current, [currentDrillKey]: aligned };
    setSubScenariosByKey(prev => ({ ...prev, [currentDrillKey]: aligned }));
  }, [step, currentDrill, currentDrillKey, activeChartCandles]);

  // Active Scenario for ChartStudio
  const activeScenarioForChart: WaveScenario = useMemo(() => {
    if (step === 1) return step1DummyScenario;
    if (step === 2) {
      return macroScenarios.find(s => s.id === activeMacroId) || macroScenarios[0] || step1DummyScenario;
    }
    if (currentDrill) {
      return (
        activeSubScenarios.find(s => s.id === activeSubScenarioId) ||
        activeSubScenarios[0] ||
        step1DummyScenario
      );
    }
    const rootNode = fractalTreeNodes.find(n => n.id === activeRootNodeId) || fractalTreeNodes[0];
    const matchedMacro = macroScenarios.find(s => s.id === rootNode?.scenarioId);
    return matchedMacro || macroScenarios[0] || step1DummyScenario;
  }, [
    step,
    step1DummyScenario,
    macroScenarios,
    activeMacroId,
    currentDrill,
    activeSubScenarios,
    activeSubScenarioId,
    fractalTreeNodes,
    activeRootNodeId
  ]);

  const wizardOverlayScopeKey = useMemo(() => {
    return step === 3 && currentDrill ? `wizard::${asset.id}::${currentDrillKey}` : `wizard::${asset.id}::MACRO`;
  }, [asset.id, step, currentDrill, currentDrillKey]);

  const wizardOverlayPool = useMemo(() => {
    if (step === 1) return [];
    if (step === 3 && currentDrill) return activeSubScenarios;
    return macroScenarios;
  }, [step, currentDrill, activeSubScenarios, macroScenarios]);

  useEffect(() => {
    if (wizardOverlayPool.length === 0) return;
    const hydrated = hydrateOverlayFlagsMapForScenarios(
      wizardOverlayPool,
      wizardOverlayScopeKey,
      overlayFlagsByScenarioId
    );
    const hasMissing = wizardOverlayPool.some(sc => {
      const scopedId = buildScopedScenarioIdKey(wizardOverlayScopeKey, sc.id);
      const next = hydrated[scopedId];
      const curr = overlayFlagsByScenarioId[scopedId];
      return Boolean(next && !curr);
    });
    if (hasMissing) {
      setOverlayFlagsByScenarioId(prev => ({ ...prev, ...hydrated }));
    }
  }, [wizardOverlayPool, wizardOverlayScopeKey, overlayFlagsByScenarioId]);

  const activeScopeOverlayFlagsByScenarioId: Record<string, ScenarioChartOverlayFlags> = useMemo(() => {
    const map: Record<string, ScenarioChartOverlayFlags> = {};
    for (const sc of wizardOverlayPool) {
      map[sc.id] = resolveScenarioOverlayFlags(overlayFlagsByScenarioId, wizardOverlayScopeKey, sc.id);
    }
    return map;
  }, [wizardOverlayPool, overlayFlagsByScenarioId, wizardOverlayScopeKey]);

  const activeScenarioOverlayFlags: ScenarioChartOverlayFlags = useMemo(() => {
    return (
      activeScopeOverlayFlagsByScenarioId[activeScenarioForChart.id] ||
      resolveScenarioOverlayFlags(overlayFlagsByScenarioId, wizardOverlayScopeKey, activeScenarioForChart.id)
    );
  }, [activeScopeOverlayFlagsByScenarioId, overlayFlagsByScenarioId, wizardOverlayScopeKey, activeScenarioForChart.id]);

  const handleToggleScenarioOverlay = useCallback(
    (layer: keyof ScenarioChartOverlayFlags, targetId?: string) => {
      const id = targetId || activeScenarioForChart.id;
      if (!id) return;
      const scopedId = buildScopedScenarioIdKey(wizardOverlayScopeKey, id);
      setOverlayFlagsByScenarioId(prev => {
        const curr = prev[scopedId] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
        const nextFlags: ScenarioChartOverlayFlags = { ...curr, [layer]: !curr[layer] };
        persistScenarioOverlayFlags(id, nextFlags, wizardOverlayPool, wizardOverlayScopeKey);
        return {
          ...prev,
          [scopedId]: nextFlags
        };
      });
    },
    [activeScenarioForChart.id, wizardOverlayPool, wizardOverlayScopeKey]
  );

  const handleResetScenarioOverlays = useCallback(
    (targetId?: string) => {
      const id = targetId || activeScenarioForChart.id;
      if (!id) return;
      const scopedId = buildScopedScenarioIdKey(wizardOverlayScopeKey, id);
      const resetFlags = { ...DEFAULT_SCENARIO_OVERLAY_FLAGS };
      persistScenarioOverlayFlags(id, resetFlags, wizardOverlayPool, wizardOverlayScopeKey);
      setOverlayFlagsByScenarioId(prev => ({
        ...prev,
        [scopedId]: resetFlags
      }));
    },
    [activeScenarioForChart.id, wizardOverlayPool, wizardOverlayScopeKey]
  );

  const overlayScenariosForChart: WaveScenario[] = useMemo(() => {
    if (step === 1) return [];
    const pool =
      step === 2
        ? macroScenarios
        : currentDrill
        ? activeSubScenarios
        : macroScenarios.filter(s => s.isSelectedForTree);
    return pool.filter(s => overlayIds.includes(s.id) && !s.isDiscarded);
  }, [step, macroScenarios, currentDrill, activeSubScenarios, overlayIds]);

  useEffect(() => {
    setHoveredWizardScenarioId(null);
    setHighlightedLegIndex(null);
    setHoveredTreeHighlight(null);
  }, [step, currentDrillKey]);

  const hoveredScenarioForChart: WaveScenario | null = useMemo(() => {
    if (step === 1 || !hoveredWizardScenarioId) return null;
    const pool = step === 2 || !currentDrill ? macroScenarios : activeSubScenarios;
    return pool.find(s => s.id === hoveredWizardScenarioId) || null;
  }, [step, hoveredWizardScenarioId, currentDrill, macroScenarios, activeSubScenarios]);

  const updateFractalTreeNodeRecursively = (
    nodes: FractalNode[],
    scenarioId: string,
    updater: (node: FractalNode) => FractalNode
  ): FractalNode[] =>
    nodes.map(n => ({
      ...(n.scenarioId === scenarioId ? updater(n) : n),
      children: n.children.length > 0 ? updateFractalTreeNodeRecursively(n.children, scenarioId, updater) : n.children
    }));

  // Update vertices handler (works for Step 2 macro, Step 3 Level 1, OR Step 3 drilled-down sub-scenario)
  const handleUpdateVertices = (newVertices: WaveVertex[], targetScenarioId?: string) => {
    const targetId = targetScenarioId || activeScenarioForChart.id;
    const latestRoots = macroScenariosRef.current;
    const latestSubMap = subScenariosByKeyRef.current;
    const latestDrillStack = drillStackRef.current;
    const latestTree = fractalTreeNodesRef.current;
    const activeDrillCtx = latestDrillStack.length > 0 ? latestDrillStack[latestDrillStack.length - 1] : currentDrill;
    const activeDrillKey = activeDrillCtx?.nodeId || currentDrillKey;

    if (step === 3 && activeDrillCtx && (latestSubMap[activeDrillKey] || []).some(s => s.id === targetId)) {
      const list = latestSubMap[activeDrillKey] || [];
      const bounds = resolveWindowCandleBounds(
        activeChartCandles,
        activeDrillCtx.startTimestamp,
        activeDrillCtx.endTimestamp
      );
      let editedChild: WaveScenario | null = null;
      let skipSyncForScratch = false;

      const updatedList: WaveScenario[] = list.map((sc): WaveScenario => {
        if (sc.id !== targetId) return sc;
        const isManualScratch = interactionMode === 'DRAW_SCRATCH' && sc.source === 'MANUAL_DRAW';
        if (isManualScratch) skipSyncForScratch = true;
        const alignedVerts = isManualScratch
          ? newVertices
          : alignSubwaveToParentInterval(
              newVertices,
              bounds.startIdx,
              bounds.endIdx,
              activeChartCandles
            );
        const val = RulesEngine.validateStructure(
          sc.patternType,
          alignedVerts,
          sc.direction,
          activeDrillCtx.role,
          activeDrillCtx.waveLabel,
          activeChartCandles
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
          activeChartCandles
        );
        return editedChild;
      });

      const baseSubMap = { ...latestSubMap, [activeDrillKey]: updatedList };
      if (editedChild && !skipSyncForScratch) {
        const synced = syncFractalHierarchyBottomUp({
          assetId: asset.id,
          highestTimeframe: confirmedHighestTF,
          highestCandles: highestTfCandles,
          drillStack: latestDrillStack,
          editedScenario: editedChild,
          subScenariosByKey: baseSubMap,
          macroScenarios: latestRoots,
          fractalTreeNodes: latestTree
        });
        macroScenariosRef.current = synced.macroScenarios;
        subScenariosByKeyRef.current = synced.subScenariosByKey;
        drillStackRef.current = synced.drillStack;
        if (synced.fractalTreeNodes) {
          fractalTreeNodesRef.current = synced.fractalTreeNodes;
          setFractalTreeNodes(synced.fractalTreeNodes);
        }
        setMacroScenarios(synced.macroScenarios);
        setSubScenariosByKey(synced.subScenariosByKey);
        setDrillStack(synced.drillStack);
        const activeDrill = synced.drillStack[synced.drillStack.length - 1] || activeDrillCtx;
        syncChildrenInTree(activeDrill.nodeId, updatedList, activeDrill, synced.drillStack);
      } else {
        subScenariosByKeyRef.current = baseSubMap;
        setSubScenariosByKey(baseSubMap);
        syncChildrenInTree(activeDrillCtx.nodeId, updatedList, activeDrillCtx, latestDrillStack);
      }
      return;
    }

    if (latestRoots.some(s => s.id === targetId)) {
      let editedMacro: WaveScenario | null = null;
      const nextMacro = latestRoots.map(sc => {
        if (sc.id !== targetId) return sc;
        const val = RulesEngine.validateStructure(sc.patternType, newVertices, sc.direction, 'ROOT', '', highestTfCandles);
        editedMacro = RulesEngine.withScenarioValidationMetadata(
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
          highestTfCandles
        );
        return editedMacro;
      });
      macroScenariosRef.current = nextMacro;
      setMacroScenarios(nextMacro);

      if (step === 3 && editedMacro) {
        const scObj: WaveScenario = editedMacro;
        const hardValid = scObj.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        const updatedTree = latestTree.map(n =>
          n.scenarioId === scObj.id
            ? {
                ...n,
                vertices: newVertices,
                startPrice: newVertices[0]?.price ?? n.startPrice,
                endPrice: newVertices[newVertices.length - 1]?.price ?? n.endPrice,
                startTimestamp: newVertices[0]?.timestamp ?? n.startTimestamp,
                endTimestamp: newVertices[newVertices.length - 1]?.timestamp ?? n.endTimestamp,
                validityScore: scObj.validityScore,
                isValid: hardValid
              }
            : n
        );
        const topDown = syncFractalHierarchyTopDown({
          assetId: asset.id,
          parentScenario: scObj,
          parentNodeKeyOrId: `node_${scObj.id}`,
          subScenariosByKey: latestSubMap,
          fractalTreeNodes: updatedTree
        });
        const nextTree = topDown.fractalTreeNodes || updatedTree;
        subScenariosByKeyRef.current = topDown.subScenariosByKey;
        fractalTreeNodesRef.current = nextTree;
        setSubScenariosByKey(topDown.subScenariosByKey);
        setFractalTreeNodes(nextTree);
      }
      return;
    }

    // Cross-scope fallback: targetScenarioId lives in another drilled sub-branch
    for (const [key, list] of Object.entries(latestSubMap)) {
      if (!list.some(s => s.id === targetId)) continue;
      let updatedChild: WaveScenario | null = null;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId) return sc;
        const branchCandles = dataByTf[sc.timeframe] || activeChartCandles;
        const role = sc.parentLegLabel ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel) : 'ROOT';
        const val = RulesEngine.validateStructure(sc.patternType, newVertices, sc.direction, role, sc.parentLegLabel || '', branchCandles);
        updatedChild = RulesEngine.withScenarioValidationMetadata(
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
        return updatedChild;
      });
      const nextSubMap = { ...latestSubMap, [key]: updatedList };
      subScenariosByKeyRef.current = nextSubMap;
      setSubScenariosByKey(nextSubMap);
      if (step === 3 && updatedChild) {
        const scObj: WaveScenario = updatedChild;
        const hardValid = scObj.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        const nextTree = updateFractalTreeNodeRecursively(latestTree, scObj.id, n => ({
          ...n,
          vertices: newVertices,
          startPrice: newVertices[0]?.price ?? n.startPrice,
          endPrice: newVertices[newVertices.length - 1]?.price ?? n.endPrice,
          startTimestamp: newVertices[0]?.timestamp ?? n.startTimestamp,
          endTimestamp: newVertices[newVertices.length - 1]?.timestamp ?? n.endTimestamp,
          validityScore: scObj.validityScore,
          isValid: hardValid
        }));
        fractalTreeNodesRef.current = nextTree;
        setFractalTreeNodes(nextTree);
      }
      return;
    }
  };

  // Update pattern handler (works for Step 2, Step 3 Level 1, and Step 3 drilled-down or cross-branch)
  const handlePatternChange = (newPattern: PatternFamily, targetScenarioId?: string) => {
    const targetId = targetScenarioId || activeScenarioForChart.id;
    const latestRoots = macroScenariosRef.current;
    const latestSubMap = subScenariosByKeyRef.current;
    const latestDrillStack = drillStackRef.current;
    const latestTree = fractalTreeNodesRef.current;
    const activeDrillCtx = latestDrillStack.length > 0 ? latestDrillStack[latestDrillStack.length - 1] : currentDrill;
    const activeDrillKey = activeDrillCtx?.nodeId || currentDrillKey;

    if (step === 3 && activeDrillCtx && (latestSubMap[activeDrillKey] || []).some(s => s.id === targetId)) {
      const list = latestSubMap[activeDrillKey] || [];
      let editedChild: WaveScenario | null = null;
      const updatedList: WaveScenario[] = list.map((sc): WaveScenario => {
        if (sc.id !== targetId || sc.isLocked) return sc;
        const adaptedVertices = adaptVerticesForPatternTransition(
          sc.vertices,
          sc.patternType,
          newPattern,
          activeDrillCtx.role
        );
        const val = RulesEngine.validateStructure(
          newPattern,
          adaptedVertices,
          sc.direction,
          activeDrillCtx.role,
          activeDrillCtx.waveLabel,
          activeChartCandles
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
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          activeChartCandles
        );
        return editedChild;
      });
      const baseSubMap = { ...latestSubMap, [activeDrillKey]: updatedList };
      if (editedChild) {
        const synced = syncFractalHierarchyBottomUp({
          assetId: asset.id,
          highestTimeframe: confirmedHighestTF,
          highestCandles: highestTfCandles,
          drillStack: latestDrillStack,
          editedScenario: editedChild,
          subScenariosByKey: baseSubMap,
          macroScenarios: latestRoots,
          fractalTreeNodes: latestTree
        });
        macroScenariosRef.current = synced.macroScenarios;
        subScenariosByKeyRef.current = synced.subScenariosByKey;
        drillStackRef.current = synced.drillStack;
        if (synced.fractalTreeNodes) {
          fractalTreeNodesRef.current = synced.fractalTreeNodes;
          setFractalTreeNodes(synced.fractalTreeNodes);
        }
        setMacroScenarios(synced.macroScenarios);
        setSubScenariosByKey(synced.subScenariosByKey);
        setDrillStack(synced.drillStack);
        const activeDrill = synced.drillStack[synced.drillStack.length - 1] || activeDrillCtx;
        syncChildrenInTree(activeDrill.nodeId, updatedList, activeDrill, synced.drillStack);
      } else {
        subScenariosByKeyRef.current = baseSubMap;
        setSubScenariosByKey(baseSubMap);
        syncChildrenInTree(activeDrillCtx.nodeId, updatedList, activeDrillCtx, latestDrillStack);
      }
      return;
    }

    if (latestRoots.some(s => s.id === targetId)) {
      let editedRoot: WaveScenario | null = null;
      const nextRoots = latestRoots.map(sc => {
        if (sc.id !== targetId || sc.isLocked) return sc;
        const adaptedVertices = adaptVerticesForPatternTransition(sc.vertices, sc.patternType, newPattern, 'ROOT');
        const val = RulesEngine.validateStructure(newPattern, adaptedVertices, sc.direction, 'ROOT', '', highestTfCandles);
        editedRoot = RulesEngine.withScenarioValidationMetadata(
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
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          highestTfCandles
        );
        return editedRoot;
      });
      macroScenariosRef.current = nextRoots;
      setMacroScenarios(nextRoots);
      if (step === 3 && editedRoot) {
        const scObj: WaveScenario = editedRoot;
        const hardValid = scObj.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        const nextTree = latestTree.map(n =>
          n.scenarioId === scObj.id
            ? { ...n, patternType: newPattern, vertices: scObj.vertices, validityScore: scObj.validityScore, isValid: hardValid }
            : n
        );
        fractalTreeNodesRef.current = nextTree;
        setFractalTreeNodes(nextTree);
      }
      return;
    }

    // Cross-scope fallback: targetScenarioId lives in another drilled sub-branch
    for (const [key, list] of Object.entries(latestSubMap)) {
      if (!list.some(s => s.id === targetId)) continue;
      let editedChild: WaveScenario | null = null;
      const updatedList = list.map(sc => {
        if (sc.id !== targetId || sc.isLocked) return sc;
        const branchCandles = dataByTf[sc.timeframe] || activeChartCandles;
        const role = sc.parentLegLabel ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel) : 'ROOT';
        const adaptedVertices = adaptVerticesForPatternTransition(sc.vertices, sc.patternType, newPattern, role);
        const val = RulesEngine.validateStructure(newPattern, adaptedVertices, sc.direction, role, sc.parentLegLabel || '', branchCandles);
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
            source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          branchCandles
        );
        return editedChild;
      });
      const nextSubMap = { ...latestSubMap, [key]: updatedList };
      subScenariosByKeyRef.current = nextSubMap;
      setSubScenariosByKey(nextSubMap);
      if (step === 3 && editedChild) {
        const scObj: WaveScenario = editedChild;
        const hardValid = scObj.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        const nextTree = updateFractalTreeNodeRecursively(latestTree, scObj.id, n => ({
          ...n,
          patternType: newPattern,
          vertices: scObj.vertices,
          validityScore: scObj.validityScore,
          isValid: hardValid
        }));
        fractalTreeNodesRef.current = nextTree;
        setFractalTreeNodes(nextTree);
      }
      return;
    }
  };

  const handleValidateWizardScenario = (scenarioId: string, summary: ValidationSummary) => {
    const hardValid = summary.rules.filter(r => r.type === 'HARD').every(r => r.passed);
    const latestRoots = macroScenariosRef.current;
    const latestSubMap = subScenariosByKeyRef.current;
    const latestDrillStack = drillStackRef.current;
    const latestTree = fractalTreeNodesRef.current;
    const activeDrillCtx = latestDrillStack.length > 0 ? latestDrillStack[latestDrillStack.length - 1] : currentDrill;
    const activeDrillKey = activeDrillCtx?.nodeId || currentDrillKey;

    if (step === 3 && activeDrillCtx && (latestSubMap[activeDrillKey] || []).some(s => s.id === scenarioId)) {
      const list = latestSubMap[activeDrillKey] || [];
      let validatedChild: WaveScenario | null = null;
      const updatedList: WaveScenario[] = list.map(sc => {
        if (sc.id !== scenarioId) return sc;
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
          activeChartCandles
        );
        return validatedChild;
      });
      const baseSubMap = { ...latestSubMap, [activeDrillKey]: updatedList };
      if (validatedChild) {
        const synced = syncFractalHierarchyBottomUp({
          assetId: asset.id,
          highestTimeframe: confirmedHighestTF,
          highestCandles: highestTfCandles,
          drillStack: latestDrillStack,
          editedScenario: validatedChild,
          subScenariosByKey: baseSubMap,
          macroScenarios: latestRoots,
          fractalTreeNodes: latestTree
        });
        macroScenariosRef.current = synced.macroScenarios;
        subScenariosByKeyRef.current = synced.subScenariosByKey;
        drillStackRef.current = synced.drillStack;
        if (synced.fractalTreeNodes) {
          fractalTreeNodesRef.current = synced.fractalTreeNodes;
          setFractalTreeNodes(synced.fractalTreeNodes);
        }
        setMacroScenarios(synced.macroScenarios);
        setSubScenariosByKey(synced.subScenariosByKey);
        setDrillStack(synced.drillStack);
        const activeDrill = synced.drillStack[synced.drillStack.length - 1] || activeDrillCtx;
        syncChildrenInTree(activeDrill.nodeId, updatedList, activeDrill, synced.drillStack);
      } else {
        subScenariosByKeyRef.current = baseSubMap;
        setSubScenariosByKey(baseSubMap);
        syncChildrenInTree(activeDrillCtx.nodeId, updatedList, activeDrillCtx, latestDrillStack);
      }
      return;
    }

    if (latestRoots.some(s => s.id === scenarioId)) {
      const nextRoots = latestRoots.map(sc =>
        sc.id === scenarioId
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
              highestTfCandles
            )
          : sc
      );
      macroScenariosRef.current = nextRoots;
      setMacroScenarios(nextRoots);
      if (step === 3) {
        const nextTree = latestTree.map(n =>
          n.scenarioId === scenarioId
            ? { ...n, patternType: summary.patternType, validityScore: summary.validityScore, isValid: hardValid }
            : n
        );
        fractalTreeNodesRef.current = nextTree;
        setFractalTreeNodes(nextTree);
      }
      return;
    }

    // Cross-scope fallback: scenarioId lives in another drilled sub-branch
    for (const [key, list] of Object.entries(latestSubMap)) {
      if (!list.some(s => s.id === scenarioId)) continue;
      const updatedList = list.map(sc => {
        if (sc.id !== scenarioId) return sc;
        const branchCandles = dataByTf[sc.timeframe] || activeChartCandles;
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
      const nextSubMap = { ...latestSubMap, [key]: updatedList };
      subScenariosByKeyRef.current = nextSubMap;
      setSubScenariosByKey(nextSubMap);
      if (step === 3) {
        const nextTree = updateFractalTreeNodeRecursively(latestTree, scenarioId, n => ({
          ...n,
          patternType: summary.patternType,
          validityScore: summary.validityScore,
          isValid: hardValid
        }));
        fractalTreeNodesRef.current = nextTree;
        setFractalTreeNodes(nextTree);
      }
      return;
    }
  };

  // Build flat list of all tree branches across all levels for Target & PRZ/TMV Tree View
  const allTreeBranchItems: TargetProjectionBranchItem[] = useMemo(() => {
    const items: TargetProjectionBranchItem[] = [];
    const walk = (nodes: FractalNode[], rootId: string, prefixPath: string) => {
      nodes.forEach(node => {
        const isRoot = !node.drillKey;
        const sc = isRoot
          ? macroScenarios.find(m => m.id === node.scenarioId)
          : (subScenariosByKey[node.drillKey!] || []).find(sub => sub.id === node.scenarioId);

        if (sc && !sc.isDiscarded) {
          const branchLabel = prefixPath ? `${prefixPath} › ${node.waveLabel}` : `${node.waveLabel} (${node.timeframe})`;
          const branchCandles =
            node.drillStackPath && node.drillStackPath.length > 0
              ? getRealOrFallbackCandles(asset.id, node.timeframe, 120, {
                  startTs: node.startTimestamp,
                  endTs: node.endTimestamp
                })
              : highestTfCandles;
          const isCurrentActive = isRoot
            ? !currentDrill && activeMacroId === sc.id
            : Boolean(currentDrill && currentDrill.nodeId === node.drillKey && activeSubScenarioId === sc.id);

          items.push({
            id: node.id,
            scenario: sc,
            timeframe: node.timeframe,
            branchPathLabel: branchLabel,
            parentRole: node.role,
            parentWaveLabel: isRoot ? '' : node.waveLabel,
            isActiveOnChart: isCurrentActive,
            drillStackPath: node.drillStackPath,
            candlesForBranch: branchCandles,
            onActivateBranch: () => handleJumpToTreeBranch(node, rootId)
          });
        }

        if (node.children.length > 0) {
          const nextPrefix = prefixPath ? `${prefixPath} › ${node.waveLabel}` : node.scenarioName.split('(')[0].trim();
          walk(node.children, rootId, nextPrefix);
        }
      });
    };

    fractalTreeNodes.forEach(rootNode => walk([rootNode], rootNode.id, ''));
    return items;
  }, [
    fractalTreeNodes,
    macroScenarios,
    subScenariosByKey,
    asset.id,
    highestTfCandles,
    currentDrill,
    activeMacroId,
    activeSubScenarioId,
    handleJumpToTreeBranch
  ]);

  // Create scratch scenario in Step 2 or Step 3
  const handleCreateScratchScenario = () => {
    const tf = step === 2 || !currentDrill ? confirmedHighestTF : currentDrill.targetTimeframe;
    const deg = getDegreeForTimeframe(tf);
    const parentRole = currentDrill?.role || 'ROOT';
    const parentDir = currentDrill?.direction || 'BULLISH';
    const count = step === 2 || !currentDrill ? macroScenarios.length : activeSubScenarios.length;
    const color = SCENARIO_COLORS[count % SCENARIO_COLORS.length];
    const newId = `sc_scratch_${Date.now()}`;

    const newSc: WaveScenario = {
      id: newId,
      name: `سناریوی دستی ${count + 1}`,
      color,
      isPrimary: false,
      isLocked: false,
      isSelectedForTree: true,
      patternType: parentRole === 'CORRECTIVE' ? 'ZIGZAG' : 'IDEAL_CYCLE',
      degree: deg,
      direction: parentDir,
      vertices: [],
      currentWave: 'ترسیم دستی کاربر',
      completionPercentage: 0,
      validityScore: 0,
      idealnessScore: 0,
      confidenceScore: 0,
      invalidationPrice: 0,
      targets: [],
      rulesResults: [],
      source: 'MANUAL_DRAW',
      timeframe: tf,
      parentNodeId: currentDrill?.nodeId,
      parentLegLabel: currentDrill?.waveLabel
    };

    if (step === 2 || !currentDrill) {
      setMacroScenarios(prev => [newSc, ...prev]);
      setActiveMacroId(newId);
      if (step === 3) {
        const newNodeId = `node_${newId}`;
        setFractalTreeNodes(prev => [
          {
            id: newNodeId,
            scenarioId: newId,
            scenarioName: newSc.name,
            color: newSc.color,
            timeframe: tf,
            degree: deg,
            patternType: newSc.patternType,
            waveLabel: 'ساختار کلان دستی',
            role: 'ROOT',
            startTimestamp: highestTfCandles[0]?.timestamp ?? 0,
            endTimestamp: highestTfCandles[highestTfCandles.length - 1]?.timestamp ?? 0,
            startPrice: 0,
            endPrice: 0,
            vertices: [],
            validityScore: 0,
            isValid: false,
            children: []
          },
          ...prev
        ]);
        setActiveRootNodeId(newNodeId);
      }
    } else if (step === 3 && currentDrill) {
      setSubScenariosByKey(prev => ({
        ...prev,
        [currentDrillKey]: [newSc, ...(prev[currentDrillKey] || [])]
      }));
      setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: newId }));
    }
    setInteractionMode('DRAW_SCRATCH');
  };

  const handleDirectionChange = (newDirection: WaveDirection) => {
    const targetId = activeScenarioForChart.id;
    if (step === 2 || (step === 3 && !currentDrill)) {
      let editedMacro: WaveScenario | null = null;
      const nextMacro = macroScenarios.map(sc => {
        if (sc.id !== targetId) return sc;
        const val = RulesEngine.validateStructure(sc.patternType, sc.vertices, newDirection, 'ROOT', '', highestTfCandles);
        editedMacro = {
          ...sc,
          direction: newDirection,
          validityScore: val.validityScore,
          idealnessScore: val.idealnessScore,
          confidenceScore: val.confidenceScore,
          invalidationPrice: val.invalidationPrice,
          targets: val.targets,
          rulesResults: val.rules,
          source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
        };
        return editedMacro;
      });
      setMacroScenarios(nextMacro);

      if (step === 3 && editedMacro) {
        const scObj: WaveScenario = editedMacro;
        const hardValid = scObj.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        const topDown = syncFractalHierarchyTopDown({
          assetId: asset.id,
          parentScenario: scObj,
          parentNodeKeyOrId: `node_${scObj.id}`,
          subScenariosByKey,
          fractalTreeNodes: fractalTreeNodes.map(n =>
            n.scenarioId === scObj.id ? { ...n, validityScore: scObj.validityScore, isValid: hardValid } : n
          )
        });
        setSubScenariosByKey(topDown.subScenariosByKey);
        if (topDown.fractalTreeNodes) setFractalTreeNodes(topDown.fractalTreeNodes);
      }
    } else if (step === 3 && currentDrill) {
      const list = subScenariosByKey[currentDrillKey] || [];
      let editedChild: WaveScenario | null = null;
      const updatedList: WaveScenario[] = list.map(sc => {
        if (sc.id !== targetId) return sc;
        const val = RulesEngine.validateStructure(
          sc.patternType,
          sc.vertices,
          newDirection,
          currentDrill.role,
          currentDrill.waveLabel,
          activeChartCandles
        );
        editedChild = {
          ...sc,
          direction: newDirection,
          validityScore: val.validityScore,
          idealnessScore: val.idealnessScore,
          confidenceScore: val.confidenceScore,
          invalidationPrice: val.invalidationPrice,
          targets: val.targets,
          rulesResults: val.rules,
          source: sc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
        };
        return editedChild;
      });
      const baseSubMap = { ...subScenariosByKey, [currentDrillKey]: updatedList };
      if (editedChild) {
        const synced = syncFractalHierarchyBottomUp({
          assetId: asset.id,
          highestTimeframe: confirmedHighestTF,
          highestCandles: highestTfCandles,
          drillStack,
          editedScenario: editedChild,
          subScenariosByKey: baseSubMap,
          macroScenarios,
          fractalTreeNodes
        });
        setMacroScenarios(synced.macroScenarios);
        setSubScenariosByKey(synced.subScenariosByKey);
        setDrillStack(synced.drillStack);
        if (synced.fractalTreeNodes) setFractalTreeNodes(synced.fractalTreeNodes);
        const activeDrill = synced.drillStack[synced.drillStack.length - 1] || currentDrill;
        syncChildrenInTree(activeDrill.nodeId, updatedList, activeDrill, synced.drillStack);
      } else {
        setSubScenariosByKey(baseSubMap);
      }
    }
  };

  const handleCreateCustomScenarioWithPattern = (
    pattern: PatternFamily,
    vertices: WaveVertex[],
    customName?: string
  ) => {
    if (step < 2) return;
    const tf = step === 2 || !currentDrill ? confirmedHighestTF : currentDrill.targetTimeframe;
    const deg = getDegreeForTimeframe(tf);
    const parentRole = currentDrill?.role || 'ROOT';
    const safePattern: PatternFamily =
      currentDrill && !isPatternAllowedForRole(pattern, parentRole)
        ? parentRole === 'CORRECTIVE'
          ? 'ZIGZAG'
          : 'IDEAL_CYCLE'
        : pattern;
    const inferDir: WaveDirection =
      vertices.length >= 2
        ? vertices[1].price >= vertices[0].price
          ? 'BULLISH'
          : 'BEARISH'
        : currentDrill?.direction || 'BULLISH';

    const count = step === 2 || !currentDrill ? macroScenarios.length : activeSubScenarios.length;
    const color = SCENARIO_COLORS[count % SCENARIO_COLORS.length];
    const newId = `sc_tv_${Date.now()}`;

    let finalVerts = vertices;
    if (step === 3 && currentDrill && vertices.length > 0) {
      const bounds = resolveWindowCandleBounds(
        activeChartCandles,
        currentDrill.startTimestamp,
        currentDrill.endTimestamp
      );
      finalVerts = alignSubwaveToParentInterval(vertices, bounds.startIdx, bounds.endIdx, activeChartCandles);
    }

    const val = RulesEngine.validateStructure(
      safePattern,
      finalVerts,
      inferDir,
      parentRole,
      currentDrill?.waveLabel || '',
      activeChartCandles
    );

    const newSc: WaveScenario = RulesEngine.withScenarioValidationMetadata(
      {
        id: newId,
        name: customName ? `${customName} (${count + 1})` : `سناریوی دستی ${count + 1}`,
        color,
        isPrimary: false,
        isLocked: false,
        isSelectedForTree: true,
        patternType: safePattern,
        degree: deg,
        direction: inferDir,
        vertices: finalVerts,
        currentWave: finalVerts.length >= 2 ? 'الگوی ترسیم‌شده' : 'ترسیم دستی کاربر',
        completionPercentage: finalVerts.length >= 2 ? 75 : 0,
        validityScore: val.validityScore,
        idealnessScore: val.idealnessScore,
        confidenceScore: val.confidenceScore,
        invalidationPrice: val.invalidationPrice,
        targets: val.targets,
        rulesResults: val.rules,
        source: 'MANUAL_DRAW',
        timeframe: tf,
        parentNodeId: currentDrill?.nodeId,
        parentLegLabel: currentDrill?.waveLabel
      },
      val,
      activeChartCandles
    );

    if (step === 2 || !currentDrill) {
      setMacroScenarios(prev => [newSc, ...prev]);
      setActiveMacroId(newId);
      if (step === 3) {
        const newNodeId = `node_${newId}`;
        const hardValid = newSc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
        setFractalTreeNodes(prev => [
          {
            id: newNodeId,
            scenarioId: newId,
            scenarioName: newSc.name,
            color: newSc.color,
            timeframe: tf,
            degree: deg,
            patternType: newSc.patternType,
            waveLabel: 'ساختار کلان دستی',
            role: 'ROOT',
            startTimestamp: finalVerts[0]?.timestamp ?? highestTfCandles[0]?.timestamp ?? 0,
            endTimestamp: finalVerts[finalVerts.length - 1]?.timestamp ?? highestTfCandles[highestTfCandles.length - 1]?.timestamp ?? 0,
            startPrice: finalVerts[0]?.price ?? 0,
            endPrice: finalVerts[finalVerts.length - 1]?.price ?? 0,
            vertices: finalVerts,
            validityScore: newSc.validityScore,
            isValid: hardValid,
            children: []
          },
          ...prev
        ]);
        setActiveRootNodeId(newNodeId);
      }
    } else if (step === 3 && currentDrill) {
      setSubScenariosByKey(prev => ({
        ...prev,
        [currentDrillKey]: [newSc, ...(prev[currentDrillKey] || [])]
      }));
      setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: newId }));
    }
    setInteractionMode(finalVerts.length === 0 ? 'DRAW_SCRATCH' : 'EDIT');
  };

  const handleToggleOverlay = (id: string) => {
    setOverlayIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleRenameWizardScenario = (id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (step === 2 || !currentDrill) {
      setMacroScenarios(prev =>
        prev.map(s => (s.id === id ? { ...s, name: trimmed } : s))
      );
      if (step === 3) {
        setFractalTreeNodes(prev =>
          prev.map(n => (n.scenarioId === id ? { ...n, scenarioName: trimmed } : n))
        );
      }
    } else if (step === 3 && currentDrill) {
      setSubScenariosByKey(prev => {
        const list = prev[currentDrillKey] || [];
        const updated = list.map(s => (s.id === id ? { ...s, name: trimmed } : s));
        syncChildrenInTree(currentDrill.nodeId, updated, currentDrill, drillStack);
        return { ...prev, [currentDrillKey]: updated };
      });
    }
  };

  const handleToggleWizardLock = (id: string) => {
    if (step === 2 || !currentDrill) {
      setMacroScenarios(prev =>
        prev.map(s => (s.id === id ? { ...s, isLocked: !s.isLocked } : s))
      );
    } else if (step === 3 && currentDrill) {
      setSubScenariosByKey(prev => ({
        ...prev,
        [currentDrillKey]: (prev[currentDrillKey] || []).map(s =>
          s.id === id ? { ...s, isLocked: !s.isLocked } : s
        )
      }));
    }
  };

  const handleDuplicateWizardScenario = (id: string) => {
    const isSub = step === 3 && Boolean(currentDrill);
    const pool = isSub ? activeSubScenarios : macroScenarios;
    const target = pool.find(s => s.id === id);
    if (!target) return;
    const newId = `sc_copy_${Date.now()}`;
    const copy: WaveScenario = {
      ...target,
      id: newId,
      name: `${target.name} (نسخه کپی)`,
      color: SCENARIO_COLORS[pool.length % SCENARIO_COLORS.length],
      isPrimary: false,
      isLocked: false,
      isSelectedForTree: true,
      isDiscarded: false
    };
    if (!isSub) {
      setMacroScenarios(prev => [...prev, copy]);
      setActiveMacroId(newId);
    } else if (currentDrill) {
      setSubScenariosByKey(prev => {
        const updated = [...(prev[currentDrillKey] || []), copy];
        syncChildrenInTree(currentDrill.nodeId, updated, currentDrill, drillStack);
        return { ...prev, [currentDrillKey]: updated };
      });
      setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: newId }));
    }
  };

  const handleDeleteWizardScenario = (id: string) => {
    const isSub = step === 3 && Boolean(currentDrill);
    if (!isSub) {
      if (macroScenarios.length <= 1) return;
      const remaining = macroScenarios.filter(s => s.id !== id);
      setMacroScenarios(remaining);
      if (activeMacroId === id && remaining[0]) {
        setActiveMacroId(remaining[0].id);
      }
      if (step === 3) {
        setFractalTreeNodes(prev => prev.filter(n => n.scenarioId !== id));
      }
    } else if (currentDrill) {
      const list = subScenariosByKey[currentDrillKey] || [];
      if (list.length <= 1) return;
      const remaining = list.filter(s => s.id !== id);
      setSubScenariosByKey(prev => {
        syncChildrenInTree(currentDrill.nodeId, remaining, currentDrill, drillStack);
        return { ...prev, [currentDrillKey]: remaining };
      });
      if (activeSubScenarioId === id && remaining[0]) {
        setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: remaining[0].id }));
      }
    }
  };

  const handleDeleteBatchWizardScenarios = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const isSub = step === 3 && Boolean(currentDrill);
    setOverlayIds(prev => prev.filter(x => !idSet.has(x)));

    if (!isSub) {
      const remaining = deleteScenariosByIds(macroScenarios, ids);
      setMacroScenarios(remaining);
      if (idSet.has(activeMacroId) || !remaining.some(s => s.id === activeMacroId)) {
        setActiveMacroId(remaining[0]?.id || '');
      }
      if (step === 3) {
        setFractalTreeNodes(prev => prev.filter(n => !idSet.has(n.scenarioId)));
      }
    } else if (currentDrill) {
      const list = subScenariosByKey[currentDrillKey] || [];
      const remaining = deleteScenariosByIds(list, ids);
      setSubScenariosByKey(prev => {
        syncChildrenInTree(currentDrill.nodeId, remaining, currentDrill, drillStack);
        return { ...prev, [currentDrillKey]: remaining };
      });
      if (idSet.has(activeSubScenarioId) || !remaining.some(s => s.id === activeSubScenarioId)) {
        setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: remaining[0]?.id || '' }));
      }
    }
  };

  const handleValidateBatchWizardScenarios = (
    items: Array<{ id: string; summary: ValidationSummary }>
  ) => {
    if (items.length === 0) return;
    const summaryById = new Map<string, ValidationSummary>(
      items.map(item => [item.id, item.summary])
    );

    if (step === 2 || (step === 3 && !currentDrill)) {
      setMacroScenarios(prev =>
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
            highestTfCandles
          );
        })
      );
      if (step === 3) {
        setFractalTreeNodes(prev =>
          prev.map(n => {
            const summary = summaryById.get(n.scenarioId);
            if (!summary) return n;
            const hardValid = summary.rules.filter(r => r.type === 'HARD').every(r => r.passed);
            return {
              ...n,
              patternType: summary.patternType,
              validityScore: summary.validityScore,
              isValid: hardValid
            };
          })
        );
      }
    } else if (step === 3 && currentDrill) {
      const list = subScenariosByKey[currentDrillKey] || [];
      const updated = list.map(sc => {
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
          activeChartCandles
        );
      });
      setSubScenariosByKey(prev => {
        syncChildrenInTree(currentDrill.nodeId, updated, currentDrill, drillStack);
        return { ...prev, [currentDrillKey]: updated };
      });
    }
  };

  const handleRegenerateWizardScenarios = (
    category: 'ALL' | ScenarioCategory = 'ALL',
    options?: { replaceOnlyIds?: string[]; preferValidCandidates?: boolean }
  ) => {
    const isSub = step === 3 && Boolean(currentDrill);
    if (!isSub) {
      const deg = getDegreeForTimeframe(confirmedHighestTF);
      const generated = RulesEngine.generateCandidateScenarios(
        highestTfCandles,
        confirmedHighestTF,
        deg,
        absoluteBottom.candleIndex,
        'ROOT',
        'BULLISH'
      );
      const merged = mergeRegeneratedCategoryScenarios({
        existingScenarios: macroScenarios,
        freshCandidates: generated,
        category,
        replaceOnlyIds: options?.replaceOnlyIds,
        preferValidCandidates: options?.preferValidCandidates
      });
      const scopeKey = `wizard::${asset.id}::MACRO`;
      const migrated = migrateOverlayFlagsAcrossScenarioRefresh(
        macroScenarios,
        merged.scenarios,
        overlayFlagsByScenarioId,
        scopeKey
      );
      setOverlayFlagsByScenarioId(migrated);
      setMacroScenarios(merged.scenarios);
      if (merged.scenarios[0]) {
        setActiveMacroId(prev =>
          merged.scenarios.some(s => s.id === prev) ? prev : merged.scenarios[0].id
        );
      } else {
        setActiveMacroId('');
      }
      return;
    }

    if (currentDrill) {
      const { startIdx, endIdx } = resolveWindowCandleBounds(
        activeChartCandles,
        currentDrill.startTimestamp,
        currentDrill.endTimestamp
      );
      const rawGenerated = RulesEngine.generateCandidateScenarios(
        activeChartCandles,
        currentDrill.targetTimeframe,
        currentDrill.degree,
        startIdx,
        currentDrill.role,
        currentDrill.direction,
        currentDrill.parentScenarioId,
        currentDrill.waveLabel,
        endIdx
      );
      const freshSubs = alignAndRevalidateSubwaveScenarios({
        rawScenarios: rawGenerated,
        startIdx,
        endIdx,
        candles: activeChartCandles,
        role: currentDrill.role,
        direction: currentDrill.direction,
        waveLabel: currentDrill.waveLabel,
        parentStartPrice: currentDrill.startPrice,
        parentEndPrice: currentDrill.endPrice,
        parentNodeId: currentDrill.nodeId,
        strictRoleIsolation: true
      });
      const existing = subScenariosByKey[currentDrillKey] || [];
      const merged = mergeRegeneratedCategoryScenarios({
        existingScenarios: existing,
        freshCandidates: freshSubs,
        category,
        replaceOnlyIds: options?.replaceOnlyIds,
        preferValidCandidates: options?.preferValidCandidates
      });
      setSubScenariosByKey(prev => {
        syncChildrenInTree(currentDrill.nodeId, merged.scenarios, currentDrill, drillStack);
        return { ...prev, [currentDrillKey]: merged.scenarios };
      });
      if (merged.scenarios[0]) {
        setActiveSubIdByKey(prev => ({
          ...prev,
          [currentDrillKey]: merged.scenarios.some(s => s.id === prev[currentDrillKey])
            ? prev[currentDrillKey]
            : merged.scenarios[0].id
        }));
      }
    }
  };

  // Map Absolute Bottom marker onto previewTF chart ONLY in Step 1 Phase 2 (BOTTOM)
  const absoluteBottomForChart = useMemo(() => {
    if (step !== 1 || step1Phase !== 'BOTTOM') return null;
    if (isInspectingLowerWindow) {
      const idx = activeChartCandles.findIndex(c => c.timestamp >= absoluteBottom.timestamp);
      return {
        ...absoluteBottom,
        candleIndex: idx >= 0 ? idx : 0
      };
    }
    if (previewTF === confirmedHighestTF) return absoluteBottom;
    // Closest candle by timestamp
    let bestIdx = 0;
    let minDiff = Infinity;
    activeChartCandles.forEach((c, i) => {
      const diff = Math.abs(c.timestamp - absoluteBottom.timestamp);
      if (diff < minDiff) {
        minDiff = diff;
        bestIdx = i;
      }
    });
    return {
      ...absoluteBottom,
      candleIndex: bestIdx
    };
  }, [step, step1Phase, isInspectingLowerWindow, activeChartCandles, absoluteBottom, previewTF, confirmedHighestTF]);

  const parentWindowHighlight = useMemo(() => {
    if (step === 1 && step1Phase === 'BOTTOM' && isInspectingLowerWindow && lowerTfForStep1) {
      return {
        startTs: absoluteBottom.timestamp,
        endTs: highestTfCandles[highestTfCandles.length - 1]?.timestamp || Date.now(),
        label: `محدوده پس از کف مطلق (${confirmedHighestTF})`
      };
    }
    if (step === 3 && currentDrill) {
      return {
        startTs: currentDrill.startTimestamp,
        endTs: currentDrill.endTimestamp,
        label: `${currentDrill.waveLabel} (${currentDrill.parentTimeframe})`
      };
    }
    return null;
  }, [step, step1Phase, isInspectingLowerWindow, lowerTfForStep1, absoluteBottom.timestamp, highestTfCandles, confirmedHighestTF, currentDrill]);

  const wizardMilestones = [
    {
      id: 'TIMEFRAMES' as const,
      num: 1,
      label: '۱. مرز تایم‌فریم',
      shortLabel: 'تایم‌فریم',
      icon: Compass,
      isCurrent: step === 1 && step1Phase === 'TIMEFRAMES',
      isCompleted: step > 1 || (step === 1 && step1Phase === 'BOTTOM' && step1TimeframesConfirmed),
      isAccessible: true,
      onClick: () => {
        setStep(1);
        setStep1Phase('TIMEFRAMES');
        setIsInspectingLowerWindow(false);
        setInteractionMode('EDIT');
      }
    },
    {
      id: 'BOTTOM' as const,
      num: 2,
      label: '۲. کف مطلق و شروع',
      shortLabel: 'کف مطلق',
      icon: Anchor,
      isCurrent: step === 1 && step1Phase === 'BOTTOM',
      isCompleted: step > 1,
      isAccessible: step1TimeframesConfirmed || step > 1,
      onClick: () => {
        if (!step1TimeframesConfirmed && step === 1) return;
        setStep(1);
        setStep1Phase('BOTTOM');
        setPreviewTF(confirmedHighestTF);
        setIsInspectingLowerWindow(false);
        setInteractionMode('EDIT');
      }
    },
    {
      id: 'SCENARIOS' as const,
      num: 3,
      label: '۳. سناریوهای کلان',
      shortLabel: 'سناریوها',
      icon: Layers,
      isCurrent: step === 2,
      isCompleted: step > 2,
      isAccessible: macroScenarios.length > 0,
      onClick: () => {
        if (macroScenarios.length > 0) {
          setStep(2);
          setInteractionMode('EDIT');
        }
      }
    },
    {
      id: 'TREE' as const,
      num: 4,
      label: '۴. درخت فرکتالی',
      shortLabel: 'درخت',
      icon: GitBranch,
      isCurrent: step === 3,
      isCompleted: false,
      isAccessible: fractalTreeNodes.length > 0,
      onClick: () => {
        if (fractalTreeNodes.length > 0) {
          setStep(3);
          setInteractionMode('EDIT');
        }
      }
    }
  ];

  const activeMobilePanelLabel =
    step === 1 ? (step1Phase === 'TIMEFRAMES' ? 'تایم‌فریم' : 'کف مطلق') : `گام ${step + 1}`;

  const auditCtx = useOptionalAuditWorkspace();

  useEffect(() => {
    if (step < 2) {
      auditCtx?.clearLiveBindingByPrefix('wizard::');
    }
  }, [step, auditCtx]);

  const wizardAuditTreeBranches: AuditBranchDescriptor[] | undefined = useMemo(() => {
    if (step !== 3 || allTreeBranchItems.length === 0) return undefined;
    return allTreeBranchItems.map(item => ({
      scenario: item.scenario,
      timeframe: item.timeframe,
      parentRole: item.parentRole,
      parentWaveLabel: item.parentWaveLabel,
      branchLabel: item.branchPathLabel,
      candlesOverride: item.candlesForBranch
    }));
  }, [step, allTreeBranchItems]);

  const wizardAuditScenariosPool = useMemo(() => {
    if (step === 3 && currentDrill) return activeSubScenarios;
    return macroScenarios;
  }, [step, currentDrill, activeSubScenarios, macroScenarios]);

  const auditBindingPayload = useMemo(
    () =>
      step >= 2
        ? {
            bindingKey: `wizard::${asset.id}::step${step}::${currentDrill ? currentDrill.nodeId : 'MACRO'}::${activeScenarioForChart.id}`,
            scenario: activeScenarioForChart,
            scenarios: wizardAuditScenariosPool,
            candles: activeChartCandles,
            candlesByTf: dataByTf,
            marketType: asset.marketType,
            timeframe: activeScenarioForChart.timeframe,
            treeBranches: wizardAuditTreeBranches,
            parentRole: (step === 3 && currentDrill ? currentDrill.role : 'ROOT') as any,
            parentWaveLabel: step === 3 && currentDrill ? currentDrill.waveLabel : '',
            onSelectScenario: (scenarioId: string) => {
              if (step === 3 && currentDrill) {
                setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: scenarioId }));
              } else {
                setActiveMacroId(scenarioId);
                if (step === 3) {
                  const matchedNode = fractalTreeNodes.find(n => n.scenarioId === scenarioId);
                  if (matchedNode) setActiveRootNodeId(matchedNode.id);
                }
              }
              setInteractionMode('EDIT');
            },
            onApplyPattern: (pattern: PatternFamily, targetScenarioId?: string) =>
              handlePatternChange(pattern, targetScenarioId),
            onApplyVertices: (verts: WaveVertex[], targetScenarioId?: string) =>
              handleUpdateVertices(verts, targetScenarioId),
            onValidationComplete: (summary: ValidationSummary, targetScenarioId?: string) =>
              handleValidateWizardScenario(targetScenarioId || activeScenarioForChart.id, summary),
            onHighlightLeg: setHighlightedLegIndex,
            onUnlock: () => handleToggleWizardLock(activeScenarioForChart.id)
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      step,
      asset.id,
      asset.marketType,
      currentDrill,
      currentDrillKey,
      activeScenarioForChart,
      wizardAuditScenariosPool,
      wizardAuditTreeBranches,
      activeChartCandles,
      dataByTf,
      fractalTreeNodes
    ]
  );
  useRegisterAppAuditBinding(step >= 2, auditBindingPayload);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 md:overflow-hidden">
      {/* Unified Single-Row Wizard Journey Ribbon + Anchored AI Assistant Popover */}
      {(() => {
        const assetEvents = aiSyncJournal.filter(e => e.assetId === asset.id);
        const totalPruned = assetEvents.reduce((acc, ev) => acc + (ev.prunedScenarios?.length || 0), 0);
        const hasAiControls = Boolean(
          onRunAiWizardAutopilot ||
            onSendWizardStateToChat ||
            onOpenAiSettings ||
            latestAiForecast ||
            latestAiChatConclusion ||
            assetEvents.length > 0
        );

        const buildWizardAuditPrompt = () => {
          const validMacroCount = macroScenarios.filter(s => s.validityScore >= 60).length;
          const activeSc = macroScenarios.find(s => s.id === activeMacroId) || macroScenarios[0];
          return `وضعیت فعلی تب ویزارد ${asset.symbol} را بررسی کن و نتایج تحلیلی را مستقیماً در ویزارد اعمال کن: گام فعلی ${step}، بازه تایم‌فریم ${confirmedHighestTF} تا ${confirmedLowestTF}، کف مطلق ${absoluteBottom.price.toLocaleString('en-US')}، تعداد سناریوهای کلان ${macroScenarios.length} (معتبر: ${validMacroCount}${activeSc ? `، فعال: ${activeSc.name}` : ''}). سناریوهای نامناسب را با قوانین سه‌گانه و حداقل ۱.۶۱۸ موج سوم پالایش کن و زیرموج‌های تایم پایین و جمع‌بندی نهایی را ارائه بده.`;
        };

        return (
          <div className="relative z-30 bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 rounded-xl px-1.5 sm:px-3.5 py-1.5 flex items-center justify-between gap-1.5 sm:gap-3 shrink-0 transition-colors duration-200">
            {/* 4-Milestone Sequential Stepper */}
            <div className="grid grid-cols-4 sm:flex items-center gap-1 sm:gap-1.5 flex-1 sm:flex-initial min-w-0">
              {wizardMilestones.map((ms, idx) => {
                const Icon = ms.icon;
                return (
                  <React.Fragment key={ms.id}>
                    <button
                      type="button"
                      data-testid={`wizard-milestone-${ms.id.toLowerCase()}`}
                      onClick={ms.onClick}
                      disabled={!ms.isAccessible}
                      className={`min-h-[38px] sm:min-h-[32px] flex items-center justify-center sm:justify-start gap-1 sm:gap-2 py-1 px-1 sm:px-2.5 rounded-lg text-[10.5px] sm:text-xs whitespace-nowrap transition-colors min-w-0 ${
                        ms.isCurrent
                          ? 'bg-indigo-50 dark:bg-slate-800/90 text-slate-900 dark:text-white font-bold border border-cyan-500/50 dark:border-cyan-500/45'
                          : ms.isCompleted
                          ? 'text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-900 font-semibold border border-transparent'
                          : ms.isAccessible
                          ? 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 border border-transparent'
                          : 'text-slate-400 dark:text-slate-600 cursor-not-allowed border border-transparent'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                          ms.isCurrent
                            ? ms.id === 'BOTTOM'
                              ? 'bg-amber-600 text-white'
                              : 'bg-cyan-600 text-white'
                            : ms.isCompleted
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/35'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-500 border border-slate-300 dark:border-slate-800'
                        }`}
                      >
                        {ms.isCompleted ? (
                          <Check className="w-3 h-3" />
                        ) : !ms.isAccessible ? (
                          <Lock className="w-2.5 h-2.5" />
                        ) : (
                          ms.num
                        )}
                      </span>
                      <Icon className="w-3.5 h-3.5 hidden lg:block shrink-0 opacity-80" />
                      <span className="truncate sm:hidden">{ms.shortLabel}</span>
                      <span className="hidden sm:inline truncate">{ms.label}</span>
                    </button>
                    {idx < wizardMilestones.length - 1 && (
                      <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800/90 shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Quiet Context + Essential Utilities (No Extra Stacked Banner) */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden xl:flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  <strong className="text-cyan-700 dark:text-cyan-300">{confirmedHighestTF}</strong>
                  {' ← '}
                  <strong className="text-indigo-700 dark:text-indigo-300">{confirmedLowestTF}</strong>
                </span>
                {(step > 1 || step1Phase === 'BOTTOM') && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span>
                      کف: <strong className="text-amber-700 dark:text-amber-300">{absoluteBottom.price.toLocaleString()}</strong>
                    </span>
                  </>
                )}
              </div>

              {step >= 2 && auditCtx && (
                <>
                  <div className="hidden xl:block h-4 w-px bg-slate-200 dark:bg-slate-800/90" />
                  <button
                    type="button"
                    data-testid="wizard-open-audit-btn"
                    onClick={() => auditCtx.toggleAudit()}
                    title="باز یا بسته کردن باکس مجزای ممیزی"
                    className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      auditCtx.isOpen
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : 'bg-slate-50 hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/60 border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500/40 text-slate-700 hover:text-emerald-800 dark:text-slate-300 dark:hover:text-emerald-200'
                    }`}
                  >
                    <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${auditCtx.isOpen ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                    <span>ممیزی</span>
                  </button>
                </>
              )}

              {/* Compact Anchored AI Assistant Menu (Replaces the Bulky Secondary Banner) */}
              {hasAiControls && (
                <div ref={aiMenuRef} className="relative">
                  <button
                    type="button"
                    data-testid="wizard-ai-menu-btn"
                    aria-expanded={isAiMenuOpen}
                    onClick={() => setIsAiMenuOpen(v => !v)}
                    title="دستیار هوش مصنوعی ویزارد (اجرای خودکار، ارسال به چت‌بات و تنظیمات مدل)"
                    className={`min-h-[38px] sm:min-h-[32px] inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isAiMenuOpen
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-indigo-950/50 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Sparkles
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isAiMenuOpen ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'
                      }`}
                    />
                    <span className="hidden sm:inline">دستیار AI</span>
                    <span className="sm:hidden">AI</span>
                    {assetEvents.length > 0 && (
                      <span
                        dir="ltr"
                        className={`font-mono text-[10px] tabular-nums ${
                          isAiMenuOpen ? 'text-indigo-100' : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        ({assetEvents.length})
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3 h-3 shrink-0 transition-transform ${
                        isAiMenuOpen ? 'rotate-180 text-white/90' : 'text-slate-400'
                      }`}
                    />
                  </button>

                  {isAiMenuOpen && (
                    <div
                      data-testid="wizard-ai-popover"
                      className="absolute left-0 top-full mt-2 z-50 w-[min(calc(100vw-1.5rem),380px)] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 shadow-2xl shadow-slate-900/15 dark:shadow-black/60 overflow-hidden"
                    >
                      {/* Popover Header */}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800/90">
                        <div className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            دستیار هوشمند ویزارد
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAiMenuOpen(false)}
                          aria-label="بستن منوی دستیار AI"
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-3 space-y-3">
                        {/* Primary 2-Column AI Actions */}
                        {(onRunAiWizardAutopilot || onSendWizardStateToChat) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {onRunAiWizardAutopilot && (
                              <button
                                type="button"
                                data-testid="wizard-run-ai-autopilot-btn"
                                onClick={() => {
                                  setIsAiMenuOpen(false);
                                  onRunAiWizardAutopilot();
                                }}
                                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-right transition-colors"
                              >
                                <Wand2 className="w-4 h-4 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold leading-snug">اجرای خودکار AI</div>
                                  <div className="text-[10.5px] text-emerald-100/90 leading-snug mt-0.5">
                                    تحلیل کامل تا زیرموج‌ها
                                  </div>
                                </div>
                              </button>
                            )}
                            {onSendWizardStateToChat && (
                              <button
                                type="button"
                                data-testid="wizard-send-to-chat-btn"
                                onClick={() => {
                                  setIsAiMenuOpen(false);
                                  onSendWizardStateToChat(buildWizardAuditPrompt());
                                }}
                                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-100 hover:bg-indigo-50 dark:bg-slate-900 dark:hover:bg-indigo-950/60 border border-slate-200 dark:border-slate-700/80 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-slate-900 dark:text-white text-right transition-colors"
                              >
                                <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold leading-snug">تحلیل در چت‌بات</div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                    بررسی وضعیت فعلی در چت
                                  </div>
                                </div>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Consensus & Latest AI Summary (Only shown when data exists) */}
                        {(latestAiForecast || latestAiChatConclusion) && (
                          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/90">
                            {latestAiForecast && (
                              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                                <span className="text-slate-500 dark:text-slate-400">اجماع ۶ تایم‌فریم</span>
                                <span className="font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                                  {latestAiForecast.consensus.overallSignalFa} ({latestAiForecast.consensus.alignmentPct}%)
                                </span>
                              </div>
                            )}
                            {latestAiChatConclusion && (
                              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-2.5 text-[11px] space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-800 dark:text-slate-200">
                                    آخرین جمع‌بندی چت‌بات
                                  </span>
                                  <span dir="ltr" className="font-mono text-[10px] text-slate-400 truncate max-w-[140px]">
                                    {latestAiChatConclusion.model}
                                  </span>
                                </div>
                                <p className="text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                                  {latestAiChatConclusion.answerPreviewFa}
                                  {latestAiChatConclusion.fullAnswerFa.length > latestAiChatConclusion.answerPreviewFa.length ? '…' : ''}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Recent Synced Activity Log (Only shown when events exist) */}
                        {assetEvents.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/90">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                آخرین اقدامات همگام‌شده ({assetEvents.length})
                              </span>
                              {totalPruned > 0 && (
                                <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                                  {totalPruned} سناریو پالایش شد
                                </span>
                              )}
                            </div>
                            <div className="space-y-1.5 max-h-40 overflow-y-auto pl-0.5">
                              {assetEvents.slice(0, 6).map(ev => (
                                <div
                                  key={ev.id}
                                  className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5 text-[11px] space-y-0.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                                      {ev.titleFa}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStep(ev.stepTarget);
                                        setIsAiMenuOpen(false);
                                      }}
                                      className="text-[10.5px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                                    >
                                      گام {ev.stepTarget}
                                    </button>
                                  </div>
                                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                                    {ev.detailFa}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Quiet Footer: AI Settings */}
                      {onOpenAiSettings && (
                        <div className="px-3 py-2 bg-slate-50/80 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            data-testid="wizard-ai-settings-btn"
                            onClick={() => {
                              setIsAiMenuOpen(false);
                              onOpenAiSettings();
                            }}
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 hover:text-indigo-700 dark:text-slate-300 dark:hover:text-indigo-300 transition-colors"
                          >
                            <Settings2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>تنظیمات مدل و کلید AI</span>
                          </button>
                          {activeAiProviderLabel && (
                            <span dir="ltr" className="font-mono text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-[155px]">
                              {activeAiProviderLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                data-testid="wizard-toggle-chart-focus-btn"
                onClick={() => wizardDock.setIsCollapsed(prev => !prev)}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors whitespace-nowrap"
                title={wizardDock.isCollapsed ? 'باز کردن پنل مراحل ویزارد' : 'بستن موقت پنل برای تمرکز بیشتر روی چارت'}
              >
                {wizardDock.isCollapsed ? (
                  <>
                    <PanelLeftOpen className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>نمایش پنل</span>
                  </>
                ) : (
                  <>
                    <PanelLeftClose className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>تمرکز چارت</span>
                  </>
                )}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Main Split Workspace + Separate Audit Box directly underneath Milestone Ribbon (div[1]) */}
      <div
        className={`flex-1 min-h-0 flex ${
          auditCtx?.isOpen &&
          (auditCtx.prefs.mode === 'DOCK_TOP' || auditCtx.prefs.mode === 'DOCK_BOTTOM')
            ? 'flex-col'
            : 'flex-col md:flex-row'
        } gap-2.5 md:gap-3 md:overflow-hidden`}
      >
        <div
          className={`order-2 flex-1 min-w-0 min-h-0 flex flex-col ${getFlexDirectionForDock(wizardDock.dockPosition)} gap-2.5 md:gap-3 md:overflow-hidden`}
        >
        {/* Chart Workspace */}
        <section
          className={`fei-chart-workspace-section flex-1 shrink-0 md:shrink min-h-0 flex-col min-w-0 ${
            wizardDock.dockPosition === 'TOP' || wizardDock.dockPosition === 'BOTTOM'
              ? 'md:min-h-[240px]'
              : ''
          } ${
            wizardMobileView === 'PANEL'
              ? 'hidden md:flex md:h-full'
              : wizardMobileView === 'CHART'
              ? 'flex h-[calc(100dvh-11.5rem)] min-h-[560px] sm:min-h-[600px] md:h-full md:min-h-0'
              : 'flex h-[58dvh] min-h-[440px] sm:h-[60dvh] sm:min-h-[480px] md:h-full md:min-h-0'
          }`}
        >
          <ChartStudio
            candles={activeChartCandles}
            activeScenario={activeScenarioForChart}
            overlayScenarios={overlayScenariosForChart}
            onUpdateVertices={handleUpdateVertices}
            onPatternChange={handlePatternChange}
            onDirectionChange={step >= 2 ? handleDirectionChange : undefined}
            onToggleLock={() => handleToggleWizardLock(activeScenarioForChart.id)}
            onResetToAI={() => {
              if (step === 1 && step1Phase === 'BOTTOM') {
                userCustomBottomRef.current = false;
                setAbsoluteBottom(findAutoAbsoluteBottom(highestTfCandles));
              } else if (step === 2) {
                handleProceedToStep2();
              }
            }}
            timeframe={activeScenarioForChart.timeframe}
            assetSymbol={asset.symbol}
            interactionMode={interactionMode}
            onChangeInteractionMode={handleWizardInteractionMode}
            absoluteBottom={absoluteBottomForChart}
            onUpdateAbsoluteBottom={
              step === 1 && step1Phase === 'BOTTOM'
                ? v => {
                    userCustomBottomRef.current = true;
                    setAbsoluteBottom(v);
                  }
                : undefined
            }
            onStartScratchDraw={
              step >= 2
                ? () => {
                    handleCreateScratchScenario();
                    setWizardMobileView('CHART');
                  }
                : undefined
            }
            onCreateCustomScenarioWithPattern={
              step >= 2
                ? (pattern, verts, name) => {
                    handleCreateCustomScenarioWithPattern(pattern, verts, name);
                    setWizardMobileView('CHART');
                  }
                : undefined
            }
            parentWindowHighlight={parentWindowHighlight}
            hideToolbarLockAndReset={step === 1}
            lowestValidTimeframe={confirmedLowestTF}
            validTimeframes={boundaryReport.recommendedTFs}
            onDoubleClickWaveLeg={
              step === 2
                ? legIdx => handleDrillFromStep2(legIdx)
                : step === 3
                ? legIdx => {
                    const targetParentId = currentDrill
                      ? currentDrill.nodeId
                      : activeRootNodeId || activeScenarioForChart.id;
                    handleDrillIntoLeg(targetParentId, activeScenarioForChart, legIdx);
                  }
                : undefined
            }
            hoveredScenario={hoveredScenarioForChart}
            parentRole={step === 3 && currentDrill ? currentDrill.role : 'ROOT'}
            parentWaveLabel={step === 3 && currentDrill ? currentDrill.waveLabel : ''}
            onValidateActiveScenario={handleValidateWizardScenario}
            scenarioOverlayFlags={activeScenarioOverlayFlags}
            allScenarios={
              step === 2
                ? macroScenarios
                : step === 3 && currentDrill
                ? activeSubScenarios
                : step === 3
                ? macroScenarios
                : []
            }
            overlayFlagsByScenarioId={activeScopeOverlayFlagsByScenarioId}
            onToggleScenarioOverlay={handleToggleScenarioOverlay}
            onResetScenarioOverlays={handleResetScenarioOverlays}
            hideZoneControls={step === 1}
            highlightedLegIndex={highlightedLegIndex}
            hoveredTreeHighlight={hoveredTreeHighlight}
            selectedTreeHighlight={selectedTreeHighlight}
            onClearSelectedTreeHighlight={() => {
              setSelectedTreeHighlight(null);
              setHighlightedLegIndex(null);
            }}
            subScenariosByKey={subScenariosByKey}
            candlesByTf={dataByTf}
            fractalTreeNodes={fractalTreeNodes}
            drillTrail={
              step === 3 && drillStack.length > 0
                ? drillStack.map(d => ({ label: d.waveLabel, timeframe: d.targetTimeframe }))
                : undefined
            }
            onJumpDrillLevel={
              step === 3 && drillStack.length > 0
                ? idx => {
                    if (idx < 0) setDrillStack([]);
                    else setDrillStack(prev => prev.slice(0, idx + 1));
                    setInteractionMode('EDIT');
                  }
                : undefined
            }
          />
        </section>

        {/* Dockable, Resizable & Fullscreen Step Sidebar */}
        <DockableWorkspacePanel
          dockPosition={wizardDock.dockPosition}
          onChangeDockPosition={wizardDock.setDockPosition}
          sizePx={wizardDock.currentSizePx}
          onChangeSizePx={wizardDock.setSizePx}
          onResetSize={wizardDock.resetSize}
          isFullscreen={wizardDock.isFullscreen}
          onToggleFullscreen={wizardDock.toggleFullscreen}
          isCollapsed={wizardDock.isCollapsed}
          onToggleCollapse={() => wizardDock.setIsCollapsed(prev => !prev)}
          onApplyPreset={wizardDock.applyPresetLayout}
          collapsedRailItems={wizardMilestones.map(ms => ({
            id: ms.id,
            label: ms.label,
            icon: ms.icon,
            isActive: ms.isCurrent,
            disabled: !ms.isAccessible,
            onClick: () => {
              ms.onClick();
              wizardDock.setIsCollapsed(false);
            }
          }))}
          title={
            step === 1
              ? 'تایم‌فریم و کف مطلق'
              : step === 2
              ? 'سناریوهای کلان ویزارد'
              : 'درخت فرکتالی و ریزشماری'
          }
          mobileHidden={wizardMobileView === 'CHART'}
          testIdPrefix="wizard-dock"
        >
          {step === 1 && (
            <WizardStep1Timeframes
              phase={step1Phase}
              timeframesConfirmed={step1TimeframesConfirmed}
              onChangePhase={handleChangeStep1Phase}
              onConfirmTimeframesPhase={handleConfirmTimeframesPhase}
              assetMarketType={asset.marketType}
              maxAllowedDegree={asset.maxAllowedDegree}
              boundaryReport={boundaryReport}
              confirmedHighestTF={confirmedHighestTF}
              confirmedLowestTF={confirmedLowestTF}
              previewTF={previewTF}
              onChangeHighestTF={handleChangeHighestTF}
              onChangeLowestTF={setConfirmedLowestTF}
              onSelectPreviewTF={tf => {
                setIsInspectingLowerWindow(false);
                setPreviewTF(tf);
              }}
              absoluteBottom={absoluteBottom}
              highestTfCandles={highestTfCandles}
              lowerTfCorrespondingCount={step1LowerWindowCandles.length}
              isPickingBottom={interactionMode === 'PICK_BOTTOM'}
              onTogglePickBottom={() => {
                const next = interactionMode === 'PICK_BOTTOM' ? 'EDIT' : 'PICK_BOTTOM';
                handleWizardInteractionMode(next);
              }}
              onResetAutoBottom={() => {
                userCustomBottomRef.current = false;
                setAbsoluteBottom(findAutoAbsoluteBottom(highestTfCandles));
              }}
              onSelectStartCandleIndex={idx => {
                const c = highestTfCandles[idx];
                if (!c) return;
                userCustomBottomRef.current = true;
                setAbsoluteBottom({
                  label: '0 (کف مطلق)',
                  candleIndex: idx,
                  price: c.low,
                  timestamp: c.timestamp,
                  isConfirmed: true
                });
              }}
              onInspectLowerTfWindow={() => {
                setIsInspectingLowerWindow(prev => {
                  const next = !prev;
                  if (next) setWizardMobileView('CHART');
                  return next;
                });
              }}
              isInspectingLowerWindow={isInspectingLowerWindow}
              onProceedToStep2={handleProceedToStep2}
            />
          )}

          {step === 2 && (
            <WizardStep2Scenarios
              highestTF={confirmedHighestTF}
              scenarios={macroScenarios}
              activeScenarioId={activeScenarioForChart.id}
              overlayScenarioIds={overlayIds}
              onSelectScenario={id => {
                setActiveMacroId(id);
                setInteractionMode('EDIT');
              }}
              onToggleOverlay={handleToggleOverlay}
              onToggleKeepForTree={id =>
                setMacroScenarios(prev =>
                  prev.map(s =>
                    s.id === id ? { ...s, isSelectedForTree: !s.isSelectedForTree, isDiscarded: false } : s
                  )
                )
              }
              onToggleDiscard={id =>
                setMacroScenarios(prev =>
                  prev.map(s =>
                    s.id === id
                      ? { ...s, isDiscarded: !s.isDiscarded, isSelectedForTree: s.isDiscarded ? s.isSelectedForTree : false }
                      : s
                  )
                )
              }
              onTogglePin={id =>
                setMacroScenarios(prev =>
                  prev.map(s => (s.id === id ? { ...s, isPinned: !s.isPinned } : s))
                )
              }
              onToggleLock={handleToggleWizardLock}
              onRenameScenario={handleRenameWizardScenario}
              onDuplicateScenario={handleDuplicateWizardScenario}
              onDeleteScenario={handleDeleteWizardScenario}
              onDeleteBatchScenarios={handleDeleteBatchWizardScenarios}
              onValidateBatchScenarios={handleValidateBatchWizardScenarios}
              onRegenerateScenarios={handleRegenerateWizardScenarios}
              onCreateCustomScenario={(pattern, name) =>
                handleCreateCustomScenarioWithPattern(pattern, [], name)
              }
              onPatternChange={handlePatternChange}
              onApplySuggestedAlternative={handlePatternChange}
              onUpdateVertices={handleUpdateVertices}
              interactionMode={interactionMode}
              onChangeInteractionMode={handleWizardInteractionMode}
              onCreateScratchScenario={() => {
                handleCreateScratchScenario();
                setWizardMobileView('CHART');
              }}
              onBackToStep1={() => {
                setInteractionMode('EDIT');
                setStep(1);
              }}
              onProceedToStep3={handleProceedToStep3}
              onValidateScenario={handleValidateWizardScenario}
              onHoverScenario={setHoveredWizardScenarioId}
              candles={activeChartCandles}
              scenarioOverlayFlags={activeScenarioOverlayFlags}
              overlayFlagsByScenarioId={activeScopeOverlayFlagsByScenarioId}
              onToggleScenarioOverlay={handleToggleScenarioOverlay}
              onResetScenarioOverlays={handleResetScenarioOverlays}
            />
          )}

          {step === 3 && (
            <WizardStep3DrillDown
              confirmedLowestTF={confirmedLowestTF}
              maxAllowedDegree={asset.maxAllowedDegree}
              fractalTreeNodes={fractalTreeNodes}
              activeRootNodeId={activeRootNodeId}
              onSelectRootNode={nodeId => {
                setActiveRootNodeId(nodeId);
                const node = fractalTreeNodes.find(n => n.id === nodeId);
                if (node) setActiveMacroId(node.scenarioId);
              }}
              drillStack={drillStack}
              onDrillIntoLeg={handleDrillIntoLeg}
              onJumpToBreadcrumb={idx => {
                if (idx < 0) {
                  setDrillStack([]);
                } else {
                  setDrillStack(prev => prev.slice(0, idx + 1));
                }
                setInteractionMode('EDIT');
              }}
              onJumpToBranch={handleJumpToTreeBranch}
              activeSubScenarios={activeSubScenarios}
              activeSubScenarioId={activeSubScenarioId}
              overlayScenarioIds={overlayIds}
              onSelectSubScenario={id => {
                if (!currentDrill) return;
                setActiveSubIdByKey(prev => ({ ...prev, [currentDrillKey]: id }));
                setInteractionMode('EDIT');
              }}
              onToggleOverlay={handleToggleOverlay}
              onToggleKeepSubScenario={id => {
                if (!currentDrill) return;
                setSubScenariosByKey(prev => {
                  const list = prev[currentDrillKey] || [];
                  const updated = list.map(s =>
                    s.id === id ? { ...s, isSelectedForTree: !s.isSelectedForTree, isDiscarded: false } : s
                  );
                  syncChildrenInTree(currentDrill.nodeId, updated, currentDrill, drillStack);
                  return { ...prev, [currentDrillKey]: updated };
                });
              }}
              onToggleDiscardSubScenario={id => {
                if (!currentDrill) return;
                setSubScenariosByKey(prev => {
                  const list = prev[currentDrillKey] || [];
                  const updated = list.map(s =>
                    s.id === id
                      ? { ...s, isDiscarded: !s.isDiscarded, isSelectedForTree: s.isDiscarded ? s.isSelectedForTree : false }
                      : s
                  );
                  syncChildrenInTree(currentDrill.nodeId, updated, currentDrill, drillStack);
                  return { ...prev, [currentDrillKey]: updated };
                });
              }}
              onTogglePin={id => {
                if (!currentDrill) {
                  setMacroScenarios(prev =>
                    prev.map(s => (s.id === id ? { ...s, isPinned: !s.isPinned } : s))
                  );
                  return;
                }
                setSubScenariosByKey(prev => {
                  const list = prev[currentDrillKey] || [];
                  const updated = list.map(s => (s.id === id ? { ...s, isPinned: !s.isPinned } : s));
                  return { ...prev, [currentDrillKey]: updated };
                });
              }}
              onToggleLock={handleToggleWizardLock}
              onRenameScenario={handleRenameWizardScenario}
              onDuplicateScenario={handleDuplicateWizardScenario}
              onDeleteScenario={handleDeleteWizardScenario}
              onCreateCustomScenario={(pattern, name) =>
                handleCreateCustomScenarioWithPattern(pattern, [], name)
              }
              onPatternChange={handlePatternChange}
              onUpdateVertices={handleUpdateVertices}
              interactionMode={interactionMode}
              onChangeInteractionMode={handleWizardInteractionMode}
              onCreateScratchScenario={() => {
                handleCreateScratchScenario();
                setWizardMobileView('CHART');
              }}
              onBackToStep2={() => {
                setDrillStack([]);
                setStep(2);
              }}
              activeLevelScenario={activeScenarioForChart}
              rootScenarios={macroScenarios}
              subScenariosByKey={subScenariosByKey}
              activeSubIdByKey={activeSubIdByKey}
              onSelectRootScenario={handleSelectRootScenario}
              onJumpToTreeNode={handleJumpToForestNode}
              onDrillTreeLeg={handleDrillForestLeg}
              assetSymbol={asset.symbol}
              allTreeBranchItems={allTreeBranchItems}
              onValidateScenario={handleValidateWizardScenario}
              onHoverScenario={setHoveredWizardScenarioId}
              onHoverLeg={(legIndex, scenarioId) => {
                if (legIndex !== null && scenarioId === activeScenarioForChart.id) {
                  setHighlightedLegIndex(legIndex);
                } else {
                  setHighlightedLegIndex(null);
                }
              }}
              onHoverTreeNode={highlight => {
                setHoveredTreeHighlight(highlight);
                if (
                  highlight &&
                  highlight.kind === 'LEG' &&
                  typeof highlight.legIndex === 'number' &&
                  highlight.scenarioId === activeScenarioForChart.id
                ) {
                  setHighlightedLegIndex(highlight.legIndex);
                } else if (
                  !highlight &&
                  selectedTreeHighlight &&
                  selectedTreeHighlight.kind === 'LEG' &&
                  typeof selectedTreeHighlight.legIndex === 'number' &&
                  selectedTreeHighlight.scenarioId === activeScenarioForChart.id
                ) {
                  setHighlightedLegIndex(selectedTreeHighlight.legIndex);
                } else {
                  setHighlightedLegIndex(null);
                }
              }}
              onSelectTreeLeg={highlight => {
                setSelectedTreeHighlight(highlight);
                if (
                  highlight &&
                  highlight.kind === 'LEG' &&
                  typeof highlight.legIndex === 'number' &&
                  highlight.scenarioId === activeScenarioForChart.id
                ) {
                  setHighlightedLegIndex(highlight.legIndex);
                } else {
                  setHighlightedLegIndex(null);
                }
                setWizardMobileView('CHART');
              }}
              selectedHighlightNodeId={selectedTreeHighlight?.nodeId ?? null}
              showSubWaves={Boolean(activeScenarioOverlayFlags.subwaves)}
              onToggleShowSubWaves={() => handleToggleScenarioOverlay('subwaves', activeScenarioForChart.id)}
              candles={activeChartCandles}
              candlesByTf={dataByTf}
              marketType={asset.marketType}
              scenarioOverlayFlags={activeScenarioOverlayFlags}
              overlayFlagsByScenarioId={activeScopeOverlayFlagsByScenarioId}
              onToggleScenarioOverlay={handleToggleScenarioOverlay}
              onResetScenarioOverlays={handleResetScenarioOverlays}
            />
          )}
        </DockableWorkspacePanel>
        </div>
        <AppAuditWorkspaceHost />
      </div>

      {/* Mobile Thumb-Zone Bottom Navigation Bar (<768px) */}
      <nav
        aria-label="ناوبری موبایل ویزارد"
        data-testid="wizard-mobile-bottom-bar"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#090f1d]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/90 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] grid grid-cols-3 gap-1.5"
      >
        <button
          type="button"
          onClick={() => setWizardMobileView('CHART')}
          className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            wizardMobileView === 'CHART'
              ? 'bg-cyan-600 text-white'
              : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CandlestickChart className="w-4 h-4 shrink-0" />
          <span>چارت</span>
        </button>
        <button
          type="button"
          onClick={() => setWizardMobileView('SPLIT')}
          className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            wizardMobileView === 'SPLIT'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Columns2 className="w-4 h-4 shrink-0" />
          <span>دوپنجره</span>
        </button>
        <button
          type="button"
          onClick={() => setWizardMobileView('PANEL')}
          className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors truncate px-1 ${
            wizardMobileView === 'PANEL'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          <span className="truncate">پنل {activeMobilePanelLabel}</span>
        </button>
      </nav>
    </div>
  );
};

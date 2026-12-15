/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Studio Analysis & Scenarios Panel (SleekSidebar)
 * Organized as a clear, sequential 4-stage Elliott Wave workflow:
 *   1. Setup & Scenarios (Scenario Management, Executive Overview, Timeframe Boundaries)
 *   2. Fractal Tree (Recursive Sub-Waves & Drill-Down)
 *   3. Pattern Validation (Confirmation Report & Specialized Flat/Triangle/Complex Inspectors — clearly separated from Live Audit Box)
 *   4. Targets & Entry (PRZ/TMV, Session 18–19 Entry Strategy, Fib Confluence, Angle Radar)
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Candle,
  WaveScenario,
  PatternFamily,
  WaveDegree,
  WaveRole,
  WaveVertex,
  TimeframeBoundaryReport,
  ScenarioCategory,
  ScenarioChartOverlayFlags,
  TreeHoverHighlight,
  DEFAULT_SCENARIO_OVERLAY_FLAGS
} from '../types/elliott';
import { RulesEngine, ValidationSummary, isExcludedFlat, isInvalidTriangle } from '../engine/rulesEngine';
import { ChartInteractionMode } from './ChartStudio';
import { useOptionalAuditWorkspace } from './AuditWorkspaceContext';
import { FractalTree } from './FractalTree';
import { ScenarioManager } from './ScenarioManager';
import { TfBoundaryReport } from './TfBoundaryReport';
import { SddAndCodeViewer } from './SddAndCodeViewer';
import { AnglePenetrationWidget } from './AnglePenetrationWidget';
import { ConfluenceZonesWidget } from './ConfluenceZonesWidget';
import { TargetProjectionPanel } from './TargetProjectionPanel';
import { EntryStrategyPanel } from './EntryStrategyPanel';
import { BahariSession1819Panel } from './BahariSession1819Panel';
import { FlatPatternInspector } from './FlatSidebarVisualizer';
import { TrianglePatternInspector } from './TrianglePatternInspector';
import { ComplexPatternInspector } from './ComplexPatternInspector';
import { WaveConfirmationReportModal } from './WaveConfirmationReportModal';
import { ScenarioDashboardPanel } from './ScenarioDashboardPanel';
import { InlineConfirmationReportPanel } from './InlineConfirmationReportPanel';
import {
  GitBranch,
  FolderGit2,
  ShieldCheck,
  ClipboardCheck,
  CornerDownLeft,
  Layers,
  Crosshair,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Download,
  Copy,
  Check,
  X,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

const FLAT_MARKET_PHASE_TOOLTIP =
  'الگوی فلت عمدتاً برای گره‌گشایی ساختارهای گذشته بازار کاربرد دارد و نباید بدون احتیاط شدید در فاز پایانی فعلی استفاده شود.';

export type SidebarTab =
  | 'DASHBOARD'
  | 'SCENARIOS'
  | 'FRACTAL_TREE'
  | 'CONFIRMATION_REPORT'
  | 'PATTERN_INSPECTOR'
  | 'FLAT_ANALYSIS'
  | 'TRIANGLE_ANALYSIS'
  | 'COMPLEX_ANALYSIS'
  | 'ANGLE_TARGETS'
  | 'TF_BOUNDARY'
  | 'SDD_CODE';

type StudioStageId = 'STAGE_1_SCENARIOS' | 'STAGE_2_TREE' | 'STAGE_3_VALIDATE' | 'STAGE_4_TARGETS';

interface SleekSidebarProps {
  activeScenario: WaveScenario;
  scenarios: WaveScenario[];
  activeScenarioId: string;
  onSelectScenario: (id: string) => void;
  onDuplicateScenario: (id: string) => void;
  onToggleLock: (id: string) => void;
  onTogglePin?: (id: string) => void;
  onRenameScenario?: (id: string, newName: string) => void;
  onSetPrimaryScenario?: (id: string) => void;
  onDeleteScenario: (id: string) => void;
  onDeleteBatchScenarios?: (ids: string[]) => void;
  onValidateBatchScenarios?: (items: Array<{ id: string; summary: ValidationSummary }>) => void;
  onRegenerateScenarios?: (
    category: 'ALL' | ScenarioCategory,
    options?: { replaceOnlyIds?: string[]; preferValidCandidates?: boolean }
  ) => void;
  onNewScenario: () => void;
  onStartScratchDraw?: () => void;
  onCreateCustomScenario?: (pattern: PatternFamily, customName?: string) => void;
  onPatternChange: (newPattern: PatternFamily, targetScenarioId?: string) => void;
  onDirectionChange?: (direction: import('../types/elliott').WaveDirection) => void;
  currentDegree: WaveDegree;
  onSelectDegree: (degree: WaveDegree) => void;
  onBranchScenario: (branchName: string, degree: WaveDegree) => void;
  boundaryReport: TimeframeBoundaryReport;
  activeTimeframe: string;
  onSelectTimeframe: (tf: string) => void;
  onValidateScenario?: (id: string, summary: ValidationSummary) => void;
  onHoverScenario?: (id: string | null) => void;
  onHoverLeg?: (legIndex: number | null, scenarioId?: string) => void;
  onHoverTreeNode?: (payload: TreeHoverHighlight | null) => void;
  onSelectTreeLeg?: (highlight: TreeHoverHighlight) => void;
  selectedHighlightNodeId?: string | null;
  onUpdateVertices?: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  interactionMode?: ChartInteractionMode;
  onChangeInteractionMode?: (mode: ChartInteractionMode) => void;
  drillContext?: {
    key: string;
    waveLabel: string;
    parentTimeframe: string;
    targetTimeframe: string;
    role: WaveRole;
    candleCount: number;
  } | null;
  onExitDrill?: () => void;
  candles?: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  marketType?: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  onPromoteDegree?: (scenarioId?: string) => void;
  liveTreeContext?: {
    rootScenarios: WaveScenario[];
    activeRootScenarioId: string;
    subScenariosByKey: Record<string, WaveScenario[]>;
    activeSubIdByKey: Record<string, string>;
    drillStack: Array<{
      key: string;
      waveLabel: string;
      targetTimeframe: string;
      parentScenarioId: string;
      legIndex?: number;
      role: string;
    }>;
    candlesByTf?: Record<string, Candle[]>;
    lowestValidTimeframe?: string;
    maxAllowedDegree?: number;
    onJumpToLevel?: (levelIdx: number) => void;
    onSelectRootScenario?: (scenarioId: string) => void;
    onJumpToNode?: (node: import('../engine/fractalTreeBuilder').ElliottTreeScenarioNode) => void;
    onDrillNodeLeg?: (
      parentNode: import('../engine/fractalTreeBuilder').ElliottTreeScenarioNode,
      leg: import('../engine/fractalTreeBuilder').ElliottTreeLegBranch
    ) => void;
  };
  overlayScenarioIds?: string[];
  onToggleOverlay?: (id: string) => void;
  scenarioOverlayFlags?: ScenarioChartOverlayFlags;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  embeddedInDockPanel?: boolean;
  controlledTab?: SidebarTab;
  onChangeTab?: (tab: SidebarTab) => void;
  onOpenExportImport?: (tab?: 'EXPORT' | 'IMPORT') => void;
}

function resolveStageFromTab(tab: SidebarTab): StudioStageId {
  if (tab === 'FRACTAL_TREE') return 'STAGE_2_TREE';
  if (
    tab === 'CONFIRMATION_REPORT' ||
    tab === 'PATTERN_INSPECTOR' ||
    tab === 'FLAT_ANALYSIS' ||
    tab === 'TRIANGLE_ANALYSIS' ||
    tab === 'COMPLEX_ANALYSIS'
  ) {
    return 'STAGE_3_VALIDATE';
  }
  if (tab === 'ANGLE_TARGETS') return 'STAGE_4_TARGETS';
  return 'STAGE_1_SCENARIOS';
}

export const SleekSidebar: React.FC<SleekSidebarProps> = ({
  activeScenario,
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onDuplicateScenario,
  onToggleLock,
  onTogglePin,
  onRenameScenario,
  onSetPrimaryScenario,
  onDeleteScenario,
  onDeleteBatchScenarios,
  onValidateBatchScenarios,
  onRegenerateScenarios,
  onNewScenario,
  onStartScratchDraw,
  onCreateCustomScenario,
  onPatternChange,
  onDirectionChange,
  currentDegree,
  onSelectDegree,
  onBranchScenario,
  boundaryReport,
  activeTimeframe,
  onSelectTimeframe,
  onValidateScenario,
  onHoverScenario,
  onHoverLeg,
  onHoverTreeNode,
  onSelectTreeLeg,
  selectedHighlightNodeId = null,
  onUpdateVertices,
  interactionMode,
  onChangeInteractionMode,
  drillContext,
  onExitDrill,
  candles = [],
  candlesByTf,
  marketType = 'CRYPTO',
  onPromoteDegree,
  liveTreeContext,
  overlayScenarioIds = [],
  onToggleOverlay,
  scenarioOverlayFlags = DEFAULT_SCENARIO_OVERLAY_FLAGS,
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  embeddedInDockPanel = false,
  controlledTab,
  onChangeTab,
  onOpenExportImport
}) => {
  const [internalActiveTab, setInternalActiveTab] = useState<SidebarTab>('SCENARIOS');
  const activeTab = controlledTab ?? internalActiveTab;
  const setActiveTab = React.useCallback(
    (nextTab: SidebarTab) => {
      if (onChangeTab) {
        onChangeTab(nextTab);
      } else {
        setInternalActiveTab(nextTab);
      }
    },
    [onChangeTab]
  );

  const appAuditCtx = useOptionalAuditWorkspace();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [inspectorKind, setInspectorKind] = useState<'FLAT' | 'TRIANGLE' | 'COMPLEX'>('FLAT');
  const [targetsSubView, setTargetsSubView] = useState<'PRZ' | 'SESSION_18_19' | 'CONFLUENCE' | 'RADAR'>('PRZ');
  const [reportScenarioId, setReportScenarioId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    json: string;
    approvedCount: number;
    excludedCount: number;
    filename: string;
    copied: boolean;
  } | null>(null);

  const reportScenario = useMemo(() => {
    if (!reportScenarioId) return null;
    if (reportScenarioId === activeScenario.id) return activeScenario;
    const direct = scenarios.find(s => s.id === reportScenarioId);
    if (direct) return direct;
    if (liveTreeContext) {
      const rootHit = liveTreeContext.rootScenarios.find(s => s.id === reportScenarioId);
      if (rootHit) return rootHit;
      for (const list of Object.values(liveTreeContext.subScenariosByKey || {})) {
        const subHit = list.find(s => s.id === reportScenarioId);
        if (subHit) return subHit;
      }
    }
    return activeScenario;
  }, [reportScenarioId, activeScenario, scenarios, liveTreeContext]);

  const handleExportScenarios = () => {
    const result = RulesEngine.exportApprovedScenariosToJson(scenarios, {
      candles,
      timeframe: activeTimeframe,
      parentRole: drillContext?.role || 'ROOT',
      parentWaveLabel: drillContext?.waveLabel || ''
    });

    const safeTf = (activeTimeframe || '1D').replace(/[^a-zA-Z0-9_-]/g, '');
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `elliott-approved-scenarios-${safeTf}-${stamp}.json`;

    try {
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const blob = new Blob([result.json], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
      }
    } catch {
      // Safe fallback in restricted/headless environments
    }

    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(result.json);
        copied = true;
      }
    } catch {
      copied = false;
    }

    setExportFeedback({
      json: result.json,
      approvedCount: result.approvedCount,
      excludedCount: result.excludedCount,
      filename,
      copied
    });
  };

  const liveFlatFlag = useMemo(
    () =>
      RulesEngine.evaluateFlat335Rule(
        activeScenario.patternType,
        activeScenario.vertices,
        activeScenario.direction,
        candles
      ),
    [activeScenario.patternType, activeScenario.vertices, activeScenario.direction, candles]
  );

  const liveTriangleValidation = useMemo(
    () =>
      RulesEngine.TrianglePatternValidator(
        activeScenario,
        candles,
        undefined,
        drillContext?.role || 'ROOT',
        drillContext?.waveLabel || activeScenario.parentLegLabel || ''
      ),
    [activeScenario, drillContext?.role, drillContext?.waveLabel, candles]
  );

  const liveComplexValidation = useMemo(
    () => RulesEngine.ComplexPatternValidator(activeScenario, candles),
    [activeScenario, candles]
  );

  const activeInvalidTriangle = useMemo(
    () =>
      isInvalidTriangle(activeScenario, candles, {
        parentRole: drillContext?.role,
        parentWaveLabel: drillContext?.waveLabel || activeScenario.parentLegLabel
      }),
    [activeScenario, candles, drillContext?.role, drillContext?.waveLabel]
  );

  useEffect(() => {
    if (drillContext?.key) {
      setActiveTab('SCENARIOS');
    }
  }, [drillContext?.key, setActiveTab]);

  const is335Identified = Boolean(liveFlatFlag?.isStructure335) || activeScenario.patternType.startsWith('FLAT_');
  const isTriangleIdentified = Boolean(liveTriangleValidation.isTriangleScenario);
  const isComplexIdentified = Boolean(liveComplexValidation.isComplexPattern);

  useEffect(() => {
    if (isTriangleIdentified) setInspectorKind('TRIANGLE');
    else if (isComplexIdentified) setInspectorKind('COMPLEX');
    else if (is335Identified) setInspectorKind('FLAT');
  }, [is335Identified, isTriangleIdentified, isComplexIdentified, activeScenario.id]);

  const scenarioPhaseWarningsById = useMemo(() => {
    const map: Record<string, boolean> = {};
    scenarios.forEach(sc => {
      const flaggedByValidator = RulesEngine.MarketTerminalValidator(sc, candles).isFlatAtMarketEnd;
      map[sc.id] = Boolean(
        sc.marketPhaseWarning ||
          sc.metadata?.marketPhaseWarning ||
          sc.marketTerminalWarning?.isFlatAtMarketEnd ||
          flaggedByValidator
      );
    });
    return map;
  }, [scenarios, candles]);

  const flaggedScenarios = useMemo(
    () =>
      scenarios.filter(sc => {
        const invTri = isInvalidTriangle(sc, candles, {
          parentRole: drillContext?.role,
          parentWaveLabel: drillContext?.waveLabel || sc.parentLegLabel
        });
        return scenarioPhaseWarningsById[sc.id] || isExcludedFlat(sc, candles) || invTri;
      }),
    [scenarios, candles, drillContext?.role, drillContext?.waveLabel, scenarioPhaseWarningsById]
  );

  const currentStage: StudioStageId = resolveStageFromTab(activeTab);

  const isPatternInspectorTab =
    activeTab === 'PATTERN_INSPECTOR' ||
    activeTab === 'FLAT_ANALYSIS' ||
    activeTab === 'TRIANGLE_ANALYSIS' ||
    activeTab === 'COMPLEX_ANALYSIS';

  const workflowStages: Array<{
    id: StudioStageId;
    num: string;
    label: string;
    targetTab: SidebarTab;
    icon: React.ComponentType<{ className?: string }>;
    guideText: string;
    nextStage?: { label: string; targetTab: SidebarTab };
    hasWarning?: boolean;
    warningTitle?: string;
  }> = [
    {
      id: 'STAGE_1_SCENARIOS',
      num: '۱',
      label: 'سناریو',
      targetTab: 'SCENARIOS',
      icon: FolderGit2,
      guideText: 'گام ۱ · انتخاب تایم‌فریم معتبر و مدیریت سناریوها',
      nextStage: { label: 'درخت زیرموج', targetTab: 'FRACTAL_TREE' },
      hasWarning: flaggedScenarios.length > 0,
      warningTitle: `${flaggedScenarios.length} سناریو نیاز به بررسی یا حذف دارد`
    },
    {
      id: 'STAGE_2_TREE',
      num: '۲',
      label: 'درخت',
      targetTab: 'FRACTAL_TREE',
      icon: GitBranch,
      guideText: 'گام ۲ · ریزشماری زیرموج‌ها و ساختار درخت فرکتالی',
      nextStage: { label: 'اعتبارسنجی', targetTab: 'CONFIRMATION_REPORT' }
    },
    {
      id: 'STAGE_3_VALIDATE',
      num: '۳',
      label: 'تأییدیه',
      targetTab: 'CONFIRMATION_REPORT',
      icon: ClipboardCheck,
      guideText: 'گام ۳ · گزارش تأییدیه و بازرسی تخصصی الگوهای اصلاحی',
      nextStage: { label: 'تارگت و ورود', targetTab: 'ANGLE_TARGETS' },
      hasWarning: activeInvalidTriangle,
      warningTitle: liveTriangleValidation.invalidTriangleReasonFa || 'هشدار مثلث نامعتبر'
    },
    {
      id: 'STAGE_4_TARGETS',
      num: '۴',
      label: 'تارگت',
      targetTab: 'ANGLE_TARGETS',
      icon: Crosshair,
      guideText: 'گام ۴ · اهداف PRZ/TMV، برنامه ورود و تلاقی فیبوناچی'
    }
  ];

  const activeStageMeta = workflowStages.find(s => s.id === currentStage) || workflowStages[0];

  if (isSidebarCollapsed && !embeddedInDockPanel) {
    return (
      <aside
        data-testid="sleek-sidebar-collapsed"
        className="hidden md:flex md:w-12 md:h-full flex-col items-center py-2.5 gap-2 bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800/90 rounded-2xl shadow-xl dark:shadow-2xl shrink-0"
      >
        <button
          type="button"
          data-testid="expand-sidebar-btn"
          onClick={() => setIsSidebarCollapsed(false)}
          title="باز کردن پنل تحلیل"
          className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-600/20 dark:hover:bg-indigo-600/35 border border-indigo-300 dark:border-indigo-500/45 text-indigo-700 dark:text-cyan-300 transition-colors"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>

        <div className="w-6 h-px bg-slate-200 dark:bg-slate-800" />

        {workflowStages.map(stage => {
          const Icon = stage.icon;
          const isActive = currentStage === stage.id;
          return (
            <button
              key={`rail-${stage.id}`}
              type="button"
              onClick={() => {
                setActiveTab(stage.targetTab);
                setIsSidebarCollapsed(false);
              }}
              title={`${stage.num}. ${stage.label}`}
              className={`p-2 rounded-xl border transition-colors ${
                isActive
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </aside>
    );
  }

  return (
    <aside
      className={
        embeddedInDockPanel
          ? 'w-full h-full flex flex-col bg-transparent overflow-hidden'
          : 'w-full md:w-[340px] lg:w-[395px] xl:w-[445px] 2xl:w-[480px] h-full flex flex-col bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800/90 rounded-2xl overflow-hidden shadow-xl dark:shadow-2xl shrink-0'
      }
    >
      {/* ═══════════════════════════════════════════════════════════════════════
          CLEAN 4-STAGE SEQUENTIAL HEADER (Zero Horizontal Scroll, Clear Order)
         ═══════════════════════════════════════════════════════════════════════ */}
      <div className="bg-white dark:bg-[#090f1d] border-b border-slate-200 dark:border-slate-800/90 shrink-0">
        {/* Top Context Strip: Active Scenario + Independent Live Audit Launcher */}
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/70">
          <div className="flex items-center gap-1.5 min-w-0 text-[11.5px]">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeScenario.color }}
            />
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {activeScenario.name.split('(')[0].trim()}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="font-mono tabular-nums text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0">
              {activeScenario.timeframe || activeTimeframe}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {appAuditCtx && (
              <button
                type="button"
                data-testid="sidebar-open-audit-btn"
                onClick={() => appAuditCtx.toggleAudit()}
                title="باکس مستقل ممیزی زنده قوانین الیوت (جدا از پنل مراحل — قابل داک و تمام‌صفحه)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  appAuditCtx.isOpen
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/50 border-slate-200 dark:border-slate-700 text-slate-700 hover:text-emerald-800 dark:text-slate-200 dark:hover:text-emerald-300'
                }`}
              >
                <ShieldCheck
                  className={`w-3.5 h-3.5 shrink-0 ${
                    appAuditCtx.isOpen ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                />
                <span>ممیزی زنده</span>
              </button>
            )}
            {!embeddedInDockPanel && (
              <button
                type="button"
                data-testid="collapse-sidebar-btn"
                onClick={() => setIsSidebarCollapsed(true)}
                title="بستن موقت سایدبار برای تمرکز بیشتر روی چارت"
                className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-[10.5px] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <PanelLeftClose className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>تمرکز چارت</span>
              </button>
            )}
          </div>
        </div>

        {/* Numbered 4-Stage Sequential Stepper (Fits 100% — No Horizontal Overflow) */}
        <div
          role="tablist"
          aria-label="مراحل چهارگانه تحلیل در میز کار"
          className="px-2 py-1.5 bg-slate-50/90 dark:bg-[#0d1424] grid grid-cols-4 gap-1"
        >
          {workflowStages.map(stage => {
            const isActive = currentStage === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`sidebar-tab-${stage.targetTab.toLowerCase()}`}
                onClick={() => {
                  setActiveTab(stage.targetTab);
                  if (stage.id !== 'STAGE_1_SCENARIOS') onHoverScenario?.(null);
                }}
                className={`min-h-[36px] flex items-center justify-center gap-1.5 px-1.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {stage.num}
                </span>
                <span className="truncate">{stage.label}</span>
                {stage.hasWarning && (
                  <span
                    data-testid={
                      stage.id === 'STAGE_3_VALIDATE'
                        ? 'sidebar-triangle-tab-warning'
                        : 'sidebar-scenarios-tab-warning'
                    }
                    title={stage.warningTitle}
                    className={`shrink-0 ${isActive ? 'text-amber-200' : 'text-rose-500 dark:text-rose-400'}`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Quiet 1-Line Stage Orientation + Next-Step Action */}
        <div className="px-3 py-1.5 bg-slate-50/40 dark:bg-[#090f1d] border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between gap-2 text-[10.5px]">
          <span className="text-slate-500 dark:text-slate-400 truncate">{activeStageMeta.guideText}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {currentStage === 'STAGE_1_SCENARIOS' && (scenarios.length > 0 || onOpenExportImport) && (
              <button
                type="button"
                data-testid="sidebar-scenarios-export-btn"
                onClick={() => {
                  if (onOpenExportImport) {
                    onOpenExportImport('EXPORT');
                  } else {
                    handleExportScenarios();
                  }
                }}
                title="مرکز خروجی و ورودی سناریوها و تصاویر چارت (ZIP / JSON / PNG)"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/50 transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>{onOpenExportImport ? 'خروجی / ورودی' : 'JSON'}</span>
              </button>
            )}
            {activeStageMeta.nextStage && (
              <button
                type="button"
                onClick={() => setActiveTab(activeStageMeta.nextStage!.targetTab)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-semibold transition-colors whitespace-nowrap"
              >
                <span>بعدی: {activeStageMeta.nextStage.label}</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          STAGE BODY CONTENT AREA
         ═══════════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3 min-w-0">
        {/* Critical Invalid Triangle Alert (Only appears when active scenario actually violates rules) */}
        {activeInvalidTriangle && (
          <div
            data-testid="sidebar-invalid-triangle-alert"
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/45 px-3 py-2.5 flex items-start justify-between gap-2 text-xs"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="font-bold text-rose-900 dark:text-rose-200">
                  هشدار مثلث نامعتبر
                </div>
                <p className="text-[11px] text-rose-800 dark:text-rose-100/90 leading-relaxed">
                  {liveTriangleValidation.invalidTriangleReasonFa ||
                    'مثلث در امواج اصلی (۱، ۳ یا ۵) مجاز نیست یا ساختار درونی ۳-۳-۳-۳-۳ ندارد.'}
                </p>
              </div>
            </div>
            {scenarios.length > 1 && (
              <button
                type="button"
                data-testid="sidebar-alert-remove-invalid-triangle"
                onClick={() => onDeleteScenario(activeScenario.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 dark:bg-rose-500/25 dark:hover:bg-rose-500/40 text-rose-800 dark:text-rose-100 text-[10.5px] font-bold shrink-0 whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>حذف</span>
              </button>
            )}
          </div>
        )}

        {/* Export JSON Preview Card (Only visible after user clicks Export) */}
        {exportFeedback && (
          <div
            data-testid="sidebar-export-preview"
            className="rounded-xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/35 p-3 space-y-2 text-[11px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  خروجی JSON آماده شد ({exportFeedback.approvedCount} تاییدشده
                  {exportFeedback.excludedCount > 0 ? ` · ${exportFeedback.excludedCount} ردشده` : ''})
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      void navigator.clipboard?.writeText(exportFeedback.json);
                      setExportFeedback(prev => (prev ? { ...prev, copied: true } : prev));
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-semibold whitespace-nowrap"
                >
                  {exportFeedback.copied ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{exportFeedback.copied ? 'کپی شد' : 'کپی'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFeedback(null)}
                  aria-label="بستن پیش‌نمایش خروجی"
                  className="p-0.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate" dir="ltr">
              {exportFeedback.filename}
            </div>
            <pre
              dir="ltr"
              className="max-h-28 overflow-auto rounded-lg bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 p-2 text-[10px] text-slate-800 dark:text-slate-300 font-mono leading-relaxed"
            >
              {exportFeedback.json}
            </pre>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────────────
            STAGE 1: SETUP & SCENARIOS (Scenarios List | Executive Overview | Timeframes)
           ───────────────────────────────────────────────────────────────────── */}
        {currentStage === 'STAGE_1_SCENARIOS' && activeTab !== 'SDD_CODE' && (
          <div className="space-y-3">
            {/* Clean 3-Way Sub-View Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px]">
              {(
                [
                  { id: 'SCENARIOS' as SidebarTab, label: 'مدیریت سناریو' },
                  { id: 'DASHBOARD' as SidebarTab, label: 'خلاصه اجرایی' },
                  { id: 'TF_BOUNDARY' as SidebarTab, label: 'مرز تایم‌فریم' }
                ] as const
              ).map(sub => {
                const isSelected = activeTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveTab(sub.id)}
                    className={`min-h-[32px] py-1 px-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                      isSelected
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>

            {activeTab === 'DASHBOARD' && (
              <ScenarioDashboardPanel
                scenarios={scenarios}
                activeScenarioId={activeScenarioId}
                onSelectScenario={onSelectScenario}
                onTogglePin={onTogglePin}
                overlayScenarioIds={overlayScenarioIds}
                onToggleOverlay={onToggleOverlay}
                overlayFlagsByScenarioId={overlayFlagsByScenarioId}
                onToggleScenarioOverlay={onToggleScenarioOverlay}
                onResetScenarioOverlays={onResetScenarioOverlays}
                onHoverScenario={onHoverScenario}
                onOpenConfirmationReport={id => setReportScenarioId(id)}
                candles={candles}
                parentRole={drillContext?.role || 'ROOT'}
                parentWaveLabel={drillContext?.waveLabel || ''}
                timeframe={activeTimeframe}
              />
            )}

            {activeTab === 'TF_BOUNDARY' && (
              <TfBoundaryReport
                report={boundaryReport}
                activeTimeframe={activeTimeframe}
                onSelectTimeframe={onSelectTimeframe}
              />
            )}

            {activeTab === 'SCENARIOS' && (
              <div className="space-y-2.5">
                {/* Active Drill-Down Context Banner */}
                {drillContext && (
                  <div className="p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-500/35 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white min-w-0">
                        <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                        <span className="truncate">زیرموج‌های {drillContext.waveLabel}</span>
                      </div>
                      <span className="font-mono text-[10.5px] text-cyan-700 dark:text-cyan-300 shrink-0">
                        {drillContext.parentTimeframe} ← {drillContext.targetTimeframe}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-slate-300">
                      <span>
                        <strong className={drillContext.role === 'MOTIVE' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>
                          {drillContext.role === 'MOTIVE' ? 'اصلی (۵ موجی)' : 'اصلاحی (۳ موجی)'}
                        </strong>
                        {' · '}
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {drillContext.candleCount} کندل
                        </span>
                      </span>
                      {onExitDrill && (
                        <button
                          type="button"
                          onClick={onExitDrill}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold shrink-0"
                        >
                          <CornerDownLeft className="w-3 h-3" />
                          <span>بازگشت به موج والد</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Health Warnings (ONLY shown when actual warnings exist — zero clutter when clean!) */}
                {flaggedScenarios.length > 0 && (
                  <div
                    data-testid="sleek-sidebar-scenario-list"
                    className="rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-500/35 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-rose-800 dark:text-rose-200">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>سناریوهای نیازمند بررسی ({flaggedScenarios.length})</span>
                      </span>
                    </div>
                    <div className="space-y-1">
                      {flaggedScenarios.map(sc => {
                        const hasPhaseWarn = scenarioPhaseWarningsById[sc.id];
                        const runningExcluded = isExcludedFlat(sc, candles);
                        const invalidTriangle = isInvalidTriangle(sc, candles, {
                          parentRole: drillContext?.role,
                          parentWaveLabel: drillContext?.waveLabel || sc.parentLegLabel
                        });
                        const flaggedForRemoval = runningExcluded || invalidTriangle;

                        return (
                          <div
                            key={`flag-${sc.id}`}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-rose-200/80 dark:border-rose-500/25 text-[10.5px]"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectScenario(sc.id)}
                              className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 min-w-0 flex-1 text-right text-slate-800 dark:text-slate-200"
                            >
                              <span className="truncate font-semibold max-w-[140px]">{sc.name}</span>
                              {hasPhaseWarn && (
                                <span
                                  data-testid="sidebar-scenario-market-phase-warning"
                                  title={FLAT_MARKET_PHASE_TOOLTIP}
                                  className="text-rose-700 dark:text-rose-300 font-medium"
                                >
                                  · فلت انتهای بازار
                                </span>
                              )}
                              {runningExcluded && (
                                <span className="text-rose-700 dark:text-rose-300 font-medium">
                                  · فلت فرار حذف‌شده
                                </span>
                              )}
                              {invalidTriangle && (
                                <span
                                  data-testid="sidebar-invalid-triangle-badge"
                                  className="text-rose-700 dark:text-rose-300 font-medium"
                                >
                                  · مثلث نامعتبر
                                </span>
                              )}
                            </button>

                            {flaggedForRemoval && scenarios.length > 1 && (
                              <button
                                type="button"
                                data-testid={
                                  runningExcluded
                                    ? 'sidebar-remove-running-flat'
                                    : 'sidebar-remove-invalid-triangle'
                                }
                                onClick={() => onDeleteScenario(sc.id)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600/10 hover:bg-rose-600/20 text-rose-700 dark:text-rose-300 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                                <span>حذف</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <ScenarioManager
                  scenarios={scenarios}
                  activeScenarioId={activeScenarioId}
                  onSelectScenario={onSelectScenario}
                  onDuplicateScenario={onDuplicateScenario}
                  onToggleLock={onToggleLock}
                  onTogglePin={onTogglePin}
                  onRenameScenario={onRenameScenario}
                  onSetPrimaryScenario={onSetPrimaryScenario}
                  onDeleteScenario={onDeleteScenario}
                  onDeleteBatchScenarios={onDeleteBatchScenarios}
                  onValidateBatchScenarios={onValidateBatchScenarios}
                  onRegenerateScenarios={onRegenerateScenarios}
                  onNewScenario={onNewScenario}
                  onStartScratchDraw={onStartScratchDraw}
                  onCreateCustomScenario={onCreateCustomScenario}
                  onValidateScenario={onValidateScenario}
                  onApplyPattern={onPatternChange}
                  onDirectionChange={onDirectionChange}
                  onHoverScenario={onHoverScenario}
                  onUpdateVertices={onUpdateVertices}
                  interactionMode={interactionMode}
                  onChangeInteractionMode={onChangeInteractionMode}
                  candles={candles}
                  parentRole={drillContext?.role || 'ROOT'}
                  parentWaveLabel={drillContext?.waveLabel || ''}
                  overlayScenarioIds={overlayScenarioIds}
                  onToggleOverlay={onToggleOverlay}
                  overlayFlagsByScenarioId={overlayFlagsByScenarioId}
                  onToggleScenarioOverlay={onToggleScenarioOverlay}
                  onResetScenarioOverlays={onResetScenarioOverlays}
                  onOpenConfirmationReport={scId => setReportScenarioId(scId)}
                />
              </div>
            )}
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────────────
            STAGE 2: FRACTAL TREE & SUB-WAVE DRILL-DOWN
           ───────────────────────────────────────────────────────────────────── */}
        {currentStage === 'STAGE_2_TREE' && (
          <FractalTree
            currentDegree={activeScenario.degree}
            onSelectDegree={onSelectDegree}
            activeScenario={activeScenario}
            onBranchScenario={onBranchScenario}
            candles={candles}
            marketType={marketType}
            onPromoteDegree={onPromoteDegree}
            onOpenConfirmationReport={scId => setReportScenarioId(scId)}
            overlayFlagsByScenarioId={overlayFlagsByScenarioId}
            onToggleScenarioOverlay={onToggleScenarioOverlay}
            onResetScenarioOverlays={onResetScenarioOverlays}
            onHoverTreeNode={onHoverTreeNode}
            onSelectTreeLeg={(_node, _leg, highlight) => onSelectTreeLeg?.(highlight)}
            selectedHighlightNodeId={selectedHighlightNodeId}
            showSubWaves={Boolean(scenarioOverlayFlags.subwaves)}
            onToggleShowSubWaves={() => onToggleScenarioOverlay?.('subwaves', activeScenario.id)}
            liveTreeContext={
              liveTreeContext
                ? {
                    ...liveTreeContext,
                    candlesByTf: liveTreeContext.candlesByTf || candlesByTf,
                    onHoverScenario,
                    onHoverLeg,
                    onHoverTreeNode,
                    onSelectTreeLeg: (_node, _leg, highlight) => onSelectTreeLeg?.(highlight),
                    selectedHighlightNodeId,
                    showSubWaves: Boolean(scenarioOverlayFlags.subwaves),
                    onToggleShowSubWaves: () => onToggleScenarioOverlay?.('subwaves', activeScenario.id),
                    onApplyPattern: onPatternChange,
                    onApplyVertices: onUpdateVertices,
                    onValidateScenario
                  }
                : undefined
            }
          />
        )}

        {/* ─────────────────────────────────────────────────────────────────────
            STAGE 3: CONFIRMATION REPORT & SPECIALIZED PATTERN INSPECTOR
            (Clearly separated from Live Rule-by-Rule Audit Box)
           ───────────────────────────────────────────────────────────────────── */}
        {currentStage === 'STAGE_3_VALIDATE' && (
          <div className="space-y-3">
            {/* Clean 2-Way Sub-View Selector */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveTab('CONFIRMATION_REPORT')}
                className={`min-h-[32px] py-1 px-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                  activeTab === 'CONFIRMATION_REPORT'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                گزارش تأییدیه موج
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('PATTERN_INSPECTOR')}
                className={`min-h-[32px] py-1 px-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                  isPatternInspectorTab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                بازرس تخصصی الگو
              </button>
            </div>

            {/* Clear Boundary Pointer to Independent Live Audit Box */}
            {appAuditCtx && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-[11px]">
                <span className="text-slate-600 dark:text-slate-400">
                  کنترل لحظه‌ای قوانین سخت/نرم و اصلاح خودکار در <strong className="text-slate-800 dark:text-slate-200">ممیزی زنده</strong> است.
                </span>
                <button
                  type="button"
                  onClick={() => appAuditCtx.toggleAudit()}
                  className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline whitespace-nowrap shrink-0"
                >
                  {appAuditCtx.isOpen ? 'بستن ممیزی' : 'باز کردن ممیزی'}
                </button>
              </div>
            )}

            {activeTab === 'CONFIRMATION_REPORT' && (
              <InlineConfirmationReportPanel
                scenario={activeScenario}
                scenarios={scenarios}
                onSelectScenario={onSelectScenario}
                onOpenFullModal={id => setReportScenarioId(id)}
                onApplyPattern={onPatternChange}
                candles={candles}
                parentRole={drillContext?.role || 'ROOT'}
                parentWaveLabel={drillContext?.waveLabel || ''}
                timeframe={activeTimeframe}
              />
            )}

            {isPatternInspectorTab && (
              <div className="space-y-3">
                {/* 3-Way Specialized Pattern Selector */}
                <div className="grid grid-cols-3 gap-1 bg-slate-100/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1 text-[11px]">
                  <button
                    type="button"
                    data-testid="flat-pattern-inspector-tab"
                    onClick={() => {
                      setInspectorKind('FLAT');
                      setActiveTab('PATTERN_INSPECTOR');
                    }}
                    className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      activeTab === 'FLAT_ANALYSIS' ||
                      (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'FLAT')
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    فلت ۳-۳-۵
                  </button>
                  <button
                    type="button"
                    data-testid="triangle-pattern-inspector-tab"
                    onClick={() => {
                      setInspectorKind('TRIANGLE');
                      setActiveTab('PATTERN_INSPECTOR');
                    }}
                    className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      activeTab === 'TRIANGLE_ANALYSIS' ||
                      (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'TRIANGLE')
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    مثلث A-E
                  </button>
                  <button
                    type="button"
                    data-testid="complex-pattern-inspector-tab"
                    onClick={() => {
                      setInspectorKind('COMPLEX');
                      setActiveTab('PATTERN_INSPECTOR');
                    }}
                    className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      activeTab === 'COMPLEX_ANALYSIS' ||
                      (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'COMPLEX')
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    ترکیبی W-X-Y
                  </button>
                </div>

                {(activeTab === 'FLAT_ANALYSIS' ||
                  (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'FLAT')) &&
                  (is335Identified ? (
                    <FlatPatternInspector
                      scenario={activeScenario}
                      candles={candles}
                      parentRole={drillContext?.role || 'ROOT'}
                      parentWaveLabel={drillContext?.waveLabel || ''}
                      onApplyPattern={pattern => onPatternChange(pattern, activeScenario.id)}
                    />
                  ) : (
                    <div
                      data-testid="flat-inspector-inactive-notice"
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed"
                    >
                      <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
                        <Layers className="w-4 h-4 shrink-0" />
                        <span>در انتظار انتخاب سناریوی فلت (۳-۳-۵)</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        هنگام انتخاب سناریویی با ساختار ۳-۳-۵ یا یکی از الگوهای فلت، جزئیات و نسبت‌های آن اینجا نمایش داده می‌شود.
                      </p>
                    </div>
                  ))}

                {(activeTab === 'TRIANGLE_ANALYSIS' ||
                  (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'TRIANGLE')) && (
                  <>
                    {!isTriangleIdentified && (
                      <div
                        data-testid="triangle-inspector-inactive-notice"
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2 flex-wrap"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-bold text-emerald-700 dark:text-emerald-300">
                            سناریوی فعلی مثلث نیست (شبیه‌ساز فعال است)
                          </div>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            قوانین جایگاه ۴/B/۲، ساختار ۳-۳-۳-۳-۳ و برخورد خطوط در شبیه‌ساز زیر قابل بررسی است.
                          </p>
                        </div>
                        {!activeScenario.isLocked && (
                          <button
                            type="button"
                            onClick={() => onPatternChange('TRIANGLE_CONVERGING', activeScenario.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 dark:bg-emerald-600/25 dark:hover:bg-emerald-600/40 border border-emerald-500/45 text-emerald-800 dark:text-emerald-100 text-[10.5px] font-bold whitespace-nowrap shrink-0"
                          >
                            تبدیل به مثلث انقباضی
                          </button>
                        )}
                      </div>
                    )}
                    <TrianglePatternInspector
                      scenario={activeScenario}
                      candles={candles}
                      parentRole={drillContext?.role || 'ROOT'}
                      parentWaveLabel={drillContext?.waveLabel || ''}
                      onApplyPattern={pattern => onPatternChange(pattern, activeScenario.id)}
                    />
                  </>
                )}

                {(activeTab === 'COMPLEX_ANALYSIS' ||
                  (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'COMPLEX')) && (
                  <ComplexPatternInspector
                    scenario={activeScenario}
                    scenarios={scenarios}
                    candles={candles}
                    onApplyPattern={pattern => onPatternChange(pattern, activeScenario.id)}
                    onApplyVertices={verts => onUpdateVertices?.(verts, activeScenario.id)}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────────────
            STAGE 4: TARGETS, PRZ/TMV, ENTRY STRATEGY & CONFLUENCE
           ───────────────────────────────────────────────────────────────────── */}
        {currentStage === 'STAGE_4_TARGETS' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-1 text-[10.5px]">
              {(
                [
                  { id: 'PRZ' as const, label: 'اهداف PRZ/TMV' },
                  { id: 'SESSION_18_19' as const, label: 'برنامه ورود' },
                  { id: 'CONFLUENCE' as const, label: 'تلاقی فیبو' },
                  { id: 'RADAR' as const, label: 'رادار زوایا' }
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetsSubView(opt.id)}
                  className={`min-h-[32px] py-1 px-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                    targetsSubView === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {targetsSubView === 'RADAR' ? (
              <AnglePenetrationWidget
                scenario={activeScenario}
                candles={candles}
                parentRole={drillContext?.role || 'ROOT'}
                parentWaveLabel={drillContext?.waveLabel || ''}
              />
            ) : targetsSubView === 'CONFLUENCE' ? (
              <ConfluenceZonesWidget scenario={activeScenario} candles={candles} />
            ) : targetsSubView === 'SESSION_18_19' ? (
              <div className="space-y-3">
                <BahariSession1819Panel
                  scenario={activeScenario}
                  candles={candles}
                  onHoverLeg={onHoverLeg}
                />
                <EntryStrategyPanel
                  scenario={activeScenario}
                  candles={candles}
                  parentWaveLabel={drillContext?.waveLabel || ''}
                />
              </div>
            ) : (
              <TargetProjectionPanel
                currentLevelScenarios={scenarios}
                activeScenarioId={activeScenarioId}
                candles={candles}
                parentRole={drillContext?.role || 'ROOT'}
                parentWaveLabel={drillContext?.waveLabel || ''}
                onSelectScenario={onSelectScenario}
                onHoverScenario={onHoverScenario}
                showPRZ={Boolean(scenarioOverlayFlags.prz)}
                onToggleShowPRZ={() => onToggleScenarioOverlay?.('prz', activeScenario.id)}
                showTMV={Boolean(scenarioOverlayFlags.tmv)}
                onToggleShowTMV={() => onToggleScenarioOverlay?.('tmv', activeScenario.id)}
                overlayFlagsByScenarioId={overlayFlagsByScenarioId}
                onToggleScenarioOverlay={onToggleScenarioOverlay}
                onResetScenarioOverlays={onResetScenarioOverlays}
                onUpdateVertices={onUpdateVertices}
                onToggleLock={targetId => onToggleLock(targetId || activeScenario.id)}
              />
            )}
          </div>
        )}

        {activeTab === 'SDD_CODE' && (
          <div className="space-y-4">
            <SddAndCodeViewer />
          </div>
        )}
      </div>

      {reportScenario && (
        <WaveConfirmationReportModal
          key={reportScenario.id}
          isOpen={Boolean(reportScenarioId)}
          onClose={() => setReportScenarioId(null)}
          scenario={reportScenario}
          scenarios={scenarios}
          onSelectScenario={id => {
            setReportScenarioId(id);
            onSelectScenario(id);
          }}
          candles={candles}
          parentRole={drillContext?.role || 'ROOT'}
          parentWaveLabel={drillContext?.waveLabel || ''}
          timeframe={reportScenario.timeframe || activeTimeframe}
          onApplyPattern={(pattern, targetId) =>
            onPatternChange(pattern, targetId || reportScenario.id)
          }
        />
      )}
    </aside>
  );
};

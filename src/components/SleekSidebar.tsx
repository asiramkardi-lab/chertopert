/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Sleek Tabbed Sidebar for FEI Copilot
 * Features: AI Copilot & Rules, Fractal Tree, Scenario Universe, TF Boundary, and SDD/Code Viewer.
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
import { RulesEngine, ValidationSummary, inferWaveRole, isExcludedFlat, isInvalidTriangle } from '../engine/rulesEngine';
import { ChartInteractionMode } from './ChartStudio';
import { ExplainabilityPanel } from './ExplainabilityPanel';
import { PatternValidator } from './PatternValidator';
import { RealtimeScenarioAuditDeck, AuditBranchDescriptor } from './RealtimeScenarioAuditDeck';
import { FractalTree } from './FractalTree';
import { ScenarioManager } from './ScenarioManager';
import { TfBoundaryReport } from './TfBoundaryReport';
import { SddAndCodeViewer } from './SddAndCodeViewer';
import { AnglePenetrationWidget } from './AnglePenetrationWidget';
import { ConfluenceZonesWidget } from './ConfluenceZonesWidget';
import { SmartRuleAlertWidget } from './SmartRuleAlertWidget';
import { TargetProjectionPanel } from './TargetProjectionPanel';
import { EntryStrategyPanel } from './EntryStrategyPanel';
import { BahariSession1819Panel } from './BahariSession1819Panel';
import { TopDownPipelineAudit } from './TopDownPipelineAudit';
import { RulesEngineComplianceCard } from './RulesEngineComplianceCard';
import { AnalysisConfidenceWidget } from './AnalysisConfidenceWidget';
import { FlatPatternInspector } from './FlatSidebarVisualizer';
import { TrianglePatternInspector } from './TrianglePatternInspector';
import { ComplexPatternInspector } from './ComplexPatternInspector';
import { WaveConfirmationReportModal } from './WaveConfirmationReportModal';
import { ScenarioDashboardPanel } from './ScenarioDashboardPanel';
import { InlineConfirmationReportPanel } from './InlineConfirmationReportPanel';
import { CollapsibleSection } from './CollapsibleSection';
import { 
  Cpu, 
  GitBranch, 
  GitMerge,
  FolderGit2, 
  Compass, 
  ShieldCheck,
  ClipboardCheck,
  CornerDownLeft,
  Layers,
  Triangle,
  Crosshair,
  ArrowUpLeft,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Download,
  Copy,
  Check,
  X,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw
} from 'lucide-react';

const FLAT_MARKET_PHASE_TOOLTIP =
  'الگوی فلت عمدتاً برای گره‌گشایی ساختارهای گذشته بازار کاربرد دارد و نباید بدون احتیاط شدید در فاز پایانی فعلی استفاده شود.';

export type SidebarTab =
  | 'DASHBOARD'
  | 'SCENARIOS'
  | 'FRACTAL_TREE'
  | 'CONFIRMATION_REPORT'
  | 'COPILOT'
  | 'PATTERN_INSPECTOR'
  | 'FLAT_ANALYSIS'
  | 'TRIANGLE_ANALYSIS'
  | 'COMPLEX_ANALYSIS'
  | 'ANGLE_TARGETS'
  | 'TF_BOUNDARY'
  | 'SDD_CODE';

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
  onHoverLeg?: (legIndex: number | null) => void;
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
  onChangeTab
}) => {
  const [internalActiveTab, setInternalActiveTab] = useState<SidebarTab>('DASHBOARD');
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
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [inspectorKind, setInspectorKind] = useState<'FLAT' | 'TRIANGLE' | 'COMPLEX'>('FLAT');
  const [targetsSubView, setTargetsSubView] = useState<'PRZ' | 'SESSION_18_19' | 'RADAR' | 'CONFLUENCE'>('PRZ');
  const [copilotSubView, setCopilotSubView] = useState<'AUDIT_CARDS' | 'PIPELINE' | 'STRICT_VALIDATOR'>('STRICT_VALIDATOR');
  const [reportScenarioId, setReportScenarioId] = useState<string | null>(null);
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
  const [exportFeedback, setExportFeedback] = useState<{
    json: string;
    approvedCount: number;
    excludedCount: number;
    filename: string;
    copied: boolean;
  } | null>(null);

  const quickConfirmationReport = useMemo(
    () =>
      RulesEngine.generateWaveConfirmationReport(activeScenario, {
        candles,
        parentRole: drillContext?.role || 'ROOT',
        parentWaveLabel: drillContext?.waveLabel || '',
        timeframe: activeTimeframe
      }),
    [activeScenario, candles, drillContext?.role, drillContext?.waveLabel, activeTimeframe]
  );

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
    [
      activeScenario,
      drillContext?.role,
      drillContext?.waveLabel,
      candles
    ]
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

  const anyMarketPhaseWarning = useMemo(
    () => Object.values(scenarioPhaseWarningsById).some(Boolean),
    [scenarioPhaseWarningsById]
  );

  const anyInvalidTriangle = useMemo(
    () =>
      scenarios.some(sc =>
        isInvalidTriangle(sc, candles, {
          parentRole: drillContext?.role,
          parentWaveLabel: drillContext?.waveLabel || sc.parentLegLabel
        })
      ),
    [scenarios, candles, drillContext?.role, drillContext?.waveLabel]
  );

  const pinnedCount = useMemo(
    () => scenarios.filter(sc => Boolean(sc.isPinned)).length,
    [scenarios]
  );

  const tabs = [
    {
      id: 'DASHBOARD' as SidebarTab,
      label: 'داشبورد',
      icon: LayoutDashboard,
      badge: pinnedCount > 0 ? `${pinnedCount}★` : `${scenarios.length}`
    },
    {
      id: 'SCENARIOS' as SidebarTab,
      label: 'سناریوها',
      icon: FolderGit2,
      badge: `${scenarios.length}`,
      hasWarning: anyMarketPhaseWarning || anyInvalidTriangle
    },
    { id: 'FRACTAL_TREE' as SidebarTab, label: 'درخت', icon: GitBranch },
    {
      id: 'CONFIRMATION_REPORT' as SidebarTab,
      label: 'تأییدیه',
      icon: ClipboardCheck,
      badge: `${quickConfirmationReport.confirmationScore}%`
    },
    { id: 'COPILOT' as SidebarTab, label: 'ممیزی', icon: Cpu, badge: `${activeScenario.validityScore}%` },
    {
      id: 'PATTERN_INSPECTOR' as SidebarTab,
      label: 'بازرس الگو',
      icon: isTriangleIdentified ? Triangle : isComplexIdentified ? GitMerge : Layers,
      badge: isTriangleIdentified ? 'A-E' : isComplexIdentified ? 'W-X-Y' : is335Identified ? '۳-۳-۵' : undefined,
      hasWarning: activeInvalidTriangle
    },
    { id: 'ANGLE_TARGETS' as SidebarTab, label: 'تارگت', icon: Crosshair, badge: `${activeScenario.confidenceScore}%` },
    { id: 'TF_BOUNDARY' as SidebarTab, label: 'تایم‌فریم', icon: Compass }
  ];

  const isPatternInspectorTab =
    activeTab === 'PATTERN_INSPECTOR' ||
    activeTab === 'FLAT_ANALYSIS' ||
    activeTab === 'TRIANGLE_ANALYSIS' ||
    activeTab === 'COMPLEX_ANALYSIS';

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

        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive =
            tab.id === 'PATTERN_INSPECTOR' ? isPatternInspectorTab : activeTab === tab.id;
          return (
            <button
              key={`rail-${tab.id}`}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setIsSidebarCollapsed(false);
              }}
              title={tab.label}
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
      {/* Ultra-Slim Sticky Top Chrome: Active Scenario + Chart Focus + Single-Row Tabs */}
      <div
        className={
          embeddedInDockPanel
            ? 'bg-[var(--dock-panel-chrome,rgba(241,245,249,0.92))] border-b border-[color:var(--dock-panel-border,rgba(203,213,225,0.9))] shrink-0'
            : 'bg-slate-50 dark:bg-[#090f1d] border-b border-slate-200 dark:border-slate-800/90 shrink-0'
        }
      >
        <div className="px-3 py-1 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800/60">
          <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeScenario.color }}
            />
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {activeScenario.name.split('(')[0].trim()}
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
            <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300 shrink-0">{activeScenario.timeframe || activeTimeframe}</span>
          </div>

          {!embeddedInDockPanel && (
            <button
              type="button"
              data-testid="collapse-sidebar-btn"
              onClick={() => setIsSidebarCollapsed(true)}
              title="بستن موقت سایدبار برای تمرکز بیشتر روی چارت"
              className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-[10px] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <PanelLeftClose className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>تمرکز چارت</span>
            </button>
          )}
        </div>

        {/* Compact Single-Row Scrollable Tab Bar (Saves ~44px of frozen vertical space!) */}
        <div className="bg-slate-100/90 dark:bg-[#0f172a]/90 px-1.5 py-1 flex items-center gap-1 overflow-x-auto scrollbar-none">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive =
              tab.id === 'PATTERN_INSPECTOR' ? isPatternInspectorTab : activeTab === tab.id;
            const isPatternAlert =
              tab.id === 'PATTERN_INSPECTOR' && (is335Identified || isTriangleIdentified || isComplexIdentified) && !isActive;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`sidebar-tab-${tab.id.toLowerCase()}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'SCENARIOS' && tab.id !== 'DASHBOARD') onHoverScenario?.(null);
                }}
                className={`min-h-[36px] sm:min-h-0 flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : isPatternAlert
                    ? 'bg-amber-100/90 dark:bg-amber-950/40 border border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 hover:bg-amber-200/80 dark:hover:bg-amber-950/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className={`w-3 h-3 shrink-0 ${isActive ? 'text-white' : isPatternAlert ? 'text-amber-600 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`} />
                <span>{tab.label}</span>
                {'hasWarning' in tab && tab.hasWarning && (
                  <span
                    data-testid={
                      tab.id === 'PATTERN_INSPECTOR'
                        ? 'sidebar-triangle-tab-warning'
                        : 'sidebar-scenarios-tab-warning'
                    }
                    title={
                      tab.id === 'PATTERN_INSPECTOR'
                        ? liveTriangleValidation.invalidTriangleReasonFa ||
                          'هشدار مثلث نامعتبر (قرارگیری در موج ۱/۳/۵ یا ساختار غیر ۳-۳-۳-۳-۳)'
                        : anyInvalidTriangle && !anyMarketPhaseWarning
                        ? 'سناریوی مثلث نامعتبر در لیست وجود دارد (موج ۱، ۳ یا ۵ یا نقض ساختار ۳-۳-۳-۳-۳)'
                        : anyInvalidTriangle && anyMarketPhaseWarning
                        ? `${FLAT_MARKET_PHASE_TOOLTIP} | هشدار مثلث نامعتبر در لیست`
                        : FLAT_MARKET_PHASE_TOOLTIP
                    }
                    className="inline-flex items-center text-rose-600 dark:text-rose-300 shrink-0"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                  </span>
                )}
                {tab.badge && (
                  <span className={`text-[9.5px] font-mono tabular-nums shrink-0 ${
                    isActive ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body Content Area */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-3.5 space-y-2.5 min-w-0">
        {/* Session 14 Invalid Triangle Notification Banner */}
        {activeInvalidTriangle && (
          <div
            data-testid="sidebar-invalid-triangle-alert"
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-500/50 px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="font-bold text-rose-900 dark:text-rose-200">
                  هشدار مثلث نامعتبر (جایگاه یا ساختار)
                </div>
                <p className="text-[11px] text-rose-800 dark:text-rose-100/90 leading-relaxed">
                  {liveTriangleValidation.invalidTriangleReasonFa ||
                    'مثلث در امواج اصلی (۱، ۳ یا ۵) مجاز نیست یا ساختار درونی آن ۳-۳-۳-۳-۳ نیست؛ حذف یا اصلاح این سناریو توصیه می‌شود.'}
                </p>
              </div>
            </div>
            {scenarios.length > 1 && (
              <button
                type="button"
                data-testid="sidebar-alert-remove-invalid-triangle"
                onClick={() => onDeleteScenario(activeScenario.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 dark:bg-rose-500/25 dark:hover:bg-rose-500/40 border border-rose-400 dark:border-rose-500/50 text-rose-800 dark:text-rose-100 text-[10.5px] font-bold shrink-0 whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>حذف سناریو</span>
              </button>
            )}
          </div>
        )}

        {exportFeedback && (
          <div
            data-testid="sidebar-export-preview"
            className="rounded-xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/40 p-3 space-y-2 text-[11px]"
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
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-semibold whitespace-nowrap"
                >
                  {exportFeedback.copied ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{exportFeedback.copied ? 'کپی شد' : 'کپی JSON'}</span>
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

        {activeTab === 'COPILOT' && (() => {
          const auditTreeBranches: AuditBranchDescriptor[] = [];
          if (liveTreeContext) {
            liveTreeContext.rootScenarios.forEach(sc => {
              if (!sc.isDiscarded) {
                auditTreeBranches.push({
                  scenario: sc,
                  timeframe: sc.timeframe,
                  parentRole: 'ROOT',
                  parentWaveLabel: '',
                  branchLabel: `کلان ${sc.timeframe}`,
                  candlesOverride: (liveTreeContext.candlesByTf || candlesByTf)?.[sc.timeframe] || candles
                });
              }
            });
            Object.entries(liveTreeContext.subScenariosByKey || {}).forEach(([k, list]) => {
              const labelPart = k.split('::').slice(1).join(' ');
              list.forEach(sub => {
                if (!sub.isDiscarded) {
                  const pLabel = sub.parentLegLabel || labelPart || '';
                  auditTreeBranches.push({
                    scenario: sub,
                    timeframe: sub.timeframe,
                    parentRole: pLabel ? inferWaveRole(pLabel.split(/[←→]/).pop() || pLabel) : 'ROOT',
                    parentWaveLabel: pLabel,
                    branchLabel: `${pLabel || 'ریزموج'} · ${sub.timeframe}`,
                    candlesOverride: (liveTreeContext.candlesByTf || candlesByTf)?.[sub.timeframe] || candles
                  });
                }
              });
            });
          }

          const studioHardFailsCount = activeScenario.rulesResults.filter(
            r => r.type === 'HARD' && !r.passed
          ).length;

          return (
            <div className="space-y-3">
              {/* Explicit Evaluate Changes & Audit Action Bar */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">ممیزی و ارزیابی تغییرات</span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    بررسی لحظه‌ای قوانین پس از ویرایش نقاط یا تغییر الگو
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="sidebar-evaluate-changes-btn"
                  onClick={() => {
                    const fresh = RulesEngine.validateStructure(
                      activeScenario.patternType,
                      activeScenario.vertices,
                      activeScenario.direction,
                      drillContext?.role || 'ROOT',
                      drillContext?.waveLabel || '',
                      candles
                    );
                    onValidateScenario?.(activeScenario.id, fresh);
                    setCopilotSubView('STRICT_VALIDATOR');
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                    studioHardFailsCount > 0
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>{studioHardFailsCount > 0 ? 'بررسی خطا و اصلاح' : 'ارزیابی تغییرات'}</span>
                </button>
              </div>

              {/* Sub-view switcher for Evaluation & Audit Hub */}
              <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1 text-[10.5px]">
                <button
                  type="button"
                  data-testid="audit-subview-strict"
                  onClick={() => setCopilotSubView('STRICT_VALIDATOR')}
                  className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                    copilotSubView === 'STRICT_VALIDATOR'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  ممیزی ۴ مرحله‌ای
                </button>
                <button
                  type="button"
                  data-testid="audit-subview-cards"
                  onClick={() => setCopilotSubView('AUDIT_CARDS')}
                  className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                    copilotSubView === 'AUDIT_CARDS'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  کارت‌های پایش آنی
                </button>
                <button
                  type="button"
                  data-testid="audit-subview-pipeline"
                  onClick={() => setCopilotSubView('PIPELINE')}
                  className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                    copilotSubView === 'PIPELINE'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  خط لوله ۱۱ گامه
                </button>
              </div>

              {copilotSubView === 'AUDIT_CARDS' && (
                <div className="space-y-2.5">
                  <RealtimeScenarioAuditDeck
                    scenarios={scenarios}
                    activeScenarioId={activeScenarioId}
                    candles={candles}
                    candlesByTf={liveTreeContext?.candlesByTf || candlesByTf}
                    treeBranches={auditTreeBranches}
                    parentRole={drillContext?.role || 'ROOT'}
                    parentWaveLabel={drillContext?.waveLabel || ''}
                    timeframe={activeTimeframe}
                    onSelectScenario={onSelectScenario}
                    onApplyPattern={(pattern, targetId) =>
                      onPatternChange(pattern, targetId || activeScenario.id)
                    }
                    onApplyVertices={(verts, targetId) =>
                      onUpdateVertices?.(verts, targetId || activeScenario.id)
                    }
                    onOpenFullReport={id => setReportScenarioId(id)}
                    onHighlightLeg={onHoverLeg}
                    onAutoValidatedScenario={onValidateScenario}
                  />

                  <SmartRuleAlertWidget
                    scenario={activeScenario}
                    candles={candles}
                    parentRole={drillContext?.role || 'ROOT'}
                    parentWaveLabel={drillContext?.waveLabel || ''}
                    onApplyPattern={pattern => onPatternChange(pattern, activeScenario.id)}
                  />

                  <CollapsibleSection
                    title="رادار انطباق و اطمینان بازار"
                    meta={`${activeScenario.validityScore}%`}
                    icon={<ShieldCheck className="w-3.5 h-3.5" />}
                    defaultOpen={false}
                  >
                    <RulesEngineComplianceCard
                      scenario={activeScenario}
                      candles={candles}
                      parentRole={drillContext?.role || 'ROOT'}
                      parentWaveLabel={drillContext?.waveLabel || ''}
                      onApplyPattern={pattern => onPatternChange(pattern, activeScenario.id)}
                    />
                    <AnalysisConfidenceWidget
                      activeScenario={activeScenario}
                      scenarios={scenarios}
                    />
                  </CollapsibleSection>

                  {(is335Identified || isTriangleIdentified || isComplexIdentified) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isTriangleIdentified) setInspectorKind('TRIANGLE');
                        else if (isComplexIdentified) setInspectorKind('COMPLEX');
                        else setInspectorKind('FLAT');
                        setActiveTab('PATTERN_INSPECTOR');
                      }}
                      className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 text-right transition-colors ${
                        activeInvalidTriangle
                          ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/25 dark:hover:bg-rose-950/40 border-rose-300 dark:border-rose-500/45'
                          : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/80 dark:hover:bg-slate-900 border-indigo-300 dark:border-indigo-500/35'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isTriangleIdentified ? (
                          <Triangle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : isComplexIdentified ? (
                          <GitMerge className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                        ) : (
                          <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {isTriangleIdentified
                              ? 'بازرس تخصصی مثلث A-E'
                              : isComplexIdentified
                              ? 'بازرس الگوی ترکیبی W-X-Y'
                              : 'بازرس الگوی فلت ۳-۳-۵'}
                          </div>
                          <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate font-mono tabular-nums">
                            {isTriangleIdentified
                              ? `${liveTriangleValidation.isContracting ? 'مثلث انقباضی' : liveTriangleValidation.isExpanding ? 'مثلث انبساطی' : 'نامعتبر'} · ${liveTriangleValidation.report.positionSlotLabelFa}`
                              : isComplexIdentified
                              ? `${liveComplexValidation.report.patternSignature} · ${liveComplexValidation.report.xWaveCandleCount} کندل X`
                              : liveFlatFlag
                              ? `B/A: ${liveFlatFlag.bRetracePct}% · C/B: ${liveFlatFlag.cPctOfB}%`
                              : 'ساختار اصلاحی ۳-۳-۵'}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 shrink-0">
                        <span>باز کردن</span>
                        <ArrowUpLeft className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  )}
                </div>
              )}

              {copilotSubView === 'PIPELINE' && (
                <div className="space-y-2.5">
                  <TopDownPipelineAudit
                    candles={candles}
                    candlesByTf={candlesByTf}
                    scenario={activeScenario}
                    scenarios={scenarios}
                    marketType={marketType}
                    timeframe={activeTimeframe}
                    parentRole={drillContext?.role || 'ROOT'}
                    parentWaveLabel={drillContext?.waveLabel || ''}
                    onPromoteDegree={
                      onPromoteDegree ? () => onPromoteDegree(activeScenario.id) : undefined
                    }
                    onSelectTimeframe={onSelectTimeframe}
                  />

                  <CollapsibleSection
                    title="توضیح تحلیلی و پیشنهاد جایگزین"
                    icon={<Cpu className="w-3.5 h-3.5" />}
                    defaultOpen={true}
                  >
                    <ExplainabilityPanel
                      scenario={activeScenario}
                      onApplyAlternative={newPattern => onPatternChange(newPattern, activeScenario.id)}
                      onApplyExtendedAdjustment={() => {
                        setTargetsSubView('SESSION_18_19');
                        setActiveTab('ANGLE_TARGETS');
                      }}
                    />
                  </CollapsibleSection>
                </div>
              )}

              {copilotSubView === 'STRICT_VALIDATOR' && (
                <PatternValidator
                  scenario={activeScenario}
                  candles={candles}
                  parentRole={drillContext?.role || 'ROOT'}
                  parentWaveLabel={drillContext?.waveLabel || ''}
                  onApplyPattern={pattern => onPatternChange(pattern, activeScenario.id)}
                  onApplyVertices={verts => onUpdateVertices?.(verts, activeScenario.id)}
                  onValidationComplete={summary => onValidateScenario?.(activeScenario.id, summary)}
                  onHighlightLeg={onHoverLeg}
                  onUnlock={() => onToggleLock(activeScenario.id)}
                  variant="panel"
                />
              )}
            </div>
          );
        })()}

        {isPatternInspectorTab && (
          <div className="space-y-3">
            {/* Sub-Inspector Switcher (Flat 3-3-5 / Triangle A-E / Complex W-X-Y) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1 text-[11px]">
              <button
                type="button"
                data-testid="flat-pattern-inspector-tab"
                onClick={() => {
                  setInspectorKind('FLAT');
                  setActiveTab('PATTERN_INSPECTOR');
                }}
                className={`py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                  (activeTab === 'FLAT_ANALYSIS' || (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'FLAT'))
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
                  (activeTab === 'TRIANGLE_ANALYSIS' || (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'TRIANGLE'))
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
                  (activeTab === 'COMPLEX_ANALYSIS' || (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'COMPLEX'))
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                ترکیبی W-X-Y
              </button>
            </div>

            {(activeTab === 'FLAT_ANALYSIS' || (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'FLAT')) && (
              is335Identified ? (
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
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed"
                >
                  <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
                    <Layers className="w-4 h-4 shrink-0" />
                    <span>بازرس الگوی فلت (۳-۳-۵) در انتظار انتخاب سناریوی ۳-۳-۵</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    این ابزار زمانی فعال می‌شود که سناریوی انتخاب‌شده دارای ساختار ۳-۳-۵ یا یکی از الگوهای فلت باشد.
                  </p>
                </div>
              )
            )}

            {(activeTab === 'TRIANGLE_ANALYSIS' || (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'TRIANGLE')) && (
              <>
                {!isTriangleIdentified && (
                  <div
                    data-testid="triangle-inspector-inactive-notice"
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2 flex-wrap"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-emerald-700 dark:text-emerald-300">سناریوی فعلی مثلث نیست (شبیه‌ساز جلسه ۱۴ فعال است)</div>
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400">
                        می‌توانید قوانین جلسه ۱۴ (جایگاه ۴/B/۲، ساختار ۳-۳-۳-۳-۳ و برخورد خطوط) را در شبیه‌ساز زیر بررسی کنید.
                      </p>
                    </div>
                    {!activeScenario.isLocked && (
                      <button
                        type="button"
                        onClick={() => onPatternChange('TRIANGLE_CONVERGING', activeScenario.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 dark:bg-emerald-600/25 dark:hover:bg-emerald-600/40 border border-emerald-500/45 text-emerald-800 dark:text-emerald-100 text-[10.5px] font-bold whitespace-nowrap shrink-0"
                      >
                        تبدیل به مثلث انقباضی (مانع)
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

            {(activeTab === 'COMPLEX_ANALYSIS' || (activeTab === 'PATTERN_INSPECTOR' && inspectorKind === 'COMPLEX')) && (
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

        {activeTab === 'ANGLE_TARGETS' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-1 text-[10.5px]">
              <button
                type="button"
                onClick={() => setTargetsSubView('PRZ')}
                className={`min-h-[30px] py-1 px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  targetsSubView === 'PRZ'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                PRZ و TMV
              </button>
              <button
                type="button"
                onClick={() => setTargetsSubView('SESSION_18_19')}
                className={`min-h-[30px] py-1 px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  targetsSubView === 'SESSION_18_19'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                جلسات ۱۸–۱۹
              </button>
              <button
                type="button"
                onClick={() => setTargetsSubView('RADAR')}
                className={`min-h-[30px] py-1 px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  targetsSubView === 'RADAR'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                رادار زوایا
              </button>
              <button
                type="button"
                onClick={() => setTargetsSubView('CONFLUENCE')}
                className={`min-h-[30px] py-1 px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  targetsSubView === 'CONFLUENCE'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                تلاقی فیبو
              </button>
            </div>

            {targetsSubView === 'RADAR' ? (
              <AnglePenetrationWidget
                scenario={activeScenario}
                candles={candles}
                parentRole={drillContext?.role || 'ROOT'}
                parentWaveLabel={drillContext?.waveLabel || ''}
              />
            ) : targetsSubView === 'CONFLUENCE' ? (
              <ConfluenceZonesWidget
                scenario={activeScenario}
                candles={candles}
              />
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

        {activeTab === 'FRACTAL_TREE' && (
          <div className="space-y-3">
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
          </div>
        )}

        {activeTab === 'SCENARIOS' && (
          <div className="space-y-2.5">
            {drillContext && (
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/40 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white min-w-0">
                    <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">زیرموج‌های {drillContext.waveLabel}</span>
                  </div>
                  <span className="font-mono text-[10.5px] text-cyan-700 dark:text-cyan-300 shrink-0">
                    {drillContext.parentTimeframe} ← {drillContext.targetTimeframe}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-700 dark:text-slate-300">
                  <span>
                    <strong className={drillContext.role === 'MOTIVE' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>
                      {drillContext.role === 'MOTIVE' ? 'اصلی (۵ موجی)' : 'اصلاحی (۳ موجی)'}
                    </strong>
                    {' · '}
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{drillContext.candleCount} کندل</span>
                  </span>
                  {onExitDrill && (
                    <button
                      type="button"
                      onClick={onExitDrill}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-medium shrink-0"
                    >
                      <CornerDownLeft className="w-3 h-3" />
                      <span>بازگشت</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Collapsible Export & Health Monitor Bar (keeps Pinned Scenarios at the very top) */}
            {scenarios.length > 0 && (() => {
              const hasAnyHealthFlag = scenarios.some(sc => {
                const invTri = isInvalidTriangle(sc, candles, {
                  parentRole: drillContext?.role,
                  parentWaveLabel: drillContext?.waveLabel || sc.parentLegLabel
                });
                return scenarioPhaseWarningsById[sc.id] || isExcludedFlat(sc, candles) || invTri;
              });
              return (
                <CollapsibleSection
                  testId="sleek-sidebar-scenario-list"
                  title="پایش سلامت و خروجی JSON"
                  meta={hasAnyHealthFlag ? 'دارای هشدار' : `${scenarios.length} سناریو`}
                  defaultOpen={hasAnyHealthFlag}
                  headerAction={
                    <button
                      type="button"
                      data-testid="sidebar-scenarios-export-btn"
                      onClick={handleExportScenarios}
                      title="دریافت فایل JSON از سناریوهای تاییدشده"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-600/15 hover:bg-indigo-600/25 dark:bg-indigo-600/25 dark:hover:bg-indigo-600/40 border border-indigo-400 dark:border-indigo-500/45 text-indigo-800 dark:text-indigo-100 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3 h-3 shrink-0" />
                      <span>خروجی JSON</span>
                    </button>
                  }
                >
                  {!hasAnyHealthFlag ? (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      تمامی سناریوها از نظر فاز بازار و مثلث‌های غیرمجاز بدون هشدار بحرانی هستند.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {scenarios.map(sc => {
                        const hasPhaseWarn = scenarioPhaseWarningsById[sc.id];
                        const runningExcluded = isExcludedFlat(sc, candles);
                        const invalidTriangle = isInvalidTriangle(sc, candles, {
                          parentRole: drillContext?.role,
                          parentWaveLabel: drillContext?.waveLabel || sc.parentLegLabel
                        });
                        const triCheck =
                          sc.patternType === 'TRIANGLE_CONVERGING' ||
                          sc.patternType === 'TRIANGLE_EXPANDING' ||
                          invalidTriangle
                            ? RulesEngine.TrianglePatternValidator(
                                sc,
                                candles,
                                undefined,
                                drillContext?.role || 'ROOT',
                                drillContext?.waveLabel || sc.parentLegLabel || ''
                              )
                            : null;
                        const flaggedForRemoval = runningExcluded || invalidTriangle;
                        if (!hasPhaseWarn && !flaggedForRemoval) return null;

                        return (
                          <div
                            key={`flag-${sc.id}`}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/20 text-[10.5px]"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectScenario(sc.id)}
                              className="flex items-center flex-wrap gap-1.5 min-w-0 flex-1 text-right text-slate-800 dark:text-slate-200"
                            >
                              <span className="truncate font-semibold max-w-full">{sc.name}</span>
                              {hasPhaseWarn && (
                                <span
                                  data-testid="sidebar-scenario-market-phase-warning"
                                  title={FLAT_MARKET_PHASE_TOOLTIP}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 dark:bg-rose-500/20 border border-rose-400 dark:border-rose-500/50 text-rose-800 dark:text-rose-200 text-[9.5px] font-bold shrink-0 whitespace-nowrap"
                                >
                                  <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                                  <span>فلت انتهای بازار</span>
                                </span>
                              )}
                              {runningExcluded && (
                                <span
                                  title="فلت فرار (Running) طبق جلسه ۱۳ حذف شده و پیشنهاد می‌شود پاک شود."
                                  className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[9px] font-bold shrink-0 whitespace-nowrap"
                                >
                                  فلت فرار حذف‌شده
                                </span>
                              )}
                              {invalidTriangle && (
                                <span
                                  data-testid="sidebar-invalid-triangle-badge"
                                  title={
                                    triCheck?.invalidTriangleReasonFa ||
                                    'مثلث نامعتبر: الگوی مثلث در موج ۱، ۳ یا ۵ مجاز نیست یا ساختار درونی ۳-۳-۳-۳-۳ ندارد.'
                                  }
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[9px] font-bold shrink-0 whitespace-nowrap"
                                >
                                  <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                                  <span>مثلث نامعتبر</span>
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
                                title={
                                  runningExcluded
                                    ? 'حذف سناریوی فلت فرار حذف‌شده برای تمیز ماندن درخت'
                                    : 'حذف سناریوی مثلث نامعتبر (موج ۱/۳/۵ یا غیر ۳-۳-۳-۳-۳)'
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 dark:bg-rose-500/20 dark:hover:bg-rose-500/35 border border-rose-400 dark:border-rose-500/45 text-rose-700 dark:text-rose-200 text-[9.5px] font-bold transition-colors whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                                <span>حذف</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CollapsibleSection>
              );
            })()}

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

        {activeTab === 'TF_BOUNDARY' && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong>موتور تشخیص تایم‌فریم معتبر:</strong> ارزیابی خودکار نویز، کفایت داده و تعداد کندل‌ها جهت تشخیص بالاترین و پایین‌ترین تایم‌فریم قابل موج‌شماری.
            </div>

            <TfBoundaryReport
              report={boundaryReport}
              activeTimeframe={activeTimeframe}
              onSelectTimeframe={onSelectTimeframe}
            />
          </div>
        )}

        {activeTab === 'SDD_CODE' && (
          <div className="space-y-4">
            <SddAndCodeViewer />
          </div>
        )}
      </div>

      {/* Footer Info Bar */}
      <div className="bg-slate-100 dark:bg-[#0c1322] border-t border-slate-200 dark:border-slate-800/80 px-4 py-2 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          قوانین بنیادین الیوت بهاری
        </span>
        <span className="font-mono text-slate-500 dark:text-slate-400">موتور قطعی الیوت</span>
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

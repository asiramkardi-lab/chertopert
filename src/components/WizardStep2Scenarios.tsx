/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Wizard Step 2: Macro Scenario Discovery in Confirmed Highest Timeframe,
 * Multi-Color Chart Overlays, Full Interactive Editing, Rule Review & Keep/Discard Curation.
 */

import React, { useState, useEffect } from 'react';
import {
  Candle,
  WaveScenario,
  PatternFamily,
  WaveVertex,
  ScenarioCategory,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS
} from '../types/elliott';
import { RulesEngine, ValidationSummary, PATTERN_LABELS_FA, getScenarioCategory } from '../engine/rulesEngine';
import { adaptVerticesForPatternTransition } from '../engine/patternDrawingTools';
import {
  auditScenariosForInvalidity,
  getCategoryFilterLabelFa
} from '../engine/scenarioBatchUtils';
import { ScenarioToolbarAndTriage } from './ScenarioToolbarAndTriage';
import { ChartInteractionMode } from './ChartStudio';
import { RuleDiagnosticsPanel } from './RuleDiagnosticsPanel';
import { PatternValidator } from './PatternValidator';
import { BahariSession1819Panel } from './BahariSession1819Panel';
import { WaveConfirmationReportModal } from './WaveConfirmationReportModal';
import { ScenarioDashboardPanel } from './ScenarioDashboardPanel';
import { InlineConfirmationReportPanel } from './InlineConfirmationReportPanel';
import { CollapsibleSection } from './CollapsibleSection';
import { RealtimeScenarioAuditDeck } from './RealtimeScenarioAuditDeck';
import { ScenarioVertexListEditor } from './ScenarioVertexListEditor';
import {
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PenTool,
  Plus,
  RefreshCw,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Check,
  X,
  ShieldCheck,
  ClipboardCheck,
  Pin,
  Search,
  Copy,
  Pencil,
  Lock,
  Unlock,
  TrendingUp,
  TrendingDown,
  Layers
} from 'lucide-react';

const WIZARD2_LAYER_ITEMS: Array<{ key: keyof ScenarioChartOverlayFlags; label: string }> = [
  { key: 'prz', label: 'PRZ' },
  { key: 'tmv', label: 'TMV' },
  { key: 'fibLayers', label: 'فیبو' },
  { key: 'fibTimeZones', label: 'زمان فیبو' },
  { key: 'targets', label: 'اهداف' },
  { key: 'expectedPath', label: 'مسیر' },
  { key: 'patternGuides', label: 'الگو' },
  { key: 'subwaves', label: 'زیر امواج' }
];

interface WizardStep2ScenariosProps {
  highestTF: string;
  scenarios: WaveScenario[];
  activeScenarioId: string;
  overlayScenarioIds: string[];
  onSelectScenario: (id: string) => void;
  onToggleOverlay: (id: string) => void;
  onToggleKeepForTree: (id: string) => void;
  onToggleDiscard: (id: string) => void;
  onTogglePin?: (id: string) => void;
  onToggleLock?: (id: string) => void;
  onRenameScenario?: (id: string, newName: string) => void;
  onDuplicateScenario?: (id: string) => void;
  onDeleteScenario?: (id: string) => void;
  onDeleteBatchScenarios?: (ids: string[]) => void;
  onValidateBatchScenarios?: (items: Array<{ id: string; summary: ValidationSummary }>) => void;
  onRegenerateScenarios?: (
    category: 'ALL' | ScenarioCategory,
    options?: { replaceOnlyIds?: string[]; preferValidCandidates?: boolean }
  ) => void;
  onCreateCustomScenario?: (pattern: PatternFamily, customName?: string) => void;
  onPatternChange: (newPattern: PatternFamily, targetScenarioId?: string) => void;
  onApplySuggestedAlternative: (newPattern: PatternFamily, targetScenarioId?: string) => void;
  onUpdateVertices: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  interactionMode: ChartInteractionMode;
  onChangeInteractionMode: (mode: ChartInteractionMode) => void;
  onCreateScratchScenario: () => void;
  onBackToStep1: () => void;
  onProceedToStep3: () => void;
  onValidateScenario?: (id: string, summary: ValidationSummary) => void;
  onHoverScenario?: (id: string | null) => void;
  stepTitle?: string;
  proceedLabel?: string;
  candles?: Candle[];
  scenarioOverlayFlags?: ScenarioChartOverlayFlags;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  openAuditNonce?: number;
  onActiveTabChange?: (tab: 'DASHBOARD' | 'LIST' | 'CONFIRMATION' | 'EDIT_VERTICES') => void;
}

export const WizardStep2Scenarios: React.FC<WizardStep2ScenariosProps> = ({
  highestTF,
  scenarios,
  activeScenarioId,
  overlayScenarioIds,
  onSelectScenario,
  onToggleOverlay,
  onToggleKeepForTree,
  onToggleDiscard,
  onTogglePin,
  onToggleLock,
  onRenameScenario,
  onDuplicateScenario,
  onDeleteScenario,
  onDeleteBatchScenarios,
  onValidateBatchScenarios,
  onRegenerateScenarios,
  onCreateCustomScenario,
  onPatternChange,
  onApplySuggestedAlternative,
  onUpdateVertices,
  interactionMode,
  onChangeInteractionMode,
  onCreateScratchScenario,
  onBackToStep1,
  onProceedToStep3,
  onValidateScenario,
  onHoverScenario,
  stepTitle,
  proceedLabel,
  candles = [],
  scenarioOverlayFlags = DEFAULT_SCENARIO_OVERLAY_FLAGS,
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  openAuditNonce = 0,
  onActiveTabChange
}) => {
  const [innerTab, setInnerTab] = useState<'DASHBOARD' | 'LIST' | 'CONFIRMATION' | 'EDIT_VERTICES'>('LIST');
  const [isPatternAuditOpen, setIsPatternAuditOpen] = useState<boolean>(true);
  useEffect(() => {
    if (openAuditNonce > 0) {
      setInnerTab('CONFIRMATION');
      setIsPatternAuditOpen(true);
    }
  }, [openAuditNonce]);
  useEffect(() => {
    onActiveTabChange?.(innerTab);
  }, [innerTab, onActiveTabChange]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCreateDrawer, setShowCreateDrawer] = useState<boolean>(false);
  const [newScenarioName, setNewScenarioName] = useState<string>('');
  const [newScenarioPattern, setNewScenarioPattern] = useState<PatternFamily>('IDEAL_CYCLE');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState<boolean>(false);
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);
  const [showSmartTriage, setShowSmartTriage] = useState<boolean>(false);
  const [triageScope, setTriageScope] = useState<'ALL' | ScenarioCategory>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ScenarioCategory>('ALL');
  const [onlyValidFilter, setOnlyValidFilter] = useState<boolean>(false);
  const [onlyPinnedFilter, setOnlyPinnedFilter] = useState<boolean>(false);
  const [validationReportsById, setValidationReportsById] = useState<Record<string, ValidationSummary>>({});
  const [reportScenarioId, setReportScenarioId] = useState<string | null>(null);
  const [expandedLayersById, setExpandedLayersById] = useState<Record<string, boolean>>({});
  const activeScenario = scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  const reportScenario = reportScenarioId
    ? scenarios.find(s => s.id === reportScenarioId) || activeScenario
    : null;

  const auditReport = React.useMemo(
    () =>
      auditScenariosForInvalidity(scenarios, candles, {
        parentRole: 'ROOT',
        parentWaveLabel: ''
      }),
    [scenarios, candles]
  );

  const invalidScenarioIdSet = React.useMemo(
    () => new Set(auditReport.invalidIdsByCategory.ALL),
    [auditReport]
  );

  const categoryCounts = React.useMemo(() => {
    const counts: Record<'ALL' | ScenarioCategory, number> = {
      ALL: scenarios.length,
      MOTIVE: 0,
      CORRECTIVE: 0,
      SEQUENTIAL: 0
    };
    for (const sc of scenarios) {
      counts[getScenarioCategory(sc)] += 1;
    }
    return counts;
  }, [scenarios]);

  const pinnedCount = React.useMemo(
    () => scenarios.filter(sc => Boolean(sc.isPinned)).length,
    [scenarios]
  );

  const filteredScenarios = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scenarios.filter(sc => {
      if (categoryFilter !== 'ALL' && getScenarioCategory(sc) !== categoryFilter) return false;
      if (onlyPinnedFilter && !sc.isPinned) return false;
      if (onlyValidFilter && invalidScenarioIdSet.has(sc.id)) return false;
      if (q) {
        const patternLabel = (PATTERN_LABELS_FA[sc.patternType] || sc.patternType).toLowerCase();
        const haystack = `${sc.name} ${patternLabel} ${sc.patternType} ${sc.currentWave}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0));
  }, [scenarios, categoryFilter, onlyPinnedFilter, onlyValidFilter, invalidScenarioIdSet, searchQuery]);

  useEffect(() => {
    const validIds = new Set(scenarios.map(s => s.id));
    setValidationReportsById(prev => {
      const entries = Object.entries(prev).filter(([id]) => validIds.has(id));
      if (entries.length === Object.keys(prev).length) return prev;
      return Object.fromEntries(entries);
    });
  }, [scenarios]);

  useEffect(() => {
    setConfirmBatchDelete(false);
  }, [categoryFilter, onlyPinnedFilter, onlyValidFilter, searchQuery]);

  const activeCategoryLabel = getCategoryFilterLabelFa(categoryFilter);

  const handleValidateScenario = (sc: WaveScenario) => {
    const summary = RulesEngine.validateStructure(sc.patternType, sc.vertices, sc.direction, 'ROOT', '', candles);
    setValidationReportsById(prev => ({ ...prev, [sc.id]: summary }));
    if (onValidateScenario) {
      onValidateScenario(sc.id, summary);
    }
  };

  const handleValidateActive = () => {
    if (activeScenario) handleValidateScenario(activeScenario);
  };

  const handleBatchValidateCategory = () => {
    if (filteredScenarios.length === 0) return;
    const reportsUpdate: Record<string, ValidationSummary> = {};
    const items: Array<{ id: string; summary: ValidationSummary }> = [];
    let validCount = 0;

    for (const sc of filteredScenarios) {
      const summary = RulesEngine.validateStructure(sc.patternType, sc.vertices, sc.direction, 'ROOT', '', candles);
      reportsUpdate[sc.id] = summary;
      items.push({ id: sc.id, summary });
      const hardOk = summary.isValid && summary.rules.filter(r => r.type === 'HARD' && !r.passed).length === 0;
      if (hardOk) validCount += 1;
    }

    setValidationReportsById(prev => ({ ...prev, ...reportsUpdate }));
    if (onValidateBatchScenarios) {
      onValidateBatchScenarios(items);
    } else if (onValidateScenario) {
      items.forEach(item => onValidateScenario(item.id, item.summary));
    }
    setConfirmBatchDelete(false);
    setBatchFeedback(
      `بررسی ${filteredScenarios.length} سناریوی دسته «${activeCategoryLabel}»: ${validCount} معتبر · ${filteredScenarios.length - validCount} دارای خطا`
    );
  };

  const handleBatchRegenerateCategory = () => {
    if (!onRegenerateScenarios) return;
    setConfirmBatchDelete(false);
    onRegenerateScenarios(categoryFilter);
    setBatchFeedback(`سناریوهای دسته «${activeCategoryLabel}» بازسازی شدند.`);
  };

  const handleConfirmBatchDelete = () => {
    const ids = filteredScenarios.map(s => s.id);
    if (ids.length === 0) {
      setConfirmBatchDelete(false);
      return;
    }
    if (onDeleteBatchScenarios) {
      onDeleteBatchScenarios(ids);
    } else if (onDeleteScenario) {
      ids.forEach(id => onDeleteScenario(id));
    }
    setConfirmBatchDelete(false);
    setBatchFeedback(`${ids.length} سناریو از دسته «${activeCategoryLabel}» حذف شد.`);
  };

  const handleDeleteInvalidInScope = (scope: 'ALL' | ScenarioCategory, ids: string[]) => {
    if (ids.length === 0) return;
    if (onDeleteBatchScenarios) {
      onDeleteBatchScenarios(ids);
    } else if (onDeleteScenario) {
      ids.forEach(id => onDeleteScenario(id));
    }
    setConfirmBatchDelete(false);
    setBatchFeedback(
      `${ids.length} سناریوی نامعتبر از دسته «${getCategoryFilterLabelFa(scope)}» حذف شد.`
    );
  };

  const handleRegenerateInvalidInScope = (scope: 'ALL' | ScenarioCategory, ids: string[]) => {
    if (!onRegenerateScenarios || ids.length === 0) return;
    setConfirmBatchDelete(false);
    onRegenerateScenarios(scope, {
      replaceOnlyIds: ids,
      preferValidCandidates: true
    });
    setBatchFeedback(
      `${ids.length} سناریوی نامعتبر در دسته «${getCategoryFilterLabelFa(scope)}» با الگوریتم فعلی بازسازی شد.`
    );
  };

  const keptScenarios = scenarios.filter(s => s.isSelectedForTree && !s.isDiscarded);
  const failedHardRules = activeScenario?.rulesResults.filter(r => r.type === 'HARD' && !r.passed) || [];
  const solvableAlt = failedHardRules.find(
    r => r.canBeSolvedByAlternate && r.canBeSolvedByAlternate !== activeScenario?.patternType
  )?.canBeSolvedByAlternate;

  const renderValidationBanner = () => {
    if (!activeScenario) return null;
    const summary = validationReportsById[activeScenario.id];
    if (!summary) return null;
    return (
      <RuleDiagnosticsPanel
        scenario={activeScenario}
        summary={summary}
        candles={candles}
        onApplyPattern={pattern => {
          onApplySuggestedAlternative(pattern, activeScenario.id);
          const updated = RulesEngine.validateStructure(
            pattern,
            activeScenario.vertices,
            activeScenario.direction,
            'ROOT',
            '',
            candles
          );
          setValidationReportsById(prev => ({ ...prev, [activeScenario.id]: updated }));
        }}
        onApplyVertices={verts => {
          onUpdateVertices(verts, activeScenario.id);
          setValidationReportsById(prev => {
            const pat = prev[activeScenario.id]?.patternType ?? activeScenario.patternType;
            const updated = RulesEngine.validateStructure(
              pat,
              verts,
              activeScenario.direction,
              'ROOT',
              '',
              candles
            );
            return { ...prev, [activeScenario.id]: updated };
          });
        }}
        onRevalidate={() => handleValidateScenario(activeScenario)}
        onClose={() =>
          setValidationReportsById(prev => {
            const next = { ...prev };
            delete next[activeScenario.id];
            return next;
          })
        }
        variant="inline"
      />
    );
  };

  return (
    <div className="flex flex-col h-full bg-transparent">
      {/* Slim Top Header & 4-Tab Bar */}
      <div className="px-3 pt-2 pb-1.5 border-b border-[color:var(--dock-panel-border,rgba(203,213,225,0.9))] dark:border-[color:var(--dock-panel-border,rgba(30,41,59,0.9))] space-y-1.5 shrink-0 bg-slate-50/90 dark:bg-[var(--dock-panel-chrome,#090f1d)]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
            {stepTitle || `مرحله ۳: سناریوهای کلان (${highestTF})`}
          </h2>
          <span className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0 font-semibold">
            {keptScenarios.length} منتخب
          </span>
        </div>

        {/* Smart 4-Tab Navigation inside Step 2 */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 text-[10.5px]">
          <button
            type="button"
            data-testid="wizard2-tab-dashboard"
            onClick={() => setInnerTab('DASHBOARD')}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'DASHBOARD'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            داشبورد
          </button>
          <button
            type="button"
            data-testid="wizard2-tab-list"
            onClick={() => setInnerTab('LIST')}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'LIST'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            سناریوها ({scenarios.length})
          </button>
          <button
            type="button"
            data-testid="wizard2-tab-confirmation"
            onClick={() => {
              setInnerTab('CONFIRMATION');
              setIsPatternAuditOpen(true);
              onHoverScenario?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'CONFIRMATION'
                ? 'bg-indigo-600 text-white shadow-sm'
                : failedHardRules.length > 0
                ? 'text-rose-700 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            ممیزی ({failedHardRules.length > 0 ? `${failedHardRules.length} خطا` : `${activeScenario?.validityScore ?? 100}%`})
          </button>
          <button
            type="button"
            data-testid="wizard2-tab-edit"
            onClick={() => {
              setInnerTab('EDIT_VERTICES');
              onHoverScenario?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'EDIT_VERTICES'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            نقاط ({activeScenario?.vertices.length || 0})
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-3.5 space-y-2.5 min-w-0">
        {innerTab === 'DASHBOARD' && (
          <ScenarioDashboardPanel
            scenarios={scenarios}
            activeScenarioId={activeScenario?.id || ''}
            onSelectScenario={onSelectScenario}
            onTogglePin={onTogglePin}
            overlayScenarioIds={overlayScenarioIds}
            onToggleOverlay={onToggleOverlay}
            onHoverScenario={onHoverScenario}
            onOpenConfirmationReport={id => setReportScenarioId(id)}
            candles={candles}
            parentRole="ROOT"
            timeframe={highestTF}
            overlayFlagsByScenarioId={overlayFlagsByScenarioId}
            onToggleScenarioOverlay={onToggleScenarioOverlay}
            onResetScenarioOverlays={onResetScenarioOverlays}
          />
        )}

        {innerTab === 'LIST' && (
          <>
            {/* Scenario Action Toolbar + Search */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    data-testid="wizard2-scenario-search"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="جستجوی سناریو یا الگو..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg pr-8 pl-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="پاک کردن جستجو"
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="wizard2-add-scenario-btn"
                  onClick={() => setShowCreateDrawer(prev => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    showCreateDrawer
                      ? 'bg-indigo-500 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>افزودن</span>
                </button>
              </div>

              {showCreateDrawer && (
                <div className="p-2.5 rounded-xl bg-[#0d162a] border border-indigo-500/45 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-white">ایجاد سناریوی کلان جدید</span>
                    <button
                      type="button"
                      onClick={() => setShowCreateDrawer(false)}
                      className="text-slate-400 hover:text-white p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={newScenarioName}
                      onChange={e => setNewScenarioName(e.target.value)}
                      placeholder="نام دلخواه (اختیاری)"
                      className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                    <select
                      value={newScenarioPattern}
                      onChange={e => setNewScenarioPattern(e.target.value as PatternFamily)}
                      className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                    >
                      {(Object.keys(PATTERN_LABELS_FA) as PatternFamily[]).map(pf => (
                        <option key={pf} value={pf}>
                          {PATTERN_LABELS_FA[pf]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {onCreateCustomScenario && (
                      <button
                        type="button"
                        onClick={() => {
                          onCreateCustomScenario(
                            newScenarioPattern,
                            newScenarioName.trim() ||
                              PATTERN_LABELS_FA[newScenarioPattern].split('(')[0].trim()
                          );
                          setNewScenarioName('');
                          setShowCreateDrawer(false);
                        }}
                        className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10.5px] font-bold whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        <span>با الگو</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onCreateScratchScenario();
                        setShowCreateDrawer(false);
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/45 text-cyan-200 text-[10.5px] font-semibold whitespace-nowrap"
                    >
                      <PenTool className="w-3 h-3" />
                      <span>رسم آزاد</span>
                    </button>
                    {onDuplicateScenario && activeScenario && (
                      <button
                        type="button"
                        onClick={() => {
                          onDuplicateScenario(activeScenario.id);
                          setShowCreateDrawer(false);
                        }}
                        className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10.5px] font-semibold whitespace-nowrap"
                      >
                        <Copy className="w-3 h-3" />
                        <span>کپی فعال</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <ScenarioToolbarAndTriage
                testIdPrefix="wizard2"
                filteredCount={filteredScenarios.length}
                totalCount={scenarios.length}
                activeScenarioId={activeScenario?.id}
                categoryFilter={categoryFilter}
                onChangeCategoryFilter={cat => {
                  setCategoryFilter(cat);
                  setTriageScope(cat);
                }}
                categoryCounts={categoryCounts}
                onlyPinnedFilter={onlyPinnedFilter}
                onToggleOnlyPinned={onTogglePin ? () => setOnlyPinnedFilter(v => !v) : undefined}
                pinnedCount={pinnedCount}
                onlyValidFilter={onlyValidFilter}
                onToggleOnlyValid={() => setOnlyValidFilter(v => !v)}
                hasActiveFilters={Boolean(
                  searchQuery || onlyPinnedFilter || onlyValidFilter || categoryFilter !== 'ALL'
                )}
                onResetFilters={() => {
                  setSearchQuery('');
                  setCategoryFilter('ALL');
                  setTriageScope('ALL');
                  setOnlyPinnedFilter(false);
                  setOnlyValidFilter(false);
                }}
                auditReport={auditReport}
                showSmartTriage={showSmartTriage}
                onToggleSmartTriage={() => {
                  setShowSmartTriage(prev => {
                    const next = !prev;
                    if (next) setTriageScope(categoryFilter);
                    return next;
                  });
                }}
                triageScope={triageScope}
                onChangeTriageScope={setTriageScope}
                onSelectScenario={onSelectScenario}
                onApplySuggestedPattern={(pattern, id) => {
                  onApplySuggestedAlternative(pattern, id);
                  const target = scenarios.find(s => s.id === id);
                  if (target) {
                    const updated = RulesEngine.validateStructure(
                      pattern,
                      target.vertices,
                      target.direction,
                      'ROOT',
                      '',
                      candles
                    );
                    setValidationReportsById(prev => ({ ...prev, [id]: updated }));
                    onValidateScenario?.(id, updated);
                  }
                }}
                onDeleteSingleScenario={onDeleteScenario}
                onBatchValidateCategory={handleBatchValidateCategory}
                onBatchRegenerateCategory={
                  onRegenerateScenarios ? handleBatchRegenerateCategory : undefined
                }
                confirmBatchDelete={confirmBatchDelete}
                onToggleConfirmBatchDelete={() => setConfirmBatchDelete(prev => !prev)}
                onConfirmBatchDelete={handleConfirmBatchDelete}
                onCancelBatchDelete={() => setConfirmBatchDelete(false)}
                onDeleteInvalidInScope={handleDeleteInvalidInScope}
                onRegenerateInvalidInScope={
                  onRegenerateScenarios ? handleRegenerateInvalidInScope : undefined
                }
                batchFeedback={batchFeedback}
                onDismissFeedback={() => setBatchFeedback(null)}
              />
            </div>

            {/* Candidate Scenario Cards (Single-Elevation, Pinned First, Full CRUD) */}
            <div
              className="space-y-2"
              onMouseLeave={() => onHoverScenario?.(null)}
            >
              {filteredScenarios.length === 0 && (
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 text-center space-y-2.5">
                  <div className="text-xs text-slate-400">
                    سناریویی در دسته «{activeCategoryLabel}» یافت نشد.
                  </div>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    {onRegenerateScenarios && (
                      <button
                        type="button"
                        onClick={handleBatchRegenerateCategory}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/45 text-cyan-200 text-xs font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>ایجاد مجدد سناریوها</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onCreateScratchScenario}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>ترسیم سناریوی جدید</span>
                    </button>
                  </div>
                </div>
              )}
              {filteredScenarios.map((sc, scIdx) => {
                const isActive = sc.id === activeScenario?.id;
                const isOverlay = overlayScenarioIds.includes(sc.id);
                const hardFails = sc.rulesResults.filter(r => r.type === 'HARD' && !r.passed).length;
                const scSummary = validationReportsById[sc.id];
                const scValidatedValid = scSummary
                  ? scSummary.isValid && scSummary.rules.filter(r => r.type === 'HARD' && !r.passed).length === 0
                  : null;
                const isFirstUnpinnedAfterPinned =
                  !onlyPinnedFilter &&
                  pinnedCount > 0 &&
                  !sc.isPinned &&
                  scIdx > 0 &&
                  Boolean(filteredScenarios[scIdx - 1]?.isPinned);
                const patternShort = (PATTERN_LABELS_FA[sc.patternType] || sc.patternType).split('(')[0].trim();

                return (
                  <div key={sc.id} className="space-y-2">
                    {isFirstUnpinnedAfterPinned && (
                      <div className="flex items-center gap-2 text-[10px] text-slate-500">
                        <span className="h-px flex-1 bg-slate-800/80" />
                        <span>سایر سناریوها</span>
                        <span className="h-px flex-1 bg-slate-800/80" />
                      </div>
                    )}
                    <div
                      data-testid={`wizard2-scenario-card-${sc.id}`}
                      onClick={() => onSelectScenario(sc.id)}
                      onMouseEnter={() => onHoverScenario?.(sc.id)}
                      onMouseLeave={() => onHoverScenario?.(null)}
                      style={{ '--fei-enter-delay': `${Math.min(scIdx, 10) * 32}ms` } as React.CSSProperties}
                      className={`fei-scenario-enter p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                        sc.isDiscarded
                          ? 'bg-slate-950/60 border-slate-900 opacity-50'
                          : isActive
                          ? 'bg-[#101a32] border-cyan-500/60'
                          : sc.isPinned
                          ? 'bg-[#0c1426] border-amber-500/35 hover:border-amber-400/60'
                          : 'bg-slate-950/70 border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1"
                            style={{ backgroundColor: sc.color }}
                          />
                          <div className="min-w-0 flex-1">
                            {renamingId === sc.id ? (
                              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                <input
                                  type="text"
                                  autoFocus
                                  value={renameDraft}
                                  onChange={e => setRenameDraft(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && renameDraft.trim() && onRenameScenario) {
                                      onRenameScenario(sc.id, renameDraft);
                                      setRenamingId(null);
                                    }
                                    if (e.key === 'Escape') setRenamingId(null);
                                  }}
                                  className="flex-1 min-w-0 bg-slate-900 border border-cyan-500/60 rounded px-2 py-0.5 text-xs text-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (renameDraft.trim() && onRenameScenario) {
                                      onRenameScenario(sc.id, renameDraft);
                                    }
                                    setRenamingId(null);
                                  }}
                                  className="p-1 rounded bg-emerald-600/25 text-emerald-300"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRenamingId(null)}
                                  className="p-1 rounded bg-slate-800 text-slate-400"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h4 className="text-xs font-bold text-white leading-snug truncate">
                                  {sc.name}
                                </h4>
                                {sc.direction === 'BULLISH' ? (
                                  <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
                                ) : (
                                  <TrendingDown className="w-3 h-3 text-rose-400 shrink-0" />
                                )}
                                {scValidatedValid !== null && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 text-[10px] font-bold shrink-0 ${
                                      scValidatedValid ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {scValidatedValid ? (
                                      <CheckCircle2 className="w-3 h-3" />
                                    ) : (
                                      <XCircle className="w-3 h-3" />
                                    )}
                                    <span>{scValidatedValid ? 'معتبر' : 'خطا'}</span>
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 mt-0.5 flex-wrap">
                              <span className="text-slate-300">{patternShort}</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span
                                data-testid={`wizard2-validity-badge-${sc.id}`}
                                className={`fei-validity-badge text-[10px] ${
                                  hardFails > 0
                                    ? 'fei-validity-badge-invalid'
                                    : sc.validityScore >= 75
                                    ? 'fei-validity-badge-valid'
                                    : 'fei-validity-badge-warn'
                                }`}
                              >
                                {hardFails > 0 ? (
                                  <XCircle className="w-3 h-3 shrink-0" />
                                ) : sc.validityScore >= 75 ? (
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                )}
                                <span>اعتبار {sc.validityScore}%</span>
                              </span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="font-mono tabular-nums">{sc.vertices.length} نقطه</span>
                              {sc.isPartial && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-amber-300">ناقص</span>
                                </>
                              )}
                              {sc.source === 'MANUAL_DRAW' && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-emerald-400">دستی</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                          {onTogglePin && (
                            <button
                              type="button"
                              data-testid={`wizard2-pin-${sc.id}`}
                              onClick={() => onTogglePin(sc.id)}
                              title={sc.isPinned ? 'برداشتن پین از بالای لیست' : 'پین کردن در بالای لیست'}
                              className={`p-1.5 rounded-lg border transition-colors ${
                                sc.isPinned
                                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-amber-300'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onToggleOverlay(sc.id)}
                            title={isOverlay ? 'مخفی کردن روی چارت' : 'نمایش هم‌زمان با رنگ اختصاصی'}
                            className={`p-1.5 rounded-lg border shrink-0 ${
                              isOverlay || isActive
                                ? 'bg-slate-800 border-slate-600 text-cyan-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {isOverlay || isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>

                          {onToggleLock && (
                            <button
                              type="button"
                              onClick={() => onToggleLock(sc.id)}
                              title={sc.isLocked ? 'باز کردن قفل' : 'قفل کردن'}
                              className={`p-1.5 rounded-lg border transition-colors ${
                                sc.isLocked
                                  ? 'bg-amber-500/20 border-amber-500/45 text-amber-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {sc.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Structured Action Toolbar */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[10.5px] gap-1.5 flex-wrap" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleValidateScenario(sc)}
                            title="تأیید و ارزیابی مجزای این سناریو"
                            className={`flex items-center gap-1 px-2 py-1 rounded-md border font-semibold transition-colors ${
                              scValidatedValid === true
                                ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-200'
                                : scValidatedValid === false
                                ? 'bg-rose-600/20 border-rose-500/50 text-rose-200'
                                : 'bg-slate-900 hover:bg-emerald-600/20 border-slate-800 text-emerald-300'
                            }`}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>تأیید</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`wizard2-scenario-report-${sc.id}`}
                            onClick={() => setReportScenarioId(sc.id)}
                            title="گزارش جامع تأییدیه امواج"
                            className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-800 hover:border-cyan-500/45 bg-slate-900 text-cyan-200 font-semibold transition-colors whitespace-nowrap"
                          >
                            <ClipboardCheck className="w-3 h-3" />
                            <span>گزارش</span>
                          </button>

                          {onToggleScenarioOverlay && (() => {
                            const scFlags = overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                            const activeLayerCount = WIZARD2_LAYER_ITEMS.filter(item => scFlags[item.key]).length;
                            const isLayersOpen = Boolean(expandedLayersById[sc.id]);
                            return (
                              <button
                                type="button"
                                data-testid={`wizard2-layers-toggle-${sc.id}`}
                                onClick={() =>
                                  setExpandedLayersById(prev => ({ ...prev, [sc.id]: !prev[sc.id] }))
                                }
                                title="لایه‌های تحلیلی این سناریو"
                                className={`flex items-center gap-1 px-2 py-1 rounded-md border font-semibold transition-colors whitespace-nowrap ${
                                  isLayersOpen || activeLayerCount > 0
                                    ? 'bg-indigo-600/20 border-indigo-500/50 text-cyan-200'
                                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                                }`}
                              >
                                <Layers className="w-3 h-3" />
                                <span>{activeLayerCount > 0 ? `لایه‌ها (${activeLayerCount})` : 'لایه‌ها'}</span>
                              </button>
                            );
                          })()}

                          <button
                            type="button"
                            onClick={() => onToggleKeepForTree(sc.id)}
                            className={`flex items-center gap-1 px-2 py-1 rounded-md border font-medium transition-colors ${
                              sc.isSelectedForTree && !sc.isDiscarded
                                ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            <span>{sc.isSelectedForTree && !sc.isDiscarded ? 'منتخب درخت' : 'نگهداری'}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {onRenameScenario && !sc.isLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(sc.id);
                                setRenameDraft(sc.name);
                              }}
                              title="تغییر نام"
                              className="p-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}

                          {onDuplicateScenario && (
                            <button
                              type="button"
                              onClick={() => onDuplicateScenario(sc.id)}
                              title="کپی سناریو"
                              className="p-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onToggleDiscard(sc.id)}
                            title={sc.isDiscarded ? 'بازگرداندن از ردشده‌ها' : 'کنار گذاشتن موقت'}
                            className={`p-1 rounded-md border transition-colors ${
                              sc.isDiscarded
                                ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-amber-300'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>

                          {onDeleteScenario && scenarios.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(prev => (prev === sc.id ? null : sc.id))}
                              title="حذف کامل سناریو"
                              className="p-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {onToggleScenarioOverlay && expandedLayersById[sc.id] && (() => {
                        const scFlags = overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                        const activeCount = WIZARD2_LAYER_ITEMS.filter(item => scFlags[item.key]).length;
                        return (
                          <div
                            data-testid={`wizard2-layers-drawer-${sc.id}`}
                            onClick={e => e.stopPropagation()}
                            className="p-2 rounded-lg bg-slate-950/90 border border-slate-800 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="text-slate-300 font-semibold">لایه‌های تحلیلی این سناریو روی چارت</span>
                              {onResetScenarioOverlays && activeCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onResetScenarioOverlays(sc.id)}
                                  className="text-slate-400 hover:text-rose-300 font-semibold"
                                >
                                  خاموش ({activeCount})
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {WIZARD2_LAYER_ITEMS.map(item => {
                                const enabled = Boolean(scFlags[item.key]);
                                return (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => onToggleScenarioOverlay(item.key, sc.id)}
                                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                                      enabled
                                        ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {confirmDeleteId === sc.id && onDeleteScenario && scenarios.length > 1 && (
                        <div
                          onClick={e => e.stopPropagation()}
                          className="pt-1.5 border-t border-rose-500/30 flex items-center justify-between gap-2 text-[10.5px]"
                        >
                          <span className="text-rose-200 font-semibold">حذف کامل این سناریو؟</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteScenario(sc.id);
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold"
                            >
                              تأیید حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                            >
                              انصراف
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Per-Scenario Inline Diagnostic Card */}
                    {scSummary && (
                      <RuleDiagnosticsPanel
                        scenario={sc}
                        summary={scSummary}
                        candles={candles}
                        onApplyPattern={pattern => {
                          if (sc.isLocked) return;
                          if (!isActive) onSelectScenario(sc.id);
                          onApplySuggestedAlternative(pattern, sc.id);
                          const adapted = adaptVerticesForPatternTransition(
                            sc.vertices,
                            sc.patternType,
                            pattern,
                            'ROOT'
                          );
                          const updated = RulesEngine.validateStructure(
                            pattern,
                            adapted,
                            sc.direction,
                            'ROOT',
                            '',
                            candles
                          );
                          setValidationReportsById(prev => ({ ...prev, [sc.id]: updated }));
                        }}
                        onApplyVertices={verts => {
                          if (!isActive) onSelectScenario(sc.id);
                          onUpdateVertices(verts, sc.id);
                          setValidationReportsById(prev => {
                            const pat = prev[sc.id]?.patternType ?? sc.patternType;
                            const updated = RulesEngine.validateStructure(
                              pat,
                              verts,
                              sc.direction,
                              'ROOT',
                              '',
                              candles
                            );
                            return { ...prev, [sc.id]: updated };
                          });
                        }}
                        onRevalidate={() => handleValidateScenario(sc)}
                        onClose={() =>
                          setValidationReportsById(prev => {
                            const next = { ...prev };
                            delete next[sc.id];
                            return next;
                          })
                        }
                        variant="inline"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {innerTab === 'EDIT_VERTICES' && activeScenario && (
          <div className="space-y-3 min-w-0 max-w-full overflow-hidden">
            {renderValidationBanner()}
            <ScenarioVertexListEditor
              scenario={activeScenario}
              candles={candles}
              parentRole="ROOT"
              interactionMode={interactionMode}
              onChangeInteractionMode={onChangeInteractionMode}
              onUpdateVertices={onUpdateVertices}
              onApplyPattern={onPatternChange}
              onStartScratchDraw={onCreateScratchScenario}
              onValidate={handleValidateActive}
              onUnlock={onToggleLock ? () => onToggleLock(activeScenario.id) : undefined}
            />
          </div>
        )}

        {innerTab === 'CONFIRMATION' && activeScenario && (
          <div className="space-y-2.5">
            {/* Explicit Evaluate Changes & Audit Action Bar */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span className="truncate">ممیزی و ارزیابی تغییرات</span>
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  بررسی لحظه‌ای قوانین پس از جابجایی نقاط یا تغییر الگو
                </div>
              </div>
              <button
                type="button"
                data-testid="wizard2-evaluate-changes-btn"
                onClick={() => {
                  handleValidateActive();
                  setIsPatternAuditOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  failedHardRules.length > 0
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>{failedHardRules.length > 0 ? 'بررسی خطا و اصلاح' : 'ارزیابی تغییرات'}</span>
              </button>
            </div>

            <CollapsibleSection
              title="ممیزی ۴ مرحله‌ای ساختار و ارزیابی تغییرات"
              meta={`${activeScenario.validityScore}%`}
              icon={<ShieldCheck className="w-3.5 h-3.5" />}
              open={isPatternAuditOpen}
              onToggleOpen={setIsPatternAuditOpen}
              testId="wizard2-pattern-validator-section"
            >
              <PatternValidator
                scenario={activeScenario}
                candles={candles}
                onApplyPattern={pattern => onApplySuggestedAlternative(pattern, activeScenario.id)}
                onApplyVertices={verts => onUpdateVertices(verts, activeScenario.id)}
                onValidationComplete={summary => {
                  setValidationReportsById(prev => ({ ...prev, [activeScenario.id]: summary }));
                  onValidateScenario?.(activeScenario.id, summary);
                }}
                onUnlock={onToggleLock ? () => onToggleLock(activeScenario.id) : undefined}
                variant="panel"
              />
            </CollapsibleSection>

            <RealtimeScenarioAuditDeck
              scenarios={scenarios}
              activeScenarioId={activeScenario.id}
              candles={candles}
              parentRole="ROOT"
              timeframe={highestTF}
              onSelectScenario={onSelectScenario}
              onApplyPattern={(pattern, targetId) =>
                onApplySuggestedAlternative(pattern, targetId || activeScenario.id)
              }
              onApplyVertices={(verts, targetId) =>
                onUpdateVertices(verts, targetId || activeScenario.id)
              }
              onOpenFullReport={id => setReportScenarioId(id)}
              onAutoValidatedScenario={(id, summary) => {
                setValidationReportsById(prev => ({ ...prev, [id]: summary }));
                onValidateScenario?.(id, summary);
              }}
            />

            <InlineConfirmationReportPanel
              scenario={activeScenario}
              scenarios={scenarios}
              onSelectScenario={onSelectScenario}
              onOpenFullModal={id => setReportScenarioId(id)}
              onApplyPattern={(pattern, targetId) =>
                onApplySuggestedAlternative(pattern, targetId || activeScenario.id)
              }
              candles={candles}
              parentRole="ROOT"
              timeframe={highestTF}
            />

            {solvableAlt && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/35 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>راهکار هوشمند بهاری برای رفع نقض</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  بر اساس ساختار نقاط فعلی، تغییر نوع الگو به «{PATTERN_LABELS_FA[solvableAlt]}» نقض قانون را برطرف می‌کند.
                </p>
                <button
                  onClick={() => onApplySuggestedAlternative(solvableAlt)}
                  className="w-full py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors"
                >
                  تبدیل به {PATTERN_LABELS_FA[solvableAlt]}
                </button>
              </div>
            )}

            <CollapsibleSection
              title="استراتژی ورود و اکستنشن جلسات ۱۸–۱۹"
              icon={<ClipboardCheck className="w-3.5 h-3.5" />}
              defaultOpen={false}
            >
              <BahariSession1819Panel
                scenario={activeScenario}
                candles={candles}
                defaultSection="EXTENSIONS"
              />
            </CollapsibleSection>

            <CollapsibleSection
              title="فهرست جزئی قوانین موتور"
              meta={`${failedHardRules.length} خطا`}
              defaultOpen={false}
            >
              <div className="space-y-1.5">
                {activeScenario.rulesResults.map(rule => (
                  <div
                    key={rule.ruleId}
                    className={`p-2.5 rounded-lg border space-y-1 ${
                      rule.passed
                        ? 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                        : rule.type === 'HARD'
                        ? 'bg-rose-50 dark:bg-rose-950/25 border-rose-300 dark:border-rose-500/40'
                        : 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-200">
                        {rule.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : rule.type === 'HARD' ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <span>{rule.nameFa}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">{rule.score}%</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed pr-5">{rule.messageFa}</p>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="p-3 sm:p-4 border-t border-[color:var(--dock-panel-border,rgba(203,213,225,0.9))] dark:border-[color:var(--dock-panel-border,rgba(30,41,59,0.9))] bg-slate-50/90 dark:bg-[var(--dock-panel-chrome,#090f1d)] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onBackToStep1}
          className="min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>کف مطلق</span>
        </button>

        <button
          type="button"
          onClick={onProceedToStep3}
          disabled={keptScenarios.length === 0}
          className="flex-1 min-h-[44px] sm:min-h-0 min-w-0 py-2.5 px-3 sm:px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
        >
          <span className="truncate">{proceedLabel || `ورود به درخت فرکتالی (${keptScenarios.length} سناریو)`}</span>
          <ArrowLeft className="w-4 h-4 shrink-0" />
        </button>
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
          parentRole="ROOT"
          timeframe={highestTF}
          onApplyPattern={(pattern, targetId) =>
            onApplySuggestedAlternative(pattern, targetId || reportScenario.id)
          }
        />
      )}
    </div>
  );
};

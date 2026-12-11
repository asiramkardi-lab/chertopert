/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Scenario Manager Component
 * Professional single-elevation scenario management workspace:
 * search, filter, pin, create (scratch/template/clone), rename, primary switch,
 * lock, duplicate, safe delete, analytical layer toggles, rule validation, and vertex editing.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Candle,
  WaveScenario,
  PatternFamily,
  WaveDirection,
  WaveRole,
  WaveVertex,
  ScenarioCategory,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS
} from '../types/elliott';
import {
  RulesEngine,
  ValidationSummary,
  PATTERN_LABELS_FA,
  inferWaveRole,
  getScenarioCategory,
  FlatPatternFlag,
  MarketTerminalFlag,
  isExcludedFlat,
  isInvalidTriangle
} from '../engine/rulesEngine';
import { filterPatternsForRole } from '../engine/fractalSyncEngine';
import { TargetProjectionEngine } from '../engine/targetProjectionEngine';
import {
  auditScenariosForInvalidity,
  getCategoryFilterLabelFa
} from '../engine/scenarioBatchUtils';
import { ScenarioToolbarAndTriage } from './ScenarioToolbarAndTriage';
import { ChartInteractionMode } from './ChartStudio';
import { RuleDiagnosticsPanel } from './RuleDiagnosticsPanel';
import { ScenarioVertexListEditor } from './ScenarioVertexListEditor';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderGit2,
  Layers,
  Lock,
  Pencil,
  PenTool,
  Pin,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Unlock,
  X,
  XCircle,
  Zap
} from 'lucide-react';

interface ScenarioManagerProps {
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
  onValidateScenario?: (id: string, summary: ValidationSummary) => void;
  onApplyPattern?: (pattern: PatternFamily, targetScenarioId?: string) => void;
  onDirectionChange?: (direction: WaveDirection) => void;
  onHoverScenario?: (id: string | null) => void;
  onUpdateVertices?: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  interactionMode?: ChartInteractionMode;
  onChangeInteractionMode?: (mode: ChartInteractionMode) => void;
  candles?: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  overlayScenarioIds?: string[];
  onToggleOverlay?: (id: string) => void;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  onOpenConfirmationReport?: (scenarioId: string) => void;
}

export const ScenarioManager: React.FC<ScenarioManagerProps> = ({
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
  onValidateScenario,
  onApplyPattern,
  onDirectionChange,
  onHoverScenario,
  onUpdateVertices,
  interactionMode = 'EDIT',
  onChangeInteractionMode,
  candles = [],
  parentRole = 'ROOT',
  parentWaveLabel = '',
  overlayScenarioIds = [],
  onToggleOverlay,
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  onOpenConfirmationReport
}) => {
  const [showCreateDrawer, setShowCreateDrawer] = useState<boolean>(false);
  const [newScenarioName, setNewScenarioName] = useState<string>('');
  const [newScenarioPattern, setNewScenarioPattern] = useState<PatternFamily>(
    parentRole === 'CORRECTIVE' ? 'ZIGZAG' : 'IDEAL_CYCLE'
  );
  const [showEditor, setShowEditor] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ScenarioCategory>('ALL');
  const [onlyValidFilter, setOnlyValidFilter] = useState<boolean>(false);
  const [onlyPinnedFilter, setOnlyPinnedFilter] = useState<boolean>(false);
  const [validationReportsById, setValidationReportsById] = useState<Record<string, ValidationSummary>>({});
  const [expandedLayersById, setExpandedLayersById] = useState<Record<string, boolean>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState<boolean>(false);
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);
  const [showSmartTriage, setShowSmartTriage] = useState<boolean>(false);
  const [triageScope, setTriageScope] = useState<'ALL' | ScenarioCategory>('ALL');

  const activeScenario = scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  const availablePatterns = useMemo(() => filterPatternsForRole(parentRole), [parentRole]);

  const liveTargetPreview = useMemo(() => {
    if (!showEditor || !activeScenario || activeScenario.vertices.length < 2) return null;
    const report = TargetProjectionEngine.projectScenario(
      activeScenario,
      candles,
      parentRole,
      parentWaveLabel
    );
    const topTarget = report.targets[0] ?? null;
    const primaryPrz = report.przZones.find(z => z.isPrimary) || report.przZones[0] || null;
    const primaryTmv = report.tmvZones?.find(z => z.isPrimary) || report.tmvZones?.[0] || null;
    return { report, topTarget, primaryPrz, primaryTmv };
  }, [showEditor, activeScenario, candles, parentRole, parentWaveLabel]);

  useEffect(() => {
    if (!availablePatterns.includes(newScenarioPattern)) {
      setNewScenarioPattern(availablePatterns[0] || 'IDEAL_CYCLE');
    }
  }, [availablePatterns, newScenarioPattern]);

  const auditReport = useMemo(
    () =>
      auditScenariosForInvalidity(scenarios, candles, {
        parentRole,
        parentWaveLabel
      }),
    [scenarios, candles, parentRole, parentWaveLabel]
  );

  const invalidScenarioIdSet = useMemo(
    () => new Set(auditReport.invalidIdsByCategory.ALL),
    [auditReport]
  );

  const categoryCounts = useMemo(() => {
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

  const pinnedCount = useMemo(
    () => scenarios.filter(sc => Boolean(sc.isPinned)).length,
    [scenarios]
  );

  const filteredScenarios = useMemo(() => {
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

  const {
    flatFlagsById,
    terminalWarningsById,
    excludedRunningById,
    invalidTrianglesById,
    triangleChecksById
  } = useMemo(() => {
    const fMap: Record<string, FlatPatternFlag | undefined> = {};
    const tMap: Record<
      string,
      Pick<MarketTerminalFlag, 'warningLabelFa' | 'warningReasonFa' | 'distanceFromEndCandles'> | undefined
    > = {};
    const eMap: Record<string, boolean> = {};
    const invTriMap: Record<string, boolean> = {};
    const triCheckMap: Record<string, ReturnType<typeof RulesEngine.TrianglePatternValidator> | undefined> = {};
    scenarios.forEach(sc => {
      const res = RulesEngine.FlatPatternValidator(sc.patternType, sc.vertices, sc.direction, candles);
      if (res.isPotentialFlat && res.flag) {
        fMap[sc.id] = res.flag;
      }
      eMap[sc.id] = Boolean(sc.isExcludedRunningFlat) || isExcludedFlat(sc, candles);
      const resolvedLabel = parentWaveLabel || sc.parentLegLabel || '';
      const resolvedRole: WaveRole =
        parentRole !== 'ROOT'
          ? parentRole
          : resolvedLabel
          ? inferWaveRole(resolvedLabel.split(/[←→]/).pop() || resolvedLabel)
          : 'ROOT';
      const invTri = isInvalidTriangle(sc, candles, {
        parentRole: resolvedRole,
        parentWaveLabel: resolvedLabel
      });
      invTriMap[sc.id] = invTri;
      if (
        sc.patternType === 'TRIANGLE_CONVERGING' ||
        sc.patternType === 'TRIANGLE_EXPANDING' ||
        invTri
      ) {
        triCheckMap[sc.id] = RulesEngine.TrianglePatternValidator(
          sc,
          candles,
          undefined,
          resolvedRole,
          resolvedLabel
        );
      }
      const term = RulesEngine.MarketTerminalValidator(sc.patternType, sc.vertices, candles, res.flag);
      const hasMetaPhaseWarning = Boolean(sc.marketPhaseWarning || sc.metadata?.marketPhaseWarning);
      if (term.isFlatAtMarketEnd && term.flag) {
        tMap[sc.id] = term.flag;
      } else if (sc.marketTerminalWarning?.isFlatAtMarketEnd) {
        tMap[sc.id] = sc.marketTerminalWarning;
      } else if (hasMetaPhaseWarning) {
        tMap[sc.id] = {
          warningLabelFa:
            'هشدار انتهای بازار: فلت ابزار گره‌گشایی گذشته است و نباید در فاز پایانی بدون احتیاط شدید استفاده شود',
          warningReasonFa:
            'الگوهای فلت عمدتاً برای گره‌گشایی ساختارهای گذشته کاربرد دارند و نباید در فاز پایانی فعلی بازار بدون احتیاط شدید استفاده شوند.',
          distanceFromEndCandles: 0
        };
      }
    });
    return {
      flatFlagsById: fMap,
      terminalWarningsById: tMap,
      excludedRunningById: eMap,
      invalidTrianglesById: invTriMap,
      triangleChecksById: triCheckMap
    };
  }, [scenarios, candles, parentRole, parentWaveLabel]);

  useEffect(() => {
    const validIds = new Set(scenarios.map(s => s.id));
    setValidationReportsById(prev => {
      const entries = Object.entries(prev).filter(([id]) => validIds.has(id));
      if (entries.length === Object.keys(prev).length) return prev;
      return Object.fromEntries(entries);
    });
    if (confirmDeleteId && !validIds.has(confirmDeleteId)) {
      setConfirmDeleteId(null);
    }
    if (renamingId && !validIds.has(renamingId)) {
      setRenamingId(null);
    }
  }, [scenarios, confirmDeleteId, renamingId]);

  useEffect(() => {
    setConfirmBatchDelete(false);
  }, [categoryFilter, onlyPinnedFilter, onlyValidFilter, searchQuery]);

  const evaluateScenarioSummary = (sc: WaveScenario): ValidationSummary => {
    const resolvedRole: WaveRole =
      parentRole !== 'ROOT'
        ? parentRole
        : sc.parentLegLabel
        ? inferWaveRole(sc.parentLegLabel.split('→').pop() || sc.parentLegLabel)
        : 'ROOT';
    const resolvedLabel = parentWaveLabel || sc.parentLegLabel || '';
    return RulesEngine.validateStructure(
      sc.patternType,
      sc.vertices,
      sc.direction,
      sc.parentNodeId || resolvedRole !== 'ROOT' ? resolvedRole : 'ROOT',
      resolvedLabel,
      candles
    );
  };

  const handleValidate = (sc: WaveScenario) => {
    const summary = evaluateScenarioSummary(sc);
    setValidationReportsById(prev => ({ ...prev, [sc.id]: summary }));
    onValidateScenario?.(sc.id, summary);
  };

  const activeCategoryLabel = getCategoryFilterLabelFa(categoryFilter);

  const handleBatchValidateCategory = () => {
    if (filteredScenarios.length === 0) return;
    const reportsUpdate: Record<string, ValidationSummary> = {};
    const items: Array<{ id: string; summary: ValidationSummary }> = [];
    let validCount = 0;

    for (const sc of filteredScenarios) {
      const summary = evaluateScenarioSummary(sc);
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
    } else {
      ids.forEach(id => onDeleteScenario(id));
    }
    setConfirmBatchDelete(false);
    setBatchFeedback(`${ids.length} سناریو از دسته «${activeCategoryLabel}» حذف شد.`);
  };

  const handleDeleteInvalidInScope = (scope: 'ALL' | ScenarioCategory, ids: string[]) => {
    if (ids.length === 0) return;
    if (onDeleteBatchScenarios) {
      onDeleteBatchScenarios(ids);
    } else {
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

  const commitRename = (id: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed && onRenameScenario) {
      onRenameScenario(id, trimmed);
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleCreateFromDrawer = (mode: 'SCRATCH' | 'PATTERN' | 'CLONE') => {
    if (mode === 'SCRATCH') {
      if (onStartScratchDraw) {
        onStartScratchDraw();
      } else {
        onNewScenario();
      }
    } else if (mode === 'PATTERN') {
      if (onCreateCustomScenario) {
        onCreateCustomScenario(
          newScenarioPattern,
          newScenarioName.trim() || PATTERN_LABELS_FA[newScenarioPattern].split('(')[0].trim()
        );
      } else {
        onNewScenario();
      }
    } else {
      if (activeScenario) {
        onDuplicateScenario(activeScenario.id);
      } else {
        onNewScenario();
      }
    }
    setNewScenarioName('');
    setShowCreateDrawer(false);
  };

  return (
    <div data-testid="scenario-manager-root" className="flex flex-col gap-2.5 min-w-0">
      {/* Command Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800/80 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <FolderGit2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">مدیریت سناریوها</h3>
            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {filteredScenarios.length} از {scenarios.length} سناریو · {pinnedCount} پین‌شده
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeScenario && onUpdateVertices && (
            <button
              type="button"
              data-testid="studio-toggle-editor-btn"
              onClick={() => {
                setShowEditor(prev => !prev);
                setShowCreateDrawer(false);
              }}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors ${
                showEditor
                  ? 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-400 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700'
              }`}
              title="ویرایش نقاط، الگو و مشخصات سناریوی فعال"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>ویرایش ({activeScenario.vertices.length})</span>
            </button>
          )}

          {activeScenario && (
            <button
              type="button"
              data-testid="studio-validate-active-btn"
              onClick={() => handleValidate(activeScenario)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/35 border border-emerald-300 dark:border-emerald-500/45 text-emerald-800 dark:text-emerald-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
              title="ارزیابی قوانین سناریوی فعال"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>اعتبارسنجی</span>
            </button>
          )}

          <button
            type="button"
            data-testid="studio-add-scenario-btn"
            onClick={() => {
              setShowCreateDrawer(prev => !prev);
              setShowEditor(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
              showCreateDrawer
                ? 'bg-indigo-500 text-white'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>افزودن</span>
          </button>
        </div>
      </div>

      {/* Inline Scenario Creation Drawer */}
      {showCreateDrawer && (
        <div
          data-testid="studio-create-scenario-drawer"
          className="p-3 rounded-xl bg-slate-50 dark:bg-[#0d162a] border border-indigo-300 dark:border-indigo-500/45 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">ایجاد سناریوی جدید</span>
            <button
              type="button"
              onClick={() => setShowCreateDrawer(false)}
              aria-label="بستن فرم افزودن سناریو"
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <input
              type="text"
              value={newScenarioName}
              onChange={e => setNewScenarioName(e.target.value)}
              placeholder="نام دلخواه سناریو (اختیاری)"
              className="bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <select
              value={newScenarioPattern}
              onChange={e => setNewScenarioPattern(e.target.value as PatternFamily)}
              className="bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {availablePatterns.map(pf => (
                <option key={pf} value={pf}>
                  {PATTERN_LABELS_FA[pf]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="studio-create-pattern-btn"
              onClick={() => handleCreateFromDrawer('PATTERN')}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>ساخت با الگو</span>
            </button>

            <button
              type="button"
              data-testid="studio-create-scratch-btn"
              onClick={() => handleCreateFromDrawer('SCRATCH')}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-cyan-50 dark:bg-cyan-600/20 hover:bg-cyan-100 dark:hover:bg-cyan-600/35 border border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>رسم آزاد</span>
            </button>

            <button
              type="button"
              data-testid="studio-create-clone-btn"
              onClick={() => handleCreateFromDrawer('CLONE')}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>کپی از فعال</span>
            </button>
          </div>
        </div>
      )}

      {/* Top-Anchored Inline Active Scenario Editor */}
      {showEditor && activeScenario && onUpdateVertices && (
        <div
          data-testid="studio-active-editor-drawer"
          className="p-3 rounded-xl bg-slate-50 dark:bg-[#0d162a] border border-cyan-300 dark:border-cyan-500/45 space-y-2.5 overflow-hidden min-w-0"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Edit3 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                ویرایش سناریوی فعال
              </span>
              {activeScenario.isLocked && (
                <span className="text-[10.5px] text-amber-700 dark:text-amber-300 font-semibold shrink-0">· قفل</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="text-[10.5px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-1.5 py-0.5 rounded"
            >
              بستن
            </button>
          </div>

          {onRenameScenario && (
            <input
              type="text"
              value={activeScenario.name}
              disabled={activeScenario.isLocked}
              onChange={e => onRenameScenario(activeScenario.id, e.target.value)}
              aria-label="نام سناریوی فعال"
              className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
            />
          )}

          {liveTargetPreview && (
            <div
              data-testid="editor-live-target-strip"
              className="rounded-lg bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 grid grid-cols-3 divide-x divide-x-reverse divide-slate-200 dark:divide-slate-800/80 text-center"
            >
              <div className="p-1.5 space-y-0.5 min-w-0">
                <div className="text-[9.5px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center gap-1">
                  {liveTargetPreview.topTarget ? (
                    <Award className="w-3 h-3 shrink-0" />
                  ) : (
                    <Target className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">تارگت اصلی</span>
                </div>
                <div className="text-[11px] font-mono font-bold text-slate-900 dark:text-white tabular-nums truncate">
                  {liveTargetPreview.topTarget
                    ? liveTargetPreview.topTarget.price.toLocaleString()
                    : '—'}
                </div>
              </div>

              <div className="p-1.5 space-y-0.5 min-w-0">
                <div className="text-[9.5px] text-sky-700 dark:text-sky-300 font-bold flex items-center justify-center gap-1">
                  <Zap className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {liveTargetPreview.primaryTmv ? 'TMV ایده‌آل' : 'ناحیه PRZ'}
                  </span>
                </div>
                <div className="text-[11px] font-mono font-bold text-cyan-700 dark:text-cyan-200 tabular-nums truncate">
                  {liveTargetPreview.primaryTmv
                    ? liveTargetPreview.primaryTmv.ideal100Price.toLocaleString()
                    : liveTargetPreview.primaryPrz
                    ? `${liveTargetPreview.primaryPrz.lowPrice.toLocaleString()}`
                    : '—'}
                </div>
              </div>

              <div className="p-1.5 space-y-0.5 min-w-0">
                <div className="text-[9.5px] text-rose-700 dark:text-rose-300 font-bold flex items-center justify-center gap-1">
                  <ShieldAlert className="w-3 h-3 shrink-0" />
                  <span className="truncate">حد ابطال</span>
                </div>
                <div className="text-[11px] font-mono font-bold text-rose-700 dark:text-rose-200 tabular-nums truncate">
                  {liveTargetPreview.report.invalidationPrice > 0
                    ? liveTargetPreview.report.invalidationPrice.toLocaleString()
                    : '—'}
                </div>
              </div>
            </div>
          )}

          <ScenarioVertexListEditor
            scenario={activeScenario}
            candles={candles}
            parentRole={parentRole}
            interactionMode={interactionMode}
            onChangeInteractionMode={onChangeInteractionMode}
            onUpdateVertices={onUpdateVertices}
            onApplyPattern={onApplyPattern}
            onDirectionChange={onDirectionChange}
            onStartScratchDraw={onStartScratchDraw}
            onValidate={() => handleValidate(activeScenario)}
            onUnlock={() => onToggleLock(activeScenario.id)}
            availablePatterns={availablePatterns}
            validateButtonLabel="بررسی قوانین"
            compact
          />
        </div>
      )}

      {/* Search & Segmented Filter Controls */}
      <div className="space-y-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            data-testid="studio-scenario-search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="جستجوی نام سناریو، الگو یا موج..."
            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg pr-8 pl-7 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="پاک کردن جستجو"
              className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <ScenarioToolbarAndTriage
          testIdPrefix="studio"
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
          onApplySuggestedPattern={
            onApplyPattern ? (pattern, id) => onApplyPattern(pattern, id) : undefined
          }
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

      {/* Single-Elevation Scenario List */}
      <div
        className="flex flex-col gap-2"
        onMouseLeave={() => onHoverScenario?.(null)}
      >
        {filteredScenarios.length === 0 && (
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-center space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              سناریویی در دسته «{activeCategoryLabel}» یافت نشد
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {onRegenerateScenarios && (
                <button
                  type="button"
                  onClick={handleBatchRegenerateCategory}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-600/20 hover:bg-cyan-100 dark:hover:bg-cyan-600/35 border border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200 text-xs font-semibold transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>ایجاد مجدد سناریوها</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCreateDrawer(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن سناریوی جدید</span>
              </button>
            </div>
          </div>
        )}

        {filteredScenarios.map((sc, scIdx) => {
          const isActive = sc.id === activeScenarioId;
          const isOverlay = overlayScenarioIds.includes(sc.id);
          const scHardFails = sc.rulesResults.filter(r => r.type === 'HARD' && !r.passed).length;
          const scSummary = validationReportsById[sc.id];
          const scValidatedValid = scSummary
            ? scSummary.isValid && scSummary.rules.filter(r => r.type === 'HARD' && !r.passed).length === 0
            : null;

          const resolvedRole: WaveRole =
            parentRole !== 'ROOT'
              ? parentRole
              : sc.parentLegLabel
              ? inferWaveRole(sc.parentLegLabel.split('→').pop() || sc.parentLegLabel)
              : 'ROOT';
          const resolvedLabel = parentWaveLabel || sc.parentLegLabel || '';

          const isFirstUnpinnedAfterPinned =
            !onlyPinnedFilter &&
            pinnedCount > 0 &&
            !sc.isPinned &&
            scIdx > 0 &&
            Boolean(filteredScenarios[scIdx - 1]?.isPinned);

          const activeLayerCount = Object.values(overlayFlagsByScenarioId[sc.id] || {}).filter(Boolean).length;
          const isLayerExpanded = Boolean(expandedLayersById[sc.id]) || activeLayerCount > 0;
          const patternShort = (PATTERN_LABELS_FA[sc.patternType] || sc.patternType).split('(')[0].trim();
          const sourceLabel =
            sc.source === 'AI' ? 'هوش مصنوعی' : sc.source === 'MANUAL_DRAW' ? 'ترسیم دستی' : 'ویرایش‌شده';

          return (
            <div key={sc.id} className="space-y-2">
              {isFirstUnpinnedAfterPinned && (
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800/80" />
                  <span>سایر سناریوها</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800/80" />
                </div>
              )}

              <div
                data-testid={`studio-scenario-card-${sc.id}`}
                onClick={() => onSelectScenario(sc.id)}
                onMouseEnter={() => onHoverScenario?.(sc.id)}
                onMouseLeave={() => onHoverScenario?.(null)}
                style={{ '--fei-enter-delay': `${Math.min(scIdx, 10) * 32}ms` } as React.CSSProperties}
                className={`fei-scenario-enter p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                  isActive
                    ? 'bg-cyan-50/70 dark:bg-[#101a32] border-cyan-400 dark:border-cyan-500/60 shadow-sm dark:shadow-none'
                    : sc.isPinned
                    ? 'bg-amber-50/50 dark:bg-[#0c1426] border-amber-300 dark:border-amber-500/35 hover:border-amber-400 dark:hover:border-amber-400/60'
                    : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {/* Row 1: Identity + Primary Quick Toggles */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1"
                      style={{ backgroundColor: sc.color || (isActive ? '#38bdf8' : '#64748b') }}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {renamingId === sc.id ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={e => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameDraft}
                            onChange={e => setRenameDraft(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') commitRename(sc.id);
                              if (e.key === 'Escape') {
                                setRenamingId(null);
                                setRenameDraft('');
                              }
                            }}
                            className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-cyan-500/60 rounded px-2 py-0.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(sc.id)}
                            className="p-1 rounded bg-emerald-100 dark:bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-600/40"
                            title="ذخیره نام"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(null);
                              setRenameDraft('');
                            }}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            title="انصراف"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{sc.name}</span>
                          {sc.direction === 'BULLISH' ? (
                            <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                          )}
                          {sc.isPrimary && (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                              · اصلی
                            </span>
                          )}
                        </div>
                      )}

                      {/* Unboxed Metadata + Glowing Validity Score Indicator */}
                      <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 flex-wrap">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">{patternShort}</span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                        <span>{sc.currentWave}</span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                        {(() => {
                          const isHealthy = scHardFails === 0 && sc.vertices.length >= 2;
                          const badgeCls = !isHealthy
                            ? 'fei-validity-badge fei-validity-badge-invalid'
                            : sc.validityScore >= 75
                            ? 'fei-validity-badge fei-validity-badge-valid'
                            : 'fei-validity-badge fei-validity-badge-warn';
                          const BadgeIcon = !isHealthy
                            ? ShieldAlert
                            : sc.validityScore >= 75
                            ? ShieldCheck
                            : AlertTriangle;
                          return (
                            <span
                              data-testid={`studio-validity-badge-${sc.id}`}
                              className={`${badgeCls} text-[10px]`}
                            >
                              <BadgeIcon className="w-3 h-3 shrink-0" />
                              <span>اعتبار {sc.validityScore}%</span>
                            </span>
                          );
                        })()}
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                        <span className="font-mono tabular-nums">{sc.vertices.length} نقطه</span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                        <span>{sourceLabel}</span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Header Icons: Pin, Overlay Eye, Lock */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={e => e.stopPropagation()}
                  >
                    {onTogglePin && (
                      <button
                        type="button"
                        data-testid={`studio-pin-${sc.id}`}
                        onClick={() => onTogglePin(sc.id)}
                        title={sc.isPinned ? 'برداشتن پین از بالای لیست' : 'پین کردن در بالای لیست'}
                        className={`p-1.5 rounded-lg border transition-colors ${
                          sc.isPinned
                            ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/50 text-amber-700 dark:text-amber-300'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {onToggleOverlay && !isActive && (
                      <button
                        type="button"
                        onClick={() => onToggleOverlay(sc.id)}
                        title={
                          isOverlay
                            ? 'مخفی کردن خط مقایسه روی چارت'
                            : 'نمایش هم‌زمان خط مقایسه روی چارت'
                        }
                        className={`p-1.5 rounded-lg border transition-colors ${
                          isOverlay
                            ? 'bg-cyan-50 dark:bg-cyan-500/20 border-cyan-400 dark:border-cyan-500/50 text-cyan-700 dark:text-cyan-300'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isOverlay ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleLock(sc.id)}
                      title={sc.isLocked ? 'باز کردن قفل سناریو' : 'قفل کردن سناریو'}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        sc.isLocked
                          ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/45 text-amber-700 dark:text-amber-300'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {sc.isLocked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Semantic Pattern & Structural Diagnostics Line (Clean inline status, zero badge sandwich) */}
                {(scValidatedValid !== null ||
                  flatFlagsById[sc.id] ||
                  terminalWarningsById[sc.id] ||
                  triangleChecksById[sc.id] ||
                  invalidTrianglesById[sc.id]) && (
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] pt-0.5">
                    {scValidatedValid !== null && (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          scValidatedValid ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {scValidatedValid ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <XCircle className="w-3 h-3 shrink-0" />
                        )}
                        <span>{scValidatedValid ? 'تأیید معتبر' : 'نیازمند اصلاح'}</span>
                      </span>
                    )}

                    {flatFlagsById[sc.id] && (
                      <span
                        data-testid="scenario-flat-pattern-badge"
                        title={flatFlagsById[sc.id]!.reasonFa}
                        className={`inline-flex items-center gap-1 font-mono tabular-nums font-semibold ${
                          excludedRunningById[sc.id] || flatFlagsById[sc.id]!.isRunningExcluded
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <span>
                          احتمال فلت ({flatFlagsById[sc.id]!.subtypeLabelEn} ·{' '}
                          {flatFlagsById[sc.id]!.bRetracePct}%)
                          {excludedRunningById[sc.id] || flatFlagsById[sc.id]!.isRunningExcluded
                            ? ' · حذف جاری'
                            : ''}
                        </span>
                      </span>
                    )}

                    {triangleChecksById[sc.id] &&
                      !invalidTrianglesById[sc.id] &&
                      triangleChecksById[sc.id]!.triangleLabel !== 'Invalid' && (
                        <span
                          data-testid="scenario-triangle-type-badge"
                          className={`font-semibold ${
                            triangleChecksById[sc.id]!.isContracting
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {triangleChecksById[sc.id]!.isContracting
                            ? 'مثلث انقباضی (همگرا)'
                            : 'مثلث انبساطی (واگرا)'}
                        </span>
                      )}

                    {invalidTrianglesById[sc.id] && (
                      <span
                        data-testid="scenario-invalid-triangle-badge"
                        title={
                          triangleChecksById[sc.id]?.invalidTriangleReasonFa ||
                          'مثلث نامعتبر: الگوی مثلث نباید در موج ۱، ۳ یا ۵ قرار بگیرد و ساختار داخلی آن باید ۳-۳-۳-۳-۳ باشد.'
                        }
                        className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300"
                      >
                        <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>مثلث نامعتبر</span>
                      </span>
                    )}

                    {terminalWarningsById[sc.id] && (
                      <span
                        data-testid="scenario-market-terminal-warning"
                        title={terminalWarningsById[sc.id]!.warningReasonFa}
                        className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300"
                      >
                        <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>{terminalWarningsById[sc.id]!.warningLabelFa}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Row 2: Structured Actions Bar */}
                <div
                  className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-1.5 flex-wrap"
                  onClick={e => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleValidate(sc)}
                      title="تأیید و ارزیابی مجزای این سناریو با موتور قوانین"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                        scValidatedValid === true
                          ? 'bg-emerald-50 dark:bg-emerald-600/25 border-emerald-300 dark:border-emerald-500/55 text-emerald-800 dark:text-emerald-200'
                          : scValidatedValid === false
                          ? 'bg-rose-50 dark:bg-rose-600/20 border-rose-300 dark:border-rose-500/50 text-rose-800 dark:text-rose-200'
                          : 'bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-600/20 border-slate-300 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>تأیید</span>
                    </button>

                    {onOpenConfirmationReport && (
                      <button
                        type="button"
                        data-testid={`studio-scenario-report-${sc.id}`}
                        onClick={() => onOpenConfirmationReport(sc.id)}
                        title="مشاهده گزارش جامع تأییدیه امواج این سناریو"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-800 hover:border-cyan-400 dark:hover:border-cyan-500/45 bg-white dark:bg-slate-900 hover:bg-cyan-50 dark:hover:bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
                      >
                        <ClipboardCheck className="w-3 h-3 shrink-0" />
                        <span>گزارش</span>
                      </button>
                    )}

                    {onToggleScenarioOverlay && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedLayersById(prev => ({ ...prev, [sc.id]: !prev[sc.id] }))
                        }
                        title="تنظیم لایه‌های تحلیلی اختصاصی این سناریو"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                          isLayerExpanded
                            ? 'border-cyan-400 dark:border-cyan-500/45 bg-cyan-50 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                            : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Layers className="w-3 h-3 shrink-0" />
                        <span>لایه‌ها{activeLayerCount > 0 ? ` (${activeLayerCount})` : ''}</span>
                      </button>
                    )}
                  </div>

                  {/* Management Actions: Set Primary, Rename, Duplicate, Delete */}
                  <div className="flex items-center gap-1 shrink-0">
                    {onSetPrimaryScenario && !sc.isPrimary && (
                      <button
                        type="button"
                        data-testid={`studio-set-primary-${sc.id}`}
                        onClick={() => onSetPrimaryScenario(sc.id)}
                        title="انتخاب به‌عنوان شمارش اصلی"
                        className="p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:border-emerald-400 dark:hover:border-emerald-500/40 transition-colors"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {onRenameScenario && !sc.isLocked && (
                      <button
                        type="button"
                        data-testid={`studio-rename-${sc.id}`}
                        onClick={() => {
                          setRenamingId(sc.id);
                          setRenameDraft(sc.name);
                        }}
                        title="تغییر نام سناریو"
                        className="p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`studio-duplicate-${sc.id}`}
                      onClick={() => onDuplicateScenario(sc.id)}
                      title="کپی و انشعاب از سناریو"
                      className="p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    {scenarios.length > 1 && (
                      <button
                        type="button"
                        data-testid={`studio-delete-${sc.id}`}
                        onClick={() =>
                          setConfirmDeleteId(prev => (prev === sc.id ? null : sc.id))
                        }
                        title={sc.isLocked ? 'سناریو قفل است (برای حذف ابتدا قفل را باز کنید)' : 'حذف سناریو'}
                        className={`p-1.5 rounded-md border transition-colors ${
                          confirmDeleteId === sc.id
                            ? 'bg-rose-50 dark:bg-rose-600/25 border-rose-300 dark:border-rose-500/55 text-rose-700 dark:text-rose-300'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400 dark:hover:border-rose-500/40'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Safe Delete Confirmation Bar */}
                {confirmDeleteId === sc.id && scenarios.length > 1 && (
                  <div
                    onClick={e => e.stopPropagation()}
                    className="pt-2 border-t border-rose-300 dark:border-rose-500/30 flex items-center justify-between gap-2 text-[11px]"
                  >
                    {sc.isLocked ? (
                      <>
                        <span className="text-amber-800 dark:text-amber-300 font-medium">
                          این سناریو قفل است. ابتدا قفل آن را باز کنید.
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleLock(sc.id)}
                            className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/45 text-amber-800 dark:text-amber-200 font-semibold"
                          >
                            باز کردن قفل
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            بستن
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-rose-800 dark:text-rose-200 font-semibold">
                          آیا از حذف «{sc.name.split('(')[0].trim()}» مطمئن هستید؟
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            data-testid={`studio-confirm-delete-${sc.id}`}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteScenario(sc.id);
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold transition-colors"
                          >
                            حذف شود
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          >
                            انصراف
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Per-Scenario Analytical Layer Toggles */}
                {onToggleScenarioOverlay && isLayerExpanded && (
                  <div
                    onClick={e => e.stopPropagation()}
                    className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-1.5 flex-wrap"
                  >
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">لایه‌های اختصاصی:</span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {(
                        [
                          {
                            key: 'prz',
                            label: 'PRZ',
                            activeCls: 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/45 text-amber-800 dark:text-amber-200'
                          },
                          {
                            key: 'tmv',
                            label: 'TMV',
                            activeCls: 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-500/45 text-sky-800 dark:text-sky-200'
                          },
                          {
                            key: 'fibLayers',
                            label: 'فیبو',
                            activeCls: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/45 text-emerald-800 dark:text-emerald-200'
                          },
                          {
                            key: 'fibTimeZones',
                            label: 'زمان فیبو',
                            activeCls: 'bg-teal-50 dark:bg-teal-500/15 border-teal-300 dark:border-teal-500/45 text-teal-800 dark:text-teal-200'
                          },
                          {
                            key: 'targets',
                            label: 'اهداف',
                            activeCls: 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-300 dark:border-indigo-500/45 text-indigo-800 dark:text-indigo-200'
                          },
                          {
                            key: 'expectedPath',
                            label: 'مسیر',
                            activeCls: 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200'
                          },
                          {
                            key: 'patternGuides',
                            label: 'خطوط الگو',
                            activeCls: 'bg-violet-50 dark:bg-violet-500/15 border-violet-300 dark:border-violet-500/45 text-violet-800 dark:text-violet-200'
                          }
                        ] as const
                      ).map(item => {
                        const scFlags =
                          overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                        const isOn = Boolean(scFlags[item.key]);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onToggleScenarioOverlay(item.key, sc.id)}
                            className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold transition-colors ${
                              isOn
                                ? item.activeCls
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                      {activeLayerCount > 0 && onResetScenarioOverlays && (
                        <button
                          type="button"
                          onClick={() => onResetScenarioOverlays(sc.id)}
                          className="px-1.5 py-0.5 rounded text-[9.5px] text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-200"
                        >
                          خاموش
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Per-Scenario Inline Diagnostic & Repair Card */}
              {scSummary && (
                <RuleDiagnosticsPanel
                  scenario={sc}
                  summary={scSummary}
                  candles={candles}
                  parentRole={resolvedRole}
                  parentWaveLabel={resolvedLabel}
                  onApplyPattern={
                    onApplyPattern
                      ? pattern => {
                          if (sc.id !== activeScenarioId) onSelectScenario(sc.id);
                          onApplyPattern(pattern, sc.id);
                          const updatedSummary = RulesEngine.validateStructure(
                            pattern,
                            sc.vertices,
                            sc.direction,
                            sc.parentNodeId || resolvedRole !== 'ROOT' ? resolvedRole : 'ROOT',
                            resolvedLabel,
                            candles
                          );
                          setValidationReportsById(prev => ({
                            ...prev,
                            [sc.id]: updatedSummary
                          }));
                        }
                      : undefined
                  }
                  onApplyVertices={
                    onUpdateVertices
                      ? verts => {
                          if (sc.id !== activeScenarioId) onSelectScenario(sc.id);
                          onUpdateVertices(verts, sc.id);
                          setValidationReportsById(prev => {
                            const pat = prev[sc.id]?.patternType ?? sc.patternType;
                            const updatedSummary = RulesEngine.validateStructure(
                              pat,
                              verts,
                              sc.direction,
                              sc.parentNodeId || resolvedRole !== 'ROOT' ? resolvedRole : 'ROOT',
                              resolvedLabel,
                              candles
                            );
                            return {
                              ...prev,
                              [sc.id]: updatedSummary
                            };
                          });
                        }
                      : undefined
                  }
                  onRevalidate={() => handleValidate(sc)}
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
    </div>
  );
};

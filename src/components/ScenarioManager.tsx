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
import { ChartInteractionMode } from './ChartStudio';
import { RuleDiagnosticsPanel } from './RuleDiagnosticsPanel';
import {
  AlertTriangle,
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
  Move,
  Pencil,
  PenTool,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  Unlock,
  X,
  XCircle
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

  const activeScenario = scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  const availablePatterns = useMemo(() => filterPatternsForRole(parentRole), [parentRole]);

  useEffect(() => {
    if (!availablePatterns.includes(newScenarioPattern)) {
      setNewScenarioPattern(availablePatterns[0] || 'IDEAL_CYCLE');
    }
  }, [availablePatterns, newScenarioPattern]);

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
      if (onlyValidFilter) {
        const hardFails = sc.rulesResults.filter(r => r.type === 'HARD' && !r.passed).length;
        if (hardFails > 0) return false;
      }
      if (q) {
        const patternLabel = (PATTERN_LABELS_FA[sc.patternType] || sc.patternType).toLowerCase();
        const haystack = `${sc.name} ${patternLabel} ${sc.patternType} ${sc.currentWave}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0));
  }, [scenarios, categoryFilter, onlyValidFilter, onlyPinnedFilter, searchQuery]);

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

  const handleValidate = (sc: WaveScenario) => {
    const resolvedRole: WaveRole =
      parentRole !== 'ROOT'
        ? parentRole
        : sc.parentLegLabel
        ? inferWaveRole(sc.parentLegLabel.split('→').pop() || sc.parentLegLabel)
        : 'ROOT';
    const resolvedLabel = parentWaveLabel || sc.parentLegLabel || '';
    const summary = RulesEngine.validateStructure(
      sc.patternType,
      sc.vertices,
      sc.direction,
      sc.parentNodeId || resolvedRole !== 'ROOT' ? resolvedRole : 'ROOT',
      resolvedLabel,
      candles
    );
    setValidationReportsById(prev => ({ ...prev, [sc.id]: summary }));
    onValidateScenario?.(sc.id, summary);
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
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <FolderGit2 className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-white leading-tight truncate">مدیریت سناریوها</h3>
            <span className="text-[10.5px] text-slate-400 font-mono tabular-nums">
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
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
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
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/45 text-emerald-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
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
          className="p-3 rounded-xl bg-[#0d162a] border border-indigo-500/45 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white">ایجاد سناریوی جدید</span>
            <button
              type="button"
              onClick={() => setShowCreateDrawer(false)}
              aria-label="بستن فرم افزودن سناریو"
              className="p-1 rounded-md text-slate-400 hover:text-white"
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
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <select
              value={newScenarioPattern}
              onChange={e => setNewScenarioPattern(e.target.value as PatternFamily)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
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
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/45 text-cyan-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" />
              <span>رسم آزاد</span>
            </button>

            <button
              type="button"
              data-testid="studio-create-clone-btn"
              onClick={() => handleCreateFromDrawer('CLONE')}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold whitespace-nowrap transition-colors"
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
          className="p-3 rounded-xl bg-[#0d162a] border border-cyan-500/45 space-y-2.5 overflow-hidden min-w-0"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Edit3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                ویرایش سناریوی فعال
              </span>
              {activeScenario.isLocked && (
                <span className="text-[10.5px] text-amber-300 font-semibold shrink-0">· قفل</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="text-[10.5px] text-slate-400 hover:text-white px-1.5 py-0.5 rounded"
            >
              بستن
            </button>
          </div>

          {onRenameScenario && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={activeScenario.name}
                disabled={activeScenario.isLocked}
                onChange={e => onRenameScenario(activeScenario.id, e.target.value)}
                aria-label="نام سناریوی فعال"
                className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
              />
              {onDirectionChange && (
                <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={activeScenario.isLocked}
                    onClick={() => onDirectionChange('BULLISH')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition-colors disabled:opacity-50 ${
                      activeScenario.direction === 'BULLISH'
                        ? 'bg-emerald-600/25 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    صعودی
                  </button>
                  <button
                    type="button"
                    disabled={activeScenario.isLocked}
                    onClick={() => onDirectionChange('BEARISH')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition-colors disabled:opacity-50 ${
                      activeScenario.direction === 'BEARISH'
                        ? 'bg-rose-600/25 text-rose-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    نزولی
                  </button>
                </div>
              )}
            </div>
          )}

          {onChangeInteractionMode && (
            <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
              <button
                type="button"
                onClick={() => onChangeInteractionMode('EDIT')}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] whitespace-nowrap transition-colors ${
                  interactionMode === 'EDIT'
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Move className="w-3 h-3 shrink-0" />
                <span>جابجایی</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeInteractionMode('ADD_VERTEX')}
                disabled={activeScenario.isLocked}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] whitespace-nowrap disabled:opacity-40 transition-colors ${
                  interactionMode === 'ADD_VERTEX'
                    ? 'bg-cyan-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Plus className="w-3 h-3 shrink-0" />
                <span>افزودن نقطه</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeInteractionMode('DRAW_SCRATCH')}
                disabled={activeScenario.isLocked}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] whitespace-nowrap disabled:opacity-40 transition-colors ${
                  interactionMode === 'DRAW_SCRATCH'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <PenTool className="w-3 h-3 shrink-0" />
                <span>رسم دستی</span>
              </button>
            </div>
          )}

          {onApplyPattern && (
            <select
              value={activeScenario.patternType}
              disabled={activeScenario.isLocked}
              onChange={e => onApplyPattern(e.target.value as PatternFamily)}
              aria-label="نوع الگوی سناریوی فعال"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
            >
              {availablePatterns.map(pf => (
                <option key={pf} value={pf}>
                  {PATTERN_LABELS_FA[pf]}
                </option>
              ))}
            </select>
          )}

          <div className="space-y-1.5 max-h-48 overflow-y-auto overflow-x-hidden pr-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">نقاط پیوت و قیمت‌ها:</span>
              <button
                type="button"
                disabled={activeScenario.isLocked}
                onClick={() => {
                  const verts = activeScenario.vertices;
                  const last = verts[verts.length - 1];
                  const defaultLabels =
                    parentRole === 'CORRECTIVE'
                      ? ['0', 'A', 'B', 'C', 'D', 'E']
                      : ['0', '1', '2', '3', '4', '5'];
                  const nextLabel = defaultLabels[verts.length] || `W${verts.length}`;
                  onUpdateVertices([
                    ...verts,
                    {
                      label: nextLabel,
                      candleIndex: last ? last.candleIndex + 4 : 5,
                      price: last ? Math.round(last.price * 1.03) : 50000,
                      timestamp: last ? last.timestamp + 86400000 : Date.now(),
                      isConfirmed: true
                    }
                  ]);
                }}
                className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold disabled:opacity-40 shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>افزودن نقطه</span>
              </button>
            </div>
            {activeScenario.vertices.map((v, idx) => (
              <div
                key={`smv-${idx}`}
                className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1 min-w-0"
              >
                <input
                  type="text"
                  value={v.label}
                  disabled={activeScenario.isLocked}
                  onChange={e => {
                    const next = activeScenario.vertices.map((item, i) =>
                      i === idx ? { ...item, label: e.target.value } : item
                    );
                    onUpdateVertices(next);
                  }}
                  className="w-10 shrink-0 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-xs font-mono font-bold text-center text-cyan-300 disabled:opacity-50"
                />
                <input
                  type="number"
                  value={v.price}
                  disabled={activeScenario.isLocked}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    if (Number.isNaN(val)) return;
                    const next = activeScenario.vertices.map((item, i) =>
                      i === idx ? { ...item, price: val } : item
                    );
                    onUpdateVertices(next);
                  }}
                  className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-xs font-mono tabular-nums text-slate-200 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                />
                <span className="text-[10.5px] text-slate-500 font-mono tabular-nums shrink-0">
                  #{v.candleIndex + 1}
                </span>
                <button
                  type="button"
                  disabled={activeScenario.isLocked || activeScenario.vertices.length === 0}
                  onClick={() =>
                    onUpdateVertices(activeScenario.vertices.filter((_, i) => i !== idx))
                  }
                  className="p-1 text-slate-500 hover:text-rose-400 disabled:opacity-30 shrink-0"
                  title="حذف نقطه"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Segmented Filter Controls */}
      <div className="space-y-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            data-testid="studio-scenario-search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="جستجوی نام سناریو، الگو یا موج..."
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

        <div className="grid grid-cols-4 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1 text-[10.5px]">
          {(
            [
              { id: 'ALL', label: `همه (${categoryCounts.ALL})` },
              { id: 'MOTIVE', label: `اصلی (${categoryCounts.MOTIVE})` },
              { id: 'CORRECTIVE', label: `اصلاحی (${categoryCounts.CORRECTIVE})` },
              { id: 'SEQUENTIAL', label: `توالی (${categoryCounts.SEQUENTIAL})` }
            ] as const
          ).map(cat => (
            <button
              key={cat.id}
              type="button"
              data-testid={`studio-cat-${cat.id.toLowerCase()}`}
              onClick={() => setCategoryFilter(cat.id)}
              className={`py-1 px-1 rounded-md font-semibold whitespace-nowrap truncate transition-colors tabular-nums ${
                categoryFilter === cat.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <div className="flex items-center gap-1.5">
            {onTogglePin && (
              <button
                type="button"
                data-testid="studio-filter-pinned"
                onClick={() => setOnlyPinnedFilter(v => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium transition-colors ${
                  onlyPinnedFilter
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Pin className="w-3 h-3" />
                <span>پین‌شده‌ها ({pinnedCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setOnlyValidFilter(v => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium transition-colors ${
                onlyValidFilter
                  ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>فقط معتبرها</span>
            </button>
          </div>

          {(searchQuery || onlyPinnedFilter || onlyValidFilter || categoryFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('ALL');
                setOnlyPinnedFilter(false);
                setOnlyValidFilter(false);
              }}
              className="text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap"
            >
              پاک‌کردن فیلتر
            </button>
          )}
        </div>
      </div>

      {/* Single-Elevation Scenario List */}
      <div
        className="flex flex-col gap-2"
        onMouseLeave={() => onHoverScenario?.(null)}
      >
        {filteredScenarios.length === 0 && (
          <div className="p-5 rounded-xl border border-slate-800 bg-slate-950/60 text-center space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              سناریویی مطابق فیلتر فعلی یافت نشد
            </div>
            <button
              type="button"
              onClick={() => setShowCreateDrawer(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن سناریوی جدید</span>
            </button>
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
                  <span className="h-px flex-1 bg-slate-800/80" />
                  <span>سایر سناریوها</span>
                  <span className="h-px flex-1 bg-slate-800/80" />
                </div>
              )}

              <div
                data-testid={`studio-scenario-card-${sc.id}`}
                onClick={() => onSelectScenario(sc.id)}
                onMouseEnter={() => onHoverScenario?.(sc.id)}
                onMouseLeave={() => onHoverScenario?.(null)}
                className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                  isActive
                    ? 'bg-[#101a32] border-cyan-500/60'
                    : sc.isPinned
                    ? 'bg-[#0c1426] border-amber-500/35 hover:border-amber-400/60'
                    : 'bg-slate-950/70 border-slate-800/90 hover:border-slate-700'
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
                            className="flex-1 min-w-0 bg-slate-900 border border-cyan-500/60 rounded px-2 py-0.5 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(sc.id)}
                            className="p-1 rounded bg-emerald-600/25 text-emerald-300 hover:bg-emerald-600/40"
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
                            className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white"
                            title="انصراف"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-white truncate">{sc.name}</span>
                          {sc.direction === 'BULLISH' ? (
                            <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <TrendingDown className="w-3 h-3 text-rose-400 shrink-0" />
                          )}
                          {sc.isPrimary && (
                            <span className="text-[10px] font-bold text-emerald-300 shrink-0">
                              · اصلی
                            </span>
                          )}
                        </div>
                      )}

                      {/* Unboxed Metadata Line */}
                      <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 flex-wrap">
                        <span className="text-slate-300 font-medium">{patternShort}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span>{sc.currentWave}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            scHardFails === 0 && sc.vertices.length >= 2
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          اعتبار {sc.validityScore}%
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono tabular-nums">{sc.vertices.length} نقطه</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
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
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-amber-300'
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
                            ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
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
                          ? 'bg-amber-500/20 border-amber-500/45 text-amber-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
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
                          scValidatedValid ? 'text-emerald-300' : 'text-rose-300'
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
                            ? 'text-rose-300'
                            : 'text-amber-300'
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
                              ? 'text-emerald-300'
                              : 'text-amber-300'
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
                        className="inline-flex items-center gap-1 font-semibold text-rose-300"
                      >
                        <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                        <span>مثلث نامعتبر</span>
                      </span>
                    )}

                    {terminalWarningsById[sc.id] && (
                      <span
                        data-testid="scenario-market-terminal-warning"
                        title={terminalWarningsById[sc.id]!.warningReasonFa}
                        className="inline-flex items-center gap-1 font-semibold text-rose-300"
                      >
                        <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                        <span>{terminalWarningsById[sc.id]!.warningLabelFa}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Row 2: Structured Actions Bar */}
                <div
                  className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-1.5 flex-wrap"
                  onClick={e => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleValidate(sc)}
                      title="تأیید و ارزیابی مجزای این سناریو با موتور قوانین"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                        scValidatedValid === true
                          ? 'bg-emerald-600/25 border-emerald-500/55 text-emerald-200'
                          : scValidatedValid === false
                          ? 'bg-rose-600/20 border-rose-500/50 text-rose-200'
                          : 'bg-slate-900 hover:bg-emerald-600/20 border-slate-800 hover:border-emerald-500/45 text-emerald-300'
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
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-800 hover:border-cyan-500/45 bg-slate-900 hover:bg-cyan-500/15 text-cyan-200 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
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
                            ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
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
                        className="p-1.5 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-emerald-300 hover:border-emerald-500/40 transition-colors"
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
                        className="p-1.5 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`studio-duplicate-${sc.id}`}
                      onClick={() => onDuplicateScenario(sc.id)}
                      title="کپی و انشعاب از سناریو"
                      className="p-1.5 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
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
                            ? 'bg-rose-600/25 border-rose-500/55 text-rose-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40'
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
                    className="pt-2 border-t border-rose-500/30 flex items-center justify-between gap-2 text-[11px]"
                  >
                    {sc.isLocked ? (
                      <>
                        <span className="text-amber-300 font-medium">
                          این سناریو قفل است. ابتدا قفل آن را باز کنید.
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleLock(sc.id)}
                            className="px-2 py-1 rounded bg-amber-500/20 border border-amber-500/45 text-amber-200 font-semibold"
                          >
                            باز کردن قفل
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300"
                          >
                            بستن
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-rose-200 font-semibold">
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
                            className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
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
                    className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-1.5 flex-wrap"
                  >
                    <span className="text-[10px] text-slate-400">لایه‌های اختصاصی:</span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {(
                        [
                          {
                            key: 'prz',
                            label: 'PRZ',
                            activeCls: 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                          },
                          {
                            key: 'tmv',
                            label: 'TMV',
                            activeCls: 'bg-sky-500/15 border-sky-500/45 text-sky-200'
                          },
                          {
                            key: 'fibLayers',
                            label: 'فیبو',
                            activeCls: 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                          },
                          {
                            key: 'targets',
                            label: 'اهداف',
                            activeCls: 'bg-indigo-500/20 border-indigo-500/45 text-indigo-200'
                          },
                          {
                            key: 'expectedPath',
                            label: 'مسیر',
                            activeCls: 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200'
                          },
                          {
                            key: 'patternGuides',
                            label: 'خطوط الگو',
                            activeCls: 'bg-violet-500/15 border-violet-500/45 text-violet-200'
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
                                : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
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
                          className="px-1.5 py-0.5 rounded text-[9.5px] text-rose-300 hover:text-rose-200"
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
                            resolvedLabel
                          );
                          setValidationReportsById(prev => ({
                            ...prev,
                            [sc.id]: updatedSummary
                          }));
                          onValidateScenario?.(sc.id, updatedSummary);
                        }
                      : undefined
                  }
                  onApplyVertices={
                    onUpdateVertices
                      ? verts => {
                          if (sc.id !== activeScenarioId) onSelectScenario(sc.id);
                          onUpdateVertices(verts, sc.id);
                          const updatedSummary = RulesEngine.validateStructure(
                            sc.patternType,
                            verts,
                            sc.direction,
                            sc.parentNodeId || resolvedRole !== 'ROOT' ? resolvedRole : 'ROOT',
                            resolvedLabel
                          );
                          setValidationReportsById(prev => ({
                            ...prev,
                            [sc.id]: updatedSummary
                          }));
                          onValidateScenario?.(sc.id, updatedSummary);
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

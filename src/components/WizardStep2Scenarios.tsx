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
import { ChartInteractionMode } from './ChartStudio';
import { RuleDiagnosticsPanel } from './RuleDiagnosticsPanel';
import { PatternValidator } from './PatternValidator';
import { BahariSession1819Panel } from './BahariSession1819Panel';
import { WaveConfirmationReportModal } from './WaveConfirmationReportModal';
import { ScenarioQuickToolsBar } from './ScenarioQuickToolsBar';
import { ScenarioDashboardPanel } from './ScenarioDashboardPanel';
import { InlineConfirmationReportPanel } from './InlineConfirmationReportPanel';
import { CollapsibleSection } from './CollapsibleSection';
import { RealtimeScenarioAuditDeck } from './RealtimeScenarioAuditDeck';
import {
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PenTool,
  Plus,
  Move,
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
  { key: 'targets', label: 'اهداف' },
  { key: 'expectedPath', label: 'مسیر' },
  { key: 'patternGuides', label: 'الگو' }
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
  onResetScenarioOverlays
}) => {
  const [innerTab, setInnerTab] = useState<'DASHBOARD' | 'LIST' | 'CONFIRMATION' | 'EDIT_VERTICES'>('LIST');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCreateDrawer, setShowCreateDrawer] = useState<boolean>(false);
  const [newScenarioName, setNewScenarioName] = useState<string>('');
  const [newScenarioPattern, setNewScenarioPattern] = useState<PatternFamily>('IDEAL_CYCLE');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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

  const activeProjection = React.useMemo(() => {
    if (!activeScenario || activeScenario.vertices.length < 2) return null;
    return RulesEngine.predictScenarioProjections(activeScenario, candles);
  }, [activeScenario, candles]);

  const quickConfirmationReport = React.useMemo(() => {
    if (!activeScenario) return null;
    return RulesEngine.generateWaveConfirmationReport(activeScenario, {
      candles,
      parentRole: 'ROOT',
      timeframe: highestTF
    });
  }, [activeScenario, candles, highestTF]);

  useEffect(() => {
    const validIds = new Set(scenarios.map(s => s.id));
    setValidationReportsById(prev => {
      const entries = Object.entries(prev).filter(([id]) => validIds.has(id));
      if (entries.length === Object.keys(prev).length) return prev;
      return Object.fromEntries(entries);
    });
  }, [scenarios]);

  const handleValidateScenario = (sc: WaveScenario) => {
    const summary = RulesEngine.validateStructure(sc.patternType, sc.vertices, sc.direction);
    setValidationReportsById(prev => ({ ...prev, [sc.id]: summary }));
    if (onValidateScenario) {
      onValidateScenario(sc.id, summary);
    }
  };

  const handleValidateActive = () => {
    if (activeScenario) handleValidateScenario(activeScenario);
  };

  const keptScenarios = scenarios.filter(s => s.isSelectedForTree && !s.isDiscarded);
  const failedHardRules = activeScenario?.rulesResults.filter(r => r.type === 'HARD' && !r.passed) || [];
  const solvableAlt = failedHardRules.find(r => r.canBeSolvedByAlternate)?.canBeSolvedByAlternate;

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
          onApplySuggestedAlternative(pattern);
          const updated = RulesEngine.validateStructure(pattern, activeScenario.vertices, activeScenario.direction);
          setValidationReportsById(prev => ({ ...prev, [activeScenario.id]: updated }));
          onValidateScenario?.(activeScenario.id, updated);
        }}
        onApplyVertices={verts => {
          onUpdateVertices(verts);
          const updated = RulesEngine.validateStructure(activeScenario.patternType, verts, activeScenario.direction);
          setValidationReportsById(prev => ({ ...prev, [activeScenario.id]: updated }));
          onValidateScenario?.(activeScenario.id, updated);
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

  const handleRenameVertexInList = (idx: number, label: string) => {
    if (!activeScenario) return;
    const next = activeScenario.vertices.map((v, i) => (i === idx ? { ...v, label } : v));
    onUpdateVertices(next);
  };

  const handleDeleteVertexInList = (idx: number) => {
    if (!activeScenario || activeScenario.vertices.length === 0) return;
    const next = activeScenario.vertices.filter((_, i) => i !== idx);
    onUpdateVertices(next);
  };

  const handleAppendVertexInList = () => {
    if (!activeScenario) return;
    const verts = activeScenario.vertices;
    const last = verts[verts.length - 1];
    const defaultLabels = ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C', 'D', 'E'];
    const nextLabel = defaultLabels[verts.length] || `W${verts.length}`;
    const newV: WaveVertex = {
      label: nextLabel,
      candleIndex: last ? last.candleIndex + 4 : 5,
      price: last ? Math.round(last.price * 1.03) : 50000,
      timestamp: last ? last.timestamp + 86400000 : Date.now(),
      isConfirmed: true
    };
    onUpdateVertices([...verts, newV]);
  };

  return (
    <div className="flex flex-col h-full bg-[#0b1120]">
      {/* Slim Top Header & 4-Tab Bar */}
      <div className="px-3 pt-2 pb-1.5 border-b border-slate-800/90 space-y-1.5 shrink-0 bg-[#090f1d]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-bold text-white truncate">
            {stepTitle || `مرحله ۳: سناریوهای کلان (${highestTF})`}
          </h2>
          <span className="text-[11px] font-mono text-cyan-300 tabular-nums shrink-0 font-semibold">
            {keptScenarios.length} منتخب
          </span>
        </div>

        {/* Smart 4-Tab Navigation inside Step 2 */}
        <div className="grid grid-cols-4 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[10.5px]">
          <button
            type="button"
            data-testid="wizard2-tab-dashboard"
            onClick={() => setInnerTab('DASHBOARD')}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'DASHBOARD' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            داشبورد
          </button>
          <button
            type="button"
            data-testid="wizard2-tab-list"
            onClick={() => setInnerTab('LIST')}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'LIST' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            سناریوها ({scenarios.length})
          </button>
          <button
            type="button"
            data-testid="wizard2-tab-confirmation"
            onClick={() => {
              setInnerTab('CONFIRMATION');
              onHoverScenario?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'CONFIRMATION' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            تأییدیه ({failedHardRules.length > 0 ? `${failedHardRules.length} خطا` : 'سالم'})
          </button>
          <button
            type="button"
            data-testid="wizard2-tab-edit"
            onClick={() => {
              setInnerTab('EDIT_VERTICES');
              onHoverScenario?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-1 rounded-md font-semibold transition-colors truncate ${
              innerTab === 'EDIT_VERTICES' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            نقاط ({activeScenario?.vertices.length || 0})
          </button>
        </div>
      </div>

      {/* Scrollable Body (ScenarioQuickToolsBar scrolls smoothly inside body!) */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-3.5 space-y-2.5 min-w-0">
        {activeScenario && (() => {
          const primaryPrz = activeProjection?.przZones.find(z => z.isPrimary) || activeProjection?.przZones[0];
          const primaryTmv = activeProjection?.tmvZones?.[0];
          return (
            <div className="pb-2 border-b border-slate-800/70">
              <ScenarioQuickToolsBar
                scenario={activeScenario}
                overlayFlags={scenarioOverlayFlags}
                onToggleScenarioOverlay={onToggleScenarioOverlay}
                onResetScenarioOverlays={onResetScenarioOverlays}
                confirmationScore={quickConfirmationReport?.confirmationScore}
                confirmationStatus={quickConfirmationReport?.confirmationStatus}
                onOpenConfirmationReport={id => setReportScenarioId(id)}
                reportButtonTestId="wizard2-wave-confirmation-report-btn"
                przRangeText={
                  scenarioOverlayFlags.prz && primaryPrz
                    ? `${primaryPrz.lowPrice.toLocaleString()}–${primaryPrz.highPrice.toLocaleString()}`
                    : null
                }
                tmvRangeText={
                  scenarioOverlayFlags.tmv && primaryTmv
                    ? `${primaryTmv.lowPrice.toLocaleString()}–${primaryTmv.highPrice.toLocaleString()}`
                    : null
                }
              />
            </div>
          );
        })()}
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

              {/* Segmented Category Filter */}
              <div className="grid grid-cols-4 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1 text-[10px]">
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
                    data-testid={`wizard2-cat-${cat.id.toLowerCase()}`}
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

              <div className="flex items-center justify-between gap-2 px-0.5 text-[10.5px] text-slate-400">
                <span className="font-mono tabular-nums">نمایش {filteredScenarios.length} از {scenarios.length}</span>
                <div className="flex items-center gap-1.5">
                  {onTogglePin && (
                    <button
                      type="button"
                      data-testid="wizard2-filter-pinned"
                      onClick={() => setOnlyPinnedFilter(v => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                        onlyPinnedFilter
                          ? 'bg-amber-500/15 border-amber-500/45 text-amber-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                      <span>پین ({pinnedCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOnlyValidFilter(v => !v)}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                      onlyValidFilter
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    فقط معتبرها
                  </button>
                </div>
              </div>
            </div>

            {/* Candidate Scenario Cards (Single-Elevation, Pinned First, Full CRUD) */}
            <div
              className="space-y-2"
              onMouseLeave={() => onHoverScenario?.(null)}
            >
              {filteredScenarios.length === 0 && (
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 text-center space-y-2">
                  <div className="text-xs text-slate-400">سناریویی مطابق فیلتر یافت نشد.</div>
                  <button
                    type="button"
                    onClick={onCreateScratchScenario}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>ترسیم سناریوی جدید</span>
                  </button>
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
                      onClick={() => onSelectScenario(sc.id)}
                      onMouseEnter={() => onHoverScenario?.(sc.id)}
                      onMouseLeave={() => onHoverScenario?.(null)}
                      className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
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
                              <span className={`font-mono font-bold tabular-nums ${hardFails === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                اعتبار {sc.validityScore}%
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
                          if (!isActive) onSelectScenario(sc.id);
                          onApplySuggestedAlternative(pattern, sc.id);
                          const updated = RulesEngine.validateStructure(pattern, sc.vertices, sc.direction);
                          setValidationReportsById(prev => ({ ...prev, [sc.id]: updated }));
                          onValidateScenario?.(sc.id, updated);
                        }}
                        onApplyVertices={verts => {
                          if (!isActive) onSelectScenario(sc.id);
                          onUpdateVertices(verts, sc.id);
                          const updated = RulesEngine.validateStructure(sc.patternType, verts, sc.direction);
                          setValidationReportsById(prev => ({ ...prev, [sc.id]: updated }));
                          onValidateScenario?.(sc.id, updated);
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
            {/* Interaction Mode Buttons */}
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => onChangeInteractionMode('EDIT')}
                className={`flex-1 min-w-[92px] flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs border whitespace-nowrap ${
                  interactionMode === 'EDIT'
                    ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <Move className="w-3.5 h-3.5 shrink-0" />
                <span>جابجایی نقاط</span>
              </button>
              <button
                onClick={() => onChangeInteractionMode('ADD_VERTEX')}
                className={`flex-1 min-w-[92px] flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs border whitespace-nowrap ${
                  interactionMode === 'ADD_VERTEX'
                    ? 'bg-cyan-600 border-cyan-500 text-white font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>افزودن نقطه</span>
              </button>
              <button
                onClick={onCreateScratchScenario}
                className={`flex-1 min-w-[92px] flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs border whitespace-nowrap ${
                  interactionMode === 'DRAW_SCRATCH'
                    ? 'bg-emerald-600 border-emerald-500 text-white font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <PenTool className="w-3.5 h-3.5 shrink-0" />
                <span>رسم از صفر</span>
              </button>
            </div>

            {/* Pattern Switcher & Validate Button */}
            <div className="space-y-2 min-w-0">
              <label className="text-[11px] text-slate-400 block">نوع الگوی این سناریو:</label>
              <div className="flex items-center flex-wrap sm:flex-nowrap gap-2 min-w-0">
                <select
                  value={activeScenario.patternType}
                  onChange={e => onPatternChange(e.target.value as PatternFamily)}
                  className="flex-1 min-w-[140px] w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  {(Object.keys(PATTERN_LABELS_FA) as PatternFamily[]).map(pf => (
                    <option key={pf} value={pf}>
                      {PATTERN_LABELS_FA[pf]}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleValidateActive}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shrink-0 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>اعتبارسنجی قوانین</span>
                </button>
              </div>
            </div>

            {renderValidationBanner()}

            {/* Vertex Table for Direct Rename, Price Edit, Add & Delete */}
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] text-slate-400">
                  فهرست نقاط (لیبل و قیمت قابل ویرایش):
                </span>
                <button
                  onClick={handleAppendVertexInList}
                  className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-medium shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>افزودن نقطه</span>
                </button>
              </div>
              {activeScenario.vertices.map((v, idx) => (
                <div
                  key={`vrow-${idx}`}
                  className="flex items-center gap-1.5 sm:gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2 sm:px-2.5 py-1.5 min-w-0 max-w-full"
                >
                  <input
                    type="text"
                    value={v.label}
                    onChange={e => handleRenameVertexInList(idx, e.target.value)}
                    className="w-11 shrink-0 bg-slate-950 border border-slate-700 rounded px-1 py-1 text-xs font-mono font-bold text-center text-cyan-300 focus:outline-none focus:border-cyan-500"
                  />
                  <input
                    type="number"
                    value={v.price}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      if (Number.isNaN(val)) return;
                      const next = activeScenario.vertices.map((item, i) =>
                        i === idx ? { ...item, price: val } : item
                      );
                      onUpdateVertices(next);
                    }}
                    className="flex-1 min-w-0 w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10.5px] text-slate-500 font-mono shrink-0">#{v.candleIndex + 1}</span>
                  <button
                    onClick={() => handleDeleteVertexInList(idx)}
                    disabled={activeScenario.vertices.length === 0}
                    className="p-1 text-slate-500 hover:text-rose-400 disabled:opacity-30 shrink-0"
                    title="حذف این نقطه"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {innerTab === 'CONFIRMATION' && activeScenario && (
          <div className="space-y-2.5">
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
              <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/35 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>راهکار هوشمند بهاری برای رفع نقض</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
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
              title="ارزیابی گام‌به‌گام ساختار و قوانین"
              meta={`${activeScenario.validityScore}%`}
              icon={<ShieldCheck className="w-3.5 h-3.5" />}
              defaultOpen={false}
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
                variant="panel"
              />
            </CollapsibleSection>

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
                        ? 'bg-slate-900/50 border-slate-800'
                        : rule.type === 'HARD'
                        ? 'bg-rose-950/25 border-rose-500/40'
                        : 'bg-amber-950/20 border-amber-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                        {rule.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : rule.type === 'HARD' ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        <span>{rule.nameFa}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">{rule.score}%</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed pr-5">{rule.messageFa}</p>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="p-3 sm:p-4 border-t border-slate-800 bg-[#090f1d] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onBackToStep1}
          className="min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors"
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

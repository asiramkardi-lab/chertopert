/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * RealtimeScenarioAuditDeck: Modern Card-Based Evaluation & Auto-Validation Audit Hub.
 * Continuously monitors all scenarios and fractal tree branches, automatically re-validating
 * on any tree/vertex/pattern mutation and smoothly animating status & confidence updates.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Candle,
  PatternFamily,
  RuleValidationItem,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  ValidationSummary,
  WaveConfirmationReport,
  WaveConfirmationStatus,
  inferWaveRole
} from '../engine/rulesEngine';
import {
  Activity,
  AlertTriangle,
  ArrowUpLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wand2,
  XCircle
} from 'lucide-react';

export interface AuditBranchDescriptor {
  scenario: WaveScenario;
  timeframe?: string;
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  branchLabel?: string;
  candlesOverride?: Candle[];
}

interface RealtimeScenarioAuditDeckProps {
  scenarios: WaveScenario[];
  activeScenarioId: string;
  candles: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  treeBranches?: AuditBranchDescriptor[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  timeframe?: string;
  onSelectScenario: (scenarioId: string) => void;
  onApplyPattern?: (pattern: PatternFamily, targetScenarioId?: string) => void;
  onApplyVertices?: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  onOpenFullReport?: (scenarioId: string) => void;
  onHighlightLeg?: (legIndex: number | null) => void;
  onAutoValidatedScenario?: (scenarioId: string, summary: ValidationSummary) => void;
}

interface ComputedAuditEntry {
  key: string;
  scenario: WaveScenario;
  timeframe: string;
  branchLabel?: string;
  parentRole: WaveRole;
  parentWaveLabel: string;
  targetCandles: Candle[];
  summary: ValidationSummary;
  report: WaveConfirmationReport;
  confidencePct: number;
  passedCount: number;
  totalCount: number;
  hardPassedCount: number;
  hardTotalCount: number;
  violatedRules: RuleValidationItem[];
  passedRules: RuleValidationItem[];
  topVertexFix: {
    titleFa: string;
    targetPattern?: PatternFamily;
    vertices?: WaveVertex[];
    projectedScore?: number;
  } | null;
}

interface PreviousAuditSnapshot {
  confidencePct: number;
  status: WaveConfirmationStatus;
  statusLabelFa: string;
  passedCount: number;
}

interface TransitionDeltaInfo {
  prevConfidencePct: number;
  prevStatusLabelFa: string;
  deltaConfidence: number;
  updatedAt: number;
}

function getLegIndexForRule(ruleId: string): number | null {
  if (
    ruleId === 'CARDINAL_RULE_1' ||
    ruleId === 'FIB_WAVE_2' ||
    ruleId === 'ZIGZAG_B_RETRACE' ||
    ruleId === 'FLAT_B_MIN'
  ) {
    return 1;
  }
  if (ruleId === 'CARDINAL_RULE_2' || ruleId === 'FIB_WAVE_3_EXT') {
    return 2;
  }
  if (
    ruleId === 'CARDINAL_RULE_3' ||
    ruleId === 'FIB_WAVE_4' ||
    ruleId === 'OVERLAP_FEATURE'
  ) {
    return 3;
  }
  if (ruleId === 'TERMINAL_W5_TRUNCATION' || ruleId === 'ANTI_TERMINAL_W5_EXT') {
    return 4;
  }
  return null;
}

export const RealtimeScenarioAuditDeck: React.FC<RealtimeScenarioAuditDeckProps> = ({
  scenarios,
  activeScenarioId,
  candles,
  candlesByTf,
  treeBranches,
  parentRole = 'ROOT',
  parentWaveLabel = '',
  timeframe = '1D',
  onSelectScenario,
  onApplyPattern,
  onApplyVertices,
  onOpenFullReport,
  onHighlightLeg,
  onAutoValidatedScenario
}) => {
  const [autoValidateEnabled, setAutoValidateEnabled] = useState<boolean>(true);
  const [manualAuditTick, setManualAuditTick] = useState<number>(0);
  const [frozenEntries, setFrozenEntries] = useState<ComputedAuditEntry[] | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ISSUES' | 'CONFIRMED'>('ALL');
  const [transitionsById, setTransitionsById] = useState<Record<string, TransitionDeltaInfo>>({});
  const prevSnapshotsRef = useRef<Record<string, PreviousAuditSnapshot>>({});
  const lastBroadcastSigRef = useRef<Record<string, string>>({});

  // Merge current level scenarios + any extra fractal tree branches (deduplicated by scenario id)
  const descriptors = useMemo<AuditBranchDescriptor[]>(() => {
    const map = new Map<string, AuditBranchDescriptor>();

    scenarios.forEach(sc => {
      const resolvedRole: WaveRole =
        parentRole !== 'ROOT'
          ? parentRole
          : sc.parentLegLabel
          ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel)
          : 'ROOT';
      map.set(sc.id, {
        scenario: sc,
        timeframe: sc.timeframe || timeframe,
        parentRole: resolvedRole,
        parentWaveLabel: parentWaveLabel || sc.parentLegLabel || '',
        candlesOverride: (candlesByTf && candlesByTf[sc.timeframe || timeframe]) || candles
      });
    });

    if (treeBranches && treeBranches.length > 0) {
      treeBranches.forEach(tb => {
        if (!map.has(tb.scenario.id)) {
          map.set(tb.scenario.id, tb);
        } else if (tb.branchLabel) {
          const existing = map.get(tb.scenario.id)!;
          map.set(tb.scenario.id, {
            ...existing,
            branchLabel: tb.branchLabel
          });
        }
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      const aActive = a.scenario.id === activeScenarioId ? 1 : 0;
      const bActive = b.scenario.id === activeScenarioId ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      const aPin = a.scenario.isPinned ? 1 : 0;
      const bPin = b.scenario.isPinned ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return 0;
    });
  }, [scenarios, treeBranches, activeScenarioId, parentRole, parentWaveLabel, timeframe, candlesByTf, candles]);

  const liveEntries = useMemo<ComputedAuditEntry[]>(() => {
    void manualAuditTick;
    return descriptors.map(desc => {
      const sc = desc.scenario;
      const tf = desc.timeframe || sc.timeframe || timeframe;
      const pRole = desc.parentRole || parentRole;
      const pLabel = desc.parentWaveLabel ?? parentWaveLabel;
      const targetCandles = desc.candlesOverride || (candlesByTf && candlesByTf[tf]) || candles;

      const summary = RulesEngine.validateStructure(
        sc.patternType,
        sc.vertices,
        sc.direction,
        pRole,
        pLabel,
        targetCandles
      );

      const report = RulesEngine.generateWaveConfirmationReport(sc, {
        candles: targetCandles,
        parentRole: pRole,
        parentWaveLabel: pLabel,
        timeframe: tf
      });

      const passedRules = summary.rules.filter(r => r.passed);
      const violatedRules = summary.rules.filter(r => !r.passed);
      const hardRules = summary.rules.filter(r => r.type === 'HARD');
      const hardPassedCount = hardRules.filter(r => r.passed).length;

      let topVertexFix: {
        titleFa: string;
        targetPattern?: PatternFamily;
        vertices?: WaveVertex[];
        projectedScore?: number;
      } | null = null;
      if (violatedRules.length > 0 && !sc.isLocked) {
        const fixes = RulesEngine.generateFixSuggestions(
          sc.patternType,
          sc.vertices,
          sc.direction,
          targetCandles,
          pRole,
          pLabel
        );
        const beforeHardFails = hardRules.length - hardPassedCount;
        const candidates = fixes
          .filter(
            f =>
              (f.updatedVertices && f.updatedVertices.length > 0) ||
              (f.targetPattern && f.targetPattern !== sc.patternType)
          )
          .map(f => {
            const nextPat = f.targetPattern || sc.patternType;
            const nextVerts = f.updatedVertices || sc.vertices;
            const sim = RulesEngine.validateStructure(
              nextPat,
              nextVerts,
              sc.direction,
              pRole,
              pLabel,
              targetCandles
            );
            const afterHardFails = sim.rules.filter(r => r.type === 'HARD' && !r.passed).length;
            return {
              fix: f,
              projectedScore: sim.validityScore,
              projectedValid: sim.isValid && afterHardFails === 0,
              resolvedHard: Math.max(0, beforeHardFails - afterHardFails)
            };
          })
          .filter(
            item => item.projectedScore >= summary.validityScore || item.resolvedHard > 0
          )
          .sort((a, b) => {
            if (a.projectedValid !== b.projectedValid) return a.projectedValid ? -1 : 1;
            if (b.resolvedHard !== a.resolvedHard) return b.resolvedHard - a.resolvedHard;
            return b.projectedScore - a.projectedScore;
          });

        if (candidates[0]) {
          topVertexFix = {
            titleFa: candidates[0].fix.titleFa,
            targetPattern: candidates[0].fix.targetPattern,
            vertices: candidates[0].fix.updatedVertices,
            projectedScore: candidates[0].projectedScore
          };
        }
      }

      const confidencePct = Math.max(
        0,
        Math.min(100, Math.round((report.confirmationScore + summary.confidenceScore) / 2))
      );

      return {
        key: sc.id,
        scenario: sc,
        timeframe: tf,
        branchLabel: desc.branchLabel,
        parentRole: pRole,
        parentWaveLabel: pLabel,
        targetCandles,
        summary,
        report,
        confidencePct,
        passedCount: passedRules.length,
        totalCount: summary.rules.length,
        hardPassedCount,
        hardTotalCount: hardRules.length,
        violatedRules,
        passedRules,
        topVertexFix
      };
    });
  }, [descriptors, candles, candlesByTf, parentRole, parentWaveLabel, timeframe, manualAuditTick]);

  // Freeze snapshot when user temporarily pauses auto-validation
  useEffect(() => {
    if (autoValidateEnabled) {
      setFrozenEntries(null);
    } else if (!frozenEntries) {
      setFrozenEntries(liveEntries);
    }
  }, [autoValidateEnabled, frozenEntries, liveEntries]);

  const displayedEntries = autoValidateEnabled ? liveEntries : frozenEntries || liveEntries;

  // Real-Time Auto-Validation Transition Tracker & Smooth Delta Animation
  useEffect(() => {
    if (!autoValidateEnabled) return;

    const now = Date.now();
    const detectedTransitions: Record<string, TransitionDeltaInfo> = {};
    const nextSnapshots: Record<string, PreviousAuditSnapshot> = {};

    displayedEntries.forEach(entry => {
      const prev = prevSnapshotsRef.current[entry.key];
      const currentSnap: PreviousAuditSnapshot = {
        confidencePct: entry.confidencePct,
        status: entry.report.confirmationStatus,
        statusLabelFa: entry.report.statusLabelFa,
        passedCount: entry.passedCount
      };
      nextSnapshots[entry.key] = currentSnap;

      if (
        prev &&
        (prev.confidencePct !== currentSnap.confidencePct ||
          prev.status !== currentSnap.status ||
          prev.passedCount !== currentSnap.passedCount)
      ) {
        detectedTransitions[entry.key] = {
          prevConfidencePct: prev.confidencePct,
          prevStatusLabelFa: prev.statusLabelFa,
          deltaConfidence: currentSnap.confidencePct - prev.confidencePct,
          updatedAt: now
        };
      }

      if (onAutoValidatedScenario && entry.key === activeScenarioId) {
        const sig = `${entry.summary.validityScore}:${entry.summary.confidenceScore}:${entry.summary.isValid}:${entry.passedCount}`;
        if (
          lastBroadcastSigRef.current[entry.key] &&
          lastBroadcastSigRef.current[entry.key] !== sig
        ) {
          onAutoValidatedScenario(entry.key, entry.summary);
        }
        lastBroadcastSigRef.current[entry.key] = sig;
      }
    });

    prevSnapshotsRef.current = nextSnapshots;

    if (Object.keys(detectedTransitions).length > 0) {
      setTransitionsById(prev => ({ ...prev, ...detectedTransitions }));
      const timer = setTimeout(() => {
        setTransitionsById(prev => {
          const next = { ...prev };
          let mutated = false;
          Object.keys(detectedTransitions).forEach(k => {
            if (next[k]?.updatedAt === now) {
              delete next[k];
              mutated = true;
            }
          });
          return mutated ? next : prev;
        });
      }, 2200);
      return () => clearTimeout(timer);
    }
  }, [displayedEntries, autoValidateEnabled, activeScenarioId, onAutoValidatedScenario]);

  const confirmedCount = useMemo(
    () => displayedEntries.filter(e => e.report.confirmationStatus === 'CONFIRMED').length,
    [displayedEntries]
  );
  const issueCount = useMemo(
    () => displayedEntries.filter(e => e.violatedRules.length > 0 || e.report.confirmationStatus !== 'CONFIRMED').length,
    [displayedEntries]
  );
  const avgConfidence = useMemo(() => {
    if (displayedEntries.length === 0) return 0;
    return Math.round(
      displayedEntries.reduce((acc, e) => acc + e.confidencePct, 0) / displayedEntries.length
    );
  }, [displayedEntries]);

  const visibleEntries = useMemo(() => {
    if (statusFilter === 'CONFIRMED') {
      return displayedEntries.filter(e => e.report.confirmationStatus === 'CONFIRMED');
    }
    if (statusFilter === 'ISSUES') {
      return displayedEntries.filter(
        e => e.violatedRules.length > 0 || e.report.confirmationStatus !== 'CONFIRMED'
      );
    }
    return displayedEntries;
  }, [displayedEntries, statusFilter]);

  const handleManualRescan = () => {
    setFrozenEntries(autoValidateEnabled ? null : liveEntries);
    setManualAuditTick(t => t + 1);
  };

  return (
    <div data-testid="realtime-scenario-audit-deck" className="space-y-2.5">
      {/* Header & Real-Time Auto-Validation Summary Card */}
      <div className="rounded-xl bg-white dark:bg-[#091122] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                پایش و ممیزی آنی سناریوها
              </h3>
              <p className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate font-mono tabular-nums">
                {confirmedCount} تأییدشده · {issueCount} نیازمند بررسی · میانگین اطمینان {avgConfidence}%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="audit-auto-validate-toggle"
              onClick={() => setAutoValidateEnabled(v => !v)}
              title={
                autoValidateEnabled
                  ? 'اعتبارسنجی آنی هنگام تغییر گره‌های درخت فعال است'
                  : 'اعتبارسنجی آنی موقتاً متوقف شده است'
              }
              className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors whitespace-nowrap ${
                autoValidateEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/45 text-emerald-800 dark:text-emerald-200'
                  : 'bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Activity className="w-3 h-3 shrink-0" />
              <span>{autoValidateEnabled ? 'پایش آنی فعال' : 'پایش متوقف'}</span>
            </button>

            <button
              type="button"
              data-testid="audit-manual-rescan-btn"
              onClick={handleManualRescan}
              title="بروزرسانی دستی تمام کارت‌های ممیزی"
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-700 hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-300 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Overall Portfolio Confidence Progress Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="text-slate-600 dark:text-slate-400">شاخص کلی اطمینان سناریوها و شاخه‌های درخت</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                avgConfidence >= 75
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : avgConfidence >= 50
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {avgConfidence}%
            </span>
          </div>
          <div
            className="h-2 rounded-full bg-slate-200 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={avgConfidence}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="شاخص کلی اطمینان سناریوها"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${
                avgConfidence >= 75
                  ? 'bg-emerald-500'
                  : avgConfidence >= 50
                  ? 'bg-amber-400'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${Math.max(4, Math.min(100, avgConfidence))}%` }}
            />
          </div>
        </div>

        {/* Segmented Filter */}
        <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 text-[10.5px]">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`py-1 px-1.5 rounded-md font-semibold transition-colors tabular-nums ${
              statusFilter === 'ALL'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            همه ({displayedEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('CONFIRMED')}
            className={`py-1 px-1.5 rounded-md font-semibold transition-colors tabular-nums ${
              statusFilter === 'CONFIRMED'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            تأییدشده ({confirmedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ISSUES')}
            className={`py-1 px-1.5 rounded-md font-semibold transition-colors tabular-nums ${
              statusFilter === 'ISSUES'
                ? 'bg-amber-600 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            هشدار / خطا ({issueCount})
          </button>
        </div>
      </div>

      {/* Modern Card-Based Scenario Audit Cards */}
      {visibleEntries.length === 0 ? (
        <div className="p-4 rounded-xl bg-white dark:bg-[#091122] border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          سناریویی در این فیلتر یافت نشد.
        </div>
      ) : (
        <div className="space-y-2.5" onMouseLeave={() => onHighlightLeg?.(null)}>
          {visibleEntries.map(entry => {
            const { scenario, report, summary } = entry;
            const isActive = scenario.id === activeScenarioId;
            const isExpanded =
              expandedCards[entry.key] !== undefined ? expandedCards[entry.key] : isActive;
            const deltaInfo = transitionsById[entry.key];
            const isTransitioning = Boolean(deltaInfo);

            const status = report.confirmationStatus;
            const statusTone =
              status === 'CONFIRMED'
                ? {
                    border: isActive
                      ? 'border-emerald-500 dark:border-emerald-500/60'
                      : 'border-emerald-300 dark:border-emerald-500/35',
                    text: 'text-emerald-700 dark:text-emerald-300',
                    bar: 'bg-emerald-500',
                    bg: isActive
                      ? 'bg-emerald-50/70 dark:bg-[#0b1b26]'
                      : 'bg-white dark:bg-[#091122]'
                  }
                : status === 'CONDITIONAL'
                ? {
                    border: isActive
                      ? 'border-amber-500 dark:border-amber-500/60'
                      : 'border-amber-300 dark:border-amber-500/35',
                    text: 'text-amber-700 dark:text-amber-300',
                    bar: 'bg-amber-400',
                    bg: isActive
                      ? 'bg-amber-50/70 dark:bg-[#161729]'
                      : 'bg-white dark:bg-[#091122]'
                  }
                : {
                    border: isActive
                      ? 'border-rose-500 dark:border-rose-500/60'
                      : 'border-rose-300 dark:border-rose-500/35',
                    text: 'text-rose-700 dark:text-rose-300',
                    bar: 'bg-rose-500',
                    bg: isActive
                      ? 'bg-rose-50/70 dark:bg-[#1a1123]'
                      : 'bg-white dark:bg-[#091122]'
                  };

            const StatusIcon =
              status === 'CONFIRMED'
                ? CheckCircle2
                : status === 'CONDITIONAL'
                ? AlertTriangle
                : ShieldAlert;

            const shortName = scenario.name.split('(')[0].trim();
            const patternShort = (PATTERN_LABELS_FA[scenario.patternType] || scenario.patternType)
              .split('(')[0]
              .trim();

            return (
              <article
                key={entry.key}
                data-testid={`audit-scenario-card-${scenario.id}`}
                data-transitioning={isTransitioning ? 'true' : 'false'}
                className={`rounded-xl border p-3 space-y-2.5 transition-all duration-300 motion-reduce:transition-none shadow-sm dark:shadow-none ${
                  statusTone.bg
                } ${statusTone.border} ${
                  isTransitioning ? 'ring-1 ring-cyan-500/50 dark:ring-cyan-400/45 shadow-lg shadow-cyan-500/10 dark:shadow-cyan-950/25' : ''
                }`}
              >
                {/* Card Header: Scenario Identity + Animated Status Crossfade */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectScenario(scenario.id)}
                    className="flex items-start gap-2 min-w-0 flex-1 text-right group"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1"
                      style={{ backgroundColor: scenario.color || '#38bdf8' }}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-cyan-700 dark:group-hover:text-cyan-200 transition-colors truncate">
                          {shortName}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">· فعال</span>
                        )}
                        {entry.branchLabel && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-indigo-700 dark:text-indigo-300 font-mono">
                            <GitBranch className="w-2.5 h-2.5" />
                            <span>{entry.branchLabel}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate">
                        {patternShort} ·{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-300">{entry.timeframe}</span> ·{' '}
                        <span className="font-mono tabular-nums">{scenario.vertices.length} پیوت</span>
                      </div>
                    </div>
                  </button>

                  {/* Animated Status & Confidence Readout */}
                  <div className="text-left shrink-0 space-y-0.5">
                    <div
                      key={`${entry.key}-${status}-${entry.confidencePct}`}
                      className={`flex items-center justify-end gap-1 text-[11px] font-bold transition-all duration-300 motion-reduce:transition-none ${
                        statusTone.text
                      }`}
                    >
                      <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono tabular-nums text-xs">{entry.confidencePct}%</span>
                    </div>

                    {isTransitioning && deltaInfo ? (
                      <div
                        data-testid={`audit-transition-delta-${scenario.id}`}
                        className="text-[9.5px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300 flex items-center justify-end gap-1 animate-fade-in motion-reduce:animate-none"
                      >
                        <span className="line-through text-slate-400 dark:text-slate-500">
                          {deltaInfo.prevConfidencePct}%
                        </span>
                        <span>←</span>
                        <span
                          className={
                            deltaInfo.deltaConfidence >= 0
                              ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                              : 'text-rose-700 dark:text-rose-300 font-bold'
                          }
                        >
                          {deltaInfo.deltaConfidence > 0
                            ? `+${deltaInfo.deltaConfidence}%`
                            : deltaInfo.deltaConfidence < 0
                            ? `${deltaInfo.deltaConfidence}%`
                            : 'بروزرسانی'}
                        </span>
                      </div>
                    ) : (
                      <div className={`text-[9.5px] font-semibold ${statusTone.text}`}>
                        {status === 'CONFIRMED'
                          ? 'تأییدشده'
                          : status === 'CONDITIONAL'
                          ? 'تأیید مشروط'
                          : 'تأییدنشده'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Confirmation Progress Bar */}
                <div className="space-y-1">
                  <div
                    className="h-2 rounded-full bg-slate-200 dark:bg-slate-950 border border-slate-300 dark:border-slate-800/90 overflow-hidden"
                    role="progressbar"
                    aria-valuenow={entry.confidencePct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`درصد اطمینان و تأییدیه ${shortName}`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${statusTone.bar}`}
                      style={{ width: `${Math.max(4, Math.min(100, entry.confidencePct))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>
                        {entry.passedCount}/{entry.totalCount} قانون پاس‌شده (سخت{' '}
                        {entry.hardPassedCount}/{entry.hardTotalCount})
                      </span>
                    </span>
                    <span>
                      ابطال:{' '}
                      <strong className="text-rose-700 dark:text-rose-300">
                        {report.invalidationPrice > 0
                          ? report.invalidationPrice.toLocaleString()
                          : '—'}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Visual Rule Indicators Strip */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {summary.rules.slice(0, isExpanded ? summary.rules.length : 4).map(rule => {
                    const legIdx = getLegIndexForRule(rule.ruleId);
                    return (
                      <div
                        key={rule.ruleId}
                        onMouseEnter={() => {
                          if (!rule.passed && legIdx !== null) onHighlightLeg?.(legIdx);
                        }}
                        onMouseLeave={() => onHighlightLeg?.(null)}
                        title={rule.messageFa}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] max-w-full transition-colors ${
                          rule.passed
                            ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                            : rule.type === 'HARD'
                            ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-500/45 text-rose-800 dark:text-rose-200'
                            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        {rule.passed ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : rule.type === 'HARD' ? (
                          <XCircle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <span className="truncate">{rule.nameFa}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Expanded Detailed Diagnostics for Violated & Passed Rules */}
                {isExpanded && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
                    {entry.violatedRules.length > 0 && (
                      <div className="space-y-1">
                        {entry.violatedRules.map(rule => (
                          <div
                            key={`det-${rule.ruleId}`}
                            onMouseEnter={() => {
                              const idx = getLegIndexForRule(rule.ruleId);
                              if (idx !== null) onHighlightLeg?.(idx);
                            }}
                            onMouseLeave={() => onHighlightLeg?.(null)}
                            className={`p-2 rounded-lg border text-[10.5px] space-y-0.5 ${
                              rule.type === 'HARD'
                                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-100'
                                : 'bg-amber-50 dark:bg-amber-950/25 border-amber-300 dark:border-amber-500/35 text-amber-950 dark:text-amber-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-bold">
                              <span className="flex items-center gap-1.5 min-w-0">
                                {rule.type === 'HARD' ? (
                                  <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                )}
                                <span className="truncate">{rule.nameFa}</span>
                              </span>
                              <span className="font-mono tabular-nums text-[10px] shrink-0">
                                {rule.score}%
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-700 dark:text-slate-300 leading-relaxed pr-5">
                              {rule.messageFa}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {entry.violatedRules.length === 0 && (
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-500/30 text-[10.5px] text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{report.summaryVerdictFa}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Footer: 1-Click Repairs + Expand + Full Report */}
                <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-1.5 flex-wrap text-[10px]">
                  <div className="flex items-center gap-1 flex-wrap">
                    {report.suggestedPattern &&
                      report.suggestedPattern !== scenario.patternType &&
                      onApplyPattern &&
                      !scenario.isLocked && (
                        <button
                          type="button"
                          onClick={() => onApplyPattern(report.suggestedPattern!, scenario.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 hover:bg-amber-200 dark:bg-amber-600/20 dark:hover:bg-amber-600/35 border border-amber-400 dark:border-amber-500/45 text-amber-900 dark:text-amber-200 font-bold transition-colors"
                        >
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span>
                            تبدیل به {PATTERN_LABELS_FA[report.suggestedPattern].split('(')[0].trim()}
                          </span>
                        </button>
                      )}

                    {entry.topVertexFix && !scenario.isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          if (entry.topVertexFix?.targetPattern && onApplyPattern) {
                            onApplyPattern(entry.topVertexFix.targetPattern, scenario.id);
                          }
                          if (entry.topVertexFix?.vertices && onApplyVertices) {
                            onApplyVertices(entry.topVertexFix.vertices, scenario.id);
                          }
                        }}
                        title={entry.topVertexFix.titleFa}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-600/20 dark:hover:bg-indigo-600/35 border border-indigo-400 dark:border-indigo-500/45 text-indigo-900 dark:text-indigo-200 font-bold transition-colors"
                      >
                        <Wand2 className="w-3 h-3 shrink-0" />
                        <span>
                          اصلاح خودکار
                          {entry.topVertexFix.projectedScore !== undefined
                            ? ` (${entry.topVertexFix.projectedScore}٪)`
                            : ''}
                        </span>
                      </button>
                    )}

                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectScenario(scenario.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold transition-colors"
                      >
                        <ArrowUpLeft className="w-3 h-3 shrink-0" />
                        <span>نمایش روی چارت</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 mr-auto">
                    {onOpenFullReport && (
                      <button
                        type="button"
                        onClick={() => onOpenFullReport(scenario.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-500/15 dark:hover:bg-cyan-500/25 border border-cyan-400 dark:border-cyan-500/40 text-cyan-800 dark:text-cyan-200 font-semibold transition-colors"
                      >
                        <ClipboardCheck className="w-3 h-3 shrink-0" />
                        <span>گزارش</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCards(prev => ({ ...prev, [entry.key]: !isExpanded }))
                      }
                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                    >
                      <span>{isExpanded ? 'کمتر' : `جزئیات (${summary.rules.length})`}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

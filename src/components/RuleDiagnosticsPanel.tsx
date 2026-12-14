/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Rule Diagnostics & Interactive Auto-Fix Panel
 * Clean, single-elevation diagnostic workspace:
 * - Action-first fixes with before/after score projection
 * - Unclipped rule failure spotlights with chart leg hover sync
 * - Structured wave geometry & Fibonacci compliance breakdown
 * - 15-pattern comparison matrix
 */

import React, { useMemo, useState } from 'react';
import { Candle, PatternFamily, WaveRole, WaveScenario, WaveVertex } from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  ValidationSummary,
  WaveFixSuggestion
} from '../engine/rulesEngine';
import { adaptVerticesForPatternTransition, getPatternLabelShort } from '../engine/patternDrawingTools';
import { AllPatternsEvaluationMatrix } from './AllPatternsEvaluationMatrix';
import { UnifiedPatternDetectionSummary } from './UnifiedPatternDetectionSummary';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  GitCompare,
  Layers,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Wand2,
  X,
  XCircle
} from 'lucide-react';

interface RuleDiagnosticsPanelProps {
  scenario: WaveScenario;
  summary: ValidationSummary;
  candles: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  onApplyPattern?: (pattern: PatternFamily) => void;
  onApplyVertices?: (vertices: WaveVertex[]) => void;
  onRevalidate?: () => void;
  onUnlock?: () => void;
  onHighlightLeg?: (legIndex: number | null) => void;
  onClose?: () => void;
  variant?: 'overlay' | 'inline';
  embedded?: boolean;
}

type DiagnosticsViewTab = 'FIXES' | 'RULES' | 'PATTERNS';

interface SimulatedFixSuggestion extends WaveFixSuggestion {
  projectedScore: number;
  projectedValid: boolean;
  deltaScore: number;
  resolvedHardCount: number;
}

function getLegIndexForRuleId(ruleId: string): number | null {
  if (
    ruleId === 'CARDINAL_RULE_1' ||
    ruleId === 'FIB_WAVE_2' ||
    ruleId === 'ZIGZAG_B_RETRACE' ||
    ruleId === 'FLAT_B_MIN'
  ) {
    return 1;
  }
  if (ruleId === 'CARDINAL_RULE_2' || ruleId === 'FIB_WAVE_3_EXT') return 2;
  if (
    ruleId === 'CARDINAL_RULE_3' ||
    ruleId === 'FIB_WAVE_4' ||
    ruleId === 'OVERLAP_FEATURE'
  ) {
    return 3;
  }
  if (ruleId === 'TERMINAL_W5_TRUNCATION' || ruleId === 'ANTI_TERMINAL_W5_EXT') return 4;
  return null;
}

export const RuleDiagnosticsPanel: React.FC<RuleDiagnosticsPanelProps> = ({
  scenario,
  summary: providedSummary,
  candles,
  parentRole = 'ROOT',
  parentWaveLabel = '',
  onApplyPattern,
  onApplyVertices,
  onRevalidate,
  onUnlock,
  onHighlightLeg,
  onClose,
  variant = 'overlay',
  embedded = false
}) => {
  const [innerTab, setInnerTab] = useState<DiagnosticsViewTab>('FIXES');
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  // Always evaluate fresh against live scenario + candles so edits & applied fixes reflect immediately
  const summary = useMemo(() => {
    const fresh = RulesEngine.validateStructure(
      scenario.patternType,
      scenario.vertices,
      scenario.direction,
      parentRole,
      parentWaveLabel,
      candles
    );
    return fresh || providedSummary;
  }, [
    scenario.patternType,
    scenario.vertices,
    scenario.direction,
    parentRole,
    parentWaveLabel,
    candles,
    providedSummary
  ]);

  const hardRules = summary.rules.filter(r => r.type === 'HARD');
  const softAndFibRules = summary.rules.filter(r => r.type !== 'HARD');
  const hardFails = hardRules.filter(r => !r.passed);
  const softFails = softAndFibRules.filter(r => !r.passed);

  const isFullyValid = summary.isValid && hardFails.length === 0;
  const hasWarnings = isFullyValid && softFails.length > 0;

  const simulatedSuggestions = useMemo<SimulatedFixSuggestion[]>(() => {
    const raw = RulesEngine.generateFixSuggestions(
      scenario.patternType,
      scenario.vertices,
      scenario.direction,
      candles,
      parentRole,
      parentWaveLabel
    );

    const list = raw
      .filter(f => Boolean(f.targetPattern || (f.updatedVertices && f.updatedVertices.length > 0)))
      .map(fix => {
        const nextPattern = fix.targetPattern || scenario.patternType;
        const nextVerts =
          fix.updatedVertices ||
          (nextPattern !== scenario.patternType
            ? adaptVerticesForPatternTransition(
                scenario.vertices,
                scenario.patternType,
                nextPattern,
                parentRole
              )
            : scenario.vertices);
        const sim = RulesEngine.validateStructure(
          nextPattern,
          nextVerts,
          scenario.direction,
          parentRole,
          parentWaveLabel,
          candles
        );
        const afterHardFails = sim.rules.filter(r => r.type === 'HARD' && !r.passed).length;
        return {
          ...fix,
          projectedScore: sim.validityScore,
          projectedValid: sim.isValid && afterHardFails === 0,
          deltaScore: sim.validityScore - summary.validityScore,
          resolvedHardCount: Math.max(0, hardFails.length - afterHardFails)
        };
      });

    list.sort((a, b) => {
      if (a.projectedValid !== b.projectedValid) return a.projectedValid ? -1 : 1;
      return b.projectedScore - a.projectedScore;
    });

    return list;
  }, [
    scenario.patternType,
    scenario.vertices,
    scenario.direction,
    candles,
    parentRole,
    parentWaveLabel,
    summary.validityScore,
    hardFails.length
  ]);

  const allPatternEvaluations = useMemo(
    () =>
      RulesEngine.evaluateAllPatterns(
        scenario.vertices,
        scenario.direction,
        parentRole,
        parentWaveLabel,
        candles,
        scenario.patternType
      ),
    [scenario.vertices, scenario.direction, scenario.patternType, parentRole, parentWaveLabel, candles]
  );

  // Compute wave length comparison & retracements for visual telemetry
  const verts = scenario.vertices;
  const waveMetrics = useMemo(() => {
    if (verts.length < 3) return null;
    const p0 = verts[0]?.price ?? 0;
    const p1 = verts[1]?.price ?? 0;
    const p2 = verts[2]?.price ?? 0;
    const p3 = verts[3]?.price ?? 0;
    const p4 = verts[4]?.price ?? 0;
    const p5 = verts[5]?.price ?? 0;

    const len1 = Math.abs(p1 - p0);
    const len2 = Math.abs(p2 - p1);
    const len3 = verts.length >= 4 ? Math.abs(p3 - p2) : 0;
    const len4 = verts.length >= 5 ? Math.abs(p4 - p3) : 0;
    const len5 = verts.length >= 6 ? Math.abs(p5 - p4) : 0;

    const maxImpulseLen = Math.max(1e-6, len1, len3, len5);
    const r2Pct = len1 > 0 ? Math.round((len2 / len1) * 1000) / 10 : 0;
    const r4Pct = len3 > 0 ? Math.round((len4 / len3) * 1000) / 10 : 0;

    return {
      len1,
      len3,
      len5,
      maxImpulseLen,
      r2Pct,
      r4Pct,
      hasW3: verts.length >= 4,
      hasW4: verts.length >= 5,
      hasW5: verts.length >= 6
    };
  }, [verts]);

  const handleApplyFix = (fix: WaveFixSuggestion) => {
    if (scenario.isLocked) return;
    const didPattern = Boolean(fix.targetPattern && onApplyPattern);
    const didVertices = Boolean(fix.updatedVertices && fix.updatedVertices.length > 0 && onApplyVertices);
    if (!didPattern && !didVertices) return;

    if (didPattern && fix.targetPattern) {
      onApplyPattern!(fix.targetPattern);
    }
    if (didVertices && fix.updatedVertices) {
      onApplyVertices!(fix.updatedVertices);
    }
    setAppliedBanner(fix.titleFa);
  };

  // SVG Radial Score Ring math
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - Math.max(0, Math.min(100, summary.validityScore)) / 100);
  const ringStroke = isFullyValid ? (hasWarnings ? '#f59e0b' : '#10b981') : '#f43f5e';

  const containerClasses = embedded
    ? 'flex flex-col flex-1 min-h-0 bg-transparent'
    : variant === 'overlay'
    ? 'bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82%]'
    : 'bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col';

  const formatDeltaLen = (n: number) => {
    if (n >= 1000) return Math.round(n).toLocaleString();
    if (n >= 10) return n.toFixed(2);
    return n.toFixed(4);
  };

  return (
    <div
      className={containerClasses}
      onMouseLeave={() => onHighlightLeg?.(null)}
      data-testid="rule-diagnostics-panel"
    >
      {/* Standalone Header (hidden when embedded inside ChartStudio unified Audit Window) */}
      {!embedded && (
        <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-[#0b1326] border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle cx="24" cy="24" r={radius} fill="none" className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="4" />
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  style={{ transition: 'stroke-dashoffset 250ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              </svg>
              <span
                className={`absolute text-[11px] font-black font-mono tabular-nums ${
                  isFullyValid ? (hasWarnings ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-300') : 'text-rose-600 dark:text-rose-300'
                }`}
              >
                {summary.validityScore}%
              </span>
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                {isFullyValid ? (
                  hasWarnings ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <h3
                  className={`text-xs font-bold leading-snug truncate ${
                    isFullyValid ? (hasWarnings ? 'text-amber-800 dark:text-amber-200' : 'text-emerald-800 dark:text-emerald-200') : 'text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {isFullyValid
                    ? hasWarnings
                      ? `ساختار معتبر · ${softFails.length} هشدار هندسی`
                      : 'ساختار کاملاً معتبر (قوانین الیوت پیشرفته)'
                    : `${hardFails.length} خطای بنیادین در ساختار`}
                </h3>
              </div>

              <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                  {scenario.name.split('(')[0].trim()}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-700 dark:text-cyan-300 font-medium whitespace-nowrap">
                  {PATTERN_LABELS_FA[summary.patternType].split('(')[0].trim()}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums whitespace-nowrap">
                  اطمینان {summary.confidenceScore}%
                </span>
                {summary.nonIdealPatternFlag?.isNonIdeal && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      data-testid="non-ideal-pattern-badge"
                      className={`font-semibold whitespace-nowrap ${
                        summary.nonIdealPatternFlag.category === 'ANTI_DIAGONAL'
                          ? 'text-fuchsia-700 dark:text-fuchsia-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {summary.nonIdealPatternFlag.category === 'ANTI_DIAGONAL'
                        ? 'آنتی‌قطری'
                        : summary.nonIdealPatternFlag.category === 'DIAGONAL'
                        ? 'قطری'
                        : 'غیرایده‌آل'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onRevalidate && (
              <button
                type="button"
                onClick={onRevalidate}
                title="ارزیابی مجدد قوانین"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center p-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="بستن پنل ارزیابی"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center p-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean Single-Row Segmented Tabs */}
      <div className="px-3 py-1.5 bg-slate-100/80 dark:bg-[#080d1a] border-b border-slate-200 dark:border-slate-800/90 grid grid-cols-3 gap-1 shrink-0 text-[11px]">
        <button
          type="button"
          onClick={() => setInnerTab('FIXES')}
          className={`min-h-[34px] sm:min-h-0 py-1.5 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            innerTab === 'FIXES'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900/80'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">تشخیص و اصلاح</span>
          {simulatedSuggestions.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums opacity-85">
              · {simulatedSuggestions.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setInnerTab('RULES')}
          className={`min-h-[34px] sm:min-h-0 py-1.5 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            innerTab === 'RULES'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900/80'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate font-mono tabular-nums">
            قوانین {summary.rules.filter(r => r.passed).length}/{summary.rules.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setInnerTab('PATTERNS')}
          className={`min-h-[34px] sm:min-h-0 py-1.5 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            innerTab === 'PATTERNS'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900/80'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">مقایسه ۱۵ الگو</span>
        </button>
      </div>

      {/* Scrollable Workspace Body */}
      <div className="overflow-y-auto p-3.5 space-y-4 flex-1 min-h-0">
        {appliedBanner && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-100 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">اصلاح «{appliedBanner}» اعمال و بازشماری شد.</span>
            </span>
            <button
              type="button"
              onClick={() => setAppliedBanner(null)}
              className="p-1 text-emerald-700 dark:text-emerald-300 hover:text-slate-900 dark:hover:text-white shrink-0"
              title="بستن اعلان"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Locked Scenario Guard Notice */}
        {scenario.isLocked && (
          <div className="px-3 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>سناریو قفل است؛ برای اعمال اصلاح‌ها قفل را باز کنید.</span>
            </span>
            {onUnlock && (
              <button
                type="button"
                onClick={onUnlock}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-900 dark:text-amber-100 text-[11px] font-bold shrink-0 whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>باز کردن قفل</span>
              </button>
            )}
          </div>
        )}

        {innerTab === 'FIXES' && (
          <div className="space-y-4">
            {/* Compact 3-Metric Verdict Strip (Single Flat Hairline Grid) */}
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950/60">
              <div className="px-3 py-2 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">امتیاز ساختار</div>
                <div
                  className={`text-sm font-black font-mono tabular-nums mt-0.5 ${
                    isFullyValid ? (hasWarnings ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-300') : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {summary.validityScore}%
                </div>
              </div>
              <div className="px-3 py-2 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">خطای بنیادین</div>
                <div
                  className={`text-sm font-black font-mono tabular-nums mt-0.5 ${
                    hardFails.length > 0 ? 'text-rose-600 dark:text-rose-300' : 'text-emerald-600 dark:text-emerald-300'
                  }`}
                >
                  {hardFails.length}
                </div>
              </div>
              <div className="px-3 py-2 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400">هشدار هندسی</div>
                <div
                  className={`text-sm font-black font-mono tabular-nums mt-0.5 ${
                    softFails.length > 0 ? 'text-amber-600 dark:text-amber-300' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {softFails.length}
                </div>
              </div>
            </div>

            {/* Non-Ideal Pattern Quick Conversion (Prioritized right at top if detected) */}
            {summary.nonIdealPatternFlag?.isNonIdeal && (
              <div
                data-testid="non-ideal-pattern-spotlight"
                className="p-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-slate-900/70 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{summary.nonIdealPatternFlag.labelFa}</span>
                  </span>
                  {summary.nonIdealPatternFlag.isDetected33333Diagonal && (
                    <span className="text-[10.5px] font-mono tabular-nums text-amber-700 dark:text-amber-300">
                      3-3-3-3-3
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {summary.nonIdealPatternFlag.reasonFa}
                </p>
                {summary.nonIdealPatternFlag.suggestedPattern &&
                  summary.nonIdealPatternFlag.suggestedPattern !== scenario.patternType &&
                  onApplyPattern && (
                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        disabled={scenario.isLocked}
                        onClick={() => {
                          if (scenario.isLocked) return;
                          const target = summary.nonIdealPatternFlag!.suggestedPattern!;
                          onApplyPattern(target);
                          setAppliedBanner(getPatternLabelShort(target));
                        }}
                        className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[11px] font-bold transition-colors whitespace-nowrap"
                      >
                        تبدیل به {getPatternLabelShort(summary.nonIdealPatternFlag.suggestedPattern)}
                      </button>
                    </div>
                  )}
              </div>
            )}

            {/* Recommended Auto-Fixes (Action-First) */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>اصلاح‌های پیشنهادی روی چارت</span>
                </h4>
                {simulatedSuggestions.length > 0 && (
                  <span className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {simulatedSuggestions.length} راهکار
                  </span>
                )}
              </div>

              {simulatedSuggestions.length > 0 ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800/80 bg-white dark:bg-slate-950/50 overflow-hidden">
                  {simulatedSuggestions.map(fix => (
                    <div key={fix.id} className="p-3 space-y-2 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5">
                            {fix.kind === 'MORPH_PATTERN' ? (
                              <GitCompare className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                            ) : (
                              <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <h5 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">{fix.titleFa}</h5>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {fix.descriptionFa}
                          </p>
                        </div>

                        <div className="text-left font-mono tabular-nums shrink-0">
                          <div
                            className={`text-xs font-black ${
                              fix.projectedValid ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'
                            }`}
                          >
                            {fix.projectedScore}%
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {fix.deltaScore > 0 ? `+${fix.deltaScore}%` : fix.projectedValid ? 'معتبر' : 'بهبود'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                        <span className="text-[10.5px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300 leading-relaxed">
                          {fix.previewDiffFa}
                        </span>
                        <button
                          type="button"
                          disabled={scenario.isLocked}
                          onClick={() => handleApplyFix(fix)}
                          className="min-h-[36px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>اعمال اصلاح</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : !isFullyValid ? (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  برای رفع این خطا، نقاط موج را مستقیماً روی چارت جابجا کنید یا از تب «مقایسه ۱۵ الگو» الگوی سازگارتر را انتخاب نمایید.
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-100 text-[11px] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>تمامی قوانین بنیادین برقرار هستند و نیازی به اصلاح اجباری نیست.</span>
                </div>
              )}
            </section>

            {/* Violated Rules Spotlight */}
            {(hardFails.length > 0 || softFails.length > 0) && (
              <section className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800/80">
                <div className="flex items-center justify-between text-xs">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200">موارد نیازمند بررسی</h4>
                  <span className="font-mono text-[10.5px] text-rose-600 dark:text-rose-300 tabular-nums">
                    {hardFails.length} خطا · {softFails.length} هشدار
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800/80 bg-white dark:bg-slate-950/50 overflow-hidden">
                  {[...hardFails, ...softFails].map(rule => {
                    const legIdx = getLegIndexForRuleId(rule.ruleId);
                    return (
                      <div
                        key={`fail-${rule.ruleId}`}
                        onMouseEnter={() => {
                          if (legIdx !== null) onHighlightLeg?.(legIdx);
                        }}
                        onMouseLeave={() => onHighlightLeg?.(null)}
                        className="p-3 space-y-1 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            {rule.type === 'HARD' ? (
                              <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <span className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              {rule.nameFa}
                            </span>
                          </div>
                          {rule.conceptId && (
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {rule.conceptId}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pr-6">
                          {rule.messageFa}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {innerTab === 'RULES' && (
          <div className="space-y-4">
            {/* Geometric Wave Ratio Telemetry (Clean Flat Table/Bars) */}
            {waveMetrics && (
              <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950/50 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">هندسه و نسبت طول امواج</span>
                  <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums text-[11px]">
                    ابطال: {summary.invalidationPrice.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="text-slate-500 dark:text-slate-400">موج ۱</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatDeltaLen(waveMetrics.len1)}</span>
                    </div>
                    <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-500 dark:bg-sky-400"
                        style={{ width: `${Math.max(8, (waveMetrics.len1 / waveMetrics.maxImpulseLen) * 100)}%` }}
                      />
                    </div>
                  </div>
                  {waveMetrics.hasW3 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="text-slate-500 dark:text-slate-400">موج ۳</span>
                        <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-300">{formatDeltaLen(waveMetrics.len3)}</span>
                      </div>
                      <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 dark:bg-emerald-400"
                          style={{ width: `${Math.max(8, (waveMetrics.len3 / waveMetrics.maxImpulseLen) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {waveMetrics.hasW5 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="text-slate-500 dark:text-slate-400">موج ۵</span>
                        <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-300">{formatDeltaLen(waveMetrics.len5)}</span>
                      </div>
                      <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 dark:bg-indigo-400"
                          style={{ width: `${Math.max(8, (waveMetrics.len5 / waveMetrics.maxImpulseLen) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums pt-1 border-t border-slate-200 dark:border-slate-800/80 flex-wrap">
                  <span className="text-slate-500 dark:text-slate-400">
                    اصلاح ۲/۱:{' '}
                    <strong className={waveMetrics.r2Pct >= 100 ? 'text-rose-600 dark:text-rose-400' : 'text-cyan-700 dark:text-cyan-300'}>
                      {waveMetrics.r2Pct}%
                    </strong>
                  </span>
                  {waveMetrics.hasW4 && (
                    <span className="text-slate-500 dark:text-slate-400">
                      اصلاح ۴/۳: <strong className="text-cyan-700 dark:text-cyan-300">{waveMetrics.r4Pct}%</strong>
                    </span>
                  )}
                </div>
              </section>
            )}

            {hardRules.length > 0 && (
              <section className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>قوانین بنیادین و فرکتالی</span>
                  <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {hardRules.filter(r => r.passed).length}/{hardRules.length} موفق
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800/80 bg-white dark:bg-slate-950/50 overflow-hidden">
                  {hardRules.map(rule => (
                    <div
                      key={rule.ruleId}
                      onMouseEnter={() => {
                        const l = getLegIndexForRuleId(rule.ruleId);
                        if (!rule.passed && l !== null) onHighlightLeg?.(l);
                      }}
                      onMouseLeave={() => onHighlightLeg?.(null)}
                      className={`p-3 space-y-1 ${!rule.passed ? 'bg-rose-50/70 dark:bg-rose-950/20' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-start gap-2 min-w-0">
                          {rule.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <span className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 leading-snug">
                            {rule.nameFa}
                          </span>
                        </span>
                        <span
                          className={`font-mono tabular-nums text-[10.5px] font-bold shrink-0 ${
                            rule.passed ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'
                          }`}
                        >
                          {rule.score}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pr-6">{rule.messageFa}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {softAndFibRules.length > 0 && (
              <section className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>نسبت‌های فیبوناچی و چگالی</span>
                  <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {softAndFibRules.filter(r => r.passed).length}/{softAndFibRules.length} مطلوب
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800/80 bg-white dark:bg-slate-950/50 overflow-hidden">
                  {softAndFibRules.map(rule => (
                    <div
                      key={rule.ruleId}
                      className={`p-3 space-y-1 ${!rule.passed ? 'bg-amber-50/70 dark:bg-amber-950/15' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-start gap-2 min-w-0">
                          {rule.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <span className="text-[11.5px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {rule.nameFa}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0">
                          {rule.score}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pr-6">{rule.messageFa}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {innerTab === 'PATTERNS' && (
          <div className="space-y-3">
            {summary.unifiedDetection && (
              <UnifiedPatternDetectionSummary
                report={summary.unifiedDetection}
                isLocked={scenario.isLocked}
                variant="compact"
                onApplyPattern={
                  onApplyPattern
                    ? pattern => {
                        onApplyPattern(pattern);
                        setAppliedBanner(PATTERN_LABELS_FA[pattern].split('(')[0].trim());
                      }
                    : undefined
                }
              />
            )}

            <AllPatternsEvaluationMatrix
              evaluations={allPatternEvaluations}
              currentPattern={scenario.patternType}
              isLocked={scenario.isLocked}
              onApplyPattern={
                onApplyPattern
                  ? pattern => {
                      onApplyPattern(pattern);
                      setAppliedBanner(PATTERN_LABELS_FA[pattern].split('(')[0].trim());
                    }
                  : undefined
              }
              compact
            />
          </div>
        )}
      </div>
    </div>
  );
};

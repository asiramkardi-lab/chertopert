/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Rule Diagnostics & Interactive Auto-Fix Panel
 * Evaluates wave counts against Bahari Elliott Wave rules, simulates after-fix scores,
 * pinpoints violations, and applies pattern morphs + candle-snapped vertex fixes reliably.
 */

import React, { useMemo, useState } from 'react';
import { Candle, PatternFamily, WaveRole, WaveScenario, WaveVertex } from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  ValidationSummary,
  WaveFixSuggestion
} from '../engine/rulesEngine';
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
  variant = 'overlay'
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
        const nextVerts = fix.updatedVertices || scenario.vertices;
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

    // Apply BOTH pattern morph and vertex adjustments together when present
    if (didPattern && fix.targetPattern) {
      onApplyPattern!(fix.targetPattern);
    }
    if (didVertices && fix.updatedVertices) {
      onApplyVertices!(fix.updatedVertices);
    }
    setAppliedBanner(fix.titleFa);
    if (onRevalidate) {
      setTimeout(() => onRevalidate(), 0);
    }
  };

  // SVG Radial Score Ring math
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - Math.max(0, Math.min(100, summary.validityScore)) / 100);
  const ringStroke = isFullyValid ? (hasWarnings ? '#f59e0b' : '#10b981') : '#f43f5e';

  const containerClasses =
    variant === 'overlay'
      ? 'bg-[#080f1e]/95 backdrop-blur-xl border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82%]'
      : 'border rounded-2xl overflow-hidden flex flex-col bg-[#080f1e]/95';

  const borderTone = isFullyValid
    ? hasWarnings
      ? 'border-amber-500/45 shadow-amber-950/30'
      : 'border-emerald-500/50 shadow-emerald-950/30'
    : 'border-rose-500/55 shadow-rose-950/40';

  const formatDeltaLen = (n: number) => {
    if (n >= 1000) return Math.round(n).toLocaleString();
    if (n >= 10) return n.toFixed(2);
    return n.toFixed(4);
  };

  return (
    <div
      className={`${containerClasses} ${borderTone}`}
      onMouseLeave={() => onHighlightLeg?.(null)}
      data-testid="rule-diagnostics-panel"
    >
      {/* Hero Verdict Header */}
      <div
        className={`px-3 sm:px-3.5 py-2.5 border-b flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shrink-0 ${
          isFullyValid
            ? hasWarnings
              ? 'bg-gradient-to-l from-amber-950/45 via-slate-900/90 to-slate-900/90 border-amber-500/25'
              : 'bg-gradient-to-l from-emerald-950/50 via-slate-900/90 to-slate-900/90 border-emerald-500/25'
            : 'bg-gradient-to-l from-rose-950/55 via-slate-900/90 to-slate-900/90 border-rose-500/30'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 60 60">
              <circle cx="30" cy="30" r={radius} fill="none" stroke="#1e293b" strokeWidth="4.5" />
              <circle
                cx="30"
                cy="30"
                r={radius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                style={{ transition: 'stroke-dashoffset 350ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span
                className={`text-xs font-black font-mono tabular-nums ${
                  isFullyValid ? (hasWarnings ? 'text-amber-300' : 'text-emerald-300') : 'text-rose-300'
                }`}
              >
                {summary.validityScore}%
              </span>
            </div>
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5">
              {isFullyValid ? (
                hasWarnings ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <h3
                className={`text-xs font-bold leading-snug truncate ${
                  isFullyValid ? (hasWarnings ? 'text-amber-200' : 'text-emerald-200') : 'text-rose-200'
                }`}
              >
                {isFullyValid
                  ? hasWarnings
                    ? `ساختار معتبر (${softFails.length} هشدار هندسی)`
                    : 'ساختار کاملاً معتبر (قوانین بهاری)'
                  : `${hardFails.length} خطای بنیادین در ساختار`}
              </h3>
            </div>

            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-300 flex-wrap">
              <span className="font-semibold text-white truncate max-w-[135px]">
                {scenario.name.split('(')[0].trim()}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-cyan-300 font-medium">
                {PATTERN_LABELS_FA[summary.patternType].split('(')[0].trim()}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-slate-400">
                اطمینان {summary.confidenceScore}%
              </span>
              {summary.nonIdealPatternFlag?.isNonIdeal && (
                <span
                  data-testid="non-ideal-pattern-badge"
                  className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${
                    summary.nonIdealPatternFlag.category === 'ANTI_DIAGONAL'
                      ? 'bg-fuchsia-950/60 border-fuchsia-500/50 text-fuchsia-200'
                      : 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                  }`}
                >
                  {summary.nonIdealPatternFlag.category === 'ANTI_DIAGONAL'
                    ? 'آنتی‌قطری'
                    : summary.nonIdealPatternFlag.category === 'DIAGONAL'
                    ? 'قطری'
                    : 'غیرایده‌آل'}
                </span>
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
              className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="بستن پنل ارزیابی"
              className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs for Clean Progressive Disclosure */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-slate-800 grid grid-cols-3 gap-1 shrink-0 text-[10.5px]">
        <button
          type="button"
          onClick={() => setInnerTab('FIXES')}
          className={`py-1.5 px-2 rounded-lg font-semibold flex items-center justify-center gap-1 transition-colors ${
            innerTab === 'FIXES'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Wand2 className="w-3 h-3 shrink-0" />
          <span className="truncate">اصلاح و تشخیص</span>
          {simulatedSuggestions.length > 0 && (
            <span className="font-mono text-[9.5px] bg-amber-500/25 text-amber-200 px-1 rounded tabular-nums">
              {simulatedSuggestions.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setInnerTab('RULES')}
          className={`py-1.5 px-2 rounded-lg font-semibold flex items-center justify-center gap-1 transition-colors ${
            innerTab === 'RULES'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span className="truncate">
            قوانین ({summary.rules.filter(r => r.passed).length}/{summary.rules.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setInnerTab('PATTERNS')}
          className={`py-1.5 px-2 rounded-lg font-semibold flex items-center justify-center gap-1 transition-colors ${
            innerTab === 'PATTERNS'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <GitCompare className="w-3 h-3 shrink-0" />
          <span className="truncate">۱۵ الگو</span>
        </button>
      </div>

      {/* Scrollable Diagnostic Body */}
      <div className="overflow-y-auto p-3 sm:p-3.5 space-y-3 flex-1 min-h-0">
        {appliedBanner && (
          <div className="p-2.5 rounded-xl bg-emerald-950/45 border border-emerald-500/45 text-emerald-100 text-[11px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">اصلاح «{appliedBanner}» روی چارت اعمال و بازشماری شد.</span>
            </span>
            <button
              type="button"
              onClick={() => setAppliedBanner(null)}
              className="text-emerald-300 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Locked Scenario Guard Notice with 1-Click Unlock */}
        {scenario.isLocked && (
          <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200 text-[11px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>سناریو قفل است؛ برای اعمال خودکار اصلاح‌ها قفل را باز کنید.</span>
            </span>
            {onUnlock && (
              <button
                type="button"
                onClick={onUnlock}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-100 text-[10.5px] font-bold shrink-0"
              >
                <Unlock className="w-3 h-3" />
                <span>باز کردن قفل</span>
              </button>
            )}
          </div>
        )}

        {innerTab === 'FIXES' && (
          <>
            {/* Violated Rules Spotlight (so user immediately sees WHY it failed before fixing) */}
            {(hardFails.length > 0 || softFails.length > 0) && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                  <span>موارد نیازمند توجه</span>
                  <span className="font-mono text-[10px] text-rose-300 tabular-nums">
                    {hardFails.length} خطا · {softFails.length} هشدار
                  </span>
                </div>
                {[...hardFails, ...softFails].map(rule => {
                  const legIdx = getLegIndexForRuleId(rule.ruleId);
                  return (
                    <div
                      key={`fail-${rule.ruleId}`}
                      onMouseEnter={() => {
                        if (legIdx !== null) onHighlightLeg?.(legIdx);
                      }}
                      onMouseLeave={() => onHighlightLeg?.(null)}
                      className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                        rule.type === 'HARD'
                          ? 'bg-rose-950/35 border-rose-500/45 text-rose-100'
                          : 'bg-amber-950/25 border-amber-500/35 text-amber-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="flex items-center gap-1.5 min-w-0">
                          {rule.type === 'HARD' ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span className="truncate">{rule.nameFa}</span>
                        </span>
                        {rule.conceptId && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-[9.5px] font-mono shrink-0">
                            {rule.conceptId}
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] opacity-90 leading-relaxed pr-5">{rule.messageFa}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Executable Smart Auto-Fix Proposals with Real Before -> After Simulation */}
            {simulatedSuggestions.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Wand2 className="w-4 h-4 text-amber-400" />
                    <span>اصلاح‌های قابل اعمال روی چارت ({simulatedSuggestions.length})</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {simulatedSuggestions.map(fix => (
                    <div
                      key={fix.id}
                      className={`p-3 rounded-xl border transition-colors space-y-2 ${
                        fix.projectedValid
                          ? 'bg-gradient-to-l from-emerald-950/30 via-slate-900/95 to-slate-900/95 border-emerald-500/45'
                          : 'bg-gradient-to-l from-amber-950/25 via-slate-900/95 to-slate-900/95 border-amber-500/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {fix.kind === 'MORPH_PATTERN' ? (
                              <GitCompare className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            ) : (
                              <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <h4 className="text-xs font-bold text-white">{fix.titleFa}</h4>
                          </div>
                          <p className="text-[10.5px] text-slate-300 leading-relaxed">{fix.descriptionFa}</p>
                        </div>

                        <div className="text-left font-mono tabular-nums shrink-0 bg-slate-950/90 border border-slate-800 rounded-lg px-2 py-1">
                          <div className="text-[11px] font-black text-emerald-300">
                            {fix.projectedScore}%
                          </div>
                          <div className="text-[9.5px] text-slate-400">
                            {fix.deltaScore > 0 ? `+${fix.deltaScore}%` : fix.projectedValid ? 'معتبر' : 'شبیه‌سازی'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 flex-wrap">
                        <span className="text-[10px] font-mono tabular-nums text-cyan-300 bg-slate-950/80 border border-slate-800 px-2 py-0.5 rounded-md truncate max-w-full">
                          {fix.previewDiffFa}
                        </span>

                        <button
                          type="button"
                          disabled={scenario.isLocked}
                          onClick={() => handleApplyFix(fix)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold transition-colors shadow-lg shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>اعمال اصلاح</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : !isFullyValid ? (
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
                برای رفع این خطا، نقاط موج را مستقیماً روی چارت جابجا کنید یا از تب «۱۵ الگو» الگوی سازگارتر را انتخاب نمایید.
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/35 text-emerald-100 text-[11px] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>تمامی قوانین بنیادین پاس شده‌اند؛ نیازی به تغییر اجباری نیست.</span>
              </div>
            )}

            {/* Non-Ideal Pattern Spotlight */}
            {summary.nonIdealPatternFlag?.isNonIdeal && (
              <div
                data-testid="non-ideal-pattern-spotlight"
                className={`p-3 rounded-xl border text-[11px] space-y-2 ${
                  summary.nonIdealPatternFlag.category === 'ANTI_DIAGONAL'
                    ? 'bg-fuchsia-950/30 border-fuchsia-500/45 text-fuchsia-100'
                    : 'bg-amber-950/30 border-amber-500/45 text-amber-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap font-bold">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{summary.nonIdealPatternFlag.labelFa}</span>
                  </span>
                  {summary.nonIdealPatternFlag.isDetected33333Diagonal && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-amber-500/40 text-amber-300 font-mono text-[10px]">
                      3-3-3-3-3
                    </span>
                  )}
                </div>
                <p className="text-[10.5px] opacity-90 leading-relaxed">{summary.nonIdealPatternFlag.reasonFa}</p>
                {summary.nonIdealPatternFlag.suggestedPattern &&
                  summary.nonIdealPatternFlag.suggestedPattern !== scenario.patternType &&
                  onApplyPattern && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={scenario.isLocked}
                        onClick={() => {
                          onApplyPattern(summary.nonIdealPatternFlag!.suggestedPattern!);
                          if (onRevalidate) setTimeout(() => onRevalidate(), 0);
                        }}
                        className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[10.5px] font-bold transition-colors"
                      >
                        تبدیل به {PATTERN_LABELS_FA[summary.nonIdealPatternFlag.suggestedPattern].split('(')[0].trim()}
                      </button>
                    </div>
                  )}
              </div>
            )}
          </>
        )}

        {innerTab === 'RULES' && (
          <div className="space-y-3">
            {/* Geometric Wave Ratio Telemetry */}
            {waveMetrics && (
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-200">هندسه و نسبت طول امواج</span>
                  <span className="text-slate-400 font-mono tabular-nums">
                    ابطال: {summary.invalidationPrice.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800/80">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                      <span>موج ۱</span>
                      <span className="font-mono tabular-nums text-slate-200">{formatDeltaLen(waveMetrics.len1)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-400 rounded-full"
                        style={{ width: `${Math.max(8, (waveMetrics.len1 / waveMetrics.maxImpulseLen) * 100)}%` }}
                      />
                    </div>
                  </div>
                  {waveMetrics.hasW3 && (
                    <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800/80">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                        <span>موج ۳</span>
                        <span className="font-mono tabular-nums text-emerald-300">{formatDeltaLen(waveMetrics.len3)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 rounded-full"
                          style={{ width: `${Math.max(8, (waveMetrics.len3 / waveMetrics.maxImpulseLen) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {waveMetrics.hasW5 && (
                    <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800/80">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                        <span>موج ۵</span>
                        <span className="font-mono tabular-nums text-indigo-300">{formatDeltaLen(waveMetrics.len5)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-400 rounded-full"
                          style={{ width: `${Math.max(8, (waveMetrics.len5 / waveMetrics.maxImpulseLen) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 text-[10.5px] font-mono tabular-nums flex-wrap">
                  <span className="text-slate-400">
                    اصلاح ۲/۱:{' '}
                    <strong className={waveMetrics.r2Pct >= 100 ? 'text-rose-400' : 'text-cyan-300'}>
                      {waveMetrics.r2Pct}%
                    </strong>
                  </span>
                  {waveMetrics.hasW4 && (
                    <span className="text-slate-400">
                      اصلاح ۴/۳: <strong className="text-cyan-300">{waveMetrics.r4Pct}%</strong>
                    </span>
                  )}
                </div>
              </div>
            )}

            {hardRules.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                  <span>قوانین بنیادین و فرکتالی</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {hardRules.filter(r => r.passed).length}/{hardRules.length} موفق
                  </span>
                </div>
                {hardRules.map(rule => (
                  <div
                    key={rule.ruleId}
                    onMouseEnter={() => {
                      const l = getLegIndexForRuleId(rule.ruleId);
                      if (!rule.passed && l !== null) onHighlightLeg?.(l);
                    }}
                    onMouseLeave={() => onHighlightLeg?.(null)}
                    className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                      rule.passed
                        ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-100'
                        : 'bg-rose-950/45 border-rose-500/55 text-rose-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="flex items-center gap-1.5 min-w-0">
                        {rule.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                        <span className="truncate">{rule.nameFa}</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums text-[10px] font-bold shrink-0 ${
                          rule.passed ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {rule.score}%
                      </span>
                    </div>
                    <p className="text-[10.5px] opacity-90 leading-relaxed pr-5">{rule.messageFa}</p>
                  </div>
                ))}
              </div>
            )}

            {softAndFibRules.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                  <span>نسبت‌های فیبوناچی و چگالی</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {softAndFibRules.filter(r => r.passed).length}/{softAndFibRules.length} مطلوب
                  </span>
                </div>
                {softAndFibRules.map(rule => (
                  <div
                    key={rule.ruleId}
                    className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                      rule.passed
                        ? 'bg-slate-900/75 border-slate-800 text-slate-200'
                        : 'bg-amber-950/25 border-amber-500/35 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span className="flex items-center gap-1.5 min-w-0">
                        {rule.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        <span className="truncate">{rule.nameFa}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[10px] opacity-85 shrink-0">{rule.score}%</span>
                    </div>
                    <p className="text-[10.5px] opacity-85 leading-relaxed pr-5">{rule.messageFa}</p>
                  </div>
                ))}
              </div>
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
                        if (onRevalidate) setTimeout(() => onRevalidate(), 0);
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
                      if (onRevalidate) setTimeout(() => onRevalidate(), 0);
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

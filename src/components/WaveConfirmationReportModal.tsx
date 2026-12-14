/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Comprehensive Elliott Wave Confirmation Report Modal
 * Powered by RulesEngine.generateWaveConfirmationReport
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Candle,
  PatternFamily,
  WaveRole,
  WaveScenario
} from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  WaveConfirmationBullet,
  WaveConfirmationReport
} from '../engine/rulesEngine';
import { getPatternLabelShort } from '../engine/patternDrawingTools';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  GitMerge,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  XCircle
} from 'lucide-react';

interface WaveConfirmationReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  scenario: WaveScenario;
  scenarios?: WaveScenario[];
  onSelectScenario?: (scenarioId: string) => void;
  candles?: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  timeframe?: string;
  onApplyPattern?: (pattern: PatternFamily, targetScenarioId?: string) => void;
}

const CATEGORY_LABEL_FA: Record<WaveConfirmationBullet['category'], string> = {
  HARD_RULE: 'قانون بنیادین',
  STRUCTURE: 'ساختار الگو',
  FIBONACCI: 'تناسب فیبوناچی',
  CONFIRMATION: 'تثبیت پیوت',
  MOMENTUM: 'مومنتوم و واگرایی',
  PATTERN: 'اولویت و الگو',
  RISK: 'حد ابطال و ریسک',
  SEQUENCE: 'توالی چندفازی'
};

const SEVERITY_LABEL_FA: Record<'HIGH' | 'MEDIUM' | 'LOW', string> = {
  HIGH: 'اولویت بالا',
  MEDIUM: 'اولویت متوسط',
  LOW: 'هشدار جزئی'
};

function formatReportAsPlainText(report: WaveConfirmationReport): string {
  const lines: string[] = [];
  lines.push(`گزارش جامع تأییدیه امواج — ${report.scenarioName}`);
  lines.push(
    `الگو: ${report.patternLabelFa} | جهت: ${report.direction === 'BULLISH' ? 'صعودی' : 'نزولی'} | تایم‌فریم: ${report.timeframe}`
  );
  lines.push(
    `وضعیت تأییدیه: ${report.statusLabelFa} (امتیاز ${report.confirmationScore}٪)`
  );
  lines.push(
    `قوانین بنیادین: ${report.hardPassedCount}/${report.hardTotalCount} | امواج تثبیت‌شده: ${report.confirmedWavesCount}/${report.totalWavesCount} | سطح ابطال: ${report.invalidationPrice.toLocaleString()} (فاصله ${report.invalidationDistancePct}٪)`
  );
  if (report.sequencePhases && report.sequencePhases.length >= 2) {
    lines.push('');
    lines.push('توالی فازهای پیوسته:');
    report.sequencePhases.forEach((ph, idx) => {
      lines.push(
        `  ${idx + 1}. ${ph.labelFa} (${ph.role === 'MOTIVE' ? 'اصلی' : 'اصلاحی'} · ${ph.subwaveSignature})`
      );
    });
  }
  lines.push('');
  lines.push(`نقاط قوت ساختار الیوتی (${report.strengths.length} مورد):`);
  if (report.strengths.length === 0) {
    lines.push('  - موردی ثبت نشد.');
  } else {
    report.strengths.forEach((item, i) => {
      lines.push(`  ${i + 1}. [${CATEGORY_LABEL_FA[item.category]}] ${item.titleFa}`);
      lines.push(`     ${item.detailFa}`);
    });
  }
  lines.push('');
  lines.push(`نقاط ضعف و هشدارهای ساختاری (${report.weaknesses.length} مورد):`);
  if (report.weaknesses.length === 0) {
    lines.push('  - هیچ نقطه ضعفی مشاهده نشد.');
  } else {
    report.weaknesses.forEach((item, i) => {
      const sev = item.severity ? ` · ${SEVERITY_LABEL_FA[item.severity]}` : '';
      lines.push(`  ${i + 1}. [${CATEGORY_LABEL_FA[item.category]}${sev}] ${item.titleFa}`);
      lines.push(`     ${item.detailFa}`);
    });
  }
  lines.push('');
  lines.push('وضعیت تأییدیه تک‌تک امواج:');
  report.waveConfirmations.forEach(leg => {
    lines.push(
      `  • ${leg.legLabel} (${leg.role === 'MOTIVE' ? 'اصلی' : 'اصلاحی'}): ${leg.summaryFa}`
    );
  });
  lines.push('');
  lines.push(`جمع‌بندی: ${report.summaryVerdictFa}`);
  lines.push(`پیشنهاد عملی: ${report.recommendedActionFa}`);
  return lines.join('\n');
}

export const WaveConfirmationReportModal: React.FC<WaveConfirmationReportModalProps> = ({
  isOpen,
  onClose,
  scenario,
  scenarios,
  onSelectScenario,
  candles = [],
  parentRole = 'ROOT',
  parentWaveLabel = '',
  timeframe = '1D',
  onApplyPattern
}) => {
  const [refreshTick, setRefreshTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const [viewedScenarioId, setViewedScenarioId] = useState<string>(scenario.id);

  useEffect(() => {
    setViewedScenarioId(scenario.id);
  }, [scenario.id, isOpen]);

  const viewedScenario = useMemo(() => {
    if (scenarios && scenarios.length > 0) {
      return scenarios.find(s => s.id === viewedScenarioId) || scenario;
    }
    return scenario;
  }, [scenarios, viewedScenarioId, scenario]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const report = useMemo(() => {
    // refreshTick triggers recalculation explicitly when user presses refresh
    void refreshTick;
    return RulesEngine.generateWaveConfirmationReport(viewedScenario, {
      candles,
      parentRole,
      parentWaveLabel,
      timeframe: viewedScenario.timeframe || timeframe
    });
  }, [viewedScenario, candles, parentRole, parentWaveLabel, timeframe, refreshTick]);

  if (!isOpen) return null;

  const handleCopyText = async () => {
    const text = formatReportAsPlainText(report);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      setCopied(false);
    }
  };

  const StatusIcon =
    report.confirmationStatus === 'CONFIRMED'
      ? ShieldCheck
      : report.confirmationStatus === 'CONDITIONAL'
      ? AlertTriangle
      : ShieldAlert;

  const statusTextColor =
    report.confirmationStatus === 'CONFIRMED'
      ? 'text-emerald-600 dark:text-emerald-300'
      : report.confirmationStatus === 'CONDITIONAL'
      ? 'text-amber-600 dark:text-amber-300'
      : 'text-rose-600 dark:text-rose-300';

  const statusBorderColor =
    report.confirmationStatus === 'CONFIRMED'
      ? 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-950/20'
      : report.confirmationStatus === 'CONDITIONAL'
      ? 'border-amber-200 dark:border-amber-500/35 bg-amber-50/75 dark:bg-amber-950/20'
      : 'border-rose-200 dark:border-rose-500/35 bg-rose-50/75 dark:bg-rose-950/20';

  return (
    <div
      data-testid="wave-confirmation-report-backdrop"
      onClick={onClose}
      dir="rtl"
      className="fixed inset-0 z-50 bg-slate-900/45 dark:bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wave-confirmation-report-title"
        data-testid="wave-confirmation-report-modal"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-xl bg-white dark:bg-[#080f1e] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden fei-sheet-up sm:animate-none pb-safe sm:pb-0"
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 shrink-0" />
        {/* Header Bar */}
        <div className="px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1324] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <ClipboardCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <h2
                id="wave-confirmation-report-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
              >
                گزارش جامع تأییدیه امواج
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: viewedScenario.color }}
              />
              <span className="text-slate-800 dark:text-slate-200 font-semibold truncate max-w-[200px] sm:max-w-[260px]">
                {report.scenarioName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{report.patternLabelFa}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {report.direction === 'BULLISH' ? (
                  <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                )}
                {report.direction === 'BULLISH' ? 'صعودی' : 'نزولی'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">تایم {report.timeframe}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRefreshTick(t => t + 1)}
              title="محاسبه مجدد گزارش بر اساس آخرین داده‌ها"
              className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>بروزرسانی</span>
            </button>

            <button
              type="button"
              data-testid="copy-wave-confirmation-report-btn"
              onClick={handleCopyText}
              className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-emerald-700 dark:text-emerald-300">کپی شد</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">کپی گزارش متنی</span>
                  <span className="sm:hidden">کپی</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="close-wave-confirmation-report-btn"
              onClick={onClose}
              aria-label="بستن گزارش"
              className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Per-Scenario Selector Strip (when multiple scenarios exist) */}
        {scenarios && scenarios.length > 1 && (
          <div
            data-testid="wave-report-scenario-switcher"
            className="px-4 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-slate-100/70 dark:bg-slate-950/70 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0"
          >
            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 ml-1">
              گزارش مجزای سناریوها:
            </span>
            {scenarios.map(sc => {
              const isSelected = sc.id === viewedScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  data-testid={`wave-report-switch-${sc.id}`}
                  onClick={() => {
                    setViewedScenarioId(sc.id);
                    onSelectScenario?.(sc.id);
                  }}
                  className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                      : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: sc.color }}
                  />
                  <span className="max-w-[160px] truncate">{sc.name}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isSelected ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {sc.validityScore}٪
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable Content */}
        <div key={viewedScenario.id} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          {/* Top Verdict + Flat KPI Metrics */}
          <div className={`rounded-xl border p-4 space-y-3 ${statusBorderColor}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <StatusIcon className={`w-5 h-5 mt-0.5 shrink-0 ${statusTextColor}`} />
                <div className="space-y-1 min-w-0">
                  <div className={`text-sm font-bold ${statusTextColor}`}>
                    {report.statusLabelFa}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {report.summaryVerdictFa}
                  </p>
                </div>
              </div>

              <div className="text-left shrink-0">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">امتیاز تأییدیه</div>
                <div className={`text-2xl font-bold font-mono tabular-nums ${statusTextColor}`}>
                  {report.confirmationScore}٪
                </div>
              </div>
            </div>

            <div
              className="h-1.5 rounded bg-slate-200 dark:bg-slate-950/90 overflow-hidden"
              role="progressbar"
              aria-valuenow={report.confirmationScore}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="نمره تأییدیه سناریو"
            >
              <div
                className={`h-full rounded transition-all duration-500 ease-out motion-reduce:transition-none ${
                  report.confirmationStatus === 'CONFIRMED'
                    ? 'bg-emerald-500'
                    : report.confirmationStatus === 'CONDITIONAL'
                    ? 'bg-amber-400'
                    : 'bg-rose-500'
                }`}
                style={{ width: `${Math.max(4, Math.min(100, report.confirmationScore))}%` }}
              />
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">قوانین بنیادین</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {report.hardPassedCount} / {report.hardTotalCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">امواج تثبیت‌شده</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {report.confirmedWavesCount} / {report.totalWavesCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">سطح ابطال سناریو</div>
                <div className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-300 mt-0.5">
                  {report.invalidationPrice.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">فاصله تا ابطال</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {report.invalidationDistancePct}٪
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-950 dark:text-white">اقدام پیشنهادی:</strong> {report.recommendedActionFa}
              </span>
              {report.suggestedPattern &&
                report.suggestedPattern !== report.patternType &&
                onApplyPattern && (
                  <button
                    type="button"
                    disabled={viewedScenario.isLocked}
                    data-testid="confirmation-apply-suggested-pattern-btn"
                    onClick={() =>
                      !viewedScenario.isLocked && onApplyPattern(report.suggestedPattern!, viewedScenario.id)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>تغییر به {getPatternLabelShort(report.suggestedPattern)}</span>
                  </button>
                )}
            </div>
          </div>

          {/* Sequential Multi-Phase Summary (when scenario chains Motive + Corrective phases) */}
          {report.sequencePhases && report.sequencePhases.length >= 2 && (
            <div className="border-y border-slate-200 dark:border-slate-800 py-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-700 dark:text-cyan-300">
                <GitMerge className="w-4 h-4 shrink-0" />
                <span>توالی چندفازی امواج پیشرو و اصلاحی ({report.sequencePhases.length} فاز)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {report.sequencePhases.map(phase => (
                  <div
                    key={`${phase.phaseIndex}-${phase.labelFa}`}
                    className="py-1.5 border-b sm:border-b-0 sm:border-l last:border-0 border-slate-200 dark:border-slate-800/80 pl-2 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{phase.labelFa}</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {phase.subwaveSignature}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {phase.role === 'MOTIVE' ? 'فاز پیشرو (اصلی)' : 'فاز اصلاحی'} ·{' '}
                      {PATTERN_LABELS_FA[phase.patternType] || phase.patternType} ·{' '}
                      {phase.direction === 'BULLISH' ? 'صعودی' : 'نزولی'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strengths & Weaknesses Two-Column Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Strengths */}
            <section aria-labelledby="confirmation-strengths-heading" className="min-w-0">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                <h3
                  id="confirmation-strengths-heading"
                  className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>نقاط قوت ساختار الیوتی</span>
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {report.strengths.length} مورد
                </span>
              </div>

              {report.strengths.length === 0 ? (
                <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                  در حال حاضر نقطه قوت تأییدشده‌ای برای این شمارش ثبت نشده است.
                </p>
              ) : (
                <ul
                  data-testid="wave-confirmation-strengths-list"
                  className="divide-y divide-slate-200 dark:divide-slate-800/80"
                >
                  {report.strengths.map(item => (
                    <li key={item.id} className="py-3 space-y-1">
                      <div className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.titleFa}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            {CATEGORY_LABEL_FA[item.category]}
                            {item.conceptId ? ` · کد ${item.conceptId}` : ''}
                          </div>
                          <p className="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed pt-0.5">
                            {item.detailFa}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Weaknesses */}
            <section aria-labelledby="confirmation-weaknesses-heading" className="min-w-0">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                <h3
                  id="confirmation-weaknesses-heading"
                  className="flex items-center gap-2 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300"
                >
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>نقاط ضعف و هشدارهای ساختاری</span>
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {report.weaknesses.length} مورد
                </span>
              </div>

              {report.weaknesses.length === 0 ? (
                <div
                  data-testid="wave-confirmation-no-weaknesses"
                  className="py-4 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>هیچ نقطه ضعف یا نقض قانونی در این شمارش مشاهده نشد.</span>
                </div>
              ) : (
                <ul
                  data-testid="wave-confirmation-weaknesses-list"
                  className="divide-y divide-slate-200 dark:divide-slate-800/80"
                >
                  {report.weaknesses.map(item => {
                    const isHigh = item.severity === 'HIGH';
                    const isMed = item.severity === 'MEDIUM';
                    return (
                      <li key={item.id} className="py-3 space-y-1">
                        <div className="flex items-start gap-2">
                          {isHigh ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle
                              className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                isMed ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                              }`}
                            />
                          )}
                          <div className="min-w-0 space-y-0.5">
                            <div
                              className={`text-xs font-semibold leading-snug ${
                                isHigh
                                  ? 'text-rose-800 dark:text-rose-200'
                                  : isMed
                                  ? 'text-amber-800 dark:text-amber-200'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {item.titleFa}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {CATEGORY_LABEL_FA[item.category]}
                              {item.severity ? ` · ${SEVERITY_LABEL_FA[item.severity]}` : ''}
                              {item.conceptId ? ` · کد ${item.conceptId}` : ''}
                            </div>
                            <p className="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed pt-0.5">
                              {item.detailFa}
                            </p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Per-Wave Confirmation Breakdown */}
          {report.waveConfirmations.length > 0 && (
            <section aria-labelledby="confirmation-waves-heading" className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="confirmation-waves-heading"
                  className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200"
                >
                  وضعیت تأییدیه تک‌تک امواج ساختار
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {report.confirmedWavesCount}/{report.totalWavesCount} موج تأییدشده
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                      <th className="py-2 pl-3 font-medium whitespace-nowrap">موج</th>
                      <th className="py-2 px-3 font-medium whitespace-nowrap">نقش</th>
                      <th className="py-2 px-3 font-medium whitespace-nowrap">تعداد کندل</th>
                      <th className="py-2 px-3 font-medium whitespace-nowrap">تثبیت پیوت</th>
                      <th className="py-2 pr-3 font-medium">ارزیابی مومنتوم و ساختار</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                    {report.waveConfirmations.map(leg => (
                      <tr key={leg.legLabel} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="py-2 pl-3 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {leg.legLabel}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {leg.role === 'MOTIVE' ? 'اصلی' : 'اصلاحی'}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {leg.candleSpan} کندل
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {leg.isVertexConfirmed && leg.isSpanQualified ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-300 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>تأییدشده</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>نیازمند تثبیت</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-[11px] text-slate-600 dark:text-slate-400">
                          {leg.summaryFa}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1324] flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
          <span>تولیدشده با موتور قوانین قطعی الیوت پیشرفته</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            بستن پنجره
          </button>
        </div>
      </div>
    </div>
  );
};

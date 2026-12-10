/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * InlineConfirmationReportPanel: Unified single-elevation Wave Confirmation Inspector
 * with clean verdict summary, tabular KPI matrix, and segmented audit tabs
 * for weaknesses, strengths, and per-wave pivot confirmations.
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
  WaveConfirmationBullet
} from '../engine/rulesEngine';
import { getPatternLabelShort } from '../engine/patternDrawingTools';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wand2,
  XCircle
} from 'lucide-react';

interface InlineConfirmationReportPanelProps {
  scenario: WaveScenario;
  scenarios: WaveScenario[];
  onSelectScenario: (id: string) => void;
  onOpenFullModal: (scenarioId: string) => void;
  onApplyPattern?: (pattern: PatternFamily, targetScenarioId?: string) => void;
  candles?: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  timeframe?: string;
}

type AuditSectionTab = 'WEAKNESSES' | 'STRENGTHS' | 'LEGS';

const CATEGORY_LABEL_FA: Record<WaveConfirmationBullet['category'], string> = {
  HARD_RULE: 'قانون بنیادین',
  STRUCTURE: 'ساختار الگو',
  FIBONACCI: 'تناسب فیبوناچی',
  CONFIRMATION: 'تثبیت پیوت',
  MOMENTUM: 'مومنتوم',
  PATTERN: 'الگو و اولویت',
  RISK: 'حد ابطال',
  SEQUENCE: 'توالی چندفازی'
};

export const InlineConfirmationReportPanel: React.FC<InlineConfirmationReportPanelProps> = ({
  scenario,
  scenarios,
  onSelectScenario,
  onOpenFullModal,
  onApplyPattern,
  candles = [],
  parentRole = 'ROOT',
  parentWaveLabel = '',
  timeframe = '1D'
}) => {
  const sortedScenarios = useMemo(
    () =>
      [...scenarios].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0)),
    [scenarios]
  );

  const report = useMemo(
    () =>
      RulesEngine.generateWaveConfirmationReport(scenario, {
        candles,
        parentRole,
        parentWaveLabel,
        timeframe: scenario.timeframe || timeframe
      }),
    [scenario, candles, parentRole, parentWaveLabel, timeframe]
  );

  const [activeTab, setActiveTab] = useState<AuditSectionTab>(
    report.weaknesses.length > 0 && report.confirmationStatus !== 'CONFIRMED'
      ? 'WEAKNESSES'
      : 'STRENGTHS'
  );

  useEffect(() => {
    setActiveTab(
      report.weaknesses.length > 0 && report.confirmationStatus !== 'CONFIRMED'
        ? 'WEAKNESSES'
        : 'STRENGTHS'
    );
  }, [scenario.id, report.confirmationStatus, report.weaknesses.length]);

  const StatusIcon =
    report.confirmationStatus === 'CONFIRMED'
      ? ShieldCheck
      : report.confirmationStatus === 'CONDITIONAL'
      ? AlertTriangle
      : ShieldAlert;

  const statusTextCls =
    report.confirmationStatus === 'CONFIRMED'
      ? 'text-emerald-600 dark:text-emerald-300'
      : report.confirmationStatus === 'CONDITIONAL'
      ? 'text-amber-600 dark:text-amber-300'
      : 'text-rose-600 dark:text-rose-300';

  const barFillCls =
    report.confirmationStatus === 'CONFIRMED'
      ? 'bg-emerald-500'
      : report.confirmationStatus === 'CONDITIONAL'
      ? 'bg-amber-400'
      : 'bg-rose-500';

  const statusAccentBorder =
    report.confirmationStatus === 'CONFIRMED'
      ? 'border-emerald-200 dark:border-emerald-500/35'
      : report.confirmationStatus === 'CONDITIONAL'
      ? 'border-amber-200 dark:border-amber-500/35'
      : 'border-rose-200 dark:border-rose-500/35';

  return (
    <div data-testid="inline-confirmation-report-panel" className="space-y-2.5 min-w-0">
      {/* Top Scenario Command & Verdict Surface */}
      <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 p-2.5 space-y-2.5 shadow-xs dark:shadow-none">
        {/* Selector + Fullscreen Report CTA */}
        <div className="flex items-center gap-1.5">
          <select
            value={scenario.id}
            onChange={e => onSelectScenario(e.target.value)}
            aria-label="انتخاب سناریو برای گزارش تأییدیه"
            className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          >
            {sortedScenarios.map(sc => (
              <option key={sc.id} value={sc.id}>
                {sc.isPinned ? '★ ' : ''}
                {sc.name.split('(')[0].trim()} ({sc.validityScore}%)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenFullModal(scenario.id)}
            title="باز کردن گزارش کامل در پنجره مجزا و خروجی متنی"
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 hover:bg-indigo-50 dark:hover:bg-indigo-600/20 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/45 text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-100 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span>نمای کامل</span>
          </button>
        </div>

        {/* Identity Meta Strip */}
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 px-0.5 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: scenario.color }}
            />
            <span className="text-slate-800 dark:text-slate-200 font-semibold truncate">
              {report.patternLabelFa}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
              {report.direction === 'BULLISH' ? (
                <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400" />
              )}
              <span>{report.direction === 'BULLISH' ? 'صعودی' : 'نزولی'}</span>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300">{report.timeframe}</span>
          </div>
        </div>

        {/* Single-Elevation Verdict Well */}
        <div className={`rounded-lg bg-slate-50 dark:bg-slate-950/90 border p-2.5 space-y-2 ${statusAccentBorder}`}>
          <div className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-1.5 min-w-0 ${statusTextCls}`}>
              <StatusIcon className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold truncate">{report.statusLabelFa}</span>
            </div>
            <div className="flex items-baseline gap-1 shrink-0">
              <span className="text-[10px] text-slate-500">امتیاز</span>
              <span className={`font-mono font-bold text-sm tabular-nums ${statusTextCls}`}>
                {report.confirmationScore}٪
              </span>
            </div>
          </div>

          <div
            className="h-1.5 rounded bg-slate-200 dark:bg-slate-900 overflow-hidden"
            role="progressbar"
            aria-valuenow={report.confirmationScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="نمره تأییدیه سناریو"
          >
            <div
              className={`h-full rounded transition-all duration-500 ease-out motion-reduce:transition-none ${barFillCls}`}
              style={{ width: `${Math.max(4, Math.min(100, report.confirmationScore))}%` }}
            />
          </div>

          <div className="space-y-1 text-[11px] leading-relaxed">
            <p className="text-slate-800 dark:text-slate-200">{report.summaryVerdictFa}</p>
            <p className="text-slate-600 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-300 font-semibold">اقدام پیشنهادی: </strong>
              {report.recommendedActionFa}
            </p>
          </div>

          {/* Hairline-Divided KPI Matrix */}
          <div className="grid grid-cols-3 pt-2 border-t border-slate-200 dark:border-slate-800/80 divide-x divide-x-reverse divide-slate-200 dark:divide-slate-800/80 text-center">
            <div className="px-1">
              <span className="text-[9.5px] text-slate-500 dark:text-slate-400 block">قوانین بنیادین</span>
              <strong className="text-xs font-mono tabular-nums text-slate-900 dark:text-white">
                {report.hardPassedCount}/{report.hardTotalCount}
              </strong>
            </div>
            <div className="px-1">
              <span className="text-[9.5px] text-slate-500 dark:text-slate-400 block">امواج تثبیت‌شده</span>
              <strong className="text-xs font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
                {report.confirmedWavesCount}/{report.totalWavesCount}
              </strong>
            </div>
            <div className="px-1">
              <span className="text-[9.5px] text-slate-500 dark:text-slate-400 block">حد ابطال</span>
              <strong className="text-xs font-mono tabular-nums text-rose-600 dark:text-rose-300">
                {report.invalidationPrice > 0 ? report.invalidationPrice.toLocaleString() : '—'}
              </strong>
            </div>
          </div>

          {report.suggestedPattern &&
            report.suggestedPattern !== report.patternType &&
            onApplyPattern &&
            !scenario.isLocked && (
              <button
                type="button"
                disabled={scenario.isLocked}
                onClick={() => !scenario.isLocked && onApplyPattern(report.suggestedPattern!, scenario.id)}
                className="w-full min-h-[34px] py-1.5 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-300 dark:border-amber-500/45 text-amber-900 dark:text-amber-100 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                <span>اصلاح خودکار به {getPatternLabelShort(report.suggestedPattern)}</span>
              </button>
            )}
        </div>
      </div>

      {/* Unified Segmented Audit Inspector */}
      <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 overflow-hidden shadow-xs dark:shadow-none">
        <div
          role="tablist"
          aria-label="بخش‌های گزارش تأییدیه"
          className="grid grid-cols-3 gap-1 p-1.5 bg-slate-100 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800/80 text-[11px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'WEAKNESSES'}
            onClick={() => setActiveTab('WEAKNESSES')}
            className={`min-h-[30px] px-1.5 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'WEAKNESSES'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900/70'
            }`}
          >
            <AlertTriangle
              className={`w-3 h-3 shrink-0 ${
                activeTab === 'WEAKNESSES'
                  ? 'text-amber-200'
                  : report.weaknesses.length > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span>هشدارها</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">
              {report.weaknesses.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'STRENGTHS'}
            onClick={() => setActiveTab('STRENGTHS')}
            className={`min-h-[30px] px-1.5 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'STRENGTHS'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900/70'
            }`}
          >
            <CheckCircle2
              className={`w-3 h-3 shrink-0 ${
                activeTab === 'STRENGTHS' ? 'text-emerald-200' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
            <span>نقاط قوت</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">
              {report.strengths.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'LEGS'}
            onClick={() => setActiveTab('LEGS')}
            className={`min-h-[30px] px-1.5 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'LEGS'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900/70'
            }`}
          >
            <ClipboardCheck
              className={`w-3 h-3 shrink-0 ${
                activeTab === 'LEGS' ? 'text-cyan-200' : 'text-cyan-600 dark:text-cyan-400'
              }`}
            />
            <span>گام‌ها</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">
              {report.waveConfirmations.length}
            </span>
          </button>
        </div>

        <div className="p-2.5 max-h-[340px] overflow-y-auto">
          {activeTab === 'WEAKNESSES' && (
            report.weaknesses.length === 0 ? (
              <div className="flex items-center gap-2 py-3 px-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>هیچ نقطه ضعف یا نقض ساختاری مشاهده نشد.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/75">
                {report.weaknesses.map(item => {
                  const isHigh = item.severity === 'HIGH';
                  const isMed = item.severity === 'MEDIUM';
                  return (
                    <div key={item.id} className="py-2 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          {isHigh ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle
                              className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                isMed ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
                              }`}
                            />
                          )}
                          <span
                            className={`text-[11px] font-semibold leading-snug ${
                              isHigh
                                ? 'text-rose-800 dark:text-rose-200'
                                : isMed
                                ? 'text-amber-800 dark:text-amber-200'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {item.titleFa}
                          </span>
                        </div>
                        <span className="text-[9.5px] text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                          {CATEGORY_LABEL_FA[item.category]}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed pr-5">
                        {item.detailFa}
                      </p>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {activeTab === 'STRENGTHS' && (
            report.strengths.length === 0 ? (
              <p className="py-3 px-2 text-[11px] text-slate-500 dark:text-slate-400">
                هنوز نقطه قوت تأییدشده‌ای برای این شمارش ثبت نشده است.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/75">
                {report.strengths.map(item => (
                  <div key={item.id} className="py-2 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 leading-snug">
                          {item.titleFa}
                        </span>
                      </div>
                      <span className="text-[9.5px] text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        {CATEGORY_LABEL_FA[item.category]}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed pr-5">
                      {item.detailFa}
                    </p>
                  </div>
                ))}
              </div>
            )
          )}

          {activeTab === 'LEGS' && (
            report.waveConfirmations.length === 0 ? (
              <p className="py-3 px-2 text-[11px] text-slate-500 dark:text-slate-400">
                گامی برای ارزیابی در این سناریو ثبت نشده است.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/75">
                {report.waveConfirmations.map((leg, i) => {
                  const confirmed = leg.isVertexConfirmed && leg.isSpanQualified;
                  return (
                    <div key={`${leg.legLabel}-${i}`} className="py-2 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {confirmed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          )}
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {leg.legLabel}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            · {leg.role === 'MOTIVE' ? 'اصلی' : 'اصلاحی'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[10px]">
                          <span className={confirmed ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}>
                            {confirmed ? 'تثبیت‌شده' : 'نیازمند تثبیت'}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {leg.candleSpan} کندل
                          </span>
                        </div>
                      </div>
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed pr-5">
                        {leg.summaryFa}
                      </p>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * InlineConfirmationReportPanel: Dedicated sidebar section for Wave Confirmation Reports
 * separating confirmation verdict, strengths/weaknesses, and per-leg checks
 * into clean collapsible sections so scenario lists & fractal trees remain uncluttered.
 */

import React, { useMemo } from 'react';
import {
  Candle,
  PatternFamily,
  WaveRole,
  WaveScenario
} from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine
} from '../engine/rulesEngine';
import { CollapsibleSection } from './CollapsibleSection';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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

  const StatusIcon =
    report.confirmationStatus === 'CONFIRMED'
      ? ShieldCheck
      : report.confirmationStatus === 'CONDITIONAL'
      ? AlertTriangle
      : ShieldAlert;

  const statusToneCls =
    report.confirmationStatus === 'CONFIRMED'
      ? 'border-emerald-500/35 bg-emerald-950/20 text-emerald-300'
      : report.confirmationStatus === 'CONDITIONAL'
      ? 'border-amber-500/35 bg-amber-950/20 text-amber-300'
      : 'border-rose-500/35 bg-rose-950/20 text-rose-300';

  return (
    <div data-testid="inline-confirmation-report-panel" className="space-y-2.5">
      {/* Compact Scenario Switcher + Open Modal Action */}
      <div className="flex items-center gap-1.5">
        <select
          value={scenario.id}
          onChange={e => onSelectScenario(e.target.value)}
          aria-label="انتخاب سناریو برای گزارش تأییدیه"
          className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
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
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/45 text-indigo-100 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>نمای کامل</span>
        </button>
      </div>

      {/* Verdict & Key KPI Strip */}
      <div className={`p-3 rounded-xl border space-y-2 transition-colors duration-300 motion-reduce:transition-none ${statusToneCls}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <StatusIcon className="w-4 h-4 shrink-0" />
            <span className="text-xs font-bold truncate">{report.statusLabelFa}</span>
          </div>
          <span className="font-mono font-bold text-sm tabular-nums shrink-0">
            {report.confirmationScore}٪
          </span>
        </div>

        <div
          className="h-2 rounded-full bg-slate-950/90 border border-slate-800/90 overflow-hidden"
          role="progressbar"
          aria-valuenow={report.confirmationScore}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="نمره تأییدیه سناریو"
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${
              report.confirmationStatus === 'CONFIRMED'
                ? 'bg-emerald-500'
                : report.confirmationStatus === 'CONDITIONAL'
                ? 'bg-amber-400'
                : 'bg-rose-500'
            }`}
            style={{ width: `${Math.max(4, Math.min(100, report.confirmationScore))}%` }}
          />
        </div>

        <p className="text-[11px] text-slate-200/90 leading-relaxed">{report.summaryVerdictFa}</p>

        <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-slate-800/70 text-[10.5px] text-slate-300 font-mono tabular-nums">
          <div>
            <span className="text-[9.5px] text-slate-400 block font-sans">قوانین بنیادین</span>
            <strong className="text-white">
              {report.hardPassedCount}/{report.hardTotalCount}
            </strong>
          </div>
          <div>
            <span className="text-[9.5px] text-slate-400 block font-sans">امواج تثبیت‌شده</span>
            <strong className="text-cyan-300">
              {report.confirmedWavesCount}/{report.totalWavesCount}
            </strong>
          </div>
          <div>
            <span className="text-[9.5px] text-slate-400 block font-sans">حد ابطال</span>
            <strong className="text-rose-300">
              {report.invalidationPrice > 0 ? report.invalidationPrice.toLocaleString() : '—'}
            </strong>
          </div>
        </div>

        {report.suggestedPattern && onApplyPattern && !scenario.isLocked && (
          <button
            type="button"
            onClick={() => onApplyPattern(report.suggestedPattern!, scenario.id)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/45 text-amber-100 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>اصلاح خودکار به {PATTERN_LABELS_FA[report.suggestedPattern]}</span>
          </button>
        )}
      </div>

      {/* Collapsible Sections for Strengths, Weaknesses & Individual Wave Legs */}
      <CollapsibleSection
        title="نقاط ضعف و هشدارها"
        meta={`${report.weaknesses.length} مورد`}
        icon={<AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
        defaultOpen={report.weaknesses.length > 0 && report.confirmationStatus !== 'CONFIRMED'}
      >
        {report.weaknesses.length === 0 ? (
          <p className="text-[11px] text-emerald-300">هیچ نقطه ضعف ساختاری مشاهده نشد.</p>
        ) : (
          <div className="space-y-1.5">
            {report.weaknesses.map(item => (
              <div
                key={item.id}
                className="text-[11px] border-b border-slate-800/70 last:border-b-0 pb-1.5 last:pb-0 space-y-0.5"
              >
                <div className="font-semibold text-rose-200">{item.titleFa}</div>
                <p className="text-slate-400 leading-relaxed">{item.detailFa}</p>
              </div>
            ))}
          </div>
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="نقاط قوت ساختاری"
        meta={`${report.strengths.length} مورد`}
        icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
        defaultOpen={report.weaknesses.length === 0}
      >
        {report.strengths.length === 0 ? (
          <p className="text-[11px] text-slate-400">نقطه قوت برجسته‌ای ثبت نشده است.</p>
        ) : (
          <div className="space-y-1.5">
            {report.strengths.map(item => (
              <div
                key={item.id}
                className="text-[11px] border-b border-slate-800/70 last:border-b-0 pb-1.5 last:pb-0 space-y-0.5"
              >
                <div className="font-semibold text-emerald-200">{item.titleFa}</div>
                <p className="text-slate-400 leading-relaxed">{item.detailFa}</p>
              </div>
            ))}
          </div>
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="تأییدیه تک‌تک امواج"
        meta={`${report.waveConfirmations.length} گام`}
        icon={<ClipboardCheck className="w-3.5 h-3.5 text-cyan-400" />}
        defaultOpen={false}
      >
        <div className="space-y-1.5">
          {report.waveConfirmations.map((leg, i) => (
            <div
              key={`${leg.legLabel}-${i}`}
              className="flex items-start justify-between gap-2 text-[11px] border-b border-slate-800/70 last:border-b-0 pb-1.5 last:pb-0"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 font-mono font-bold text-slate-200">
                  {leg.isVertexConfirmed && leg.isSpanQualified ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                  <span>{leg.legLabel}</span>
                  <span className="text-[10px] font-sans font-normal text-slate-400">
                    ({leg.role === 'MOTIVE' ? 'اصلی' : 'اصلاحی'})
                  </span>
                </div>
                <p className="text-slate-400 leading-relaxed">{leg.summaryFa}</p>
              </div>
              <span className="font-mono tabular-nums text-[10px] text-slate-400 shrink-0">
                {leg.candleSpan} کندل
              </span>
            </div>
          ))}
        </div>
      </CollapsibleSection>
    </div>
  );
};

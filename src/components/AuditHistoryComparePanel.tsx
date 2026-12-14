/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditHistoryComparePanel: Displays auto-saved audit report snapshots from localStorage
 * and provides side-by-side comparison between any two scenarios or historical audit snapshots.
 */

import React, { useMemo, useState } from 'react';
import {
  AuditReportSnapshot,
  compareAuditSnapshots
} from '../engine/auditReportHistory';
import { getPatternLabelShort } from '../engine/patternDrawingTools';
import { AuditStabilityPieCharts } from './AuditStabilityPieCharts';
import { AuditPrintableReportModal } from './AuditPrintableReportModal';
import {
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Clock,
  HardDrive,
  Printer,
  Scale,
  Trash2,
  Trophy,
  XCircle
} from 'lucide-react';

interface AuditHistoryComparePanelProps {
  snapshots: AuditReportSnapshot[];
  liveSnapshots: AuditReportSnapshot[];
  allScenarioSnapshots?: AuditReportSnapshot[];
  activeScenarioId: string;
  onDeleteSnapshot: (id: string) => void;
  onClearHistory: () => void;
}

function formatSavedTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      month: '2-digit',
      day: '2-digit'
    });
  } catch {
    return '';
  }
}

function formatDelta(val: number, invertBetter = false): { text: string; cls: string } {
  if (val === 0) {
    return { text: '0', cls: 'text-slate-500 dark:text-slate-400' };
  }
  const isGood = invertBetter ? val < 0 : val > 0;
  return {
    text: `${val > 0 ? '+' : ''}${val}`,
    cls: isGood
      ? 'text-emerald-700 dark:text-emerald-400 font-bold'
      : 'text-rose-700 dark:text-rose-400 font-bold'
  };
}

export const AuditHistoryComparePanel: React.FC<AuditHistoryComparePanelProps> = ({
  snapshots,
  liveSnapshots,
  allScenarioSnapshots,
  activeScenarioId,
  onDeleteSnapshot,
  onClearHistory
}) => {
  const selectableOptions = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ key: string; group: 'LIVE' | 'SAVED'; snap: AuditReportSnapshot }> = [];

    for (const ls of liveSnapshots) {
      const key = `live::${ls.scenarioId}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ key, group: 'LIVE', snap: ls });
      }
    }
    for (const ss of snapshots) {
      const key = `saved::${ss.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ key, group: 'SAVED', snap: ss });
      }
    }
    return items;
  }, [liveSnapshots, snapshots]);

  const defaultKeyA = useMemo(() => {
    const active = selectableOptions.find(o => o.group === 'LIVE' && o.snap.scenarioId === activeScenarioId);
    return active?.key || selectableOptions[0]?.key || '';
  }, [selectableOptions, activeScenarioId]);

  const defaultKeyB = useMemo(() => {
    const otherLive = selectableOptions.find(
      o => o.group === 'LIVE' && o.snap.scenarioId !== activeScenarioId
    );
    if (otherLive) return otherLive.key;
    const otherSaved = selectableOptions.find(o => o.key !== defaultKeyA);
    return otherSaved?.key || defaultKeyA;
  }, [selectableOptions, activeScenarioId, defaultKeyA]);

  const [selectedKeyA, setSelectedKeyA] = useState<string>(defaultKeyA);
  const [selectedKeyB, setSelectedKeyB] = useState<string>(defaultKeyB);
  const [onlyDiffs, setOnlyDiffs] = useState<boolean>(true);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'VALIDITY' | 'PROGRESS' | 'ERRORS'>('VALIDITY');

  const comparativeRows = useMemo(() => {
    const rows = liveSnapshots.map(snap => {
      const progressPct =
        snap.totalRulesCount > 0
          ? Math.round((snap.passedRulesCount / snap.totalRulesCount) * 100)
          : 0;
      return {
        snap,
        progressPct,
        isActive: snap.scenarioId === activeScenarioId
      };
    });
    rows.sort((a, b) => {
      if (sortBy === 'PROGRESS') {
        if (b.progressPct !== a.progressPct) return b.progressPct - a.progressPct;
        return b.snap.validityScore - a.snap.validityScore;
      }
      if (sortBy === 'ERRORS') {
        if (a.snap.hardFailsCount !== b.snap.hardFailsCount) {
          return a.snap.hardFailsCount - b.snap.hardFailsCount;
        }
        return b.snap.validityScore - a.snap.validityScore;
      }
      if (b.snap.validityScore !== a.snap.validityScore) {
        return b.snap.validityScore - a.snap.validityScore;
      }
      return b.progressPct - a.progressPct;
    });
    return rows;
  }, [liveSnapshots, activeScenarioId, sortBy]);

  const resolvedA = useMemo(
    () =>
      selectableOptions.find(o => o.key === selectedKeyA)?.snap ||
      selectableOptions.find(o => o.key === defaultKeyA)?.snap ||
      null,
    [selectableOptions, selectedKeyA, defaultKeyA]
  );

  const resolvedB = useMemo(
    () =>
      selectableOptions.find(o => o.key === selectedKeyB)?.snap ||
      selectableOptions.find(o => o.key === defaultKeyB)?.snap ||
      null,
    [selectableOptions, selectedKeyB, defaultKeyB]
  );

  const comparison = useMemo(() => {
    if (!resolvedA || !resolvedB) return null;
    return compareAuditSnapshots(resolvedA, resolvedB);
  }, [resolvedA, resolvedB]);

  const visibleRuleRows = useMemo(() => {
    if (!comparison) return [];
    return onlyDiffs ? comparison.ruleDiffs.filter(r => r.isDifferent) : comparison.ruleDiffs;
  }, [comparison, onlyDiffs]);

  const handleSwap = () => {
    setSelectedKeyA(selectedKeyB);
    setSelectedKeyB(selectedKeyA);
  };

  return (
    <div className="p-2.5 space-y-3 text-[11px]" data-testid="audit-history-compare-panel">
      {/* Header Status */}
      <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <HardDrive className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
              تاریخچه و مقایسه وضعیت سناریوی جاری
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              مقایسه وضعیت فعلی با گزارش‌های ذخیره‌شده همین سناریو در حافظه محلی ({snapshots.length} گزارش).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="audit-open-print-pdf-btn"
            onClick={() => setPrintModalOpen(true)}
            className="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
            title="خروجی چاپی و PDF گزارش کامل سناریوها و تحلیل پایداری"
          >
            <Printer className="w-3 h-3" />
            <span>چاپ / PDF</span>
          </button>
          {snapshots.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 dark:bg-slate-900 dark:hover:bg-rose-950/40 border border-slate-300 dark:border-slate-700 text-slate-600 hover:text-rose-700 dark:text-slate-300 dark:hover:text-rose-300 text-[10px] font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>پاک‌سازی</span>
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
              >
                تایید حذف
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px]"
              >
                انصراف
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Recharts Stability & Validity Score Distribution Donut + Multi-Scenario Bar Charts */}
      <AuditStabilityPieCharts
        activeSnapshot={liveSnapshots.find(ls => ls.scenarioId === activeScenarioId) || liveSnapshots[0] || null}
        snapshots={snapshots}
        liveSnapshots={liveSnapshots}
        allScenarioSnapshots={allScenarioSnapshots}
      />

      <AuditPrintableReportModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        activeSnapshot={liveSnapshots.find(ls => ls.scenarioId === activeScenarioId) || liveSnapshots[0] || null}
        allScenarioSnapshots={allScenarioSnapshots || liveSnapshots}
        historySnapshots={snapshots}
      />

      {/* Comparative Validity & Progress Table across all Live Scenarios */}
      {comparativeRows.length > 0 && (
        <div
          data-testid="audit-comparative-table"
          className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>جدول مقایسه تطبیقی اعتبار و پیشرفت</span>
            </span>
            <div className="flex items-center gap-1 text-[9.5px]">
              {(
                [
                  ['VALIDITY', 'اعتبار'],
                  ['PROGRESS', 'پیشرفت'],
                  ['ERRORS', 'کمترین خطا']
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortBy(key)}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                    sortBy === key
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-200/70 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-[10.5px] border-collapse">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-1.5 px-2.5 font-semibold">سناریو</th>
                  <th className="py-1.5 px-2 font-semibold text-center">اعتبار</th>
                  <th className="py-1.5 px-2 font-semibold text-center">پیشرفت قوانین</th>
                  <th className="py-1.5 px-2 font-semibold text-center">وضعیت</th>
                  <th className="py-1.5 px-2 font-semibold text-center">مقایسه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/75">
                {comparativeRows.map(({ snap, progressPct, isActive }) => (
                  <tr
                    key={snap.scenarioId}
                    className={`transition-colors ${
                      isActive
                        ? 'bg-cyan-50/50 dark:bg-cyan-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <td className="py-2 px-2.5 max-w-[140px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: snap.scenarioColor }}
                        />
                        <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {snap.scenarioName}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {getPatternLabelShort(snap.patternType)}
                        {isActive ? ' · فعال' : ''}
                      </div>
                    </td>

                    <td className="py-2 px-2 text-center font-mono tabular-nums min-w-[74px]">
                      <div
                        className={`font-bold ${
                          snap.validityScore >= 75
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : snap.validityScore >= 50
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {snap.validityScore}٪
                      </div>
                      <div className="h-1.5 mt-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            snap.validityScore >= 75
                              ? 'bg-emerald-500'
                              : snap.validityScore >= 50
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.max(4, Math.min(100, snap.validityScore))}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-2 px-2 text-center font-mono tabular-nums min-w-[80px]">
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        {progressPct}٪{' '}
                        <span className="text-[10.5px] font-normal text-slate-500 dark:text-slate-400">
                          ({snap.passedRulesCount}/{snap.totalRulesCount})
                        </span>
                      </div>
                      <div className="h-1.5 mt-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-cyan-500"
                          style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-2 px-2 text-center whitespace-nowrap">
                      {snap.hardFailsCount > 0 ? (
                        <span className="font-mono text-[10px] font-bold text-rose-700 dark:text-rose-400">
                          {snap.hardFailsCount} خطا
                        </span>
                      ) : snap.warningsCount > 0 ? (
                        <span className="font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          {snap.warningsCount} هشدار
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          معتبر
                        </span>
                      )}
                    </td>

                    <td className="py-2 px-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedKeyA(`live::${snap.scenarioId}`)}
                          className="px-1.5 py-0.5 rounded bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/50 dark:hover:bg-cyan-900/60 border border-cyan-300/70 dark:border-cyan-500/30 text-cyan-800 dark:text-cyan-300 text-[9.5px] font-bold"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedKeyB(`live::${snap.scenarioId}`)}
                          className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 border border-indigo-300/70 dark:border-indigo-500/30 text-indigo-800 dark:text-indigo-300 text-[9.5px] font-bold"
                        >
                          B
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dual Scenario Selector */}
      <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>انتخاب دو سناریو / گزارش برای مقایسه</span>
          </span>
          <button
            type="button"
            onClick={handleSwap}
            title="جابه‌جایی A و B"
            className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>جابه‌جایی</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1 block">
            <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
              سناریو مبنا (A)
            </span>
            <select
              value={selectedKeyA || defaultKeyA}
              onChange={e => setSelectedKeyA(e.target.value)}
              className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-[10.5px] outline-none focus:border-cyan-500"
            >
              {selectableOptions.map(opt => (
                <option key={opt.key} value={opt.key}>
                  {opt.group === 'LIVE' ? '● زنده' : '◷ ذخیره'} · {opt.snap.scenarioName} ({getPatternLabelShort(opt.snap.patternType)} · {opt.snap.validityScore}٪)
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
              سناریو مقایسه (B)
            </span>
            <select
              value={selectedKeyB || defaultKeyB}
              onChange={e => setSelectedKeyB(e.target.value)}
              className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-[10.5px] outline-none focus:border-indigo-500"
            >
              {selectableOptions.map(opt => (
                <option key={opt.key} value={opt.key}>
                  {opt.group === 'LIVE' ? '● زنده' : '◷ ذخیره'} · {opt.snap.scenarioName} ({getPatternLabelShort(opt.snap.patternType)} · {opt.snap.validityScore}٪)
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Comparison Matrix */}
      {comparison && (
        <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>
                {comparison.betterSnapshotId === null
                  ? 'نتیجه ممیزی دو سناریو برابر است'
                  : comparison.betterSnapshotId === comparison.snapshotA.id
                  ? `برتر: ${comparison.snapshotA.scenarioName} (A)`
                  : `برتر: ${comparison.snapshotB.scenarioName} (B)`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setOnlyDiffs(v => !v)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                onlyDiffs
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {onlyDiffs ? 'نمایش همه قوانین' : 'فقط تفاوت‌ها'}
            </button>
          </div>

          {/* Numeric Summary Table */}
          <div className="grid grid-cols-4 divide-x divide-x-reverse divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 text-center font-mono tabular-nums text-[10.5px]">
            {[
              { label: 'اعتبار', a: `${comparison.snapshotA.validityScore}٪`, b: `${comparison.snapshotB.validityScore}٪`, delta: formatDelta(comparison.validityDelta) },
              { label: 'اطمینان', a: `${comparison.snapshotA.confidenceScore}٪`, b: `${comparison.snapshotB.confidenceScore}٪`, delta: formatDelta(comparison.confidenceDelta) },
              { label: 'خطای سخت', a: `${comparison.snapshotA.hardFailsCount}`, b: `${comparison.snapshotB.hardFailsCount}`, delta: formatDelta(comparison.hardFailsDelta, true) },
              { label: 'هشدار', a: `${comparison.snapshotA.warningsCount}`, b: `${comparison.snapshotB.warningsCount}`, delta: formatDelta(comparison.warningsDelta, true) }
            ].map(row => (
              <div key={row.label} className="p-2 space-y-0.5">
                <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">{row.label}</div>
                <div className="flex items-center justify-center gap-1 text-slate-900 dark:text-slate-100 font-bold">
                  <span className="text-cyan-700 dark:text-cyan-300">{row.a}</span>
                  <span className="text-slate-400">/</span>
                  <span className="text-indigo-700 dark:text-indigo-300">{row.b}</span>
                </div>
                <div className={`text-[9.5px] ${row.delta.cls}`}>اختلاف: {row.delta.text}</div>
              </div>
            ))}
          </div>

          {/* Per-rule Diffs */}
          <div className="divide-y divide-slate-200 dark:divide-slate-800/75 max-h-60 overflow-y-auto">
            {visibleRuleRows.length === 0 ? (
              <div className="p-3 text-center text-[10.5px] text-slate-500 dark:text-slate-400">
                تفاوتی در وضعیت قوانین بین دو سناریوی انتخاب‌شده وجود ندارد.
              </div>
            ) : (
              visibleRuleRows.map(rule => (
                <div
                  key={rule.ruleId}
                  className={`px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] ${
                    rule.isDifferent ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rule.nameFa}
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono">
                      {rule.type === 'HARD' ? 'قانون سخت' : rule.type === 'FIBONACCI' ? 'فیبوناچی' : 'ساختار'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[10px]">
                    <span className="inline-flex items-center gap-0.5 text-cyan-700 dark:text-cyan-300">
                      {rule.statusA === 'PASS' ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : rule.statusA === 'FAIL' ? (
                        <XCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                      ) : null}
                      <span>{rule.scoreA !== null ? `${rule.scoreA}%` : '—'}</span>
                    </span>
                    <span className="text-slate-400">vs</span>
                    <span className="inline-flex items-center gap-0.5 text-indigo-700 dark:text-indigo-300">
                      {rule.statusB === 'PASS' ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : rule.statusB === 'FAIL' ? (
                        <XCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                      ) : null}
                      <span>{rule.scoreB !== null ? `${rule.scoreB}%` : '—'}</span>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Saved Audit History List */}
      <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>تاریخچه گزارش‌های ذخیره‌شده</span>
          </span>
          <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
            {snapshots.length} مورد
          </span>
        </div>

        {snapshots.length === 0 ? (
          <div className="p-3 text-center text-[10.5px] text-slate-500 dark:text-slate-400">
            هنوز گزارشی در حافظه محلی ذخیره نشده است؛ با باز کردن یا تغییر سناریوها به‌صورت خودکار ذخیره می‌شود.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/75 max-h-56 overflow-y-auto">
            {snapshots.map(snap => (
              <div
                key={snap.id}
                className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: snap.scenarioColor }}
                    />
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {snap.scenarioName}
                    </span>
                    <span className="text-[9.5px] text-slate-500 dark:text-slate-400 shrink-0">
                      {getPatternLabelShort(snap.patternType)}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {snap.validityScore}٪
                    </span>
                    <span>·</span>
                    <span className={snap.hardFailsCount > 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
                      {snap.hardFailsCount} خطا
                    </span>
                    <span>·</span>
                    <span>{snap.timeframe}</span>
                    <span>·</span>
                    <span>{formatSavedTime(snap.savedAtIso)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedKeyA(`saved::${snap.id}`)}
                    className="px-1.5 py-0.5 rounded bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/50 dark:hover:bg-cyan-900/60 border border-cyan-300/70 dark:border-cyan-500/30 text-cyan-800 dark:text-cyan-300 text-[9.5px] font-bold"
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedKeyB(`saved::${snap.id}`)}
                    className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 border border-indigo-300/70 dark:border-indigo-500/30 text-indigo-800 dark:text-indigo-300 text-[9.5px] font-bold"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSnapshot(snap.id)}
                    aria-label="حذف گزارش"
                    className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

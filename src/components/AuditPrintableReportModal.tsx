/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditPrintableReportModal: Clean in-page print/PDF preview modal for the Audit Panel.
 * Uses window.print() with dedicated @media print styles (no window.open / popups)
 * so users can print or Save as PDF directly from the app iframe.
 */

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, FileText, Printer, X } from 'lucide-react';
import type { AuditReportSnapshot } from '../engine/auditReportHistory';
import { getPatternLabelShort } from '../engine/patternDrawingTools';

interface AuditPrintableReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSnapshot: AuditReportSnapshot | null;
  allScenarioSnapshots: AuditReportSnapshot[];
  historySnapshots: AuditReportSnapshot[];
}

function formatDateFa(iso?: string): string {
  try {
    const dt = iso ? new Date(iso) : new Date();
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString('fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export const AuditPrintableReportModal: React.FC<AuditPrintableReportModalProps> = ({
  isOpen,
  onClose,
  activeSnapshot,
  allScenarioSnapshots,
  historySnapshots
}) => {
  const [copied, setCopied] = useState(false);

  const scenariosList = useMemo(
    () => (allScenarioSnapshots.length > 0 ? allScenarioSnapshots : activeSnapshot ? [activeSnapshot] : []),
    [allScenarioSnapshots, activeSnapshot]
  );

  const summaryStats = useMemo(() => {
    if (scenariosList.length === 0) {
      return { avgValidity: 0, totalPassed: 0, totalWarnings: 0, totalFailed: 0, stabilityPct: 0 };
    }
    const avgValidity = Math.round(
      scenariosList.reduce((acc, s) => acc + s.validityScore, 0) / scenariosList.length
    );
    const totalPassed = scenariosList.reduce((acc, s) => acc + s.passedRulesCount, 0);
    const totalWarnings = scenariosList.reduce((acc, s) => acc + s.warningsCount, 0);
    const totalFailed = scenariosList.reduce((acc, s) => acc + s.hardFailsCount, 0);
    const totalRules = Math.max(1, totalPassed + totalWarnings + totalFailed);
    const stabilityPct = Math.round((totalPassed / totalRules) * 100);
    return { avgValidity, totalPassed, totalWarnings, totalFailed, stabilityPct };
  }, [scenariosList]);

  if (!isOpen) return null;

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleCopyText = () => {
    const lines: string[] = [
      'گزارش کامل ممیزی سناریوها و تحلیل پایداری',
      `تاریخ تولید: ${formatDateFa()}`,
      `تعداد سناریوهای فعال: ${scenariosList.length}`,
      `میانگین امتیاز اعتبار: ${summaryStats.avgValidity}/100 | پایداری کل قوانین: ${summaryStats.stabilityPct}%`,
      `قوانین تأییدشده: ${summaryStats.totalPassed} | هشدارها: ${summaryStats.totalWarnings} | خطاهای بحرانی: ${summaryStats.totalFailed}`,
      '---'
    ];
    for (const s of scenariosList) {
      const progress = s.totalRulesCount > 0 ? Math.round((s.passedRulesCount / s.totalRulesCount) * 100) : 0;
      lines.push(
        `• ${s.scenarioName} (${getPatternLabelShort(s.patternType)} · ${s.timeframe}) | اعتبار: ${s.validityScore}/100 | پیشرفت: ${progress}% | خطا: ${s.hardFailsCount} | هشدار: ${s.warningsCount}`
      );
    }
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const modalContent = (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="پیش‌نمایش چاپ و خروجی PDF گزارش ممیزی"
      className="fixed inset-0 z-[1200] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-sm fei-print-overlay"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#0b1222] border border-slate-300 dark:border-slate-700 shadow-2xl fei-print-shell"
        onClick={e => e.stopPropagation()}
      >
        {/* Non-printing Toolbar */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap fei-no-print">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              خروجی چاپی و PDF گزارش کامل سناریوها و تحلیل پایداری
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'کپی شد' : 'کپی خلاصه'}</span>
            </button>
            <button
              type="button"
              data-testid="audit-print-pdf-confirm-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>چاپ / ذخیره PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="p-1.5 rounded-lg bg-slate-200/70 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          id="fei-printable-audit-report"
          className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 bg-white text-slate-900 text-[11.5px]"
        >
          {/* Report Header */}
          <div className="border-b-2 border-slate-900 pb-3 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-lg font-black text-slate-900">
                گزارش جامع ممیزی سناریوها و تحلیل پایداری الیوت
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                شامل خلاصه امتیازات اعتبار، درصد پیشرفت، تفکیک قوانین بحرانی و هشدارها، و تاریخچه گزارش‌های ذخیره‌شده
              </p>
            </div>
            <div className="text-left font-mono text-[10.5px] text-slate-600">
              <div>تاریخ تولید: {formatDateFa()}</div>
              <div>تعداد سناریوهای فعال: {scenariosList.length}</div>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-slate-300 p-2.5 bg-slate-50">
              <div className="text-[10px] text-slate-600">میانگین امتیاز اعتبار</div>
              <div className="text-xl font-black font-mono text-slate-900">{summaryStats.avgValidity} / 100</div>
            </div>
            <div className="rounded-lg border border-emerald-300 p-2.5 bg-emerald-50">
              <div className="text-[10px] text-emerald-800">پایداری تجمیعی قوانین</div>
              <div className="text-xl font-black font-mono text-emerald-900">{summaryStats.stabilityPct}%</div>
            </div>
            <div className="rounded-lg border border-amber-300 p-2.5 bg-amber-50">
              <div className="text-[10px] text-amber-800">کل هشدارها</div>
              <div className="text-xl font-black font-mono text-amber-900">{summaryStats.totalWarnings}</div>
            </div>
            <div className="rounded-lg border border-rose-300 p-2.5 bg-rose-50">
              <div className="text-[10px] text-rose-800">کل خطاهای بحرانی</div>
              <div className="text-xl font-black font-mono text-rose-900">{summaryStats.totalFailed}</div>
            </div>
          </div>

          {/* All Active Scenarios Comparison Table */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 border-r-4 border-cyan-600 pr-2">
              مقایسه وضعیت تمام سناریوهای فعال ({scenariosList.length})
            </h3>
            <table className="w-full border-collapse text-[10.5px] border border-slate-300">
              <thead className="bg-slate-100 text-slate-800">
                <tr>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">نام سناریو</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">الگو</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">تایم</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">اعتبار</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">پیشرفت</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">تأیید</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">هشدار</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">خطا</th>
                </tr>
              </thead>
              <tbody>
                {scenariosList.map(s => {
                  const pct = s.totalRulesCount > 0 ? Math.round((s.passedRulesCount / s.totalRulesCount) * 100) : 0;
                  const isCurrent = activeSnapshot?.scenarioId === s.scenarioId;
                  return (
                    <tr key={s.scenarioId} className={isCurrent ? 'bg-cyan-50/70 font-semibold' : ''}>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {s.scenarioName} {isCurrent ? '(جاری)' : ''}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">{getPatternLabelShort(s.patternType)}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{s.timeframe}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold">
                        {s.validityScore}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{pct}%</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-emerald-700">
                        {s.passedRulesCount}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-amber-700">
                        {s.warningsCount}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-rose-700">
                        {s.hardFailsCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Active Scenario Detailed Rules Audit */}
          {activeSnapshot && activeSnapshot.rules.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 border-r-4 border-emerald-600 pr-2">
                جزئیات قوانین سناریوی جاری: {activeSnapshot.scenarioName}
              </h3>
              <table className="w-full border-collapse text-[10px] border border-slate-300">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1 text-right">نام قانون</th>
                    <th className="border border-slate-300 px-2 py-1 text-center">نوع</th>
                    <th className="border border-slate-300 px-2 py-1 text-center">وضعیت</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">توضیح</th>
                  </tr>
                </thead>
                <tbody>
                  {activeSnapshot.rules.map(rule => (
                    <tr key={rule.ruleId}>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{rule.nameFa}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                        {rule.type === 'HARD' ? 'بحرانی' : 'راهنما'}
                      </td>
                      <td
                        className={`border border-slate-300 px-2 py-1 text-center font-bold ${
                          rule.passed ? 'text-emerald-700' : rule.type === 'HARD' ? 'text-rose-700' : 'text-amber-700'
                        }`}
                      >
                        {rule.passed ? 'تأیید' : rule.type === 'HARD' ? 'نقض' : 'هشدار'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-slate-700">
                        {rule.messageFa}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Recent Saved History Snapshots */}
          {historySnapshots.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 border-r-4 border-indigo-600 pr-2">
                تاریخچه اخیر گزارش‌های ذخیره‌شده ({Math.min(historySnapshots.length, 12)} مورد آخر)
              </h3>
              <table className="w-full border-collapse text-[10px] border border-slate-300">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1 text-right">زمان ذخیره</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">الگو</th>
                    <th className="border border-slate-300 px-2 py-1 text-center">اعتبار</th>
                    <th className="border border-slate-300 px-2 py-1 text-center">تأیید / هشدار / خطا</th>
                  </tr>
                </thead>
                <tbody>
                  {historySnapshots.slice(0, 12).map(snap => (
                    <tr key={snap.id}>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{formatDateFa(snap.savedAtIso)}</td>
                      <td className="border border-slate-300 px-2 py-1">{getPatternLabelShort(snap.patternType)}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                        {snap.validityScore}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                        {snap.passedRulesCount} / {snap.warningsCount} / {snap.hardFailsCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-2 border-t border-slate-300 text-[10px] text-slate-500 flex items-center justify-between">
            <span>تولیدشده به‌صورت خودکار توسط پنل ممیزی و تحلیل پایداری</span>
            <span>برای ذخیره به شکل فایل PDF در پنجره چاپ گزینه «Save as PDF» را انتخاب کنید.</span>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

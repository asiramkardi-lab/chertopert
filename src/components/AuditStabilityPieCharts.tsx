/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditStabilityPieCharts: Interactive Recharts Donut & Bar Charts for the Audit Panel.
 * Supports switching between the active scenario's rule stability & history distribution
 * and simultaneous comparison across all active scenarios.
 */

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { BarChart3, Layers, PieChart as PieChartIcon, ShieldCheck } from 'lucide-react';
import type { AuditReportSnapshot } from '../engine/auditReportHistory';

interface AuditStabilityPieChartsProps {
  activeSnapshot: AuditReportSnapshot | null;
  snapshots: AuditReportSnapshot[];
  liveSnapshots: AuditReportSnapshot[];
  allScenarioSnapshots?: AuditReportSnapshot[];
}

interface ChartDatum {
  name: string;
  value: number;
  color: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: ChartDatum;
  }>;
  total: number;
}

const GlassPieTooltip: React.FC<CustomTooltipProps> = ({ active, payload, total }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const val = Number(item.value ?? 0);
  const pct = total > 0 ? Math.round((val / total) * 100) : 0;
  return (
    <div
      dir="rtl"
      className="rounded-xl px-2.5 py-1.5 bg-white/95 dark:bg-[#091122]/95 border border-slate-200 dark:border-slate-700 shadow-xl backdrop-blur-md text-[10.5px] text-slate-900 dark:text-slate-100"
    >
      <div className="flex items-center gap-1.5 font-bold">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: item.payload?.color || '#06b6d4' }}
        />
        <span>{item.name}</span>
      </div>
      <div className="font-mono tabular-nums text-[10px] text-slate-600 dark:text-slate-300 mt-0.5">
        {val} مورد ({pct}٪)
      </div>
    </div>
  );
};

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: { fullName?: string };
  }>;
}

const GlassBarTooltip: React.FC<BarTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const title = payload[0]?.payload?.fullName || '';
  return (
    <div
      dir="rtl"
      className="rounded-xl px-2.5 py-1.5 bg-white/95 dark:bg-[#091122]/95 border border-slate-200 dark:border-slate-700 shadow-xl backdrop-blur-md text-[10.5px] text-slate-900 dark:text-slate-100 space-y-0.5"
    >
      <div className="font-bold text-slate-900 dark:text-white">{title}</div>
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-3 font-mono tabular-nums text-[10px]">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span>{entry.name}</span>
          </span>
          <span className="font-bold">{entry.value}٪</span>
        </div>
      ))}
    </div>
  );
};

export const AuditStabilityPieCharts: React.FC<AuditStabilityPieChartsProps> = ({
  activeSnapshot,
  snapshots,
  liveSnapshots,
  allScenarioSnapshots
}) => {
  const allPool = useMemo(
    () => (allScenarioSnapshots && allScenarioSnapshots.length > 0 ? allScenarioSnapshots : liveSnapshots),
    [allScenarioSnapshots, liveSnapshots]
  );
  const canCompareAll = allPool.length > 1;
  const [scope, setScope] = useState<'CURRENT' | 'ALL'>(canCompareAll ? 'ALL' : 'CURRENT');
  const effectiveScope: 'CURRENT' | 'ALL' = canCompareAll ? scope : 'CURRENT';

  // 1) Rule stability breakdown (either active scenario or aggregate of all active scenarios)
  const stabilityData = useMemo<ChartDatum[]>(() => {
    const sources =
      effectiveScope === 'ALL'
        ? allPool
        : [activeSnapshot || liveSnapshots[0] || snapshots[0]].filter(Boolean) as AuditReportSnapshot[];
    if (sources.length === 0) return [];

    let passed = 0;
    let warnings = 0;
    let failed = 0;
    for (const s of sources) {
      passed += Math.max(0, s.passedRulesCount);
      warnings += Math.max(0, s.warningsCount);
      failed += Math.max(0, s.hardFailsCount);
    }

    const rows: ChartDatum[] = [];
    if (passed > 0) rows.push({ name: 'قوانین تأییدشده', value: passed, color: '#10b981' });
    if (warnings > 0) rows.push({ name: 'هشدارها', value: warnings, color: '#f59e0b' });
    if (failed > 0) rows.push({ name: 'خطاهای بحرانی', value: failed, color: '#f43f5e' });
    return rows;
  }, [effectiveScope, allPool, activeSnapshot, liveSnapshots, snapshots]);

  const stabilityTotal = useMemo(
    () => stabilityData.reduce((sum, d) => sum + d.value, 0),
    [stabilityData]
  );

  const stabilityPct = useMemo(() => {
    if (stabilityTotal === 0) return 0;
    const passed = stabilityData.find(d => d.name === 'قوانین تأییدشده')?.value ?? 0;
    return Math.round((passed / stabilityTotal) * 100);
  }, [stabilityData, stabilityTotal]);

  // 2) Validity score distribution (current scenario history vs all active scenarios)
  const scorePool = useMemo(
    () => (effectiveScope === 'ALL' ? allPool : [...liveSnapshots, ...snapshots]),
    [effectiveScope, allPool, liveSnapshots, snapshots]
  );

  const scoreDistData = useMemo<ChartDatum[]>(() => {
    if (scorePool.length === 0) return [];

    let high = 0;
    let medium = 0;
    let low = 0;

    for (const snap of scorePool) {
      if (snap.validityScore >= 80) high += 1;
      else if (snap.validityScore >= 55) medium += 1;
      else low += 1;
    }

    const rows: ChartDatum[] = [];
    if (high > 0) rows.push({ name: 'معتبر (۸۰–۱۰۰)', value: high, color: '#10b981' });
    if (medium > 0) rows.push({ name: 'متوسط (۵۵–۷۹)', value: medium, color: '#f59e0b' });
    if (low > 0) rows.push({ name: 'ضعیف (<۵۵)', value: low, color: '#f43f5e' });
    return rows;
  }, [scorePool]);

  const scoreDistTotal = useMemo(
    () => scoreDistData.reduce((sum, d) => sum + d.value, 0),
    [scoreDistData]
  );

  const avgValidity = useMemo(() => {
    if (scorePool.length === 0) return 0;
    const sum = scorePool.reduce((acc, s) => acc + s.validityScore, 0);
    return Math.round(sum / scorePool.length);
  }, [scorePool]);

  // 3) Side-by-side comparison bar data across all active scenarios
  const comparisonBars = useMemo(() => {
    if (!canCompareAll || effectiveScope !== 'ALL') return [];
    return allPool.map(s => {
      const totalRules = Math.max(1, s.totalRulesCount || s.passedRulesCount + s.warningsCount + s.hardFailsCount);
      const stability = Math.round((s.passedRulesCount / totalRules) * 100);
      const shortName = s.scenarioName.length > 14 ? `${s.scenarioName.slice(0, 13)}…` : s.scenarioName;
      return {
        id: s.scenarioId,
        name: shortName,
        fullName: s.scenarioName,
        validity: s.validityScore,
        stability,
        color: s.scenarioColor
      };
    });
  }, [canCompareAll, effectiveScope, allPool]);

  if (stabilityData.length === 0 && scoreDistData.length === 0) {
    return null;
  }

  return (
    <div data-testid="audit-stability-pie-charts" className="space-y-2.5">
      {/* Scope Switcher (Active Scenario vs All Active Scenarios) */}
      {canCompareAll && (
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
            <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>مقایسه همزمان پایداری و اعتبار</span>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 text-[10px]">
            <button
              type="button"
              data-testid="audit-chart-scope-all"
              onClick={() => setScope('ALL')}
              className={`px-2 py-0.5 rounded-md font-bold transition-colors ${
                effectiveScope === 'ALL'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              همه سناریوها ({allPool.length})
            </button>
            <button
              type="button"
              data-testid="audit-chart-scope-current"
              onClick={() => setScope('CURRENT')}
              className={`px-2 py-0.5 rounded-md font-bold transition-colors ${
                effectiveScope === 'CURRENT'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              سناریوی جاری
            </button>
          </div>
        </div>
      )}

      {/* Donut Charts Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Chart 1: Rule Stability */}
        <div className="rounded-xl bg-white/80 dark:bg-[#0b1222]/85 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/90 p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                {effectiveScope === 'ALL' ? 'پایداری تجمیعی قوانین (همه سناریوها)' : 'تحلیل پایداری قوانین سناریو'}
              </span>
            </div>
            <span className="font-mono tabular-nums text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              {stabilityPct}٪
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-[108px] h-[108px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stabilityData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={32}
                    outerRadius={47}
                    paddingAngle={3}
                    strokeWidth={0}
                    isAnimationActive
                    animationDuration={450}
                  >
                    {stabilityData.map(entry => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<GlassPieTooltip total={stabilityTotal} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono tabular-nums text-xs font-black text-slate-900 dark:text-white">
                  {stabilityPct}%
                </span>
                <span className="text-[8.5px] text-slate-500 dark:text-slate-400">پایداری</span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1">
              {stabilityData.map(item => (
                <div key={item.name} className="flex items-center justify-between gap-1.5 text-[10px]">
                  <span className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-300">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white shrink-0">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Chart 2: Validity Score Distribution */}
        <div className="rounded-xl bg-white/80 dark:bg-[#0b1222]/85 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/90 p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <PieChartIcon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                {effectiveScope === 'ALL' ? 'توزیع امتیاز اعتبار سناریوهای فعال' : 'توزیع امتیاز اعتبار گزارش‌ها'}
              </span>
            </div>
            <span className="font-mono tabular-nums text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
              میانگین {avgValidity}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-[108px] h-[108px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={scoreDistData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={32}
                    outerRadius={47}
                    paddingAngle={3}
                    strokeWidth={0}
                    isAnimationActive
                    animationDuration={450}
                  >
                    {scoreDistData.map(entry => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<GlassPieTooltip total={scoreDistTotal} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono tabular-nums text-xs font-black text-slate-900 dark:text-white">
                  {scoreDistTotal}
                </span>
                <span className="text-[8.5px] text-slate-500 dark:text-slate-400">
                  {effectiveScope === 'ALL' ? 'سناریو' : 'گزارش'}
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1">
              {scoreDistData.map(item => (
                <div key={item.name} className="flex items-center justify-between gap-1.5 text-[10px]">
                  <span className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-300">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white shrink-0">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Scenario Side-by-Side Comparison BarChart */}
      {comparisonBars.length > 1 && (
        <div
          data-testid="audit-all-scenarios-bar-chart"
          className="rounded-xl bg-white/80 dark:bg-[#0b1222]/85 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/90 p-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>مقایسه همزمان امتیاز اعتبار و پایداری سناریوهای فعال</span>
            </span>
            <div className="flex items-center gap-2 text-[9.5px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-cyan-500" /> اعتبار
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-emerald-500" /> پایداری
              </span>
            </div>
          </div>
          <div className="w-full h-[155px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonBars} margin={{ top: 6, right: 8, left: -18, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<GlassBarTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                <Bar dataKey="validity" name="اعتبار" fill="#06b6d4" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="stability" name="پایداری" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

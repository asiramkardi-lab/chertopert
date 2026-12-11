/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ScenarioDashboardPanel ("داشبورد سناریو"):
 * High-density executive overview of pinned & active scenarios showing
 * confirmation status, entry zones/prices, invalidation (stop-loss), and exit targets (TP1/TP2)
 * without opening full detail modals.
 */

import React, { useMemo, useState } from 'react';
import {
  Candle,
  WaveRole,
  WaveScenario,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS
} from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  WaveConfirmationStatus,
  inferWaveRole
} from '../engine/rulesEngine';
import { PatternEngines } from '../engine/patternEngines';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Layers,
  LayoutDashboard,
  Pin,
  TrendingDown,
  TrendingUp,
  XCircle
} from 'lucide-react';

interface ScenarioDashboardPanelProps {
  scenarios: WaveScenario[];
  activeScenarioId: string;
  onSelectScenario: (id: string) => void;
  onTogglePin?: (id: string) => void;
  overlayScenarioIds?: string[];
  onToggleOverlay?: (id: string) => void;
  onHoverScenario?: (id: string | null) => void;
  onOpenConfirmationReport: (scenarioId: string) => void;
  candles?: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  timeframe?: string;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
}

const DASHBOARD_LAYER_ITEMS: Array<{ key: keyof ScenarioChartOverlayFlags; label: string }> = [
  { key: 'prz', label: 'PRZ' },
  { key: 'tmv', label: 'TMV' },
  { key: 'fibLayers', label: 'فیبو' },
  { key: 'fibTimeZones', label: 'زمان فیبو' },
  { key: 'targets', label: 'اهداف' },
  { key: 'expectedPath', label: 'مسیر' },
  { key: 'patternGuides', label: 'الگو' },
  { key: 'subwaves', label: 'زیر امواج' }
];

type DashboardFilter = 'ALL' | 'PINNED' | 'CONFIRMED';

interface DashboardMetricRow {
  scenario: WaveScenario;
  confirmationStatus: WaveConfirmationStatus;
  confirmationScore: number;
  hardPassedCount: number;
  hardTotalCount: number;
  entryPriceText: string;
  entryActionLabelFa: string;
  entryActionTone: 'ENTER' | 'WAIT' | 'BLOCKED';
  stopLossPrice: number | null;
  stopDistancePct: number | null;
  target1Price: number | null;
  target1DistancePct: number | null;
  target2Price: number | null;
  riskRewardRatio: number | null;
}

function formatPriceCompact(price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) return '—';
  if (price >= 1000) return Math.round(price).toLocaleString();
  if (price >= 10) return price.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return price.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export const ScenarioDashboardPanel: React.FC<ScenarioDashboardPanelProps> = ({
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onTogglePin,
  overlayScenarioIds = [],
  onToggleOverlay,
  onHoverScenario,
  onOpenConfirmationReport,
  candles = [],
  parentRole = 'ROOT',
  parentWaveLabel = '',
  timeframe = '1D',
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays
}) => {
  const [filter, setFilter] = useState<DashboardFilter>('ALL');
  const [expandedLayersById, setExpandedLayersById] = useState<Record<string, boolean>>({});

  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;

  const rows = useMemo<DashboardMetricRow[]>(() => {
    const computed = scenarios.map(sc => {
      const resolvedRole: WaveRole =
        parentRole !== 'ROOT'
          ? parentRole
          : sc.parentLegLabel
          ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel)
          : 'ROOT';
      const resolvedLabel = parentWaveLabel || sc.parentLegLabel || '';

      const report = RulesEngine.generateWaveConfirmationReport(sc, {
        candles,
        parentRole: resolvedRole,
        parentWaveLabel: resolvedLabel,
        timeframe: sc.timeframe || timeframe
      });

      const projection =
        sc.vertices.length >= 2
          ? RulesEngine.predictScenarioProjections(sc, candles, resolvedRole, resolvedLabel)
          : null;

      const entryPlan = PatternEngines.analyzeEntryStrategy(sc, candles, {
        parentWaveLabel: resolvedLabel
      });

      const primaryPrz =
        projection?.przZones.find(z => z.isPrimary) || projection?.przZones[0] || null;

      let entryPriceText = '—';
      if (entryPlan.steps.length > 0 && entryPlan.steps[0].price > 0) {
        if (entryPlan.steps.length >= 2 && entryPlan.steps[1].price !== entryPlan.steps[0].price) {
          entryPriceText = `${formatPriceCompact(entryPlan.steps[0].price)} / ${formatPriceCompact(entryPlan.steps[1].price)}`;
        } else {
          entryPriceText = formatPriceCompact(entryPlan.steps[0].price);
        }
      } else if (primaryPrz) {
        entryPriceText = `${formatPriceCompact(primaryPrz.lowPrice)}–${formatPriceCompact(primaryPrz.highPrice)}`;
      } else if (sc.vertices.length > 0) {
        entryPriceText = formatPriceCompact(sc.vertices[sc.vertices.length - 1].price);
      }

      const stopLossPrice =
        entryPlan.stopLossPrice && entryPlan.stopLossPrice > 0
          ? entryPlan.stopLossPrice
          : projection?.invalidationPrice && projection.invalidationPrice > 0
          ? projection.invalidationPrice
          : sc.invalidationPrice > 0
          ? sc.invalidationPrice
          : null;

      const stopDistancePct =
        stopLossPrice && lastClose && lastClose > 0
          ? Math.round(((stopLossPrice - lastClose) / lastClose) * 1000) / 10
          : Number.isFinite(report.invalidationDistancePct)
          ? report.invalidationDistancePct
          : null;

      const nonInvTargets = (projection?.targets || []).filter(t => !t.isInvalidation && t.price > 0);
      const fallbackTargets = (sc.targets || []).filter(t => !t.isInvalidation && t.price > 0);
      const t1 = nonInvTargets[0] || fallbackTargets[0] || null;
      const t2 = nonInvTargets[1] || fallbackTargets[1] || null;

      const target1Price = t1 ? t1.price : null;
      const target1DistancePct =
        t1 && 'distancePct' in t1 && typeof t1.distancePct === 'number'
          ? t1.distancePct
          : target1Price && lastClose && lastClose > 0
          ? Math.round(((target1Price - lastClose) / lastClose) * 1000) / 10
          : null;

      const entryActionTone: DashboardMetricRow['entryActionTone'] =
        entryPlan.entryAction === 'ENTER' || entryPlan.entryAction === 'ENTER_RISKY_STRUCTURED'
          ? 'ENTER'
          : entryPlan.entryAction === 'DO_NOT_ENTER'
          ? 'BLOCKED'
          : 'WAIT';

      return {
        scenario: sc,
        confirmationStatus: report.confirmationStatus,
        confirmationScore: report.confirmationScore,
        hardPassedCount: report.hardPassedCount,
        hardTotalCount: report.hardTotalCount,
        entryPriceText,
        entryActionLabelFa: entryPlan.entryActionLabelFa,
        entryActionTone,
        stopLossPrice,
        stopDistancePct,
        target1Price,
        target1DistancePct,
        target2Price: t2 ? t2.price : null,
        riskRewardRatio: entryPlan.riskRewardRatio
      };
    });

    // Always pin important scenarios to the top while preserving original order
    return computed.sort((a, b) => {
      const aPinned = a.scenario.isPinned ? 1 : 0;
      const bPinned = b.scenario.isPinned ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [scenarios, candles, parentRole, parentWaveLabel, timeframe, lastClose]);

  const pinnedCount = useMemo(() => rows.filter(r => r.scenario.isPinned).length, [rows]);
  const confirmedCount = useMemo(
    () => rows.filter(r => r.confirmationStatus === 'CONFIRMED').length,
    [rows]
  );

  const visibleRows = useMemo(() => {
    if (filter === 'PINNED') return rows.filter(r => Boolean(r.scenario.isPinned));
    if (filter === 'CONFIRMED') return rows.filter(r => r.confirmationStatus === 'CONFIRMED');
    return rows;
  }, [rows, filter]);

  return (
    <div data-testid="scenario-dashboard-panel" className="space-y-2.5">
      {/* Compact Header & Segmented Filter */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <LayoutDashboard className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">داشبورد سریع سناریوها</h3>
        </div>
        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <span>{confirmedCount} تأییدشده</span>
          <span aria-hidden="true">·</span>
          <span>{pinnedCount} پین‌شده</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1 text-[10.5px]">
        <button
          type="button"
          data-testid="dashboard-filter-all"
          onClick={() => setFilter('ALL')}
          className={`py-1 px-1.5 rounded-md font-semibold whitespace-nowrap transition-colors tabular-nums ${
            filter === 'ALL' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          همه ({rows.length})
        </button>
        <button
          type="button"
          data-testid="dashboard-filter-pinned"
          onClick={() => setFilter('PINNED')}
          className={`py-1 px-1.5 rounded-md font-semibold whitespace-nowrap transition-colors tabular-nums ${
            filter === 'PINNED' ? 'bg-amber-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          پین‌شده ({pinnedCount})
        </button>
        <button
          type="button"
          data-testid="dashboard-filter-confirmed"
          onClick={() => setFilter('CONFIRMED')}
          className={`py-1 px-1.5 rounded-md font-semibold whitespace-nowrap transition-colors tabular-nums ${
            filter === 'CONFIRMED' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          تأییدشده ({confirmedCount})
        </button>
      </div>

      {/* Empty State */}
      {visibleRows.length === 0 && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-center space-y-1.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {filter === 'PINNED'
              ? 'هنوز سناریویی پین نشده است'
              : filter === 'CONFIRMED'
              ? 'سناریوی تأییدشده‌ای در این سطح یافت نشد'
              : 'سناریویی برای نمایش وجود ندارد'}
          </div>
          {filter === 'PINNED' && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              روی آیکون پین در کنار هر سناریو کلیک کنید تا همیشه در بالای لیست بماند.
            </p>
          )}
        </div>
      )}

      {/* High-Density Dashboard Rows */}
      <div
        className="space-y-2"
        onMouseLeave={() => onHoverScenario?.(null)}
      >
        {visibleRows.map((row, idx) => {
          const sc = row.scenario;
          const isActive = sc.id === activeScenarioId;
          const isOverlay = overlayScenarioIds.includes(sc.id);
          const isFirstUnpinnedAfterPinned =
            filter === 'ALL' &&
            pinnedCount > 0 &&
            !sc.isPinned &&
            idx > 0 &&
            Boolean(visibleRows[idx - 1]?.scenario.isPinned);

          const StatusIcon =
            row.confirmationStatus === 'CONFIRMED'
              ? CheckCircle2
              : row.confirmationStatus === 'CONDITIONAL'
              ? AlertTriangle
              : XCircle;

          const statusText =
            row.confirmationStatus === 'CONFIRMED'
              ? 'تأییدشده'
              : row.confirmationStatus === 'CONDITIONAL'
              ? 'مشروط'
              : 'تأییدنشده';

          const statusCls =
            row.confirmationStatus === 'CONFIRMED'
              ? 'text-emerald-700 dark:text-emerald-300'
              : row.confirmationStatus === 'CONDITIONAL'
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-rose-700 dark:text-rose-300';

          const shortName = sc.name.split('(')[0].trim();
          const patternShort = (PATTERN_LABELS_FA[sc.patternType] || sc.patternType).split('(')[0].trim();

          return (
            <React.Fragment key={sc.id}>
              {isFirstUnpinnedAfterPinned && (
                <div className="flex items-center gap-2 pt-0.5 text-[10px] text-slate-500">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800/80" />
                  <span>سایر سناریوها</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800/80" />
                </div>
              )}

              <div
                data-testid={`dashboard-row-${sc.id}`}
                onClick={() => onSelectScenario(sc.id)}
                onMouseEnter={() => onHoverScenario?.(sc.id)}
                onMouseLeave={() => onHoverScenario?.(null)}
                style={{ '--fei-enter-delay': `${Math.min(idx, 10) * 32}ms` } as React.CSSProperties}
                className={`fei-scenario-enter p-2.5 rounded-xl border cursor-pointer transition-colors space-y-2 ${
                  isActive
                    ? 'bg-cyan-50/70 dark:bg-[#0f1a33] border-cyan-500 dark:border-cyan-500/55'
                    : sc.isPinned
                    ? 'bg-amber-50/50 dark:bg-[#0c1427] border-amber-300 dark:border-amber-500/35 hover:border-amber-400'
                    : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {/* Row Header: Scenario Identity + Status + 1-Click Actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: sc.color || '#38bdf8' }}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{shortName}</span>
                      {sc.direction === 'BULLISH' ? (
                        <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 flex-wrap">
                      <span
                        data-testid={`dashboard-validity-badge-${sc.id}`}
                        className={`fei-validity-badge text-[10px] ${
                          row.confirmationStatus === 'CONFIRMED'
                            ? 'fei-validity-badge-valid'
                            : row.confirmationStatus === 'CONDITIONAL'
                            ? 'fei-validity-badge-warn'
                            : 'fei-validity-badge-invalid'
                        }`}
                      >
                        <StatusIcon className="w-3 h-3 shrink-0" />
                        <span>{statusText}</span>
                        <span>{row.confirmationScore}%</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="truncate max-w-[125px]">{patternShort}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        قوانین {row.hardPassedCount}/{row.hardTotalCount}
                      </span>
                    </div>
                  </div>

                  {/* Quick Actions: Pin, Analytical Layers, Overlay Eye, Report */}
                  <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    {onTogglePin && (
                      <button
                        type="button"
                        data-testid={`dashboard-pin-${sc.id}`}
                        onClick={() => onTogglePin(sc.id)}
                        title={sc.isPinned ? 'برداشتن پین از بالا' : 'پین کردن در بالای لیست'}
                        className={`p-1.5 rounded-lg border transition-colors ${
                          sc.isPinned
                            ? 'bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-300'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {onToggleScenarioOverlay && (() => {
                      const scFlags = overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                      const activeLayerCount = DASHBOARD_LAYER_ITEMS.filter(item => scFlags[item.key]).length;
                      const isLayersOpen = Boolean(expandedLayersById[sc.id]);
                      return (
                        <button
                          type="button"
                          data-testid={`dashboard-layers-toggle-${sc.id}`}
                          onClick={() =>
                            setExpandedLayersById(prev => ({ ...prev, [sc.id]: !prev[sc.id] }))
                          }
                          title="لایه‌های تحلیلی این سناریو"
                          className={`px-1.5 py-1.5 rounded-lg border inline-flex items-center gap-1 text-[10px] font-semibold transition-colors ${
                            isLayersOpen || activeLayerCount > 0
                              ? 'bg-indigo-50 border-indigo-300 text-indigo-800 dark:bg-indigo-500/20 dark:border-indigo-500/50 dark:text-cyan-200'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5 shrink-0" />
                          {activeLayerCount > 0 && (
                            <span className="font-mono tabular-nums">{activeLayerCount}</span>
                          )}
                        </button>
                      );
                    })()}

                    {onToggleOverlay && !isActive && (
                      <button
                        type="button"
                        onClick={() => onToggleOverlay(sc.id)}
                        title={isOverlay ? 'مخفی کردن مقایسه روی چارت' : 'نمایش هم‌زمان روی چارت'}
                        className={`p-1.5 rounded-lg border transition-colors ${
                          isOverlay
                            ? 'bg-cyan-50 border-cyan-300 text-cyan-700 dark:bg-cyan-500/20 dark:border-cyan-500/45 dark:text-cyan-300'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`dashboard-report-${sc.id}`}
                      onClick={() => onOpenConfirmationReport(sc.id)}
                      title="مشاهده گزارش کامل تأییدیه"
                      className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-600/15 dark:hover:bg-indigo-600/30 border border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-cyan-300 transition-colors"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {onToggleScenarioOverlay && expandedLayersById[sc.id] && (() => {
                  const scFlags = overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                  const activeCount = DASHBOARD_LAYER_ITEMS.filter(item => scFlags[item.key]).length;
                  return (
                    <div
                      data-testid={`dashboard-layers-drawer-${sc.id}`}
                      onClick={e => e.stopPropagation()}
                      className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-slate-700 dark:text-slate-300 font-semibold">لایه‌های تحلیلی این سناریو</span>
                        {onResetScenarioOverlays && activeCount > 0 && (
                          <button
                            type="button"
                            onClick={() => onResetScenarioOverlays(sc.id)}
                            className="text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 font-semibold"
                          >
                            خاموش ({activeCount})
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {DASHBOARD_LAYER_ITEMS.map(item => {
                          const enabled = Boolean(scFlags[item.key]);
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => onToggleScenarioOverlay(item.key, sc.id)}
                              className={`px-2 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                                enabled
                                  ? 'bg-cyan-100 border-cyan-300 text-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/50 dark:text-cyan-200'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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

                {/* Single-Level Tabular Grid: Entry / Stop-Invalidation / Exit Targets */}
                <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-slate-200 dark:border-slate-800/80 text-[10.5px]">
                  <div>
                    <div className="text-[9.5px] text-slate-500">نقطه ورود</div>
                    <div className="font-mono font-bold text-cyan-700 dark:text-cyan-200 tabular-nums truncate">
                      {row.entryPriceText}
                    </div>
                    <div
                      className={`text-[9.5px] truncate ${
                        row.entryActionTone === 'ENTER'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : row.entryActionTone === 'BLOCKED'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {row.entryActionLabelFa}
                    </div>
                  </div>

                  <div>
                    <div className="text-[9.5px] text-slate-500">خروج / ابطال (SL)</div>
                    <div className="font-mono font-bold text-rose-700 dark:text-rose-300 tabular-nums truncate">
                      {formatPriceCompact(row.stopLossPrice)}
                    </div>
                    <div className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.stopDistancePct !== null ? `${row.stopDistancePct}%` : '—'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[9.5px] text-slate-500">تارگت خروج (TP)</div>
                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums truncate">
                      {formatPriceCompact(row.target1Price)}
                    </div>
                    <div className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {row.target1DistancePct !== null
                        ? `${row.target1DistancePct >= 0 ? '+' : ''}${row.target1DistancePct}%`
                        : '—'}
                      {row.riskRewardRatio !== null ? ` · R:R ${row.riskRewardRatio}` : ''}
                    </div>
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

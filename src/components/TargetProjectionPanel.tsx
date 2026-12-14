/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TargetProjectionPanel: Single-Elevation Last-Leg Target Predictor & PRZ/TMV Studio.
 * Displays compact scenario switcher, flat hairline-divided PRZ/TMV/Invalidation strip,
 * probable target table, trailing stop & wave extension analysis, entry strategy, and chart layers.
 */

import React, { useMemo, useState } from 'react';
import {
  Candle,
  DrillDownContext,
  WaveRole,
  WaveScenario,
  WaveVertex,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS
} from '../types/elliott';
import { PATTERN_LABELS_FA } from '../engine/rulesEngine';
import { TargetProjectionEngine } from '../engine/targetProjectionEngine';
import { PatternEngines } from '../engine/patternEngines';
import { snapVertexToCandleExtreme } from '../engine/patternDrawingTools';
import {
  validateWaveExtension,
  detectWave3Extension,
  TMVPrime,
  TMVIdeal,
  TMVAlternate
} from '../engine/extensionEngine';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Crosshair,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap
} from 'lucide-react';
import { EntryStrategyPanel } from './EntryStrategyPanel';

export interface TargetProjectionBranchItem {
  id: string;
  scenario: WaveScenario;
  timeframe: string;
  branchPathLabel: string;
  parentRole: WaveRole;
  parentWaveLabel: string;
  isActiveOnChart: boolean;
  drillStackPath?: DrillDownContext[];
  candlesForBranch: Candle[];
  onActivateBranch: () => void;
}

interface TargetProjectionPanelProps {
  currentLevelScenarios: WaveScenario[];
  allBranchItems?: TargetProjectionBranchItem[];
  activeScenarioId: string;
  candles: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  onSelectScenario: (scenarioId: string) => void;
  onHoverScenario?: (scenarioId: string | null) => void;
  showPRZ: boolean;
  onToggleShowPRZ?: () => void;
  showTMV?: boolean;
  onToggleShowTMV?: () => void;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  onUpdateVertices?: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  onToggleLock?: (scenarioId?: string) => void;
}

type TargetPanelTab = 'TARGETS' | 'TMV_TRAILING' | 'ENTRY' | 'LAYERS';

const TARGET_PANEL_LAYER_ITEMS: Array<{ key: keyof ScenarioChartOverlayFlags; label: string }> = [
  { key: 'prz', label: 'PRZ' },
  { key: 'tmv', label: 'TMV' },
  { key: 'fibLayers', label: 'فیبو' },
  { key: 'fibTimeZones', label: 'زمان فیبو' },
  { key: 'targets', label: 'اهداف' },
  { key: 'expectedPath', label: 'مسیر' },
  { key: 'patternGuides', label: 'الگو' },
  { key: 'subwaves', label: 'زیر امواج' }
];

export const TargetProjectionPanel: React.FC<TargetProjectionPanelProps> = ({
  currentLevelScenarios,
  allBranchItems = [],
  activeScenarioId,
  candles,
  parentRole = 'ROOT',
  parentWaveLabel = '',
  onSelectScenario,
  onHoverScenario,
  showPRZ,
  onToggleShowPRZ,
  showTMV = true,
  onToggleShowTMV,
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  onUpdateVertices,
  onToggleLock
}) => {
  const [scope, setScope] = useState<'LEVEL' | 'TREE'>('LEVEL');
  const [innerTab, setInnerTab] = useState<TargetPanelTab>('TARGETS');
  const [selectedVertexIdx, setSelectedVertexIdx] = useState<number>(-1);

  const activeScShortName = useMemo(() => {
    const sc = currentLevelScenarios.find(s => s.id === activeScenarioId);
    return sc ? sc.name.split('(')[0].trim() : 'سناریوی فعال';
  }, [currentLevelScenarios, activeScenarioId]);

  const itemsToRender = useMemo(() => {
    if (scope === 'TREE' && allBranchItems.length > 0) {
      return allBranchItems;
    }
    return currentLevelScenarios
      .filter(sc => !sc.isDiscarded)
      .map<TargetProjectionBranchItem>(sc => ({
        id: sc.id,
        scenario: sc,
        timeframe: sc.timeframe,
        branchPathLabel: parentWaveLabel
          ? `${parentWaveLabel} (${sc.timeframe})`
          : `سطح کلان (${sc.timeframe})`,
        parentRole,
        parentWaveLabel,
        isActiveOnChart: sc.id === activeScenarioId,
        candlesForBranch: candles,
        onActivateBranch: () => onSelectScenario(sc.id)
      }));
  }, [
    scope,
    allBranchItems,
    currentLevelScenarios,
    parentRole,
    parentWaveLabel,
    activeScenarioId,
    candles,
    onSelectScenario
  ]);

  const focusedItem = useMemo(() => {
    if (itemsToRender.length === 0) return null;
    return (
      itemsToRender.find(i => i.isActiveOnChart || i.scenario.id === activeScenarioId) ||
      itemsToRender[0]
    );
  }, [itemsToRender, activeScenarioId]);

  const projectionData = useMemo(() => {
    if (!focusedItem) return null;
    const { scenario } = focusedItem;
    const report = TargetProjectionEngine.projectScenario(
      scenario,
      focusedItem.candlesForBranch,
      focusedItem.parentRole,
      focusedItem.parentWaveLabel
    );
    const primaryPrz = report.przZones.find(z => z.isPrimary) || report.przZones[0];
    const primaryTmv = report.tmvZones?.find(z => z.isPrimary) || report.tmvZones?.[0];
    const tmvTrailing = PatternEngines.analyzeExtensionAndTrailing(
      scenario,
      focusedItem.candlesForBranch,
      report.tmvSummary?.prime,
      report.tmvSummary?.ideal100,
      report.tmvSummary?.alternate1618,
      focusedItem.parentWaveLabel
    );

    const s18Verts = scenario.vertices;
    const s18W1 = s18Verts.length >= 2 ? Math.abs(s18Verts[1].price - s18Verts[0].price) : 100;
    const s18W3 = s18Verts.length >= 4 ? Math.abs(s18Verts[3].price - s18Verts[2].price) : 100;
    const s18W5 = s18Verts.length >= 6 ? Math.abs(s18Verts[5].price - s18Verts[4].price) : 100;
    const s18RelExt =
      s18Verts.length >= 4
        ? PatternEngines.evaluateRelativeWaveExtension({
            wave1Len: s18W1,
            wave3Len: s18W3,
            wave5Len: s18Verts.length >= 6 ? s18W5 : s18W1
          })
        : null;
    const s18Wave5Ext =
      s18Verts.length >= 6 && s18W3 > 0
        ? PatternEngines.evaluateWave5Extension({ wave5PctOf3: (s18W5 / s18W3) * 100 })
        : null;
    const s18TmvExact =
      s18Verts.length >= 3
        ? PatternEngines.evaluateTmvTargets({
            x: s18Verts[0].price,
            y: s18Verts[1].price,
            z: s18Verts[2].price,
            direction: scenario.direction
          })
        : null;
    const s18WaveExtCheck = validateWaveExtension(scenario, focusedItem.candlesForBranch);
    const s18Wave3ExtCheck = detectWave3Extension(scenario);
    const s18PrimeVal = TMVPrime(scenario);
    const s18IdealVal = TMVIdeal(scenario);
    const s18AltVal = TMVAlternate(scenario);
    const isDiagonalPattern =
      scenario.patternType === 'LEADING_DIAGONAL' ||
      scenario.patternType === 'ANTI_LEADING_DIAGONAL' ||
      scenario.patternType === 'ENDING_DIAGONAL' ||
      scenario.patternType === 'ANTI_DIAGONAL';
    const diagonalInfo = isDiagonalPattern
      ? PatternEngines.analyzeDiagonal(scenario, focusedItem.candlesForBranch)
      : null;
    const zigzagInfo =
      scenario.patternType === 'ZIGZAG'
        ? PatternEngines.analyzeZigzag(scenario, focusedItem.candlesForBranch)
        : null;

    return {
      report,
      primaryPrz,
      primaryTmv,
      tmvTrailing,
      s18RelExt,
      s18Wave5Ext,
      s18TmvExact,
      s18WaveExtCheck,
      s18Wave3ExtCheck,
      s18PrimeVal,
      s18IdealVal,
      s18AltVal,
      diagonalInfo,
      zigzagInfo
    };
  }, [focusedItem]);

  return (
    <div className="space-y-2.5 min-w-0" onMouseLeave={() => onHoverScenario?.(null)}>
      {/* Top Control Dock */}
      <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 p-2.5 space-y-2 shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white min-w-0">
            <Target className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">پیش‌بینی تارگت و نواحی PRZ / TMV</span>
          </div>
          <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {itemsToRender.length} سناریو
          </span>
        </div>

        {/* Unified PRZ & TMV Chart Visibility Rail */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleShowPRZ}
            title={`تغییر نمایش PRZ برای ${activeScShortName}`}
            className={`min-h-[32px] flex items-center justify-between gap-1.5 px-2.5 rounded-lg border text-[10.5px] font-semibold transition-colors ${
              showPRZ
                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/45 text-amber-800 dark:text-amber-200'
                : 'bg-slate-50 dark:bg-slate-950/90 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              {showPRZ ? (
                <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">PRZ</span>
            </span>
            <span className="font-mono text-[9.5px] shrink-0">{showPRZ ? 'فعال' : 'مخفی'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleShowTMV}
            title={`تغییر نمایش TMV برای ${activeScShortName}`}
            className={`min-h-[32px] flex items-center justify-between gap-1.5 px-2.5 rounded-lg border text-[10.5px] font-semibold transition-colors ${
              showTMV
                ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-500/45 text-sky-800 dark:text-sky-200'
                : 'bg-slate-50 dark:bg-slate-950/90 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              {showTMV ? (
                <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">TMV</span>
            </span>
            <span className="font-mono text-[9.5px] shrink-0">{showTMV ? 'فعال' : 'مخفی'}</span>
          </button>
        </div>

        {/* Scope Switcher */}
        {allBranchItems.length > 0 && (
          <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setScope('LEVEL')}
              className={`min-h-[30px] rounded-md font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                scope === 'LEVEL'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="w-3 h-3 shrink-0" />
              <span>سطح فعلی</span>
            </button>
            <button
              type="button"
              onClick={() => setScope('TREE')}
              className={`min-h-[30px] rounded-md font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                scope === 'TREE'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <GitBranch className="w-3 h-3 shrink-0" />
              <span>کل درخت ({allBranchItems.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* Compact Scenario Switcher List (only when >1 scenarios exist) */}
      {itemsToRender.length > 1 && (
        <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 overflow-hidden shadow-sm dark:shadow-none">
          <div className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span>انتخاب سناریو برای تحلیل تارگت</span>
            <span className="font-mono tabular-nums">{itemsToRender.length} مورد</span>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/70">
            {itemsToRender.map(item => {
              const isSelected = focusedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onActivateBranch}
                  onMouseEnter={() => {
                    if (scope === 'LEVEL') onHoverScenario?.(item.scenario.id);
                  }}
                  className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-right transition-colors ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-600/15 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.scenario.color }}
                    />
                    <span className="text-[11px] font-semibold truncate">
                      {item.scenario.name.split('(')[0].trim()}
                    </span>
                    {scope === 'TREE' && (
                      <span className="text-[9.5px] font-mono text-indigo-700 dark:text-indigo-300 truncate shrink-0">
                        {item.branchPathLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSelected && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    )}
                    <span className="text-[10.5px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
                      {item.scenario.validityScore}٪
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Focused Scenario Projection Workspace */}
      {!focusedItem || !projectionData ? (
        <div className="p-4 rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-center">
          سناریوی فعالی برای پیش‌بینی تارگت انتخاب نشده است.
        </div>
      ) : (
        (() => {
          const { scenario } = focusedItem;
          const {
            report,
            primaryPrz,
            primaryTmv,
            tmvTrailing,
            s18RelExt,
            s18Wave5Ext,
            s18TmvExact,
            s18WaveExtCheck,
            s18Wave3ExtCheck,
            s18PrimeVal,
            s18IdealVal,
            s18AltVal,
            diagonalInfo,
            zigzagInfo
          } = projectionData;
          const isNextBull = report.nextDirection === 'BULLISH';
          const scFlags: ScenarioChartOverlayFlags =
            overlayFlagsByScenarioId[scenario.id] ??
            (focusedItem.isActiveOnChart
              ? { ...DEFAULT_SCENARIO_OVERLAY_FLAGS, prz: showPRZ, tmv: showTMV }
              : DEFAULT_SCENARIO_OVERLAY_FLAGS);
          const scActiveLayerCount = TARGET_PANEL_LAYER_ITEMS.filter(l => scFlags[l.key]).length;

          return (
            <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-cyan-400 dark:border-cyan-500/40 overflow-hidden shadow-sm dark:shadow-none">
              {/* Scenario Identity & Next Move Brief */}
              <div className="p-2.5 space-y-2 bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0 mt-1"
                      style={{ backgroundColor: scenario.color }}
                    />
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{scenario.name}</h4>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                        <span className="font-mono text-indigo-700 dark:text-indigo-300">
                          {focusedItem.branchPathLabel}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600">·</span>
                        <span>{PATTERN_LABELS_FA[scenario.patternType].split('(')[0].trim()}</span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 whitespace-nowrap ${
                      isNextBull
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/35 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    {isNextBull ? (
                      <TrendingUp className="w-3 h-3 shrink-0" />
                    ) : (
                      <TrendingDown className="w-3 h-3 shrink-0" />
                    )}
                    <span>{isNextBull ? 'گام بعدی صعودی' : 'گام بعدی نزولی'}</span>
                  </span>
                </div>

                <div className="text-[10.5px] text-slate-700 dark:text-slate-300 leading-relaxed flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">{report.lastLegLabel}</span>
                  <span className="text-slate-400 dark:text-slate-600">·</span>
                  <span>{report.expectedNextMoveFa}</span>
                </div>
                {report.completedStructure && (
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-emerald-700 dark:text-emerald-300 font-medium truncate">
                      مبنا: {report.completedStructure.structureLabelFa}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      مبدأ {report.completedStructure.launchVertex.label}:{' '}
                      {report.completedStructure.anchorPrice.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {/* Clean 4-Tab Inner Navigation */}
              <div
                role="tablist"
                aria-label="جزئیات تارگت و ورود"
                className="grid grid-cols-4 gap-1 p-1.5 bg-slate-100 dark:bg-slate-950 border-y border-slate-200 dark:border-slate-800/80 text-[10.5px]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={innerTab === 'TARGETS'}
                  onClick={() => setInnerTab('TARGETS')}
                  className={`min-h-[30px] px-1 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                    innerTab === 'TARGETS'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <Target className="w-3 h-3 shrink-0" />
                  <span>اهداف</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={innerTab === 'TMV_TRAILING'}
                  onClick={() => setInnerTab('TMV_TRAILING')}
                  className={`min-h-[30px] px-1 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                    innerTab === 'TMV_TRAILING'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <Zap className="w-3 h-3 shrink-0" />
                  <span>حد ضرر</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={innerTab === 'ENTRY'}
                  onClick={() => setInnerTab('ENTRY')}
                  className={`min-h-[30px] px-1 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                    innerTab === 'ENTRY'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <Crosshair className="w-3 h-3 shrink-0" />
                  <span>ورود</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={innerTab === 'LAYERS'}
                  onClick={() => setInnerTab('LAYERS')}
                  className={`min-h-[30px] px-1 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                    innerTab === 'LAYERS'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3 shrink-0" />
                  <span>سطوح</span>
                </button>
              </div>

              {/* Tab Content */}
              <div className="p-2.5 space-y-2.5">
                {innerTab === 'TARGETS' && (() => {
                  const verts = scenario.vertices;
                  const activeVIdx =
                    verts.length === 0
                      ? -1
                      : selectedVertexIdx >= 0 && selectedVertexIdx < verts.length
                      ? selectedVertexIdx
                      : verts.length - 1;
                  const activeVertex = activeVIdx >= 0 ? verts[activeVIdx] : null;
                  const branchCandles = focusedItem.candlesForBranch;

                  let bMin = Number.POSITIVE_INFINITY;
                  let bMax = Number.NEGATIVE_INFINITY;
                  for (const c of branchCandles) {
                    if (Number.isFinite(c.low) && c.low < bMin) bMin = c.low;
                    if (Number.isFinite(c.high) && c.high > bMax) bMax = c.high;
                  }
                  for (const v of verts) {
                    if (Number.isFinite(v.price) && v.price > 0) {
                      if (v.price < bMin) bMin = v.price;
                      if (v.price > bMax) bMax = v.price;
                    }
                  }
                  if (!Number.isFinite(bMin) || !Number.isFinite(bMax) || bMin <= 0 || bMax <= 0) {
                    bMin = 1;
                    bMax = 100;
                  }
                  const safeActivePrice =
                    activeVertex && Number.isFinite(activeVertex.price) && activeVertex.price > 0
                      ? activeVertex.price
                      : (bMin + bMax) / 2;
                  const bSpan = Math.max(bMax - bMin, bMin * 0.04, 1e-6);
                  const sliderMin = Math.max(
                    1e-8,
                    Math.min(bMin - bSpan * 0.1, safeActivePrice * 0.96)
                  );
                  const sliderMax = Math.max(
                    sliderMin + 1e-6,
                    bMax + bSpan * 0.1,
                    safeActivePrice * 1.04
                  );
                  const sliderRange = Math.max(1e-6, sliderMax - sliderMin);
                  const sliderStep = Math.max(1e-8, sliderRange / 400);
                  const decimals =
                    sliderRange < 0.1 ? 5 : sliderRange < 2 ? 4 : sliderRange < 50 ? 2 : sliderRange < 500 ? 1 : 0;
                  const roundVal = (n: number) => {
                    const f = Math.pow(10, decimals);
                    return Math.round(n * f) / f;
                  };

                  return (
                  <div className="space-y-2.5" data-testid="target-levels-grid-dashboard">
                    {/* Compact 3-Column PRZ / TMV / Invalidation KPI Grid */}
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 dark:divide-slate-800/80">
                      {/* PRZ */}
                      <div className="p-2 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                            <Layers className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>ناحیه PRZ</span>
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {primaryPrz ? `${primaryPrz.confidence}٪` : scFlags.prz ? 'فعال' : 'مخفی'}
                          </span>
                        </div>
                        {primaryPrz ? (
                          <>
                            <div className="text-[11px] font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              {primaryPrz.lowPrice.toLocaleString()} –{' '}
                              {primaryPrz.highPrice.toLocaleString()}
                            </div>
                            <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                              {primaryPrz.contributingRatios.join(' + ')}
                            </div>
                          </>
                        ) : (
                          <div className="text-[10.5px] text-slate-500">محاسبه نشده</div>
                        )}
                      </div>

                      {/* TMV */}
                      <div className="p-2 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1">
                            <Zap className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                            <span>ناحیه TMV</span>
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {scFlags.tmv ? 'فعال' : 'مخفی'}
                          </span>
                        </div>
                        {primaryTmv ? (
                          <>
                            <div className="text-[11px] font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              {primaryTmv.lowPrice.toLocaleString()} –{' '}
                              {primaryTmv.highPrice.toLocaleString()}
                            </div>
                            <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                              ایده‌آل: {primaryTmv.ideal100Price.toLocaleString()}
                            </div>
                          </>
                        ) : (
                          <div className="text-[10.5px] text-slate-500">محاسبه نشده</div>
                        )}
                      </div>

                      {/* Invalidation */}
                      <div className="p-2 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            <span>حد ابطال</span>
                          </span>
                        </div>
                        <div className="text-[11px] font-mono font-bold text-rose-700 dark:text-rose-200 tabular-nums">
                          {report.invalidationPrice > 0
                            ? report.invalidationPrice.toLocaleString()
                            : '—'}
                        </div>
                        <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                          فاز: {report.lastLegPatternPhaseFa}
                        </div>
                      </div>
                    </div>

                    {/* Bahari 19-Session Expected Path Sequence Strip */}
                    {report.expectedPathPlan && report.expectedPathPlan.points.length >= 2 && (
                      <div
                        data-testid="bahari-expected-path-panel"
                        className="rounded-lg bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-200 dark:border-cyan-500/30 p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-cyan-800 dark:text-cyan-200">
                            <GitBranch className="w-3.5 h-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                            <span>مسیر پیش‌بینی الیوت پیشرفته (۱۹ جلسه)</span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <ShieldCheck className="w-3 h-3 shrink-0" />
                            <span>{report.expectedPathPlan.cadenceLabelFa}</span>
                          </span>
                        </div>

                        <p className="text-[10px] text-slate-700 dark:text-slate-300 leading-relaxed">
                          {report.expectedPathPlan.summaryFa}
                        </p>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                          {report.expectedPathPlan.points.slice(1).map((pt, idx) => (
                            <div
                              key={`exp-step-${pt.label}-${idx}`}
                              title={`${pt.sessionRef}: ${pt.ruleNoteFa}`}
                              className={`rounded-md px-1.5 py-1 border text-[9.5px] ${
                                pt.phaseKind === 'POST_PATTERN_TRANSITION'
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-500/35'
                                  : 'bg-white/85 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-bold text-cyan-800 dark:text-cyan-200">
                                  موج {pt.label}
                                </span>
                                <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                                  ({pt.internalSubwaves}موجی)
                                </span>
                              </div>
                              <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums text-[11px]">
                                {pt.price.toLocaleString()}
                              </div>
                              <div className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate">
                                {pt.ratioLabel}
                              </div>
                            </div>
                          ))}
                        </div>

                        {report.expectedPathPlan.warningsFa.length > 0 && (
                          <div className="text-[10.5px] text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 rounded px-2 py-1 leading-relaxed">
                            {report.expectedPathPlan.warningsFa[0]}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Grid-Based Target Price Levels with Intuitive Level Icons */}
                    {report.targets.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {report.targets.map((tgt, tgtIdx) => {
                          const signedPct =
                            tgt.distancePct > 0 ? `+${tgt.distancePct}%` : `${tgt.distancePct}%`;
                          const isTopProb = tgtIdx === 0 || tgt.probabilityScore >= 78;
                          const isTmv = tgt.type === 'TMV';
                          const isExt =
                            tgt.type === 'FIB_EXTENSION' ||
                            tgt.ratioLabel.includes('161') ||
                            tgt.ratioLabel.includes('261');
                          const LevelIcon = isTopProb
                            ? Award
                            : isTmv
                            ? Zap
                            : isExt
                            ? Sparkles
                            : Target;

                          return (
                            <div
                              key={tgt.id}
                              data-testid={`target-level-card-${tgtIdx}`}
                              className={`rounded-lg border p-2 space-y-1.5 transition-colors flex flex-col justify-between ${
                                isTopProb
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-500/40'
                                  : isTmv
                                  ? 'bg-amber-50/70 dark:bg-amber-950/15 border-amber-300 dark:border-amber-500/35'
                                  : 'bg-slate-50 dark:bg-slate-950/90 border-slate-200 dark:border-slate-800/85 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1.5 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                                      isTopProb
                                        ? 'bg-emerald-100 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                        : isTmv
                                        ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300'
                                        : isExt
                                        ? 'bg-cyan-100 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
                                        : 'bg-indigo-100 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                                    }`}
                                    title={tgt.basisFa}
                                  >
                                    <LevelIcon className="w-3.5 h-3.5 shrink-0" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-[10.5px] font-bold text-slate-900 dark:text-slate-100 truncate">
                                      {tgt.label}
                                    </div>
                                    <div className="flex items-center gap-1 text-[9.5px] font-mono">
                                      <span
                                        className={
                                          isTmv
                                            ? 'text-amber-700 dark:text-amber-300 font-bold'
                                            : isTopProb
                                            ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                                            : 'text-indigo-700 dark:text-indigo-300 font-bold'
                                        }
                                      >
                                        {tgt.ratioLabel}
                                      </span>
                                      <span className="text-slate-400 dark:text-slate-600">·</span>
                                      <span
                                        dir="ltr"
                                        className={
                                          tgt.distancePct >= 0
                                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                            : 'text-rose-600 dark:text-rose-400 font-semibold'
                                        }
                                      >
                                        {signedPct}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-left shrink-0">
                                  <div className="flex items-center justify-end gap-0.5 font-mono font-black text-xs text-slate-900 dark:text-white tabular-nums">
                                    {isNextBull ? (
                                      <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    ) : (
                                      <TrendingDown className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                                    )}
                                    <span>{tgt.price.toLocaleString()}</span>
                                  </div>
                                  <div className="text-[9.5px] font-mono text-cyan-700 dark:text-cyan-300 font-bold tabular-nums">
                                    احتمال {tgt.probabilityScore}٪
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <div className="h-1 rounded bg-slate-200 dark:bg-slate-800/90 overflow-hidden">
                                  <div
                                    className={`h-full rounded ${
                                      isTopProb
                                        ? 'bg-emerald-500 dark:bg-emerald-400'
                                        : isTmv
                                        ? 'bg-amber-500 dark:bg-amber-400'
                                        : 'bg-cyan-500 dark:bg-cyan-400'
                                    }`}
                                    style={{
                                      width: `${Math.min(100, Math.max(12, tgt.probabilityScore))}%`
                                    }}
                                  />
                                </div>
                                <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                                  {tgt.basisFa}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 py-2 text-center">
                        تارگت مستقیمی برای این پیکربندی ثبت نشده است.
                      </p>
                    )}

                    {/* Live Bidirectional Pivot Price Slider (syncs instantly with chart edits) */}
                    {onUpdateVertices && activeVertex && activeVIdx >= 0 && (
                      <div
                        data-testid="target-live-pivot-slider-box"
                        className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/90 p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10.5px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                            <span>تنظیم زنده پیوت و بروزرسانی تارگت‌ها</span>
                          </span>
                          {scenario.isLocked && onToggleLock && (
                            <button
                              type="button"
                              onClick={() => onToggleLock(scenario.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/45 text-amber-800 dark:text-amber-200 text-[10px] font-bold"
                            >
                              <Lock className="w-2.5 h-2.5 shrink-0" />
                              <span>باز کردن قفل</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                          {verts.map((v, idx) => {
                            const selected = idx === activeVIdx;
                            return (
                              <button
                                key={`tp-v-${idx}`}
                                type="button"
                                onClick={() => setSelectedVertexIdx(idx)}
                                className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 transition-colors ${
                                  selected
                                    ? 'bg-cyan-600 border-cyan-500 text-white'
                                    : 'bg-white dark:bg-[#0b1326] border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {v.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="text-slate-700 dark:text-slate-300 font-semibold">
                            نقطه <span className="font-mono text-cyan-700 dark:text-cyan-300">{activeVertex.label}</span> (کندل #{activeVertex.candleIndex + 1})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              {Number.isFinite(activeVertex.price) ? activeVertex.price.toLocaleString() : '—'}
                            </span>
                            <button
                              type="button"
                              disabled={scenario.isLocked || branchCandles.length === 0}
                              onClick={() =>
                                onUpdateVertices(
                                  verts.map((item, i) =>
                                    i === activeVIdx
                                      ? snapVertexToCandleExtreme(item, branchCandles, 'HIGH')
                                      : item
                                  ),
                                  scenario.id
                                )
                              }
                              title="اسنپ به سقف کندل"
                              className="p-1 rounded bg-white dark:bg-[#0b1326] border border-slate-300 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500/45 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-35"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={scenario.isLocked || branchCandles.length === 0}
                              onClick={() =>
                                onUpdateVertices(
                                  verts.map((item, i) =>
                                    i === activeVIdx
                                      ? snapVertexToCandleExtreme(item, branchCandles, 'LOW')
                                      : item
                                  ),
                                  scenario.id
                                )
                              }
                              title="اسنپ به کف کندل"
                              className="p-1 rounded bg-white dark:bg-[#0b1326] border border-slate-300 dark:border-slate-800 hover:border-rose-400 dark:hover:border-rose-500/45 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 disabled:opacity-35"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div dir="ltr" className="space-y-0.5">
                          <input
                            type="range"
                            min={sliderMin}
                            max={sliderMax}
                            step={sliderStep}
                            value={Math.min(sliderMax, Math.max(sliderMin, safeActivePrice))}
                            disabled={scenario.isLocked}
                            aria-label={`اسلایدر تارگت زنده نقطه ${activeVertex.label}`}
                            onChange={e => {
                              const rawVal = Number(e.target.value);
                              if (!Number.isFinite(rawVal) || rawVal <= 0) return;
                              const nextPrice = roundVal(rawVal);
                              const updated = verts.map((item, i) =>
                                i === activeVIdx ? { ...item, price: nextPrice } : item
                              );
                              onUpdateVertices(updated, scenario.id);
                            }}
                            className="w-full h-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 accent-cyan-600 dark:accent-cyan-400 cursor-pointer disabled:opacity-40"
                          />
                          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>{roundVal(sliderMin).toLocaleString()}</span>
                            <span>{roundVal(sliderMax).toLocaleString()}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })()}

                {innerTab === 'TMV_TRAILING' && (
                  <div className="space-y-2.5 text-[10.5px]">
                    {report.tmvSummary && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 overflow-hidden">
                        <div className="px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 shrink-0" />
                            <span>سه‌گانه TMV</span>
                          </span>
                          {report.overlapReport && (
                            <span
                              className={`font-mono text-[10px] font-bold ${
                                report.overlapReport.type === 'FULL'
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : report.overlapReport.type === 'PARTIAL'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              تلاقی PRZ:{' '}
                              {report.overlapReport.type === 'FULL'
                                ? 'کامل'
                                : report.overlapReport.type === 'PARTIAL'
                                ? 'جزئی'
                                : 'مجزا'}{' '}
                              ({report.overlapReport.confidence}٪)
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 dark:divide-slate-800/80 font-mono tabular-nums text-center">
                          <div className="p-2">
                            <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">اولیه (موج ۱)</div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {report.tmvSummary.prime.toLocaleString()}
                            </div>
                          </div>
                          <div className="p-2">
                            <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">کوتاه (۶۱.۸٪)</div>
                            <div className="font-bold text-cyan-700 dark:text-cyan-300">
                              {report.tmvSummary.short0618.toLocaleString()}
                            </div>
                          </div>
                          <div className="p-2">
                            <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">ایده‌آل (۱۰۰٪)</div>
                            <div className="font-bold text-emerald-700 dark:text-emerald-300">
                              {report.tmvSummary.ideal100.toLocaleString()}
                            </div>
                          </div>
                          <div className="p-2">
                            <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">کشیده (۱۶۱.۸٪)</div>
                            <div className="font-bold text-amber-700 dark:text-amber-300">
                              {report.tmvSummary.alternate1618.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Trailing Stop & Extension Diagnostics */}
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>حد ضرر متحرک: {tmvTrailing.trailingStopLabelFa}</span>
                        </span>
                        {tmvTrailing.trailingLockPct !== null && (
                          <span className="font-mono text-[10px] text-cyan-700 dark:text-cyan-300 font-bold tabular-nums">
                            قفل سود: {tmvTrailing.trailingLockPct}٪
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {tmvTrailing.trailingStopDescFa}
                      </p>

                      {tmvTrailing.partialProfitPlanFa.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800/80 space-y-0.5 text-[10px] text-slate-700 dark:text-slate-300">
                          {tmvTrailing.partialProfitPlanFa.map((plan, pIdx) => (
                            <div key={pIdx}>• {plan}</div>
                          ))}
                        </div>
                      )}

                      {tmvTrailing.warnings.map((w, idx) => (
                        <div key={idx} className="text-[10px] text-rose-700 dark:text-rose-300 font-semibold">
                          {w}
                        </div>
                      ))}

                      {(s18RelExt || s18TmvExact || report.wave3ExtensionEffectFa) && (
                        <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800/80 space-y-1 text-[10px] text-slate-700 dark:text-slate-300">
                          {report.wave3ExtensionEffectFa && (
                            <div className="text-amber-700 dark:text-amber-200">{report.wave3ExtensionEffectFa}</div>
                          )}
                          {s18RelExt && (
                            <div>
                              <span className="text-slate-500 dark:text-slate-400">کشیدگی نسبی: </span>
                              <span
                                className={
                                  s18Wave5Ext?.dangerBell
                                    ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                    : s18RelExt.extendedWave
                                    ? 'text-amber-700 dark:text-amber-200 font-semibold'
                                    : 'text-emerald-700 dark:text-emerald-300'
                                }
                              >
                                {s18Wave5Ext?.dangerBell
                                  ? s18Wave5Ext.reasonFa
                                  : s18RelExt.reasonFa}
                              </span>
                            </div>
                          )}
                          {s18WaveExtCheck.isWave1Extended && (
                            <div className="text-amber-700 dark:text-amber-200">
                              کشیدگی موج ۱ ({s18WaveExtCheck.priorMoveCoveragePct}٪ پوشش · موج ۲=
                              {s18WaveExtCheck.wave2RetracePct}٪)
                            </div>
                          )}
                          {s18Wave3ExtCheck.isWave3Extended && (
                            <div className="text-emerald-700 dark:text-emerald-300">
                              کشیدگی موج ۳ ({s18Wave3ExtCheck.wave3PctOf1}٪ موج ۱ · موج ۴=
                              {s18Wave3ExtCheck.wave4RetracePct}٪)
                            </div>
                          )}
                          {s18WaveExtCheck.isWave5Extended && (
                            <div className="text-rose-700 dark:text-rose-300 font-semibold">
                              کشیدگی موج ۵ ({s18WaveExtCheck.wave5PctOf3}٪ موج ۳
                              {s18WaveExtCheck.wave5DangerBell ? ' · هشدار ریزش!' : ''})
                            </div>
                          )}
                          {s18TmvExact &&
                            s18PrimeVal !== null &&
                            s18IdealVal !== null &&
                            s18AltVal !== null && (
                              <div className="font-mono text-cyan-800 dark:text-cyan-200/90 tabular-nums">
                                ۳نقطه‌ای: {s18PrimeVal.toLocaleString()} · ایده‌آل{' '}
                                {s18IdealVal.toLocaleString()} · ۱۶۱.۸٪ {s18AltVal.toLocaleString()}{' '}
                                · ۲۶۱.۸٪ {s18TmvExact.tmvAlternate2618.toLocaleString()}
                              </div>
                            )}
                        </div>
                      )}
                    </div>

                    {(diagonalInfo || zigzagInfo) && (
                      <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-500/30 text-[10px] text-indigo-900 dark:text-indigo-100 space-y-0.5">
                        {diagonalInfo && (
                          <div>
                            <strong>هدف پساقطر:</strong> {diagonalInfo.correctionTargetRangeFa} —{' '}
                            {diagonalInfo.correctionDepthFa}
                          </div>
                        )}
                        {zigzagInfo && (
                          <div>
                            <strong>هدف پسازیگزاگ:</strong> {zigzagInfo.postPatternBasisFa} (
                            <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                              {zigzagInfo.postPatternTargetPrice.toLocaleString()}
                            </span>
                            )
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {innerTab === 'ENTRY' && (
                  <EntryStrategyPanel
                    scenario={scenario}
                    candles={focusedItem.candlesForBranch}
                    parentWaveLabel={focusedItem.parentWaveLabel}
                  />
                )}

                {innerTab === 'LAYERS' && (
                  <div className="space-y-2.5 text-[10.5px]">
                    {/* Per-Scenario Chart Overlays */}
                    {onToggleScenarioOverlay && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1">
                            <Layers className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                            <span>لایه‌های تحلیلی این سناریو روی چارت</span>
                          </span>
                          {onResetScenarioOverlays && scActiveLayerCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onResetScenarioOverlays(scenario.id)}
                              className="text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 font-semibold"
                            >
                              خاموش ({scActiveLayerCount})
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {TARGET_PANEL_LAYER_ITEMS.map(layerItem => {
                            const enabled = Boolean(scFlags[layerItem.key]);
                            return (
                              <button
                                key={layerItem.key}
                                type="button"
                                onClick={() => onToggleScenarioOverlay(layerItem.key, scenario.id)}
                                className={`min-h-[28px] px-2 rounded-md border text-[10px] font-semibold transition-colors ${
                                  enabled
                                    ? 'bg-cyan-50 dark:bg-cyan-500/20 border-cyan-300 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {layerItem.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Fibonacci Extension Levels */}
                    {report.extensionLayers && report.extensionLayers.length > 0 && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 overflow-hidden">
                        <div className="px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[10px]">
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            سطوح اکستنشن فیبوناچی
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {report.extensionLayers.length} سطح
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200 dark:divide-slate-800/70">
                          {report.extensionLayers.map(layer => (
                            <div
                              key={layer.id}
                              className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px]"
                              title={layer.formulaFa}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`font-mono font-bold shrink-0 ${
                                    layer.tier === 'PRIMARY'
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : layer.tier === 'TMV'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : layer.tier === 'EXTREME'
                                      ? 'text-purple-700 dark:text-purple-300'
                                      : 'text-sky-700 dark:text-sky-300'
                                  }`}
                                >
                                  {layer.ratioLabel}
                                </span>
                                <span className="text-slate-700 dark:text-slate-300 truncate">{layer.titleFa}</span>
                              </div>
                              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                                {layer.price.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Session 7 Retracement S/R Matrix */}
                    {(report.retracementTable?.length || report.forbidWave5RetracementFa) && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-cyan-700 dark:text-cyan-300">سطوح رتریسمنت S/R</span>
                          <span className="text-slate-500 dark:text-slate-400 font-mono">۲۳.۶٪ تا ۷۸.۶٪</span>
                        </div>
                        {report.retracementTable && (
                          <div className="divide-y divide-slate-200 dark:divide-slate-800/70 font-mono tabular-nums text-[10px]">
                            {report.retracementTable.map(lvl => (
                              <div
                                key={lvl.ratioLabel}
                                className="py-1 flex items-center justify-between gap-2"
                                title={lvl.descriptionFa}
                              >
                                <span className="text-slate-700 dark:text-slate-300">
                                  {lvl.ratioLabel} ·{' '}
                                  <span className="font-sans text-slate-500 dark:text-slate-400">
                                    {lvl.srImportanceFa}
                                  </span>
                                  {lvl.acceleration ? ' · شتاب' : ''}
                                </span>
                                <span
                                  className={`font-bold ${
                                    lvl.srImportance === 'very_strong'
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : lvl.srImportance === 'strong'
                                      ? 'text-cyan-700 dark:text-cyan-300'
                                      : 'text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {lvl.price.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {report.forbidWave5RetracementFa && (
                          <div className="text-[10px] text-amber-800 dark:text-amber-200/90 leading-relaxed pt-1 border-t border-slate-200 dark:border-slate-800/70">
                            {report.forbidWave5RetracementFa}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
};

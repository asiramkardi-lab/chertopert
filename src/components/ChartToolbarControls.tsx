/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Categorized Chart Workspace Toolbar & Mobile Tools Sheet
 * Organizes wave interaction, scenario analytical layers, chart style/scale/zoom,
 * technical indicators, visual overlays, and graphical theme into clean, single-elevation groups.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Anchor,
  AreaChart,
  BarChart2,
  CandlestickChart,
  Check,
  ChevronDown,
  Eye,
  FlipVertical,
  Layers,
  LayoutList,
  LineChart,
  Lock,
  Move,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Scan,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
  Camera
} from 'lucide-react';
import {
  ScenarioChartOverlayFlags,
  WaveScenario
} from '../types/elliott';
import { ChartStyleType, PriceScaleMode } from '../engine/chartToolsEngine';
import { ChartStudioTheme } from '../engine/chartTheme';
import { ChartThemeManagerPopover } from './ChartThemeManagerPopover';
import type { ChartInteractionMode } from './ChartStudio';

export interface ChartToolbarControlsProps {
  showDesktopToolsBar: boolean;
  showMobileToolsBar: boolean;
  onCloseMobileToolsBar: () => void;
  hideToolbarLockAndReset: boolean;
  hideZoneControls: boolean;
  activeScenario: WaveScenario;
  interactionMode: ChartInteractionMode;
  onChangeInteractionMode?: (mode: ChartInteractionMode) => void;
  onStartScratchDraw?: () => void;
  hasAbsoluteBottomHandler: boolean;
  ruleGuardEnabled: boolean;
  onToggleRuleGuard: () => void;
  onToggleLock: () => void;
  onResetToAI: () => void;
  onDownloadScreenshot: () => void;

  // Scenario Analytical Layers
  effectiveShowPRZ: boolean;
  effectiveShowTMV: boolean;
  effectiveShowFibLayers: boolean;
  effectiveShowFibTimeZones?: boolean;
  effectiveShowTargets: boolean;
  effectiveShowExpectedPath: boolean;
  effectiveShowPatternGuides: boolean;
  effectiveShowSubWaves?: boolean;
  subWavesCount?: number;
  hasAnyActiveOverlayLayer: boolean;
  onToggleOverlayLayer: (layer: keyof ScenarioChartOverlayFlags) => void;
  onResetAllOverlays: () => void;
  tmvSpanMode: 'COMPACT' | 'ANALYSIS' | 'FULL';
  tmvCustomRatio: number | null;
  onChangeTmvSpanMode: (mode: 'COMPACT' | 'ANALYSIS' | 'FULL') => void;

  // Chart Display, Scale & Zoom
  chartStyle: ChartStyleType;
  onChangeChartStyle: (style: ChartStyleType) => void;
  scaleMode: PriceScaleMode;
  onChangeScaleMode: (mode: PriceScaleMode) => void;
  invertScale: boolean;
  onToggleInvertScale: () => void;
  autoScale: boolean;
  hasCustomViewRange: boolean;
  priceZoom: number;
  tvEngineAvailable: boolean;
  onFitContent: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;

  // Indicators & Visual Layers
  showEMA20: boolean;
  onToggleEMA20: () => void;
  showEMA50: boolean;
  onToggleEMA50: () => void;
  showEMA200: boolean;
  onToggleEMA200: () => void;
  showSMA20: boolean;
  onToggleSMA20: () => void;
  showBB: boolean;
  onToggleBB: () => void;
  showVWAP: boolean;
  onToggleVWAP: () => void;
  showRSI: boolean;
  onToggleRSI: () => void;
  showMACD: boolean;
  onToggleMACD: () => void;
  showVolume: boolean;
  onToggleVolume: () => void;
  showTrendStrength: boolean;
  onToggleTrendStrength: () => void;
  showChartHud: boolean;
  onToggleChartHud: () => void;

  // Popover state coordination
  showIndicatorsMenu: boolean;
  onSetShowIndicatorsMenu: React.Dispatch<React.SetStateAction<boolean>>;
  showThemeMenu: boolean;
  onSetShowThemeMenu: React.Dispatch<React.SetStateAction<boolean>>;
  onCloseOtherMenus: () => void;

  // Theme
  chartTheme: ChartStudioTheme;
  onChangeChartTheme: (next: ChartStudioTheme) => void;

  // Mobile header telemetry
  marketTrendRegime: 'IMPULSE' | 'CORRECTION' | 'NEUTRAL' | string;
  marketTrendLabelFa: string;
  hudRetrace2Pct?: number | string;
  hudW3Ratio?: number | string;
}

type DesktopPopoverKey = 'STYLE' | 'SCALE' | 'LAYERS' | 'INDICATORS' | 'THEME' | null;

const CHART_STYLE_OPTIONS: Array<{
  id: ChartStyleType;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'CANDLES', label: 'شمعی', hint: 'Candles', icon: CandlestickChart },
  { id: 'HOLLOW', label: 'شمعی توخالی', hint: 'Hollow', icon: CandlestickChart },
  { id: 'HEIKIN_ASHI', label: 'هیکین‌آشی', hint: 'Heikin Ashi', icon: CandlestickChart },
  { id: 'BARS', label: 'میله‌ای OHLC', hint: 'Bars', icon: BarChart2 },
  { id: 'LINE', label: 'خطی', hint: 'Line', icon: LineChart },
  { id: 'AREA', label: 'مساحتی', hint: 'Area', icon: AreaChart },
  { id: 'BASELINE', label: 'خط مبنا', hint: 'Baseline', icon: TrendingUp }
];

const SCALE_MODE_OPTIONS: Array<{ id: PriceScaleMode; label: string; title: string }> = [
  { id: 'LINEAR', label: 'عادی', title: 'مقیاس خطی (Linear)' },
  { id: 'LOG', label: 'لگ', title: 'مقیاس لگاریتمی (Logarithmic)' },
  { id: 'PERCENT', label: '٪', title: 'مقیاس درصدی (Percentage)' }
];

export const ChartToolbarControls: React.FC<ChartToolbarControlsProps> = ({
  showDesktopToolsBar,
  showMobileToolsBar,
  onCloseMobileToolsBar,
  hideToolbarLockAndReset,
  hideZoneControls,
  activeScenario,
  interactionMode,
  onChangeInteractionMode,
  onStartScratchDraw,
  hasAbsoluteBottomHandler,
  ruleGuardEnabled,
  onToggleRuleGuard,
  onToggleLock,
  onResetToAI,
  onDownloadScreenshot,
  effectiveShowPRZ,
  effectiveShowTMV,
  effectiveShowFibLayers,
  effectiveShowFibTimeZones = false,
  effectiveShowTargets,
  effectiveShowExpectedPath,
  effectiveShowPatternGuides,
  effectiveShowSubWaves = false,
  subWavesCount = 0,
  hasAnyActiveOverlayLayer,
  onToggleOverlayLayer,
  onResetAllOverlays,
  tmvSpanMode,
  tmvCustomRatio,
  onChangeTmvSpanMode,
  chartStyle,
  onChangeChartStyle,
  scaleMode,
  onChangeScaleMode,
  invertScale,
  onToggleInvertScale,
  autoScale,
  hasCustomViewRange,
  priceZoom,
  tvEngineAvailable,
  onFitContent,
  onZoomIn,
  onZoomOut,
  showEMA20,
  onToggleEMA20,
  showEMA50,
  onToggleEMA50,
  showEMA200,
  onToggleEMA200,
  showSMA20,
  onToggleSMA20,
  showBB,
  onToggleBB,
  showVWAP,
  onToggleVWAP,
  showRSI,
  onToggleRSI,
  showMACD,
  onToggleMACD,
  showVolume,
  onToggleVolume,
  showTrendStrength,
  onToggleTrendStrength,
  showChartHud,
  onToggleChartHud,
  showIndicatorsMenu,
  onSetShowIndicatorsMenu,
  showThemeMenu,
  onSetShowThemeMenu,
  onCloseOtherMenus,
  chartTheme,
  onChangeChartTheme,
  marketTrendRegime,
  marketTrendLabelFa,
  hudRetrace2Pct,
  hudW3Ratio
}) => {
  const [localPopover, setLocalPopover] = useState<'STYLE' | 'SCALE' | null>(null);
  const toolbarRootRef = useRef<HTMLDivElement>(null);

  const activePopover: DesktopPopoverKey = showIndicatorsMenu
    ? 'INDICATORS'
    : showThemeMenu
    ? 'THEME'
    : localPopover;

  const closeAllLocalMenus = () => {
    setLocalPopover(null);
    onSetShowIndicatorsMenu(false);
    onSetShowThemeMenu(false);
  };

  useEffect(() => {
    if (!localPopover && !showIndicatorsMenu && !showThemeMenu) return;
    const handleOutside = (ev: MouseEvent) => {
      if (toolbarRootRef.current && !toolbarRootRef.current.contains(ev.target as Node)) {
        setLocalPopover(null);
        onSetShowIndicatorsMenu(false);
        onSetShowThemeMenu(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setLocalPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [localPopover, showIndicatorsMenu, showThemeMenu, onSetShowIndicatorsMenu, onSetShowThemeMenu]);

  const activeStyleMeta = CHART_STYLE_OPTIONS.find(s => s.id === chartStyle) || CHART_STYLE_OPTIONS[0];
  const ActiveStyleIcon = activeStyleMeta.icon;

  const activeIndicatorItems = [
    showEMA20,
    showEMA50,
    showEMA200,
    showSMA20,
    showBB,
    showVWAP,
    showRSI,
    showMACD
  ];
  const activeIndicatorsCount = activeIndicatorItems.filter(Boolean).length;
  const activeVisualsCount = [showVolume, showTrendStrength, showChartHud].filter(Boolean).length;

  const overlayItems: Array<{
    key: keyof ScenarioChartOverlayFlags;
    testId: string;
    label: string;
    active: boolean;
    activeCls: string;
    title: string;
    mono?: boolean;
  }> = [
    {
      key: 'prz',
      testId: 'overlay-toggle-prz',
      label: 'PRZ',
      active: effectiveShowPRZ,
      activeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
      title: 'نمایش یا مخفی کردن ناحیه پتانسیل بازگشتی (PRZ) برای این سناریو',
      mono: true
    },
    {
      key: 'tmv',
      testId: 'overlay-toggle-tmv',
      label: 'TMV',
      active: effectiveShowTMV,
      activeCls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
      title: 'نمایش یا مخفی کردن محدوده هدف زمانی/قیمتی (TMV) برای این سناریو',
      mono: true
    },
    {
      key: 'fibLayers',
      testId: 'overlay-toggle-fib',
      label: 'فیبو',
      active: effectiveShowFibLayers,
      activeCls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 font-semibold',
      title: 'نمایش یا مخفی کردن لایه‌های اکستنشن فیبوناچی برای این سناریو'
    },
    {
      key: 'fibTimeZones',
      testId: 'overlay-toggle-fib-timezone',
      label: 'زمان فیبو',
      active: effectiveShowFibTimeZones,
      activeCls: 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200 font-semibold',
      title: 'نمایش یا مخفی کردن نقاط چرخش زمانی فیبوناچی (Fibonacci Time Zones) برای امواج آتی'
    },
    {
      key: 'targets',
      testId: 'overlay-toggle-targets',
      label: 'اهداف',
      active: effectiveShowTargets,
      activeCls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/25 dark:text-indigo-200 font-semibold',
      title: 'نمایش یا مخفی کردن خطوط هدف و سطح ابطال برای این سناریو'
    },
    {
      key: 'expectedPath',
      testId: 'overlay-toggle-path',
      label: 'مسیر پیش‌بینی',
      active: effectiveShowExpectedPath,
      activeCls: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/25 dark:text-cyan-200 font-semibold',
      title: 'نمایش یا مخفی کردن مسیر پیش‌بینی برای این سناریو'
    },
    {
      key: 'patternGuides',
      testId: 'overlay-toggle-guides',
      label: 'خطوط الگو',
      active: effectiveShowPatternGuides,
      activeCls: 'bg-violet-100 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200 font-semibold',
      title: 'نمایش یا مخفی کردن خطوط راهنمای الگوهای اصلاحی (مثلث، فلت، کانال زیگزاگ) برای این سناریو'
    }
  ];

  const indicatorTrendOverlays = [
    { label: 'EMA (20)', active: showEMA20, toggle: onToggleEMA20, color: 'text-amber-700 dark:text-amber-300' },
    { label: 'EMA (50)', active: showEMA50, toggle: onToggleEMA50, color: 'text-sky-700 dark:text-sky-300' },
    { label: 'EMA (200)', active: showEMA200, toggle: onToggleEMA200, color: 'text-pink-700 dark:text-pink-300' },
    { label: 'SMA (20)', active: showSMA20, toggle: onToggleSMA20, color: 'text-teal-700 dark:text-teal-300' },
    { label: 'Bollinger (20, 2)', active: showBB, toggle: onToggleBB, color: 'text-indigo-700 dark:text-indigo-300' },
    { label: 'VWAP', active: showVWAP, toggle: onToggleVWAP, color: 'text-orange-700 dark:text-orange-300' }
  ];

  const indicatorOscillators = [
    { label: 'RSI (14) زیرچارت', active: showRSI, toggle: onToggleRSI, color: 'text-violet-700 dark:text-violet-300' },
    { label: 'MACD (12, 26, 9) زیرچارت', active: showMACD, toggle: onToggleMACD, color: 'text-cyan-700 dark:text-cyan-300' }
  ];

  return (
    <>
      {showMobileToolsBar && (
        <div
          onClick={onCloseMobileToolsBar}
          className="md:hidden fixed inset-0 z-40 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-[2px]"
        />
      )}

      <div
        ref={toolbarRootRef}
        data-testid="chart-studio-secondary-toolbar"
        onClick={e => e.stopPropagation()}
        className={
          showMobileToolsBar
            ? `fixed inset-x-0 bottom-0 z-50 max-h-[84dvh] flex flex-col bg-white dark:bg-[#091020] border-t border-slate-200 dark:border-slate-700 rounded-t-3xl shadow-2xl fei-sheet-up pb-safe md:pb-0 md:static md:inset-auto md:z-auto md:max-h-none md:rounded-none md:shadow-none md:border-t md:border-slate-200 dark:md:border-slate-800/80 ${
                showDesktopToolsBar
                  ? 'md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-2 md:gap-y-1.5 md:px-3 md:py-1.5'
                  : 'md:hidden'
              }`
            : `${
                showDesktopToolsBar ? 'hidden md:flex' : 'hidden'
              } relative px-3 py-1.5 bg-slate-50/90 dark:bg-[#091020] border-t border-slate-200 dark:border-slate-800/80 flex-wrap items-center justify-between gap-x-2 gap-y-1.5`
        }
      >
        {/* Mobile Bottom Sheet Handle & Header */}
        {showMobileToolsBar && (
          <div className="md:hidden shrink-0 border-b border-slate-200 dark:border-slate-800 px-4 pt-2.5 pb-2.5">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-2.5" />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span>ابزارهای چارت و لایه‌های تحلیلی</span>
                </h4>
                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span
                    className={
                      marketTrendRegime === 'IMPULSE'
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold font-sans'
                        : marketTrendRegime === 'CORRECTION'
                        ? 'text-amber-700 dark:text-amber-300 font-semibold font-sans'
                        : 'text-slate-600 dark:text-slate-300 font-sans'
                    }
                  >
                    {marketTrendLabelFa}
                  </span>
                  {hudRetrace2Pct !== undefined && hudW3Ratio !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>موج۲: {hudRetrace2Pct}%</span>
                      <span aria-hidden="true">·</span>
                      <span>۳/۱: {hudW3Ratio}x</span>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobileToolsBar}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                title="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className={showMobileToolsBar ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-4 md:contents' : 'contents'}>
          {/* Mobile Quick Scenario Actions */}
          {!hideToolbarLockAndReset && (
            <section className="sm:hidden space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">عملیات سناریو و خروجی</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleLock}
                  className={`min-h-[44px] flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-medium rounded-xl border transition-colors whitespace-nowrap ${
                    activeScenario.isLocked
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {activeScenario.isLocked ? (
                    <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  )}
                  <span>{activeScenario.isLocked ? 'باز کردن قفل' : 'قفل سناریو'}</span>
                </button>
                <button
                  type="button"
                  onClick={onResetToAI}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازنشانی</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadScreenshot}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] text-cyan-700 dark:text-cyan-300 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>ذخیره PNG</span>
                </button>
              </div>
            </section>
          )}

          {/* CATEGORY 1: Wave Interaction & Rule Guard */}
          <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-1.5 shrink-0">
            <span className="md:hidden text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              ۱. تعامل موج و محافظ قوانین
            </span>

            <div className="flex items-center flex-wrap md:flex-nowrap gap-1.5">
              {onChangeInteractionMode && (
                <div
                  role="group"
                  aria-label="ابزارهای تعامل و شمارش موج"
                  className="grid grid-cols-2 w-full sm:w-auto sm:flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/90 rounded-lg p-0.5 gap-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={interactionMode === 'EDIT'}
                    onClick={() => onChangeInteractionMode('EDIT')}
                    className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2.5 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                      interactionMode === 'EDIT'
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                    title="جابجایی، تغییر نام و حذف نقاط"
                  >
                    <Move className="w-3 h-3 shrink-0" />
                    <span>ویرایش</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={interactionMode === 'ADD_VERTEX'}
                    onClick={() => onChangeInteractionMode('ADD_VERTEX')}
                    disabled={activeScenario.isLocked}
                    className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2.5 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                      interactionMode === 'ADD_VERTEX'
                        ? 'bg-cyan-600 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                    title="کلیک روی نمودار برای افزودن نقطه موج"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span>افزودن نقطه</span>
                  </button>
                  {onStartScratchDraw && (
                    <button
                      type="button"
                      aria-pressed={interactionMode === 'DRAW_SCRATCH'}
                      onClick={() => {
                        onStartScratchDraw();
                        onChangeInteractionMode('DRAW_SCRATCH');
                      }}
                      className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2.5 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                        interactionMode === 'DRAW_SCRATCH'
                          ? 'bg-emerald-600 text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                      title="شروع سناریوی جدید و ترسیم نقطه به نقطه روی نمودار"
                    >
                      <PenTool className="w-3 h-3 shrink-0" />
                      <span>ترسیم از صفر</span>
                    </button>
                  )}
                  {hasAbsoluteBottomHandler && (
                    <button
                      type="button"
                      aria-pressed={interactionMode === 'PICK_BOTTOM'}
                      onClick={() => onChangeInteractionMode('PICK_BOTTOM')}
                      className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2.5 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                        interactionMode === 'PICK_BOTTOM'
                          ? 'bg-amber-600 text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                      title="انتخاب یا اصلاح کف مطلق روی نمودار"
                    >
                      <Anchor className="w-3 h-3 shrink-0" />
                      <span>کف مطلق</span>
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                aria-pressed={ruleGuardEnabled}
                onClick={onToggleRuleGuard}
                className={`min-h-[40px] md:min-h-0 w-full sm:w-auto flex items-center justify-center gap-1 px-2.5 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-lg border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                  ruleGuardEnabled
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/45 dark:text-emerald-200 font-semibold'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                title="جلوگیری خودکار از نقض قوانین سه‌گانه بنیادین هنگام جابه‌جایی دستی نقاط موج در چارت"
              >
                <ShieldCheck className={`w-3.5 h-3.5 md:w-3 md:h-3 shrink-0 ${ruleGuardEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`} />
                <span>محافظ قوانین</span>
              </button>
            </div>
          </div>

          {/* CATEGORY 2: Scenario Analytical Layers */}
          {!hideZoneControls && (
            <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-1.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200 dark:border-slate-800/70">
              <div className="md:hidden flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-500 dark:text-slate-400">۲. لایه‌های تحلیلی سناریو</span>
                {hasAnyActiveOverlayLayer && (
                  <button
                    type="button"
                    onClick={onResetAllOverlays}
                    className="text-rose-600 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200 font-medium"
                  >
                    خاموش همه
                  </button>
                )}
              </div>

              <div className="hidden md:block h-4 w-px bg-slate-200 dark:bg-slate-800/90 shrink-0" aria-hidden="true" />

              <div
                role="group"
                aria-label="لایه‌های تحلیلی سناریو"
                className="grid grid-cols-3 sm:flex items-center sm:flex-nowrap bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/90 rounded-lg p-0.5 gap-0.5 shrink-0"
                title={`لایه‌های تحلیلی اختصاصی سناریوی «${activeScenario.name}»`}
              >
                <span
                  className="hidden 2xl:inline-flex items-center gap-1.5 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-800 ml-0.5 max-w-[110px] truncate"
                  title={`لایه‌های اختصاصی: ${activeScenario.name}`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeScenario.color }}
                  />
                  <span className="truncate">{activeScenario.name.split('(')[0].trim()}</span>
                </span>

                {overlayItems.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    data-testid={item.testId}
                    aria-pressed={item.active}
                    onClick={() => onToggleOverlayLayer(item.key)}
                    title={item.title}
                    className={`min-h-[40px] md:min-h-0 px-2 py-1 text-[11px] md:text-[10.5px] rounded-md whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                      item.mono ? 'font-mono font-bold' : ''
                    } ${item.active ? item.activeCls : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'}`}
                  >
                    {item.label}
                  </button>
                ))}

                {hasAnyActiveOverlayLayer && (
                  <button
                    type="button"
                    data-testid="overlay-reset-all"
                    onClick={onResetAllOverlays}
                    title="خاموش کردن همه لایه‌های تحلیلی این سناریو"
                    className="hidden md:inline-flex items-center px-1.5 py-1 text-[10px] text-rose-600 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/15 rounded-md whitespace-nowrap shrink-0 transition-colors"
                  >
                    خاموش
                  </button>
                )}
              </div>

              <label
                data-testid="overlay-toggle-subwaves"
                title="نمایش یا عدم نمایش ساختار زیر امواج درختی (در صورت وجود زیردرخت) روی کندل‌های چارت"
                className={`group min-h-[40px] md:min-h-0 inline-flex items-center justify-center md:justify-start gap-1.5 px-2.5 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-lg border cursor-pointer select-none whitespace-nowrap shrink-0 transition-all duration-150 ${
                  effectiveShowSubWaves
                    ? 'bg-teal-50 border-teal-400 text-teal-900 dark:bg-teal-500/15 dark:border-teal-400/55 dark:text-teal-100 shadow-[0_0_0_1px_rgba(45,212,191,0.12)]'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800/90 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={effectiveShowSubWaves}
                  onChange={() => onToggleOverlayLayer('subwaves')}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition-colors shrink-0 ${
                    effectiveShowSubWaves
                      ? 'bg-teal-600 dark:bg-teal-400 border-teal-600 dark:border-teal-300 text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-transparent group-hover:border-slate-400'
                  }`}
                >
                  <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 fill-none stroke-current" strokeWidth="2.2">
                    <path d="M2.5 6.2L5 8.7L9.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="font-semibold">نمایش زیر امواج</span>
                {subWavesCount > 0 && (
                  <span
                    className={`font-mono text-[9.5px] tabular-nums px-1 rounded ${
                      effectiveShowSubWaves ? 'bg-teal-100 text-teal-800 dark:bg-teal-400/20 dark:text-teal-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {subWavesCount}
                  </span>
                )}
              </label>

              {effectiveShowTMV && (
                <div
                  className="flex items-center justify-between md:justify-start bg-slate-100 dark:bg-slate-950 border border-sky-300 dark:border-sky-500/25 rounded-lg p-0.5 shrink-0"
                  title="تنظیم عرض افقی نوار TMV متناسب با بازه زمانی تحلیل (یا با کشیدن لبه چپ نوار روی چارت)"
                >
                  <span className="px-2 md:px-1.5 text-[10.5px] md:text-[10px] text-sky-700 dark:text-sky-300/85 whitespace-nowrap">
                    عرض TMV:
                  </span>
                  <div className="flex items-center gap-0.5">
                    {(
                      [
                        { id: 'COMPACT', label: 'کوتاه' },
                        { id: 'ANALYSIS', label: 'تحلیل' },
                        { id: 'FULL', label: 'کامل' }
                      ] as const
                    ).map(opt => {
                      const isActive = tmvCustomRatio === null && tmvSpanMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeTmvSpanMode(opt.id)}
                          className={`min-h-[34px] md:min-h-0 px-2 md:px-1.5 py-0.5 text-[10.5px] md:text-[10px] rounded-md whitespace-nowrap transition-colors ${
                            isActive
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/25 dark:text-sky-200 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CATEGORY 3 & 4: Chart Display, Scale & Zoom + Indicators, Visuals & Theme */}
          <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-1.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200 dark:border-slate-800/70">
            <div className="hidden md:block h-4 w-px bg-slate-200 dark:bg-slate-800/90 shrink-0" aria-hidden="true" />

            {/* Mobile: Display & Scale Expanded Section */}
            <div className="md:hidden space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">۳. نوع نمودار، مقیاس و زوم</div>
              <div className="grid grid-cols-2 gap-1.5">
                {CHART_STYLE_OPTIONS.map(opt => {
                  const Icon = opt.icon;
                  const active = chartStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeChartStyle(opt.id)}
                      className={`min-h-[42px] flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[11px] transition-colors ${
                        active
                          ? 'bg-cyan-50 border-cyan-400 text-cyan-900 dark:bg-cyan-500/15 dark:border-cyan-500/50 dark:text-white font-semibold'
                          : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Icon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1">
                <div className="flex items-center gap-0.5">
                  {SCALE_MODE_OPTIONS.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeScaleMode(m.id)}
                      className={`min-h-[38px] px-3 py-1 text-[11px] font-mono rounded-lg transition-colors ${
                        scaleMode === m.id ? 'bg-indigo-600 text-white font-bold' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onToggleInvertScale}
                    className={`min-h-[38px] px-2.5 py-1 text-[11px] rounded-lg flex items-center gap-1 ${
                      invertScale ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 font-semibold' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <FlipVertical className="w-3.5 h-3.5" />
                    <span>معکوس</span>
                  </button>
                  <button
                    type="button"
                    onClick={onFitContent}
                    className="min-h-[38px] px-2.5 py-1 text-[11px] rounded-lg text-cyan-700 dark:text-cyan-300 flex items-center gap-1"
                  >
                    <Scan className="w-3.5 h-3.5" />
                    <span>خودکار</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onZoomOut}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-[11px]"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                  <span>کوچک</span>
                </button>
                <button
                  type="button"
                  onClick={onFitContent}
                  className="min-h-[42px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-cyan-700 dark:text-cyan-300 font-mono tabular-nums text-[11px]"
                >
                  {tvEngineAvailable ? 'نمای کل' : `${Math.round(priceZoom * 100)}%`}
                </button>
                <button
                  type="button"
                  onClick={onZoomIn}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-[11px]"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>بزرگ</span>
                </button>
              </div>
            </div>

            {/* Desktop: Compact Categorized Display & Scale Popovers */}
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              {/* Chart Style Popover */}
              <div className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={activePopover === 'STYLE'}
                  onClick={() => {
                    onCloseOtherMenus();
                    onSetShowIndicatorsMenu(false);
                    onSetShowThemeMenu(false);
                    setLocalPopover(prev => (prev === 'STYLE' ? null : 'STYLE'));
                  }}
                  title="نوع نمایش چارت قیمت (TradingView Chart Styles)"
                  className={`flex items-center gap-1 px-2 py-1 text-[10.5px] rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                    activePopover === 'STYLE'
                      ? 'bg-cyan-50 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/45 dark:text-cyan-200 font-semibold'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <ActiveStyleIcon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span>{activeStyleMeta.label}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>

                {activePopover === 'STYLE' && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full mt-1.5 w-48 z-50 bg-white dark:bg-[#0b1326] border border-slate-200 dark:border-slate-700/90 rounded-xl shadow-2xl p-1.5 space-y-0.5"
                  >
                    <div className="px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/80 mb-1">
                      سبک نمایش قیمت
                    </div>
                    {CHART_STYLE_OPTIONS.map(opt => {
                      const Icon = opt.icon;
                      const active = chartStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            onChangeChartStyle(opt.id);
                            setLocalPopover(null);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] transition-colors ${
                            active
                              ? 'bg-cyan-50 text-cyan-900 dark:bg-cyan-500/15 dark:text-white font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                            <span className="truncate">{opt.label}</span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                            {active ? <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" /> : opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Scale & Zoom Cluster */}
              <div className="relative flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/90 rounded-lg p-0.5 shrink-0">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={activePopover === 'SCALE'}
                  onClick={() => {
                    onCloseOtherMenus();
                    onSetShowIndicatorsMenu(false);
                    onSetShowThemeMenu(false);
                    setLocalPopover(prev => (prev === 'SCALE' ? null : 'SCALE'));
                  }}
                  title="مقیاس محور قیمت (عادی، لگاریتمی، درصدی و معکوس)"
                  className={`flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-md transition-colors whitespace-nowrap ${
                    activePopover === 'SCALE' || scaleMode !== 'LINEAR' || invertScale
                      ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-600/25 dark:text-indigo-200 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span>{SCALE_MODE_OPTIONS.find(m => m.id === scaleMode)?.label || 'عادی'}</span>
                  {invertScale && <span className="text-amber-700 dark:text-amber-300">· معکوس</span>}
                  <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
                </button>
                <div className="w-px h-3.5 bg-slate-300 dark:bg-slate-800 mx-0.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={onZoomOut}
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors"
                  title="کوچک‌نمایی (Zoom Out)"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={onFitContent}
                  className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap ${
                    autoScale && !hasCustomViewRange && priceZoom === 1
                      ? 'text-cyan-700 dark:text-cyan-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200 font-semibold'
                  }`}
                  title="تنظیم خودکار نمای کل چارت"
                >
                  {tvEngineAvailable ? 'کل' : `${Math.round(priceZoom * 100)}%`}
                </button>
                <button
                  type="button"
                  onClick={onZoomIn}
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors"
                  title="بزرگ‌نمایی (Zoom In)"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>

                {activePopover === 'SCALE' && (
                  <div className="absolute left-0 top-full mt-1.5 w-60 z-50 bg-white dark:bg-[#0b1326] border border-slate-200 dark:border-slate-700/90 rounded-xl shadow-2xl p-2.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-700 dark:text-slate-300">
                      <span>مقیاس محور قیمت</span>
                      <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                        {tvEngineAvailable ? 'Auto' : `${Math.round(priceZoom * 100)}%`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5">
                      {SCALE_MODE_OPTIONS.map(m => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeScaleMode(m.id)}
                          title={m.title}
                          className={`py-1 text-[10.5px] font-mono rounded-md transition-colors ${
                            scaleMode === m.id
                              ? 'bg-indigo-600 text-white font-bold'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={onToggleInvertScale}
                        className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-[10.5px] transition-colors ${
                          invertScale
                            ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/45 dark:text-amber-300 font-semibold'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <FlipVertical className="w-3 h-3" />
                        <span>محور معکوس</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onFitContent();
                          setLocalPopover(null);
                        }}
                        className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-cyan-700 dark:text-cyan-300 hover:bg-slate-100 dark:hover:bg-slate-900 text-[10.5px] font-medium transition-colors"
                      >
                        <Scan className="w-3 h-3" />
                        <span>نمای خودکار</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* CATEGORY 4: Indicators, Chart Visuals & Theme */}
            <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-1.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200 dark:border-slate-800/70">
              <div className="md:hidden text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                ۴. اندیکاتورها، نمایشگرها و تم
              </div>

              {/* Indicators & Visuals Menu */}
              <div className="sm:relative">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={showIndicatorsMenu}
                  onClick={() => {
                    onCloseOtherMenus();
                    setLocalPopover(null);
                    onSetShowThemeMenu(false);
                    onSetShowIndicatorsMenu(prev => !prev);
                  }}
                  className={`min-h-[42px] md:min-h-0 w-full md:w-auto flex items-center justify-between md:justify-center gap-1.5 px-3 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-xl md:rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                    activeIndicatorsCount > 0 || showIndicatorsMenu
                      ? 'bg-cyan-50 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/45 dark:text-cyan-200 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="اندیکاتورهای تکنیکال (EMA, SMA, Bollinger, VWAP, RSI, MACD) و اجزای نمایشی"
                >
                  <span className="flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
                    <span>اندیکاتورها</span>
                  </span>
                  {activeIndicatorsCount > 0 && (
                    <span className="font-mono tabular-nums text-[10px] text-cyan-700 dark:text-cyan-300">
                      · {activeIndicatorsCount}
                    </span>
                  )}
                </button>

                {showIndicatorsMenu && (
                  <>
                    <div
                      onClick={() => onSetShowIndicatorsMenu(false)}
                      className="sm:hidden fixed inset-0 z-[55] bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-[2px]"
                    />
                    <div
                      onClick={e => e.stopPropagation()}
                      className="fixed inset-x-0 bottom-0 z-[60] max-h-[78dvh] rounded-t-3xl p-3.5 pb-safe fei-sheet-up sm:pb-2.5 sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-64 sm:max-w-[calc(100vw-1.5rem)] sm:max-h-[min(410px,65vh)] sm:rounded-xl sm:p-2.5 sm:z-50 overflow-y-auto overflow-x-hidden bg-white dark:bg-[#0b1326] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2.5 text-xs sm:text-[11px]"
                    >
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">
                          اندیکاتورها و نمایشگرها
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetShowIndicatorsMenu(false)}
                          className="p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          title="بستن"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1">
                        <div className="px-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          میانگین‌ها و کانال‌های روند
                        </div>
                        {indicatorTrendOverlays.map(ind => (
                          <button
                            key={ind.label}
                            type="button"
                            onClick={ind.toggle}
                            className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-colors ${
                              ind.active
                                ? 'bg-cyan-50 dark:bg-slate-800/90 border-cyan-300 dark:border-cyan-500/40 text-slate-900 dark:text-white'
                                : 'bg-slate-50 dark:bg-slate-950/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <span className={`font-mono ${ind.active ? ind.color : ''}`}>{ind.label}</span>
                            {ind.active && <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1 pt-1.5 border-t border-slate-200 dark:border-slate-800/80">
                        <div className="px-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          اسیلاتورهای زیرچارت
                        </div>
                        {indicatorOscillators.map(ind => (
                          <button
                            key={ind.label}
                            type="button"
                            onClick={ind.toggle}
                            className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-colors ${
                              ind.active
                                ? 'bg-cyan-50 dark:bg-slate-800/90 border-cyan-300 dark:border-cyan-500/40 text-slate-900 dark:text-white'
                                : 'bg-slate-50 dark:bg-slate-950/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <span className={`font-mono ${ind.active ? ind.color : ''}`}>{ind.label}</span>
                            {ind.active && <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1 pt-1.5 border-t border-slate-200 dark:border-slate-800/80">
                        <div className="px-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          اطلاعات و لایه‌های بصری چارت
                        </div>
                        {[
                          { label: 'حجم معاملات (Volume)', active: showVolume, toggle: onToggleVolume },
                          { label: 'قدرت روند و واگرایی RSI', active: showTrendStrength, toggle: onToggleTrendStrength },
                          { label: 'کادر اطلاعات OHLC و روند', active: showChartHud, toggle: onToggleChartHud }
                        ].map(vis => (
                          <button
                            key={vis.label}
                            type="button"
                            onClick={vis.toggle}
                            className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-colors ${
                              vis.active
                                ? 'bg-emerald-50 dark:bg-slate-800/90 border-emerald-300 dark:border-emerald-500/35 text-slate-900 dark:text-white'
                                : 'bg-slate-50 dark:bg-slate-950/60 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <span>{vis.label}</span>
                            {vis.active && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Quick Chart Visuals Cluster (Desktop 1-click + Mobile grid) */}
              <div
                role="group"
                aria-label="لایه اطلاعات چارت"
                className="grid grid-cols-3 md:flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/90 rounded-lg p-0.5 gap-0.5 shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={showVolume}
                  onClick={onToggleVolume}
                  title="نمایش یا مخفی کردن ستون حجم معاملات"
                  className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    showVolume ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs dark:shadow-none font-medium' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                  }`}
                >
                  <BarChart2 className="w-3 h-3 shrink-0" />
                  <span>حجم</span>
                </button>
                <button
                  type="button"
                  aria-pressed={showTrendStrength}
                  onClick={onToggleTrendStrength}
                  title="نمایش یا مخفی کردن نشانگر قدرت روند و واگرایی RSI کنار هر رأس موج"
                  className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    showTrendStrength
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 font-medium'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                  }`}
                >
                  <Activity className="w-3 h-3 shrink-0" />
                  <span>قدرت روند</span>
                </button>
                <button
                  type="button"
                  aria-pressed={showChartHud}
                  onClick={onToggleChartHud}
                  title="نمایش یا مخفی کردن کادر اطلاعات روند و OHLC روی نمودار"
                  className={`min-h-[40px] md:min-h-0 flex items-center justify-center gap-1 px-2 py-1 text-[11px] md:text-[10.5px] rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    showChartHud ? 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200 font-medium' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                  }`}
                >
                  <LayoutList className="w-3 h-3 shrink-0" />
                  <span className="md:hidden xl:inline">اطلاعات روند</span>
                  <span className="hidden md:inline xl:hidden">OHLC</span>
                </button>
              </div>

              {/* Graphical Theme Manager */}
              <div className="sm:relative">
                <button
                  type="button"
                  data-testid="chart-theme-manager-toggle"
                  aria-haspopup="dialog"
                  aria-expanded={showThemeMenu}
                  onClick={() => {
                    onCloseOtherMenus();
                    setLocalPopover(null);
                    onSetShowIndicatorsMenu(false);
                    onSetShowThemeMenu(prev => !prev);
                  }}
                  className={`min-h-[42px] md:min-h-0 w-full md:w-auto flex items-center justify-center gap-1 px-3 md:px-2 py-1 text-[11px] md:text-[10.5px] rounded-xl md:rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                    showThemeMenu || (chartTheme.presetId !== 'minimal-dark' && chartTheme.presetId !== 'daylight-clean')
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-800 dark:bg-indigo-500/15 dark:border-indigo-500/45 dark:text-indigo-200 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="مدیریت تم رنگی مجزا برای پرایس‌اکشن، امواج الیوت و لایه‌های تحلیلی"
                >
                  <Palette className="w-3.5 h-3.5 md:w-3 md:h-3 shrink-0" />
                  <span>تم چارت</span>
                </button>
                {showThemeMenu && (
                  <ChartThemeManagerPopover
                    theme={chartTheme}
                    onChangeTheme={onChangeChartTheme}
                    onClose={() => onSetShowThemeMenu(false)}
                  />
                )}
              </div>

              {/* Hidden mobile summary indicator to preserve unused variable cleanliness */}
              <span className="sr-only">{activeVisualsCount}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

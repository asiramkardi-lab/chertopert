/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Official TradingView Advanced Real-Time Chart Embed Widget with Full Pro Features:
 * Drawing Tools, 100+ Indicators & Preset Studies, Watchlist, Symbol Details, Hotlist,
 * Economic Calendar, Symbol Comparison, Chart Styles, Timezone, Locale & True Fullscreen.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  mapAssetToTradingViewSymbol,
  mapTimeframeToTradingViewInterval
} from '../engine/chartToolsEngine';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  PanelRight,
  PenTool,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { useOptionalAppTheme } from './AppThemeContext';

interface TradingViewAdvancedWidgetProps {
  assetSymbol: string;
  timeframe: string;
  onBackToInteractiveCanvas: () => void;
}

const PRESET_TV_SYMBOLS = [
  { label: 'BTC/USDT', symbol: 'BINANCE:BTCUSDT' },
  { label: 'ETH/USDT', symbol: 'BINANCE:ETHUSDT' },
  { label: 'SOL/USDT', symbol: 'BINANCE:SOLUSDT' },
  { label: 'XAU/USD', symbol: 'OANDA:XAUUSD' },
  { label: 'EUR/USD', symbol: 'FX:EURUSD' },
  { label: 'GBP/USD', symbol: 'FX:GBPUSD' },
  { label: 'S&P 500', symbol: 'SP:SPX' },
  { label: 'NASDAQ', symbol: 'NASDAQ:NDX' },
  { label: 'DXY', symbol: 'TVC:DXY' },
  { label: 'WTI Oil', symbol: 'NYMEX:CL1!' }
];

const DEFAULT_WATCHLIST = PRESET_TV_SYMBOLS.map(p => p.symbol);

const TV_CHART_STYLES: Array<{ id: string; label: string }> = [
  { id: '1', label: 'کندل‌استیک' },
  { id: '8', label: 'هیکین‌آشی' },
  { id: '9', label: 'کندل توخالی' },
  { id: '0', label: 'میله‌ای (OHLC)' },
  { id: '2', label: 'خطی' },
  { id: '3', label: 'ناحیه‌ای' },
  { id: '10', label: 'خط پایه' }
];

const TV_TIMEZONES: Array<{ id: string; label: string }> = [
  { id: 'Asia/Tehran', label: 'تهران (UTC+3:30)' },
  { id: 'Etc/UTC', label: 'جهانی (UTC)' },
  { id: 'America/New_York', label: 'نیویورک (EST)' },
  { id: 'Europe/London', label: 'لندن (GMT)' }
];

const TV_STUDY_PRESETS: Array<{ id: string; label: string }> = [
  { id: 'STD;RSI', label: 'RSI' },
  { id: 'STD;MACD', label: 'MACD' },
  { id: 'STD;BB', label: 'Bollinger' },
  { id: 'STD;MA%1Cross', label: 'MA Cross' },
  { id: 'STD;Ichimoku%1Cloud', label: 'Ichimoku' },
  { id: 'STD;Stochastic', label: 'Stochastic' },
  { id: 'STD;VWAP', label: 'VWAP' },
  { id: 'STD;ATR', label: 'ATR' },
  { id: 'STD;Supertrend', label: 'Supertrend' }
];

const TV_COMPARE_PRESETS: Array<{ label: string; symbol: string }> = [
  { label: 'BTC', symbol: 'BINANCE:BTCUSDT' },
  { label: 'ETH', symbol: 'BINANCE:ETHUSDT' },
  { label: 'Gold', symbol: 'OANDA:XAUUSD' },
  { label: 'DXY', symbol: 'TVC:DXY' },
  { label: 'S&P 500', symbol: 'SP:SPX' }
];

function inferAssetIdFromSymbol(assetSymbol: string): string {
  const s = assetSymbol.toUpperCase();
  if (s.includes('BTC')) return 'BTCUSDT';
  if (s.includes('ETH')) return 'ETHUSDT';
  if (s.includes('XAU') || s.includes('GOLD') || s.includes('طلا')) return 'XAUUSD';
  if (s.includes('EUR')) return 'EURUSD';
  if (s.includes('شپنا') || s.includes('SHAPNA')) return 'TSE_SHAPNA';
  if (s.includes('ذوب') || s.includes('ZOB')) return 'TSE_ZOB';
  if (s.includes('فارس') || s.includes('FARS')) return 'TSE_FARS';
  return assetSymbol;
}

function getIsCompactViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
}

export const TradingViewAdvancedWidget: React.FC<TradingViewAdvancedWidgetProps> = ({
  assetSymbol,
  timeframe,
  onBackToInteractiveCanvas
}) => {
  const appTheme = useOptionalAppTheme();
  const isDark = appTheme ? appTheme.isDark : true;
  const hostRef = useRef<HTMLDivElement>(null);
  const mapping = useMemo(
    () => mapAssetToTradingViewSymbol(inferAssetIdFromSymbol(assetSymbol), assetSymbol),
    [assetSymbol]
  );

  const [selectedSymbol, setSelectedSymbol] = useState<string>(mapping.tvSymbol);
  const [selectedTimeframe, setSelectedTimeframe] = useState<string>(timeframe);
  const [customTickerInput, setCustomTickerInput] = useState<string>(mapping.tvSymbol);
  const [widgetLocale, setWidgetLocale] = useState<'fa_IR' | 'en'>('en');
  const [chartStyle, setChartStyle] = useState<string>('1');
  const [timezone, setTimezone] = useState<string>('Asia/Tehran');
  const [showDrawingToolbar, setShowDrawingToolbar] = useState<boolean>(true);
  const [showTopToolbar, setShowTopToolbar] = useState<boolean>(true);
  const [showDateRanges, setShowDateRanges] = useState<boolean>(true);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showWatchlistAndDetails, setShowWatchlistAndDetails] = useState<boolean>(() => !getIsCompactViewport());
  const [showCalendarAndHotlist, setShowCalendarAndHotlist] = useState<boolean>(false);
  const [selectedStudies, setSelectedStudies] = useState<string[]>(() =>
    getIsCompactViewport() ? [] : ['STD;RSI']
  );
  const [compareSymbol, setCompareSymbol] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showOptionsDrawer, setShowOptionsDrawer] = useState<boolean>(false);
  const [dismissTseNotice, setDismissTseNotice] = useState<boolean>(false);
  const [scriptError, setScriptError] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  useEffect(() => {
    setSelectedSymbol(mapping.tvSymbol);
    setCustomTickerInput(mapping.tvSymbol);
    setDismissTseNotice(false);
  }, [mapping.tvSymbol]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    setSelectedTimeframe(timeframe);
  }, [timeframe]);

  const tvInterval = useMemo(() => mapTimeframeToTradingViewInterval(selectedTimeframe), [selectedTimeframe]);

  const toggleStudy = (studyId: string) => {
    setSelectedStudies(prev =>
      prev.includes(studyId) ? prev.filter(id => id !== studyId) : [...prev, studyId]
    );
  };

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    setScriptError(false);
    container.innerHTML = '';

    const widgetWrapper = document.createElement('div');
    widgetWrapper.className = 'tradingview-widget-container';
    widgetWrapper.style.position = 'relative';
    widgetWrapper.style.width = '100%';
    widgetWrapper.style.height = '100%';

    const chartDiv = document.createElement('div');
    chartDiv.className = 'tradingview-widget-container__widget';
    chartDiv.style.width = '100%';
    chartDiv.style.height = '100%';
    widgetWrapper.appendChild(chartDiv);

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.async = true;
    script.onerror = () => setScriptError(true);

    const config: Record<string, unknown> = {
      autosize: true,
      symbol: selectedSymbol,
      interval: tvInterval,
      timezone,
      theme: isDark ? 'dark' : 'light',
      style: chartStyle,
      locale: widgetLocale,
      backgroundColor: isDark ? '#080d1a' : '#ffffff',
      gridColor: isDark ? 'rgba(30, 41, 59, 0.35)' : 'rgba(203, 213, 225, 0.45)',
      withdateranges: showDateRanges,
      hide_side_toolbar: !showDrawingToolbar,
      hide_top_toolbar: !showTopToolbar,
      hide_legend: false,
      hide_volume: !showVolume,
      allow_symbol_change: true,
      save_image: true,
      show_popup_button: true,
      popup_width: '1280',
      popup_height: '800',
      details: showWatchlistAndDetails,
      watchlist: showWatchlistAndDetails ? DEFAULT_WATCHLIST : undefined,
      hotlist: showCalendarAndHotlist,
      calendar: showCalendarAndHotlist,
      compareSymbols:
        compareSymbol && compareSymbol !== selectedSymbol
          ? [{ symbol: compareSymbol, position: 'SameScale' }]
          : [],
      studies: selectedStudies,
      support_host: 'https://www.tradingview.com'
    };

    script.innerHTML = JSON.stringify(config);
    widgetWrapper.appendChild(script);
    container.appendChild(widgetWrapper);

    return () => {
      container.innerHTML = '';
    };
  }, [
    selectedSymbol,
    tvInterval,
    timezone,
    chartStyle,
    widgetLocale,
    showDateRanges,
    showDrawingToolbar,
    showTopToolbar,
    showVolume,
    showWatchlistAndDetails,
    showCalendarAndHotlist,
    compareSymbol,
    selectedStudies,
    reloadNonce,
    isDark
  ]);

  const activeFeaturesCount =
    selectedStudies.length +
    (showWatchlistAndDetails ? 1 : 0) +
    (showCalendarAndHotlist ? 1 : 0) +
    (compareSymbol ? 1 : 0);

  return (
    <div
      data-testid="tradingview-live-widget"
      className={
        isFullscreen
          ? 'fixed inset-0 z-[75] flex flex-col w-screen h-dvh bg-white dark:bg-[#080d1a] pt-safe pb-safe overflow-hidden'
          : 'flex-1 flex flex-col w-full h-full min-h-[540px] sm:min-h-[580px] md:min-h-0 bg-white dark:bg-[#080d1a] relative overflow-hidden'
      }
    >
      {/* Ultra-Compact Single-Row TradingView Control Strip (Preserves Maximum Chart Height on Mobile) */}
      <div className="bg-slate-50/95 dark:bg-[#0b1326]/95 border-b border-slate-200 dark:border-slate-800 px-2 sm:px-3 py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 text-[11px] shrink-0">
        {/* Start: Back to Elliott Canvas + Live Timeframe Strip + Quick Symbol Chips */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            data-testid="tv-back-to-canvas"
            onClick={() => {
              setIsFullscreen(false);
              onBackToInteractiveCanvas();
            }}
            className="min-h-[32px] sm:min-h-0 flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">بازگشت به بوم الیوت</span>
            <span className="md:hidden">بوم الیوت</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOptionsDrawer(v => !v)}
            className="hidden sm:flex xl:hidden min-h-[30px] sm:min-h-0 items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-mono text-[10.5px] font-bold truncate max-w-[130px] shrink-0"
            title="تغییر نماد و امکانات TradingView"
          >
            <span className="truncate" dir="ltr">{selectedSymbol.split(':').pop() || selectedSymbol}</span>
          </button>

          <div
            aria-label="تایم‌فریم زنده چارت"
            data-testid="tv-live-timeframe-strip"
            className="flex items-center gap-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 overflow-x-auto scrollbar-none min-w-0"
          >
            {(['15M', '1H', '4H', '1D', '1W', '1M'] as const).map(tf => (
              <button
                key={tf}
                type="button"
                onClick={() => setSelectedTimeframe(tf)}
                className={`px-1.5 sm:px-2 py-0.5 rounded-md font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  selectedTimeframe === tf
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div className="hidden xl:flex items-center gap-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 overflow-x-auto scrollbar-none">
            {PRESET_TV_SYMBOLS.slice(0, 5).map(preset => (
              <button
                key={preset.symbol}
                type="button"
                onClick={() => {
                  setSelectedSymbol(preset.symbol);
                  setCustomTickerInput(preset.symbol);
                }}
                className={`px-2 py-0.5 rounded-md font-mono text-[10px] transition-colors whitespace-nowrap shrink-0 ${
                  selectedSymbol === preset.symbol
                    ? 'bg-cyan-600 text-white font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* End: Quick TradingView Pro Tools Toggle + Watchlist + Fullscreen + Reload */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="tv-toggle-drawing-toolbar"
            onClick={() => setShowDrawingToolbar(v => !v)}
            title={showDrawingToolbar ? 'مخفی کردن نوار ابزار ترسیم چپ' : 'نمایش نوار ابزار ترسیم TradingView'}
            className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-medium whitespace-nowrap transition-colors ${
              showDrawingToolbar
                ? 'bg-indigo-50 border-indigo-300 text-indigo-800 dark:bg-indigo-500/15 dark:border-indigo-500/40 dark:text-indigo-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <PenTool className="w-3 h-3 shrink-0" />
            <span className="hidden xl:inline">ابزار رسم</span>
          </button>

          <button
            type="button"
            data-testid="tv-toggle-watchlist"
            onClick={() => setShowWatchlistAndDetails(v => !v)}
            title="واچ‌لیست و جزئیات نماد در TradingView"
            className={`hidden md:flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-medium whitespace-nowrap transition-colors ${
              showWatchlistAndDetails
                ? 'bg-cyan-50 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/40 dark:text-cyan-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <PanelRight className="w-3 h-3 shrink-0" />
            <span className="hidden xl:inline">واچ‌لیست</span>
          </button>

          <button
            type="button"
            data-testid="tv-options-drawer-toggle"
            onClick={() => setShowOptionsDrawer(v => !v)}
            title="امکانات کامل TradingView (نمادها، اندیکاتورها، استایل چارت، تقویم، مقایسه)"
            className={`min-h-[32px] sm:min-h-0 flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
              showOptionsDrawer
                ? 'bg-cyan-600 border-cyan-500 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">امکانات TV</span>
            <span className="sm:hidden">امکانات</span>
            {activeFeaturesCount > 0 && (
              <span className="font-mono text-[9.5px] opacity-85 tabular-nums">({activeFeaturesCount})</span>
            )}
          </button>

          <button
            type="button"
            data-testid="tv-fullscreen-toggle"
            onClick={() => setIsFullscreen(v => !v)}
            aria-label={isFullscreen ? 'خروج از حالت تمام‌صفحه' : 'تمام‌صفحه کردن چارت زنده'}
            title={isFullscreen ? 'خروج از تمام‌صفحه (Esc)' : 'تمام‌صفحه کردن چارت زنده TradingView'}
            className={`min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 flex items-center justify-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
              isFullscreen
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'خروج' : 'تمام‌صفحه'}</span>
          </button>

          <button
            type="button"
            onClick={() => setReloadNonce(n => n + 1)}
            aria-label="بارگذاری مجدد چارت زنده"
            title="بارگذاری مجدد ویجت TradingView"
            className="min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Compact TSE Notice (Dismissible so it never permanently eats mobile height) */}
      {!mapping.isNativeOnTradingView && !dismissTseNotice && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-300 dark:border-amber-500/35 px-2.5 sm:px-3.5 py-1 flex items-center justify-between gap-2 text-[10.5px] text-amber-900 dark:text-amber-200 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">
              نماد بورس تهران ({assetSymbol}) در سرور عمومی TradingView نیست؛ چارت زنده روی {selectedSymbol} باز شده است.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBackToInteractiveCanvas}
              className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/35 border border-amber-400/50 text-amber-900 dark:text-amber-100 font-semibold whitespace-nowrap"
            >
              بوم الیوت
            </button>
            <button
              type="button"
              onClick={() => setDismissTseNotice(true)}
              aria-label="بستن اعلان"
              className="p-0.5 rounded hover:bg-amber-200/60 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Official TradingView Live Container (Absolute-anchored inside explicit min-height flex-1 so mobile height NEVER collapses) */}
      <div
        className={`flex-1 relative w-full ${
          isFullscreen ? 'min-h-0' : 'min-h-[520px] sm:min-h-[560px] md:min-h-0'
        }`}
      >
        <div ref={hostRef} className="absolute inset-0 w-full h-full" />

        {/* Overlay Drawer for Full TradingView Pro Features (Zero Vertical Cost When Closed) */}
        {showOptionsDrawer && (
          <div
            data-testid="tv-options-drawer"
            className="absolute inset-x-2 top-2 sm:inset-x-auto sm:left-3 sm:w-[440px] max-h-[calc(100%-1rem)] overflow-y-auto z-30 rounded-2xl bg-white/95 dark:bg-[#0c1428]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700/90 shadow-2xl p-3 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <Layers className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span>تنظیمات و امکانات کامل TradingView</span>
              </div>
              <button
                type="button"
                onClick={() => setShowOptionsDrawer(false)}
                aria-label="بستن پنل امکانات"
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Custom Symbol Search + Preset Markets */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                جستجو و انتخاب نماد زنده TradingView
              </label>
              <form
                onSubmit={e => {
                  e.preventDefault();
                  const clean = customTickerInput.trim().toUpperCase();
                  if (clean) {
                    setSelectedSymbol(clean);
                    setShowOptionsDrawer(false);
                  }
                }}
                className="flex items-center bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden"
              >
                <input
                  type="text"
                  value={customTickerInput}
                  onChange={e => setCustomTickerInput(e.target.value)}
                  placeholder="مثلاً BINANCE:BTCUSDT یا NASDAQ:AAPL"
                  dir="ltr"
                  className="flex-1 bg-transparent px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold flex items-center gap-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>بارگذاری</span>
                </button>
              </form>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {PRESET_TV_SYMBOLS.map(preset => (
                  <button
                    key={preset.symbol}
                    type="button"
                    onClick={() => {
                      setSelectedSymbol(preset.symbol);
                      setCustomTickerInput(preset.symbol);
                    }}
                    className={`px-2 py-1 rounded-lg font-mono text-[10.5px] border transition-colors ${
                      selectedSymbol === preset.symbol
                        ? 'bg-cyan-600 border-cyan-500 text-white font-bold'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chart Style */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                نوع نمایش چارت قیمت (Chart Style)
              </div>
              <div className="flex flex-wrap gap-1">
                {TV_CHART_STYLES.map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setChartStyle(st.id)}
                    className={`px-2 py-1 rounded-lg text-[10.5px] border transition-colors ${
                      chartStyle === st.id
                        ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toolbars & Side Panels */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                نوارهای ابزار و پنل‌های جانبی TradingView
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {
                    label: 'نوار ابزار رسم چپ',
                    active: showDrawingToolbar,
                    onClick: () => setShowDrawingToolbar(v => !v)
                  },
                  {
                    label: 'نوار بالای چارت',
                    active: showTopToolbar,
                    onClick: () => setShowTopToolbar(v => !v)
                  },
                  {
                    label: 'حجم معاملات (Volume)',
                    active: showVolume,
                    onClick: () => setShowVolume(v => !v)
                  },
                  {
                    label: 'بازه زمانی پایین',
                    active: showDateRanges,
                    onClick: () => setShowDateRanges(v => !v)
                  },
                  {
                    label: 'واچ‌لیست و جزئیات',
                    active: showWatchlistAndDetails,
                    onClick: () => setShowWatchlistAndDetails(v => !v)
                  },
                  {
                    label: 'تقویم اقتصادی و Hotlist',
                    active: showCalendarAndHotlist,
                    onClick: () => setShowCalendarAndHotlist(v => !v)
                  }
                ].map(item => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10.5px] font-medium transition-colors ${
                      item.active
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Studies / Technical Indicators */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  اندیکاتورهای آماده (علاوه بر دکمه Indicators داخل چارت)
                </span>
                {selectedStudies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedStudies([])}
                    className="text-[10px] text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    پاک‌سازی ({selectedStudies.length})
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {TV_STUDY_PRESETS.map(st => {
                  const active = selectedStudies.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleStudy(st.id)}
                      className={`px-2 py-1 rounded-lg font-mono text-[10.5px] border transition-colors ${
                        active
                          ? 'bg-cyan-600 border-cyan-500 text-white font-bold'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Symbol Comparison */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                مقایسه هم‌زمان روی چارت (Compare Symbol)
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setCompareSymbol('')}
                  className={`px-2 py-1 rounded-lg text-[10.5px] border transition-colors ${
                    !compareSymbol
                      ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-transparent font-semibold'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  بدون مقایسه
                </button>
                {TV_COMPARE_PRESETS.filter(p => p.symbol !== selectedSymbol).map(p => (
                  <button
                    key={p.symbol}
                    type="button"
                    onClick={() => setCompareSymbol(prev => (prev === p.symbol ? '' : p.symbol))}
                    className={`px-2 py-1 rounded-lg font-mono text-[10.5px] border transition-colors ${
                      compareSymbol === p.symbol
                        ? 'bg-indigo-600 border-indigo-500 text-white font-bold'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    + {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Language & Timezone */}
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setWidgetLocale(l => (l === 'en' ? 'fa_IR' : 'en'))}
                className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
              >
                <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>{widgetLocale === 'fa_IR' ? 'زبان: فارسی' : 'زبان: English'}</span>
              </button>

              <div className="flex items-center gap-1 px-2 rounded-lg border bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <select
                  aria-label="منطقه زمانی چارت"
                  value={timezone}
                  onChange={e => setTimezone(e.target.value)}
                  className="w-full bg-transparent py-1.5 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
                >
                  {TV_TIMEZONES.map(tz => (
                    <option key={tz.id} value={tz.id} className="bg-white dark:bg-slate-900">
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {scriptError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/95 dark:bg-[#080d1a]/95 p-6 text-center gap-3 z-20">
            <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400" />
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              امکان بارگذاری اسکریپت زنده TradingView وجود ندارد
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
              اتصال اینترنت یا دسترسی به دامنه tradingview.com مسدود است. می‌توانید بلافاصله از موتور بومی TradingView Lightweight Canvas با تمام اندیکاتورها و ابزارهای الیوت استفاده کنید.
            </p>
            <button
              type="button"
              onClick={onBackToInteractiveCanvas}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
            >
              استفاده از TradingView Canvas تعاملی
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView-Style Scrollable Left Drawing & Patterns Dock
 * Preserves all 15 TradingView instruments directly on a smooth vertically scrollable rail
 * with hairline category dividers, an optional labeled category flyout drawer, pattern pins,
 * floating color palette popover (never clipped by scroll), and mobile categorized bottom sheet.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Brush,
  Check,
  Columns2,
  Compass,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  LayoutGrid,
  Lock,
  Magnet,
  Minus,
  MousePointer2,
  Pin,
  Redo2,
  Ruler,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Type,
  Undo2,
  Unlock,
  X
} from 'lucide-react';
import {
  DrawingToolKind,
  PatternDrawingToolKind
} from '../engine/chartToolsEngine';
import {
  PatternToolMeta,
  getPatternToolMeta,
  isElliottPatternTool,
  isPatternDrawingTool
} from '../engine/patternDrawingTools';
import {
  PatternSchematicIcon,
  TradingViewPatternFlyout
} from './TradingViewPatternFlyout';

type DrawingCategoryId = 'LINES' | 'FIB' | 'POSITION' | 'ANNOTATION';

interface DrawingToolItemMeta {
  id: DrawingToolKind;
  category: DrawingCategoryId;
  labelFa: string;
  labelEn: string;
  stepsHint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'BULL' | 'BEAR';
}

const DRAWING_TOOL_CATALOG: DrawingToolItemMeta[] = [
  // LINES
  {
    id: 'TRENDLINE',
    category: 'LINES',
    labelFa: 'خط روند',
    labelEn: 'Trend Line',
    stepsHint: '۲ کلیک',
    icon: TrendingUp
  },
  {
    id: 'RAY',
    category: 'LINES',
    labelFa: 'پرتو روند ممتد',
    labelEn: 'Ray',
    stepsHint: '۲ کلیک',
    icon: ArrowUpRight
  },
  {
    id: 'EXTENDED_LINE',
    category: 'LINES',
    labelFa: 'خط ممتد دوطرفه',
    labelEn: 'Extended Line',
    stepsHint: '۲ کلیک',
    icon: ArrowLeftRight
  },
  {
    id: 'HLINE',
    category: 'LINES',
    labelFa: 'خط حمایت / مقاومت افقی',
    labelEn: 'Horizontal Line',
    stepsHint: '۱ کلیک',
    icon: Minus
  },
  {
    id: 'VLINE',
    category: 'LINES',
    labelFa: 'خط عمودی زمانی',
    labelEn: 'Vertical Line',
    stepsHint: '۱ کلیک',
    icon: Columns2
  },
  {
    id: 'CHANNEL',
    category: 'LINES',
    labelFa: 'کانال موازی',
    labelEn: 'Parallel Channel',
    stepsHint: '۲ کلیک',
    icon: GitBranch
  },
  {
    id: 'PITCHFORK',
    category: 'LINES',
    labelFa: 'چنگال اندروز',
    labelEn: 'Pitchfork',
    stepsHint: '۳ کلیک',
    icon: Compass
  },
  // FIB
  {
    id: 'FIB_RETRACE',
    category: 'FIB',
    labelFa: 'فیبوناچی اصلاحی',
    labelEn: 'Fib Retracement',
    stepsHint: '۲ کلیک',
    icon: Layers
  },
  {
    id: 'FIB_EXTENSION',
    category: 'FIB',
    labelFa: 'فیبوناچی اکستنشن ۳ نقطه‌ای',
    labelEn: 'Trend-Based Fib Ext',
    stepsHint: '۳ کلیک',
    icon: Sparkles
  },
  // POSITION & MEASURE
  {
    id: 'LONG_POSITION',
    category: 'POSITION',
    labelFa: 'پوزیشن خرید Long R:R',
    labelEn: 'Long Position',
    stepsHint: '۲ کلیک',
    icon: TrendingUp,
    tone: 'BULL'
  },
  {
    id: 'SHORT_POSITION',
    category: 'POSITION',
    labelFa: 'پوزیشن فروش Short R:R',
    labelEn: 'Short Position',
    stepsHint: '۲ کلیک',
    icon: TrendingDown,
    tone: 'BEAR'
  },
  {
    id: 'MEASURE',
    category: 'POSITION',
    labelFa: 'خط‌کش قیمت و زمان',
    labelEn: 'Price / Date Range',
    stepsHint: '۲ کلیک',
    icon: Ruler
  },
  // ANNOTATION
  {
    id: 'BRUSH',
    category: 'ANNOTATION',
    labelFa: 'براش ترسیم آزاد',
    labelEn: 'Brush',
    stepsHint: 'چند کلیک',
    icon: Brush
  },
  {
    id: 'TEXT',
    category: 'ANNOTATION',
    labelFa: 'یادداشت قیمتی',
    labelEn: 'Text Note',
    stepsHint: '۱ کلیک',
    icon: Type
  }
];

const CATEGORY_META: Array<{
  id: DrawingCategoryId;
  titleFa: string;
  subtitleFa: string;
}> = [
  {
    id: 'LINES',
    titleFa: 'خطوط روند و کانال',
    subtitleFa: 'روند، حمایت افقی، عمودی، کانال و چنگال'
  },
  {
    id: 'FIB',
    titleFa: 'فیبوناچی و نسبت‌ها',
    subtitleFa: 'اصلاحی و اکستنشن ۳ نقطه‌ای'
  },
  {
    id: 'POSITION',
    titleFa: 'معامله R:R و خط‌کش',
    subtitleFa: 'پوزیشن خرید/فروش و اندازه‌گیری قیمت و زمان'
  },
  {
    id: 'ANNOTATION',
    titleFa: 'ترسیم آزاد و حاشیه‌نویسی',
    subtitleFa: 'براش آزاد و یادداشت قیمتی روی چارت'
  }
];

const DRAW_COLOR_PALETTE = [
  { hex: '#38bdf8', label: 'آبی تحلیلی' },
  { hex: '#fbbf24', label: 'طلایی' },
  { hex: '#10b981', label: 'سبز صعودی' },
  { hex: '#f43f5e', label: 'قرمز نزولی' },
  { hex: '#c084fc', label: 'بنفش الگو' },
  { hex: '#f8fafc', label: 'سفید خنثی' }
];

export interface ChartDrawingDockProps {
  drawingTool: DrawingToolKind;
  onSelectDrawingTool: (tool: DrawingToolKind) => void;
  showMobileDrawDock: boolean;
  onCloseMobileDrawDock: () => void;

  // Pattern & Elliott Flyout
  showPatternMenu: boolean;
  onSetShowPatternMenu: React.Dispatch<React.SetStateAction<boolean>>;
  lastPatternTool: PatternDrawingToolKind;
  favoritePatternTools: PatternDrawingToolKind[];
  onToggleFavoritePattern: (toolId: PatternDrawingToolKind) => void;
  elliottDrawsAsScenario: boolean;
  canDrawScenario: boolean;
  onChangeElliottDrawsAsScenario: (next: boolean) => void;
  onSelectPatternMeta: (meta: PatternToolMeta) => void;
  onQuickSelectFavoritePattern: (favId: PatternDrawingToolKind, meta: PatternToolMeta) => void;

  // Color & Canvas Toggles
  drawColor: string;
  onChangeDrawColor: (hex: string) => void;
  snapToCandleExtreme: boolean;
  onToggleSnap: () => void;
  stayInDrawMode: boolean;
  onToggleStayInDrawMode: () => void;
  hideDrawings: boolean;
  onToggleHideDrawings: () => void;
  lockDrawings: boolean;
  onToggleLockDrawings: () => void;

  // History
  drawingsCount: number;
  pendingPointsCount: number;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
}

export const ChartDrawingDock: React.FC<ChartDrawingDockProps> = ({
  drawingTool,
  onSelectDrawingTool,
  showMobileDrawDock,
  onCloseMobileDrawDock,
  showPatternMenu,
  onSetShowPatternMenu,
  lastPatternTool,
  favoritePatternTools,
  onToggleFavoritePattern,
  elliottDrawsAsScenario,
  canDrawScenario,
  onChangeElliottDrawsAsScenario,
  onSelectPatternMeta,
  onQuickSelectFavoritePattern,
  drawColor,
  onChangeDrawColor,
  snapToCandleExtreme,
  onToggleSnap,
  stayInDrawMode,
  onToggleStayInDrawMode,
  hideDrawings,
  onToggleHideDrawings,
  lockDrawings,
  onToggleLockDrawings,
  drawingsCount,
  pendingPointsCount,
  canRedo,
  onUndo,
  onRedo,
  onClearAll
}) => {
  const [showCatalogFlyout, setShowCatalogFlyout] = useState<boolean>(false);
  const [showColorMenu, setShowColorMenu] = useState<boolean>(false);
  const dockWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showCatalogFlyout && !showColorMenu && !showPatternMenu) return;
    const handleOutside = (ev: MouseEvent) => {
      if (dockWrapperRef.current && !dockWrapperRef.current.contains(ev.target as Node)) {
        setShowCatalogFlyout(false);
        setShowColorMenu(false);
        onSetShowPatternMenu(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setShowCatalogFlyout(false);
        setShowColorMenu(false);
        onSetShowPatternMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showCatalogFlyout, showColorMenu, showPatternMenu, onSetShowPatternMenu]);

  const handlePickTool = (toolId: DrawingToolKind, closeMobile = false) => {
    onSelectDrawingTool(toolId);
    setShowCatalogFlyout(false);
    setShowColorMenu(false);
    onSetShowPatternMenu(false);
    if (closeMobile) {
      onCloseMobileDrawDock();
    }
  };

  return (
    <div ref={dockWrapperRef} className="relative flex shrink-0 z-20 h-full min-h-0">
      {/* Scrollable TradingView Left Vertical Drawing Rail */}
      <aside
        aria-label="نوار ابزارهای ترسیم TradingView"
        data-testid="chart-drawing-dock"
        className={`${
          showMobileDrawDock || drawingTool !== 'SELECT' ? 'flex' : 'hidden sm:flex'
        } w-12 h-full min-h-0 bg-slate-50 dark:bg-[#0a1020] border-l border-slate-200 dark:border-slate-800 py-1.5 flex-col items-center gap-1 shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain scrollbar-thin`}
        onWheel={e => e.stopPropagation()}
        title="ابزارهای ترسیم و الگوهای TradingView (برای مشاهده بقیه ابزارها اسکرول کنید)"
      >
        {showMobileDrawDock && (
          <button
            type="button"
            onClick={onCloseMobileDrawDock}
            title="بستن نوار ابزار رسم"
            className="sm:hidden w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80 mb-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* 1. Cursor / Pointer */}
        <button
          type="button"
          data-testid="draw-tool-select"
          aria-pressed={drawingTool === 'SELECT'}
          onClick={() => handlePickTool('SELECT')}
          title="انتخاب، جابجایی و پن (Esc)"
          className={`w-8 h-8 sm:w-7 sm:h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
            drawingTool === 'SELECT'
              ? 'bg-cyan-600 text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          <MousePointer2 className="w-3.5 h-3.5" />
        </button>

        {/* 2. TradingView Harmonic Patterns & Elliott Waves Flyout Trigger */}
        <button
          type="button"
          data-testid="tv-patterns-menu-trigger"
          aria-haspopup="dialog"
          aria-expanded={showPatternMenu}
          onClick={e => {
            e.stopPropagation();
            setShowCatalogFlyout(false);
            setShowColorMenu(false);
            onSetShowPatternMenu(prev => !prev);
          }}
          title="الگوهای هارمونیک و امواج الیوت TradingView (XABCD، Cypher، سر و شانه، 12345، ABC، WXYXZ)"
          className={`relative w-8 h-8 sm:w-7 sm:h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
            showPatternMenu || isPatternDrawingTool(drawingTool)
              ? 'bg-cyan-600 text-white shadow-sm'
              : 'text-cyan-700 dark:text-cyan-300/90 hover:text-cyan-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/85'
          }`}
        >
          <PatternSchematicIcon
            kind={isPatternDrawingTool(drawingTool) ? drawingTool : lastPatternTool}
            className="w-4 h-4"
          />
          <span
            aria-hidden="true"
            className="absolute left-0.5 bottom-0.5 w-1.5 h-1.5 border-l border-b border-current opacity-80"
          />
        </button>

        {/* Pinned Favorite Patterns Quick Access */}
        {favoritePatternTools.slice(0, 3).map(favId => {
          const meta = getPatternToolMeta(favId);
          if (!meta) return null;
          const active = drawingTool === favId;
          return (
            <button
              key={`fav-${favId}`}
              type="button"
              onClick={() => {
                setShowCatalogFlyout(false);
                setShowColorMenu(false);
                onQuickSelectFavoritePattern(favId, meta);
              }}
              title={`${meta.nameEn} — ${meta.nameFa}`}
              className={`w-8 h-8 sm:w-7 sm:h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
              }`}
            >
              <PatternSchematicIcon kind={favId} className="w-3.5 h-3.5" />
            </button>
          );
        })}

        {/* Categorized Catalog Drawer Button (shows full labeled guide without hiding rail icons) */}
        <button
          type="button"
          data-testid="draw-catalog-trigger"
          aria-haspopup="menu"
          aria-expanded={showCatalogFlyout}
          onClick={e => {
            e.stopPropagation();
            onSetShowPatternMenu(false);
            setShowColorMenu(false);
            setShowCatalogFlyout(prev => !prev);
          }}
          title="فهرست دسته‌بندی‌شده همه ابزارهای ترسیم همراه با نام فارسی و راهنمای کلیک"
          className={`hidden sm:flex w-7 h-7 shrink-0 rounded-lg items-center justify-center transition-colors ${
            showCatalogFlyout
              ? 'bg-indigo-600 text-white'
              : 'text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
        </button>

        {/* All 14 TradingView Drawing Instruments grouped by Category with Hairline Dividers */}
        {CATEGORY_META.map(cat => {
          const catTools = DRAWING_TOOL_CATALOG.filter(t => t.category === cat.id);
          return (
            <React.Fragment key={cat.id}>
              <div className="w-5 h-px bg-slate-200 dark:bg-slate-800 my-0.5 shrink-0" aria-hidden="true" />
              {catTools.map(tool => {
                const Icon = tool.icon;
                const active = drawingTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handlePickTool(tool.id)}
                    title={`${tool.labelFa} (${tool.stepsHint}) — ${tool.labelEn}`}
                    className={`w-8 h-8 sm:w-7 sm:h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                      active
                        ? tool.tone === 'BULL'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : tool.tone === 'BEAR'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-cyan-600 text-white shadow-sm'
                        : tool.tone === 'BULL'
                        ? 'text-emerald-600 dark:text-emerald-400/80 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                        : tool.tone === 'BEAR'
                        ? 'text-rose-600 dark:text-rose-400/80 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </React.Fragment>
          );
        })}

        <div className="w-5 h-px bg-slate-200 dark:bg-slate-800 my-0.5 shrink-0" aria-hidden="true" />

        {/* Color Swatch Popover Trigger */}
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={showColorMenu}
          onClick={e => {
            e.stopPropagation();
            setShowCatalogFlyout(false);
            onSetShowPatternMenu(false);
            setShowColorMenu(prev => !prev);
          }}
          title="انتخاب رنگ ابزار ترسیم"
          className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors"
        >
          <span
            className="w-3.5 h-3.5 rounded-full border border-slate-400 dark:border-white/70"
            style={{ backgroundColor: drawColor }}
          />
        </button>

        {/* Magnet Snap Toggle */}
        <button
          type="button"
          aria-pressed={snapToCandleExtreme}
          onClick={onToggleSnap}
          title="آهنربای اسنپ روی High/Low کندل"
          className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
            snapToCandleExtreme
              ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
        </button>

        {/* Stay in Draw Mode Toggle */}
        <button
          type="button"
          aria-pressed={stayInDrawMode}
          onClick={onToggleStayInDrawMode}
          title="ماندن پیوسته در ابزار ترسیم پس از ثبت"
          className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
            stayInDrawMode
              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-300'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          <Pin className="w-3.5 h-3.5" />
        </button>

        {/* Hide All Drawings Toggle */}
        <button
          type="button"
          aria-pressed={hideDrawings}
          onClick={onToggleHideDrawings}
          title={hideDrawings ? 'نمایش مجدد ترسیم‌ها' : 'مخفی کردن تمام ترسیم‌ها'}
          className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
            hideDrawings
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          {hideDrawings ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>

        {/* Lock Drawings Toggle */}
        <button
          type="button"
          aria-pressed={lockDrawings}
          onClick={onToggleLockDrawings}
          title={lockDrawings ? 'باز کردن قفل ترسیم‌ها' : 'قفل کردن ترسیم‌ها'}
          className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
            lockDrawings
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          {lockDrawings ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
        </button>

        <div className="w-5 h-px bg-slate-200 dark:bg-slate-800 my-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          disabled={drawingsCount === 0 && pendingPointsCount === 0}
          onClick={onUndo}
          title="واگرد آخرین ترسیم (Undo)"
          className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80 disabled:opacity-30 transition-colors"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          title="بازانجام ترسیم (Redo)"
          className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800/80 disabled:opacity-30 transition-colors"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={drawingsCount === 0 && pendingPointsCount === 0}
          onClick={onClearAll}
          title={drawingsCount > 0 ? `پاک کردن تمام ${drawingsCount} ترسیم` : 'پاک کردن تمام ترسیم‌ها'}
          className="w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </aside>

      {/* Floating Labeled Category Catalog Flyout (Sibling outside overflow-y-auto so never clipped) */}
      {showCatalogFlyout && (
        <div
          role="menu"
          data-testid="draw-catalog-flyout"
          onClick={e => e.stopPropagation()}
          onWheel={e => e.stopPropagation()}
          className="hidden sm:flex flex-col absolute right-[52px] top-1.5 bottom-1.5 max-h-[min(460px,calc(100%-0.75rem))] z-50 w-72 bg-white dark:bg-[#0a1120] border border-slate-200 dark:border-slate-700/90 rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">ابزارهای ترسیم TradingView</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">دسته‌بندی‌شده با راهنمای کلیک</div>
            </div>
            <button
              type="button"
              onClick={() => setShowCatalogFlyout(false)}
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="بستن"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-thin p-2 space-y-3">
            {CATEGORY_META.map(cat => {
              const tools = DRAWING_TOOL_CATALOG.filter(t => t.category === cat.id);
              return (
                <div key={`cat-fly-${cat.id}`} className="space-y-1">
                  <div className="px-1.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300/90">{cat.titleFa}</div>
                  <div className="space-y-0.5">
                    {tools.map(tool => {
                      const Icon = tool.icon;
                      const isSelected = drawingTool === tool.id;
                      return (
                        <button
                          key={`cat-item-${tool.id}`}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          onClick={() => handlePickTool(tool.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-right transition-colors ${
                            isSelected
                              ? 'bg-cyan-50 border border-cyan-300 text-cyan-900 dark:bg-cyan-500/15 dark:border-cyan-500/45 dark:text-white'
                              : 'border border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-center shrink-0 ${
                                tool.tone === 'BULL'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : tool.tone === 'BEAR'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : isSelected
                                  ? 'text-cyan-600 dark:text-cyan-300'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold truncate">{tool.labelFa}</div>
                              <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono truncate">
                                {tool.labelEn} · {tool.stepsHint}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Color Palette Popover (Sibling outside overflow-y-auto so never clipped) */}
      {showColorMenu && (
        <div
          role="menu"
          onClick={e => e.stopPropagation()}
          onWheel={e => e.stopPropagation()}
          className="hidden sm:block absolute right-[52px] bottom-3 z-50 w-44 bg-white dark:bg-[#0b1326] border border-slate-200 dark:border-slate-700/90 rounded-xl shadow-2xl p-2 space-y-1.5"
        >
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1">رنگ ترسیم فعال</div>
          <div className="grid grid-cols-3 gap-1">
            {DRAW_COLOR_PALETTE.map(c => {
              const isSelected = drawColor.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => {
                    onChangeDrawColor(c.hex);
                    setShowColorMenu(false);
                  }}
                  title={c.label}
                  className={`h-7 rounded-lg border flex items-center justify-center transition-colors ${
                    isSelected ? 'border-cyan-600 dark:border-white bg-cyan-50 dark:bg-slate-800' : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-400 dark:border-white/50"
                    style={{ backgroundColor: c.hex }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TradingView Patterns & Elliott Waves Flyout Popover */}
      {showPatternMenu && (
        <TradingViewPatternFlyout
          activeTool={drawingTool}
          elliottDrawsAsScenario={elliottDrawsAsScenario}
          canDrawScenario={canDrawScenario}
          favoriteTools={favoritePatternTools}
          onToggleFavorite={onToggleFavoritePattern}
          onChangeElliottDrawsAsScenario={onChangeElliottDrawsAsScenario}
          onSelectTool={meta => {
            onSelectPatternMeta(meta);
            if (showMobileDrawDock) onCloseMobileDrawDock();
          }}
          onClose={() => onSetShowPatternMenu(false)}
        />
      )}

      {/* Mobile Categorized Drawing Bottom Sheet (<640px) */}
      {showMobileDrawDock && (
        <>
          <div
            onClick={onCloseMobileDrawDock}
            className="sm:hidden fixed inset-0 z-40 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-[2px]"
          />
          <div
            data-testid="mobile-drawing-sheet"
            onClick={e => e.stopPropagation()}
            className="sm:hidden fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] flex flex-col bg-white dark:bg-[#091020] border-t border-slate-200 dark:border-slate-700 rounded-t-3xl shadow-2xl fei-sheet-up pb-safe"
          >
            <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 px-4 pt-2.5 pb-2.5">
              <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">ابزارهای ترسیم و الگوها</h4>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    دسته‌بندی‌شده برای کلیک مستقیم روی کندل‌ها
                    {drawingsCount > 0 ? ` · ${drawingsCount} ترسیم فعال` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobileDrawDock}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  title="بستن"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-4">
              {/* Quick Pointer + Elliott/Patterns Menu Button */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePickTool('SELECT', true)}
                  className={`min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
                    drawingTool === 'SELECT'
                      ? 'bg-cyan-600 border-cyan-500 text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <MousePointer2 className="w-4 h-4" />
                  <span>انتخاب و حرکت</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobileDrawDock();
                    onSetShowPatternMenu(true);
                  }}
                  className={`min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
                    isPatternDrawingTool(drawingTool)
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-cyan-700 dark:text-cyan-300'
                  }`}
                >
                  <PatternSchematicIcon kind={lastPatternTool} className="w-4 h-4" />
                  <span>الگوها و امواج الیوت</span>
                </button>
              </div>

              {/* Favorite Pattern Quick Strip */}
              {favoritePatternTools.length > 0 && (
                <section className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">الگوهای منتخب سریع</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {favoritePatternTools.slice(0, 3).map(favId => {
                      const meta = getPatternToolMeta(favId);
                      if (!meta) return null;
                      const active = drawingTool === favId;
                      return (
                        <button
                          key={`mob-fav-${favId}`}
                          type="button"
                          onClick={() => {
                            onQuickSelectFavoritePattern(favId, meta);
                            if (isElliottPatternTool(favId) || !active) {
                              onCloseMobileDrawDock();
                            }
                          }}
                          className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-2 rounded-xl border text-[10.5px] ${
                            active
                              ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <PatternSchematicIcon kind={favId} className="w-4 h-4" />
                          <span className="truncate max-w-full">{meta.shortTag}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4 Categorized Drawing Groups */}
              {CATEGORY_META.map(cat => {
                const items = DRAWING_TOOL_CATALOG.filter(t => t.category === cat.id);
                return (
                  <section key={`mob-${cat.id}`} className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{cat.titleFa}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {items.map(tool => {
                        const Icon = tool.icon;
                        const active = drawingTool === tool.id;
                        return (
                          <button
                            key={`mob-tool-${tool.id}`}
                            type="button"
                            onClick={() => handlePickTool(tool.id, true)}
                            className={`min-h-[44px] flex items-center gap-2 px-2.5 py-2 rounded-xl border text-right transition-colors ${
                              active
                                ? 'bg-cyan-50 border-cyan-400 text-cyan-900 dark:bg-cyan-500/15 dark:border-cyan-500/50 dark:text-white font-semibold'
                                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                tool.tone === 'BULL'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : tool.tone === 'BEAR'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-cyan-600 dark:text-cyan-400'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] truncate">{tool.labelFa}</div>
                              <div className="text-[9.5px] text-slate-500 font-mono tabular-nums">
                                {tool.stepsHint}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {/* Utilities, Color & History */}
              <section className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">رنگ و تنظیمات ترسیم</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {DRAW_COLOR_PALETTE.map(c => (
                    <button
                      key={`mob-clr-${c.hex}`}
                      type="button"
                      onClick={() => onChangeDrawColor(c.hex)}
                      title={c.label}
                      className={`min-h-[40px] rounded-xl border flex items-center justify-center ${
                        drawColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'border-cyan-600 dark:border-white bg-cyan-50 dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-slate-400 dark:border-white/50"
                        style={{ backgroundColor: c.hex }}
                      />
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleSnap}
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] ${
                      snapToCandleExtreme
                        ? 'bg-cyan-50 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/45 dark:text-cyan-200 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Magnet className="w-3.5 h-3.5" />
                    <span>آهنربا</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleStayInDrawMode}
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] ${
                      stayInDrawMode
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-800 dark:bg-indigo-500/20 dark:border-indigo-500/45 dark:text-indigo-200 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>پیوسته</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleHideDrawings}
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] ${
                      hideDrawings
                        ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/45 dark:text-amber-200 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {hideDrawings ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{hideDrawings ? 'مخفی' : 'نمایش'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleLockDrawings}
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] ${
                      lockDrawings
                        ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/45 dark:text-amber-200 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {lockDrawings ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>قفل</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={drawingsCount === 0 && pendingPointsCount === 0}
                    onClick={onUndo}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs disabled:opacity-35"
                  >
                    <Undo2 className="w-4 h-4" />
                    <span>واگرد</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={onRedo}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs disabled:opacity-35"
                  >
                    <Redo2 className="w-4 h-4" />
                    <span>بازانجام</span>
                  </button>
                  <button
                    type="button"
                    disabled={drawingsCount === 0 && pendingPointsCount === 0}
                    onClick={onClearAll}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 dark:bg-slate-950 border border-rose-300 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs disabled:opacity-35"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>پاکسازی</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

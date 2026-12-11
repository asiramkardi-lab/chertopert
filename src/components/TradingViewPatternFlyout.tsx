/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView Patterns & Elliott Waves Flyout Menu
 * Features crisp vector pattern schematics, PATTERNS & ELLIOTT WAVES sections,
 * quick favorite pinning, and direct Elliott Scenario vs Overlay drawing mode.
 */

import React, { useMemo, useState } from 'react';
import { Star, Search, X, Sparkles, PenTool } from 'lucide-react';
import { DrawingToolKind, PatternDrawingToolKind } from '../engine/chartToolsEngine';
import {
  PatternToolMeta,
  TRADINGVIEW_PATTERN_TOOLS
} from '../engine/patternDrawingTools';

interface TradingViewPatternFlyoutProps {
  activeTool: DrawingToolKind;
  elliottDrawsAsScenario: boolean;
  canDrawScenario: boolean;
  favoriteTools: PatternDrawingToolKind[];
  onToggleFavorite: (toolId: PatternDrawingToolKind) => void;
  onChangeElliottDrawsAsScenario: (next: boolean) => void;
  onSelectTool: (meta: PatternToolMeta) => void;
  onClose: () => void;
}

/**
 * Hand-crafted TradingView-style vector schematic icons for each Pattern & Elliott tool.
 */
export const PatternSchematicIcon: React.FC<{
  kind: PatternDrawingToolKind;
  className?: string;
}> = ({ kind, className = 'w-5 h-5' }) => {
  switch (kind) {
    case 'XABCD':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="3,17 8,6 13,14" fill="currentColor" fillOpacity="0.16" />
          <polygon points="13,14 17,9 21,18" fill="currentColor" fillOpacity="0.16" />
          <polyline
            points="3,17 8,6 13,14 17,9 21,18"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="3" cy="17" r="1.4" fill="currentColor" />
          <circle cx="8" cy="6" r="1.4" fill="currentColor" />
          <circle cx="13" cy="14" r="1.4" fill="currentColor" />
          <circle cx="17" cy="9" r="1.4" fill="currentColor" />
          <circle cx="21" cy="18" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'CYPHER':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="3,16 8,8 13,15" fill="currentColor" fillOpacity="0.18" />
          <polygon points="13,15 18,4 21,14" fill="currentColor" fillOpacity="0.18" />
          <polyline
            points="3,16 8,8 13,15 18,4 21,14"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="3" y1="16" x2="18" y2="4" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
          <circle cx="18" cy="4" r="1.5" fill="currentColor" />
          <circle cx="21" cy="14" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'HEAD_AND_SHOULDERS':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="4,16 7,10 9,16 12,5 15,16 17,10 20,16" fill="currentColor" fillOpacity="0.15" />
          <polyline
            points="2,18 4,16 7,10 9,16 12,5 15,16 17,10 20,16 22,19"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="3" y1="16" x2="21" y2="16" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2.5 2" opacity="0.75" />
        </svg>
      );
    case 'ABCD':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="4,17 9,7 14,13 20,5"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="4" y1="17" x2="14" y2="13" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
          <line x1="9" y1="7" x2="20" y2="5" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
          <circle cx="4" cy="17" r="1.4" fill="currentColor" />
          <circle cx="9" cy="7" r="1.4" fill="currentColor" />
          <circle cx="14" cy="13" r="1.4" fill="currentColor" />
          <circle cx="20" cy="5" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'TRIANGLE_PATTERN':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="4,6 20,12 4,18" fill="currentColor" fillOpacity="0.16" />
          <polyline
            points="4,6 10,16 15,9 20,12"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="4" y1="6" x2="20" y2="12" stroke="currentColor" strokeWidth="1.3" opacity="0.85" />
          <line x1="4" y1="18" x2="20" y2="12" stroke="currentColor" strokeWidth="1.3" opacity="0.85" />
        </svg>
      );
    case 'THREE_DRIVES':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="2,18 6,11 9,14 13,7 16,10 21,4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="6" y1="11" x2="13" y2="7" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
          <line x1="13" y1="7" x2="21" y2="4" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
          <circle cx="6" cy="11" r="1.3" fill="currentColor" />
          <circle cx="13" cy="7" r="1.3" fill="currentColor" />
          <circle cx="21" cy="4" r="1.3" fill="currentColor" />
        </svg>
      );
    case 'ELLIOTT_IMPULSE':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="3,19 7,12 10,15 14,5 17,10 21,4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="7" cy="12" r="1.3" fill="currentColor" />
          <circle cx="14" cy="5" r="1.3" fill="currentColor" />
          <circle cx="21" cy="4" r="1.3" fill="currentColor" />
        </svg>
      );
    case 'ELLIOTT_CORRECTION':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="4,6 10,15 15,9 20,18"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="15" r="1.35" fill="currentColor" />
          <circle cx="15" cy="9" r="1.35" fill="currentColor" />
          <circle cx="20" cy="18" r="1.35" fill="currentColor" />
        </svg>
      );
    case 'ELLIOTT_TRIANGLE':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <line x1="4" y1="6" x2="21" y2="11" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
          <line x1="4" y1="18" x2="21" y2="13" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />
          <polyline
            points="3,17 7,7 11,16 15,9 18,14 21,11"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'ELLIOTT_DOUBLE_COMBO':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="3,8 9,16 14,10 21,18"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="16" r="1.35" fill="currentColor" />
          <circle cx="14" cy="10" r="1.35" fill="currentColor" />
          <circle cx="21" cy="18" r="1.35" fill="currentColor" />
        </svg>
      );
    case 'ELLIOTT_TRIPLE_COMBO':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polyline
            points="2,7 6,15 10,10 14,17 17,12 22,19"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="6" cy="15" r="1.2" fill="currentColor" />
          <circle cx="14" cy="17" r="1.2" fill="currentColor" />
          <circle cx="22" cy="19" r="1.2" fill="currentColor" />
        </svg>
      );
  }
};

export const TradingViewPatternFlyout: React.FC<TradingViewPatternFlyoutProps> = ({
  activeTool,
  elliottDrawsAsScenario,
  canDrawScenario,
  favoriteTools,
  onToggleFavorite,
  onChangeElliottDrawsAsScenario,
  onSelectTool,
  onClose
}) => {
  const [query, setQuery] = useState('');

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TRADINGVIEW_PATTERN_TOOLS;
    return TRADINGVIEW_PATTERN_TOOLS.filter(
      t =>
        t.nameEn.toLowerCase().includes(q) ||
        t.nameFa.toLowerCase().includes(q) ||
        t.shortTag.toLowerCase().includes(q)
    );
  }, [query]);

  const patternItems = useMemo(
    () => filteredTools.filter(t => t.group === 'PATTERNS'),
    [filteredTools]
  );
  const elliottItems = useMemo(
    () => filteredTools.filter(t => t.group === 'ELLIOTT'),
    [filteredTools]
  );

  const renderToolRow = (tool: PatternToolMeta) => {
    const isActive = activeTool === tool.id;
    const isFav = favoriteTools.includes(tool.id);

    return (
      <div
        key={tool.id}
        data-testid={`tv-pattern-tool-${tool.id}`}
        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
          isActive
            ? 'bg-cyan-50 dark:bg-cyan-500/15 text-slate-900 dark:text-white border border-cyan-400 dark:border-cyan-500/45'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/85 border border-transparent'
        }`}
        onClick={() => {
          onSelectTool(tool);
          onClose();
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/90"
            style={{ color: isActive ? '#0891b2' : tool.defaultColor }}
          >
            <PatternSchematicIcon kind={tool.id} className="w-4 h-4" />
          </span>

          <div className="min-w-0 flex-1">
            <div
              dir="ltr"
              className="text-[12px] font-semibold leading-tight truncate text-right sm:text-left"
            >
              {tool.nameEn}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              <span className="truncate">{tool.nameFa}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                {tool.pointCount} نقطه
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onToggleFavorite(tool.id);
          }}
          title={isFav ? 'حذف از ابزارهای منتخب' : 'افزودن به نوار سریع'}
          className={`p-1.5 rounded-md transition-colors shrink-0 ${
            isFav
              ? 'text-amber-500 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300'
              : 'text-slate-400 dark:text-slate-600 opacity-70 sm:opacity-0 group-hover:opacity-100 hover:text-amber-500 dark:hover:text-amber-300'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
        </button>
      </div>
    );
  };

  return (
    <>
      <div
        onClick={onClose}
        className="sm:hidden fixed inset-0 z-40 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px]"
      />
      <div
        data-testid="tv-pattern-flyout-menu"
        onClick={e => e.stopPropagation()}
        onWheel={e => e.stopPropagation()}
        className="fixed inset-x-0 bottom-0 max-h-[84dvh] rounded-t-3xl pb-safe fei-sheet-up z-50 sm:pb-0 sm:inset-x-auto sm:bottom-auto sm:absolute sm:right-12 sm:top-1 sm:max-h-[min(560px,calc(100%-0.5rem))] sm:w-[min(325px,calc(100vw-3.5rem))] sm:rounded-xl sm:z-40 bg-white dark:bg-[#0a1120] border border-slate-200 dark:border-slate-700/90 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 shrink-0" />
        {/* Header + Search */}
        <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
              الگوها و امواج الیوت (TradingView)
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              انتخاب ابزار و کلیک نقطه‌به‌نقطه روی کندل‌ها
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="بستن منو"
            className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

      {/* Quick Filter Search */}
      <div className="px-2.5 pt-2 pb-1.5 border-b border-slate-200 dark:border-slate-800/70 shrink-0">
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 focus-within:border-cyan-500/60">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="جستجوی XABCD، سر و شانه، 12345، ABC..."
            className="w-full bg-transparent text-[11.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 space-y-3">
        {patternItems.length > 0 && (
          <section className="space-y-1">
            <div className="px-2 py-0.5 flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-500 dark:text-slate-400">
              <span dir="ltr">PATTERNS</span>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">{patternItems.length}</span>
            </div>
            <div className="space-y-0.5">{patternItems.map(renderToolRow)}</div>
          </section>
        )}

        {elliottItems.length > 0 && (
          <section className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800/80">
            <div className="px-2 py-0.5 flex items-center justify-between text-[10px] font-bold tracking-wider text-cyan-700 dark:text-cyan-300/90">
              <span dir="ltr">ELLIOTT WAVES</span>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">{elliottItems.length}</span>
            </div>

            {canDrawScenario && (
              <div className="mx-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => onChangeElliottDrawsAsScenario(true)}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                    elliottDrawsAsScenario
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  title="با انتخاب هر موج الیوت، مستقیماً یک سناریوی تحلیلی قابل ممیزی ساخته می‌شود"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>ساخت سناریو</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeElliottDrawsAsScenario(false)}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                    !elliottDrawsAsScenario
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  title="ترسیم آزاد موج الیوت روی چارت بدون تغییر سناریوی فعال"
                >
                  <PenTool className="w-3 h-3 shrink-0" />
                  <span>ترسیم روی چارت</span>
                </button>
              </div>
            )}

            <div className="space-y-0.5">{elliottItems.map(renderToolRow)}</div>
          </section>
        )}

        {patternItems.length === 0 && elliottItems.length === 0 && (
          <div className="py-8 text-center text-xs text-slate-500">
            ابزاری با این عنوان یافت نشد.
          </div>
        )}
      </div>
    </div>
    </>
  );
};

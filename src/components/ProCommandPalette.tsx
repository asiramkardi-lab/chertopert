/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Pro Trader Global Command Palette (Ctrl/Cmd + K)
 * Keyboard-first launcher for modes, timeframes, symbols, audit panel, theme, and R:R calculator.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  Compass,
  LayoutGrid,
  BookOpen,
  PlugZap,
  ShieldCheck,
  Sun,
  Moon,
  Calculator,
  Clock,
  TrendingUp,
  CornerDownLeft,
  Sparkles
} from 'lucide-react';
import type { MarketAssetConfig } from '../data/sampleMarketData';

export interface CommandPaletteAction {
  id: string;
  label: string;
  description: string;
  category: 'NAVIGATION' | 'TRADING' | 'TIMEFRAME' | 'ASSET' | 'SYSTEM';
  shortcut?: string;
  icon: React.ReactNode;
  onExecute: () => void;
}

interface ProCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  appMode: 'WIZARD' | 'AI_ADVISOR' | 'STUDIO' | 'MCP_API' | 'DOCS';
  currentTimeframes: string[];
  quickAssets: MarketAssetConfig[];
  onNavigateMode: (mode: 'WIZARD' | 'AI_ADVISOR' | 'STUDIO' | 'MCP_API' | 'DOCS') => void;
  onToggleAudit: () => void;
  onToggleTheme: () => void;
  onOpenCalculator: () => void;
  onOpenSymbolExplorer?: () => void;
  onSelectTimeframe: (tf: string) => void;
  onSelectAsset: (asset: MarketAssetConfig) => void;
}

const CATEGORY_LABELS: Record<CommandPaletteAction['category'], string> = {
  NAVIGATION: 'بخش‌های اصلی برنامه',
  TRADING: 'ابزارهای ترید و ممیزی',
  TIMEFRAME: 'تغییر تایم‌فریم',
  ASSET: 'نمادهای پرکاربرد',
  SYSTEM: 'تنظیمات محیط'
};

export const ProCommandPalette: React.FC<ProCommandPaletteProps> = ({
  isOpen,
  onClose,
  isDark,
  appMode,
  currentTimeframes,
  quickAssets,
  onNavigateMode,
  onToggleAudit,
  onToggleTheme,
  onOpenCalculator,
  onOpenSymbolExplorer,
  onSelectTimeframe,
  onSelectAsset
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const actions = useMemo<CommandPaletteAction[]>(() => {
    const items: CommandPaletteAction[] = [
      {
        id: 'nav-wizard',
        label: 'ویزارد گام‌به‌گام (گام ۱ تا ۳)',
        description: 'جریان استاندارد: کف مطلق ← سناریوهای تایم‌فریم بالا ← درخت فرکتالی',
        category: 'NAVIGATION',
        shortcut: 'Alt+1',
        icon: <Compass className="w-4 h-4 text-indigo-500" />,
        onExecute: () => onNavigateMode('WIZARD')
      },
      {
        id: 'nav-ai-advisor',
        label: 'پیش‌بین چندتایم‌فریمی و چت‌بات تخصصی AI',
        description: 'ماتریس ۱۵ دقیقه تا ماهانه، همگام‌ساز زنده ویزارد، پروایدرهای Gemini و OpenAI-Compatible',
        category: 'NAVIGATION',
        shortcut: 'Alt+2',
        icon: <Sparkles className="w-4 h-4 text-violet-500" />,
        onExecute: () => onNavigateMode('AI_ADVISOR')
      },
      {
        id: 'nav-studio',
        label: 'میزکار آزاد (Chart Studio)',
        description: 'تحلیل پیشرفته، ترسیم دستی و مدیریت سناریوها',
        category: 'NAVIGATION',
        shortcut: 'Alt+3',
        icon: <LayoutGrid className="w-4 h-4 text-cyan-500" />,
        onExecute: () => onNavigateMode('STUDIO')
      },
      {
        id: 'nav-mcp',
        label: 'MCP و API / Swagger',
        description: 'کاوشگر زنده ۷۳ ابزار، ۱۸ منبع، ۱۸ اسکیل و تست REST API',
        category: 'NAVIGATION',
        shortcut: 'Alt+4',
        icon: <PlugZap className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
        onExecute: () => onNavigateMode('MCP_API')
      },
      {
        id: 'nav-docs',
        label: 'مستندات، راهنمای کاربری و آموزش الیوت پیشرفته / SDD',
        description: 'راهنمای ویزارد و ممیزی، مرجع ابزارها، جلسات آموزشی الیوت پیشرفته و کدهای مرجع',
        category: 'NAVIGATION',
        shortcut: 'Alt+5',
        icon: <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        onExecute: () => onNavigateMode('DOCS')
      },
      {
        id: 'trade-audit',
        label: 'باز/بستن پنل مستقل ممیزی و ارزیابی تغییرات',
        description: 'نمایش شناور، داک ۴طرفه یا تمام‌صفحه بدون تداخل در ویزارد',
        category: 'TRADING',
        shortcut: 'Alt+A',
        icon: <ShieldCheck className="w-4 h-4 text-emerald-500" />,
        onExecute: onToggleAudit
      },
      ...(onOpenSymbolExplorer
        ? [
            {
              id: 'trade-symbol-explorer',
              label: 'انتخاب سراسری بازار و نماد (بورس ایران، فارکس، کریپتو، طلا)',
              description: 'باز کردن کاوشگر چندبازاره با واچ‌لیست نشان‌شده‌ها و جستجوی زنده',
              category: 'TRADING' as const,
              shortcut: 'Alt+S',
              icon: <TrendingUp className="w-4 h-4 text-indigo-500" />,
              onExecute: onOpenSymbolExplorer
            }
          ]
        : []),
      {
        id: 'trade-calc',
        label: 'ماشین‌حساب مدیریت سرمایه و ریسک به ریوارد (R:R)',
        description: 'محاسبه دقیق حجم معامله، حد ضرر و نسبت سود به زیان',
        category: 'TRADING',
        shortcut: 'Alt+R',
        icon: <Calculator className="w-4 h-4 text-amber-500" />,
        onExecute: onOpenCalculator
      },
      {
        id: 'sys-theme',
        label: isDark ? 'تغییر تم کل برنامه به روشن (Light)' : 'تغییر تم کل برنامه به تیره (Dark)',
        description: 'اعمال سراسری روی هدر، نمودار، ویزارد، ممیزی و مستندات',
        category: 'SYSTEM',
        shortcut: 'Alt+T',
        icon: isDark ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-indigo-500" />
        ),
        onExecute: onToggleTheme
      }
    ];

    if (appMode === 'STUDIO') {
      for (const tf of currentTimeframes) {
        items.push({
          id: `tf-${tf}`,
          label: `تایم‌فریم ${tf}`,
          description: `انتقال مستقیم نمودار میزکار آزاد به ${tf}`,
          category: 'TIMEFRAME',
          icon: <Clock className="w-4 h-4 text-sky-500" />,
          onExecute: () => onSelectTimeframe(tf)
        });
      }
    }

    for (const asset of quickAssets.slice(0, 8)) {
      items.push({
        id: `asset-${asset.id}`,
        label: `${asset.symbol} — ${asset.name}`,
        description: asset.descriptionFa || asset.marketType,
        category: 'ASSET',
        icon: <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        onExecute: () => onSelectAsset(asset)
      });
    }

    return items;
  }, [
    isDark,
    appMode,
    currentTimeframes,
    quickAssets,
    onNavigateMode,
    onToggleAudit,
    onToggleTheme,
    onOpenCalculator,
    onOpenSymbolExplorer,
    onSelectTimeframe,
    onSelectAsset
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      a =>
        a.label.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[a.category].toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    if (activeIndex >= filtered.length) setActiveIndex(0);
  }, [filtered.length, activeIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(i => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(i =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onExecute();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, activeIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-start justify-center pt-[10vh] px-3 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs fei-audit-backdrop-in"
      onClick={onClose}
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="جستجو و فرمان سریع تریدر"
      data-testid="pro-command-palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700/85 shadow-2xl overflow-hidden fei-audit-enter-float"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
          <Search className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="جستجوی فرمان، ابزار، تایم‌فریم یا نماد... (مثال: ممیزی، Swagger، BTC)"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              موردی برای «{query}» یافت نشد.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onExecute();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                    isSelected
                      ? 'bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-300/70 dark:border-cyan-500/40'
                      : 'border border-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.shortcut && (
                      <kbd
                        dir="ltr"
                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300"
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                    {isSelected && (
                      <CornerDownLeft className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
          <span>با ↑ ↓ حرکت کنید و با Enter اجرا کنید</span>
          <span dir="ltr" className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
};

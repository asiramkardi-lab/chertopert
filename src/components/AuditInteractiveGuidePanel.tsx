/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditInteractiveGuidePanel: Interactive Tooltip & Keyboard Shortcut Guide inside the Audit Panel.
 * Helps users quickly discover shortcuts, audit tabs, score thresholds, and alert mechanics.
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  BellRing,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Keyboard,
  LayoutPanelLeft,
  Printer,
  Scale,
  Search,
  ShieldCheck,
  Sparkles
} from 'lucide-react';

type GuideCategory = 'ALL' | 'SHORTCUTS' | 'TOOLS' | 'THRESHOLDS';

interface GuideItem {
  id: string;
  category: Exclude<GuideCategory, 'ALL'>;
  title: string;
  shortcut?: string;
  summary: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  accentCls: string;
}

const GUIDE_ITEMS: ReadonlyArray<GuideItem> = [
  {
    id: 'sc-esc',
    category: 'SHORTCUTS',
    title: 'بستن یا خروج از تمام‌صفحه',
    shortcut: 'Esc',
    summary: 'بازگشت سریع پنجره ممیزی از تمام‌صفحه یا بستن آن.',
    detail: 'اگر پنجره ممیزی در حالت تمام‌صفحه باشد، اولین فشردن Esc آن را به حالت قبلی (داک‌شده یا شناور) برمی‌گرداند و فشردن بعدی پنجره را می‌بندد.',
    icon: Keyboard,
    accentCls: 'text-cyan-600 dark:text-cyan-400'
  },
  {
    id: 'sc-drag',
    category: 'SHORTCUTS',
    title: 'جابه‌جایی و تغییر اندازه پنجره شناور',
    shortcut: 'Drag / Resize',
    summary: 'نوار بالایی پنجره را بکشید یا گوشه‌ها را تغییر اندازه دهید.',
    detail: 'موقعیت و ابعاد پنجره شناور و همچنین عرض حالت داک‌شده به‌صورت خودکار در حافظه محلی ذخیره می‌شود. برای جابه‌جایی سریع می‌توانید بین داک چپ، راست، بالا، پایین، شناور و تمام‌صفحه سوئیچ کنید.',
    icon: LayoutPanelLeft,
    accentCls: 'text-indigo-600 dark:text-indigo-400'
  },
  {
    id: 'tool-validator',
    category: 'TOOLS',
    title: 'تب ممیزی (Validator)',
    summary: 'بررسی قوانین اصلی، هشدارها، بهترین الگوهای جایگزین و اصلاح خودکار.',
    detail: 'این بخش دقیقاً سناریوی جاری را اعتبارسنجی می‌کند. در صورت وجود خطا، دکمه‌های «پیشنهادهای اصلاح خودکار» و «تبدیل الگو» امکان رفع سریع یا تغییر نوع الگو روی نقاط فعلی را می‌دهند.',
    icon: ShieldCheck,
    accentCls: 'text-emerald-600 dark:text-emerald-400'
  },
  {
    id: 'tool-deck',
    category: 'TOOLS',
    title: 'تب پایش (Scenario Deck)',
    summary: 'پایش زنده سناریو و مشاهده اعلان‌های هوشمند قوانین.',
    detail: 'وضعیت لحظه‌ای سناریوی فعال را همراه با ویجت هشدار هوشمند قوانین نمایش می‌دهد و دسترسی سریع به گزارش کامل تأیید موج دارد.',
    icon: Activity,
    accentCls: 'text-indigo-600 dark:text-indigo-400'
  },
  {
    id: 'tool-compare',
    category: 'TOOLS',
    title: 'تب مقایسه و نمودارهای پایداری',
    summary: 'نمودارهای دایره‌ای و ستونی Recharts، جدول تطبیقی و مقایسه دو به دو.',
    detail: 'با سوییچ «همه سناریوها / سناریوی جاری» می‌توانید پایداری و توزیع امتیاز اعتبار را همزمان بین کل سناریوهای فعال یا در طول تاریخچه سناریوی جاری بررسی کنید.',
    icon: Scale,
    accentCls: 'text-sky-600 dark:text-sky-400'
  },
  {
    id: 'tool-alerts',
    category: 'TOOLS',
    title: 'تب هشدار سطح ابطال (Invalidation Alerts)',
    summary: 'تنظیم هشدار صوتی و بصری هنگام نزدیک شدن یا شکست سطح نامعتبر شدن موج.',
    detail: 'سه سطح حساسیت پشتیبانی می‌شود: نزدیک شدن ۲٪، نزدیک شدن ۱٪ و شکست کامل (Break). هشدارها در حافظه محلی ذخیره می‌شوند.',
    icon: BellRing,
    accentCls: 'text-amber-600 dark:text-amber-400'
  },
  {
    id: 'tool-pdf',
    category: 'TOOLS',
    title: 'خروجی چاپی و PDF',
    summary: 'تولید گزارش کامل از همه سناریوها، قوانین و تاریخچه ذخیره‌شده.',
    detail: 'از تب مقایسه روی دکمه «چاپ / PDF» بزنید تا پیش‌نمایش استاندارد A4 باز شود؛ سپس با فشردن «چاپ / ذخیره PDF» و انتخاب Save as PDF فایل گزارش را ذخیره کنید.',
    icon: Printer,
    accentCls: 'text-cyan-600 dark:text-cyan-400'
  },
  {
    id: 'th-scores',
    category: 'THRESHOLDS',
    title: 'راهنمای تفسیر امتیاز اعتبار (Validity Score)',
    summary: '۸۰–۱۰۰: معتبر (سبز) · ۵۵–۷۹: متوسط (کهربایی) · کمتر از ۵۵: ضعیف (قرمز).',
    detail: 'امتیاز ۸۰ به بالا نشان‌دهنده انطباق قوی با قوانین اصلی و تناسبات فیبوناچی است. امتیاز زیر ۵۵ معمولاً ناشی از نقض یک قانون بحرانی (مثل همپوشانی موج ۴ و ۱ یا اصلاح بیش از ۱۰۰٪ موج ۲) است.',
    icon: Sparkles,
    accentCls: 'text-emerald-600 dark:text-emerald-400'
  }
];

const CAT_LABELS: Record<GuideCategory, string> = {
  ALL: 'همه',
  SHORTCUTS: 'میانبرها',
  TOOLS: 'ابزارهای ممیزی',
  THRESHOLDS: 'تفسیر امتیازها'
};

export const AuditInteractiveGuidePanel: React.FC = () => {
  const [category, setCategory] = useState<GuideCategory>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string>('tool-validator');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_ITEMS.filter(item => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (!q) return true;
      return `${item.title} ${item.summary} ${item.detail} ${item.shortcut ?? ''}`.toLowerCase().includes(q);
    });
  }, [category, query]);

  return (
    <div className="p-2.5 space-y-2.5 text-[11px]" data-testid="audit-interactive-guide-panel">
      {/* Header */}
      <div className="rounded-xl bg-white/85 dark:bg-[#0b1222]/85 backdrop-blur-md border border-slate-200 dark:border-slate-800 p-3 space-y-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              راهنمای تعاملی ابزارها و میانبرهای ممیزی
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              روی هر کارت کلیک کنید تا توضیح کامل و نکته کاربردی (Tooltip) نمایش داده شود.
            </p>
          </div>
        </div>

        {/* Search + Categories */}
        <div className="flex flex-col gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="جستجو در راهنما و میانبرها..."
              className="w-full pr-8 pl-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {(Object.keys(CAT_LABELS) as GuideCategory[]).map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                  category === cat
                    ? 'bg-cyan-600 border-cyan-500 text-white'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {CAT_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Tooltip Cards */}
      <div className="space-y-1.5">
        {filtered.map(item => {
          const Icon = item.icon;
          const isOpen = expandedId === item.id;
          return (
            <div
              key={item.id}
              className="rounded-xl bg-white/85 dark:bg-[#0b1222]/85 border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? '' : item.id)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-right hover:bg-slate-50 dark:hover:bg-slate-900/60"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${item.accentCls}`} />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white text-[11px] flex items-center gap-1.5 flex-wrap">
                      <span>{item.title}</span>
                      {item.shortcut && (
                        <kbd
                          dir="ltr"
                          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[9.5px] font-bold text-slate-700 dark:text-slate-200"
                        >
                          {item.shortcut}
                        </kbd>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {item.summary}
                    </div>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="px-3 pb-2.5 pt-1 border-t border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-slate-950/50 text-[10.5px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {item.detail}
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-[10.5px] text-slate-500">
            موردی با عبارت جستجو‌شده پیدا نشد.
          </div>
        )}
      </div>
    </div>
  );
};

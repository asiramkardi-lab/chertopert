/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Complete Persian & Technical Reference Documentation for FEI Studio MCP Server,
 * covering Protocol Architecture, Step 1 -> Step 2 -> Step 3 Workflow Invariant,
 * Separate Audit Panel, all 62 Tools, 18 Resources, and 18 Prompts/Skills.
 */

import React, { useMemo, useState } from 'react';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_PROTOCOL_META,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG,
  McpDomainId
} from '../mcp/catalog';
import { buildToolParameterSummary } from '../mcp/openapi';
import { BookOpen, Database, Search, Server, Sparkles, Wrench } from 'lucide-react';

const DOMAIN_LABELS: Record<McpDomainId, string> = {
  MARKET_DATA: 'داده‌های بازار',
  INDICATORS_PIVOTS: 'اندیکاتور و پیوت',
  RULES_TOLERANCE: 'قوانین و ممیزی',
  PATTERN_ENGINES: 'موتور الگوها',
  PROJECTIONS_GEOMETRY: 'اهداف و هندسه',
  FRACTAL_WORKSPACE: 'درخت فرکتالی و فضا',
  E2E_WORKFLOWS: 'جریان‌های سرتاسری'
};

export const McpDocsReference: React.FC = () => {
  const [filter, setFilter] = useState('');

  const filteredTools = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return MCP_TOOLS_CATALOG;
    return MCP_TOOLS_CATALOG.filter(
      t =>
        t.name.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.engineSource.toLowerCase().includes(q)
    );
  }, [filter]);

  return (
    <div className="space-y-4" data-testid="mcp-docs-reference">
      {/* Architecture Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-700 dark:text-cyan-300">
            <Server className="w-4 h-4 shrink-0" />
            <span>استاندارد پروتکل و ترنسپورت</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            پیاده‌سازی رسمی <code dir="ltr" className="font-mono text-cyan-700 dark:text-cyan-300">{MCP_PROTOCOL_META.protocolStandard}</code> با پشتیبانی هم‌زمان از
            {' '}<code dir="ltr" className="font-mono">POST/GET/DELETE /mcp</code>، اتصال محلی Stdio (<code dir="ltr" className="font-mono">npm run mcp</code>)، و پل REST مستقیم در <code dir="ltr" className="font-mono">/api/mcp/tools/:toolName</code>.
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>قانون ترتیب مراحل ویزارد</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            ترتیب رسمی تحلیل همیشه حفظ می‌شود: <strong>گام ۱</strong> (مرز تایم‌فریم و کف مطلق) ← <strong>گام ۲</strong> (سناریوهای کلان تایم‌فریم بالا) ← <strong>گام ۳</strong> (درخت فرکتالی تایم‌فریم پایین).
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <Wrench className="w-4 h-4 shrink-0" />
            <span>ممیزی مستقل و تمام‌امکانات</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            ممیزی (Audit) یک باکس جداگانه با قابلیت داک ۴طرفه، جابه‌جایی شناور، تغییر ابعاد و تمام‌صفحه است و هیچ‌گاه به‌عنوان تب داخل پنل سمت چپ قرار نمی‌گیرد.
          </p>
        </div>
      </div>

      {/* Technical Documentation & Usage Guide for Audit Box & Validation Tools */}
      <div
        className="rounded-xl border border-emerald-300/60 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/15 p-3.5 space-y-3"
        data-testid="mcp-docs-audit-guide"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
              راهنمای فنی ممیزی
            </span>
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              معماری باکس مستقل ممیزی، حالت‌های پنجره و ابزارهای اعتبارسنجی
            </h4>
          </div>
          <span dir="ltr" className="font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
            AuditWorkspaceWindow · RulesEngine (0.1% Tolerance)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
          <div className="rounded-lg bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
            <div className="font-bold text-slate-900 dark:text-slate-100">۱. حالت‌های نمایش و انیمیشن‌ها</div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              پشتیبانی کامل از <strong>داک ۴طرفه</strong> (راست، چپ، بالا، پایین)، <strong>پنجره شناور آزاد</strong> با Drag &amp; Resize، <strong>تمام‌صفحه</strong> (کلید Esc یا دوبار کلیک روی نوار عنوان) و <strong>جمع‌شدن موقت (Minimized)</strong> همراه با انیمیشن‌های نرم و پشتیبانی از <code dir="ltr" className="font-mono">prefers-reduced-motion</code>.
            </p>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
            <div className="font-bold text-slate-900 dark:text-slate-100">۲. سه بخش اصلی داخل باکس ممیزی</div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>ممیزی ۴ مرحله‌ای</strong> (اعتبارسنجی ساختار، خطاهای حیاتی و پیشنهاد اصلاح)، <strong>پایش آنی سناریوها</strong> (مقایسه لحظه‌ای همه سناریوها و شاخه‌های درخت) و <strong>خط لوله ۱۱ گامه</strong> (ممیزی سلسله‌مراتبی چندتایم‌فریمی از بالا به پایین).
            </p>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
            <div className="font-bold text-slate-900 dark:text-slate-100">۳. دسترسی از طریق API / MCP / Skill</div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              معادل تمام ابزارهای ممیزی از طریق <code dir="ltr" className="font-mono text-cyan-700 dark:text-cyan-300">rules_validate_structure</code>، <code dir="ltr" className="font-mono text-cyan-700 dark:text-cyan-300">pipeline_audit_11_steps</code> و اسکیل <code dir="ltr" className="font-mono text-indigo-700 dark:text-indigo-300">skill_separate_audit_evaluation</code> در دسترس هستند.
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Wrench className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <span>مرجع کامل تمام {MCP_TOOLS_CATALOG.length} ابزار MCP و پارامترها</span>
        </h4>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder="فیلتر مستندات ابزارها..."
            className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Complete Tools Reference Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <table className="w-full text-[11px] text-right">
          <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300">
            <tr>
              <th className="px-3 py-2 font-bold">نام ابزار (Tool)</th>
              <th className="px-3 py-2 font-bold">دامنه / سطح</th>
              <th className="px-3 py-2 font-bold">توضیح دقیق عملکرد</th>
              <th className="px-3 py-2 font-bold">پارامترهای ورودی</th>
              <th className="px-3 py-2 font-bold">منبع موتور</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredTools.map(tool => {
              const params = buildToolParameterSummary(tool);
              return (
                <tr key={tool.name} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 align-top">
                  <td className="px-3 py-2">
                    <div dir="ltr" className="font-mono font-bold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                      {tool.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{tool.title}</div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{DOMAIN_LABELS[tool.domain]}</div>
                    <div className="text-[10px] font-mono text-indigo-700 dark:text-indigo-300">{tool.granularity}</div>
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-400 leading-relaxed min-w-[200px]">
                    {tool.description}
                  </td>
                  <td className="px-3 py-2 min-w-[160px]">
                    {params.length === 0 ? (
                      <span className="text-slate-400 text-[10px]">بدون ورودی</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {params.map(p => (
                          <span
                            key={p.name}
                            dir="ltr"
                            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-700 dark:text-slate-300"
                          >
                            {p.name}: <span className="text-cyan-700 dark:text-cyan-400">{p.type}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap" dir="ltr">
                    {tool.engineSource}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Resources & Prompts Summary Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <Database className="w-4 h-4 shrink-0" />
            <span>منابع (Resources — {MCP_RESOURCES_CATALOG.length})</span>
          </div>
          <div className="space-y-1.5 max-h-72 overflow-y-auto pl-1">
            {MCP_RESOURCES_CATALOG.map(r => (
              <div key={r.name} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div dir="ltr" className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {r.uri}
                </div>
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">{r.title}</div>
                <div className="text-[10px] text-slate-600 dark:text-slate-400">{r.description}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>مهارت‌ها و پرامپت‌ها (Prompts / Skills — {MCP_PROMPTS_SKILLS_CATALOG.length})</span>
          </div>
          <div className="space-y-1.5 max-h-72 overflow-y-auto pl-1">
            {MCP_PROMPTS_SKILLS_CATALOG.map(p => (
              <div key={p.name} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div dir="ltr" className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                  {p.name}
                </div>
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">{p.title}</div>
                <div className="text-[10px] text-slate-600 dark:text-slate-400">{p.description}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

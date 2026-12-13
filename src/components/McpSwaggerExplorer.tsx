/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Interactive OpenAPI 3.1.0 / Swagger UI Explorer for FEI Studio REST & MCP APIs.
 * Supports tag filtering, search, schema inspection, live "Try it out" requests,
 * copyable cURL commands, and downloading `/api/openapi.json`.
 */

import React, { useMemo, useState } from 'react';
import {
  buildFeiOpenApiSpec,
  buildSwaggerEndpointCatalog,
  SwaggerEndpointDoc
} from '../mcp/openapi';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG
} from '../mcp/catalog';
import { buildSwaggerSampleResponse } from '../mcp/samplePayloads';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Play,
  Search,
  XCircle
} from 'lucide-react';

type TagFilter = 'ALL' | SwaggerEndpointDoc['tag'];

const TAG_LABELS: Record<TagFilter, string> = {
  ALL: 'همه Endpointها',
  System: 'سیستم و OpenAPI',
  'Market Data': 'داده بازار',
  'MCP Protocol': 'پروتکل MCP',
  'MCP Tools (73)': 'ابزارهای REST (۷۳)',
  'MCP Resources (18)': 'منابع (۱۸)',
  'MCP Skills & Prompts (18)': 'اسکیل‌ها (۱۸)'
};

const METHOD_BADGE_CLASSES: Record<SwaggerEndpointDoc['method'], string> = {
  GET: 'bg-sky-600 text-white',
  POST: 'bg-emerald-600 text-white',
  DELETE: 'bg-rose-600 text-white'
};

interface SwaggerExecResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  bodyText: string;
}

export const McpSwaggerExplorer: React.FC<{ origin: string }> = ({ origin }) => {
  const endpoints = useMemo(() => buildSwaggerEndpointCatalog(), []);
  const [tagFilter, setTagFilter] = useState<TagFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [openId, setOpenId] = useState<string>('get-health');
  const [queryValues, setQueryValues] = useState<Record<string, Record<string, string>>>({});
  const [bodyDrafts, setBodyDrafts] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, SwaggerExecResult>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return endpoints.filter(ep => {
      if (tagFilter !== 'ALL' && ep.tag !== tagFilter) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q)
      );
    });
  }, [endpoints, tagFilter, searchQuery]);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey(prev => (prev === key ? null : prev));
    }, 1800);
  };

  const handleDownloadSpec = () => {
    const spec = buildFeiOpenApiSpec(origin);
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fei-studio-openapi-3.1.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildRequestUrl = (ep: SwaggerEndpointDoc): string => {
    const qParams = (ep.parameters || []).filter(p => p.in === 'query');
    if (qParams.length === 0) return ep.path;
    const saved = queryValues[ep.id] || {};
    const search = new URLSearchParams();
    qParams.forEach(p => {
      const val = saved[p.name] ?? (p.example !== undefined ? String(p.example) : '');
      if (val !== '') search.set(p.name, val);
    });
    const qs = search.toString();
    return qs ? `${ep.path}?${qs}` : ep.path;
  };

  const buildCurlSnippet = (ep: SwaggerEndpointDoc): string => {
    const url = `${origin}${buildRequestUrl(ep)}`;
    if (ep.method === 'GET') {
      return `curl -sS "${url}"`;
    }
    if (ep.method === 'DELETE') {
      return `curl -sS -X DELETE "${url}" -H "Mcp-Session-Id: <SESSION_ID>"`;
    }
    const rawBody =
      bodyDrafts[ep.id] !== undefined
        ? bodyDrafts[ep.id]
        : JSON.stringify(ep.sampleBody ?? {}, null, 2);
    return `curl -sS -X POST "${url}" \\\n  -H "Content-Type: application/json" \\\n  -d '${rawBody}'`;
  };

  const handleTryItOut = async (ep: SwaggerEndpointDoc) => {
    const url = buildRequestUrl(ep);
    setRunningId(ep.id);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const init: RequestInit = { method: ep.method };
      if (ep.method === 'POST') {
        const rawBody =
          bodyDrafts[ep.id] !== undefined
            ? bodyDrafts[ep.id]
            : JSON.stringify(ep.sampleBody ?? {}, null, 2);
        JSON.parse(rawBody || '{}'); // Validate JSON before sending
        init.headers = { 'Content-Type': 'application/json' };
        init.body = rawBody || '{}';
      }
      const res = await fetch(url, init);
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain text
      }
      setResults(prev => ({
        ...prev,
        [ep.id]: {
          ok: res.ok,
          status: res.status,
          latencyMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
          bodyText: pretty
        }
      }));
    } catch (err) {
      setResults(prev => ({
        ...prev,
        [ep.id]: {
          ok: false,
          status: 0,
          latencyMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)),
          bodyText: err instanceof Error ? err.message : 'خطا در ارسال درخواست HTTP'
        }
      }));
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-3" data-testid="mcp-swagger-explorer">
      {/* OpenAPI 3.1 Header Strip */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-bold">
              OAS 3.1.0
            </span>
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              Swagger / OpenAPI Explorer ({endpoints.length} Endpoint)
            </h4>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
            تمام مسیرهای REST بازار، پروتکل رسمی Streamable HTTP و فراخوانی مستقیم همه ۷۳ ابزار MCP با قابلیت اجرای زنده (Try it out).
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:border-cyan-400"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>openapi.json</span>
          </a>
          <a
            href="/api/swagger"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:border-indigo-400"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>صفحه Swagger</span>
          </a>
          <button
            type="button"
            onClick={handleDownloadSpec}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>دانلود JSON</span>
          </button>
        </div>
      </div>

      {/* Tag Filters + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {(Object.keys(TAG_LABELS) as TagFilter[]).map(tag => (
            <button
              key={tag}
              type="button"
              onClick={() => setTagFilter(tag)}
              className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                tagFilter === tag
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-400 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200'
                  : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {TAG_LABELS[tag]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="جستجو در مسیر یا توضیح API..."
            className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Accordion Endpoints List */}
      <div className="space-y-2 max-h-[680px] overflow-y-auto pl-1">
        {filtered.map(ep => {
          const isOpen = openId === ep.id;
          const queryParams = (ep.parameters || []).filter(p => p.in === 'query');
          const res = results[ep.id];
          const bodyVal =
            bodyDrafts[ep.id] !== undefined
              ? bodyDrafts[ep.id]
              : JSON.stringify(ep.sampleBody ?? {}, null, 2);

          return (
            <div
              key={ep.id}
              data-testid={`swagger-ep-${ep.id}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : ep.id)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-right hover:bg-slate-50 dark:hover:bg-slate-900/70 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 w-14 text-center ${METHOD_BADGE_CLASSES[ep.method]}`}
                  >
                    {ep.method}
                  </span>
                  <code
                    dir="ltr"
                    className="font-mono text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate"
                  >
                    {ep.path}
                  </code>
                  <span className="hidden md:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    — {ep.summary}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9.5px] font-semibold text-slate-600 dark:text-slate-400">
                    {ep.tag}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080d1a] p-3 space-y-3">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{ep.summary}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                      {ep.description}
                    </p>
                  </div>

                  {/* Parameters Table */}
                  {ep.parameters && ep.parameters.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        پارامترها (Parameters)
                      </div>
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                        <table className="w-full text-[11px] text-right">
                          <thead className="bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400">
                            <tr>
                              <th className="px-2.5 py-1.5 font-semibold">نام</th>
                              <th className="px-2.5 py-1.5 font-semibold">محل</th>
                              <th className="px-2.5 py-1.5 font-semibold">نوع</th>
                              <th className="px-2.5 py-1.5 font-semibold">توضیح</th>
                              {queryParams.length > 0 && <th className="px-2.5 py-1.5 font-semibold">مقدار تست</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {ep.parameters.map(p => (
                              <tr key={`${ep.id}-${p.name}`}>
                                <td className="px-2.5 py-1.5 font-mono text-cyan-700 dark:text-cyan-300" dir="ltr">
                                  {p.name}
                                  {p.required ? <span className="text-rose-500"> *</span> : null}
                                </td>
                                <td className="px-2.5 py-1.5 font-mono text-slate-500">{p.in}</td>
                                <td className="px-2.5 py-1.5 font-mono text-indigo-700 dark:text-indigo-300">{p.type}</td>
                                <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-400">{p.description}</td>
                                {queryParams.length > 0 && (
                                  <td className="px-2.5 py-1.5">
                                    {p.in === 'query' && (
                                      <input
                                        dir="ltr"
                                        type="text"
                                        value={
                                          queryValues[ep.id]?.[p.name] ??
                                          (p.example !== undefined ? String(p.example) : '')
                                        }
                                        onChange={e =>
                                          setQueryValues(prev => ({
                                            ...prev,
                                            [ep.id]: { ...(prev[ep.id] || {}), [p.name]: e.target.value }
                                          }))
                                        }
                                        className="w-28 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[10.5px] text-slate-900 dark:text-slate-100"
                                      />
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Request Body Editor */}
                  {ep.method === 'POST' && ep.sampleBody && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          بدنه درخواست JSON (Request Body)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBodyDrafts(prev => ({
                              ...prev,
                              [ep.id]: JSON.stringify(ep.sampleBody ?? {}, null, 2)
                            }))
                          }
                          className="text-[10px] px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                        >
                          بازنشانی نمونه
                        </button>
                      </div>
                      <textarea
                        dir="ltr"
                        rows={5}
                        value={bodyVal}
                        onChange={e => setBodyDrafts(prev => ({ ...prev, [ep.id]: e.target.value }))}
                        className="w-full rounded-lg bg-white dark:bg-[#060b16] border border-slate-300 dark:border-slate-800 p-2 font-mono text-[11px] text-slate-900 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  {/* Actions + cURL */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={runningId === ep.id}
                        onClick={() => handleTryItOut(ep)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-bold"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{runningId === ep.id ? 'در حال ارسال...' : 'اجرا (Try it out)'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(`curl-${ep.id}`, buildCurlSnippet(ep))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {copiedKey === `curl-${ep.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === `curl-${ep.id}` ? 'cURL کپی شد' : 'کپی cURL'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                      {Object.entries(ep.responses).map(([code, desc]) => (
                        <span
                          key={code}
                          title={desc}
                          className={`px-1.5 py-0.5 rounded font-mono font-bold ${
                            code.startsWith('2')
                              ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {code}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Complete Sample Request & Response JSON */}
                  {(() => {
                    const sampleReqJson = JSON.stringify(
                      ep.method === 'POST'
                        ? ep.sampleBody ?? {}
                        : {
                            method: ep.method,
                            url: buildRequestUrl(ep),
                            headers: ep.parameters?.some(p => p.in === 'header')
                              ? { 'Mcp-Session-Id': '<SESSION_ID>' }
                              : {}
                          },
                      null,
                      2
                    );
                    const sampleResJson = JSON.stringify(
                      buildSwaggerSampleResponse(
                        ep.method,
                        ep.path,
                        MCP_TOOLS_CATALOG,
                        MCP_RESOURCES_CATALOG,
                        MCP_PROMPTS_SKILLS_CATALOG
                      ),
                      null,
                      2
                    );
                    return (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 pt-1">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="font-bold text-cyan-800 dark:text-cyan-300">
                              نمونه درخواست (Request JSON)
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(`req-${ep.id}`, sampleReqJson)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[9.5px] text-slate-600 dark:text-slate-300"
                            >
                              {copiedKey === `req-${ep.id}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === `req-${ep.id}` ? 'کپی شد' : 'کپی'}</span>
                            </button>
                          </div>
                          <pre
                            dir="ltr"
                            className="max-h-44 overflow-auto rounded-lg bg-white dark:bg-[#060b16] border border-slate-200 dark:border-slate-800 p-2 font-mono text-[10px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                          >
                            {sampleReqJson}
                          </pre>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300">
                              نمونه پاسخ (Response JSON)
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(`res-${ep.id}`, sampleResJson)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[9.5px] text-slate-600 dark:text-slate-300"
                            >
                              {copiedKey === `res-${ep.id}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === `res-${ep.id}` ? 'کپی شد' : 'کپی'}</span>
                            </button>
                          </div>
                          <pre
                            dir="ltr"
                            className="max-h-44 overflow-auto rounded-lg bg-white dark:bg-[#060b16] border border-slate-200 dark:border-slate-800 p-2 font-mono text-[10px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                          >
                            {sampleResJson}
                          </pre>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Live Response Output */}
                  {res && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[10.5px] font-mono">
                        {res.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        )}
                        <span className={res.ok ? 'text-emerald-700 dark:text-emerald-300 font-bold' : 'text-rose-700 dark:text-rose-300 font-bold'}>
                          HTTP {res.status || 'ERR'}
                        </span>
                        <span className="text-slate-500">{res.latencyMs} ms</span>
                      </div>
                      <pre
                        dir="ltr"
                        className="max-h-56 overflow-auto rounded-lg bg-white dark:bg-[#060b16] border border-slate-200 dark:border-slate-800 p-2.5 font-mono text-[10.5px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                      >
                        {res.bodyText}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Batch MCP Endpoint Validation Runner & Network Stability Report Panel.
 * Runs live HTTP checks against MCP REST & Swagger endpoints with configurable
 * scope, concurrency, and repeat rounds, calculating Avg/Min/Max/P95 latency,
 * jitter (std dev), success rate, and a 0-100 stability score.
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Gauge,
  Play,
  Search,
  Square,
  X,
  XCircle,
  AlertTriangle
} from 'lucide-react';
import { MCP_PROMPTS_SKILLS_CATALOG, MCP_RESOURCES_CATALOG, MCP_TOOLS_CATALOG } from '../mcp/catalog';
import { buildSwaggerEndpointCatalog, SwaggerEndpointDoc } from '../mcp/openapi';

type BatchScope = 'FAST_CORE' | 'ALL_TOOLS' | 'ALL_SWAGGER';
type ResultFilter = 'ALL' | 'OK' | 'FAILED' | 'SLOW';

interface BatchTestRecord {
  id: string;
  endpointId: string;
  round: number;
  method: SwaggerEndpointDoc['method'];
  path: string;
  summary: string;
  tag: string;
  ok: boolean;
  status: number;
  latencyMs: number;
  error?: string;
  responsePreview: string;
}

const FAST_CORE_IDS = new Set<string>([
  'get-health',
  'get-openapi',
  'get-mcp-manifest',
  'get-mcp-resources',
  'get-mcp-prompts',
  'post-mcp-resources-read',
  'tool-market_list_presets',
  'tool-tolerance_check_wave2_retracement',
  'tool-tolerance_check_wave3_not_shortest',
  'tool-tolerance_check_wave4_overlap',
  'tool-triangle_market_indecision_eval',
  'tool-triangle_largest_wave_classify',
  'tool-triangle_trendline_credibility',
  'tool-triangle_wave5_ending_eval',
  'tool-complex_credibility_eval',
  'tool-complex_market_end_restriction',
  'tool-audit_snapshot_build',
  'tool-audit_snapshots_compare',
  'tool-invalidation_alert_evaluate',
  'tool-audit_smart_autofix_plan'
]);

function computeStabilityStats(records: BatchTestRecord[]) {
  if (records.length === 0) {
    return {
      total: 0,
      passed: 0,
      failed: 0,
      successRate: 0,
      avgMs: 0,
      minMs: 0,
      maxMs: 0,
      p95Ms: 0,
      jitterMs: 0,
      stabilityScore: 0,
      rating: 'نامشخص' as const
    };
  }

  const total = records.length;
  const passed = records.filter(r => r.ok).length;
  const failed = total - passed;
  const successRate = (passed / total) * 100;

  const latencies = records.map(r => r.latencyMs).sort((a, b) => a - b);
  const sum = latencies.reduce((acc, v) => acc + v, 0);
  const avgMs = sum / total;
  const minMs = latencies[0];
  const maxMs = latencies[latencies.length - 1];
  const p95Idx = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95));
  const p95Ms = latencies[p95Idx];

  const variance = latencies.reduce((acc, v) => acc + Math.pow(v - avgMs, 2), 0) / total;
  const jitterMs = Math.sqrt(variance);

  // Stability score combines reliability (70%), latency consistency (20%), and speed (10%)
  const reliabilityPart = (successRate / 100) * 70;
  const jitterPenalty = avgMs > 0 ? Math.min(1, jitterMs / Math.max(avgMs * 1.5, 120)) : 0;
  const consistencyPart = (1 - jitterPenalty) * 20;
  const speedPart = Math.max(0, 10 - Math.max(0, avgMs - 150) / 100);
  const stabilityScore = Math.round(Math.max(0, Math.min(100, reliabilityPart + consistencyPart + speedPart)));

  const rating =
    stabilityScore >= 85
      ? ('پایدار (Stable)' as const)
      : stabilityScore >= 65
      ? ('متوسط (Moderate)' as const)
      : ('ناپایدار (Unstable)' as const);

  return {
    total,
    passed,
    failed,
    successRate: Math.round(successRate * 10) / 10,
    avgMs: Math.round(avgMs),
    minMs: Math.round(minMs),
    maxMs: Math.round(maxMs),
    p95Ms: Math.round(p95Ms),
    jitterMs: Math.round(jitterMs),
    stabilityScore,
    rating
  };
}

function buildRequestUrl(ep: SwaggerEndpointDoc): string {
  const qParams = (ep.parameters || []).filter(p => p.in === 'query');
  if (qParams.length === 0) return ep.path;
  const search = new URLSearchParams();
  qParams.forEach(p => {
    if (p.example !== undefined) search.set(p.name, String(p.example));
  });
  const qs = search.toString();
  return qs ? `${ep.path}?${qs}` : ep.path;
}

export const McpBatchValidatorPanel: React.FC = () => {
  const allSwagger = useMemo(() => buildSwaggerEndpointCatalog(), []);
  const [scope, setScope] = useState<BatchScope>('FAST_CORE');
  const [concurrency, setConcurrency] = useState<number>(4);
  const [rounds, setRounds] = useState<number>(1);
  const [isRunning, setIsRunning] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [totalPlanned, setTotalPlanned] = useState(0);
  const [records, setRecords] = useState<BatchTestRecord[]>([]);
  const [resultFilter, setResultFilter] = useState<ResultFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [methodFilter, setMethodFilter] = useState<'ALL' | 'GET' | 'POST'>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [latencyFilter, setLatencyFilter] = useState<'ALL' | 'FAST' | 'MEDIUM' | 'SLOW'>('ALL');
  const [roundFilter, setRoundFilter] = useState<'ALL' | number>('ALL');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const selectedEndpoints = useMemo(() => {
    // Skip SSE / DELETE / streamable GET endpoints that require stateful session headers
    const testable = allSwagger.filter(ep => ep.method !== 'DELETE' && !(ep.path === '/mcp' && ep.method === 'GET'));
    if (scope === 'FAST_CORE') {
      return testable.filter(ep => FAST_CORE_IDS.has(ep.id));
    }
    if (scope === 'ALL_TOOLS') {
      return testable.filter(ep => ep.path.startsWith('/api/mcp/tools/'));
    }
    return testable.filter(ep => ep.path !== '/mcp');
  }, [allSwagger, scope]);

  const stats = useMemo(() => computeStabilityStats(records), [records]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) set.add(r.tag);
    return Array.from(set);
  }, [records]);

  const availableRounds = useMemo(() => {
    const set = new Set<number>();
    for (const r of records) set.add(r.round);
    return Array.from(set).sort((a, b) => a - b);
  }, [records]);

  const hasAdvancedFilters =
    searchQuery.trim().length > 0 ||
    methodFilter !== 'ALL' ||
    tagFilter !== 'ALL' ||
    latencyFilter !== 'ALL' ||
    roundFilter !== 'ALL' ||
    resultFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setMethodFilter('ALL');
    setTagFilter('ALL');
    setLatencyFilter('ALL');
    setRoundFilter('ALL');
    setResultFilter('ALL');
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter(r => {
      if (resultFilter === 'OK' && !r.ok) return false;
      if (resultFilter === 'FAILED' && r.ok) return false;
      if (resultFilter === 'SLOW' && r.latencyMs < 500) return false;
      if (methodFilter !== 'ALL' && r.method !== methodFilter) return false;
      if (tagFilter !== 'ALL' && r.tag !== tagFilter) return false;
      if (roundFilter !== 'ALL' && r.round !== roundFilter) return false;
      if (latencyFilter === 'FAST' && r.latencyMs >= 100) return false;
      if (latencyFilter === 'MEDIUM' && (r.latencyMs < 100 || r.latencyMs >= 500)) return false;
      if (latencyFilter === 'SLOW' && r.latencyMs < 500) return false;
      if (q) {
        const hay = `${r.path} ${r.summary} ${r.tag} ${r.method} ${r.status} ${r.error ?? ''} ${r.responsePreview}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, resultFilter, searchQuery, methodFilter, tagFilter, latencyFilter, roundFilter]);

  const activeRecord = useMemo(
    () => records.find(r => r.id === selectedRecordId) || null,
    [records, selectedRecordId]
  );

  const runBatch = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const jobs: Array<{ ep: SwaggerEndpointDoc; round: number }> = [];
    for (let r = 1; r <= rounds; r++) {
      for (const ep of selectedEndpoints) {
        jobs.push({ ep, round: r });
      }
    }

    setIsRunning(true);
    setRecords([]);
    setSelectedRecordId(null);
    setCompletedCount(0);
    setTotalPlanned(jobs.length);

    let cursor = 0;
    const worker = async () => {
      while (cursor < jobs.length && !controller.signal.aborted) {
        const jobIdx = cursor++;
        const { ep, round } = jobs[jobIdx];
        const url = buildRequestUrl(ep);
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        let rec: BatchTestRecord;

        try {
          const init: RequestInit = { method: ep.method, signal: controller.signal };
          if (ep.method === 'POST') {
            init.headers = { 'Content-Type': 'application/json' };
            init.body = JSON.stringify(ep.sampleBody ?? {});
          }
          const res = await fetch(url, init);
          const rawText = await res.text();
          let pretty = rawText;
          try {
            pretty = JSON.stringify(JSON.parse(rawText), null, 2);
          } catch {
            // keep plain text
          }
          const latencyMs = Math.max(
            1,
            Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
          );
          rec = {
            id: `${ep.id}-r${round}-${jobIdx}`,
            endpointId: ep.id,
            round,
            method: ep.method,
            path: ep.path,
            summary: ep.summary,
            tag: ep.tag,
            ok: res.ok,
            status: res.status,
            latencyMs,
            error: res.ok ? undefined : `HTTP ${res.status}`,
            responsePreview: pretty.slice(0, 2000)
          };
        } catch (err) {
          const latencyMs = Math.max(
            1,
            Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
          );
          const isAbort = controller.signal.aborted;
          if (isAbort) break;
          rec = {
            id: `${ep.id}-r${round}-${jobIdx}`,
            endpointId: ep.id,
            round,
            method: ep.method,
            path: ep.path,
            summary: ep.summary,
            tag: ep.tag,
            ok: false,
            status: 0,
            latencyMs,
            error: err instanceof Error ? err.message : 'Network error',
            responsePreview: err instanceof Error ? err.message : 'خطای ارتباط با سرور'
          };
        }

        setRecords(prev => [...prev, rec]);
        setCompletedCount(prev => prev + 1);
      }
    };

    const workerCount = Math.max(1, Math.min(concurrency, jobs.length || 1));
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    setIsRunning(false);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsRunning(false);
  };

  const buildReportPayload = () => ({
    generatedAt: new Date().toISOString(),
    scope,
    concurrency,
    rounds,
    catalogCounts: {
      tools: MCP_TOOLS_CATALOG.length,
      resources: MCP_RESOURCES_CATALOG.length,
      prompts: MCP_PROMPTS_SKILLS_CATALOG.length
    },
    stability: stats,
    results: records
  });

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(buildReportPayload(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fei-mcp-stability-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = () => {
    const text = [
      `گزارش پایداری شبکه MCP (${scope})`,
      `امتیاز پایداری: ${stats.stabilityScore}/100 — ${stats.rating}`,
      `موفق: ${stats.passed}/${stats.total} (${stats.successRate}%) | خطا: ${stats.failed}`,
      `تأخیر: میانگین ${stats.avgMs}ms | کمینه ${stats.minMs}ms | بیشینه ${stats.maxMs}ms | P95: ${stats.p95Ms}ms | Jitter: ${stats.jitterMs}ms`
    ].join('\n');
    navigator.clipboard?.writeText(text);
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 1800);
  };

  const progressPct = totalPlanned > 0 ? Math.min(100, Math.round((completedCount / totalPlanned) * 100)) : 0;
  const maxChartLatency = Math.max(100, ...records.map(r => r.latencyMs));

  return (
    <div className="space-y-3" data-testid="mcp-batch-validator-panel">
      {/* Control Strip */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                اجرای دسته‌ای تست اعتبارسنجی MCP و گزارش پایداری شبکه
              </h4>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              ارسال هم‌زمان درخواست‌های واقعی به اندپوینت‌های MCP و Swagger با محاسبه میانگین تأخیر، P95، جیتر و امتیاز پایداری.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {!isRunning ? (
              <button
                type="button"
                data-testid="mcp-batch-run-btn"
                onClick={runBatch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm"
              >
                <Play className="w-3.5 h-3.5" />
                <span>شروع تست دسته‌ای ({selectedEndpoints.length * rounds})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                <Square className="w-3.5 h-3.5" />
                <span>توقف ({completedCount}/{totalPlanned})</span>
              </button>
            )}
            {records.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSummary ? 'کپی شد' : 'کپی خلاصه'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>خروجی JSON</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Scope & Config Options */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-[11px]">
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5">
            {([
              ['FAST_CORE', 'تست سریع کلیدی (۲۰)'],
              ['ALL_TOOLS', `همه ابزارها (${MCP_TOOLS_CATALOG.length})`],
              ['ALL_SWAGGER', 'کل Swagger']
            ] as Array<[BatchScope, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                disabled={isRunning}
                onClick={() => setScope(id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  scope === id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
            <span>هم‌زمانی:</span>
            <select
              value={concurrency}
              disabled={isRunning}
              onChange={e => setConcurrency(Number(e.target.value))}
              className="bg-transparent font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
            >
              {[1, 2, 4, 6].map(n => (
                <option key={n} value={n} className="bg-white dark:bg-slate-900">
                  {n}x
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
            <span>تکرار (سنجش جیتر):</span>
            <select
              value={rounds}
              disabled={isRunning}
              onChange={e => setRounds(Number(e.target.value))}
              className="bg-transparent font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
            >
              {[1, 2, 3].map(n => (
                <option key={n} value={n} className="bg-white dark:bg-slate-900">
                  {n} دور
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Progress Bar */}
        {(isRunning || totalPlanned > 0) && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-500">
              <span>{isRunning ? 'در حال اجرای تست‌ها...' : 'اجرا تکمیل شد'}</span>
              <span>
                {completedCount}/{totalPlanned} ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Network Stability KPI Strip */}
      {records.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2" data-testid="mcp-stability-report">
          <div className="rounded-xl p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 text-[10px] text-slate-500">
              <Gauge className="w-3.5 h-3.5 text-emerald-500" />
              <span>امتیاز پایداری</span>
            </div>
            <div
              className={`text-lg font-black font-mono mt-0.5 ${
                stats.stabilityScore >= 85
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : stats.stabilityScore >= 65
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {stats.stabilityScore}
              <span className="text-[10px] font-normal text-slate-400">/100</span>
            </div>
            <div className="text-[9.5px] text-slate-500 truncate">{stats.rating}</div>
          </div>

          <div className="rounded-xl p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">نرخ موفقیت</div>
            <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-0.5">
              {stats.successRate}%
            </div>
            <div className="text-[9.5px] text-emerald-600 dark:text-emerald-400 font-mono">
              {stats.passed} موفق / {stats.failed} خطا
            </div>
          </div>

          <div className="rounded-xl p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">میانگین تأخیر</div>
            <div className="text-lg font-black font-mono text-cyan-700 dark:text-cyan-300 mt-0.5">
              {stats.avgMs} <span className="text-[10px]">ms</span>
            </div>
            <div className="text-[9.5px] text-slate-500 font-mono">
              کمینه {stats.minMs}ms
            </div>
          </div>

          <div className="rounded-xl p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">صدک ۹۵ (P95)</div>
            <div className="text-lg font-black font-mono text-indigo-700 dark:text-indigo-300 mt-0.5">
              {stats.p95Ms} <span className="text-[10px]">ms</span>
            </div>
            <div className="text-[9.5px] text-slate-500 font-mono">
              بیشینه {stats.maxMs}ms
            </div>
          </div>

          <div className="rounded-xl p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">جیتر (Jitter)</div>
            <div className="text-lg font-black font-mono text-slate-800 dark:text-slate-200 mt-0.5">
              ±{stats.jitterMs} <span className="text-[10px]">ms</span>
            </div>
            <div className="text-[9.5px] text-slate-500">انحراف معیار تأخیر</div>
          </div>

          <div className="rounded-xl p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">کل درخواست‌ها</div>
            <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-0.5">
              {stats.total}
            </div>
            <div className="text-[9.5px] text-slate-500">{rounds} دور × هم‌زمانی {concurrency}x</div>
          </div>
        </div>
      )}

      {/* Latency Distribution Chart */}
      {records.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              نمودار توزیع تأخیر اندپوینت‌ها (ms)
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              سبز: موفق · قرمز: خطا · نارنجی: ≥500ms
            </span>
          </div>
          <svg viewBox={`0 0 ${Math.max(records.length * 10, 120)} 64`} className="w-full h-16 overflow-visible">
            {records.slice(0, 120).map((r, i) => {
              const barH = Math.max(4, Math.round((r.latencyMs / maxChartLatency) * 56));
              const fill = !r.ok ? '#e11d48' : r.latencyMs >= 500 ? '#f59e0b' : '#10b981';
              return (
                <rect
                  key={r.id}
                  x={i * 10 + 1}
                  y={60 - barH}
                  width={7}
                  height={barH}
                  rx={1.5}
                  fill={fill}
                  className="cursor-pointer opacity-85 hover:opacity-100"
                  onClick={() => setSelectedRecordId(r.id)}
                >
                  <title>{`${r.method} ${r.path} — ${r.latencyMs}ms (${r.ok ? 'OK' : r.error})`}</title>
                </rect>
              );
            })}
          </svg>
        </div>
      )}

      {/* Filterable Results Table */}
      {records.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1 text-[10.5px] flex-wrap">
                {([
                  ['ALL', `همه (${records.length})`],
                  ['OK', `موفق (${stats.passed})`],
                  ['FAILED', `خطا (${stats.failed})`],
                  ['SLOW', `کند ≥500ms (${records.filter(r => r.latencyMs >= 500).length})`]
                ] as Array<[ResultFilter, string]>).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setResultFilter(id)}
                    className={`px-2 py-0.5 rounded-md font-semibold ${
                      resultFilter === id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                  نمایش {filteredRecords.length} از {records.length}
                </span>
                {hasAdvancedFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold"
                  >
                    <X className="w-3 h-3" />
                    <span>حذف فیلترها</span>
                  </button>
                )}
              </div>
            </div>

            {/* Instant Search + Advanced Filter Controls */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]" data-testid="mcp-batch-advanced-filters">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="mcp-batch-search-input"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="جستجوی لحظه‌ای در مسیر، عنوان، خطا یا پاسخ JSON..."
                  className="w-full pr-8 pl-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <select
                value={methodFilter}
                onChange={e => setMethodFilter(e.target.value as 'ALL' | 'GET' | 'POST')}
                aria-label="فیلتر متد HTTP"
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">همه متدها</option>
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>

              <select
                value={tagFilter}
                onChange={e => setTagFilter(e.target.value)}
                aria-label="فیلتر دسته"
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500 max-w-[160px]"
              >
                <option value="ALL">همه دسته‌ها</option>
                {availableTags.map(tag => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>

              <select
                value={latencyFilter}
                onChange={e => setLatencyFilter(e.target.value as 'ALL' | 'FAST' | 'MEDIUM' | 'SLOW')}
                aria-label="فیلتر تأخیر"
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">همه تأخیرها</option>
                <option value="FAST">سریع (&lt;100ms)</option>
                <option value="MEDIUM">متوسط (100–499ms)</option>
                <option value="SLOW">کند (≥500ms)</option>
              </select>

              {availableRounds.length > 1 && (
                <select
                  value={roundFilter === 'ALL' ? 'ALL' : String(roundFilter)}
                  onChange={e => setRoundFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                  aria-label="فیلتر دور اجرا"
                  className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">همه دورها</option>
                  {availableRounds.map(r => (
                    <option key={r} value={r}>
                      دور #{r}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-[11px] text-right">
              <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 sticky top-0">
                <tr>
                  <th className="px-2.5 py-1.5 font-semibold">وضعیت</th>
                  <th className="px-2.5 py-1.5 font-semibold">متد</th>
                  <th className="px-2.5 py-1.5 font-semibold">مسیر Endpoint</th>
                  <th className="px-2.5 py-1.5 font-semibold">دور</th>
                  <th className="px-2.5 py-1.5 font-semibold">تأخیر</th>
                  <th className="px-2.5 py-1.5 font-semibold">نتیجه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRecords.map(r => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedRecordId(selectedRecordId === r.id ? null : r.id)}
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/70 ${
                      selectedRecordId === r.id ? 'bg-emerald-50/60 dark:bg-emerald-950/30' : ''
                    }`}
                  >
                    <td className="px-2.5 py-1.5">
                      {r.ok ? (
                        r.latencyMs >= 500 ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        )
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 font-mono font-bold text-[10px]">{r.method}</td>
                    <td dir="ltr" className="px-2.5 py-1.5 font-mono text-left text-slate-800 dark:text-slate-200 truncate max-w-[260px]">
                      {r.path}
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-slate-500">#{r.round}</td>
                    <td className="px-2.5 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                      {r.latencyMs} ms
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[10px]">
                      {r.ok ? (
                        <span className="text-emerald-700 dark:text-emerald-300">HTTP {r.status}</span>
                      ) : (
                        <span className="text-rose-700 dark:text-rose-300">{r.error || 'ERR'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeRecord && (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060b16] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span dir="ltr" className="font-mono font-bold text-slate-900 dark:text-white">
                  {activeRecord.method} {activeRecord.path} — HTTP {activeRecord.status || 'ERR'} ({activeRecord.latencyMs} ms)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRecordId(null)}
                  className="text-[10px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  بستن
                </button>
              </div>
              <pre
                dir="ltr"
                className="max-h-48 overflow-auto rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2 font-mono text-[10.5px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
              >
                {activeRecord.responsePreview}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

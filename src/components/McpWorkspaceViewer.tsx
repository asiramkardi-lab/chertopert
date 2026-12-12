/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Interactive In-App Model Context Protocol (MCP) Inspector & Runner
 * Browses and executes real FEI MCP Tools (72), Resources (18), Prompts/Skills (18),
 * and Client Transport Configs via `/api/mcp/manifest` & `/api/mcp/execute`.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  buildMcpClientConfigs,
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_PROTOCOL_META,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG,
  McpDomainId,
  McpGranularity,
  McpPromptSkillCatalogItem,
  McpResourceCatalogItem,
  McpToolCatalogItem
} from '../mcp/catalog';
import {
  Activity,
  BookOpen,
  Braces,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  FileCode2,
  Layers,
  Play,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Terminal,
  Wrench,
  XCircle
} from 'lucide-react';
import { buildToolParameterSummary } from '../mcp/openapi';
import {
  buildMcpPromptSampleEnvelope,
  buildMcpResourceSampleEnvelope,
  buildMcpToolSampleEnvelope
} from '../mcp/samplePayloads';
import { McpSwaggerExplorer } from './McpSwaggerExplorer';
import { McpDocsReference } from './McpDocsReference';
import { McpBatchValidatorPanel } from './McpBatchValidatorPanel';

type InspectorKind = 'TOOLS' | 'RESOURCES' | 'PROMPTS' | 'SWAGGER' | 'BATCH_TEST' | 'DOCS' | 'CONFIG';

interface ExecutionResultState {
  ok: boolean;
  kind: 'tool' | 'resource' | 'prompt';
  target: string;
  latencyMs: number;
  statusCode: number;
  payload: unknown;
  error?: string;
}

const DOMAIN_LABELS: Record<McpDomainId | 'ALL', string> = {
  ALL: 'همه دامنه‌ها',
  MARKET_DATA: 'داده‌های بازار',
  INDICATORS_PIVOTS: 'اندیکاتور و پیوت',
  RULES_TOLERANCE: 'قوانین و ممیزی',
  PATTERN_ENGINES: 'موتور الگوها',
  PROJECTIONS_GEOMETRY: 'اهداف و هندسه',
  FRACTAL_WORKSPACE: 'درخت فرکتالی و فضا',
  E2E_WORKFLOWS: 'جریان‌های سرتاسری'
};

const GRANULARITY_LABELS: Record<McpGranularity | 'ALL', string> = {
  ALL: 'همه سطوح',
  GRANULAR: 'جزءبه‌جزء (Granular)',
  COMPOSITE: 'ترکیبی (Composite)',
  END_TO_END: 'سرتاسری (E2E)'
};

const PROMPT_CATEGORY_LABELS: Record<McpPromptSkillCatalogItem['category'] | 'ALL', string> = {
  ALL: 'همه مهارت‌ها',
  WIZARD_STEP: 'گام‌های ویزارد (۱→۲→۳)',
  SEPARATE_AUDIT: 'ممیزی مستقل',
  PATTERN_SKILL: 'متخصص الگوها',
  PROJECTION_SKILL: 'تارگت و معامله',
  MULTI_TF: 'چندتایم‌فریمی و بورس'
};

export const McpWorkspaceViewer: React.FC = () => {
  const [section, setSection] = useState<InspectorKind>('TOOLS');
  const [searchQuery, setSearchQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<McpDomainId | 'ALL'>('ALL');
  const [granularityFilter, setGranularityFilter] = useState<McpGranularity | 'ALL'>('ALL');
  const [promptCatFilter, setPromptCatFilter] = useState<
    McpPromptSkillCatalogItem['category'] | 'ALL'
  >('ALL');

  const [toolsCatalog, setToolsCatalog] = useState<readonly McpToolCatalogItem[]>(MCP_TOOLS_CATALOG);
  const [resourcesCatalog, setResourcesCatalog] =
    useState<readonly McpResourceCatalogItem[]>(MCP_RESOURCES_CATALOG);
  const [promptsCatalog, setPromptsCatalog] =
    useState<readonly McpPromptSkillCatalogItem[]>(MCP_PROMPTS_SKILLS_CATALOG);
  const [protocolMeta, setProtocolMeta] = useState(MCP_PROTOCOL_META);
  const [manifestSynced, setManifestSynced] = useState<'IDLE' | 'LIVE' | 'OFFLINE'>('IDLE');

  const [selectedToolName, setSelectedToolName] = useState<string>(MCP_TOOLS_CATALOG[0]?.name || '');
  const [selectedResourceName, setSelectedResourceName] = useState<string>(
    MCP_RESOURCES_CATALOG[0]?.name || ''
  );
  const [selectedPromptName, setSelectedPromptName] = useState<string>(
    MCP_PROMPTS_SKILLS_CATALOG[0]?.name || ''
  );

  const [toolArgsJson, setToolArgsJson] = useState<string>(
    JSON.stringify(MCP_TOOLS_CATALOG[0]?.sampleInput ?? {}, null, 2)
  );
  const [resourceUriInput, setResourceUriInput] = useState<string>(
    MCP_RESOURCES_CATALOG[0]?.uri || 'fei://registry/manifest'
  );
  const [promptArgsJson, setPromptArgsJson] = useState<string>(
    JSON.stringify(MCP_PROMPTS_SKILLS_CATALOG[0]?.sampleArgs ?? {}, null, 2)
  );

  const [isRunning, setIsRunning] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [execResult, setExecResult] = useState<ExecutionResultState | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:3000';

  const clientConfigs = useMemo(() => buildMcpClientConfigs(origin), [origin]);

  // Sync live manifest from Express `/api/mcp/manifest` if available
  useEffect(() => {
    let active = true;
    fetch('/api/mcp/manifest')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (!active || !data?.ok) return;
        if (Array.isArray(data.tools) && data.tools.length > 0) {
          setToolsCatalog(data.tools);
        }
        if (Array.isArray(data.resources) && data.resources.length > 0) {
          setResourcesCatalog(data.resources);
        }
        if (Array.isArray(data.promptsAndSkills) && data.promptsAndSkills.length > 0) {
          setPromptsCatalog(data.promptsAndSkills);
        }
        if (data.meta) {
          setProtocolMeta(data.meta);
        }
        setManifestSynced('LIVE');
      })
      .catch(() => {
        if (active) setManifestSynced('OFFLINE');
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey(prev => (prev === key ? null : prev));
    }, 1800);
  };

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return toolsCatalog.filter(t => {
      if (domainFilter !== 'ALL' && t.domain !== domainFilter) return false;
      if (granularityFilter !== 'ALL' && t.granularity !== granularityFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.engineSource.toLowerCase().includes(q)
      );
    });
  }, [toolsCatalog, domainFilter, granularityFilter, searchQuery]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return resourcesCatalog;
    return resourcesCatalog.filter(
      r =>
        r.name.toLowerCase().includes(q) ||
        r.uri.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [resourcesCatalog, searchQuery]);

  const filteredPrompts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return promptsCatalog.filter(p => {
      if (promptCatFilter !== 'ALL' && p.category !== promptCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [promptsCatalog, promptCatFilter, searchQuery]);

  const activeTool = useMemo(
    () => toolsCatalog.find(t => t.name === selectedToolName) || filteredTools[0] || null,
    [toolsCatalog, selectedToolName, filteredTools]
  );

  const activeResource = useMemo(
    () =>
      resourcesCatalog.find(r => r.name === selectedResourceName) || filteredResources[0] || null,
    [resourcesCatalog, selectedResourceName, filteredResources]
  );

  const activePrompt = useMemo(
    () => promptsCatalog.find(p => p.name === selectedPromptName) || filteredPrompts[0] || null,
    [promptsCatalog, selectedPromptName, filteredPrompts]
  );

  const selectTool = (tool: McpToolCatalogItem) => {
    setSelectedToolName(tool.name);
    setToolArgsJson(JSON.stringify(tool.sampleInput ?? {}, null, 2));
    setExecError(null);
  };

  const selectResource = (resItem: McpResourceCatalogItem) => {
    setSelectedResourceName(resItem.name);
    if (resItem.uri.includes('{sessionId}')) {
      setResourceUriInput('fei://docs/sessions/09');
    } else if (resItem.uri.includes('{skillId}')) {
      setResourceUriInput('fei://skills/skill_full_top_down_analysis');
    } else {
      setResourceUriInput(resItem.uri);
    }
    setExecError(null);
  };

  const selectPrompt = (prompt: McpPromptSkillCatalogItem) => {
    setSelectedPromptName(prompt.name);
    setPromptArgsJson(JSON.stringify(prompt.sampleArgs ?? {}, null, 2));
    setExecError(null);
  };

  const invokeMcp = async (
    kind: 'tool' | 'resource' | 'prompt',
    targetName: string,
    rawJson?: string
  ) => {
    setExecError(null);
    let parsedArgs: Record<string, unknown> | undefined;

    if (kind !== 'resource' && rawJson !== undefined) {
      const trimmed = rawJson.trim();
      if (trimmed.length > 0) {
        try {
          const parsed = JSON.parse(trimmed);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            setExecError('ورودی JSON باید یک آبجکت معتبر ({ ... }) باشد.');
            return;
          }
          parsedArgs = parsed as Record<string, unknown>;
        } catch (err) {
          setExecError(
            `خطای سینتکس JSON: ${err instanceof Error ? err.message : 'ساختار نامعتبر'}`
          );
          return;
        }
      }
    }

    setIsRunning(true);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const res = await fetch('/api/mcp/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          name: targetName,
          args: parsedArgs
        })
      });
      const data = await res.json();
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const latencyMs = Math.max(1, Math.round(t1 - t0));

      if (!res.ok || !data?.ok) {
        setExecResult({
          ok: false,
          kind,
          target: targetName,
          latencyMs,
          statusCode: res.status,
          payload: data,
          error: data?.error || `خطا در اجرای ${targetName}`
        });
      } else {
        setExecResult({
          ok: true,
          kind,
          target: targetName,
          latencyMs,
          statusCode: res.status,
          payload: data.result
        });
      }
    } catch (err) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      setExecResult({
        ok: false,
        kind,
        target: targetName,
        latencyMs: Math.max(1, Math.round(t1 - t0)),
        statusCode: 0,
        payload: null,
        error: err instanceof Error ? err.message : 'عدم دسترسی به سرور /api/mcp/execute'
      });
    } finally {
      setIsRunning(false);
    }
  };

  const formattedExecOutput = useMemo(() => {
    if (!execResult) return '';
    try {
      return JSON.stringify(execResult.payload, null, 2);
    } catch {
      return String(execResult.payload);
    }
  }, [execResult]);

  return (
    <div dir="rtl" className="space-y-3 text-right" data-testid="mcp-workspace-viewer">
      {/* Header Summary Strip */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-300 dark:border-cyan-500/40 flex items-center justify-center shrink-0">
              <Server className="w-4 h-4 text-cyan-700 dark:text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {protocolMeta.serverTitle}
                </h3>
                <span
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-semibold"
                >
                  v{protocolMeta.version}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                    manifestSynced === 'LIVE'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {manifestSynced === 'LIVE' ? 'متصل به سرور زنده MCP' : 'کاتالوگ آفلاین آماده'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                پوشش کامل توابع، موتورها و سناریوهای تحلیلی بر اساس استاندارد{' '}
                <span dir="ltr" className="font-mono text-cyan-700 dark:text-cyan-300">
                  {protocolMeta.protocolStandard}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums shrink-0 flex-wrap">
            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
              <strong className="text-cyan-700 dark:text-cyan-300">{toolsCatalog.length}</strong> ابزار
            </span>
            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
              <strong className="text-emerald-700 dark:text-emerald-300">
                {resourcesCatalog.length}
              </strong>{' '}
              منبع
            </span>
            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
              <strong className="text-indigo-700 dark:text-indigo-300">{promptsCatalog.length}</strong>{' '}
              اسکیل
            </span>
          </div>
        </div>

        <div className="text-[10.5px] text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800/80 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
          <span>
            تضمین ترتیب مراحل ویزارد:{' '}
            <strong className="text-indigo-700 dark:text-indigo-300">
              گام ۱ (محدوده و کف مطلق) ← گام ۲ (سناریوهای کلان تایم بالا) ← گام ۳ (درخت فرکتالی تایم پایین)
            </strong>{' '}
            · پنل ممیزی و ارزیابی تغییرات به‌صورت مجزا و مستقل
          </span>
          <span dir="ltr" className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            Endpoint: {protocolMeta.endpointPath}
          </span>
        </div>
      </div>

      {/* Sub-navigation + Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1 overflow-x-auto scrollbar-none">
          <button
            type="button"
            data-testid="mcp-tab-tools"
            onClick={() => setSection('TOOLS')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'TOOLS'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>ابزارها ({toolsCatalog.length})</span>
          </button>
          <button
            type="button"
            data-testid="mcp-tab-resources"
            onClick={() => setSection('RESOURCES')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'RESOURCES'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>منابع ({resourcesCatalog.length})</span>
          </button>
          <button
            type="button"
            data-testid="mcp-tab-prompts"
            onClick={() => setSection('PROMPTS')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'PROMPTS'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>اسکیل‌ها و پرامپت‌ها ({promptsCatalog.length})</span>
          </button>
          <button
            type="button"
            data-testid="mcp-tab-swagger"
            onClick={() => setSection('SWAGGER')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'SWAGGER'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <Braces className="w-3.5 h-3.5" />
            <span>API و Swagger</span>
          </button>
          <button
            type="button"
            data-testid="mcp-tab-batch-test"
            onClick={() => setSection('BATCH_TEST')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'BATCH_TEST'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>تست دسته‌ای و پایداری</span>
          </button>
          <button
            type="button"
            data-testid="mcp-tab-docs"
            onClick={() => setSection('DOCS')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'DOCS'
                ? 'bg-cyan-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>مستندات کامل</span>
          </button>
          <button
            type="button"
            data-testid="mcp-tab-config"
            onClick={() => setSection('CONFIG')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              section === 'CONFIG'
                ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>پیکربندی کلاینت و ترنسپورت</span>
          </button>
        </div>

        {section !== 'CONFIG' && section !== 'SWAGGER' && section !== 'DOCS' && (
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="جستجو بر اساس نام ابزار یا توضیح..."
              className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>
        )}
      </div>

      {/* Filters Row for Tools & Prompts */}
      {section === 'TOOLS' && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {(Object.keys(DOMAIN_LABELS) as Array<McpDomainId | 'ALL'>).map(dom => (
              <button
                key={dom}
                type="button"
                onClick={() => setDomainFilter(dom)}
                className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                  domainFilter === dom
                    ? 'bg-cyan-50 dark:bg-cyan-500/20 border-cyan-400 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {DOMAIN_LABELS[dom]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 mr-auto">
            {(Object.keys(GRANULARITY_LABELS) as Array<McpGranularity | 'ALL'>).map(g => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularityFilter(g)}
                className={`px-2 py-1 rounded-lg border text-[10px] font-semibold whitespace-nowrap transition-colors ${
                  granularityFilter === g
                    ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-400 dark:border-indigo-500/50 text-indigo-800 dark:text-indigo-200'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {GRANULARITY_LABELS[g]}
              </button>
            ))}
          </div>
        </div>
      )}

      {section === 'PROMPTS' && (
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {(Object.keys(PROMPT_CATEGORY_LABELS) as Array<
            McpPromptSkillCatalogItem['category'] | 'ALL'
          >).map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setPromptCatFilter(cat)}
              className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                promptCatFilter === cat
                  ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-400 dark:border-indigo-500/50 text-indigo-800 dark:text-indigo-200'
                  : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {PROMPT_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      {section === 'SWAGGER' ? (
        <McpSwaggerExplorer origin={origin} />
      ) : section === 'BATCH_TEST' ? (
        <McpBatchValidatorPanel />
      ) : section === 'DOCS' ? (
        <McpDocsReference />
      ) : section === 'CONFIG' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Server className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span>اتصال Streamable HTTP (Claude Desktop / Cursor / IDE)</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy('http-cfg', JSON.stringify(clientConfigs.streamableHttp, null, 2))
                }
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10.5px] text-slate-700 dark:text-slate-200 hover:border-cyan-400"
              >
                {copiedKey === 'http-cfg' ? (
                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedKey === 'http-cfg' ? 'کپی شد' : 'کپی'}</span>
              </button>
            </div>
            <pre
              dir="ltr"
              className="rounded-lg bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto"
            >
              {JSON.stringify(clientConfigs.streamableHttp, null, 2)}
            </pre>
            <div className="text-[10.5px] text-slate-600 dark:text-slate-400 space-y-0.5">
              <div>
                مسیرهای HTTP پشتیبانی‌شده:{' '}
                <code dir="ltr" className="font-mono text-cyan-700 dark:text-cyan-300">
                  POST / GET / DELETE /mcp
                </code>
              </div>
              <div>
                مانیفست و اجرا:{' '}
                <code dir="ltr" className="font-mono text-cyan-700 dark:text-cyan-300">
                  GET /api/mcp/manifest · POST /api/mcp/execute
                </code>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Terminal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>اتصال محلی Stdio CLI ({protocolMeta.stdioEntrypoint})</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy('stdio-cfg', JSON.stringify(clientConfigs.stdioCli, null, 2))
                }
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10.5px] text-slate-700 dark:text-slate-200 hover:border-emerald-400"
              >
                {copiedKey === 'stdio-cfg' ? (
                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedKey === 'stdio-cfg' ? 'کپی شد' : 'کپی'}</span>
              </button>
            </div>
            <pre
              dir="ltr"
              className="rounded-lg bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto"
            >
              {JSON.stringify(clientConfigs.stdioCli, null, 2)}
            </pre>
            <p className="text-[10.5px] text-slate-600 dark:text-slate-400">
              اجرای مستقیم از ترمینال با دستور{' '}
              <code dir="ltr" className="font-mono text-emerald-700 dark:text-emerald-300">
                npm run mcp
              </code>{' '}
              روی پروتکل رسمی Model Context Protocol.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-[420px]">
          {/* Catalog List Column */}
          <div className="lg:col-span-5 max-h-[460px] overflow-y-auto space-y-1.5 pl-1">
            {section === 'TOOLS' &&
              (filteredTools.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-center">
                  ابزاری مطابق فیلتر یافت نشد.
                </div>
              ) : (
                filteredTools.map(tool => {
                  const isActive = activeTool?.name === tool.name;
                  return (
                    <button
                      key={tool.name}
                      type="button"
                      data-testid={`mcp-tool-item-${tool.name}`}
                      onClick={() => selectTool(tool)}
                      className={`w-full text-right rounded-xl border p-2.5 transition-colors space-y-1 ${
                        isActive
                          ? 'bg-cyan-50/80 dark:bg-cyan-950/35 border-cyan-400 dark:border-cyan-500/60 shadow-xs'
                          : 'bg-white dark:bg-slate-950/80 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          dir="ltr"
                          className="font-mono text-[11px] font-bold text-cyan-800 dark:text-cyan-300 truncate"
                        >
                          {tool.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9.5px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                          {tool.granularity}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tool.title}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                        <span>{DOMAIN_LABELS[tool.domain]}</span>
                        <span dir="ltr" className="font-mono truncate">
                          {tool.engineSource}
                        </span>
                      </div>
                    </button>
                  );
                })
              ))}

            {section === 'RESOURCES' &&
              filteredResources.map(resItem => {
                const isActive = activeResource?.name === resItem.name;
                return (
                  <button
                    key={resItem.name}
                    type="button"
                    data-testid={`mcp-resource-item-${resItem.name}`}
                    onClick={() => selectResource(resItem)}
                    className={`w-full text-right rounded-xl border p-2.5 transition-colors space-y-1 ${
                      isActive
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-500/60 shadow-xs'
                        : 'bg-white dark:bg-slate-950/80 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        dir="ltr"
                        className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300 truncate"
                      >
                        {resItem.uri}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9.5px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {resItem.isTemplate ? 'Template' : 'Static'}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {resItem.title}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {resItem.description}
                    </div>
                  </button>
                );
              })}

            {section === 'PROMPTS' &&
              filteredPrompts.map(prompt => {
                const isActive = activePrompt?.name === prompt.name;
                return (
                  <button
                    key={prompt.name}
                    type="button"
                    data-testid={`mcp-prompt-item-${prompt.name}`}
                    onClick={() => selectPrompt(prompt)}
                    className={`w-full text-right rounded-xl border p-2.5 transition-colors space-y-1 ${
                      isActive
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/35 border-indigo-400 dark:border-indigo-500/60 shadow-xs'
                        : 'bg-white dark:bg-slate-950/80 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        dir="ltr"
                        className="font-mono text-[11px] font-bold text-indigo-800 dark:text-indigo-300 truncate"
                      >
                        {prompt.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9.5px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {PROMPT_CATEGORY_LABELS[prompt.category]}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {prompt.title}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {prompt.description}
                    </div>
                  </button>
                );
              })}
          </div>

          {/* Interactive Inspector & Live Runner Column */}
          <div className="lg:col-span-7 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-3">
            {section === 'TOOLS' && activeTool && (
              <>
                <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300"
                    >
                      {activeTool.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-slate-600 dark:text-slate-400">
                      <FileCode2 className="w-3.5 h-3.5" />
                      {activeTool.engineSource}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {activeTool.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeTool.description}
                  </p>
                  {(() => {
                    const params = buildToolParameterSummary(activeTool);
                    if (params.length === 0) return null;
                    return (
                      <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                        {params.map(p => (
                          <span
                            key={p.name}
                            dir="ltr"
                            className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-700 dark:text-slate-300"
                          >
                            <strong className="text-cyan-700 dark:text-cyan-300">{p.name}</strong>: {p.type}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `tool-curl-${activeTool.name}`,
                              `curl -sS -X POST "${origin}/api/mcp/tools/${activeTool.name}" -H "Content-Type: application/json" -d '${toolArgsJson}'`
                            )
                          }
                          className="mr-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] text-slate-700 dark:text-slate-300 hover:border-cyan-400"
                        >
                          {copiedKey === `tool-curl-${activeTool.name}` ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === `tool-curl-${activeTool.name}` ? 'کپی شد' : 'کپی cURL'}</span>
                        </button>
                      </div>
                    );
                  })()}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>ورودی JSON ابزار (Arguments)</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setToolArgsJson(JSON.stringify(activeTool.sampleInput ?? {}, null, 2))
                        }
                        className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] text-slate-700 dark:text-slate-300 hover:border-cyan-400"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>نمونه پیش‌فرض</span>
                      </button>
                      <button
                        type="button"
                        data-testid="mcp-execute-tool-btn"
                        disabled={isRunning}
                        onClick={() => invokeMcp('tool', activeTool.name, toolArgsJson)}
                        className="flex items-center gap-1 px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-[11px] font-bold shadow-xs"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isRunning ? 'در حال اجرا...' : 'اجرای زنده ابزار'}</span>
                      </button>
                    </div>
                  </div>
                  <textarea
                    dir="ltr"
                    rows={7}
                    value={toolArgsJson}
                    onChange={e => setToolArgsJson(e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-[#090f1d] border border-slate-300 dark:border-slate-800 p-2.5 font-mono text-[11px] text-slate-900 dark:text-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </>
            )}

            {section === 'RESOURCES' && activeResource && (
              <>
                <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      {activeResource.uri}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {activeResource.mimeType}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {activeResource.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeResource.description}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-800 dark:text-slate-200 block">
                    نشانی دقیق منبع (Resource URI)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      dir="ltr"
                      type="text"
                      value={resourceUriInput}
                      onChange={e => setResourceUriInput(e.target.value)}
                      className="flex-1 rounded-xl bg-white dark:bg-[#090f1d] border border-slate-300 dark:border-slate-800 px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      data-testid="mcp-execute-resource-btn"
                      disabled={isRunning || !resourceUriInput.trim()}
                      onClick={() => invokeMcp('resource', resourceUriInput.trim())}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-bold shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isRunning ? 'در حال خواندن...' : 'خواندن منبع'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {section === 'PROMPTS' && activePrompt && (
              <>
                <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300"
                    >
                      {activePrompt.name}
                    </span>
                    <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {PROMPT_CATEGORY_LABELS[activePrompt.category]}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {activePrompt.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activePrompt.description}
                  </p>
                  {activePrompt.args.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activePrompt.args.map(a => (
                        <span
                          key={a.name}
                          className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] text-slate-700 dark:text-slate-300"
                        >
                          <code dir="ltr" className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                            {a.name}
                          </code>
                          {a.required ? ' *' : ''} — {a.description}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      پارامترهای اسکیل (JSON)
                    </span>
                    <button
                      type="button"
                      data-testid="mcp-execute-prompt-btn"
                      disabled={isRunning}
                      onClick={() => invokeMcp('prompt', activePrompt.name, promptArgsJson)}
                      className="flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[11px] font-bold"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isRunning ? 'در حال رندر...' : 'رندر پرامپت اسکیل'}</span>
                    </button>
                  </div>
                  <textarea
                    dir="ltr"
                    rows={4}
                    value={promptArgsJson}
                    onChange={e => setPromptArgsJson(e.target.value)}
                    className="w-full rounded-xl bg-white dark:bg-[#090f1d] border border-slate-300 dark:border-slate-800 p-2.5 font-mono text-[11px] text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </>
            )}

            {execError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{execError}</span>
              </div>
            )}

            {/* Sample Request & Response JSON-RPC 2.0 Snippets */}
            {(() => {
              const sampleEnv =
                section === 'TOOLS' && activeTool
                  ? buildMcpToolSampleEnvelope(activeTool)
                  : section === 'RESOURCES' && activeResource
                  ? buildMcpResourceSampleEnvelope(activeResource)
                  : section === 'PROMPTS' && activePrompt
                  ? buildMcpPromptSampleEnvelope(activePrompt)
                  : null;
              if (!sampleEnv) return null;
              const reqText = JSON.stringify(sampleEnv.jsonRpcRequest, null, 2);
              const resText = JSON.stringify(sampleEnv.jsonRpcResponse, null, 2);
              return (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2" data-testid="mcp-sample-json-pair">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-cyan-800 dark:text-cyan-300 flex items-center gap-1">
                        <Code2 className="w-3 h-3" />
                        <span>نمونه درخواست JSON-RPC 2.0</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('sample-req', reqText)}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[9.5px] text-slate-600 dark:text-slate-300"
                      >
                        {copiedKey === 'sample-req' ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'sample-req' ? 'کپی شد' : 'کپی'}</span>
                      </button>
                    </div>
                    <pre
                      dir="ltr"
                      className="max-h-40 overflow-auto rounded-lg bg-white dark:bg-[#070b14] border border-slate-200 dark:border-slate-800 p-2 font-mono text-[10px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                    >
                      {reqText}
                    </pre>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                        <Code2 className="w-3 h-3" />
                        <span>نمونه پاسخ JSON-RPC 2.0</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('sample-res', resText)}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[9.5px] text-slate-600 dark:text-slate-300"
                      >
                        {copiedKey === 'sample-res' ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'sample-res' ? 'کپی شد' : 'کپی'}</span>
                      </button>
                    </div>
                    <pre
                      dir="ltr"
                      className="max-h-40 overflow-auto rounded-lg bg-white dark:bg-[#070b14] border border-slate-200 dark:border-slate-800 p-2 font-mono text-[10px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                    >
                      {resText}
                    </pre>
                  </div>
                </div>
              );
            })()}

            {/* Structured Result Console */}
            <div className="flex-1 flex flex-col min-h-[180px] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-slate-500" />
                  <span>خروجی پاسخ سرور MCP</span>
                  {execResult && (
                    <>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          execResult.ok
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40'
                        }`}
                      >
                        {execResult.ok ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        <span>{execResult.ok ? 'OK' : `ERR ${execResult.statusCode}`}</span>
                      </span>
                      <span dir="ltr" className="font-mono text-[10px] text-slate-500">
                        {execResult.latencyMs} ms
                      </span>
                    </>
                  )}
                </div>

                {execResult && (
                  <button
                    type="button"
                    onClick={() => handleCopy('exec-out', formattedExecOutput)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] text-slate-700 dark:text-slate-200"
                  >
                    {copiedKey === 'exec-out' ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === 'exec-out' ? 'کپی شد' : 'کپی پاسخ'}</span>
                  </button>
                )}
              </div>

              <pre
                dir="ltr"
                data-testid="mcp-execution-output"
                className="flex-1 max-h-[260px] overflow-auto rounded-xl bg-white dark:bg-[#070b14] border border-slate-200 dark:border-slate-800 p-3 font-mono text-[11px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
              >
                {execResult
                  ? execResult.error
                    ? `// Error: ${execResult.error}\n${formattedExecOutput}`
                    : formattedExecOutput
                  : '// روی دکمه «اجرای زنده ابزار»، «خواندن منبع» یا «رندر پرامپت اسکیل» کلیک کنید تا نتیجه واقعی پروتکل MCP نمایش داده شود.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

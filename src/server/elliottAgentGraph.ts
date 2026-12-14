/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Specialist Elliott Wave ReAct + LangGraph State-Machine Agent with Langfuse-Style Span Tracing
 * Connects Google Gemini (@google/genai Function Calling) to all 73 FEI MCP Tools,
 * 18 MCP Resources, 18 MCP Skills, Real Market Data Search, and Multi-Timeframe Buy/Sell Forecaster.
 */

import { Type } from '@google/genai';
import type { Content, FunctionDeclaration, Part } from '@google/genai';
import { randomUUID } from 'node:crypto';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG
} from '../mcp/catalog.ts';
import { executeMcpAction } from '../mcp/server/bridge.ts';
import { searchMarketSymbols } from './marketProxy.ts';
import {
  runMultiTimeframeForecast,
  type MultiTimeframeForecastResult
} from './multiTfForecastEngine.ts';
import {
  DEFAULT_GEMINI_MODEL,
  formatGeminiError,
  getGeminiClient,
  resolveSafeGeminiModel,
  resolveThinkingLevel
} from './geminiClient.ts';
import type { MarketType } from '../types/elliott.ts';

export type AgentGraphNodeId =
  | 'router_node'
  | 'skill_loader_node'
  | 'react_reason_node'
  | 'mcp_tool_node'
  | 'synthesizer_node';

export interface LangfuseSpanRecord {
  spanId: string;
  node: AgentGraphNodeId;
  labelFa: string;
  status: 'OK' | 'ERROR';
  startedAt: number;
  durationMs: number;
  toolName?: string;
  inputPreview?: string;
  outputPreview?: string;
  tokens?: {
    prompt?: number;
    completion?: number;
    total?: number;
  };
}

export interface AgentToolCallRecord {
  id: string;
  name: string;
  mcpTarget?: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summaryFa: string;
}

export interface AgentChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface ElliottAgentRequest {
  message: string;
  history?: AgentChatMessageInput[];
  activeContext?: {
    assetId?: string;
    symbol?: string;
    name?: string;
    marketType?: MarketType;
    timeframe?: string;
    activePattern?: string;
    currentWave?: string;
    currentPrice?: number;
  };
  skillId?: string;
  model?: string;
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface ElliottAgentResponse {
  traceId: string;
  answer: string;
  model: string;
  thinkingLevel: string;
  activeSkillId: string;
  graphPath: AgentGraphNodeId[];
  spans: LangfuseSpanRecord[];
  toolCalls: AgentToolCallRecord[];
  forecastAttachment?: MultiTimeframeForecastResult | null;
  usageMetadata: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
  totalDurationMs: number;
}

export const AGENT_SKILL_PRESETS = [
  {
    id: 'skill_elliott_master_analyst',
    titleFa: 'تحلیلگر ارشد امواج الیوت',
    subtitleFa: 'موج‌شماری فرکتالی، سناریوهای اصلی/آلترناتیو و اجماع تایم‌فریم‌ها',
    mcpPromptName: 'skill_elliott_master_analyst'
  },
  {
    id: 'skill_tse_iran_stock_specialist',
    titleFa: 'متخصص سهام بورس تهران',
    subtitleFa: 'قواعد تعدیل قیمت، سقف ۴ درجه و حداقل تایم‌فریم ۴ ساعته',
    mcpPromptName: 'skill_tse_iran_stock_specialist'
  },
  {
    id: 'skill_risk_prz_entry_coach',
    titleFa: 'مربی ورود PRZ و مدیریت ریسک',
    subtitleFa: 'ورود دوپله‌ای، نسبت ریسک به ریوارد، حد ابطال و TMV',
    mcpPromptName: 'skill_risk_prz_entry_coach'
  },
  {
    id: 'skill_rule_auditor',
    titleFa: 'ممیز سخت‌گیرانه قوانین و کانال‌بندی',
    subtitleFa: 'قوانین سه‌گانه R1..R3، حداقل ۱.۶۱۸ موج ۳ و کانال‌بندی جلسات ۱۲ و ۱۳',
    mcpPromptName: 'workflow_audit_scenario'
  }
] as const;

const MAX_REACT_ITERATIONS = 5;

function truncateJson(value: unknown, maxChars = 4200): string {
  try {
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    if (str.length <= maxChars) return str;
    return `${str.slice(0, maxChars)}… [truncated ${str.length - maxChars} chars]`;
  } catch {
    return String(value).slice(0, maxChars);
  }
}

function summarizeMcpResult(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  if ('structuredContent' in obj && obj.structuredContent) {
    return obj.structuredContent;
  }
  if (Array.isArray(obj.content)) {
    const textItem = obj.content.find(
      (c): c is { type: string; text: string } =>
        Boolean(c && typeof c === 'object' && 'text' in c && typeof (c as { text?: unknown }).text === 'string')
    );
    if (textItem) {
      try {
        return JSON.parse(textItem.text);
      } catch {
        return textItem.text.slice(0, 4000);
      }
    }
  }
  if (Array.isArray(obj.contents)) {
    const first = obj.contents[0] as { text?: string } | undefined;
    if (first?.text) {
      try {
        return JSON.parse(first.text);
      } catch {
        return first.text.slice(0, 4000);
      }
    }
  }
  return obj;
}

const AGENT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'run_multi_timeframe_forecast',
    description:
      'Runs the full deterministic Advanced Elliott Wave Multi-Timeframe Buy/Sell Forecaster from 15M (micro) up to 1M (macro) for any crypto, forex, commodity, global stock, or Tehran Stock Exchange (TSE) symbol. Returns Buy/Sell/Wait signal, Entry Zone (PRZ), Stop-Loss/Invalidation, TP1-TP3 targets, R/R, wave count, and cross-timeframe consensus.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        assetId: {
          type: Type.STRING,
          description: 'Asset ID such as BTCUSDT, ETHUSDT, SOLUSDT, XAUUSD, EURUSD, TSE_TEDPIX, TSE_SHAPNA, TSE_ZOB, TSE_FARS, or Yahoo/TSE ticker.'
        },
        query: {
          type: Type.STRING,
          description: 'Optional Persian or English symbol name or ticker to search and forecast (e.g. "شپنا", "فولاد", "AAPL", "طلا", "بیت کوین").'
        }
      }
    }
  },
  {
    name: 'search_market_symbols',
    description:
      'Searches live supported symbols across Crypto, Forex, Global Equities, Commodities, and Tehran Stock Exchange (TSETMC). Use before forecasting an unfamiliar ticker.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Search query in Persian or English (e.g. "فولاد", "خودرو", "NVDA", "ETH").'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'run_e2e_elliott_wizard',
    description:
      'Runs the complete 3-Step Top-Down Advanced Elliott Wave Wizard via MCP (`e2e_run_full_top_down_wizard`): Step 1 Absolute Bottom & Timeframe Boundary, Step 2 Macro Discovery & Priority Ranking, Step 3 Multi-Level Fractal Sub-Wave Tree.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        assetId: {
          type: Type.STRING,
          description: 'Asset ID (e.g. BTCUSDT, TSE_SHAPNA, XAUUSD).'
        },
        timeframe: {
          type: Type.STRING,
          description: 'Macro timeframe: 1M, 1W, 1D, or 4H.'
        }
      },
      required: ['assetId']
    }
  },
  {
    name: 'invoke_mcp_tool',
    description:
      'Executes ANY of the 73 registered FEI MCP tools directly (e.g. `rules_evaluate_all_patterns`, `projection_project_scenario`, `projection_expected_path`, `pattern_entry_strategy_analyze`, `pattern_flat_analyze`, `pattern_triangle_analyze`, `rules_inspect_wave3_shortest`, `rules_audit_smart_alerts`, `fractal_assign_degrees`, `confluence_compute_zones`, `angle_analyze_penetration`). Pass toolName and a JSON string of arguments.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        toolName: {
          type: Type.STRING,
          description: 'Exact MCP tool name from the FEI catalog.'
        },
        argumentsJson: {
          type: Type.STRING,
          description: 'JSON object string of arguments for the MCP tool (e.g. "{\"assetId\":\"BTCUSDT\",\"timeframe\":\"1D\"}").'
        }
      },
      required: ['toolName']
    }
  },
  {
    name: 'read_mcp_resource',
    description:
      'Reads any FEI MCP Knowledge Resource URI (e.g. `fei://docs/concepts`, `fei://docs/product-specs`, `fei://docs/sessions/12`, `fei://docs/sessions/18-19`, `fei://catalog/assets`, `fei://catalog/fibonacci-matrix`).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        uri: {
          type: Type.STRING,
          description: 'Resource URI starting with fei://'
        }
      },
      required: ['uri']
    }
  },
  {
    name: 'list_available_mcp_capabilities',
    description:
      'Lists available FEI MCP tools, resources, or skills filtered by domain or keyword so you can pick the exact tool name to invoke.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        keyword: {
          type: Type.STRING,
          description: 'Optional filter keyword (e.g. "flat", "triangle", "prz", "wave3", "channel", "session").'
        }
      }
    }
  }
];

function buildCompactToolDirectory(): string {
  const sampleTools = MCP_TOOLS_CATALOG.map(t => `${t.name}`).join(', ');
  const sampleResources = MCP_RESOURCES_CATALOG.map(r => r.uri).join(', ');
  return `ابزارهای ثبت‌شده MCP (${MCP_TOOLS_CATALOG.length} ابزار): ${sampleTools}
منابع دانش MCP (${MCP_RESOURCES_CATALOG.length} منبع): ${sampleResources}`;
}

export async function runElliottAgentGraph(req: ElliottAgentRequest): Promise<ElliottAgentResponse> {
  const traceId = `trace_${randomUUID().slice(0, 12)}`;
  const t0 = Date.now();
  const spans: LangfuseSpanRecord[] = [];
  const toolCalls: AgentToolCallRecord[] = [];
  const graphPath: AgentGraphNodeId[] = [];
  let forecastAttachment: MultiTimeframeForecastResult | null = null;

  const model = resolveSafeGeminiModel(req.model || DEFAULT_GEMINI_MODEL);
  const thinkingLevelEnum = resolveThinkingLevel(req.thinkingLevel || 'MEDIUM', model);
  const thinkingLevelLabel = (req.thinkingLevel || 'MEDIUM').toUpperCase();
  const activeSkillId = req.skillId || AGENT_SKILL_PRESETS[0].id;

  const usageTotals = {
    promptTokenCount: 0,
    candidatesTokenCount: 0,
    totalTokenCount: 0
  };

  // ---------------------------------------------------------------------------
  // Node 1: Router Node (classifies user intent & active chart context)
  // ---------------------------------------------------------------------------
  const routerStart = Date.now();
  graphPath.push('router_node');
  const trimmedMsg = req.message.trim();
  const ctx = req.activeContext;
  const ctxSummary = ctx?.assetId
    ? `نماد فعال میزکار: ${ctx.name || ctx.symbol || ctx.assetId} (${ctx.assetId}) | بازار: ${ctx.marketType || 'نامشخص'} | تایم‌فریم فعلی: ${ctx.timeframe || '1D'}${ctx.currentPrice ? ` | قیمت فعلی: ${ctx.currentPrice}` : ''}${ctx.activePattern ? ` | الگوی چارت: ${ctx.activePattern}` : ''}${ctx.currentWave ? ` | موقعیت موج: ${ctx.currentWave}` : ''}`
    : 'نماد پیش‌فرض فعال: BTCUSDT';

  spans.push({
    spanId: `sp_${randomUUID().slice(0, 8)}`,
    node: 'router_node',
    labelFa: 'مسیریابی درخواست و استخراج کانتکست نماد',
    status: 'OK',
    startedAt: routerStart,
    durationMs: Math.max(1, Date.now() - routerStart),
    inputPreview: trimmedMsg.slice(0, 140),
    outputPreview: ctxSummary.slice(0, 160)
  });

  // ---------------------------------------------------------------------------
  // Node 2: Skill Loader Node (fetches real MCP Prompt/Skill instructions)
  // ---------------------------------------------------------------------------
  const skillStart = Date.now();
  graphPath.push('skill_loader_node');
  let skillInstructionBlock = '';
  const selectedPreset = AGENT_SKILL_PRESETS.find(s => s.id === activeSkillId) || AGENT_SKILL_PRESETS[0];
  try {
    const promptRes = await executeMcpAction({
      kind: 'prompt',
      name: selectedPreset.mcpPromptName,
      args: ctx?.assetId ? { assetId: ctx.assetId } : {}
    });
    const rawMessages = (promptRes as { messages?: Array<{ content?: { text?: string } }> })?.messages || [];
    skillInstructionBlock = rawMessages
      .map(m => m?.content?.text || '')
      .filter(Boolean)
      .join('\n')
      .slice(0, 1600);
    spans.push({
      spanId: `sp_${randomUUID().slice(0, 8)}`,
      node: 'skill_loader_node',
      labelFa: `بارگذاری اسکیل MCP (${selectedPreset.titleFa})`,
      status: 'OK',
      startedAt: skillStart,
      durationMs: Math.max(1, Date.now() - skillStart),
      toolName: selectedPreset.mcpPromptName,
      outputPreview: skillInstructionBlock.slice(0, 140) || 'اسکیل فعال شد'
    });
  } catch {
    spans.push({
      spanId: `sp_${randomUUID().slice(0, 8)}`,
      node: 'skill_loader_node',
      labelFa: `اسکیل پایه (${selectedPreset.titleFa})`,
      status: 'OK',
      startedAt: skillStart,
      durationMs: Math.max(1, Date.now() - skillStart),
      outputPreview: 'دستورالعمل استاندارد الیوت پیشرفته فعال شد'
    });
  }

  // ---------------------------------------------------------------------------
  // Node 3 & 4: ReAct Reason <-> MCP Tool Execution Loop (LangGraph cycle)
  // ---------------------------------------------------------------------------
  const ai = getGeminiClient();

  const systemInstruction = `تو «دستیار هوشمند تخصصی امواج الیوت پیشرفته (FEI Copilot)» هستی که با معماری ReAct + LangGraph مستقیماً به موتورهای قطعی ۱۹ جلسه‌ای الیوت، ۷۳ ابزار MCP، ۱۸ منبع دانش و پیش‌بین چندتایم‌فریمی (از ۱۵ دقیقه تا ماهانه) متصل هستی.

قوانین کاری قطعی تو:
1. زبان پاسخ همیشه فارسی روان، ساختاریافته و حرفه‌ای باشد (از اصطلاحات «الیوت پیشرفته»، «قوانین سه‌گانه»، «PRZ»، «TMV»، «حد ابطال» و «نسبت ریسک به ریوارد» استفاده کن).
2. هرگز عدد قیمتی، سیگنال خرید/فروش یا موج‌شماری را از حافظه حدس نزن! برای تحلیل هر نماد، خرید/فروش، تایم‌فریم‌ها، یا بررسی قوانین، حتماً ابتدا ابزار مناسب را فراخوانی کن:
   - برای پرسش درباره خرید یا فروش یک سهم/ارز یا تحلیل چندتایم‌فریمی، حتماً \`run_multi_timeframe_forecast\` را صدا بزن.
   - برای نمادهای ناآشنای بورس ایران یا بازار جهانی، ابتدا \`search_market_symbols\` یا مستقیماً \`run_multi_timeframe_forecast(query=...)\` را صدا بزن.
   - برای بررسی دقیق‌تر ویزارد ۳ مرحله‌ای از \`run_e2e_elliott_wizard\` و برای هر ابزار تخصصی از \`invoke_mcp_tool\` و برای مستندات ۱۹ جلسه از \`read_mcp_resource\` استفاده کن.
3. برای نمادهای بورس ایران (TSE_IRAN)، همیشه قانون سقف ۴ درجه و ممنوعیت موج‌شماری زیر ۴ ساعته را رعایت و یادآوری کن.
4. در پایان پاسخ‌های تحلیلی، جمع‌بندی شفاف شامل «تصمیم پیشنهادی»، «محدوده ورود PRZ»، «حد ضرر/ابطال»، «اهداف قیمتی» و «نکات ریسک» ارائه بده.

وضعیت فعلی میزکار کاربر:
${ctxSummary}

دستورالعمل اسکیل فعال (${selectedPreset.titleFa}):
${skillInstructionBlock || 'تحلیل فرکتالی، قوانین سه‌گانه، کانال‌بندی و مدیریت ریسک.'}

فهرست ظرفیت‌های متصل MCP:
${buildCompactToolDirectory()}`;

  const contents: Content[] = [];
  if (Array.isArray(req.history)) {
    const recentHistory = req.history.slice(-10);
    for (const h of recentHistory) {
      const text = (h.content || '').trim();
      if (!text) continue;
      contents.push({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text }]
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: trimmedMsg }]
  });

  let finalAnswer = '';

  try {
    for (let step = 0; step < MAX_REACT_ITERATIONS; step++) {
      const reasonStart = Date.now();
      graphPath.push('react_reason_node');

      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          ...(thinkingLevelEnum ? { thinkingConfig: { thinkingLevel: thinkingLevelEnum } } : {}),
          tools: [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }]
        }
      });

      const u = response.usageMetadata;
      if (u) {
        usageTotals.promptTokenCount += u.promptTokenCount || 0;
        usageTotals.candidatesTokenCount += u.candidatesTokenCount || 0;
        usageTotals.totalTokenCount += u.totalTokenCount || 0;
      }

      const modelContent = response.candidates?.[0]?.content;
      const functionCalls = response.functionCalls;

      if (!functionCalls || functionCalls.length === 0) {
        finalAnswer = (response.text || '').trim();
        spans.push({
          spanId: `sp_${randomUUID().slice(0, 8)}`,
          node: 'react_reason_node',
          labelFa: `استدلال و جمع‌بندی نهایی جمینی (گام ${step + 1})`,
          status: 'OK',
          startedAt: reasonStart,
          durationMs: Math.max(1, Date.now() - reasonStart),
          outputPreview: finalAnswer.slice(0, 150),
          tokens: u
            ? {
                prompt: u.promptTokenCount,
                completion: u.candidatesTokenCount,
                total: u.totalTokenCount
              }
            : undefined
        });
        break;
      }

      spans.push({
        spanId: `sp_${randomUUID().slice(0, 8)}`,
        node: 'react_reason_node',
        labelFa: `تصمیم‌گیری ReAct برای اجرای ${functionCalls.length} ابزار (گام ${step + 1})`,
        status: 'OK',
        startedAt: reasonStart,
        durationMs: Math.max(1, Date.now() - reasonStart),
        outputPreview: functionCalls.map(fc => fc.name).join('، '),
        tokens: u
          ? {
              prompt: u.promptTokenCount,
              completion: u.candidatesTokenCount,
              total: u.totalTokenCount
            }
          : undefined
      });

      // Preserve exact model content (including thoughtSignature & functionCall parts) per Gemini 4 protocol
      if (modelContent) {
        contents.push(modelContent);
      }

      const responseParts: Part[] = [];
      graphPath.push('mcp_tool_node');

      for (const fc of functionCalls) {
        const callName = fc.name || 'unknown_tool';
        const callArgs = (fc.args && typeof fc.args === 'object' ? fc.args : {}) as Record<string, unknown>;
        const toolStart = Date.now();
        let toolOk = true;
        let mcpTarget: string | undefined;
        let summaryFa = '';
        let toolPayload: Record<string, unknown> = {};

        try {
          if (callName === 'run_multi_timeframe_forecast') {
            mcpTarget = 'multi_tf_forecaster + rules_engine';
            const assetArg = typeof callArgs.assetId === 'string' ? callArgs.assetId : undefined;
            const queryArg = typeof callArgs.query === 'string' ? callArgs.query : undefined;
            const resolvedAsset = assetArg || (!queryArg ? ctx?.assetId : undefined);
            const forecast = await runMultiTimeframeForecast({
              assetId: resolvedAsset,
              query: queryArg,
              marketType: !assetArg && !queryArg ? ctx?.marketType : undefined,
              symbol: !assetArg && !queryArg ? ctx?.symbol : undefined
            });
            forecastAttachment = forecast;
            summaryFa = `پیش‌بینی ۶ تایم‌فریمی ${forecast.symbol}: ${forecast.consensus.overallSignalFa} (همگرایی ${forecast.consensus.alignmentPct}٪)`;
            toolPayload = {
              result: {
                assetId: forecast.assetId,
                symbol: forecast.symbol,
                name: forecast.name,
                marketType: forecast.marketType,
                currentPrice: forecast.currentPrice,
                sourceLabel: forecast.sourceLabel,
                consensus: forecast.consensus,
                rows: forecast.rows.map(r => ({
                  tf: r.timeframe,
                  allowed: r.allowed,
                  signal: r.signal,
                  signalFa: r.signalLabelFa,
                  pattern: r.patternLabelFa,
                  wave: r.currentWave,
                  confidencePct: r.confidencePct,
                  expectedMovePct: r.expectedMovePct,
                  entryZone: r.entryZone,
                  stopLoss: r.stopLossPrice,
                  targets: r.targets,
                  rr: r.riskRewardRatio,
                  ruleStatus: r.ruleStatusFa,
                  rationale: r.rationaleFa
                }))
              }
            };
          } else if (callName === 'search_market_symbols') {
            mcpTarget = 'market_search_api';
            const q = String(callArgs.query || '').trim();
            const hits = await searchMarketSymbols(q);
            summaryFa = `جستجوی «${q}»: ${hits.length} نماد یافت شد`;
            toolPayload = { results: hits.slice(0, 10) };
          } else if (callName === 'run_e2e_elliott_wizard') {
            mcpTarget = 'e2e_run_full_top_down_wizard';
            const assetId = String(callArgs.assetId || ctx?.assetId || 'BTCUSDT');
            const timeframe = typeof callArgs.timeframe === 'string' ? callArgs.timeframe : undefined;
            const res = await executeMcpAction({
              kind: 'tool',
              name: 'e2e_run_full_top_down_wizard',
              args: { assetId, ...(timeframe ? { macroTimeframe: timeframe } : {}) }
            });
            const compact = summarizeMcpResult(res);
            summaryFa = `اجرای ویزارد سه‌مرحله‌ای MCP برای ${assetId}`;
            toolPayload = { result: JSON.parse(truncateJson(compact, 5000)) };
          } else if (callName === 'invoke_mcp_tool') {
            const targetTool = String(callArgs.toolName || '').trim();
            mcpTarget = targetTool;
            const exists = MCP_TOOLS_CATALOG.some(t => t.name === targetTool);
            if (!exists) {
              toolOk = false;
              summaryFa = `ابزار MCP '${targetTool}' در کاتالوگ یافت نشد`;
              toolPayload = { error: `Unknown MCP tool: ${targetTool}` };
            } else {
              let parsedArgs: Record<string, unknown> = {};
              if (typeof callArgs.argumentsJson === 'string' && callArgs.argumentsJson.trim()) {
                parsedArgs = JSON.parse(callArgs.argumentsJson) as Record<string, unknown>;
              }
              const res = await executeMcpAction({
                kind: 'tool',
                name: targetTool,
                args: parsedArgs
              });
              const compact = summarizeMcpResult(res);
              summaryFa = `اجرای ابزار MCP (${targetTool})`;
              toolPayload = { result: truncateJson(compact, 5000) };
            }
          } else if (callName === 'read_mcp_resource') {
            const uri = String(callArgs.uri || '').trim();
            mcpTarget = uri;
            if (!uri.startsWith('fei://')) {
              toolOk = false;
              summaryFa = 'نشانی منبع نامعتبر';
              toolPayload = { error: 'Resource URI must start with fei://' };
            } else {
              const res = await executeMcpAction({ kind: 'resource', name: uri });
              const compact = summarizeMcpResult(res);
              summaryFa = `خواندن منبع دانش MCP (${uri})`;
              toolPayload = { result: truncateJson(compact, 4800) };
            }
          } else if (callName === 'list_available_mcp_capabilities') {
            mcpTarget = 'mcp_catalog_lookup';
            const kw = String(callArgs.keyword || '').trim().toLowerCase();
            const matchedTools = MCP_TOOLS_CATALOG.filter(
              t =>
                !kw ||
                t.name.toLowerCase().includes(kw) ||
                t.title.toLowerCase().includes(kw) ||
                t.description.toLowerCase().includes(kw)
            )
              .slice(0, 20)
              .map(t => ({ name: t.name, title: t.title, domain: t.domain }));
            const matchedResources = MCP_RESOURCES_CATALOG.filter(
              r => !kw || r.uri.toLowerCase().includes(kw) || r.title.toLowerCase().includes(kw)
            ).map(r => ({ uri: r.uri, title: r.title }));
            const matchedSkills = MCP_PROMPTS_SKILLS_CATALOG.filter(
              p => !kw || p.name.toLowerCase().includes(kw) || p.title.toLowerCase().includes(kw)
            ).map(p => ({ name: p.name, title: p.title }));
            summaryFa = `جستجوی کاتالوگ MCP (${matchedTools.length} ابزار)`;
            toolPayload = { tools: matchedTools, resources: matchedResources, skills: matchedSkills };
          } else {
            toolOk = false;
            summaryFa = `ابزار ناشناخته: ${callName}`;
            toolPayload = { error: `Unknown function call: ${callName}` };
          }
        } catch (toolErr) {
          toolOk = false;
          const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
          summaryFa = `خطا در اجرای ${callName}: ${errMsg.slice(0, 120)}`;
          toolPayload = { error: errMsg.slice(0, 300) };
        }

        const dur = Math.max(1, Date.now() - toolStart);
        toolCalls.push({
          id: fc.id || `tc_${randomUUID().slice(0, 8)}`,
          name: callName,
          mcpTarget,
          args: callArgs,
          ok: toolOk,
          durationMs: dur,
          summaryFa
        });

        spans.push({
          spanId: `sp_${randomUUID().slice(0, 8)}`,
          node: 'mcp_tool_node',
          labelFa: summaryFa,
          status: toolOk ? 'OK' : 'ERROR',
          startedAt: toolStart,
          durationMs: dur,
          toolName: mcpTarget || callName,
          inputPreview: truncateJson(callArgs, 140),
          outputPreview: truncateJson(toolPayload, 160)
        });

        responseParts.push({
          functionResponse: {
            ...(fc.id ? { id: fc.id } : {}),
            name: callName,
            response: toolPayload
          }
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts
      });
    }

    // Synthesizer final node record
    const synthStart = Date.now();
    graphPath.push('synthesizer_node');
    if (!finalAnswer) {
      // One final synthesis turn without tools if the model exhausted tool iterations
      const finalResp = await ai.models.generateContent({
        model,
        contents: [
          ...contents,
          {
            role: 'user',
            parts: [{ text: 'بر اساس تمام نتایج ابزارهای اجراشده، جمع‌بندی نهایی کامل و ساختاریافته را به فارسی بنویس.' }]
          }
        ],
        config: {
          systemInstruction
        }
      });
      finalAnswer = (finalResp.text || '').trim();
      const u = finalResp.usageMetadata;
      if (u) {
        usageTotals.promptTokenCount += u.promptTokenCount || 0;
        usageTotals.candidatesTokenCount += u.candidatesTokenCount || 0;
        usageTotals.totalTokenCount += u.totalTokenCount || 0;
      }
    }

    spans.push({
      spanId: `sp_${randomUUID().slice(0, 8)}`,
      node: 'synthesizer_node',
      labelFa: 'تأیید و قالب‌بندی پاسخ نهایی',
      status: 'OK',
      startedAt: synthStart,
      durationMs: Math.max(1, Date.now() - synthStart),
      outputPreview: `${finalAnswer.length} کاراکتر خروجی`
    });

    return {
      traceId,
      answer: finalAnswer || 'پاسخی از مدل دریافت نشد. لطفاً پرسش خود را مجدداً ارسال کنید.',
      model,
      thinkingLevel: thinkingLevelLabel,
      activeSkillId: selectedPreset.id,
      graphPath,
      spans,
      toolCalls,
      forecastAttachment,
      usageMetadata: usageTotals,
      totalDurationMs: Math.max(1, Date.now() - t0)
    };
  } catch (err) {
    throw formatGeminiError(err);
  }
}

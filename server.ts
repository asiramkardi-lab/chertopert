/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Full-Stack Real Market Data Proxy, Model Context Protocol (MCP) Server & Vite Host (Port 3000)
 * Exposes:
 *  - Market REST APIs (`/api/health`, `/api/market/candles`, `/api/market/multi-tf`, `/api/market/search`)
 *  - Streamable HTTP MCP Endpoint (`/mcp` POST/GET/DELETE with session lifecycle & Origin check)
 *  - In-App MCP Inspector Bridge (`/api/mcp/manifest`, `/api/mcp/execute`)
 */

import 'dotenv/config';
import express from 'express';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_PROTOCOL_META,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG,
  buildMcpClientConfigs
} from './src/mcp/catalog.ts';
import { buildFeiOpenApiSpec } from './src/mcp/openapi.ts';
import { executeMcpAction } from './src/mcp/server/bridge.ts';
import { createFeiMcpServer } from './src/mcp/server/createMcpServer.ts';
import {
  VALID_TIMEFRAMES,
  loadCandlesForRoute,
  loadMultiTfForRoute,
  resolveRoute,
  searchMarketSymbols
} from './src/server/marketProxy.ts';
import {
  DEFAULT_GEMINI_MODEL,
  ALLOWED_GEMINI_MODELS,
  GeminiApiError,
  formatGeminiError,
  getGeminiClient,
  isGeminiConfigured,
  resolveSafeGeminiModel
} from './src/server/geminiClient.ts';
import {
  generateGeminiForecastSynthesis,
  runMultiTimeframeForecast
} from './src/server/multiTfForecastEngine.ts';
import {
  AGENT_SKILL_PRESETS,
  runElliottAgentGraph
} from './src/server/elliottAgentGraph.ts';
import {
  listOpenAiCompatibleModels,
  sanitizeProviderConfig,
  testOpenAiCompatibleConnection
} from './src/server/openaiCompatibleClient.ts';
import type { MarketType } from './src/types/elliott.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_MCP_SESSIONS = 32;
const MCP_SESSION_IDLE_TTL_MS = 30 * 60_000;

interface McpSessionRecord {
  transport: StreamableHTTPServerTransport;
  closeServer: () => Promise<void>;
  lastSeenAt: number;
}

function isAllowedMcpOrigin(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser CLI / IDE MCP clients often omit Origin
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1') {
      return true;
    }
    const hostHeader = String(req.headers.host || '').split(':')[0];
    if (hostHeader && u.hostname === hostHeader) {
      return true;
    }
    if (process.env.APP_URL) {
      const appOrigin = new URL(process.env.APP_URL).hostname;
      if (u.hostname === appOrigin) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  const marketJson = express.json({ limit: '128kb' });
  const mcpJson = express.json({ limit: '1mb' });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // ---------------------------------------------------------------------------
  // Market Data REST APIs
  // ---------------------------------------------------------------------------
  app.get('/api/market/candles', marketJson, async (req, res) => {
    try {
      const assetId = String(req.query.assetId || '').trim().slice(0, 64);
      const tf = String(req.query.timeframe || '1D').trim().toUpperCase();
      const marketHint = typeof req.query.marketType === 'string' ? req.query.marketType : undefined;
      const symbolHint = typeof req.query.symbol === 'string' ? req.query.symbol.slice(0, 48) : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : undefined;
      const startTs = req.query.startTs ? Number(req.query.startTs) : undefined;
      const endTs = req.query.endTs ? Number(req.query.endTs) : undefined;

      if (!assetId || !VALID_TIMEFRAMES.has(tf)) {
        res.status(400).json({ ok: false, error: 'پارامتر نماد یا تایم‌فریم نامعتبر است.' });
        return;
      }

      const route = resolveRoute(assetId, marketHint, symbolHint);
      if (!route) {
        res.status(400).json({ ok: false, error: 'نماد درخواستی پشتیبانی نمی‌شود.' });
        return;
      }

      const { candles, sourceLabel } = await loadCandlesForRoute(route, tf, limit, startTs, endTs);
      res.json({
        ok: true,
        assetId: route.assetId,
        marketType: route.marketType,
        timeframe: tf,
        sourceLabel,
        candles
      });
    } catch (err) {
      console.error('[api/market/candles]', err instanceof Error ? err.message : err);
      res.status(502).json({ ok: false, error: 'خطا در دریافت داده‌های واقعی از سرور بازار' });
    }
  });

  app.get('/api/market/multi-tf', marketJson, async (req, res) => {
    try {
      const assetId = String(req.query.assetId || '').trim().slice(0, 64);
      const marketHint = typeof req.query.marketType === 'string' ? req.query.marketType : undefined;
      const symbolHint = typeof req.query.symbol === 'string' ? req.query.symbol.slice(0, 48) : undefined;
      const tfParam = String(req.query.timeframes || '1M,1W,1D,4H,1H,15M').slice(0, 64);
      const timeframes = tfParam
        .split(',')
        .map(t => t.trim().toUpperCase())
        .filter(t => VALID_TIMEFRAMES.has(t));

      if (!assetId || timeframes.length === 0) {
        res.status(400).json({ ok: false, error: 'درخواست تایم‌فریم نامعتبر است.' });
        return;
      }

      const route = resolveRoute(assetId, marketHint, symbolHint);
      if (!route) {
        res.status(400).json({ ok: false, error: 'نماد درخواستی نامعتبر است.' });
        return;
      }

      const { dataByTf, sourceLabel } = await loadMultiTfForRoute(route, timeframes);
      res.json({
        ok: true,
        assetId: route.assetId,
        marketType: route.marketType,
        sourceLabel,
        dataByTf
      });
    } catch (err) {
      console.error('[api/market/multi-tf]', err instanceof Error ? err.message : err);
      res.status(502).json({ ok: false, error: 'خطا در دریافت داده‌های چندتایم‌فریمی' });
    }
  });

  app.get('/api/market/search', marketJson, async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().slice(0, 32);
      if (q.length < 1) {
        res.json({ ok: true, results: [] });
        return;
      }
      const results = await searchMarketSymbols(q);
      res.json({ ok: true, results });
    } catch (err) {
      console.error('[api/market/search]', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'جستجوی نماد با خطا مواجه شد.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Specialist Elliott AI Agent (Google Gemini + ReAct / LangGraph + MCP)
  // & Multi-Timeframe Buy/Sell Forecaster REST APIs (`/api/ai/*`)
  // ---------------------------------------------------------------------------
  const aiJson = express.json({ limit: '512kb' });

  app.get('/api/ai/capabilities', (_req, res) => {
    res.json({
      ok: true,
      provider: 'Google Gemini',
      defaultModel: DEFAULT_GEMINI_MODEL,
      models: ALLOWED_GEMINI_MODELS,
      geminiConfigured: isGeminiConfigured(),
      supportsOpenAiCompatible: true,
      skills: AGENT_SKILL_PRESETS,
      mcpCounts: {
        tools: MCP_TOOLS_CATALOG.length,
        resources: MCP_RESOURCES_CATALOG.length,
        promptsAndSkills: MCP_PROMPTS_SKILLS_CATALOG.length
      },
      graphNodes: [
        { id: 'router_node', labelFa: 'مسیریاب کانتکست' },
        { id: 'skill_loader_node', labelFa: 'بارگذار اسکیل MCP' },
        { id: 'react_reason_node', labelFa: 'استدلال ReAct' },
        { id: 'mcp_tool_node', labelFa: 'اجرای ابزارهای MCP و ویزارد' },
        { id: 'synthesizer_node', labelFa: 'جمع‌بندی و ارزیابی' }
      ]
    });
  });

  app.post('/api/ai/openai/models', aiJson, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        baseUrl?: string;
        apiKey?: string;
        providerName?: string;
      };
      const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl.trim().slice(0, 300) : '';
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim().slice(0, 400) : undefined;
      const providerName = typeof body.providerName === 'string' ? body.providerName.trim().slice(0, 64) : undefined;

      const models = await listOpenAiCompatibleModels(baseUrl, apiKey, providerName);
      res.json({ ok: true, models });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در دریافت لیست مدل‌های پروایدر';
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.post('/api/ai/openai/test', aiJson, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        baseUrl?: string;
        apiKey?: string;
        model?: string;
        providerName?: string;
      };
      const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl.trim().slice(0, 300) : '';
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim().slice(0, 400) : undefined;
      const model = typeof body.model === 'string' ? body.model.trim().slice(0, 120) : undefined;
      const providerName =
        typeof body.providerName === 'string' ? body.providerName.trim().slice(0, 64) : undefined;

      if (!baseUrl) {
        res.status(400).json({ ok: false, error: 'آدرس Base URL الزامی است.' });
        return;
      }

      const result = await testOpenAiCompatibleConnection({
        baseUrl,
        apiKey,
        model,
        providerName
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تست اتصال زنده با پروایدر ناموفق بود.';
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.post('/api/ai/gemini/test', aiJson, async (req, res) => {
    const t0 = Date.now();
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        apiKey?: string;
        model?: string;
      };
      const customApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim().slice(0, 400) : undefined;
      const model = resolveSafeGeminiModel(
        typeof body.model === 'string' ? body.model.trim().slice(0, 120) : undefined
      );

      if (!isGeminiConfigured(customApiKey)) {
        res.status(400).json({
          ok: false,
          error: 'کلید API گوگل وارد نشده و کلید پیش‌فرض سرور نیز تنظیم نشده است.'
        });
        return;
      }

      const ai = getGeminiClient(customApiKey);
      const probe = await ai.models.generateContent({
        model,
        contents: 'فقط عدد 1 را برگردان.'
      });
      const latencyMs = Math.max(1, Date.now() - t0);
      const replyPreview = (probe.text || '').trim().slice(0, 80);
      res.json({
        ok: true,
        modelChecked: model,
        latencyMs,
        usingCustomKey: Boolean(customApiKey),
        replyPreview,
        summaryFa: `اتصال زنده به Google Gemini (${model}) با ${customApiKey ? 'کلید اختصاصی شما' : 'کلید پیش‌فرض سرور'} برقرار شد (${latencyMs}ms).`
      });
    } catch (err) {
      const formatted = err instanceof GeminiApiError ? err : formatGeminiError(err);
      res.status(formatted.statusCode).json({
        ok: false,
        code: formatted.code,
        error: formatted.message
      });
    }
  });

  const ALLOWED_MARKET_TYPES = new Set<MarketType>(['CRYPTO', 'FOREX', 'COMMODITY', 'TSE_IRAN']);
  const sanitizeMarketType = (val: unknown): MarketType | undefined =>
    typeof val === 'string' && ALLOWED_MARKET_TYPES.has(val as MarketType) ? (val as MarketType) : undefined;
  const sanitizeThinkingLevel = (val: unknown): 'LOW' | 'MEDIUM' | 'HIGH' | undefined => {
    if (typeof val !== 'string') return undefined;
    const up = val.trim().toUpperCase();
    if (up === 'LOW' || up === 'MEDIUM' || up === 'HIGH') return up;
    return undefined;
  };

  app.post('/api/ai/forecast', aiJson, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        assetId?: string;
        symbol?: string;
        marketType?: unknown;
        query?: string;
        includeAiSynthesis?: boolean;
        model?: string;
        thinkingLevel?: unknown;
        providerConfig?: unknown;
      };

      const providerConfig = body.providerConfig ? sanitizeProviderConfig(body.providerConfig) : undefined;

      const forecast = await runMultiTimeframeForecast({
        assetId: typeof body.assetId === 'string' ? body.assetId.trim().slice(0, 64) : undefined,
        symbol: typeof body.symbol === 'string' ? body.symbol.trim().slice(0, 64) : undefined,
        marketType: sanitizeMarketType(body.marketType),
        query: typeof body.query === 'string' ? body.query.trim().slice(0, 64) : undefined
      });

      let aiSynthesis = null;
      let aiError: string | undefined;
      if (body.includeAiSynthesis !== false) {
        const synth = await generateGeminiForecastSynthesis(forecast, {
          model: typeof body.model === 'string' ? body.model.trim().slice(0, 120) : undefined,
          thinkingLevel: sanitizeThinkingLevel(body.thinkingLevel),
          providerConfig
        });
        aiSynthesis = synth.synthesis;
        aiError = synth.error;
      }

      res.json({
        ok: true,
        forecast,
        aiSynthesis,
        aiError
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در اجرای پیش‌بینی چندتایم‌فریمی';
      console.error('[api/ai/forecast]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/ai/chat', aiJson, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
        activeContext?: Record<string, unknown>;
        assetContext?: Record<string, unknown>;
        wizardContext?: Record<string, unknown>;
        skillId?: string;
        model?: string;
        thinkingLevel?: unknown;
      };

      const rawMessagesList = Array.isArray(body.messages)
        ? body.messages.filter(
            m =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim().length > 0
          )
        : [];

      let message = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
      let fallbackHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
      if (!message && rawMessagesList.length > 0) {
        const lastEntry = rawMessagesList[rawMessagesList.length - 1];
        if (lastEntry.role === 'user') {
          message = lastEntry.content.trim().slice(0, 4000);
          fallbackHistory = rawMessagesList.slice(0, -1);
        }
      }
      if (!message) {
        res.status(400).json({ ok: false, error: 'متن پیام نمی‌تواند خالی باشد.' });
        return;
      }

      const historySource = Array.isArray(body.history) && body.history.length > 0 ? body.history : fallbackHistory;
      const history = historySource
        .filter(
          h =>
            h &&
            (h.role === 'user' || h.role === 'assistant') &&
            typeof h.content === 'string' &&
            h.content.trim().length > 0
        )
        .slice(-12)
        .map(h => ({ role: h.role, content: h.content.slice(0, 3000) }));

      const rawCtx =
        body.activeContext && typeof body.activeContext === 'object'
          ? body.activeContext
          : body.assetContext && typeof body.assetContext === 'object'
          ? { ...body.assetContext, wizardContext: body.wizardContext }
          : undefined;
      const sanitizedContext = rawCtx
        ? {
            assetId: typeof rawCtx.assetId === 'string' ? rawCtx.assetId.trim().slice(0, 64) : undefined,
            symbol: typeof rawCtx.symbol === 'string' ? rawCtx.symbol.trim().slice(0, 64) : undefined,
            name: typeof rawCtx.name === 'string' ? rawCtx.name.trim().slice(0, 96) : undefined,
            marketType: sanitizeMarketType(rawCtx.marketType),
            timeframe: typeof rawCtx.timeframe === 'string' ? rawCtx.timeframe.trim().slice(0, 12) : undefined,
            activePattern: typeof rawCtx.activePattern === 'string' ? rawCtx.activePattern.trim().slice(0, 64) : undefined,
            currentWave: typeof rawCtx.currentWave === 'string' ? rawCtx.currentWave.trim().slice(0, 64) : undefined,
            currentPrice:
              typeof rawCtx.currentPrice === 'number' && Number.isFinite(rawCtx.currentPrice) && rawCtx.currentPrice >= 0
                ? rawCtx.currentPrice
                : undefined
          }
        : undefined;

      const rawWizard = body.activeContext && typeof body.activeContext === 'object'
        ? (body.activeContext as Record<string, unknown>).wizardContext
        : undefined;
      const sanitizedWizardContext =
        rawWizard && typeof rawWizard === 'object'
          ? {
              step:
                (rawWizard as Record<string, unknown>).step === 2 || (rawWizard as Record<string, unknown>).step === 3
                  ? ((rawWizard as Record<string, unknown>).step as 2 | 3)
                  : (1 as const),
              step1Phase:
                (rawWizard as Record<string, unknown>).step1Phase === 'BOTTOM'
                  ? ('BOTTOM' as const)
                  : ('TIMEFRAMES' as const),
              confirmedHighestTF:
                typeof (rawWizard as Record<string, unknown>).confirmedHighestTF === 'string'
                  ? String((rawWizard as Record<string, unknown>).confirmedHighestTF).slice(0, 8)
                  : '1M',
              confirmedLowestTF:
                typeof (rawWizard as Record<string, unknown>).confirmedLowestTF === 'string'
                  ? String((rawWizard as Record<string, unknown>).confirmedLowestTF).slice(0, 8)
                  : '15M',
              absoluteBottomPrice:
                typeof (rawWizard as Record<string, unknown>).absoluteBottomPrice === 'number'
                  ? ((rawWizard as Record<string, unknown>).absoluteBottomPrice as number)
                  : 0,
              macroScenarioCount:
                typeof (rawWizard as Record<string, unknown>).macroScenarioCount === 'number'
                  ? ((rawWizard as Record<string, unknown>).macroScenarioCount as number)
                  : 0,
              validMacroScenarioCount:
                typeof (rawWizard as Record<string, unknown>).validMacroScenarioCount === 'number'
                  ? ((rawWizard as Record<string, unknown>).validMacroScenarioCount as number)
                  : 0,
              activeMacroName:
                typeof (rawWizard as Record<string, unknown>).activeMacroName === 'string'
                  ? String((rawWizard as Record<string, unknown>).activeMacroName).slice(0, 80)
                  : undefined,
              fractalNodeCount:
                typeof (rawWizard as Record<string, unknown>).fractalNodeCount === 'number'
                  ? ((rawWizard as Record<string, unknown>).fractalNodeCount as number)
                  : 0,
              drillDepth:
                typeof (rawWizard as Record<string, unknown>).drillDepth === 'number'
                  ? ((rawWizard as Record<string, unknown>).drillDepth as number)
                  : 0
            }
          : undefined;

      const providerConfig =
        (body as Record<string, unknown>).providerConfig
          ? sanitizeProviderConfig((body as Record<string, unknown>).providerConfig)
          : undefined;

      const agentResult = await runElliottAgentGraph({
        message,
        history,
        activeContext: sanitizedContext
          ? { ...sanitizedContext, wizardContext: sanitizedWizardContext }
          : undefined,
        skillId: typeof body.skillId === 'string' ? body.skillId.trim().slice(0, 64) : undefined,
        model: typeof body.model === 'string' ? body.model.trim().slice(0, 120) : undefined,
        thinkingLevel: sanitizeThinkingLevel(body.thinkingLevel),
        providerConfig
      });

      res.json({
        ok: true,
        ...agentResult
      });
    } catch (err) {
      const formatted = err instanceof GeminiApiError ? err : formatGeminiError(err);
      console.error('[api/ai/chat]', formatted.message);
      res.status(formatted.statusCode).json({
        ok: false,
        code: formatted.code,
        error: formatted.message
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Model Context Protocol (MCP) Streamable HTTP Endpoint (`/mcp`)
  // + Browser Inspector Endpoints (`/api/mcp/*`)
  // ---------------------------------------------------------------------------
  const mcpSessions = new Map<string, McpSessionRecord>();

  const pruneIdleSessions = async () => {
    const now = Date.now();
    for (const [sid, rec] of mcpSessions.entries()) {
      if (now - rec.lastSeenAt > MCP_SESSION_IDLE_TTL_MS) {
        mcpSessions.delete(sid);
        await rec.closeServer().catch(() => {});
      }
    }
  };

  app.post('/mcp', mcpJson, async (req, res) => {
    if (!isAllowedMcpOrigin(req)) {
      res.status(403).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Forbidden MCP request origin' },
        id: null
      });
      return;
    }

    try {
      await pruneIdleSessions();
      const sessionId = req.headers['mcp-session-id'] as string | undefined;

      if (sessionId && mcpSessions.has(sessionId)) {
        const session = mcpSessions.get(sessionId)!;
        session.lastSeenAt = Date.now();
        await session.transport.handleRequest(req, res, req.body);
        return;
      }

      if (!sessionId && isInitializeRequest(req.body)) {
        if (mcpSessions.size >= MAX_MCP_SESSIONS) {
          const oldestKey = mcpSessions.keys().next().value;
          if (oldestKey) {
            const old = mcpSessions.get(oldestKey);
            mcpSessions.delete(oldestKey);
            await old?.closeServer().catch(() => {});
          }
        }

        const mcpServer = createFeiMcpServer();
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: sid => {
            mcpSessions.set(sid, {
              transport,
              closeServer: () => mcpServer.close(),
              lastSeenAt: Date.now()
            });
          }
        });

        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid) mcpSessions.delete(sid);
          mcpServer.close().catch(() => {});
        };

        await mcpServer.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }

      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Bad Request: missing or unknown Mcp-Session-Id' },
        id: null
      });
    } catch (err) {
      console.error('[MCP POST /mcp]', err instanceof Error ? err.message : err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal MCP transport error' },
          id: null
        });
      }
    }
  });

  app.get('/mcp', async (req, res) => {
    if (!isAllowedMcpOrigin(req)) {
      res.status(403).end('Forbidden origin');
      return;
    }
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !mcpSessions.has(sessionId)) {
      res.status(400).end('Invalid or missing Mcp-Session-Id');
      return;
    }
    const session = mcpSessions.get(sessionId)!;
    session.lastSeenAt = Date.now();
    await session.transport.handleRequest(req, res);
  });

  app.delete('/mcp', async (req, res) => {
    if (!isAllowedMcpOrigin(req)) {
      res.status(403).end('Forbidden origin');
      return;
    }
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (!sessionId || !mcpSessions.has(sessionId)) {
      res.status(404).end('Session not found');
      return;
    }
    const session = mcpSessions.get(sessionId)!;
    await session.transport.handleRequest(req, res);
    mcpSessions.delete(sessionId);
    await session.closeServer().catch(() => {});
  });

  app.get('/api/mcp/manifest', (_req, res) => {
    const origin = process.env.APP_URL || 'http://localhost:3000';
    res.json({
      ok: true,
      meta: MCP_PROTOCOL_META,
      counts: {
        tools: MCP_TOOLS_CATALOG.length,
        resources: MCP_RESOURCES_CATALOG.length,
        promptsAndSkills: MCP_PROMPTS_SKILLS_CATALOG.length
      },
      tools: MCP_TOOLS_CATALOG,
      resources: MCP_RESOURCES_CATALOG,
      promptsAndSkills: MCP_PROMPTS_SKILLS_CATALOG,
      clientConfigs: buildMcpClientConfigs(origin)
    });
  });

  app.post('/api/mcp/execute', mcpJson, async (req, res) => {
    try {
      const body = req.body as {
        kind?: 'tool' | 'resource' | 'prompt';
        name?: string;
        args?: Record<string, unknown>;
      };

      const kind = body?.kind;
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!name || (kind !== 'tool' && kind !== 'resource' && kind !== 'prompt')) {
        res.status(400).json({ ok: false, error: 'نوع درخواست یا نام ابزار/منبع MCP نامعتبر است.' });
        return;
      }

      const result = await executeMcpAction({
        kind,
        name,
        args: body?.args && typeof body.args === 'object' ? body.args : undefined
      });
      res.json({ ok: true, kind, name, result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCP execution error';
      console.error('[api/mcp/execute]', msg);
      res.status(400).json({ ok: false, error: 'اجرای درخواست MCP با خطا مواجه شد.' });
    }
  });

  app.post('/api/mcp/tools/:toolName', mcpJson, async (req, res) => {
    try {
      const toolName = String(req.params.toolName || '').trim();
      const exists = MCP_TOOLS_CATALOG.some(t => t.name === toolName);
      if (!exists) {
        res.status(404).json({ ok: false, error: `ابزار MCP '${toolName}' یافت نشد.` });
        return;
      }
      const args = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const result = await executeMcpAction({ kind: 'tool', name: toolName, args });
      res.json({ ok: true, tool: toolName, result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCP tool execution error';
      console.error('[api/mcp/tools/:toolName]', msg);
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.get('/api/mcp/resources', (_req, res) => {
    res.json({
      ok: true,
      count: MCP_RESOURCES_CATALOG.length,
      resources: MCP_RESOURCES_CATALOG
    });
  });

  app.post('/api/mcp/resources/read', mcpJson, async (req, res) => {
    try {
      const uri = typeof req.body?.uri === 'string' ? req.body.uri.trim() : '';
      if (!uri || !uri.startsWith('fei://')) {
        res.status(400).json({ ok: false, error: 'نشانی منبع (uri) باید با fei:// شروع شود.' });
        return;
      }
      const result = await executeMcpAction({ kind: 'resource', name: uri });
      res.json({ ok: true, uri, result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCP resource read error';
      console.error('[api/mcp/resources/read]', msg);
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.get('/api/mcp/prompts', (_req, res) => {
    res.json({
      ok: true,
      count: MCP_PROMPTS_SKILLS_CATALOG.length,
      prompts: MCP_PROMPTS_SKILLS_CATALOG
    });
  });

  app.post('/api/mcp/prompts/:promptName', mcpJson, async (req, res) => {
    try {
      const promptName = String(req.params.promptName || '').trim();
      const exists = MCP_PROMPTS_SKILLS_CATALOG.some(p => p.name === promptName);
      if (!exists) {
        res.status(404).json({ ok: false, error: `اسکیل/پرامپت '${promptName}' یافت نشد.` });
        return;
      }
      const args = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const result = await executeMcpAction({ kind: 'prompt', name: promptName, args });
      res.json({ ok: true, prompt: promptName, result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCP prompt execution error';
      console.error('[api/mcp/prompts/:promptName]', msg);
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.get('/api/openapi.json', (req, res) => {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
    const origin = process.env.APP_URL || `${proto}://${host}`;
    res.json(buildFeiOpenApiSpec(origin));
  });

  const renderSwaggerHtml = (_req: express.Request, res: express.Response) => {
    res.type('html').send(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FEI Studio — API & Swagger (OpenAPI 3.1.0)</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #070b14; color: #e2e8f0; padding: 20px; }
    .card { max-width: 1120px; margin: 0 auto 14px; background: #0b1120; border: 1px solid #1e293b; border-radius: 12px; padding: 14px 16px; }
    h1 { margin: 0 0 6px; font-size: 18px; color: #fff; }
    .meta { font-size: 12px; color: #94a3b8; }
    .badge { display: inline-block; font-family: monospace; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 6px; margin-left: 8px; }
    .GET { background: #0369a1; color: #fff; }
    .POST { background: #047857; color: #fff; }
    .DELETE { background: #be123c; color: #fff; }
    .ep { border-top: 1px solid #1e293b; padding: 10px 0; }
    .ep:first-child { border-top: none; }
    .path { font-family: monospace; direction: ltr; display: inline-block; color: #67e8f9; font-weight: 600; font-size: 13px; }
    .sum { font-size: 12px; color: #cbd5e1; margin-top: 4px; }
    a { color: #38bdf8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>FEI Studio — Swagger / OpenAPI 3.1.0 Explorer</h1>
    <div class="meta">سند رسمی JSON: <a href="/api/openapi.json" target="_blank" rel="noreferrer">/api/openapi.json</a> · برای اجرای تعاملی (Try it out) از تب <strong>MCP و API / Swagger</strong> داخل برنامه استفاده کنید.</div>
  </div>
  <div class="card" id="root">در حال بارگذاری مشخصات OpenAPI...</div>
  <script>
    fetch('/api/openapi.json').then(r => r.json()).then(spec => {
      const root = document.getElementById('root');
      root.innerHTML = '';
      Object.entries(spec.paths || {}).forEach(([p, methods]) => {
        Object.entries(methods).forEach(([m, op]) => {
          const row = document.createElement('div');
          row.className = 'ep';
          const badge = document.createElement('span');
          badge.className = 'badge ' + m.toUpperCase();
          badge.textContent = m.toUpperCase();
          const pathEl = document.createElement('span');
          pathEl.className = 'path';
          pathEl.textContent = p;
          const sum = document.createElement('div');
          sum.className = 'sum';
          sum.textContent = (op && op.summary) || '';
          row.appendChild(badge);
          row.appendChild(pathEl);
          row.appendChild(sum);
          root.appendChild(row);
        });
      });
    }).catch(() => {
      document.getElementById('root').textContent = 'خطا در بارگذاری /api/openapi.json';
    });
  </script>
</body>
</html>`);
  };
  app.get('/api/swagger', renderSwaggerHtml);
  app.get('/api/docs', renderSwaggerHtml);

  // Ensure any unmatched /api/* path or Express middleware error returns JSON (never HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'مسیر API درخواستی یافت نشد.' });
  });
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api')) {
        const msg = err instanceof Error ? err.message : 'خطای داخلی سرور API';
        res.status(400).json({ ok: false, error: msg });
        return;
      }
      next(err);
    }
  );

  // ---------------------------------------------------------------------------
  // Frontend Serving (Vite Dev Middleware or Dist Bundle)
  // ---------------------------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`[FEI Studio Server] Listening on http://0.0.0.0:${port} (REST + MCP /mcp)`);
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`[FEI Studio Server] Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      console.log('[FEI Studio Server] HTTP server closed.');
      process.exit(0);
    });
    // Force exit if keep-alive connections hang beyond 8s
    setTimeout(() => process.exit(1), 8_000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch(err => {
  console.error('[FEI Studio Server] Fatal startup error:', err);
  process.exit(1);
});

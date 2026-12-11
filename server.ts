/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Full-Stack Real Market Data Proxy, Model Context Protocol (MCP) Server & Vite Host (Port 3000)
 * Exposes:
 *  - Market REST APIs (`/api/health`, `/api/market/candles`, `/api/market/multi-tf`, `/api/market/search`)
 *  - Streamable HTTP MCP Endpoint (`/mcp` POST/GET/DELETE with session lifecycle & Origin check)
 *  - In-App MCP Inspector Bridge (`/api/mcp/manifest`, `/api/mcp/execute`)
 */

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
import { executeMcpAction } from './src/mcp/server/bridge.ts';
import { createFeiMcpServer } from './src/mcp/server/createMcpServer.ts';
import {
  VALID_TIMEFRAMES,
  loadCandlesForRoute,
  loadMultiTfForRoute,
  resolveRoute,
  searchMarketSymbols
} from './src/server/marketProxy.ts';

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

  app.listen(3000, '0.0.0.0', () => {
    console.log('[FEI Studio Server] Listening on http://0.0.0.0:3000 (REST + MCP /mcp)');
  });
}

startServer().catch(err => {
  console.error('[FEI Studio Server] Fatal startup error:', err);
  process.exit(1);
});

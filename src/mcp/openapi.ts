/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * OpenAPI 3.1.0 / Swagger Specification Generator for FEI Studio REST APIs & MCP Server.
 * Browser-safe and Node-safe: derives complete endpoint & tool schemas directly from
 * `src/mcp/catalog.ts` so Swagger UI and the in-app API Explorer stay 100% in sync with all 62 tools.
 */

import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_PROTOCOL_META,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG,
  McpDomainId,
  McpToolCatalogItem
} from './catalog.ts';

export type HttpMethod = 'GET' | 'POST' | 'DELETE';

export interface SwaggerParameterDoc {
  name: string;
  in: 'query' | 'path' | 'header';
  required: boolean;
  type: string;
  description: string;
  example?: string | number | boolean;
}

export interface SwaggerEndpointDoc {
  id: string;
  method: HttpMethod;
  path: string;
  tag: 'System' | 'Market Data' | 'MCP Protocol' | 'MCP Tools (62)' | 'MCP Resources (18)' | 'MCP Skills & Prompts (18)';
  summary: string;
  description: string;
  parameters?: SwaggerParameterDoc[];
  sampleBody?: Record<string, unknown>;
  engineSource?: string;
  granularity?: McpToolCatalogItem['granularity'];
  domain?: McpDomainId;
  responses: Record<string, string>;
}

function inferJsonSchema(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) {
    return { type: 'string' };
  }
  if (Array.isArray(value)) {
    return {
      type: 'array',
      items: value.length > 0 ? inferJsonSchema(value[0]) : { type: 'string' },
      example: value
    };
  }
  if (typeof value === 'boolean') return { type: 'boolean', example: value };
  if (typeof value === 'number') return { type: 'number', example: value };
  if (typeof value === 'object') {
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      props[k] = inferJsonSchema(v);
    }
    return {
      type: 'object',
      properties: props,
      example: value
    };
  }
  return { type: 'string', example: String(value) };
}

export function buildToolParameterSummary(tool: McpToolCatalogItem): Array<{
  name: string;
  type: string;
  example: string;
}> {
  const sample = tool.sampleInput || {};
  return Object.entries(sample).map(([name, val]) => {
    const type = Array.isArray(val)
      ? 'array'
      : val === null
      ? 'null'
      : typeof val;
    return {
      name,
      type,
      example: typeof val === 'string' ? val : JSON.stringify(val)
    };
  });
}

export function buildSwaggerEndpointCatalog(): SwaggerEndpointDoc[] {
  const coreEndpoints: SwaggerEndpointDoc[] = [
    {
      id: 'get-health',
      method: 'GET',
      path: '/api/health',
      tag: 'System',
      summary: 'بررسی سلامت سرور (Health Check)',
      description: 'وضعیت فعال‌بودن سرور Express و زمان فعلی سرور را برمی‌گرداند.',
      responses: {
        '200': 'سرور فعال است و پاسخ JSON شامل ok و timestamp برمی‌گرداند.'
      }
    },
    {
      id: 'get-openapi',
      method: 'GET',
      path: '/api/openapi.json',
      tag: 'System',
      summary: 'دریافت مشخصات رسمی OpenAPI 3.1.0 (Swagger JSON)',
      description:
        'فایل استاندارد OpenAPI 3.1.0 شامل تمام مسیرهای REST، پروتکل MCP و ۴۶ ابزار محاسباتی را برای ایمپورت در Postman یا Swagger UI برمی‌گرداند.',
      responses: {
        '200': 'سند معتبر OpenAPI 3.1.0 JSON'
      }
    },
    {
      id: 'get-market-candles',
      method: 'GET',
      path: '/api/market/candles',
      tag: 'Market Data',
      summary: 'دریافت کندل‌های OHLCV یک تایم‌فریم',
      description:
        'داده‌های واقعی بازار (کریپتو، فارکس، کالا یا بورس ایران) را برای یک نماد و تایم‌فریم مشخص برمی‌گرداند.',
      parameters: [
        { name: 'assetId', in: 'query', required: true, type: 'string', description: 'شناسه نماد (مثلاً BTCUSDT یا FOLD1)', example: 'BTCUSDT' },
        { name: 'timeframe', in: 'query', required: false, type: 'string', description: 'تایم‌فریم (1M, 1W, 1D, 4H, 1H, 15M)', example: '1D' },
        { name: 'marketType', in: 'query', required: false, type: 'string', description: 'نوع بازار (CRYPTO, FOREX, COMMODITY, TSE_IRAN)', example: 'CRYPTO' },
        { name: 'limit', in: 'query', required: false, type: 'number', description: 'تعداد کندل درخواستی', example: 120 }
      ],
      responses: {
        '200': 'آرایه کندل‌ها به همراه sourceLabel',
        '400': 'نماد یا تایم‌فریم نامعتبر',
        '502': 'خطای دریافت داده از سرور بازار'
      }
    },
    {
      id: 'get-market-multi-tf',
      method: 'GET',
      path: '/api/market/multi-tf',
      tag: 'Market Data',
      summary: 'دریافت بسته هماهنگ چندتایم‌فریمی',
      description: 'داده‌های OHLCV را به‌صورت هم‌زمان برای چندین تایم‌فریم (از ماهانه تا ۱۵ دقیقه) واکشی می‌کند.',
      parameters: [
        { name: 'assetId', in: 'query', required: true, type: 'string', description: 'شناسه نماد', example: 'BTCUSDT' },
        { name: 'timeframes', in: 'query', required: false, type: 'string', description: 'لیست تایم‌فریم‌ها جداشده با ویرگول', example: '1M,1W,1D,4H' },
        { name: 'marketType', in: 'query', required: false, type: 'string', description: 'نوع بازار', example: 'CRYPTO' }
      ],
      responses: {
        '200': 'داده چندتایم‌فریمی dataByTf',
        '400': 'پارامتر نامعتبر',
        '502': 'خطای دریافت داده'
      }
    },
    {
      id: 'get-market-search',
      method: 'GET',
      path: '/api/market/search',
      tag: 'Market Data',
      summary: 'جستجوی زنده نمادها در بازارها',
      description: 'جستجو در نمادهای Binance، Yahoo Finance و بازار بورس ایران.',
      parameters: [
        { name: 'q', in: 'query', required: true, type: 'string', description: 'عبارت جستجو (نماد یا نام فارسی/انگلیسی)', example: 'BTC' }
      ],
      responses: {
        '200': 'آرایه نتایج جستجو results',
        '500': 'خطای جستجوی نماد'
      }
    },
    {
      id: 'get-mcp-manifest',
      method: 'GET',
      path: '/api/mcp/manifest',
      tag: 'MCP Protocol',
      summary: 'دریافت مانیفست کامل MCP (ابزارها، منابع، اسکیل‌ها و پیکربندی)',
      description: 'لیست کامل ۴۶ ابزار، ۱۳ منبع، ۱۲ پرامپت/اسکیل و تنظیمات اتصال Streamable HTTP و Stdio را برمی‌گرداند.',
      responses: {
        '200': 'مانیفست کامل MCP به همراه تعداد و تنظیمات کلاینت'
      }
    },
    {
      id: 'post-mcp-execute',
      method: 'POST',
      path: '/api/mcp/execute',
      tag: 'MCP Protocol',
      summary: 'اجرای یکپارچه Tool / Resource / Prompt از طریق پل MCP',
      description: 'درخواست را از طریق `InMemoryTransport` واقعی پروتکل MCP اجرا و اعتبارسنجی Zod را اعمال می‌کند.',
      sampleBody: {
        kind: 'tool',
        name: 'market_list_presets',
        args: { marketType: 'CRYPTO' }
      },
      responses: {
        '200': 'نتیجه ساختاریافته اجرای MCP',
        '400': 'خطای اعتبارسنجی ورودی یا نام نامعتبر'
      }
    },
    {
      id: 'post-mcp-streamable',
      method: 'POST',
      path: '/mcp',
      tag: 'MCP Protocol',
      summary: 'نقطه پایانی رسمی Streamable HTTP پروتکل MCP (JSON-RPC 2.0)',
      description:
        'ارتباط رسمی کلاینت‌های MCP (مانند Claude Desktop و Cursor) برای Initialize و فراخوانی ابزارها با پشتیبانی از `Mcp-Session-Id`.',
      sampleBody: {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'swagger-explorer', version: '1.0.0' }
        }
      },
      responses: {
        '200': 'پاسخ JSON-RPC 2.0 به همراه هدر Mcp-Session-Id',
        '400': 'عدم وجود یا نامعتبر بودن Mcp-Session-Id',
        '403': 'Origin غیرمجاز'
      }
    },
    {
      id: 'get-mcp-streamable',
      method: 'GET',
      path: '/mcp',
      tag: 'MCP Protocol',
      summary: 'کانال رویدادهای SSE نشست MCP',
      description: 'باز کردن استریم SSE برای نشست فعال MCP با ارسال هدر `Mcp-Session-Id`.',
      parameters: [
        { name: 'Mcp-Session-Id', in: 'header', required: true, type: 'string', description: 'شناسه نشست فعال دریافت‌شده از POST /mcp' }
      ],
      responses: {
        '200': 'جریان SSE نشست MCP',
        '400': 'شناسه نشست نامعتبر یا مفقود'
      }
    },
    {
      id: 'delete-mcp-streamable',
      method: 'DELETE',
      path: '/mcp',
      tag: 'MCP Protocol',
      summary: 'بستن و پاکسازی نشست فعال MCP',
      description: 'نشست Streamable HTTP مشخص‌شده را به‌صورت امن می‌بندد و منابع سرور را آزاد می‌کند.',
      parameters: [
        { name: 'Mcp-Session-Id', in: 'header', required: true, type: 'string', description: 'شناسه نشست فعال برای بستن' }
      ],
      responses: {
        '200': 'نشست با موفقیت بسته شد',
        '404': 'نشست یافت نشد'
      }
    }
  ];

  const toolEndpoints: SwaggerEndpointDoc[] = MCP_TOOLS_CATALOG.map(tool => ({
    id: `tool-${tool.name}`,
    method: 'POST',
    path: `/api/mcp/tools/${tool.name}`,
    tag: 'MCP Tools (62)',
    summary: tool.title,
    description: `${tool.description}\n\nمنبع موتور: \`${tool.engineSource}\` · سطح دانه‌بندی: \`${tool.granularity}\``,
    sampleBody: tool.sampleInput,
    engineSource: tool.engineSource,
    granularity: tool.granularity,
    domain: tool.domain,
    responses: {
      '200': `خروجی ساختاریافته ابزار ${tool.name} از طریق پروتکل MCP`,
      '400': 'ورودی نامعتبر طبق اسکیما Zod'
    }
  }));

  const resourceEndpoints: SwaggerEndpointDoc[] = [
    {
      id: 'get-mcp-resources',
      method: 'GET',
      path: '/api/mcp/resources',
      tag: 'MCP Resources (18)',
      summary: 'دریافت فهرست تمام ۱۸ منبع MCP (Static & URI Templates)',
      description: 'لیست تمام منابع مستندات، قوانین، جداول مرجع و الگوهای URI را برمی‌گرداند.',
      responses: { '200': 'آرایه منابع MCP به همراه تعداد' }
    },
    {
      id: 'post-mcp-resources-read',
      method: 'POST',
      path: '/api/mcp/resources/read',
      tag: 'MCP Resources (18)',
      summary: 'خواندن محتوای هر منبع MCP بر اساس URI',
      description: 'هر منبع ثابت یا قالب‌دار (`fei://...`) را از طریق سرور واقعی MCP خوانده و برمی‌گرداند.',
      sampleBody: { uri: 'fei://registry/manifest' },
      responses: {
        '200': 'محتوای منبع MCP',
        '400': 'نشانی URI نامعتبر یا یافت‌نشده'
      }
    }
  ];

  const promptEndpoints: SwaggerEndpointDoc[] = [
    {
      id: 'get-mcp-prompts',
      method: 'GET',
      path: '/api/mcp/prompts',
      tag: 'MCP Skills & Prompts (18)',
      summary: 'دریافت فهرست تمام ۱۸ اسکیل و پرامپت MCP',
      description: 'لیست تمام اسکیل‌های ویزارد، ممیزی مستقل، متخصص الگوها و تحلیل چندتایم‌فریمی را برمی‌گرداند.',
      responses: { '200': 'آرایه اسکیل‌ها و پرامپت‌های MCP' }
    },
    ...MCP_PROMPTS_SKILLS_CATALOG.map(p => ({
      id: `prompt-${p.name}`,
      method: 'POST' as const,
      path: `/api/mcp/prompts/${p.name}`,
      tag: 'MCP Skills & Prompts (18)' as const,
      summary: p.title,
      description: p.description,
      sampleBody: p.sampleArgs,
      responses: {
        '200': `پیام‌های رندرشده اسکیل ${p.name}`,
        '400': 'پارامترهای اسکیل نامعتبر'
      }
    }))
  ];

  return [...coreEndpoints, ...toolEndpoints, ...resourceEndpoints, ...promptEndpoints];
}

export function buildFeiOpenApiSpec(serverOrigin = 'http://localhost:3000') {
  const endpoints = buildSwaggerEndpointCatalog();
  const paths: Record<string, Record<string, unknown>> = {};

  for (const ep of endpoints) {
    if (!paths[ep.path]) paths[ep.path] = {};
    const methodKey = ep.method.toLowerCase();

    const operation: Record<string, unknown> = {
      tags: [ep.tag],
      operationId: ep.id,
      summary: ep.summary,
      description: ep.description,
      responses: Object.fromEntries(
        Object.entries(ep.responses).map(([code, desc]) => [
          code,
          {
            description: desc,
            content: {
              'application/json': {
                schema: { type: 'object' }
              }
            }
          }
        ])
      )
    };

    if (ep.parameters && ep.parameters.length > 0) {
      operation.parameters = ep.parameters.map(p => ({
        name: p.name,
        in: p.in,
        required: p.required,
        description: p.description,
        schema: { type: p.type },
        ...(p.example !== undefined ? { example: p.example } : {})
      }));
    }

    if (ep.method === 'POST' && ep.sampleBody) {
      operation.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: inferJsonSchema(ep.sampleBody),
            example: ep.sampleBody
          }
        }
      };
    }

    paths[ep.path][methodKey] = operation;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: `${MCP_PROTOCOL_META.serverTitle} — REST & MCP API`,
      version: MCP_PROTOCOL_META.version,
      description: [
        'مستندات کامل REST API و پروتکل Model Context Protocol (MCP) سامانه Fractal Elliott Intelligence (FEI Studio).',
        '',
        `- تعداد ابزارهای MCP: ${MCP_TOOLS_CATALOG.length}`,
        `- تعداد منابع MCP: ${MCP_RESOURCES_CATALOG.length}`,
        `- تعداد پرامپت‌ها و اسکیل‌ها: ${MCP_PROMPTS_SKILLS_CATALOG.length}`,
        `- استاندارد پروتکل: ${MCP_PROTOCOL_META.protocolStandard}`,
        `- تضمین جریان ویزارد: ${MCP_PROTOCOL_META.workflowInvariant}`
      ].join('\n')
    },
    servers: [
      {
        url: serverOrigin,
        description: 'FEI Studio Local / Runtime Server'
      }
    ],
    tags: [
      { name: 'System', description: 'بررسی سلامت سرور و دریافت سند OpenAPI' },
      { name: 'Market Data', description: 'دریافت کندل‌های واقعی و جستجوی نمادها' },
      { name: 'MCP Protocol', description: 'پروتکل رسمی Streamable HTTP و پل اجرای زنده MCP' },
      { name: 'MCP Tools (62)', description: 'دسترسی مستقیم REST به تمام ۶۲ ابزار محاسباتی و تحلیلی الیوت' },
      { name: 'MCP Resources (18)', description: 'فهرست و خواندن تمام ۱۸ منبع مستندات و قواعد MCP' },
      { name: 'MCP Skills & Prompts (18)', description: 'فهرست و رندر تمام ۱۸ اسکیل و پرامپت تخصصی الیوت' }
    ],
    paths
  };
}

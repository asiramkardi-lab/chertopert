/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Server-side OpenAI-Compatible Provider Client (OpenAI, OpenRouter, DeepSeek, Groq, AvalAI, Ollama, vLLM, etc.)
 * Includes strict SSRF URL validation, model discovery (`/models`), JSON synthesis, and ReAct tool-calling (`/chat/completions`).
 * API keys are used strictly in outbound Authorization headers and are never logged or echoed back.
 */

export interface OpenAiCompatibleProviderConfig {
  provider: 'OPENAI_COMPATIBLE';
  baseUrl: string;
  apiKey?: string;
  model: string;
  providerName?: string;
}

export interface GeminiProviderConfig {
  provider: 'GEMINI';
  model?: string;
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  apiKey?: string;
}

export type LlmProviderConfig = GeminiProviderConfig | OpenAiCompatibleProviderConfig;

export interface OpenAiModelInfo {
  id: string;
  ownedBy?: string;
}

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface OpenAiChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface OpenAiChatCompletionResult {
  text: string;
  toolCalls: Array<{
    id: string;
    name: string;
    args: Record<string, unknown>;
  }>;
  rawAssistantToolCalls?: OpenAiChatMessage['tool_calls'];
  usage: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
  modelUsed: string;
}

const BLOCKED_HOSTS = new Set([
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
  '0.0.0.0',
  '[::]',
  '100.100.100.200'
]);

function isPrivateOrMetadataIp(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTS.has(clean)) return true;
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '::1') {
    return false; // Explicitly allowed for local Ollama / LM Studio / vLLM
  }
  if (/^169\.254\.\d+\.\d+$/.test(clean)) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(clean)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(clean)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(clean)) return true;
  if (/^fc|^fd|^fe80/i.test(clean)) return true;
  return false;
}

/**
 * Validates and normalizes an OpenAI-compatible Base URL with SSRF protection.
 * Allows https:// for public endpoints and http:// strictly for localhost/127.0.0.1.
 */
export function validateSafeOpenAiBaseUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('آدرس Base URL پروایدر نمی‌تواند خالی باشد.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('فرمت Base URL نامعتبر است. مثال صحیح: https://api.openai.com/v1');
  }

  const protocol = parsed.protocol.toLowerCase();
  const host = parsed.hostname.toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  if (protocol !== 'https:' && !(protocol === 'http:' && isLocalhost)) {
    throw new Error('برای امنیت اتصال، فقط پروتکل HTTPS (یا HTTP صرفاً برای localhost محلی) مجاز است.');
  }

  if (isPrivateOrMetadataIp(host)) {
    throw new Error('آدرس شبکه داخلی یا متادیتای ابری برای Base URL مجاز نیست.');
  }

  // Strip trailing slashes only; preserve custom path segments like /v1 or /openai/v1
  const normalized = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  return normalized;
}

export function sanitizeProviderConfig(raw: unknown): LlmProviderConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const provider = typeof obj.provider === 'string' ? obj.provider.trim().toUpperCase() : 'GEMINI';
  if (provider === 'OPENAI_COMPATIBLE') {
    const baseUrl = typeof obj.baseUrl === 'string' ? obj.baseUrl.trim().slice(0, 300) : '';
    const model = typeof obj.model === 'string' ? obj.model.trim().slice(0, 120) : '';
    const apiKey = typeof obj.apiKey === 'string' ? obj.apiKey.trim().slice(0, 400) : undefined;
    const providerName = typeof obj.providerName === 'string' ? obj.providerName.trim().slice(0, 64) : undefined;
    if (!baseUrl || !model) {
      throw new Error('برای پروایدر OpenAI-Compatible وارد کردن Base URL و انتخاب مدل الزامی است.');
    }
    const safeUrl = validateSafeOpenAiBaseUrl(baseUrl);
    return {
      provider: 'OPENAI_COMPATIBLE',
      baseUrl: safeUrl,
      apiKey: apiKey || undefined,
      model,
      providerName
    };
  }
  const geminiApiKey = typeof obj.apiKey === 'string' ? obj.apiKey.trim().slice(0, 400) : undefined;
  return {
    provider: 'GEMINI',
    model: typeof obj.model === 'string' ? obj.model.trim().slice(0, 64) : undefined,
    thinkingLevel:
      obj.thinkingLevel === 'LOW' || obj.thinkingLevel === 'MEDIUM' || obj.thinkingLevel === 'HIGH'
        ? obj.thinkingLevel
        : undefined,
    apiKey: geminiApiKey || undefined
  };
}

export function formatOpenAiProviderError(status: number, bodyText: string, providerLabel?: string): string {
  const label = providerLabel || 'پروایدر OpenAI-Compatible';
  let extracted = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'string') extracted = parsed.error;
    else if (parsed.error && typeof parsed.error.message === 'string') extracted = parsed.error.message;
    else if (typeof parsed.message === 'string') extracted = parsed.message;
  } catch {
    extracted = bodyText.slice(0, 180);
  }
  const detail = extracted ? ` (${extracted.slice(0, 180)})` : '';

  if (status === 401 || status === 403) {
    return `خطای احراز هویت در ${label}: کلید API نامعتبر است یا دسترسی به این مدل وجود ندارد.${detail}`;
  }
  if (status === 404) {
    return `مسیر یا مدل انتخاب‌شده در ${label} یافت نشد. Base URL و نام مدل را بررسی کنید.${detail}`;
  }
  if (status === 429) {
    return `محدودیت نرخ درخواست (Rate Limit / سهمیه) در ${label} پر شده است.${detail}`;
  }
  if (status >= 500) {
    return `سرور ${label} موقتاً با خطای داخلی (${status}) پاسخ داد.${detail}`;
  }
  return `خطا در ارتباط با ${label} (کد ${status}).${detail}`;
}

function parseOpenAiJsonSafely<T>(
  rawText: string,
  status: number,
  endpointUrl: string,
  providerLabel?: string
): T {
  const label = providerLabel || 'پروایدر OpenAI-Compatible';
  const trimmed = String(rawText || '').trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const isHtml =
      trimmed.startsWith('<') ||
      /^<!doctype/i.test(trimmed) ||
      /<html[\s>]/i.test(trimmed.slice(0, 240));
    if (isHtml) {
      throw new Error(
        `پروایدر ${label} به‌جای JSON یک صفحه HTML برگرداند (کد ${status} روی ${endpointUrl}). معمولاً این خطا زمانی رخ می‌دهد که انتهای Base URL فاقد «/v1» یا «/api/v1» باشد یا فایروال/پروکسی درخواست را مسدود کرده باشد.`
      );
    }
    throw new Error(
      `پاسخ دریافتی از ${label} فرمت معتبر JSON ندارد (کد ${status}).`
    );
  }
}

export async function listOpenAiCompatibleModels(
  rawBaseUrl: string,
  apiKey?: string,
  providerLabel?: string
): Promise<OpenAiModelInfo[]> {
  const safeBaseUrl = validateSafeOpenAiBaseUrl(rawBaseUrl);
  const url = `${safeBaseUrl}/models`;

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };
  if (apiKey && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(formatOpenAiProviderError(res.status, text, providerLabel));
    }

    const parsed = parseOpenAiJsonSafely<{
      data?: Array<{ id?: string; owned_by?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    }>(text, res.status, url, providerLabel);

    const rawList = Array.isArray(parsed.data)
      ? parsed.data.map(m => ({ id: String(m.id || '').trim(), ownedBy: m.owned_by }))
      : Array.isArray(parsed.models)
      ? parsed.models.map(m => ({ id: String(m.id || m.name || '').trim() }))
      : [];

    const deduped = new Map<string, OpenAiModelInfo>();
    for (const item of rawList) {
      if (item.id && !deduped.has(item.id)) {
        deduped.set(item.id, item);
      }
    }

    return Array.from(deduped.values()).sort((a, b) => a.id.localeCompare(b.id));
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`زمان انتظار برای اتصال به ${providerLabel || safeBaseUrl} به پایان رسید (Timeout 15s).`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface OpenAiConnectionTestResult {
  ok: boolean;
  baseUrl: string;
  latencyMs: number;
  modelsCount: number;
  models: OpenAiModelInfo[];
  modelChecked?: string;
  modelFoundInList?: boolean;
  chatProbeOk?: boolean;
  chatReplyPreview?: string;
  summaryFa: string;
  warningFa?: string;
}

/**
 * Performs a real live connection test against an OpenAI-Compatible provider:
 * 1) Strict SSRF Base URL validation
 * 2) Live GET /models check (measuring latency & discovering models)
 * 3) Optional lightweight POST /chat/completions live probe (max_tokens=8) to verify API Key + model execution
 */
export async function testOpenAiCompatibleConnection(params: {
  baseUrl: string;
  apiKey?: string;
  model?: string;
  providerName?: string;
}): Promise<OpenAiConnectionTestResult> {
  const startedAt = Date.now();
  const safeBaseUrl = validateSafeOpenAiBaseUrl(params.baseUrl);
  const label = params.providerName?.trim() || 'پروایدر OpenAI-Compatible';

  let models: OpenAiModelInfo[] = [];
  let modelsWarning: string | undefined;

  try {
    models = await listOpenAiCompatibleModels(safeBaseUrl, params.apiKey, label);
  } catch (err) {
    // Some OpenAI-compatible gateways disable /models but allow /chat/completions; if model was given, still probe chat!
    if (!params.model?.trim()) {
      throw err;
    }
    modelsWarning =
      err instanceof Error
        ? `مسیر /models پاسخ نداد (${err.message.slice(0, 120)})؛ تست مستقیم روی /chat/completions انجام شد.`
        : 'مسیر /models در دسترس نبود؛ تست مستقیم روی /chat/completions انجام شد.';
  }

  const candidateModel = params.model?.trim() || models[0]?.id || '';
  const modelFoundInList =
    candidateModel && models.length > 0 ? models.some(m => m.id === candidateModel) : undefined;

  let chatProbeOk: boolean | undefined;
  let chatReplyPreview: string | undefined;

  if (candidateModel) {
    const url = `${safeBaseUrl}/chat/completions`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    if (params.apiKey && params.apiKey.trim()) {
      headers.Authorization = `Bearer ${params.apiKey.trim()}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: candidateModel,
          messages: [{ role: 'user', content: 'Reply with OK only.' }],
          max_tokens: 8,
          temperature: 0
        }),
        signal: controller.signal
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(formatOpenAiProviderError(res.status, text, label));
      }
      const parsed = parseOpenAiJsonSafely<{
        choices?: Array<{ message?: { content?: string | null } }>;
      }>(text, res.status, url, label);
      chatProbeOk = true;
      chatReplyPreview = (parsed.choices?.[0]?.message?.content || 'OK').trim().slice(0, 48);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`زمان تست زنده مدل «${candidateModel}» در ${label} به پایان رسید (Timeout 18s).`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  const summaryFa = chatProbeOk
    ? `اتصال زنده با ${label} برقرار و مدل «${candidateModel}» با موفقیت پاسخ داد (${latencyMs}ms · ${models.length.toLocaleString('en-US')} مدل).`
    : `اتصال به ${label} برقرار شد (${latencyMs}ms · ${models.length.toLocaleString('en-US')} مدل شناسایی شد).`;

  return {
    ok: true,
    baseUrl: safeBaseUrl,
    latencyMs,
    modelsCount: models.length,
    models,
    modelChecked: candidateModel || undefined,
    modelFoundInList,
    chatProbeOk,
    chatReplyPreview,
    summaryFa,
    warningFa: modelsWarning
  };
}

export async function callOpenAiCompatibleChat(params: {
  config: OpenAiCompatibleProviderConfig;
  messages: OpenAiChatMessage[];
  tools?: OpenAiToolDefinition[];
  temperature?: number;
  jsonMode?: boolean;
}): Promise<OpenAiChatCompletionResult> {
  const safeBaseUrl = validateSafeOpenAiBaseUrl(params.config.baseUrl);
  const url = `${safeBaseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
  if (params.config.apiKey && params.config.apiKey.trim()) {
    headers.Authorization = `Bearer ${params.config.apiKey.trim()}`;
  }

  const body: Record<string, unknown> = {
    model: params.config.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.25
  };

  if (params.tools && params.tools.length > 0) {
    body.tools = params.tools;
    body.tool_choice = 'auto';
  }
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    let res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });

    // Some OpenAI-compatible gateways reject response_format: json_object; retry cleanly without it
    if (!res.ok && params.jsonMode && res.status === 400) {
      const retryBody = { ...body };
      delete retryBody.response_format;
      res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(retryBody),
        signal: controller.signal
      });
    }

    const text = await res.text();
    if (!res.ok) {
      throw new Error(formatOpenAiProviderError(res.status, text, params.config.providerName));
    }

    const parsed = parseOpenAiJsonSafely<{
      model?: string;
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenAiChatMessage['tool_calls'];
        };
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    }>(text, res.status, url, params.config.providerName);

    const msg = parsed.choices?.[0]?.message;
    const rawToolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];
    const parsedToolCalls = rawToolCalls
      .filter(tc => tc && tc.function && typeof tc.function.name === 'string')
      .map(tc => {
        let args: Record<string, unknown> = {};
        try {
          const parsedArgs = JSON.parse(tc.function.arguments || '{}');
          if (parsedArgs && typeof parsedArgs === 'object') {
            args = parsedArgs as Record<string, unknown>;
          }
        } catch {
          args = {};
        }
        return {
          id: tc.id || `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: tc.function.name,
          args
        };
      });

    return {
      text: typeof msg?.content === 'string' ? msg.content : '',
      toolCalls: parsedToolCalls,
      rawAssistantToolCalls: rawToolCalls.length > 0 ? rawToolCalls : undefined,
      usage: {
        promptTokenCount: parsed.usage?.prompt_tokens ?? 0,
        candidatesTokenCount: parsed.usage?.completion_tokens ?? 0,
        totalTokenCount: parsed.usage?.total_tokens ?? 0
      },
      modelUsed: parsed.model || params.config.model
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        `پاسخ‌دهی ${params.config.providerName || 'پروایدر انتخابی'} بیش از ۴۵ ثانیه طول کشید (Timeout).`
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

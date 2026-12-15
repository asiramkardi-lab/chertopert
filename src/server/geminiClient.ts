/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Server-Side Shared Google Gemini Client (@google/genai)
 * Strictly server-side only — never import this module from client/browser code.
 */

import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const ALLOWED_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite'
] as const;

export type AllowedGeminiModel = (typeof ALLOWED_GEMINI_MODELS)[number];

let cachedClient: GoogleGenAI | null = null;
let cachedKeySignature = '';

export function isGeminiConfigured(overrideApiKey?: string): boolean {
  if (overrideApiKey && overrideApiKey.trim().length > 0) return true;
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function getGeminiClient(overrideApiKey?: string): GoogleGenAI {
  const customKey = overrideApiKey?.trim();
  if (customKey) {
    return new GoogleGenAI({
      apiKey: customKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      'کلید اتصال Google Gemini تنظیم نشده است. می‌توانید در پنجره تنظیمات هوش مصنوعی کلید API گوگل را وارد کنید یا کلید GEMINI_API_KEY را در سرور تنظیم نمایید.',
      503,
      'API_KEY_MISSING'
    );
  }
  if (!cachedClient || cachedKeySignature !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
    cachedKeySignature = apiKey;
  }
  return cachedClient;
}

export function resolveSafeGeminiModel(requested?: string): AllowedGeminiModel {
  if (requested && (ALLOWED_GEMINI_MODELS as readonly string[]).includes(requested)) {
    return requested as AllowedGeminiModel;
  }
  return DEFAULT_GEMINI_MODEL;
}

export function resolveThinkingLevel(
  level?: string,
  model: AllowedGeminiModel = DEFAULT_GEMINI_MODEL
): ThinkingLevel | undefined {
  if (model === 'gemini-3.5-flash-lite') {
    return undefined;
  }
  const normalized = (level || 'MEDIUM').toUpperCase();
  if (normalized === 'LOW') return ThinkingLevel.LOW;
  if (normalized === 'HIGH') return ThinkingLevel.HIGH;
  return ThinkingLevel.MEDIUM;
}

export class GeminiApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function formatGeminiError(err: unknown): GeminiApiError {
  if (err instanceof GeminiApiError) return err;
  const raw = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return new GeminiApiError(
      'احراز هویت Google Gemini با خطا مواجه شد. لطفاً وضعیت کلید API را در بخش Settings > Secrets بررسی کنید.',
      403,
      'API_KEY_INVALID'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new GeminiApiError(
      'سهمیه فراخوانی Google Gemini موقتاً پر شده است (429). چند لحظه بعد مجدداً تلاش کنید یا وضعیت سهمیه را در Settings > Secrets بررسی کنید.',
      429,
      'RESOURCE_EXHAUSTED'
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new GeminiApiError(
      'مدل انتخاب‌شده در Google Gemini در دسترس نیست (404). مدل پیش‌فرض gemini-4-hydrogen استفاده می‌شود.',
      404,
      'MODEL_NOT_FOUND'
    );
  }
  return new GeminiApiError(
    `خطا در ارتباط با سرویس Google Gemini: ${raw.slice(0, 220)}`,
    502,
    'UPSTREAM_ERROR'
  );
}

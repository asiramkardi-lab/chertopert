/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Client-side persistence for AI Provider Preferences (Google Gemini default + User-configured OpenAI-Compatible providers).
 * Note: Google Gemini uses server-side environment credentials and never stores or prompts for a Gemini API key here.
 */

import type {
  ActiveProviderRequestPayload,
  AiProviderSettingsState,
  OpenAiCompatibleProfile
} from '../types/aiForecast';

const STORAGE_KEY = 'fei_ai_provider_settings_v1';

export interface OpenAiProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  suggestedModel: string;
  requiresKey: boolean;
  hintFa: string;
}

export const OPENAI_PROVIDER_PRESETS: ReadonlyArray<OpenAiProviderPreset> = [
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    suggestedModel: 'gpt-4o',
    requiresKey: true,
    hintFa: 'سرویس رسمی OpenAI (GPT-4o / o3-mini / GPT-4.1)'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    suggestedModel: 'openai/gpt-4o-mini',
    requiresKey: true,
    hintFa: 'دسترسی یکپارچه به صدها مدل Claude، GPT، DeepSeek و Qwen'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    suggestedModel: 'deepseek-chat',
    requiresKey: true,
    hintFa: 'مدل‌های DeepSeek Chat و DeepSeek Reasoner'
  },
  {
    id: 'groq',
    name: 'Groq Cloud',
    baseUrl: 'https://api.groq.com/openai/v1',
    suggestedModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
    hintFa: 'اجرای فوق‌سریع Llama و Qwen سازگار با OpenAI API'
  },
  {
    id: 'avalai',
    name: 'AvalAI',
    baseUrl: 'https://api.avalai.ir/v1',
    suggestedModel: 'gpt-4o-mini',
    requiresKey: true,
    hintFa: 'درگاه یکپارچه مدل‌های هوشمند سازگار با OpenAI'
  },
  {
    id: 'ollama',
    name: 'Ollama (محلی)',
    baseUrl: 'http://localhost:11434/v1',
    suggestedModel: 'qwen2.5:14b',
    requiresKey: false,
    hintFa: 'اجرای مدل محلی روی سیستم بدون نیاز به API Key'
  }
];

export const DEFAULT_AI_PROVIDER_SETTINGS: AiProviderSettingsState = {
  activeProvider: 'GEMINI',
  geminiModel: 'gemini-4-hydrogen',
  geminiThinkingLevel: 'MEDIUM',
  geminiApiKey: '',
  activeOpenAiProfileId: null,
  openAiProfiles: []
};

export function loadAiProviderSettings(): AiProviderSettingsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_AI_PROVIDER_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_PROVIDER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AiProviderSettingsState>;
    const profiles: OpenAiCompatibleProfile[] = Array.isArray(parsed.openAiProfiles)
      ? parsed.openAiProfiles
          .filter(p => p && typeof p.id === 'string' && typeof p.baseUrl === 'string')
          .slice(0, 12)
          .map(p => ({
            id: p.id,
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'OpenAI-Compatible',
            baseUrl: p.baseUrl.trim(),
            apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
            selectedModel: typeof p.selectedModel === 'string' ? p.selectedModel.trim() : '',
            cachedModels: Array.isArray(p.cachedModels) ? p.cachedModels.filter(m => typeof m === 'string').slice(0, 200) : [],
            lastTestedAt: typeof p.lastTestedAt === 'number' ? p.lastTestedAt : undefined
          }))
      : [];

    const activeOpenAiProfileId =
      typeof parsed.activeOpenAiProfileId === 'string' && profiles.some(p => p.id === parsed.activeOpenAiProfileId)
        ? parsed.activeOpenAiProfileId
        : profiles[0]?.id ?? null;

    const activeProvider =
      parsed.activeProvider === 'OPENAI_COMPATIBLE' && activeOpenAiProfileId ? 'OPENAI_COMPATIBLE' : 'GEMINI';

    return {
      activeProvider,
      geminiModel:
        typeof parsed.geminiModel === 'string' && parsed.geminiModel.trim()
          ? parsed.geminiModel.trim()
          : DEFAULT_AI_PROVIDER_SETTINGS.geminiModel,
      geminiThinkingLevel:
        parsed.geminiThinkingLevel === 'LOW' ||
        parsed.geminiThinkingLevel === 'MEDIUM' ||
        parsed.geminiThinkingLevel === 'HIGH'
          ? parsed.geminiThinkingLevel
          : 'MEDIUM',
      geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey.trim() : '',
      activeOpenAiProfileId,
      openAiProfiles: profiles
    };
  } catch {
    return { ...DEFAULT_AI_PROVIDER_SETTINGS };
  }
}

export function saveAiProviderSettings(state: AiProviderSettingsState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveActiveProviderPayload(
  settings: AiProviderSettingsState
): {
  payload: ActiveProviderRequestPayload;
  displayProvider: string;
  displayModel: string;
} {
  if (settings.activeProvider === 'OPENAI_COMPATIBLE' && settings.activeOpenAiProfileId) {
    const profile = settings.openAiProfiles.find(p => p.id === settings.activeOpenAiProfileId);
    if (profile && profile.baseUrl && profile.selectedModel) {
      return {
        payload: {
          provider: 'OPENAI_COMPATIBLE',
          baseUrl: profile.baseUrl,
          apiKey: profile.apiKey,
          model: profile.selectedModel,
          providerName: profile.name
        },
        displayProvider: profile.name,
        displayModel: profile.selectedModel
      };
    }
  }

  const customGeminiKey = settings.geminiApiKey?.trim() || undefined;

  return {
    payload: {
      provider: 'GEMINI',
      model: settings.geminiModel,
      thinkingLevel: settings.geminiThinkingLevel,
      ...(customGeminiKey ? { apiKey: customGeminiKey } : {})
    },
    displayProvider: 'Google Gemini',
    displayModel: settings.geminiModel
  };
}

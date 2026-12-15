/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AI Provider & Model Settings Modal.
 * Supports server-managed Google Gemini (no API key entry required) AND custom OpenAI-Compatible providers
 * (OpenAI, OpenRouter, DeepSeek, Groq, AvalAI, Ollama, vLLM, etc.) with live `/models` discovery.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import type {
  AiProviderSettingsState,
  GeminiThinkingLevel,
  OpenAiCompatibleProfile,
  OpenAiConnectionTestResponseDto
} from '../types/aiForecast';
import { parseJsonResponseSafely } from '../utils/safeFetchJson';
import { OPENAI_PROVIDER_PRESETS } from '../utils/aiProviderSettingsStorage';

interface AiProviderSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AiProviderSettingsState;
  geminiModels: string[];
  geminiConfigured: boolean;
  onSaveSettings: (next: AiProviderSettingsState) => void;
}

export const AiProviderSettingsModal: React.FC<AiProviderSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  geminiModels,
  geminiConfigured,
  onSaveSettings
}) => {
  const [draft, setDraft] = useState<AiProviderSettingsState>(settings);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(settings.activeOpenAiProfileId);

  // Editor form state for selected or new OpenAI-Compatible profile
  const [nameInput, setNameInput] = useState('');
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [selectedModelInput, setSelectedModelInput] = useState('');
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [modelSearch, setModelSearch] = useState('');
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [isLiveTesting, setIsLiveTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testSuccessMsg, setTestSuccessMsg] = useState<string | null>(null);
  const [liveTestResult, setLiveTestResult] = useState<OpenAiConnectionTestResponseDto | null>(null);

  // Google Gemini optional API Key + live test state
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState(settings.geminiApiKey || '');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [isTestingGemini, setIsTestingGemini] = useState(false);
  const [geminiTestError, setGeminiTestError] = useState<string | null>(null);
  const [geminiTestSuccess, setGeminiTestSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(settings);
    setGeminiApiKeyInput(settings.geminiApiKey || '');
    setShowGeminiKey(false);
    setGeminiTestError(null);
    setGeminiTestSuccess(null);
    const activeProfile =
      settings.openAiProfiles.find(p => p.id === settings.activeOpenAiProfileId) || settings.openAiProfiles[0] || null;
    if (activeProfile) {
      setEditingProfileId(activeProfile.id);
      setNameInput(activeProfile.name);
      setBaseUrlInput(activeProfile.baseUrl);
      setApiKeyInput(activeProfile.apiKey);
      setSelectedModelInput(activeProfile.selectedModel);
      setFetchedModels(activeProfile.cachedModels || []);
    } else {
      const preset = OPENAI_PROVIDER_PRESETS[0];
      setEditingProfileId(null);
      setNameInput(preset.name);
      setBaseUrlInput(preset.baseUrl);
      setApiKeyInput('');
      setSelectedModelInput(preset.suggestedModel);
      setFetchedModels([]);
    }
    setShowKey(false);
    setModelSearch('');
    setTestError(null);
    setTestSuccessMsg(null);
    setLiveTestResult(null);
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return fetchedModels.slice(0, 80);
    return fetchedModels.filter(m => m.toLowerCase().includes(q)).slice(0, 80);
  }, [fetchedModels, modelSearch]);

  if (!isOpen) return null;

  const loadProfileIntoForm = (profile: OpenAiCompatibleProfile) => {
    setEditingProfileId(profile.id);
    setNameInput(profile.name);
    setBaseUrlInput(profile.baseUrl);
    setApiKeyInput(profile.apiKey);
    setSelectedModelInput(profile.selectedModel);
    setFetchedModels(profile.cachedModels || []);
    setShowKey(false);
    setTestError(null);
    setTestSuccessMsg(null);
    setLiveTestResult(null);
  };

  const handleStartNewProfile = () => {
    const preset = OPENAI_PROVIDER_PRESETS[1]; // OpenRouter default for new custom slot
    setEditingProfileId(null);
    setNameInput(preset.name);
    setBaseUrlInput(preset.baseUrl);
    setApiKeyInput('');
    setSelectedModelInput(preset.suggestedModel);
    setFetchedModels([]);
    setShowKey(false);
    setTestError(null);
    setTestSuccessMsg(null);
    setLiveTestResult(null);
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = OPENAI_PROVIDER_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    setNameInput(preset.name);
    setBaseUrlInput(preset.baseUrl);
    setSelectedModelInput(preset.suggestedModel);
    setTestError(null);
    setTestSuccessMsg(null);
    setLiveTestResult(null);
  };

  const handleFetchModels = async () => {
    const cleanUrl = baseUrlInput.trim();
    if (!cleanUrl) {
      setTestError('لطفاً ابتدا آدرس Base URL پروایدر را وارد کنید.');
      return;
    }
    setIsFetchingModels(true);
    setTestError(null);
    setTestSuccessMsg(null);
    try {
      const res = await fetch('/api/ai/openai/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: cleanUrl,
          apiKey: apiKeyInput.trim() || undefined,
          providerName: nameInput.trim() || undefined
        })
      });
      const data = await parseJsonResponseSafely<{
        ok?: boolean;
        error?: string;
        models?: Array<{ id: string }>;
      }>(res, 'سرویس دریافت لیست مدل‌ها');
      if (!res.ok || !data.ok || !Array.isArray(data.models)) {
        setTestError(data.error || 'خطا در اتصال یا دریافت لیست مدل‌ها از پروایدر');
        return;
      }
      const ids = data.models.map(m => m.id).filter(Boolean);
      setFetchedModels(ids);
      if (ids.length > 0 && (!selectedModelInput.trim() || !ids.includes(selectedModelInput.trim()))) {
        setSelectedModelInput(ids[0]);
      }
      setTestSuccessMsg(
        ids.length > 0
          ? `لیست مدل‌ها دریافت شد · ${ids.length.toLocaleString('en-US')} مدل آماده انتخاب است.`
          : 'مسیر /models پاسخ داد اما لیست مدل‌ها خالی بود؛ می‌توانید نام مدل را دستی وارد کرده و تست اتصال زنده بزنید.'
      );
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'خطا در ارتباط با سرور برای دریافت لیست مدل‌ها');
    } finally {
      setIsFetchingModels(false);
    }
  };

  const handleLiveConnectionTest = async () => {
    const cleanUrl = baseUrlInput.trim();
    if (!cleanUrl) {
      setTestError('لطفاً ابتدا آدرس Base URL پروایدر را وارد کنید.');
      return;
    }
    setIsLiveTesting(true);
    setTestError(null);
    setTestSuccessMsg(null);
    setLiveTestResult(null);
    try {
      const res = await fetch('/api/ai/openai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: cleanUrl,
          apiKey: apiKeyInput.trim() || undefined,
          model: selectedModelInput.trim() || undefined,
          providerName: nameInput.trim() || undefined
        })
      });
      const data = await parseJsonResponseSafely<OpenAiConnectionTestResponseDto>(
        res,
        'سرویس تست اتصال زنده'
      );
      if (!res.ok || !data.ok) {
        setTestError(data.error || 'تست اتصال زنده ناموفق بود.');
        return;
      }
      if (Array.isArray(data.models) && data.models.length > 0) {
        const ids = data.models.map(m => m.id).filter(Boolean);
        setFetchedModels(ids);
        if (!selectedModelInput.trim() && ids[0]) {
          setSelectedModelInput(ids[0]);
        }
      }
      setLiveTestResult(data);
      setTestSuccessMsg(data.summaryFa || 'تست اتصال زنده با موفقیت انجام شد.');
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'خطا در اجرای تست اتصال زنده با پروایدر');
    } finally {
      setIsLiveTesting(false);
    }
  };

  const handleDeleteProfile = (id: string) => {
    const remaining = draft.openAiProfiles.filter(p => p.id !== id);
    const nextActiveProfileId =
      draft.activeOpenAiProfileId === id ? remaining[0]?.id ?? null : draft.activeOpenAiProfileId;
    const nextDraft: AiProviderSettingsState = {
      ...draft,
      openAiProfiles: remaining,
      activeOpenAiProfileId: nextActiveProfileId,
      activeProvider: remaining.length === 0 && draft.activeProvider === 'OPENAI_COMPATIBLE' ? 'GEMINI' : draft.activeProvider
    };
    setDraft(nextDraft);
    onSaveSettings(nextDraft);
    if (editingProfileId === id) {
      if (remaining[0]) loadProfileIntoForm(remaining[0]);
      else handleStartNewProfile();
    }
  };

  const handleTestGeminiConnection = async () => {
    setIsTestingGemini(true);
    setGeminiTestError(null);
    setGeminiTestSuccess(null);
    try {
      const res = await fetch('/api/ai/gemini/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: geminiApiKeyInput.trim() || undefined,
          model: draft.geminiModel
        })
      });
      const data = await parseJsonResponseSafely<{
        ok?: boolean;
        error?: string;
        summaryFa?: string;
      }>(res, 'سرویس تست اتصال Google Gemini');
      if (!res.ok || !data.ok) {
        setGeminiTestError(data.error || 'تست اتصال Google Gemini ناموفق بود.');
        return;
      }
      setGeminiTestSuccess(data.summaryFa || 'اتصال زنده به Google Gemini با موفقیت برقرار شد.');
    } catch (err) {
      setGeminiTestError(err instanceof Error ? err.message : 'خطا در تست اتصال Google Gemini');
    } finally {
      setIsTestingGemini(false);
    }
  };

  const handleSaveAndActivateGemini = () => {
    const next: AiProviderSettingsState = {
      ...draft,
      activeProvider: 'GEMINI',
      geminiApiKey: geminiApiKeyInput.trim()
    };
    onSaveSettings(next);
    onClose();
  };

  const handleSaveAndActivateOpenAi = () => {
    const cleanUrl = baseUrlInput.trim();
    const cleanModel = selectedModelInput.trim();
    const cleanName = nameInput.trim() || 'OpenAI-Compatible';

    if (!cleanUrl) {
      setTestError('آدرس Base URL نمی‌تواند خالی باشد.');
      return;
    }
    if (!cleanModel) {
      setTestError('لطفاً یک مدل از لیست انتخاب کنید یا شناسه مدل را وارد نمایید.');
      return;
    }

    const profileId = editingProfileId || `oai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextProfile: OpenAiCompatibleProfile = {
      id: profileId,
      name: cleanName,
      baseUrl: cleanUrl,
      apiKey: apiKeyInput.trim(),
      selectedModel: cleanModel,
      cachedModels: fetchedModels,
      lastTestedAt: liveTestResult?.ok || testSuccessMsg ? Date.now() : undefined,
      lastLatencyMs: liveTestResult?.latencyMs
    };

    const existingIdx = draft.openAiProfiles.findIndex(p => p.id === profileId);
    const nextProfiles =
      existingIdx >= 0
        ? draft.openAiProfiles.map(p => (p.id === profileId ? nextProfile : p))
        : [nextProfile, ...draft.openAiProfiles].slice(0, 12);

    const nextState: AiProviderSettingsState = {
      ...draft,
      activeProvider: 'OPENAI_COMPATIBLE',
      activeOpenAiProfileId: profileId,
      openAiProfiles: nextProfiles
    };
    onSaveSettings(nextState);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="تنظیمات مدل و پروایدر هوش مصنوعی"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
        dir="rtl"
      >
        {/* Modal Header */}
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-600/12 dark:bg-violet-500/15 border border-violet-500/25 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <Cpu className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                تنظیمات پروایدر و مدل هوش مصنوعی
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                انتخاب بین Google Gemini (سرور مدیریت‌شده) یا هر سرویس OpenAI-Compatible با Base URL و کلید دلخواه
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره تنظیمات"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Provider Kind Segmented Switcher */}
        <div className="shrink-0 px-5 pt-3.5">
          <div
            role="tablist"
            aria-label="نوع پروایدر هوش مصنوعی"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              data-testid="provider-tab-gemini"
              aria-selected={draft.activeProvider === 'GEMINI'}
              onClick={() => setDraft(prev => ({ ...prev, activeProvider: 'GEMINI' }))}
              className={`min-h-[38px] flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.activeProvider === 'GEMINI'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
              <span>Google Gemini (پیش‌فرض سرور)</span>
            </button>

            <button
              type="button"
              role="tab"
              data-testid="provider-tab-openai"
              aria-selected={draft.activeProvider === 'OPENAI_COMPATIBLE'}
              onClick={() => setDraft(prev => ({ ...prev, activeProvider: 'OPENAI_COMPATIBLE' }))}
              className={`min-h-[38px] flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.activeProvider === 'OPENAI_COMPATIBLE'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>پروایدرهای OpenAI-Compatible</span>
              {draft.openAiProfiles.length > 0 && (
                <span className="font-mono tabular-nums text-[10px] opacity-75">({draft.openAiProfiles.length})</span>
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {draft.activeProvider === 'GEMINI' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                <Server className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {geminiApiKeyInput.trim()
                      ? 'اتصال با کلید API اختصاصی Google Gemini (ارسال امن از مسیر سرور)'
                      : geminiConfigured
                      ? 'اتصال با کلید پیش‌فرض سرور (متصل و آماده)'
                      : 'در انتظار وارد کردن کلید API گوگل'}
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    می‌توانید کلید Google AI Studio (Gemini API Key) خود را در کادر زیر وارد کنید؛ در صورت خالی بودن، به‌صورت خودکار از کلید پیش‌فرض سرور استفاده می‌شود.
                  </p>
                </div>
              </div>

              {/* Google Gemini API Key Field + Live Test */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="gemini-api-key-input"
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-violet-500" />
                    <span>کلید API گوگل (Gemini API Key)</span>
                  </label>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    {geminiConfigured ? 'اختیاری (دارای پیش‌فرض سرور)' : 'الزامی برای اجرا'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      id="gemini-api-key-input"
                      data-testid="gemini-api-key-input"
                      type={showGeminiKey ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="off"
                      spellCheck={false}
                      value={geminiApiKeyInput}
                      onChange={e => {
                        setGeminiApiKeyInput(e.target.value);
                        setGeminiTestError(null);
                        setGeminiTestSuccess(null);
                      }}
                      placeholder="AIzaSy... (خالی = استفاده از کلید پیش‌فرض سرور)"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 pl-9 font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-violet-500 dark:focus:border-violet-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(v => !v)}
                      aria-label={showGeminiKey ? 'مخفی کردن کلید Gemini' : 'نمایش کلید Gemini'}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="gemini-live-test-btn"
                    onClick={handleTestGeminiConnection}
                    disabled={isTestingGemini}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-300 dark:border-violet-500/40 bg-violet-50 hover:bg-violet-100 dark:bg-violet-500/15 dark:hover:bg-violet-500/25 text-violet-700 dark:text-violet-200 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-60"
                  >
                    {isTestingGemini ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5" />
                    )}
                    <span>تست اتصال زنده</span>
                  </button>
                </div>

                {geminiTestError && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-700 dark:text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                    <span>{geminiTestError}</span>
                  </div>
                )}

                {geminiTestSuccess && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-700 dark:text-emerald-200 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                    <span>{geminiTestSuccess}</span>
                  </div>
                )}
              </div>

              {/* Gemini Model Selector Cards */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  انتخاب مدل Google Gemini
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {geminiModels.map(m => {
                    const selected = draft.geminiModel === m;
                    const isFast = m.includes('lite') || m.includes('flash');
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDraft(prev => ({ ...prev, geminiModel: m }))}
                        className={`text-right p-3 rounded-xl border transition-all ${
                          selected
                            ? 'bg-violet-600/8 border-violet-500 ring-1 ring-violet-500/30'
                            : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span dir="ltr" className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                            {m}
                          </span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {isFast
                            ? 'پاسخ‌دهی سریع‌تر با هزینه پردازشی کمتر برای بررسی‌های پرتکرار'
                            : 'مدل پیشرفته اصلی برای استدلال عمیق فرکتالی، ReAct و ممیزی ۱۹ جلسه'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Thinking Depth */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  عمق استدلال (Thinking Level)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'LOW', title: 'سریع (LOW)', desc: 'پاسخ فوری و خلاصه' },
                      { id: 'MEDIUM', title: 'متعادل (MEDIUM)', desc: 'پیشنهادی برای تحلیل روزمره' },
                      { id: 'HIGH', title: 'عمیق (HIGH)', desc: 'استدلال چندلایه فرکتالی' }
                    ] as Array<{ id: GeminiThinkingLevel; title: string; desc: string }>
                  ).map(opt => {
                    const active = draft.geminiThinkingLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft(prev => ({ ...prev, geminiThinkingLevel: opt.id }))}
                        className={`p-2.5 rounded-xl border text-right transition-colors ${
                          active
                            ? 'bg-violet-600/8 border-violet-500 text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Saved OpenAI-Compatible Profiles Strip */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    پروفایل‌های ذخیره‌شده
                  </span>
                  <button
                    type="button"
                    onClick={handleStartNewProfile}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>پروایدر جدید</span>
                  </button>
                </div>

                {draft.openAiProfiles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {draft.openAiProfiles.map(profile => {
                      const isEditing = editingProfileId === profile.id;
                      const isCurrentlyActive =
                        settings.activeProvider === 'OPENAI_COMPATIBLE' && settings.activeOpenAiProfileId === profile.id;
                      return (
                        <div
                          key={profile.id}
                          className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg border text-xs transition-colors ${
                            isEditing
                              ? 'bg-indigo-600/10 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => loadProfileIntoForm(profile)}
                            className="flex items-center gap-1.5 font-semibold"
                          >
                            {isCurrentlyActive && <Check className="w-3 h-3 text-emerald-500 shrink-0" />}
                            <span>{profile.name}</span>
                            <span dir="ltr" className="font-mono text-[10px] opacity-75 max-w-[120px] truncate">
                              {profile.selectedModel}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProfile(profile.id)}
                            aria-label={`حذف پروفایل ${profile.name}`}
                            className="p-0.5 rounded hover:bg-rose-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Provider Presets */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  پرکردن سریع از الگوهای آماده:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {OPENAI_PROVIDER_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.hintFa}
                      onClick={() => handleApplyPreset(preset.id)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                        baseUrlInput.trim() === preset.baseUrl
                          ? 'bg-indigo-600/10 border-indigo-500/50 text-indigo-700 dark:text-indigo-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Connection Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    نام نمایشی پروایدر
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={e => setNameInput(e.target.value)}
                    placeholder="مثلاً OpenRouter یا AvalAI"
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Base URL (سازگار با OpenAI v1)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    data-testid="openai-baseurl-input"
                    value={baseUrlInput}
                    onChange={e => setBaseUrlInput(e.target.value)}
                    placeholder="https://api.openai.com/v1"
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* API Key + Fetch Models CTA */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-indigo-500" />
                    <span>API Key پروایدر</span>
                  </label>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    برای Ollama محلی می‌تواند خالی بماند · از طریق پروکسی امن سرور ارسال می‌شود
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showKey ? 'text' : 'password'}
                      dir="ltr"
                      data-testid="openai-apikey-input"
                      autoComplete="off"
                      value={apiKeyInput}
                      onChange={e => setApiKeyInput(e.target.value)}
                      placeholder="sk-..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey(s => !s)}
                      aria-label={showKey ? 'مخفی کردن کلید' : 'نمایش کلید'}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="fetch-openai-models-btn"
                    disabled={isFetchingModels || isLiveTesting || !baseUrlInput.trim()}
                    onClick={() => void handleFetchModels()}
                    className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {isFetchingModels ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>دریافت لیست مدل‌ها</span>
                  </button>

                  <button
                    type="button"
                    data-testid="live-test-openai-btn"
                    disabled={isLiveTesting || isFetchingModels || !baseUrlInput.trim()}
                    onClick={() => void handleLiveConnectionTest()}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {isLiveTesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5" />
                    )}
                    <span>تست اتصال زنده</span>
                  </button>
                </div>
              </div>

              {/* Feedback & Live Connection Telemetry Card */}
              {testError && (
                <div
                  data-testid="openai-test-error"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{testError}</span>
                </div>
              )}

              {liveTestResult && liveTestResult.ok ? (
                <div
                  data-testid="openai-live-test-card"
                  className="rounded-xl border border-emerald-500/35 bg-emerald-500/8 p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>تست اتصال زنده موفق بود</span>
                    </div>
                    {typeof liveTestResult.latencyMs === 'number' && (
                      <span
                        dir="ltr"
                        className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                      >
                        <Activity className="w-3 h-3" />
                        {liveTestResult.latencyMs} ms
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                    {liveTestResult.summaryFa}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 border border-emerald-500/20 px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">احراز هویت و سرور</div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-300">متصل و معتبر</div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 border border-emerald-500/20 px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">مدل بررسی‌شده</div>
                      <div dir="ltr" className="font-mono font-bold text-slate-900 dark:text-white truncate">
                        {liveTestResult.modelChecked || '—'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 border border-emerald-500/20 px-2.5 py-1.5">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">پاسخ زنده مدل</div>
                      <div dir="ltr" className="font-mono font-bold text-indigo-700 dark:text-indigo-300 truncate">
                        {liveTestResult.chatProbeOk
                          ? `"${liveTestResult.chatReplyPreview || 'OK'}"`
                          : `${(liveTestResult.modelsCount ?? 0).toLocaleString('en-US')} models`}
                      </div>
                    </div>
                  </div>
                  {liveTestResult.warningFa && (
                    <p className="text-[10.5px] text-amber-700 dark:text-amber-300">{liveTestResult.warningFa}</p>
                  )}
                </div>
              ) : (
                testSuccessMsg && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{testSuccessMsg}</span>
                  </div>
                )
              )}

              {/* Model Picker & Manual Override */}
              <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      مدل انتخاب‌شده (قابل انتخاب از لیست یا ورود دستی)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      data-testid="openai-model-input"
                      value={selectedModelInput}
                      onChange={e => setSelectedModelInput(e.target.value)}
                      placeholder="gpt-4o / deepseek-chat / ..."
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {fetchedModels.length > 0 && (
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        فیلتر در {fetchedModels.length.toLocaleString('en-US')} مدل دریافت‌شده
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={modelSearch}
                          onChange={e => setModelSearch(e.target.value)}
                          placeholder="جستجو در نام مدل‌ها..."
                          className="w-full h-9 pr-8 pl-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {filteredModels.length > 0 && (
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40">
                    {filteredModels.map(modelId => {
                      const isPicked = selectedModelInput.trim() === modelId;
                      return (
                        <button
                          key={modelId}
                          type="button"
                          onClick={() => setSelectedModelInput(modelId)}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                            isPicked
                              ? 'bg-indigo-600/12 text-indigo-700 dark:text-indigo-300 font-bold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <span dir="ltr" className="font-mono truncate">
                            {modelId}
                          </span>
                          {isPicked && <Check className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            انصراف
          </button>

          {draft.activeProvider === 'GEMINI' ? (
            <button
              type="button"
              data-testid="save-gemini-provider-btn"
              onClick={handleSaveAndActivateGemini}
              className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>ذخیره و فعال‌سازی Google Gemini</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="save-openai-provider-btn"
              onClick={handleSaveAndActivateOpenAi}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>ذخیره و فعال‌سازی این پروایدر</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

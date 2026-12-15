/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Redesigned AI Intelligence Hub & Specialist Elliott Copilot Workspace.
 * Combines Multi-Timeframe Elliott Forecaster (15M -> 1M), Bi-Directional Live Wizard Sync,
 * OpenAI-Compatible + Google Gemini Provider Switcher, and ReAct/LangGraph MCP Copilot Chat
 * with calm visual hierarchy and progressive disclosure.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Anchor,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  Filter,
  GitBranch,
  Layers,
  LayoutGrid,
  Loader2,
  MessageSquare,
  PanelLeft,
  PanelRight,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wand2,
  Wrench,
  X,
  XCircle
} from 'lucide-react';
import type { MarketAssetConfig } from '../data/sampleMarketData';
import type { MarketType, WaveScenario } from '../types/elliott';
import type { WizardAssetDraftPayload } from '../engine/draftStorage';
import { summarizeWizardDraftForAi } from '../engine/aiWizardSyncEngine';
import {
  loadAiProviderSettings,
  resolveActiveProviderPayload,
  saveAiProviderSettings
} from '../utils/aiProviderSettingsStorage';
import { parseJsonResponseSafely } from '../utils/safeFetchJson';
import { AiProviderSettingsModal } from './AiProviderSettingsModal';
import type {
  AgentGraphNodeIdDto,
  AgentSkillPresetDto,
  AgentToolCallDto,
  AiCapabilitiesDto,
  AiChatApiResponse,
  AiChatConclusionDto,
  AiForecastApiResponse,
  AiProviderSettingsState,
  AiWizardSyncCommand,
  AiWizardSyncEvent,
  LangfuseSpanDto,
  MultiTimeframeAiSynthesisDto,
  MultiTimeframeForecastDto,
  TimeframeForecastRowDto,
  TradeActionSignal
} from '../types/aiForecast';

interface MarketSearchHit {
  assetId: string;
  symbol: string;
  name: string;
  marketType: MarketType;
}

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  traceId?: string;
  model?: string;
  providerLabel?: string;
  thinkingLevel?: string;
  activeSkillId?: string;
  graphPath?: AgentGraphNodeIdDto[];
  spans?: LangfuseSpanDto[];
  toolCalls?: AgentToolCallDto[];
  forecastAttachment?: MultiTimeframeForecastDto | null;
  appliedWizardCommands?: AiWizardSyncCommand[];
  usageMetadata?: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
  totalDurationMs?: number;
  isError?: boolean;
}

export interface AiForecasterAndChatWorkspaceProps {
  currentAsset: MarketAssetConfig;
  allAssets: MarketAssetConfig[];
  activeTimeframe: string;
  activeScenario?: WaveScenario | null;
  currentPrice?: number;
  wizardDraft?: WizardAssetDraftPayload | null;
  wizardSyncJournal: AiWizardSyncEvent[];
  providerSettings?: AiProviderSettingsState;
  capabilities?: AiCapabilitiesDto | null;
  queuedChatPrompt?: { nonce: number; prompt: string } | null;
  onSaveProviderSettings?: (next: AiProviderSettingsState) => void;
  onOpenProviderSettings?: () => void;
  onChatConclusionUpdated?: (conclusion: AiChatConclusionDto) => void;
  onApplyWizardCommand: (
    command: AiWizardSyncCommand,
    opts?: { forecast?: MultiTimeframeForecastDto | null; source?: AiWizardSyncEvent['source'] }
  ) => { prunedCount: number; events: AiWizardSyncEvent[] } | void;
  onForecastUpdated?: (forecast: MultiTimeframeForecastDto) => void;
  onSelectGlobalAsset?: (asset: {
    assetId: string;
    symbol: string;
    name: string;
    marketType: MarketType;
  }) => void;
  onOpenGlobalSymbolExplorer?: () => void;
  onOpenWizardAtStep?: (step?: 1 | 2 | 3) => void;
  onOpenInStudio?: (
    assetId: string,
    timeframe: string,
    marketType?: MarketType,
    symbol?: string,
    name?: string
  ) => void;
}

const DEFAULT_SKILLS: AgentSkillPresetDto[] = [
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
    subtitleFa: 'قوانین سه‌گانه R1..R3، حداقل ۱.۶۱۸ موج ۳ و کانال‌بندی پیشرفته',
    mcpPromptName: 'workflow_audit_scenario'
  }
];

const GRAPH_NODE_LABELS: Record<AgentGraphNodeIdDto, string> = {
  router_node: 'مسیریاب',
  skill_loader_node: 'اسکیل MCP',
  react_reason_node: 'استدلال ReAct',
  mcp_tool_node: 'اجرای ابزار MCP و ویزارد',
  synthesizer_node: 'جمع‌بندی نهایی'
};

const WIZARD_COMMAND_LABELS: Record<AiWizardSyncCommand['action'], string> = {
  FULL_AUTOPILOT: 'اجرای کامل ویزارد (از تایم‌فریم و کف مطلق تا زیرموج‌ها)',
  SET_TIMEFRAMES: 'تعیین بازه تایم‌فریم در ویزارد',
  SET_BOTTOM: 'ثبت و اصلاح کف مطلق در ویزارد',
  GENERATE_MACRO: 'تولید سناریوهای کلان تایم‌فریم بالا',
  PRUNE_INVALID: 'حذف و پالایش سناریوهای نامناسب',
  DRILL_SUBWAVES: 'ساخت درخت فرکتالی و زیرموج‌های تایم پایین',
  SELECT_SCENARIO: 'تغییر سناریوی فعال ویزارد',
  JUMP_STEP: 'انتقال به گام مشخص در ویزارد'
};

const STAGE_LABELS: Record<AiWizardSyncEvent['stage'], string> = {
  TIMEFRAMES: 'تایم‌فریم‌ها',
  BOTTOM: 'کف مطلق',
  MACRO_SCENARIOS: 'سناریوهای کلان',
  PRUNE_INVALID: 'پالایش سناریوها',
  FRACTAL_SUBWAVES: 'زیرموج‌ها',
  CONCLUSION: 'جمع‌بندی'
};

const QUICK_PRESET_IDS = ['BTCUSDT', 'ETHUSDT', 'XAUUSD', 'EURUSD', 'TSE_SHAPNA', 'TSE_FOOLAD'];

type IntelligenceTab = 'OVERVIEW' | 'MATRIX' | 'WIZARD_SYNC';
type LayoutFocusMode = 'SPLIT' | 'FORECAST' | 'CHAT';

function formatPrice(val: number | null | undefined, marketType?: MarketType): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  if (marketType === 'TSE_IRAN') {
    return Math.round(val).toLocaleString('en-US');
  }
  const abs = Math.abs(val);
  if (abs >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (abs >= 10) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  if (abs >= 0.1) return val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return val.toLocaleString('en-US', { minimumFractionDigits: 5, maximumFractionDigits: 6 });
}

function formatMarketLabel(marketType: MarketType): string {
  switch (marketType) {
    case 'CRYPTO':
      return 'رمزارز';
    case 'FOREX':
      return 'فارکس';
    case 'COMMODITY':
      return 'کالا و طلا';
    case 'TSE_IRAN':
      return 'بورس تهران';
  }
}

function formatTimeFa(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getSignalTone(signal: TradeActionSignal): {
  text: string;
  dot: string;
  accentBar: string;
  softBg: string;
  border: string;
  icon: 'UP' | 'DOWN' | 'NEUTRAL' | 'BLOCKED';
} {
  switch (signal) {
    case 'STRONG_BUY':
      return {
        text: 'text-emerald-700 dark:text-emerald-300',
        dot: 'bg-emerald-500',
        accentBar: 'bg-emerald-500',
        softBg: 'bg-emerald-50/90 dark:bg-emerald-500/10',
        border: 'border-emerald-200/80 dark:border-emerald-500/25',
        icon: 'UP'
      };
    case 'BUY':
      return {
        text: 'text-emerald-600 dark:text-emerald-400',
        dot: 'bg-emerald-400',
        accentBar: 'bg-emerald-400',
        softBg: 'bg-emerald-50/60 dark:bg-emerald-500/[0.07]',
        border: 'border-emerald-200/60 dark:border-emerald-500/20',
        icon: 'UP'
      };
    case 'WAIT_PULLBACK':
      return {
        text: 'text-amber-700 dark:text-amber-300',
        dot: 'bg-amber-500',
        accentBar: 'bg-amber-500',
        softBg: 'bg-amber-50/80 dark:bg-amber-500/10',
        border: 'border-amber-200/80 dark:border-amber-500/25',
        icon: 'NEUTRAL'
      };
    case 'HOLD':
      return {
        text: 'text-slate-700 dark:text-slate-300',
        dot: 'bg-slate-400',
        accentBar: 'bg-slate-400',
        softBg: 'bg-slate-100/80 dark:bg-slate-800/60',
        border: 'border-slate-200/80 dark:border-slate-700/80',
        icon: 'NEUTRAL'
      };
    case 'SELL':
      return {
        text: 'text-rose-600 dark:text-rose-400',
        dot: 'bg-rose-400',
        accentBar: 'bg-rose-400',
        softBg: 'bg-rose-50/70 dark:bg-rose-500/[0.08]',
        border: 'border-rose-200/70 dark:border-rose-500/20',
        icon: 'DOWN'
      };
    case 'STRONG_SELL':
      return {
        text: 'text-rose-700 dark:text-rose-300',
        dot: 'bg-rose-500',
        accentBar: 'bg-rose-500',
        softBg: 'bg-rose-50/95 dark:bg-rose-500/12',
        border: 'border-rose-200/90 dark:border-rose-500/30',
        icon: 'DOWN'
      };
    case 'DISALLOWED':
      return {
        text: 'text-slate-400 dark:text-slate-500',
        dot: 'bg-slate-300 dark:bg-slate-600',
        accentBar: 'bg-slate-300 dark:bg-slate-700',
        softBg: 'bg-slate-100/50 dark:bg-slate-900/40',
        border: 'border-slate-200/60 dark:border-slate-800',
        icon: 'BLOCKED'
      };
  }
}

/**
 * Safe React JSX markdown renderer (bold, inline code, headings, bullets, numbered lists) — zero dangerouslySetInnerHTML.
 */
function renderInlineTokens(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(<span key={`t-${keyIdx++}`}>{text.slice(lastIdx, match.index)}</span>);
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-950 dark:text-white">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          dir="ltr"
          className="mx-0.5 inline-block rounded-md bg-slate-200/75 px-1.5 py-0.5 font-mono text-[11.5px] text-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
        >
          {raw.slice(1, -1)}
        </code>
      );
    }
    lastIdx = pattern.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push(<span key={`t-${keyIdx++}`}>{text.slice(lastIdx)}</span>);
  }
  return tokens;
}

const SafeFormattedText: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-[13.5px] leading-7 text-slate-700 dark:text-slate-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
          const heading = line.replace(/^#{1,3}\s+/, '');
          return (
            <h4
              key={idx}
              className="pt-2 text-[14px] font-bold text-slate-950 dark:text-white"
            >
              {renderInlineTokens(heading)}
            </h4>
          );
        }

        if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pr-1">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500/80 dark:bg-indigo-400" />
              <p className="flex-1">{renderInlineTokens(line.slice(2))}</p>
            </div>
          );
        }

        const numbered = /^(\d+)[.)]\s+(.*)$/.exec(line);
        if (numbered) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pr-0.5">
              <span className="mt-0.5 flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-indigo-500/10 px-1 font-mono text-[11px] font-bold text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
                {numbered[1]}
              </span>
              <p className="flex-1">{renderInlineTokens(numbered[2])}</p>
            </div>
          );
        }

        return <p key={idx}>{renderInlineTokens(line)}</p>;
      })}
    </div>
  );
};

export const AiForecasterAndChatWorkspace: React.FC<AiForecasterAndChatWorkspaceProps> = ({
  currentAsset,
  allAssets,
  activeTimeframe,
  activeScenario,
  currentPrice,
  wizardDraft,
  wizardSyncJournal,
  providerSettings: externalProviderSettings,
  capabilities: externalCapabilities,
  queuedChatPrompt,
  onSaveProviderSettings,
  onOpenProviderSettings,
  onChatConclusionUpdated,
  onApplyWizardCommand,
  onForecastUpdated,
  onSelectGlobalAsset,
  onOpenGlobalSymbolExplorer,
  onOpenWizardAtStep,
  onOpenInStudio
}) => {
  // Provider settings (supports controlled from App.tsx or standalone fallback)
  const [localProviderSettings, setLocalProviderSettings] = useState<AiProviderSettingsState>(() =>
    loadAiProviderSettings()
  );
  const providerSettings = externalProviderSettings ?? localProviderSettings;
  const [localCapabilities, setLocalCapabilities] = useState<AiCapabilitiesDto | null>(null);
  const capabilities = externalCapabilities ?? localCapabilities;
  const [isFallbackModalOpen, setIsFallbackModalOpen] = useState(false);

  // Target asset tracked in AI workspace
  const [targetAsset, setTargetAsset] = useState<{
    assetId: string;
    symbol: string;
    name: string;
    marketType: MarketType;
  }>({
    assetId: currentAsset.id,
    symbol: currentAsset.symbol,
    name: currentAsset.name,
    marketType: currentAsset.marketType
  });

  // Clean Popover Symbol Search state
  const [isSymbolMenuOpen, setIsSymbolMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<MarketSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const symbolMenuRef = useRef<HTMLDivElement | null>(null);

  // Workspace UX & navigation state
  const [intelligenceTab, setIntelligenceTab] = useState<IntelligenceTab>('OVERVIEW');
  const [layoutFocus, setLayoutFocus] = useState<LayoutFocusMode>('SPLIT');
  const [mobilePane, setMobilePane] = useState<'FORECAST' | 'CHAT'>('FORECAST');
  const [selectedRowTf, setSelectedRowTf] = useState<string>('1D');
  const [expandedMatrixTf, setExpandedMatrixTf] = useState<string | null>(null);
  const [syncFeedbackBanner, setSyncFeedbackBanner] = useState<string | null>(null);

  // Forecast & AI synthesis state
  const [forecast, setForecast] = useState<MultiTimeframeForecastDto | null>(null);
  const [aiSynthesis, setAiSynthesis] = useState<MultiTimeframeAiSynthesisDto | null>(null);
  const [aiSynthesisError, setAiSynthesisError] = useState<string | null>(null);
  const [isForecastLoading, setIsForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [includeAiSynthesis, setIncludeAiSynthesis] = useState(true);

  // Specialist Chatbot state
  const [selectedSkillId, setSelectedSkillId] = useState<string>('skill_elliott_master_analyst');
  const [autoSyncChatToWizard, setAutoSyncChatToWizard] = useState<boolean>(true);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [isChatSending, setIsChatSending] = useState(false);
  const [expandedTraceMessageIds, setExpandedTraceMessageIds] = useState<Record<string, boolean>>({});
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastConsumedPromptNonceRef = useRef<number>(0);

  // Derived provider summary
  const activeProviderPayload = useMemo(
    () => resolveActiveProviderPayload(providerSettings),
    [providerSettings]
  );

  const activeProviderMeta = useMemo(() => {
    if (providerSettings.activeProvider === 'OPENAI_COMPATIBLE') {
      const profile =
        providerSettings.openAiProfiles.find(p => p.id === providerSettings.activeOpenAiProfileId) ||
        providerSettings.openAiProfiles[0];
      const ready = Boolean(profile?.baseUrl && profile?.apiKey);
      return {
        provider: 'OPENAI_COMPATIBLE' as const,
        label: profile?.name || 'OpenAI-Compatible',
        model: profile?.selectedModel || 'مدل انتخاب نشده',
        ready
      };
    }
    return {
      provider: 'GEMINI' as const,
      label: 'Google Gemini',
      model: providerSettings.geminiModel,
      ready: Boolean(providerSettings.geminiApiKey?.trim()) || (capabilities?.geminiConfigured ?? true)
    };
  }, [providerSettings, capabilities]);

  // Derived Wizard status summary
  const wizardSummary = useMemo(
    () => summarizeWizardDraftForAi(wizardDraft ?? null, currentAsset),
    [wizardDraft, currentAsset]
  );

  const assetJournal = useMemo(
    () =>
      wizardSyncJournal
        .filter(ev => ev.assetId === currentAsset.id || ev.assetId === targetAsset.assetId)
        .slice(0, 14),
    [wizardSyncJournal, currentAsset.id, targetAsset.assetId]
  );

  const totalPrunedCount = useMemo(
    () => assetJournal.reduce((acc, ev) => acc + (ev.prunedScenarios?.length ?? 0), 0),
    [assetJournal]
  );

  const quickPresetAssets = useMemo(() => {
    const byId = new Map(allAssets.map(a => [a.id, a]));
    return QUICK_PRESET_IDS.map(id => byId.get(id)).filter((a): a is MarketAssetConfig => Boolean(a));
  }, [allAssets]);

  const availableSkills = capabilities?.skills?.length ? capabilities.skills : DEFAULT_SKILLS;

  const handleOpenSettings = useCallback(() => {
    if (onOpenProviderSettings) {
      onOpenProviderSettings();
    } else {
      setIsFallbackModalOpen(true);
    }
  }, [onOpenProviderSettings]);

  const handleSaveSettings = useCallback(
    (next: AiProviderSettingsState) => {
      if (onSaveProviderSettings) {
        onSaveProviderSettings(next);
      } else {
        setLocalProviderSettings(next);
        saveAiProviderSettings(next);
      }
    },
    [onSaveProviderSettings]
  );

  // Close symbol menu when clicking outside
  useEffect(() => {
    if (!isSymbolMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (symbolMenuRef.current && !symbolMenuRef.current.contains(e.target as Node)) {
        setIsSymbolMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isSymbolMenuOpen]);

  // Sync target asset when global currentAsset changes
  useEffect(() => {
    setTargetAsset({
      assetId: currentAsset.id,
      symbol: currentAsset.symbol,
      name: currentAsset.name,
      marketType: currentAsset.marketType
    });
    if (currentAsset.marketType === 'TSE_IRAN') {
      setSelectedSkillId('skill_tse_iran_stock_specialist');
    } else if (selectedSkillId === 'skill_tse_iran_stock_specialist') {
      setSelectedSkillId('skill_elliott_master_analyst');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAsset.id, currentAsset.symbol, currentAsset.name, currentAsset.marketType]);

  // Load capabilities only if parent didn't pass them
  useEffect(() => {
    if (externalCapabilities) return;
    let cancelled = false;
    fetch('/api/ai/capabilities')
      .then(res => parseJsonResponseSafely<AiCapabilitiesDto>(res, 'سرویس هوش مصنوعی'))
      .then((data: AiCapabilitiesDto) => {
        if (!cancelled && data?.ok) {
          setLocalCapabilities(data);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [externalCapabilities]);

  // Debounced live symbol search
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(q)}&limit=10`);
        const json = await parseJsonResponseSafely<{
          ok?: boolean;
          items?: Array<{ id?: string; assetId?: string; symbol: string; name: string; marketType: MarketType }>;
        }>(res, 'سرویس جستجوی نماد');
        if (!cancelled && json?.ok && Array.isArray(json.items)) {
          const hits: MarketSearchHit[] = json.items.map(
            (item: { id?: string; assetId?: string; symbol: string; name: string; marketType: MarketType }) => ({
              assetId: item.assetId || item.id || item.symbol,
              symbol: item.symbol,
              name: item.name,
              marketType: item.marketType
            })
          );
          setSearchHits(hits);
        }
      } catch {
        if (!cancelled) setSearchHits([]);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Auto-scroll chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isChatSending]);

  // Execute Multi-Timeframe Forecast
  const runForecast = useCallback(
    async (
      assetOverride?: { assetId: string; symbol: string; name: string; marketType: MarketType },
      withSynthesis?: boolean
    ) => {
      const target = assetOverride ?? targetAsset;
      const useSynthesis = withSynthesis ?? includeAiSynthesis;
      setIsForecastLoading(true);
      setForecastError(null);
      setAiSynthesisError(null);

      try {
        const res = await fetch('/api/ai/forecast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assetId: target.assetId,
            symbol: target.symbol,
            name: target.name,
            marketType: target.marketType,
            includeAiSynthesis: useSynthesis,
            model: providerSettings.geminiModel,
            providerConfig: activeProviderPayload
          })
        });
        const data = await parseJsonResponseSafely<AiForecastApiResponse>(
          res,
          'موتور پیش‌بینی چندتایم‌فریمی'
        );
        if (!res.ok || !data.ok || !data.forecast) {
          throw new Error(data.error || 'خطا در اجرای موتور پیش‌بینی چندتایم‌فریمی.');
        }

        setForecast(data.forecast);
        setAiSynthesis(data.aiSynthesis ?? null);
        setAiSynthesisError(data.aiError ?? null);

        // Select best entry TF or first allowed TF for quick inspector
        const bestTf =
          data.forecast.consensus.bestEntryTimeframe ||
          data.forecast.rows.find(r => r.allowed && r.timeframe === activeTimeframe)?.timeframe ||
          data.forecast.rows.find(r => r.allowed)?.timeframe ||
          '1D';
        setSelectedRowTf(bestTf);

        onForecastUpdated?.(data.forecast);
      } catch (err) {
        setForecastError(err instanceof Error ? err.message : 'خطای ارتباط با سرور پیش‌بینی.');
      } finally {
        setIsForecastLoading(false);
      }
    },
    [
      targetAsset,
      includeAiSynthesis,
      providerSettings.geminiModel,
      activeProviderPayload,
      activeTimeframe,
      onForecastUpdated
    ]
  );

  // Auto-run forecast whenever target asset changes
  useEffect(() => {
    runForecast(targetAsset, includeAiSynthesis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetAsset.assetId]);

  const handleSelectAsset = useCallback(
    (hit: { assetId: string; symbol: string; name: string; marketType: MarketType }) => {
      setTargetAsset(hit);
      setIsSymbolMenuOpen(false);
      setSearchQuery('');
      setSearchHits([]);
      onSelectGlobalAsset?.(hit);
    },
    [onSelectGlobalAsset]
  );

  const triggerWizardAction = useCallback(
    (
      command: AiWizardSyncCommand,
      source: AiWizardSyncEvent['source'] = 'AI_AUTOPILOT',
      feedbackText?: string
    ) => {
      const result = onApplyWizardCommand(command, { forecast, source });
      const pruned = result && typeof result.prunedCount === 'number' ? result.prunedCount : 0;
      const msg =
        feedbackText ||
        (pruned > 0
          ? `${WIZARD_COMMAND_LABELS[command.action]} اجرا شد (${pruned} سناریوی نامناسب پالایش شد).`
          : `${WIZARD_COMMAND_LABELS[command.action]} با موفقیت در تب ویزارد اعمال شد.`);
      setSyncFeedbackBanner(msg);
      setTimeout(() => {
        setSyncFeedbackBanner(prev => (prev === msg ? null : prev));
      }, 5500);
    },
    [onApplyWizardCommand, forecast]
  );

  // Send message to Specialist Elliott Copilot
  const sendChatMessage = useCallback(
    async (overridePrompt?: string) => {
      const content = (overridePrompt ?? chatInput).trim();
      if (!content || isChatSending) return;

      const userMsg: ChatMessageItem = {
        id: `usr-${Date.now()}`,
        role: 'user',
        content,
        createdAt: Date.now()
      };

      const nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
      if (!overridePrompt) setChatInput('');
      setIsChatSending(true);
      setMobilePane('CHAT');

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: content,
            history: messages.slice(-10).map(m => ({ role: m.role, content: m.content })),
            activeContext: {
              assetId: targetAsset.assetId,
              symbol: targetAsset.symbol,
              name: targetAsset.name,
              marketType: targetAsset.marketType,
              timeframe: activeTimeframe,
              currentPrice: forecast?.currentPrice ?? currentPrice,
              activePattern: activeScenario?.patternType,
              currentWave: activeScenario?.currentWave,
              wizardContext: wizardSummary
            },
            skillId: selectedSkillId,
            model: providerSettings.geminiModel,
            thinkingLevel: providerSettings.geminiThinkingLevel,
            providerConfig: activeProviderPayload
          })
        });

        const data = await parseJsonResponseSafely<AiChatApiResponse>(
          res,
          'چت‌بات تخصصی الیوت'
        );
        if (!res.ok || !data.ok || !data.answer) {
          throw new Error(data.error || 'خطا در دریافت پاسخ از چت‌بات تخصصی الیوت.');
        }

        if (data.forecastAttachment) {
          setForecast(data.forecastAttachment);
          onForecastUpdated?.(data.forecastAttachment);
        }

        const returnedCommands = Array.isArray(data.wizardCommands) ? data.wizardCommands : [];
        const appliedCommands: AiWizardSyncCommand[] = [];
        if (autoSyncChatToWizard && returnedCommands.length > 0) {
          for (const cmd of returnedCommands) {
            onApplyWizardCommand(cmd, {
              forecast: data.forecastAttachment ?? forecast,
              source: 'AI_CHAT'
            });
            appliedCommands.push(cmd);
          }
          setSyncFeedbackBanner(
            `${appliedCommands.length} دستور تحلیلی چت‌بات به‌صورت خودکار در تب ویزارد اعمال شد.`
          );
          setTimeout(() => setSyncFeedbackBanner(null), 5500);
        }

        const assistantMsg: ChatMessageItem = {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          createdAt: Date.now(),
          traceId: data.traceId,
          model: data.model,
          providerLabel: data.providerLabel,
          thinkingLevel: data.thinkingLevel,
          activeSkillId: data.activeSkillId,
          graphPath: data.graphPath,
          spans: data.spans,
          toolCalls: data.toolCalls,
          forecastAttachment: data.forecastAttachment,
          appliedWizardCommands: appliedCommands,
          usageMetadata: data.usageMetadata,
          totalDurationMs: data.totalDurationMs
        };

        setMessages(prev => [...prev, assistantMsg]);

        const plainPreview = data.answer
          .replace(/[#*`]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 260);
        onChatConclusionUpdated?.({
          assetId: targetAsset.assetId,
          symbol: targetAsset.symbol,
          answerPreviewFa: plainPreview,
          fullAnswerFa: data.answer,
          providerLabel: data.providerLabel,
          model: data.model,
          appliedCommandCount: appliedCommands.length,
          timestamp: Date.now()
        });
      } catch (err) {
        const errMsg: ChatMessageItem = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'ارتباط با سرویس هوش مصنوعی برقرار نشد. تنظیمات پروایدر و اتصال را بررسی کنید.',
          createdAt: Date.now(),
          isError: true
        };
        setMessages(prev => [...prev, errMsg]);
      } finally {
        setIsChatSending(false);
      }
    },
    [
      chatInput,
      isChatSending,
      messages,
      targetAsset,
      activeTimeframe,
      forecast,
      currentPrice,
      activeScenario,
      wizardSummary,
      selectedSkillId,
      providerSettings.geminiModel,
      providerSettings.geminiThinkingLevel,
      activeProviderPayload,
      autoSyncChatToWizard,
      onApplyWizardCommand,
      onForecastUpdated,
      onChatConclusionUpdated
    ]
  );

  // Consume queued prompt dispatched from Wizard workspace
  useEffect(() => {
    if (!queuedChatPrompt || queuedChatPrompt.nonce === lastConsumedPromptNonceRef.current) return;
    lastConsumedPromptNonceRef.current = queuedChatPrompt.nonce;
    setMobilePane('CHAT');
    if (layoutFocus === 'FORECAST') {
      setLayoutFocus('SPLIT');
    }
    sendChatMessage(queuedChatPrompt.prompt);
  }, [queuedChatPrompt, sendChatMessage, layoutFocus]);

  const askAboutRow = useCallback(
    (row: TimeframeForecastRowDto) => {
      const prompt = `تایم‌فریم ${row.timeframeFa} (${row.timeframe}) نماد ${targetAsset.symbol} را دقیق بررسی کن. وضعیت فعلی ${row.signalLabelFa} روی ${row.patternLabelFa} (${row.currentWave}) با حرکت انتظاری ${row.expectedMovePct >= 0 ? '+' : ''}${row.expectedMovePct.toFixed(1)}% است. ناحیه ورود PRZ، حد ابطال، اهداف فیبوناچی و هماهنگی آن با تایم‌فریم بالاتر و ویزارد را مشخص کن.`;
      if (layoutFocus === 'FORECAST') setLayoutFocus('SPLIT');
      sendChatMessage(prompt);
    },
    [targetAsset.symbol, sendChatMessage, layoutFocus]
  );

  // Starter action cards for inviting empty chat state
  const starterCards = useMemo(
    () => [
      {
        id: 'autopilot',
        title: 'اجرای کامل ویزارد از صفر تا صد',
        subtitle: 'تعیین تایم‌فریم، کف مطلق، پالایش سناریوها و ساخت زیرموج‌ها',
        icon: Wand2,
        accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10',
        prompt: `برای نماد ${targetAsset.symbol} کل تحلیل الیوت را از ابتدا (تایم‌فریم، کف مطلق، سناریوهای کلان، حذف سناریوهای نامناسب و زیرموج‌ها) انجام بده و مستقیماً در ویزارد اعمال کن.`
      },
      {
        id: 'trade-plan',
        title: 'نقشه ورود PRZ، حد ضرر و اهداف',
        subtitle: 'بهترین نقطه ورود دوپله‌ای، نسبت ریسک به ریوارد و حد ابطال',
        icon: Target,
        accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
        prompt: `بر اساس وضعیت ۶ تایم‌فریم نماد ${targetAsset.symbol} بهترین ناحیه ورود PRZ، حد ابطال دقیق و اهداف TP1 تا TP3 را با ریسک به ریوارد شفاف استخراج کن.`
      },
      {
        id: 'audit-prune',
        title: 'ممیزی قوانین و حذف سناریوهای ضعیف',
        subtitle: 'بررسی R1..R3، موج ۳ و کانال‌بندی الیوت پیشرفته',
        icon: Filter,
        accent: 'text-amber-600 dark:text-amber-400 bg-amber-500/10',
        prompt: `سناریوهای فعلی نماد ${targetAsset.symbol} را در ویزارد از نظر قوانین سخت‌گیرانه الیوت ممیزی کن، سناریوهای نامعتبر یا ضعیف را حذف کن و دلیل دقیق حذف هرکدام را توضیح بده.`
      },
      {
        id: 'fractal-map',
        title: 'همگرایی کلان به خرد و حرکت بعدی',
        subtitle: 'بررسی واگرایی تایم‌فریم‌ها و ساختار موج بعدی بازار',
        icon: GitBranch,
        accent: 'text-sky-600 dark:text-sky-400 bg-sky-500/10',
        prompt: `همگرایی تایم‌فریم‌های ماهانه و هفتگی تا ۱ ساعته نماد ${targetAsset.symbol} را بررسی کن و بگو در موج بعدی چه ساختاری محتمل‌تر است و ریسک اصلی چیست؟`
      }
    ],
    [targetAsset.symbol]
  );

  // Active row selected in Overview Horizon Strip
  const activeHorizonRow = useMemo(() => {
    if (!forecast?.rows?.length) return null;
    return (
      forecast.rows.find(r => r.timeframe === selectedRowTf) ||
      forecast.rows.find(r => r.allowed) ||
      forecast.rows[0]
    );
  }, [forecast, selectedRowTf]);

  const consensusTone = forecast ? getSignalTone(forecast.consensus.overallSignal) : getSignalTone('HOLD');
  const displayPrice = forecast?.currentPrice ?? currentPrice;

  // Wizard 4-stage pipeline metrics
  const wizardStages = useMemo(
    () => [
      {
        step: 1 as const,
        index: '۱',
        title: 'بازه تایم‌فریم',
        value: `${wizardSummary.confirmedHighestTF} → ${wizardSummary.confirmedLowestTF}`,
        done: Boolean(wizardDraft?.step1TimeframesConfirmed),
        icon: Clock
      },
      {
        step: 1 as const,
        index: '۲',
        title: 'کف مطلق',
        value:
          wizardSummary.absoluteBottomPrice > 0
            ? formatPrice(wizardSummary.absoluteBottomPrice, currentAsset.marketType)
            : 'تعیین نشده',
        done: wizardSummary.absoluteBottomPrice > 0,
        icon: Anchor
      },
      {
        step: 2 as const,
        index: '۳',
        title: 'سناریوهای کلان',
        value:
          wizardSummary.macroScenarioCount > 0
            ? `${wizardSummary.validMacroScenarioCount} معتبر از ${wizardSummary.macroScenarioCount}`
            : 'تولید نشده',
        done: wizardSummary.macroScenarioCount > 0,
        icon: Layers
      },
      {
        step: 3 as const,
        index: '۴',
        title: 'درخت زیرموج‌ها',
        value:
          wizardSummary.fractalNodeCount > 0
            ? `${wizardSummary.fractalNodeCount} گره (عمق ${wizardSummary.drillDepth})`
            : 'در انتظار ساخت',
        done: wizardSummary.fractalNodeCount > 0,
        icon: GitBranch
      }
    ],
    [wizardSummary, wizardDraft?.step1TimeframesConfirmed, currentAsset.marketType]
  );

  const showForecastPane = layoutFocus !== 'CHAT';
  const showChatPane = layoutFocus !== 'FORECAST';

  return (
    <div
      dir="rtl"
      className="flex flex-1 h-[calc(100dvh-8.25rem)] sm:h-[calc(100dvh-6.25rem)] md:h-full min-h-0 overflow-hidden w-full flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100"
    >
      {/* ═══════════════════════════════════════════════════════════════════════
          UNIFIED COMMAND BAR — Clean single-row header synced with Global Symbol Bar
         ═══════════════════════════════════════════════════════════════════════ */}
      <header className="shrink-0 z-20 border-b border-slate-200/80 bg-white/95 px-3 py-2 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B1120]/95 sm:px-4 lg:px-6">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          {/* Right (RTL Start): Quiet AI Context (global symbol bar lives directly above in App) or standalone fallback picker */}
          {!onOpenGlobalSymbolExplorer ? (
            <div className="flex items-center gap-3">
              <div ref={symbolMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsSymbolMenuOpen(v => !v)}
                  title="انتخاب نماد"
                  className="group flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 sm:px-3 py-1.5 text-right transition-all hover:border-indigo-400/70 hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-500/60 dark:hover:bg-slate-800/90"
                >
                  <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                    <Compass className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span dir="ltr" className="font-mono text-xs sm:text-sm font-bold tracking-tight text-slate-950 dark:text-white">
                        {targetAsset.symbol}
                      </span>
                      <span className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {formatMarketLabel(targetAsset.marketType)}
                      </span>
                    </div>
                    <div className="hidden sm:block truncate text-[11px] text-slate-500 dark:text-slate-400 max-w-[170px]">
                      {targetAsset.name}
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${isSymbolMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isSymbolMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-2 w-[320px] sm:w-[360px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 dark:border-slate-700/80 dark:bg-[#0F172A] dark:shadow-black/50">
                    <div className="border-b border-slate-100 p-3 dark:border-slate-800">
                      <div className="relative flex items-center">
                        <Search className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          autoFocus
                          value={searchQuery}
                          onChange={e => setSearchQuery(e.target.value)}
                          placeholder="جستجوی نماد (BTC، XAUUSD، شپنا، فولاد...)"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-8 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                        />
                        {isSearching ? (
                          <Loader2 className="absolute left-2.5 h-3.5 w-3.5 animate-spin text-indigo-500" />
                        ) : searchQuery ? (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute left-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="max-h-72 overflow-y-auto p-2">
                      {searchQuery.trim() ? (
                        searchHits.length > 0 ? (
                          <div className="space-y-0.5">
                            {searchHits.map(hit => (
                              <button
                                key={`${hit.assetId}-${hit.symbol}`}
                                type="button"
                                onClick={() => handleSelectAsset(hit)}
                                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-right transition hover:bg-slate-100 dark:hover:bg-slate-800/80"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {hit.symbol}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {hit.name}
                                  </div>
                                </div>
                                <span className="shrink-0 text-[10.5px] font-medium text-indigo-600 dark:text-indigo-400">
                                  {formatMarketLabel(hit.marketType)}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : !isSearching ? (
                          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                            نمادی با این عبارت پیدا نشد.
                          </div>
                        ) : null
                      ) : (
                        <div>
                          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                            نمادهای پرکاربرد
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 p-1">
                            {quickPresetAssets.map(asset => {
                              const active = asset.id === targetAsset.assetId;
                              return (
                                <button
                                  key={asset.id}
                                  type="button"
                                  onClick={() =>
                                    handleSelectAsset({
                                      assetId: asset.id,
                                      symbol: asset.symbol,
                                      name: asset.name,
                                      marketType: asset.marketType
                                    })
                                  }
                                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-right transition ${
                                    active
                                      ? 'border-indigo-500/60 bg-indigo-50/80 dark:border-indigo-500/50 dark:bg-indigo-500/15'
                                      : 'border-slate-200/70 bg-slate-50/50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/85'
                                  }`}
                                >
                                  <span dir="ltr" className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                    {asset.symbol}
                                  </span>
                                  <span className="truncate text-[10.5px] text-slate-500 dark:text-slate-400 w-full">
                                    {asset.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {displayPrice !== undefined && Number.isFinite(displayPrice) && (
                <div className="hidden sm:flex flex-col border-r border-slate-200/80 pr-3 dark:border-slate-800">
                  <span className="text-[10.5px] text-slate-400 dark:text-slate-500">قیمت لحظه‌ای</span>
                  <div className="flex items-baseline gap-2">
                    <span dir="ltr" className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatPrice(displayPrice, targetAsset.marketType)}
                    </span>
                    {forecast?.sourceLabel && (
                      <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                        {forecast.sourceLabel}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
                  پیش‌بین و چت‌بات الیوت
                </span>
                {forecast ? (
                  <>
                    <span className="hidden sm:inline text-slate-300 dark:text-slate-700">·</span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11.5px] font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                      <span>{forecast.consensus.overallSignalFa}</span>
                      <span dir="ltr" className="font-mono tabular-nums text-[11px] opacity-85">
                        ({forecast.consensus.alignmentPct}%)
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="hidden md:inline text-slate-300 dark:text-slate-700">·</span>
                    <span className="hidden md:inline text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                      تحلیل ۶ تایم‌فریم و همگام با ویزارد
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Left (RTL End): Model Settings + Analyze CTA + Layout Focus */}
          <div className="flex items-center gap-2">
            {/* Active Provider / Model Settings Button */}
            <button
              type="button"
              data-testid="open-ai-provider-settings-btn"
              onClick={handleOpenSettings}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-slate-700 transition hover:border-indigo-400/70 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:text-indigo-300 whitespace-nowrap shrink-0"
              title="تنظیمات پروایدر و مدل هوش مصنوعی (Google Gemini / OpenAI-Compatible)"
            >
              <Settings2
                className={`h-3.5 w-3.5 shrink-0 ${
                  activeProviderMeta.ready
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <span className="hidden md:inline text-slate-500 dark:text-slate-400">
                {activeProviderMeta.label}:
              </span>
              <span dir="ltr" className="max-w-[120px] sm:max-w-[140px] truncate font-mono text-[11px] font-semibold">
                {activeProviderMeta.model}
              </span>
            </button>

            {/* Primary Refresh / Run Forecast CTA */}
            <button
              type="button"
              onClick={() => runForecast(targetAsset, includeAiSynthesis)}
              disabled={isForecastLoading}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-60"
            >
              {isForecastLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{isForecastLoading ? 'در حال تحلیل...' : 'تحلیل هوشمند'}</span>
            </button>

            {/* Desktop Split / Focus Mode Switcher */}
            <div className="hidden lg:flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'SPLIT', label: 'ترکیبی', icon: LayoutGrid },
                  { id: 'FORECAST', label: 'پیش‌بین', icon: PanelRight },
                  { id: 'CHAT', label: 'چت‌بات', icon: PanelLeft }
                ] as const
              ).map(opt => {
                const Icon = opt.icon;
                const active = layoutFocus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayoutFocus(opt.id)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Live Sync Feedback Toast Strip (appears only on action) */}
      {syncFeedbackBanner && (
        <div className="shrink-0 border-b border-emerald-200/80 bg-emerald-50/95 px-4 py-2 dark:border-emerald-500/25 dark:bg-emerald-950/40">
          <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{syncFeedbackBanner}</span>
            </div>
            {onOpenWizardAtStep && (
              <button
                type="button"
                onClick={() => onOpenWizardAtStep()}
                className="flex shrink-0 items-center gap-1 font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-300"
              >
                <span>مشاهده در ویزارد</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile View Switcher */}
      <div className="shrink-0 flex border-b border-slate-200 bg-white px-4 lg:hidden dark:border-slate-800 dark:bg-[#0B1120]">
        <button
          type="button"
          onClick={() => setMobilePane('FORECAST')}
          className={`flex-1 border-b-2 py-2.5 text-xs font-semibold transition ${
            mobilePane === 'FORECAST'
              ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-300'
              : 'border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          پیش‌بین چندتایم‌فریمی و ویزارد
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('CHAT')}
          className={`flex-1 border-b-2 py-2.5 text-xs font-semibold transition ${
            mobilePane === 'CHAT'
              ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-300'
              : 'border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          چت‌بات تخصصی الیوت {messages.length > 0 ? `(${messages.length})` : ''}
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          MAIN WORKSPACE — Deterministic Flexbox Split (Locked Viewport Height)
         ═══════════════════════════════════════════════════════════════════════ */}
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
        {/* ─────────────────────────────────────────────────────────────────────
            PANE A: INTELLIGENCE HUB (Hero Verdict + 3 Progressive Tabs)
           ───────────────────────────────────────────────────────────────────── */}
        {showForecastPane && (
          <section
            className={`${
              mobilePane === 'FORECAST' ? 'flex' : 'hidden lg:flex'
            } flex-1 min-h-0 min-w-0 flex-col overflow-y-auto border-slate-200/80 dark:border-slate-800/80 lg:border-l`}
          >
            <div className="flex flex-col gap-5 p-4 lg:p-6">
              {/* Forecast Error State */}
              {forecastError && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{forecastError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => runForecast(targetAsset, includeAiSynthesis)}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
                  >
                    تلاش مجدد
                  </button>
                </div>
              )}

              {/* ── 1-SECOND HERO VERDICT CARD ─────────────────────────────────── */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800/90 dark:bg-[#0D1425]">
                {/* Crisp directional accent edge */}
                <div className={`absolute inset-y-0 right-0 w-1.5 ${consensusTone.accentBar}`} />

                {isForecastLoading && !forecast ? (
                  <div className="flex items-center gap-3 p-6 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
                    <span>در حال محاسبه امواج ۶ تایم‌فریم ({targetAsset.symbol})...</span>
                  </div>
                ) : forecast ? (
                  <div className="p-5 pr-6">
                    {/* Top Row: Verdict + Quick Wizard Action */}
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className={`inline-flex items-center gap-1.5 text-lg font-extrabold ${consensusTone.text}`}>
                            {consensusTone.icon === 'UP' && <TrendingUp className="h-5 w-5" />}
                            {consensusTone.icon === 'DOWN' && <TrendingDown className="h-5 w-5" />}
                            {consensusTone.icon === 'NEUTRAL' && <Activity className="h-5 w-5" />}
                            {forecast.consensus.overallSignalFa}
                          </span>
                          <span className="text-xs text-slate-400 dark:text-slate-500">•</span>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            همگرایی <span dir="ltr" className="font-mono tabular-nums">{forecast.consensus.alignmentPct}%</span>
                          </span>
                          {forecast.consensus.bestEntryTimeframe && (
                            <>
                              <span className="text-xs text-slate-400 dark:text-slate-500">•</span>
                              <span className="text-xs text-slate-600 dark:text-slate-300">
                                بهترین تایم ورود:{' '}
                                <strong dir="ltr" className="font-mono text-indigo-600 dark:text-indigo-400">
                                  {forecast.consensus.bestEntryTimeframe}
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">
                          {forecast.consensus.macroBiasFa} — {forecast.consensus.microTimingFa}
                        </p>
                      </div>

                      {/* Clean Single Wizard Sync Action */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => triggerWizardAction({ action: 'FULL_AUTOPILOT' }, 'AI_AUTOPILOT')}
                          className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/90 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>اعمال کامل در ویزارد</span>
                        </button>
                        {onOpenWizardAtStep && (
                          <button
                            type="button"
                            onClick={() => onOpenWizardAtStep(wizardSummary.step)}
                            className="flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
                            title="باز کردن تب ویزارد"
                          >
                            <span>گام {wizardSummary.step}</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Clean Horizontal Trade Levels Strip (Zero nested box fatigue) */}
                    <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800/80">
                      <div>
                        <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          ناحیه ورود پیشنهادی (PRZ)
                        </div>
                        <div dir="ltr" className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white text-right">
                          {forecast.consensus.recommendedEntryZone
                            ? `${formatPrice(forecast.consensus.recommendedEntryZone.low, forecast.marketType)} — ${formatPrice(forecast.consensus.recommendedEntryZone.high, forecast.marketType)}`
                            : 'در انتظار تایید'}
                        </div>
                      </div>

                      <div className="sm:border-r sm:border-slate-100 sm:pr-4 dark:sm:border-slate-800/80">
                        <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          حد ضرر و ابطال ساختار (SL)
                        </div>
                        <div dir="ltr" className="mt-1 font-mono text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400 text-right">
                          {formatPrice(forecast.consensus.recommendedStopLoss, forecast.marketType)}
                        </div>
                      </div>

                      <div className="sm:border-r sm:border-slate-100 sm:pr-4 dark:sm:border-slate-800/80">
                        <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          هدف اصلی اول (TP1)
                        </div>
                        <div dir="ltr" className="mt-1 font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400 text-right">
                          {formatPrice(forecast.consensus.recommendedPrimaryTarget, forecast.marketType)}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* ── 3-TAB PROGRESSIVE DISCLOSURE NAVIGATION ────────────────────── */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800">
                <nav className="flex items-center gap-1" aria-label="بخش‌های هوش مصنوعی">
                  {(
                    [
                      { id: 'OVERVIEW', label: 'نقشه معامله و جمع‌بندی' },
                      { id: 'MATRIX', label: 'ماتریس ۶ تایم‌فریم' },
                      {
                        id: 'WIZARD_SYNC',
                        label: 'همگام‌سازی زنده ویزارد',
                        count: assetJournal.length
                      }
                    ] as const
                  ).map(tab => {
                    const active = intelligenceTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setIntelligenceTab(tab.id)}
                        className={`relative flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold transition ${
                          active
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {'count' in tab && tab.count > 0 && (
                          <span className="font-mono text-[10.5px] text-slate-400 dark:text-slate-500">
                            ({tab.count})
                          </span>
                        )}
                        {active && (
                          <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                        )}
                      </button>
                    );
                  })}
                </nav>

                {forecast && (
                  <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                    به‌روزرسانی: {formatTimeFa(forecast.generatedAt)}
                  </span>
                )}
              </div>

              {/* ═════════════════════════════════════════════════════════════════
                  TAB 1: OVERVIEW — Horizon Strip + Active Row Detail + Synthesis
                 ═════════════════════════════════════════════════════════════════ */}
              {intelligenceTab === 'OVERVIEW' && (
                <div className="space-y-5">
                  {/* Conflict Warning (shown only when real divergence exists) */}
                  {forecast?.consensus.conflictWarningFa && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/80 px-4 py-3 text-xs leading-6 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <span>{forecast.consensus.conflictWarningFa}</span>
                    </div>
                  )}

                  {/* 6-Timeframe Interactive Horizon Strip */}
                  {forecast && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          چشم‌انداز تایم‌فریم‌ها (برای جزئیات روی هر تایم‌فریم کلیک کنید)
                        </h3>
                        <button
                          type="button"
                          onClick={() => setIntelligenceTab('MATRIX')}
                          className="text-[11.5px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          مشاهده جدول کامل
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
                        {forecast.rows.map(row => {
                          const tone = getSignalTone(row.signal);
                          const isSelected = activeHorizonRow?.timeframe === row.timeframe;
                          return (
                            <button
                              key={row.timeframe}
                              type="button"
                              onClick={() => setSelectedRowTf(row.timeframe)}
                              className={`flex flex-col justify-between rounded-xl border p-3 text-right transition-all ${
                                isSelected
                                  ? 'border-indigo-500 bg-white ring-2 ring-indigo-500/15 dark:border-indigo-400 dark:bg-[#111A30]'
                                  : 'border-slate-200/80 bg-white/75 hover:border-slate-300 hover:bg-white dark:border-slate-800/80 dark:bg-[#0D1425]/80 dark:hover:border-slate-700 dark:hover:bg-[#131E36]'
                              } ${!row.allowed ? 'opacity-65' : ''}`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span dir="ltr" className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                  {row.timeframe}
                                </span>
                                <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
                              </div>

                              <div className="mt-2.5">
                                <div className={`text-xs font-bold ${tone.text}`}>
                                  {row.allowed ? row.signalLabelFa : 'غیرمجاز'}
                                </div>
                                <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {row.allowed ? row.currentWave : 'کف ۴ ساعته بورس'}
                                </div>
                              </div>

                              {row.allowed && (
                                <div
                                  dir="ltr"
                                  className={`mt-2 font-mono text-[11px] font-semibold tabular-nums text-right ${
                                    row.expectedMovePct >= 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {row.expectedMovePct >= 0 ? '+' : ''}
                                  {row.expectedMovePct.toFixed(1)}%
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Timeframe Clean Detail Drawer */}
                      {activeHorizonRow && (
                        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0D1425]">
                          {!activeHorizonRow.allowed ? (
                            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
                              <span>
                                {activeHorizonRow.disallowedReasonFa ||
                                  'این تایم‌فریم بر اساس قواعد بازار برای موج‌شماری الیوت غیرمجاز است.'}
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-slate-950 dark:text-white">
                                      تایم‌فریم {activeHorizonRow.timeframeFa} ({activeHorizonRow.timeframe})
                                    </span>
                                    <span className="text-xs text-slate-400">•</span>
                                    <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                                      {activeHorizonRow.patternLabelFa} — {activeHorizonRow.currentWave}
                                    </span>
                                    <span className="text-xs text-slate-400">•</span>
                                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                      اعتبار {activeHorizonRow.validityScore}%
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                                    {activeHorizonRow.rationaleFa}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => askAboutRow(activeHorizonRow)}
                                    className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" />
                                    <span>پرسش از چت‌بات</span>
                                  </button>
                                  {onOpenInStudio && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenInStudio(
                                          targetAsset.assetId,
                                          activeHorizonRow.timeframe,
                                          targetAsset.marketType,
                                          targetAsset.symbol,
                                          targetAsset.name
                                        )
                                      }
                                      className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                      <ArrowUpRight className="h-3.5 w-3.5" />
                                      <span>روی چارت ویزارد</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Clean Metrics Row */}
                              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3.5 sm:grid-cols-4 dark:border-slate-800/80">
                                <div>
                                  <div className="text-[11px] text-slate-400">ناحیه ورود (PRZ)</div>
                                  <div dir="ltr" className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white text-right">
                                    {activeHorizonRow.entryZone
                                      ? `${formatPrice(activeHorizonRow.entryZone.low, forecast.marketType)} - ${formatPrice(activeHorizonRow.entryZone.high, forecast.marketType)}`
                                      : '—'}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-slate-400">حد ضرر (SL)</div>
                                  <div dir="ltr" className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400 text-right">
                                    {formatPrice(activeHorizonRow.stopLossPrice, forecast.marketType)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-slate-400">اهداف (TP1 / TP2)</div>
                                  <div dir="ltr" className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 text-right">
                                    {activeHorizonRow.targets.length > 0
                                      ? activeHorizonRow.targets
                                          .slice(0, 2)
                                          .map(t => formatPrice(t.price, forecast.marketType))
                                          .join(' / ')
                                      : '—'}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-slate-400">ریسک به ریوارد · قوانین</div>
                                  <div className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                                    <span dir="ltr" className="font-mono">
                                      {activeHorizonRow.riskRewardRatio !== null
                                        ? `${activeHorizonRow.riskRewardRatio.toFixed(2)}R`
                                        : '—'}
                                    </span>
                                    <span className="mx-1.5 text-slate-300 dark:text-slate-700">|</span>
                                    <span className="font-normal text-slate-500 dark:text-slate-400">
                                      {activeHorizonRow.ruleStatusFa}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Next Expected Legs (if available) */}
                              {activeHorizonRow.nextLegsPreview.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-[11.5px] text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                                    گام‌های پیش‌بینی‌شده:
                                  </span>
                                  {activeHorizonRow.nextLegsPreview.map((leg, i) => (
                                    <span key={`${leg.label}-${i}`} className="inline-flex items-center gap-1.5">
                                      <span>{leg.label}</span>
                                      <strong dir="ltr" className="font-mono text-slate-800 dark:text-slate-200">
                                        {formatPrice(leg.targetPrice, forecast.marketType)}
                                      </strong>
                                      <span dir="ltr" className="font-mono text-[10.5px] text-indigo-500">
                                        ({leg.ratioLabel})
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── AI EXECUTIVE SYNTHESIS CARD ────────────────────────────── */}
                  <div
                    data-testid="gemini-synthesis-card"
                    className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0D1425]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-indigo-500" />
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                          جمع‌بندی تحلیلی هوش مصنوعی
                        </h3>
                        {aiSynthesis?.model && (
                          <span dir="ltr" className="font-mono text-[10.5px] text-slate-400 dark:text-slate-500">
                            {aiSynthesis.providerLabel ? `${aiSynthesis.providerLabel} · ` : ''}
                            {aiSynthesis.model}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={includeAiSynthesis}
                            onChange={e => setIncludeAiSynthesis(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>تولید خودکار متن</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => runForecast(targetAsset, true)}
                          disabled={isForecastLoading}
                          className="flex items-center gap-1 text-[11.5px] font-semibold text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
                        >
                          <RefreshCw className={`h-3 w-3 ${isForecastLoading ? 'animate-spin' : ''}`} />
                          <span>به‌روزرسانی</span>
                        </button>
                      </div>
                    </div>

                    {aiSynthesis ? (
                      <div className="mt-4 space-y-4 text-xs leading-7 text-slate-700 dark:text-slate-300">
                        <p className="text-[13px] leading-7 text-slate-800 dark:text-slate-100">
                          {aiSynthesis.executiveSummaryFa}
                        </p>

                        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3.5 md:grid-cols-2 dark:border-slate-800/80">
                          <div>
                            <div className="mb-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                              برنامه اقدام پیشنهادی
                            </div>
                            <p className="leading-6 text-slate-600 dark:text-slate-300">
                              {aiSynthesis.actionPlanFa}
                            </p>
                          </div>
                          <div>
                            <div className="mb-1 text-[11px] font-bold text-sky-600 dark:text-sky-400">
                              همگرایی کلان به خرد
                            </div>
                            <p className="leading-6 text-slate-600 dark:text-slate-300">
                              {aiSynthesis.macroToMicroAlignmentFa}
                            </p>
                          </div>
                        </div>

                        {aiSynthesis.keyRisksFa?.length > 0 && (
                          <div className="border-t border-slate-100 pt-3 dark:border-slate-800/80">
                            <div className="mb-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                              ریسک‌ها و نکات ابطال
                            </div>
                            <ul className="space-y-1">
                              {aiSynthesis.keyRisksFa.map((risk, i) => (
                                <li key={i} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                  <span>{risk}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : aiSynthesisError ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
                        <span>{aiSynthesisError}</span>
                        <button
                          type="button"
                          onClick={handleOpenSettings}
                          className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          بررسی تنظیمات مدل
                        </button>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        {isForecastLoading
                          ? 'در حال نگارش جمع‌بندی اجرایی از ۶ تایم‌فریم...'
                          : 'برای تولید جمع‌بندی تحلیلی متنی، دکمه «به‌روزرسانی» را بزنید.'}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* ═════════════════════════════════════════════════════════════════
                  TAB 2: FULL 6-TIMEFRAME MATRIX (Clean, Spacious Table)
                 ═════════════════════════════════════════════════════════════════ */}
              {intelligenceTab === 'MATRIX' && forecast && (
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800/90 dark:bg-[#0D1425]">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-right text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                          <th className="px-4 py-3">تایم‌فریم</th>
                          <th className="px-3 py-3">سیگنال</th>
                          <th className="px-3 py-3">الگو و موج</th>
                          <th className="px-3 py-3">حرکت</th>
                          <th className="px-3 py-3">PRZ / حد ضرر</th>
                          <th className="px-3 py-3">TP1 · R:R</th>
                          <th className="px-4 py-3 text-left">جزئیات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {forecast.rows.map(row => {
                          const tone = getSignalTone(row.signal);
                          const isExpanded = expandedMatrixTf === row.timeframe;
                          return (
                            <React.Fragment key={row.timeframe}>
                              <tr
                                onClick={() =>
                                  setExpandedMatrixTf(prev => (prev === row.timeframe ? null : row.timeframe))
                                }
                                className={`cursor-pointer transition hover:bg-slate-50/90 dark:hover:bg-slate-800/40 ${
                                  !row.allowed ? 'opacity-60' : ''
                                }`}
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <span dir="ltr" className="font-mono font-bold text-slate-900 dark:text-white">
                                      {row.timeframe}
                                    </span>
                                    <span className="text-[11px] text-slate-400">{row.timeframeFa}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-3">
                                  <span className={`inline-flex items-center gap-1.5 font-semibold ${tone.text}`}>
                                    <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
                                    {row.allowed ? row.signalLabelFa : 'غیرمجاز'}
                                  </span>
                                </td>
                                <td className="px-3 py-3">
                                  {row.allowed ? (
                                    <div>
                                      <div className="font-medium text-slate-800 dark:text-slate-200">
                                        {row.patternLabelFa}
                                      </div>
                                      <div className="text-[11px] text-slate-400">
                                        {row.currentWave} · اعتبار {row.validityScore}%
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">محدودیت کف ۴ ساعته</span>
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {row.allowed ? (
                                    <span
                                      dir="ltr"
                                      className={`font-mono font-semibold tabular-nums ${
                                        row.expectedMovePct >= 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-rose-600 dark:text-rose-400'
                                      }`}
                                    >
                                      {row.expectedMovePct >= 0 ? '+' : ''}
                                      {row.expectedMovePct.toFixed(1)}%
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {row.allowed ? (
                                    <div className="space-y-0.5 font-mono text-[11px] tabular-nums" dir="ltr">
                                      <div className="text-slate-800 dark:text-slate-200 text-right">
                                        {row.entryZone
                                          ? `${formatPrice(row.entryZone.low, forecast.marketType)} - ${formatPrice(row.entryZone.high, forecast.marketType)}`
                                          : '—'}
                                      </div>
                                      <div className="text-rose-600 dark:text-rose-400 text-right">
                                        SL: {formatPrice(row.stopLossPrice, forecast.marketType)}
                                      </div>
                                    </div>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {row.allowed ? (
                                    <div className="space-y-0.5 font-mono text-[11px] tabular-nums" dir="ltr">
                                      <div className="text-emerald-600 dark:text-emerald-400 text-right">
                                        {row.targets[0]
                                          ? formatPrice(row.targets[0].price, forecast.marketType)
                                          : '—'}
                                      </div>
                                      <div className="text-slate-400 text-right">
                                        {row.riskRewardRatio !== null
                                          ? `R:R ${row.riskRewardRatio.toFixed(2)}`
                                          : '—'}
                                      </div>
                                    </div>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="px-4 py-3 text-left">
                                  {isExpanded ? (
                                    <ChevronUp className="inline h-4 w-4 text-slate-400" />
                                  ) : (
                                    <ChevronDown className="inline h-4 w-4 text-slate-400" />
                                  )}
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                                  <td colSpan={7} className="px-5 py-4">
                                    {!row.allowed ? (
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {row.disallowedReasonFa}
                                      </p>
                                    ) : (
                                      <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="max-w-2xl space-y-2">
                                          <p className="text-xs leading-6 text-slate-700 dark:text-slate-200">
                                            {row.rationaleFa}
                                          </p>
                                          <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                                            <span>مومنتوم: {row.momentumRegimeFa}</span>
                                            <span>•</span>
                                            <span>وضعیت قوانین: {row.ruleStatusFa}</span>
                                            {row.targets.length > 0 && (
                                              <>
                                                <span>•</span>
                                                <span>
                                                  اهداف:{' '}
                                                  {row.targets
                                                    .map(
                                                      t =>
                                                        `${t.label}: ${formatPrice(t.price, forecast.marketType)}`
                                                    )
                                                    .join(' | ')}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={e => {
                                              e.stopPropagation();
                                              askAboutRow(row);
                                            }}
                                            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                                          >
                                            <MessageSquare className="h-3.5 w-3.5" />
                                            <span>تحلیل در چت‌بات</span>
                                          </button>
                                          {onOpenInStudio && (
                                            <button
                                              type="button"
                                              onClick={e => {
                                                e.stopPropagation();
                                                onOpenInStudio(
                                                  targetAsset.assetId,
                                                  row.timeframe,
                                                  targetAsset.marketType,
                                                  targetAsset.symbol,
                                                  targetAsset.name
                                                );
                                              }}
                                              className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                              <ArrowUpRight className="h-3.5 w-3.5" />
                                              <span>مشاهده در ویزارد</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ═════════════════════════════════════════════════════════════════
                  TAB 3: BI-DIRECTIONAL LIVE WIZARD SYNC PIPELINE
                 ═════════════════════════════════════════════════════════════════ */}
              {intelligenceTab === 'WIZARD_SYNC' && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0D1425]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                          پایپ‌لاین همگام‌سازی زنده با تب ویزارد
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          هر تصمیم تحلیلی از تایم‌فریم و کف مطلق تا پالایش سناریوها و زیرموج‌ها مستقیماً در ویزارد اعمال می‌شود.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => triggerWizardAction({ action: 'FULL_AUTOPILOT' }, 'AI_AUTOPILOT')}
                          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>اجرای کامل از ابتدا تا انتها</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerWizardAction({ action: 'PRUNE_INVALID' }, 'AI_AUTOPILOT')}
                          className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Filter className="h-3.5 w-3.5" />
                          <span>پالایش سناریوهای نامناسب</span>
                        </button>
                        {onOpenWizardAtStep && (
                          <button
                            type="button"
                            onClick={() => onOpenWizardAtStep(wizardSummary.step)}
                            className="flex items-center gap-1 rounded-xl border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
                          >
                            <span>باز کردن تب ویزارد</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Interactive 4-Step Connected Stepper */}
                    <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {wizardStages.map(stage => {
                        const Icon = stage.icon;
                        return (
                          <button
                            key={stage.index}
                            type="button"
                            onClick={() => onOpenWizardAtStep?.(stage.step)}
                            className={`group flex flex-col justify-between rounded-xl border p-3.5 text-right transition ${
                              stage.done
                                ? 'border-emerald-200/80 bg-emerald-50/40 hover:border-emerald-300 hover:bg-emerald-50/75 dark:border-emerald-500/25 dark:bg-emerald-500/[0.06] dark:hover:border-emerald-400/45 dark:hover:bg-emerald-500/[0.12]'
                                : 'border-slate-200/80 bg-slate-50/50 hover:border-indigo-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-indigo-500/45 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                <Icon className="h-3.5 w-3.5 text-indigo-500" />
                                مرحله {stage.index} · {stage.title}
                              </span>
                              {stage.done ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                              )}
                            </div>
                            <div className="mt-2.5 text-xs font-bold text-slate-900 dark:text-white">
                              {stage.value}
                            </div>
                            <div className="mt-1 text-[10.5px] text-indigo-600 opacity-0 transition group-hover:opacity-100 dark:text-indigo-400">
                              مشاهده در گام {stage.step} ویزارد ←
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {wizardSummary.activeMacroName && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900/70">
                        <span className="text-slate-600 dark:text-slate-300">
                          سناریوی فعال ویزارد:{' '}
                          <strong className="text-slate-950 dark:text-white">
                            {wizardSummary.activeMacroName}
                          </strong>
                        </span>
                        {wizardSummary.activeMacroValidity !== undefined && (
                          <span className="font-mono text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            اعتبار {wizardSummary.activeMacroValidity}%
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean Vertical Timeline of Sync Events & Pruned Scenarios */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0D1425]">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        گزارش لحظه‌ای عملیات همگام‌سازی ({assetJournal.length})
                      </h4>
                      {totalPrunedCount > 0 && (
                        <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {totalPrunedCount} سناریوی نامناسب حذف شده
                        </span>
                      )}
                    </div>

                    {assetJournal.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        هنوز رویداد همگام‌سازی برای {targetAsset.symbol} ثبت نشده است. با دکمه «اجرای کامل از ابتدا تا انتها» یا درخواست از چت‌بات، ویزارد به‌صورت زنده به‌روزرسانی می‌شود.
                      </div>
                    ) : (
                      <div className="mt-4 space-y-4">
                        {assetJournal.map(ev => (
                          <div
                            key={ev.id}
                            className="relative border-r-2 border-indigo-200 pr-4 dark:border-indigo-500/30"
                          >
                            <span className="absolute -right-[5px] top-1.5 h-2 w-2 rounded-full bg-indigo-500" />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white">
                                  {ev.titleFa}
                                </span>
                                <span className="text-[10.5px] font-medium text-indigo-600 dark:text-indigo-400">
                                  {STAGE_LABELS[ev.stage]}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                                <span>{formatTimeFa(ev.timestamp)}</span>
                                {onOpenWizardAtStep && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenWizardAtStep(ev.stepTarget)}
                                    className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                  >
                                    گام {ev.stepTarget}
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                              {ev.detailFa}
                            </p>

                            {ev.prunedScenarios && ev.prunedScenarios.length > 0 && (
                              <div className="mt-2.5 space-y-1.5 rounded-xl bg-rose-50/70 p-3 dark:bg-rose-500/[0.07]">
                                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                  سناریوهای حذف‌شده در پالایش:
                                </div>
                                {ev.prunedScenarios.map(pruned => (
                                  <div
                                    key={pruned.id}
                                    className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px] text-rose-700/90 dark:text-rose-200/90"
                                  >
                                    <span className="font-semibold">
                                      <XCircle className="ml-1 inline h-3.5 w-3.5 text-rose-500" />
                                      {pruned.name} ({pruned.validityScore}%)
                                    </span>
                                    <span className="text-rose-600/80 dark:text-rose-300/80">
                                      {pruned.reasonFa}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ─────────────────────────────────────────────────────────────────────
            PANE B: SPECIALIST ELLIOTT COPILOT CHAT (Locked Height & Clean UX)
           ───────────────────────────────────────────────────────────────────── */}
        {showChatPane && (
          <section
            data-testid="elliott-specialist-chat-panel"
            className={`${
              mobilePane === 'CHAT' ? 'flex' : 'hidden lg:flex'
            } ${
              layoutFocus === 'CHAT'
                ? 'flex-1 w-full'
                : 'flex-1 lg:flex-none lg:w-[440px] xl:w-[500px] 2xl:w-[550px]'
            } min-h-0 min-w-0 flex-col overflow-hidden bg-white dark:bg-[#090F1E]`}
          >
            {/* Compact Single-Row Chat Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-4 py-2.5 dark:border-slate-800/80 dark:bg-[#0B1222]/95 lg:px-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600/12 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-bold text-slate-950 dark:text-white leading-tight">
                    چت‌بات تخصصی الیوت
                  </h2>
                  <select
                    aria-label="انتخاب مهارت تخصصی عامل"
                    value={selectedSkillId}
                    onChange={e => setSelectedSkillId(e.target.value)}
                    className="mt-0.5 max-w-[195px] cursor-pointer truncate bg-transparent text-[11px] font-medium text-slate-500 outline-none hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
                  >
                    {availableSkills.map(skill => (
                      <option key={skill.id} value={skill.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {skill.titleFa}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Tactile Switch for Auto-Sync to Wizard */}
                <label
                  title="اعمال خودکار در ویزارد"
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
                >
                  <input
                    type="checkbox"
                    data-testid="chat-auto-sync-wizard-toggle"
                    checked={autoSyncChatToWizard}
                    onChange={e => setAutoSyncChatToWizard(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                      autoSyncChatToWizard
                        ? 'bg-indigo-600 dark:bg-indigo-500'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                        autoSyncChatToWizard ? '-translate-x-3.5' : '-translate-x-0.5'
                      }`}
                    />
                  </span>
                  <span className="hidden sm:inline whitespace-nowrap">همگام با ویزارد</span>
                </label>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMessages([])}
                    title="شروع گفت‌وگوی جدید"
                    aria-label="شروع گفت‌وگوی جدید"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Conversation Stream */}
            <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4 lg:px-5">
              {messages.length === 0 ? (
                <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center py-2">
                  <div className="text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-[15px] font-bold text-slate-950 dark:text-white">
                      دستیار موج‌شماری {targetAsset.symbol}
                    </h3>
                    <p className="mx-auto mt-1 max-w-sm text-xs leading-6 text-slate-500 dark:text-slate-400">
                      پرسش تحلیلی خود را بپرسید تا سناریوها و زیرموج‌ها مستقیماً در ویزارد اعمال شوند.
                    </p>
                  </div>

                  {/* Clean Compact 2×2 Prompt Starters */}
                  <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 text-right">
                    {starterCards.map(card => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => sendChatMessage(card.prompt)}
                          className="group flex items-start gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 text-right transition hover:border-indigo-400/70 hover:bg-slate-100/90 dark:border-slate-800 dark:bg-slate-900/55 dark:hover:border-indigo-400/55 dark:hover:bg-slate-800/90"
                        >
                          <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.accent}`}>
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">
                              {card.title}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                              {card.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-2xl space-y-5 pb-2">
                  {messages.map(msg => {
                    const isUser = msg.role === 'user';
                    const traceOpen = Boolean(expandedTraceMessageIds[msg.id]);
                    const hasTrace = Boolean(
                      (msg.toolCalls && msg.toolCalls.length > 0) ||
                        (msg.spans && msg.spans.length > 0) ||
                        (msg.graphPath && msg.graphPath.length > 0)
                    );

                    if (isUser) {
                      return (
                        <div key={msg.id} className="flex justify-start">
                          <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-indigo-600 px-3.5 py-2.5 text-[13px] leading-6 text-white shadow-xs dark:bg-indigo-500/95">
                            {msg.content}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="space-y-2.5 border-t border-slate-100 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800/70">
                        {/* Quiet Editorial Assistant Header */}
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                                msg.isError
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400'
                              }`}
                            >
                              {msg.isError ? <AlertTriangle className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">دستیار الیوت</span>
                            {msg.model && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span dir="ltr" className="truncate font-mono text-[10.5px] text-slate-400 dark:text-slate-500">
                                  {msg.providerLabel ? `${msg.providerLabel} · ` : ''}
                                  {msg.model}
                                </span>
                              </>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] text-slate-400 dark:text-slate-500">
                            {formatTimeFa(msg.createdAt)}
                          </span>
                        </div>

                        {/* Editorial Answer Canvas */}
                        <div
                          className={
                            msg.isError
                              ? 'rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                              : 'pr-1'
                          }
                        >
                          <SafeFormattedText text={msg.content} />

                          {/* Wizard Sync Result Strip or 1-Click Apply */}
                          {!msg.isError && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {msg.appliedWizardCommands && msg.appliedWizardCommands.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/75 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
                                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                  <span>
                                    در ویزارد اعمال شد:{' '}
                                    {msg.appliedWizardCommands
                                      .map(c => WIZARD_COMMAND_LABELS[c.action])
                                      .join('، ')}
                                  </span>
                                  {onOpenWizardAtStep && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenWizardAtStep()}
                                      className="font-bold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-300"
                                    >
                                      مشاهده در ویزارد
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerWizardAction(
                                      { action: 'FULL_AUTOPILOT' },
                                      'AI_CHAT',
                                      'تحلیل و ساختار این پاسخ در تب ویزارد اعمال شد.'
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-200"
                                >
                                  <Wand2 className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                                  <span>اعمال نتیجه در ویزارد</span>
                                </button>
                              )}

                              {/* Collapsible MCP / LangGraph Reasoning Trace Toggle */}
                              {hasTrace && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTraceMessageIds(prev => ({
                                      ...prev,
                                      [msg.id]: !prev[msg.id]
                                    }))
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/90 dark:hover:text-slate-100"
                                >
                                  <Wrench className="h-3.5 w-3.5" />
                                  <span>
                                    ابزارهای MCP
                                    {msg.toolCalls?.length ? ` (${msg.toolCalls.length})` : ''}
                                  </span>
                                  {traceOpen ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Compact Attached Forecast Card */}
                          {msg.forecastAttachment && (
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/55">
                              <div className="flex items-center gap-1.5 text-[11.5px]">
                                <Activity className="h-3.5 w-3.5 text-indigo-500" />
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {msg.forecastAttachment.symbol}
                                </span>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className={getSignalTone(msg.forecastAttachment.consensus.overallSignal).text}>
                                  {msg.forecastAttachment.consensus.overallSignalFa}
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">
                                  ({msg.forecastAttachment.consensus.alignmentPct}%)
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setForecast(msg.forecastAttachment!);
                                  setIntelligenceTab('OVERVIEW');
                                  setMobilePane('FORECAST');
                                  if (layoutFocus === 'CHAT') setLayoutFocus('SPLIT');
                                }}
                                className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                نمایش در پیش‌بین
                              </button>
                            </div>
                          )}

                          {/* Collapsible Reasoning & MCP Trace Inspector */}
                          {hasTrace && traceOpen && (
                            <div className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-[11px] dark:border-slate-800 dark:bg-slate-900/60">
                              {msg.graphPath && msg.graphPath.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">مسیر گراف:</span>
                                  {msg.graphPath.map((node, i) => (
                                    <React.Fragment key={`${node}-${i}`}>
                                      <span className="font-medium text-slate-700 dark:text-slate-200">
                                        {GRAPH_NODE_LABELS[node] || node}
                                      </span>
                                      {i < msg.graphPath!.length - 1 && <span className="text-slate-400">←</span>}
                                    </React.Fragment>
                                  ))}
                                </div>
                              )}

                              {msg.toolCalls && msg.toolCalls.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                                    ابزارهای MCP فراخوانی‌شده:
                                  </div>
                                  {msg.toolCalls.map(tc => (
                                    <div
                                      key={tc.id}
                                      className="flex items-start justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 dark:bg-slate-800/70"
                                    >
                                      <div>
                                        <span dir="ltr" className="font-mono font-semibold text-indigo-600 dark:text-indigo-300">
                                          {tc.name}
                                        </span>
                                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                          {tc.summaryFa}
                                        </p>
                                      </div>
                                      <span dir="ltr" className="shrink-0 font-mono text-[10.5px] text-slate-400">
                                        {tc.durationMs}ms
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {(msg.totalDurationMs || msg.usageMetadata?.totalTokenCount) && (
                                <div className="flex flex-wrap items-center gap-3 border-t border-slate-200/70 pt-2 font-mono text-[10.5px] text-slate-400 dark:border-slate-800">
                                  {msg.totalDurationMs !== undefined && <span>زمان کل: {msg.totalDurationMs}ms</span>}
                                  {msg.usageMetadata?.totalTokenCount !== undefined && (
                                    <span>توکن: {msg.usageMetadata.totalTokenCount.toLocaleString('en-US')}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Calm Thinking Indicator */}
                  {isChatSending && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                      <span>در حال تحلیل امواج الیوت و همگام‌سازی با ویزارد...</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Pinned Modern Composer */}
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-[#0B1222] lg:px-4">
              <div className="mx-auto max-w-2xl">
                <div className="rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xs transition focus-within:border-indigo-500/80 focus-within:ring-2 focus-within:ring-indigo-500/15 dark:border-slate-700/80 dark:bg-[#0E172B] dark:focus-within:border-indigo-400/80">
                  <textarea
                    rows={2}
                    value={chatInput}
                    onChange={e => setChatInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendChatMessage();
                      }
                    }}
                    placeholder={`درباره امواج ${targetAsset.symbol} بپرسید (Enter برای ارسال)...`}
                    className="max-h-28 w-full resize-none bg-transparent px-2.5 py-1 text-[13px] leading-6 text-slate-900 placeholder:text-slate-400 outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                  />

                  <div className="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 px-1.5 pt-1.5 dark:border-slate-800/80">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 min-w-0 truncate">
                      <span dir="ltr" className="font-mono font-medium text-slate-500 dark:text-slate-400">
                        {targetAsset.symbol}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr" className="font-mono">{activeTimeframe}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">گام {wizardSummary.step} ویزارد</span>
                    </div>

                    <button
                      type="button"
                      data-testid="ai-chat-send-btn"
                      onClick={() => sendChatMessage()}
                      disabled={isChatSending || !chatInput.trim()}
                      className="flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {isChatSending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>ارسال</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Standalone fallback Provider Settings Modal (only when parent doesn't host shared modal) */}
      {!onOpenProviderSettings && (
        <AiProviderSettingsModal
          isOpen={isFallbackModalOpen}
          onClose={() => setIsFallbackModalOpen(false)}
          settings={providerSettings}
          geminiModels={capabilities?.models ?? ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']}
          geminiConfigured={capabilities?.geminiConfigured ?? true}
          onSaveSettings={handleSaveSettings}
        />
      )}
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Browser-safe DTO types for Multi-Timeframe Elliott Forecaster, Specialist ReAct/LangGraph Agent,
 * OpenAI-Compatible Provider Profiles, and Bi-Directional AI <-> Wizard Synchronization.
 * Never imports server-only modules or @google/genai.
 */

import type { MarketType, PatternFamily, WaveDirection } from './elliott';

export type TradeActionSignal =
  | 'STRONG_BUY'
  | 'BUY'
  | 'WAIT_PULLBACK'
  | 'HOLD'
  | 'SELL'
  | 'STRONG_SELL'
  | 'DISALLOWED';

export type AiProviderKind = 'GEMINI' | 'OPENAI_COMPATIBLE';

export type GeminiThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface OpenAiCompatibleProfile {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  selectedModel: string;
  cachedModels: string[];
  lastTestedAt?: number;
  lastLatencyMs?: number;
}

export interface OpenAiConnectionTestResponseDto {
  ok: boolean;
  error?: string;
  baseUrl?: string;
  latencyMs?: number;
  modelsCount?: number;
  models?: Array<{ id: string; ownedBy?: string }>;
  modelChecked?: string;
  modelFoundInList?: boolean;
  chatProbeOk?: boolean;
  chatReplyPreview?: string;
  summaryFa?: string;
  warningFa?: string;
}

export interface AiChatConclusionDto {
  assetId: string;
  symbol: string;
  answerPreviewFa: string;
  fullAnswerFa: string;
  providerLabel?: string;
  model?: string;
  appliedCommandCount: number;
  timestamp: number;
}

export interface AiProviderSettingsState {
  activeProvider: AiProviderKind;
  geminiModel: string;
  geminiThinkingLevel: GeminiThinkingLevel;
  geminiApiKey?: string;
  activeOpenAiProfileId: string | null;
  openAiProfiles: OpenAiCompatibleProfile[];
}

export interface ActiveProviderRequestPayload {
  provider: AiProviderKind;
  model: string;
  thinkingLevel?: GeminiThinkingLevel;
  baseUrl?: string;
  apiKey?: string;
  providerName?: string;
}

export type AiWizardCommandType =
  | 'FULL_AUTOPILOT'
  | 'SET_TIMEFRAMES'
  | 'SET_BOTTOM'
  | 'GENERATE_MACRO'
  | 'PRUNE_INVALID'
  | 'DRILL_SUBWAVES'
  | 'SELECT_SCENARIO'
  | 'JUMP_STEP';

export interface AiWizardSyncCommand {
  action: AiWizardCommandType;
  highestTF?: string;
  lowestTF?: string;
  bottomPrice?: number;
  scenarioNameOrId?: string;
  targetStep?: 1 | 2 | 3;
  targetLegIndex?: number;
  reasonFa?: string;
}

export type AiWizardSyncStage =
  | 'TIMEFRAMES'
  | 'BOTTOM'
  | 'MACRO_SCENARIOS'
  | 'PRUNE_INVALID'
  | 'FRACTAL_SUBWAVES'
  | 'CONCLUSION';

export interface PrunedScenarioRecord {
  id: string;
  name: string;
  patternType: PatternFamily;
  validityScore: number;
  reasonFa: string;
}

export interface AiWizardSyncEvent {
  id: string;
  assetId: string;
  timestamp: number;
  stage: AiWizardSyncStage;
  stepTarget: 1 | 2 | 3;
  titleFa: string;
  detailFa: string;
  source: 'AI_AUTOPILOT' | 'AI_CHAT' | 'AI_FORECAST';
  prunedScenarios?: PrunedScenarioRecord[];
}

export interface WizardSyncContextSummary {
  step: 1 | 2 | 3;
  step1Phase: 'TIMEFRAMES' | 'BOTTOM';
  confirmedHighestTF: string;
  confirmedLowestTF: string;
  absoluteBottomPrice: number;
  absoluteBottomTimestamp: number;
  macroScenarioCount: number;
  validMacroScenarioCount: number;
  activeMacroName?: string;
  activeMacroPattern?: string;
  activeMacroValidity?: number;
  fractalNodeCount: number;
  drillDepth: number;
  subScenarioGroups: number;
}

export interface TimeframeForecastRowDto {
  timeframe: string;
  timeframeFa: string;
  degreeLabelFa: string;
  orderRank: number;
  allowed: boolean;
  disallowedReasonFa?: string;
  candleCount: number;
  currentPrice: number;
  signal: TradeActionSignal;
  signalLabelFa: string;
  direction: WaveDirection;
  patternType: PatternFamily;
  patternLabelFa: string;
  currentWave: string;
  confidencePct: number;
  validityScore: number;
  expectedMovePct: number;
  entryZone: { low: number; high: number } | null;
  stopLossPrice: number | null;
  targets: Array<{ label: string; price: number; pctFromCurrent: number }>;
  riskRewardRatio: number | null;
  momentumRegimeFa: string;
  ruleStatusFa: string;
  rationaleFa: string;
  expectedPathSummaryFa: string;
  nextLegsPreview: Array<{ label: string; targetPrice: number; ratioLabel: string }>;
}

export interface MultiTimeframeConsensusDto {
  overallSignal: TradeActionSignal;
  overallSignalFa: string;
  overallScore: number;
  bullishTimeframes: string[];
  bearishTimeframes: string[];
  neutralTimeframes: string[];
  macroBiasFa: string;
  microTimingFa: string;
  alignmentPct: number;
  bestEntryTimeframe: string | null;
  recommendedEntryZone: { low: number; high: number } | null;
  recommendedStopLoss: number | null;
  recommendedPrimaryTarget: number | null;
  conflictWarningFa: string | null;
}

export interface MultiTimeframeForecastDto {
  assetId: string;
  symbol: string;
  name: string;
  marketType: MarketType;
  sourceLabel: string;
  currentPrice: number;
  generatedAt: number;
  rows: TimeframeForecastRowDto[];
  consensus: MultiTimeframeConsensusDto;
}

export interface MultiTimeframeAiSynthesisDto {
  executiveSummaryFa: string;
  actionPlanFa: string;
  macroToMicroAlignmentFa: string;
  keyRisksFa: string[];
  model: string;
  providerLabel?: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

export interface AiForecastApiResponse {
  ok: boolean;
  error?: string;
  forecast?: MultiTimeframeForecastDto;
  aiSynthesis?: MultiTimeframeAiSynthesisDto | null;
  aiError?: string;
}

export type AgentGraphNodeIdDto =
  | 'router_node'
  | 'skill_loader_node'
  | 'react_reason_node'
  | 'mcp_tool_node'
  | 'synthesizer_node';

export interface LangfuseSpanDto {
  spanId: string;
  node: AgentGraphNodeIdDto;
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

export interface AgentToolCallDto {
  id: string;
  name: string;
  mcpTarget?: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summaryFa: string;
}

export interface AgentSkillPresetDto {
  id: string;
  titleFa: string;
  subtitleFa: string;
  mcpPromptName: string;
}

export interface AiCapabilitiesDto {
  ok: boolean;
  provider: string;
  defaultModel: string;
  models: string[];
  geminiConfigured: boolean;
  supportsOpenAiCompatible: boolean;
  skills: AgentSkillPresetDto[];
  mcpCounts: {
    tools: number;
    resources: number;
    promptsAndSkills: number;
  };
  graphNodes: Array<{ id: AgentGraphNodeIdDto; labelFa: string }>;
}

export interface AiChatApiResponse {
  ok: boolean;
  error?: string;
  traceId?: string;
  answer?: string;
  model?: string;
  providerLabel?: string;
  thinkingLevel?: string;
  activeSkillId?: string;
  graphPath?: AgentGraphNodeIdDto[];
  spans?: LangfuseSpanDto[];
  toolCalls?: AgentToolCallDto[];
  forecastAttachment?: MultiTimeframeForecastDto | null;
  wizardCommands?: AiWizardSyncCommand[];
  usageMetadata?: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
  totalDurationMs?: number;
}

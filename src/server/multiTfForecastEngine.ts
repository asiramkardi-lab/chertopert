/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Multi-Timeframe Advanced Elliott Wave Forecaster (15M -> 1H -> 4H -> 1D -> 1W -> 1M)
 * Runs real market data + deterministic 19-session Advanced Elliott engines across all timeframes,
 * computes Buy/Sell/Wait signals with PRZ, Stop-Loss/Invalidation, TP1/TP2/TP3, Risk/Reward,
 * and cross-timeframe fractal consensus, optionally enriched by Google Gemini synthesis.
 */

import { Type } from '@google/genai';
import type { Candle, MarketType, PatternFamily, WaveDirection, WaveScenario } from '../types/elliott.ts';
import { PATTERN_LABELS_FA, RulesEngine } from '../engine/rulesEngine.ts';
import { TargetProjectionEngine } from '../engine/targetProjectionEngine.ts';
import { BahariExpectedPathEngine } from '../engine/bahariExpectedPathEngine.ts';
import { AnglePenetrationEngine } from '../engine/anglePenetrationEngine.ts';
import { SmartRuleAlertEngine } from '../engine/smartRuleAlertEngine.ts';
import { auditAndSelectStrict19SessionScenarios } from '../engine/elliottStrictSelector.ts';
import { DEGREE_CONFIGS, getDegreeForTimeframe } from '../engine/fractalEngine.ts';
import {
  PRESET_ASSETS,
  loadMultiTfForRoute,
  resolveRoute,
  searchMarketSymbols
} from './marketProxy.ts';
import { getRealOrFallbackCandles } from '../data/marketDataService.ts';
import {
  DEFAULT_GEMINI_MODEL,
  formatGeminiError,
  getGeminiClient,
  isGeminiConfigured,
  resolveSafeGeminiModel,
  resolveThinkingLevel
} from './geminiClient.ts';
import {
  callOpenAiCompatibleChat,
  type LlmProviderConfig
} from './openaiCompatibleClient.ts';

export type TradeActionSignal =
  | 'STRONG_BUY'
  | 'BUY'
  | 'WAIT_PULLBACK'
  | 'HOLD'
  | 'SELL'
  | 'STRONG_SELL'
  | 'DISALLOWED';

export interface TimeframeForecastRow {
  timeframe: string;
  timeframeFa: string;
  degreeLabelFa: string;
  orderRank: number; // 0 = 15M (micro) ... 5 = 1M (macro)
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

export interface MultiTimeframeConsensus {
  overallSignal: TradeActionSignal;
  overallSignalFa: string;
  overallScore: number; // -100 (strong sell) to +100 (strong buy)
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

export interface MultiTimeframeForecastResult {
  assetId: string;
  symbol: string;
  name: string;
  marketType: MarketType;
  sourceLabel: string;
  currentPrice: number;
  generatedAt: number;
  rows: TimeframeForecastRow[]; // Ordered from finest (15M) to highest (1M)
  consensus: MultiTimeframeConsensus;
}

export interface MultiTimeframeAiSynthesis {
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

const ALL_TIMEFRAMES_MICRO_TO_MACRO: ReadonlyArray<{ tf: string; fa: string; weight: number }> = [
  { tf: '15M', fa: '۱۵ دقیقه (اسکالپ / ریزترین)', weight: 0.75 },
  { tf: '1H', fa: '۱ ساعته (روزانه کوتاه)', weight: 1.0 },
  { tf: '4H', fa: '۴ ساعته (نوسانی میان‌روز)', weight: 1.35 },
  { tf: '1D', fa: 'روزانه (اصلی معاملاتی)', weight: 1.8 },
  { tf: '1W', fa: 'هفتگی (روند میانی)', weight: 2.1 },
  { tf: '1M', fa: 'ماهانه (روند کلان / درشت‌ترین)', weight: 2.4 }
];

function roundSmart(price: number): number {
  if (!Number.isFinite(price)) return 0;
  const abs = Math.abs(price);
  if (abs >= 1000) return Math.round(price * 100) / 100;
  if (abs >= 10) return Math.round(price * 1000) / 1000;
  if (abs >= 0.1) return Math.round(price * 10000) / 10000;
  return Math.round(price * 1000000) / 1000000;
}

function signalLabelFa(signal: TradeActionSignal): string {
  switch (signal) {
    case 'STRONG_BUY':
      return 'خرید قوی';
    case 'BUY':
      return 'خرید';
    case 'WAIT_PULLBACK':
      return 'انتظار پولبک / ورود پله‌ای';
    case 'HOLD':
      return 'نگهداری / خنثی';
    case 'SELL':
      return 'فروش / کاهش پوزیشن';
    case 'STRONG_SELL':
      return 'فروش قوی';
    case 'DISALLOWED':
      return 'خارج از دامنه مجاز (بورس ایران)';
  }
}

function signalNumericScore(signal: TradeActionSignal): number {
  switch (signal) {
    case 'STRONG_BUY':
      return 90;
    case 'BUY':
      return 55;
    case 'WAIT_PULLBACK':
      return 20;
    case 'HOLD':
      return 0;
    case 'SELL':
      return -55;
    case 'STRONG_SELL':
      return -90;
    case 'DISALLOWED':
      return 0;
  }
}

function analyzeSingleTimeframe(
  tf: string,
  tfFa: string,
  orderRank: number,
  candles: Candle[],
  marketType: MarketType
): TimeframeForecastRow {
  const degree = getDegreeForTimeframe(tf);
  const degreeLabelFa = DEGREE_CONFIGS[degree]?.nameFa || degree;

  // Enforce Advanced Elliott 4-degree / >=4H floor for Tehran Stock Exchange
  if (marketType === 'TSE_IRAN' && (tf === '15M' || tf === '1H')) {
    const fallbackPrice = candles.length > 0 ? candles[candles.length - 1].close : 0;
    return {
      timeframe: tf,
      timeframeFa: tfFa,
      degreeLabelFa,
      orderRank,
      allowed: false,
      disallowedReasonFa:
        'طبق استاندارد الیوت پیشرفته در بورس ایران، موج‌شماری زیر تایم‌فریم ۴ ساعته به دلیل دامنه نوسان و محدودیت نقدشوندگی مجاز نیست.',
      candleCount: candles.length,
      currentPrice: roundSmart(fallbackPrice),
      signal: 'DISALLOWED',
      signalLabelFa: signalLabelFa('DISALLOWED'),
      direction: 'BULLISH',
      patternType: 'IDEAL_CYCLE',
      patternLabelFa: 'غیرمجاز در بورس ایران',
      currentWave: 'خارج از دامنه ۴ درجه',
      confidencePct: 0,
      validityScore: 0,
      expectedMovePct: 0,
      entryZone: null,
      stopLossPrice: null,
      targets: [],
      riskRewardRatio: null,
      momentumRegimeFa: '—',
      ruleStatusFa: 'محدودیت سقف ۴ درجه',
      rationaleFa: 'برای تصمیم‌گیری دقیق در بورس تهران از تایم‌فریم ۴ ساعته تا ماهانه استفاده کنید.',
      expectedPathSummaryFa: 'غیرفعال زیر ۴ ساعته',
      nextLegsPreview: []
    };
  }

  const lastCandle = candles[candles.length - 1];
  const currentPrice = lastCandle ? lastCandle.close : 0;

  if (candles.length < 12 || !lastCandle) {
    return {
      timeframe: tf,
      timeframeFa: tfFa,
      degreeLabelFa,
      orderRank,
      allowed: true,
      candleCount: candles.length,
      currentPrice: roundSmart(currentPrice),
      signal: 'HOLD',
      signalLabelFa: signalLabelFa('HOLD'),
      direction: 'BULLISH',
      patternType: 'IDEAL_CYCLE',
      patternLabelFa: 'داده ناکافی',
      currentWave: 'نامشخص',
      confidencePct: 30,
      validityScore: 0,
      expectedMovePct: 0,
      entryZone: null,
      stopLossPrice: null,
      targets: [],
      riskRewardRatio: null,
      momentumRegimeFa: 'داده کندلی محدود',
      ruleStatusFa: 'نیاز به کندل بیشتر',
      rationaleFa: 'تعداد کندل‌های موجود در این تایم‌فریم برای موج‌شماری معتبر کافی نیست.',
      expectedPathSummaryFa: 'در انتظار تکمیل داده',
      nextLegsPreview: []
    };
  }

  // Run deterministic 19-session Advanced Elliott candidate discovery + strict live-coverage & 19-session audit ranking
  const candidates: WaveScenario[] = RulesEngine.generateCandidateScenarios(candles, tf, degree);
  const strictSelection = auditAndSelectStrict19SessionScenarios(candidates, candles, {
    maxKept: 4,
    requireCurrentCoverage: true
  });
  const primary = strictSelection.kept[0] || candidates[0];

  if (!primary || primary.vertices.length < 2) {
    return {
      timeframe: tf,
      timeframeFa: tfFa,
      degreeLabelFa,
      orderRank,
      allowed: true,
      candleCount: candles.length,
      currentPrice: roundSmart(currentPrice),
      signal: 'HOLD',
      signalLabelFa: signalLabelFa('HOLD'),
      direction: 'BULLISH',
      patternType: 'IDEAL_CYCLE',
      patternLabelFa: 'ساختار در حال شکل‌گیری',
      currentWave: 'شروع ساختار',
      confidencePct: 35,
      validityScore: 50,
      expectedMovePct: 0,
      entryZone: null,
      stopLossPrice: null,
      targets: [],
      riskRewardRatio: null,
      momentumRegimeFa: 'خنثی',
      ruleStatusFa: 'بدون ساختار قطعی',
      rationaleFa: 'ساختار موجی شفاف در این تایم‌فریم شکل نگرفته است؛ انتظار برای تثبیت پیوت توصیه می‌شود.',
      expectedPathSummaryFa: 'در انتظار تثبیت موج اول',
      nextLegsPreview: []
    };
  }

  const projection = TargetProjectionEngine.projectScenario(primary, candles);
  const expectedPath = BahariExpectedPathEngine.buildExpectedPath(primary, candles);
  const angleReport = AnglePenetrationEngine.analyze(primary, candles);
  const smartAudit = SmartRuleAlertEngine.evaluateScenario(primary, candles);

  const primaryPrz = projection?.przZones?.[0] || null;
  const entryZone = primaryPrz
    ? {
        low: roundSmart(Math.min(primaryPrz.lowPrice, primaryPrz.highPrice)),
        high: roundSmart(Math.max(primaryPrz.lowPrice, primaryPrz.highPrice))
      }
    : null;

  // Determine directional next expected leg from Expected Path Engine (points[0] is ANCHOR; points[1..] are projected legs)
  const projectedPoints = (expectedPath?.points || []).filter(pt => pt.phaseKind !== 'ANCHOR');
  const firstLeg = projectedPoints[0] || null;
  const secondLeg = projectedPoints[1] || null;
  const nextDir: WaveDirection = firstLeg
    ? firstLeg.price >= currentPrice
      ? 'BULLISH'
      : 'BEARISH'
    : expectedPath?.nextDirection || primary.direction;

  // Build targets from Expected Path + TargetProjectionEngine
  const rawTargets: Array<{ label: string; price: number }> = [];
  if (firstLeg && Number.isFinite(firstLeg.price) && firstLeg.price > 0) {
    rawTargets.push({ label: `هدف موج ${firstLeg.label}`, price: firstLeg.price });
  }
  if (secondLeg && Number.isFinite(secondLeg.price) && secondLeg.price > 0) {
    const sameSide =
      nextDir === 'BULLISH' ? secondLeg.price > currentPrice : secondLeg.price < currentPrice;
    if (sameSide) {
      rawTargets.push({ label: `هدف موج ${secondLeg.label}`, price: secondLeg.price });
    }
  }
  if (projection?.targets && projection.targets.length > 0) {
    for (const t of projection.targets) {
      if (!Number.isFinite(t.price) || t.price <= 0) continue;
      const aligns = nextDir === 'BULLISH' ? t.price > currentPrice * 1.002 : t.price < currentPrice * 0.998;
      if (aligns && rawTargets.length < 3) {
        const duplicate = rawTargets.some(r => Math.abs(r.price - t.price) / Math.max(1e-9, currentPrice) < 0.008);
        if (!duplicate) {
          rawTargets.push({ label: t.label, price: t.price });
        }
      }
    }
  }

  const targets = rawTargets.slice(0, 3).map(t => ({
    label: t.label,
    price: roundSmart(t.price),
    pctFromCurrent: currentPrice > 0 ? Math.round(((t.price - currentPrice) / currentPrice) * 1000) / 10 : 0
  }));

  const primaryTarget = targets[0]?.price ?? null;
  const expectedMovePct =
    primaryTarget !== null && currentPrice > 0
      ? Math.round(((primaryTarget - currentPrice) / currentPrice) * 1000) / 10
      : 0;

  // Stop-loss / Invalidation price
  const rawInvalidation =
    expectedPath?.invalidationPrice ??
    primary.invalidationPrice ??
    projection?.invalidationPrice ??
    null;

  let stopLossPrice: number | null =
    rawInvalidation && Number.isFinite(rawInvalidation) && rawInvalidation > 0
      ? roundSmart(rawInvalidation)
      : null;

  // Validate stop-loss is on the protective side of currentPrice
  if (stopLossPrice !== null && currentPrice > 0) {
    const validSide = nextDir === 'BULLISH' ? stopLossPrice < currentPrice : stopLossPrice > currentPrice;
    if (!validSide) {
      const lastV = primary.vertices[primary.vertices.length - 1];
      const prevV = primary.vertices[primary.vertices.length - 2];
      const fallbackStop =
        nextDir === 'BULLISH'
          ? Math.min(lastV.price, prevV.price, currentPrice * 0.965)
          : Math.max(lastV.price, prevV.price, currentPrice * 1.035);
      stopLossPrice = roundSmart(fallbackStop);
    }
  }

  let riskRewardRatio: number | null = null;
  if (stopLossPrice !== null && primaryTarget !== null && currentPrice > 0) {
    const risk = Math.abs(currentPrice - stopLossPrice);
    const reward = Math.abs(primaryTarget - currentPrice);
    if (risk > 1e-9 && reward > 0) {
      riskRewardRatio = Math.round((reward / risk) * 100) / 100;
    }
  }

  // Classify signal deterministically from Elliott structure + Expected Path + Rule Health + R/R
  const lastLabel = (primary.vertices[primary.vertices.length - 1]?.label || '').toUpperCase();
  const isNearEndOfImpulse = lastLabel === '5' || primary.patternType === 'TERMINAL' || primary.patternType === 'ENDING_DIAGONAL';
  const isWave2Or4Entry = lastLabel === '2' || lastLabel === '4' || lastLabel === 'B' || lastLabel === 'C';
  const isHealthy = smartAudit.alertSeverity !== 'CRITICAL' && primary.validityScore >= 65;
  const goodRR = riskRewardRatio === null || riskRewardRatio >= 1.45;
  const strongRR = riskRewardRatio !== null && riskRewardRatio >= 2.2;

  let signal: TradeActionSignal = 'HOLD';
  if (nextDir === 'BULLISH') {
    if (isHealthy && (isWave2Or4Entry || expectedMovePct >= 4) && strongRR && primary.confidenceScore >= 72) {
      signal = 'STRONG_BUY';
    } else if (isHealthy && expectedMovePct >= 1.5 && goodRR) {
      signal = 'BUY';
    } else if (expectedMovePct > 0.5 && !goodRR) {
      signal = 'WAIT_PULLBACK';
    } else {
      signal = isNearEndOfImpulse ? 'HOLD' : 'WAIT_PULLBACK';
    }
  } else {
    if (isHealthy && (isNearEndOfImpulse || expectedMovePct <= -4) && strongRR && primary.confidenceScore >= 72) {
      signal = 'STRONG_SELL';
    } else if (isHealthy && expectedMovePct <= -1.5 && goodRR) {
      signal = 'SELL';
    } else if (expectedMovePct < -0.5) {
      signal = 'SELL';
    } else {
      signal = 'HOLD';
    }
  }

  const patternLabelFa = PATTERN_LABELS_FA[primary.patternType] || primary.patternType;
  const momentumRegimeFa = angleReport?.activeLegAngle?.regimeLabelFa || 'متوازن';
  const ruleStatusFa =
    smartAudit.alertSeverity === 'OK'
      ? 'قوانین سه‌گانه و کانال‌بندی معتبر'
      : smartAudit.alertSeverity === 'WARNING'
      ? `هشدار مرزی (${smartAudit.triggeredEdgeCaseCount} مورد)`
      : 'نیاز به بازبینی ساختاری';

  const expectedPathSummaryFa =
    expectedPath?.summaryFa ||
    (firstLeg
      ? `مسیر مورد انتظار: حرکت به سمت موج ${firstLeg.label} در تراز ${roundSmart(firstLeg.price).toLocaleString()}`
      : 'در حال تکمیل موج فعلی');

  const rationaleParts: string[] = [];
  rationaleParts.push(`الگوی غالب «${patternLabelFa}» در وضعیت «${primary.currentWave}».`);
  if (firstLeg) {
    rationaleParts.push(
      `گام بعدی مورد انتظار موج ${firstLeg.label} (${firstLeg.ratioLabel}) تا قیمت ${roundSmart(firstLeg.price).toLocaleString()} (${expectedMovePct >= 0 ? '+' : ''}${expectedMovePct}٪).`
    );
  }
  if (riskRewardRatio !== null) {
    rationaleParts.push(`نسبت ریسک به ریوارد برآوردی ${riskRewardRatio}x با حد ابطال ${stopLossPrice?.toLocaleString()}.`);
  }

  return {
    timeframe: tf,
    timeframeFa: tfFa,
    degreeLabelFa,
    orderRank,
    allowed: true,
    candleCount: candles.length,
    currentPrice: roundSmart(currentPrice),
    signal,
    signalLabelFa: signalLabelFa(signal),
    direction: nextDir,
    patternType: primary.patternType,
    patternLabelFa,
    currentWave: primary.currentWave,
    confidencePct: Math.max(25, Math.min(98, Math.round(primary.confidenceScore))),
    validityScore: Math.round(primary.validityScore),
    expectedMovePct,
    entryZone,
    stopLossPrice,
    targets,
    riskRewardRatio,
    momentumRegimeFa,
    ruleStatusFa,
    rationaleFa: rationaleParts.join(' '),
    expectedPathSummaryFa,
    nextLegsPreview: projectedPoints.slice(0, 3).map(pt => ({
      label: pt.label,
      targetPrice: roundSmart(pt.price),
      ratioLabel: pt.ratioLabel
    }))
  };
}

function buildConsensus(rows: TimeframeForecastRow[]): MultiTimeframeConsensus {
  const allowedRows = rows.filter(r => r.allowed && r.candleCount >= 12);
  let weightedSum = 0;
  let totalWeight = 0;
  const bullishTimeframes: string[] = [];
  const bearishTimeframes: string[] = [];
  const neutralTimeframes: string[] = [];

  for (const row of allowedRows) {
    const meta = ALL_TIMEFRAMES_MICRO_TO_MACRO.find(m => m.tf === row.timeframe);
    const w = (meta?.weight ?? 1) * Math.max(0.45, row.confidencePct / 100);
    const s = signalNumericScore(row.signal);
    weightedSum += s * w;
    totalWeight += w;

    if (row.signal === 'STRONG_BUY' || row.signal === 'BUY') {
      bullishTimeframes.push(row.timeframe);
    } else if (row.signal === 'STRONG_SELL' || row.signal === 'SELL') {
      bearishTimeframes.push(row.timeframe);
    } else {
      neutralTimeframes.push(row.timeframe);
    }
  }

  const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  let overallSignal: TradeActionSignal = 'HOLD';
  if (overallScore >= 52) overallSignal = 'STRONG_BUY';
  else if (overallScore >= 20) overallSignal = 'BUY';
  else if (overallScore >= 6) overallSignal = 'WAIT_PULLBACK';
  else if (overallScore <= -52) overallSignal = 'STRONG_SELL';
  else if (overallScore <= -20) overallSignal = 'SELL';
  else overallSignal = 'HOLD';

  const dominantCount = Math.max(bullishTimeframes.length, bearishTimeframes.length, neutralTimeframes.length);
  const alignmentPct = allowedRows.length > 0 ? Math.round((dominantCount / allowedRows.length) * 100) : 0;

  // Macro rows (1W, 1M, 1D) vs Micro rows (15M, 1H, 4H)
  const macroRows = allowedRows.filter(r => ['1D', '1W', '1M'].includes(r.timeframe));
  const microRows = allowedRows.filter(r => ['15M', '1H', '4H'].includes(r.timeframe));

  const macroAvg =
    macroRows.length > 0
      ? macroRows.reduce((acc, r) => acc + signalNumericScore(r.signal), 0) / macroRows.length
      : overallScore;
  const microAvg =
    microRows.length > 0
      ? microRows.reduce((acc, r) => acc + signalNumericScore(r.signal), 0) / microRows.length
      : overallScore;

  const macroBiasFa =
    macroAvg >= 20
      ? 'روند کلان (روزانه تا ماهانه) صعودی و هم‌راستا با خرید است.'
      : macroAvg <= -20
      ? 'روند کلان (روزانه تا ماهانه) نزولی و در فاز عرضه یا اصلاح عمیق است.'
      : 'روند کلان در وضعیت خنثی یا انتقال بین دو سیکل قرار دارد.';

  const microTimingFa =
    microAvg >= 20
      ? 'تایم‌فریم‌های ریز (۱۵ دقیقه تا ۴ ساعته) سیگنال ورود و شتاب خرید صادر کرده‌اند.'
      : microAvg <= -20
      ? 'تایم‌فریم‌های ریز در حال اصلاح کوتاه‌مدت یا فشار فروش هستند.'
      : 'تایم‌فریم‌های ریز در فاز تراکم هستند؛ منتظر شکست یا لمس PRZ بمانید.';

  let conflictWarningFa: string | null = null;
  if (macroAvg >= 25 && microAvg <= -20) {
    conflictWarningFa =
      'واگرایی فرکتالی: روند کلان صعودی است اما تایم‌فریم‌های پایین در اصلاح کوتاه‌مدت قرار دارند — بهترین فرصت ورود پله‌ای پس از اتمام اصلاح تایم پایین.';
  } else if (macroAvg <= -25 && microAvg >= 20) {
    conflictWarningFa =
      'هشدار خلاف روند: جهش فعلی تایم‌فریم‌های پایین ممکن است صرفاً یک موج اصلاحی B یا 4 در دل روند نزولی کلان باشد؛ حد ضرر را فشرده رعایت کنید.';
  }

  // Pick best execution timeframe (prefer 4H or 1D aligned with overall direction)
  const alignedExecution =
    allowedRows.find(
      r =>
        (r.timeframe === '4H' || r.timeframe === '1D') &&
        ((overallScore >= 0 && r.direction === 'BULLISH') || (overallScore < 0 && r.direction === 'BEARISH'))
    ) ||
    allowedRows.find(r => r.timeframe === '1D') ||
    allowedRows[0] ||
    null;

  return {
    overallSignal,
    overallSignalFa: signalLabelFa(overallSignal),
    overallScore,
    bullishTimeframes,
    bearishTimeframes,
    neutralTimeframes,
    macroBiasFa,
    microTimingFa,
    alignmentPct,
    bestEntryTimeframe: alignedExecution?.timeframe ?? null,
    recommendedEntryZone: alignedExecution?.entryZone ?? null,
    recommendedStopLoss: alignedExecution?.stopLossPrice ?? null,
    recommendedPrimaryTarget: alignedExecution?.targets[0]?.price ?? null,
    conflictWarningFa
  };
}

export async function runMultiTimeframeForecast(params: {
  assetId?: string;
  symbol?: string;
  marketType?: MarketType;
  query?: string;
}): Promise<MultiTimeframeForecastResult> {
  let assetId = (params.assetId || '').trim();
  let symbolHint = (params.symbol || '').trim();
  let marketHint: string | undefined = params.marketType;

  // If caller passed a free-text query (e.g. "AAPL", "فولاد", "شپنا", "ETH"), resolve via live search first
  if (!assetId && params.query) {
    const q = params.query.trim();
    const upper = q.toUpperCase();
    if (PRESET_ASSETS[upper]) {
      assetId = upper;
    } else {
      const results = await searchMarketSymbols(q);
      if (results.length > 0) {
        assetId = results[0].id;
        symbolHint = results[0].symbol;
        marketHint = results[0].marketType;
      } else {
        assetId = upper.replace(/[^A-Z0-9._=-]/g, '') || 'BTCUSDT';
        symbolHint = q;
      }
    }
  }

  if (!assetId) assetId = 'BTCUSDT';

  const route = resolveRoute(assetId, marketHint, symbolHint) || PRESET_ASSETS.BTCUSDT;
  const requestedTfs = ALL_TIMEFRAMES_MICRO_TO_MACRO.map(t => t.tf);

  let dataByTf: Record<string, Candle[]> = {};
  let sourceLabel = 'داده واقعی بازار';
  try {
    const loaded = await Promise.race([
      loadMultiTfForRoute(route, requestedTfs),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Multi-TF live data fetch timeout')), 7500)
      )
    ]);
    dataByTf = loaded.dataByTf;
    sourceLabel = loaded.sourceLabel;
  } catch {
    sourceLabel = 'داده مرجع تحلیلی (آفلاین)';
  }

  // Ensure every timeframe has usable candles (fallback to deterministic dataset only if live feed returned empty)
  for (const tfMeta of ALL_TIMEFRAMES_MICRO_TO_MACRO) {
    if (!dataByTf[tfMeta.tf] || dataByTf[tfMeta.tf].length < 10) {
      dataByTf[tfMeta.tf] = getRealOrFallbackCandles(route.assetId, tfMeta.tf, 120);
    }
  }

  const rows: TimeframeForecastRow[] = ALL_TIMEFRAMES_MICRO_TO_MACRO.map((tfMeta, idx) =>
    analyzeSingleTimeframe(tfMeta.tf, tfMeta.fa, idx, dataByTf[tfMeta.tf] || [], route.marketType)
  );

  // Pick freshest current price from lowest valid timeframe with candles
  const priceRow = rows.find(r => r.allowed && r.currentPrice > 0) || rows.find(r => r.currentPrice > 0);
  const currentPrice = priceRow?.currentPrice ?? 0;
  const consensus = buildConsensus(rows);

  return {
    assetId: route.assetId,
    symbol: route.symbol,
    name: route.name,
    marketType: route.marketType,
    sourceLabel,
    currentPrice,
    generatedAt: Date.now(),
    rows,
    consensus
  };
}

export async function generateGeminiForecastSynthesis(
  forecast: MultiTimeframeForecastResult,
  options?: { model?: string; thinkingLevel?: string; providerConfig?: LlmProviderConfig }
): Promise<{ synthesis: MultiTimeframeAiSynthesis | null; error?: string }> {
  const compactMatrix = forecast.rows.map(r => ({
    tf: r.timeframe,
    allowed: r.allowed,
    signal: r.signal,
    pattern: r.patternLabelFa,
    wave: r.currentWave,
    confidence: r.confidencePct,
    expectedMovePct: r.expectedMovePct,
    entryZone: r.entryZone,
    stopLoss: r.stopLossPrice,
    tp1: r.targets[0]?.price ?? null,
    rr: r.riskRewardRatio
  }));

  const userPrompt = `نماد: ${forecast.name} (${forecast.symbol}) — بازار: ${forecast.marketType} — قیمت فعلی: ${forecast.currentPrice}
اجماع چندتایم‌فریمی: ${forecast.consensus.overallSignalFa} (امتیاز ${forecast.consensus.overallScore}، همگرایی ${forecast.consensus.alignmentPct}٪)
گرایش کلان: ${forecast.consensus.macroBiasFa}
زمان‌بندی ریز: ${forecast.consensus.microTimingFa}
هشدار تعارض: ${forecast.consensus.conflictWarningFa || 'ندارد'}
ماتریس تایم‌فریم‌ها (از ۱۵ دقیقه تا ماهانه):
${JSON.stringify(compactMatrix)}

به زبان فارسی روان، حرفه‌ای و دقیق بر اساس اصول الیوت پیشرفته (۱۹ جلسه، قوانین سه‌گانه، PRZ/TMV، کانال‌بندی و سقف ۴ درجه بورس ایران) تحلیل اجرایی خرید یا فروش این نماد را بنویس.`;

  const systemInstruction =
    'تو تحلیلگر ارشد امواج الیوت پیشرفته هستی. فقط بر اساس اعداد واقعی ماتریس ارائه‌شده پاسخ بده و هرگز عدد یا سطح قیمتی ساختگی اختراع نکن. پاسخ کوتاه، شفاف و عملیاتی باشد.';

  // OpenAI-Compatible Provider Path
  if (options?.providerConfig?.provider === 'OPENAI_COMPATIBLE') {
    const cfg = options.providerConfig;
    try {
      const jsonSystemInstruction = `${systemInstruction}
خروجی را دقیقاً به صورت یک شیء JSON معتبر با کلیدهای زیر برگردان و هیچ متن اضافی بیرون JSON ننویس:
{"executiveSummaryFa":"...","actionPlanFa":"...","macroToMicroAlignmentFa":"...","keyRisksFa":["...","..."]}`;

      const result = await callOpenAiCompatibleChat({
        config: cfg,
        messages: [
          { role: 'system', content: jsonSystemInstruction },
          { role: 'user', content: userPrompt }
        ],
        jsonMode: true,
        temperature: 0.2
      });

      let rawJson = result.text.trim();
      const fenced = rawJson.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenced && fenced[1]) rawJson = fenced[1].trim();
      const firstBrace = rawJson.indexOf('{');
      const lastBrace = rawJson.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        rawJson = rawJson.slice(firstBrace, lastBrace + 1);
      }

      const parsed = JSON.parse(rawJson || '{}') as {
        executiveSummaryFa?: string;
        actionPlanFa?: string;
        macroToMicroAlignmentFa?: string;
        keyRisksFa?: string[];
      };

      return {
        synthesis: {
          executiveSummaryFa: parsed.executiveSummaryFa || forecast.consensus.macroBiasFa,
          actionPlanFa: parsed.actionPlanFa || forecast.consensus.microTimingFa,
          macroToMicroAlignmentFa:
            parsed.macroToMicroAlignmentFa || forecast.consensus.conflictWarningFa || forecast.consensus.macroBiasFa,
          keyRisksFa: Array.isArray(parsed.keyRisksFa) && parsed.keyRisksFa.length > 0 ? parsed.keyRisksFa.slice(0, 4) : [],
          model: result.modelUsed,
          providerLabel: cfg.providerName || 'OpenAI-Compatible',
          usageMetadata: result.usage
        }
      };
    } catch (err) {
      return {
        synthesis: null,
        error: err instanceof Error ? err.message : 'خطا در دریافت جمع‌بندی از پروایدر OpenAI-Compatible'
      };
    }
  }

  // Default Google Gemini Path (supports optional user-supplied Gemini API key via server proxy)
  const customGeminiKey =
    options?.providerConfig?.provider === 'GEMINI' ? options.providerConfig.apiKey : undefined;

  if (!isGeminiConfigured(customGeminiKey)) {
    return {
      synthesis: null,
      error:
        'کلید اتصال Google Gemini تنظیم نشده است. می‌توانید در پنجره تنظیمات هوش مصنوعی کلید API گوگل را وارد کنید. نتایج ماتریس قطعی امواج الیوت در بالا نمایش داده شده است.'
    };
  }

  try {
    const ai = getGeminiClient(customGeminiKey);
    const model = resolveSafeGeminiModel(options?.model || DEFAULT_GEMINI_MODEL);
    const thinkingLevel = resolveThinkingLevel(options?.thinkingLevel || 'MEDIUM', model);

    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummaryFa: {
              type: Type.STRING,
              description: 'جمع‌بندی اجرایی ۲ تا ۳ جمله‌ای درباره وضعیت خرید/فروش نماد'
            },
            actionPlanFa: {
              type: Type.STRING,
              description: 'برنامه عملیاتی ورود پله‌ای، حد ابطال و سیو سود در تایم‌فریم‌های کلیدی'
            },
            macroToMicroAlignmentFa: {
              type: Type.STRING,
              description: 'تحلیل هم‌راستایی یا واگرایی بین تایم‌فریم‌های درشت (هفتگی/ماهانه) و ریز (۱۵ دقیقه/۱ ساعته/۴ ساعته)'
            },
            keyRisksFa: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '۲ تا ۳ ریسک کلیدی و شرط ابطال سناریو'
            }
          },
          required: ['executiveSummaryFa', 'actionPlanFa', 'macroToMicroAlignmentFa', 'keyRisksFa']
        }
      }
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      executiveSummaryFa?: string;
      actionPlanFa?: string;
      macroToMicroAlignmentFa?: string;
      keyRisksFa?: string[];
    };

    return {
      synthesis: {
        executiveSummaryFa: parsed.executiveSummaryFa || forecast.consensus.macroBiasFa,
        actionPlanFa: parsed.actionPlanFa || forecast.consensus.microTimingFa,
        macroToMicroAlignmentFa:
          parsed.macroToMicroAlignmentFa || forecast.consensus.conflictWarningFa || forecast.consensus.macroBiasFa,
        keyRisksFa: Array.isArray(parsed.keyRisksFa) && parsed.keyRisksFa.length > 0 ? parsed.keyRisksFa.slice(0, 4) : [],
        model,
        providerLabel: 'Google Gemini',
        usageMetadata: response.usageMetadata
          ? {
              promptTokenCount: response.usageMetadata.promptTokenCount,
              candidatesTokenCount: response.usageMetadata.candidatesTokenCount,
              totalTokenCount: response.usageMetadata.totalTokenCount
            }
          : undefined
      }
    };
  } catch (err) {
    const formatted = formatGeminiError(err);
    return {
      synthesis: null,
      error: formatted.message
    };
  }
}

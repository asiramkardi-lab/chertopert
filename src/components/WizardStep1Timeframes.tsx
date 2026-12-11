/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Wizard Step 1 (Strictly Two Sequential Phases):
 * Phase 1 (TIMEFRAMES): Evaluate, visualize & confirm Highest and Lowest valid timeframes.
 * Phase 2 (BOTTOM): Inspect, compare swing-low candidates & anchor the Absolute Bottom on the confirmed timeframe.
 */

import React, { useMemo } from 'react';
import {
  TimeframeBoundaryReport,
  WaveVertex,
  Candle
} from '../types/elliott';
import { TIMEFRAME_LABELS_FA, getLowerTimeframe } from '../data/sampleMarketData';
import { DEGREE_CONFIGS } from '../engine/fractalEngine';
import { PatternEngines } from '../engine/patternEngines';
import { RulesEngine } from '../engine/rulesEngine';
import {
  Compass,
  Anchor,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Layers,
  Crosshair,
  ShieldAlert,
  ChevronRight,
  ChevronLeft,
  Lock,
  Check,
  Sparkles
} from 'lucide-react';

export type Step1Phase = 'TIMEFRAMES' | 'BOTTOM';

interface WizardStep1TimeframesProps {
  phase: Step1Phase;
  timeframesConfirmed: boolean;
  onChangePhase: (phase: Step1Phase) => void;
  onConfirmTimeframesPhase: () => void;
  assetMarketType: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  maxAllowedDegree: number;
  boundaryReport: TimeframeBoundaryReport;
  confirmedHighestTF: string;
  confirmedLowestTF: string;
  previewTF: string;
  onChangeHighestTF: (tf: string) => void;
  onChangeLowestTF: (tf: string) => void;
  onSelectPreviewTF: (tf: string) => void;
  absoluteBottom: WaveVertex;
  highestTfCandles: Candle[];
  lowerTfCorrespondingCount: number;
  isPickingBottom: boolean;
  onTogglePickBottom: () => void;
  onResetAutoBottom: () => void;
  onSelectStartCandleIndex?: (candleIndex: number) => void;
  onInspectLowerTfWindow: () => void;
  isInspectingLowerWindow: boolean;
  onProceedToStep2: () => void;
}

const TF_ORDER = ['1M', '1W', '1D', '4H', '1H', '15M'];

interface BottomCandidate {
  candleIndex: number;
  price: number;
  tagFa: string;
  remainingCandles: number;
  hasLowerLowLater: boolean;
}

export const WizardStep1Timeframes: React.FC<WizardStep1TimeframesProps> = ({
  phase,
  timeframesConfirmed,
  onChangePhase,
  onConfirmTimeframesPhase,
  assetMarketType,
  maxAllowedDegree,
  boundaryReport,
  confirmedHighestTF,
  confirmedLowestTF,
  previewTF,
  onChangeHighestTF,
  onChangeLowestTF,
  onSelectPreviewTF,
  absoluteBottom,
  highestTfCandles,
  lowerTfCorrespondingCount,
  isPickingBottom,
  onTogglePickBottom,
  onResetAutoBottom,
  onSelectStartCandleIndex,
  onInspectLowerTfWindow,
  isInspectingLowerWindow,
  onProceedToStep2
}) => {
  const remainingCandlesAfterBottom = Math.max(0, highestTfCandles.length - 1 - absoluteBottom.candleIndex);
  const hasMinCandlesFromBottom = remainingCandlesAfterBottom >= 8;

  const brokenLowerLow = highestTfCandles
    .slice(absoluteBottom.candleIndex + 1)
    .some(c => c.low < absoluteBottom.price * 0.998);

  const inputPreFlight = useMemo(
    () => PatternEngines.validateInputData(highestTfCandles, confirmedHighestTF),
    [highestTfCandles, confirmedHighestTF]
  );

  const bottomEval = useMemo(
    () => RulesEngine.evaluateAbsoluteBottomAndValidLows(highestTfCandles, [absoluteBottom], 'BULLISH'),
    [highestTfCandles, absoluteBottom]
  );

  // Extract top 3 structural swing-low candidates in the eligible leading zone
  const swingLowCandidates: BottomCandidate[] = useMemo(() => {
    if (highestTfCandles.length < 10) return [];
    const maxStartIdx = Math.max(2, highestTfCandles.length - 9);
    const searchLimit = Math.min(maxStartIdx, Math.max(6, Math.floor(highestTfCandles.length * 0.65)));

    let absIdx = 0;
    let absLow = highestTfCandles[0].low;
    for (let i = 1; i <= searchLimit; i++) {
      if (highestTfCandles[i].low < absLow) {
        absLow = highestTfCandles[i].low;
        absIdx = i;
      }
    }

    const candidates: BottomCandidate[] = [
      {
        candleIndex: absIdx,
        price: absLow,
        tagFa: 'کف مطلق داده',
        remainingCandles: highestTfCandles.length - 1 - absIdx,
        hasLowerLowLater: highestTfCandles.slice(absIdx + 1).some(c => c.low < absLow * 0.998)
      }
    ];

    const localLows: Array<{ idx: number; price: number }> = [];
    for (let i = 2; i <= searchLimit - 1; i++) {
      const low = highestTfCandles[i].low;
      if (
        low <= highestTfCandles[i - 1].low &&
        low <= highestTfCandles[i + 1].low &&
        low <= highestTfCandles[i - 2].low &&
        (i + 2 >= highestTfCandles.length || low <= highestTfCandles[i + 2].low)
      ) {
        localLows.push({ idx: i, price: low });
      }
    }

    localLows.sort((a, b) => a.price - b.price);
    for (const ll of localLows) {
      if (candidates.length >= 3) break;
      if (candidates.some(c => Math.abs(c.candleIndex - ll.idx) < 4)) continue;
      candidates.push({
        candleIndex: ll.idx,
        price: ll.price,
        tagFa: ll.idx > absIdx ? 'کف ساختار جدید' : 'پیوت اصلی قبلی',
        remainingCandles: highestTfCandles.length - 1 - ll.idx,
        hasLowerLowLater: highestTfCandles.slice(ll.idx + 1).some(c => c.low < ll.price * 0.998)
      });
    }

    return candidates;
  }, [highestTfCandles]);

  const lowerTF = getLowerTimeframe(confirmedHighestTF);
  const highestIdx = TF_ORDER.indexOf(confirmedHighestTF);
  const lowestIdx = TF_ORDER.indexOf(confirmedLowestTF);
  const tfRangeInvalid = highestIdx === -1 || lowestIdx === -1 || highestIdx > lowestIdx;

  const isRecommendedRange =
    confirmedHighestTF === boundaryReport.highestValidTF &&
    confirmedLowestTF === boundaryReport.lowestValidTF;

  const availableTFs = TF_ORDER.filter(tf => Boolean(boundaryReport.evaluations[tf]));
  const canProceedToStep2 = !tfRangeInvalid && hasMinCandlesFromBottom;

  const handleApplyRecommendedTFs = () => {
    onChangeHighestTF(boundaryReport.highestValidTF);
    onChangeLowestTF(boundaryReport.lowestValidTF);
    onSelectPreviewTF(boundaryReport.highestValidTF);
  };

  return (
    <div className="flex flex-col h-full bg-transparent">
      {/* Slim Two-Phase Header Switcher inside Stage 1 */}
      <div className="px-3 sm:px-3.5 pt-2 pb-2 border-b border-slate-200 dark:border-slate-800/90 space-y-2 shrink-0 bg-slate-50/90 dark:bg-[#080e1f]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-cyan-500/12 border border-cyan-500/30 flex items-center justify-center shrink-0">
              {phase === 'TIMEFRAMES' ? (
                <Compass className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              ) : (
                <Anchor className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              )}
            </span>
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {phase === 'TIMEFRAMES'
                ? 'فاز ۱: تعیین مرزهای تایم‌فریم'
                : 'فاز ۲: انتخاب کف مطلق و کندل شروع'}
            </h2>
          </div>
        </div>

        {/* Crisp Segmented Phase Switcher */}
        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-xl p-1">
          <button
            type="button"
            data-testid="step1-phase-timeframes-tab"
            onClick={() => onChangePhase('TIMEFRAMES')}
            className={`min-h-[40px] sm:min-h-0 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
              phase === 'TIMEFRAMES'
                ? 'bg-cyan-600 text-white shadow-sm'
                : timeframesConfirmed
                ? 'text-emerald-700 dark:text-emerald-300 hover:bg-white dark:hover:bg-slate-900'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {timeframesConfirmed && phase !== 'TIMEFRAMES' ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <span className={`w-4 h-4 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${phase === 'TIMEFRAMES' ? 'bg-black/20 text-white' : 'bg-slate-200 dark:bg-black/25 text-slate-700 dark:text-slate-300'}`}>
                1
              </span>
            )}
            <span>مرز تایم‌فریم</span>
          </button>

          <button
            type="button"
            data-testid="step1-phase-bottom-tab"
            disabled={!timeframesConfirmed}
            onClick={() => {
              if (timeframesConfirmed) onChangePhase('BOTTOM');
            }}
            title={!timeframesConfirmed ? 'ابتدا محدوده تایم‌فریم را تأیید کنید' : 'رفتن به انتخاب کف مطلق'}
            className={`min-h-[40px] sm:min-h-0 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
              !timeframesConfirmed
                ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed'
                : phase === 'BOTTOM'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900'
            }`}
          >
            {!timeframesConfirmed ? (
              <Lock className="w-3 h-3 text-slate-400 dark:text-slate-600 shrink-0" />
            ) : (
              <span className={`w-4 h-4 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${phase === 'BOTTOM' ? 'bg-black/20 text-white' : 'bg-slate-200 dark:bg-black/25 text-slate-700 dark:text-slate-300'}`}>
                2
              </span>
            )}
            <span>کف مطلق</span>
          </button>
        </div>
      </div>

      {/* Phase Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {phase === 'TIMEFRAMES' ? (
          <>
            {/* Interactive Visual Timeframe Span Ladder */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">محدوده فعال موج‌شماری</span>
                {!isRecommendedRange ? (
                  <button
                    type="button"
                    onClick={handleApplyRecommendedTFs}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 hover:text-cyan-600 dark:text-cyan-300 dark:hover:text-cyan-200 transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>پیشنهاد سیستم ({boundaryReport.highestValidTF} ← {boundaryReport.lowestValidTF})</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                    مطابق پیشنهاد سیستم
                  </span>
                )}
              </div>

              {/* 6-Node Interactive Visual Ladder (3x2 Touch Grid on Mobile, 6-Col on Tablet/Desktop) */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-1 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/90 rounded-lg p-1.5">
                {TF_ORDER.map((tf, idx) => {
                  const ev = boundaryReport.evaluations[tf];
                  const isAvailable = Boolean(ev);
                  const inSpan = !tfRangeInvalid && idx >= highestIdx && idx <= lowestIdx;
                  const isHigh = tf === confirmedHighestTF;
                  const isLow = tf === confirmedLowestTF;
                  const isPreview = previewTF === tf;

                  return (
                    <button
                      key={tf}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => isAvailable && onSelectPreviewTF(tf)}
                      className={`relative min-h-[44px] sm:min-h-0 py-2 px-1 rounded-md text-center transition-colors ${
                        !isAvailable
                          ? 'opacity-30 cursor-not-allowed text-slate-400 dark:text-slate-600'
                          : isHigh
                          ? 'bg-cyan-50 dark:bg-cyan-600/25 border border-cyan-500/70 text-cyan-800 dark:text-cyan-200 font-bold'
                          : isLow
                          ? 'bg-indigo-50 dark:bg-indigo-600/25 border border-indigo-500/70 text-indigo-800 dark:text-indigo-200 font-bold'
                          : inSpan
                          ? 'bg-white dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold'
                          : isPreview
                          ? 'bg-white dark:bg-slate-900 border border-slate-400 dark:border-slate-600 text-slate-800 dark:text-slate-300'
                          : 'border border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
                      }`}
                    >
                      <span className="block font-mono text-[11px] leading-none">{tf}</span>
                      <span className="block text-[9.5px] mt-1 leading-none truncate">
                        {isHigh ? 'شروع' : isLow ? 'سقف' : inSpan ? 'معتبر' : ev?.isEligibleForCounting ? 'مجاز' : 'محدود'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Precision Boundary Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between">
                    <span>بالاترین تایم‌فریم (شروع کلان)</span>
                    <span className="font-mono text-cyan-700 dark:text-cyan-400 font-semibold">{confirmedHighestTF}</span>
                  </label>
                  <select
                    data-testid="step1-highest-tf-select"
                    value={confirmedHighestTF}
                    onChange={e => onChangeHighestTF(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-cyan-500/50 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-cyan-500 transition-colors"
                  >
                    {availableTFs.map(tf => (
                      <option key={tf} value={tf}>
                        {TIMEFRAME_LABELS_FA[tf] || tf} ({tf})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between">
                    <span>پایین‌ترین تایم‌فریم (حد فرکتال)</span>
                    <span className="font-mono text-indigo-700 dark:text-indigo-400 font-semibold">{confirmedLowestTF}</span>
                  </label>
                  <select
                    data-testid="step1-lowest-tf-select"
                    value={confirmedLowestTF}
                    onChange={e => onChangeLowestTF(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-indigo-500/50 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 transition-colors"
                  >
                    {availableTFs.map(tf => (
                      <option key={tf} value={tf}>
                        {TIMEFRAME_LABELS_FA[tf] || tf} ({tf})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {tfRangeInvalid && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>بالاترین تایم‌فریم باید بزرگ‌تر یا مساوی پایین‌ترین تایم‌فریم باشد.</span>
                </div>
              )}
            </div>

            {/* Data Integrity Audit (Clean Unboxed Telemetry) */}
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                !inputPreFlight.valid
                  ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-500/35 text-rose-800 dark:text-rose-200'
                  : inputPreFlight.warnings.length > 0
                  ? 'bg-amber-50 dark:bg-amber-950/15 border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-100'
                  : 'bg-slate-50 dark:bg-slate-900/45 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  {inputPreFlight.valid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>پیش‌ممیزی سلامت داده ({confirmedHighestTF})</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-cyan-700 dark:text-cyan-300 font-semibold">
                  پیشنهاد شروع: {inputPreFlight.recommendedStartTf}
                </span>
              </div>

              <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 flex-wrap">
                <span>{inputPreFlight.candleCount} کندل</span>
                <span className="text-slate-400 dark:text-slate-700">·</span>
                <span>بازه {inputPreFlight.historySpanDays} روز</span>
                <span className="text-slate-400 dark:text-slate-700">·</span>
                <span>دوجی {inputPreFlight.dojiPct}٪</span>
                {inputPreFlight.nanCount > 0 && (
                  <>
                    <span className="text-slate-400 dark:text-slate-700">·</span>
                    <span className="text-amber-700 dark:text-amber-300">ترمیم NaN: {inputPreFlight.nanPct}٪</span>
                  </>
                )}
              </div>

              {(inputPreFlight.errors.length > 0 || inputPreFlight.warnings.length > 0) && (
                <div className="text-[11px] space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800/70">
                  {inputPreFlight.errors.map((err, i) => (
                    <div key={`e-${i}`} className="text-rose-700 dark:text-rose-300">• {err}</div>
                  ))}
                  {inputPreFlight.warnings.map((w, i) => (
                    <div key={`w-${i}`} className="text-amber-800 dark:text-amber-200">• {w}</div>
                  ))}
                </div>
              )}
            </div>

            {assetMarketType === 'TSE_IRAN' && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-amber-800 dark:text-amber-300 mb-0.5">محدودیت بورس تهران (حداکثر {maxAllowedDegree} درجه):</strong>
                  تایم‌فریم‌های زیر ۴ ساعته به‌دلیل نویز و نقدشوندگی از محدوده معتبر فرکتالی خارج می‌شوند.
                </div>
              </div>
            )}

            {/* Timeframe Evidence Cards (Click to Preview Chart cleanly) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs px-0.5">
                <span className="font-bold text-slate-900 dark:text-slate-200">ارزیابی و شواهد تایم‌فریم‌ها</span>
                <span className="text-[11px] text-slate-500">کلیک = پیش‌نمایش چارت</span>
              </div>

              <div className="space-y-1.5">
                {TF_ORDER.map(tf => {
                  const ev = boundaryReport.evaluations[tf];
                  if (!ev) return null;
                  const isSelectedPreview = previewTF === tf;
                  const isHighest = confirmedHighestTF === tf;
                  const isLowest = confirmedLowestTF === tf;
                  const degInfo = DEGREE_CONFIGS[ev.highestDegreePossible];

                  return (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => onSelectPreviewTF(tf)}
                      className={`w-full text-right p-3 rounded-xl border transition-colors ${
                        isSelectedPreview
                          ? 'bg-cyan-50/70 dark:bg-slate-800/75 border-cyan-500/60'
                          : 'bg-slate-50/70 dark:bg-slate-900/45 border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white w-8 shrink-0">{tf}</span>
                          <span className="text-slate-400 dark:text-slate-700">·</span>
                          <span className="text-[11px] text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                            {ev.candleCount} کندل
                          </span>
                          <span className="text-slate-400 dark:text-slate-700">·</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {ev.pivotCount} پیوت
                          </span>
                          <span className="text-slate-400 dark:text-slate-700">·</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            ATR {ev.atrPercent}%
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] font-semibold shrink-0">
                          {isHighest && <span className="text-cyan-700 dark:text-cyan-400">بالاترین</span>}
                          {isLowest && <span className="text-indigo-700 dark:text-indigo-400">پایین‌ترین</span>}
                          {ev.isEligibleForCounting ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                        {ev.reasonFa} <span className="text-slate-500">· {degInfo.nameFa}</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          /* PHASE 2: ABSOLUTE BOTTOM SELECTION ON CONFIRMED HIGHEST TIMEFRAME */
          <>
            {/* Confirmed Timeframe Context Strip */}
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/55 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-slate-700 dark:text-slate-300 truncate">
                  محدوده تأییدشده:{' '}
                  <strong className="font-mono text-cyan-700 dark:text-cyan-300">{confirmedHighestTF}</strong>
                  {' ← '}
                  <strong className="font-mono text-indigo-700 dark:text-indigo-300">{confirmedLowestTF}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => onChangePhase('TIMEFRAMES')}
                className="text-[11px] font-semibold text-cyan-700 hover:text-cyan-600 dark:text-cyan-400 dark:hover:text-cyan-300 whitespace-nowrap shrink-0"
              >
                اصلاح تایم‌فریم
              </button>
            </div>

            {/* Hero Anchor Telemetry Card */}
            <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-slate-900/70 border border-amber-400/50 dark:border-amber-500/35 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 block">تراز فعلی کف مطلق روی چارت {confirmedHighestTF}</span>
                  <span className="text-xl font-black font-mono tabular-nums text-amber-700 dark:text-amber-300 tracking-tight">
                    {absoluteBottom.price.toLocaleString()}
                  </span>
                </div>
                <div className="text-left font-mono tabular-nums">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 block">کندل شروع</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white">#{absoluteBottom.candleIndex + 1}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-amber-200/80 dark:border-slate-800/90 text-center">
                <div>
                  <span className="text-[10.5px] text-slate-500 block">کندل‌های پیش‌رو</span>
                  <span
                    className={`text-xs font-mono font-bold tabular-nums ${
                      hasMinCandlesFromBottom ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {remainingCandlesAfterBottom} کندل
                  </span>
                </div>
                <div>
                  <span className="text-[10.5px] text-slate-500 block">تایم متناظر {lowerTF || '—'}</span>
                  <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {lowerTfCorrespondingCount} کندل
                  </span>
                </div>
                <div>
                  <span className="text-[10.5px] text-slate-500 block">وضعیت C14</span>
                  <span
                    className={`text-xs font-bold ${
                      !hasMinCandlesFromBottom
                        ? 'text-rose-700 dark:text-rose-400'
                        : brokenLowerLow
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {!hasMinCandlesFromBottom ? 'ناکافی' : brokenLowerLow ? 'دارای کف پایین‌تر' : 'معتبر'}
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive Chart Picker & Manual Stepper */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="step1-pick-bottom-btn"
                  onClick={onTogglePickBottom}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold border transition-colors ${
                    isPickingBottom
                      ? 'bg-amber-600 border-amber-500 text-white'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-amber-500/60'
                  }`}
                >
                  <Crosshair className="w-4 h-4 shrink-0" />
                  <span>{isPickingBottom ? 'روی کندل شروع کلیک کنید...' : 'انتخاب مستقیم روی نمودار'}</span>
                </button>

                <button
                  type="button"
                  onClick={onResetAutoBottom}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-colors"
                  title="بازگردانی به کف مطلق خودکار"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>خودکار</span>
                </button>
              </div>

              {onSelectStartCandleIndex && highestTfCandles.length > 0 && (
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/90 rounded-lg px-3 py-2">
                  <span className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">تنظیم دقیق شماره کندل:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectStartCandleIndex(Math.max(0, absoluteBottom.candleIndex - 1))}
                      disabled={absoluteBottom.candleIndex <= 0}
                      title="کندل قبلی"
                      className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-35"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={highestTfCandles.length}
                      value={absoluteBottom.candleIndex + 1}
                      onChange={e => {
                        const num = parseInt(e.target.value, 10);
                        if (!Number.isNaN(num)) {
                          onSelectStartCandleIndex(Math.max(0, Math.min(highestTfCandles.length - 1, num - 1)));
                        }
                      }}
                      className="w-16 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1 text-center text-xs font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onSelectStartCandleIndex(Math.min(highestTfCandles.length - 1, absoluteBottom.candleIndex + 1))
                      }
                      disabled={absoluteBottom.candleIndex >= highestTfCandles.length - 1}
                      title="کندل بعدی"
                      className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-35"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                می‌توانید دستگیره <strong className="text-amber-700 dark:text-amber-300">کف مطلق</strong> را مستقیم روی نمودار بکشید یا با دکمه «انتخاب مستقیم» روی کندل مبدا کلیک کنید.
              </p>
            </div>

            {/* Structural Swing-Low Quick Candidates */}
            {onSelectStartCandleIndex && swingLowCandidates.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-200 block px-0.5">
                  نقاط کف پیشنهادی ساختار بازار
                </span>
                <div className="space-y-1.5">
                  {swingLowCandidates.map(cand => {
                    const isSelected = cand.candleIndex === absoluteBottom.candleIndex;
                    return (
                      <button
                        key={`cand-${cand.candleIndex}`}
                        type="button"
                        onClick={() => onSelectStartCandleIndex(cand.candleIndex)}
                        className={`w-full text-right p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-amber-50 dark:bg-amber-500/12 border-amber-500/65 text-slate-950 dark:text-white'
                            : 'bg-slate-50 dark:bg-slate-900/45 border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-xs text-amber-700 dark:text-amber-300 tabular-nums">
                            #{cand.candleIndex + 1}
                          </span>
                          <span className="text-slate-400 dark:text-slate-700">·</span>
                          <span className="text-[11px] font-semibold truncate">{cand.tagFa}</span>
                          <span className="text-slate-400 dark:text-slate-700">·</span>
                          <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {cand.remainingCandles} کندل پیش‌رو
                          </span>
                        </div>
                        <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {cand.price.toLocaleString()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Boundary Validation & Warnings */}
            {!hasMinCandlesFromBottom && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/25 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>تعداد کندل پس از کندل شروع کمتر از حد مجاز (۸ کندل) است؛ کندل شروع را به چپ منتقل کنید.</span>
              </div>
            )}

            {brokenLowerLow && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/35 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>هشدار (C14): پس از این کندل کف پایین‌تری ثبت شده است؛ مگر آنکه موج ۲ نامنظم یا آنتی‌سیکل مدنظر باشد.</span>
              </div>
            )}

            {bottomEval.boundaryIssuesFa && bottomEval.boundaryIssuesFa.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-slate-900/50 border border-amber-300/70 dark:border-slate-800 space-y-1">
                {bottomEval.boundaryIssuesFa.map((msg, idx) => (
                  <div key={idx} className="text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5 leading-relaxed">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>{msg}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Lower-Timeframe Window Drill Preview */}
            {lowerTF && (
              <button
                type="button"
                onClick={onInspectLowerTfWindow}
                className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  isInspectingLowerWindow
                    ? 'bg-cyan-50 dark:bg-cyan-600/20 border-cyan-500 text-cyan-800 dark:text-cyan-200'
                    : 'bg-slate-50 dark:bg-slate-900/60 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-cyan-500/50 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>
                  {isInspectingLowerWindow
                    ? `بازگشت به نمای تایم کلان (${confirmedHighestTF})`
                    : `بازبینی کندل‌های دقیق پس از کف در تایم ${lowerTF}`}
                </span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Bottom Sticky CTA Strip */}
      <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800/90 bg-slate-50/95 dark:bg-[#080e1f] shrink-0">
        {phase === 'TIMEFRAMES' ? (
          <button
            type="button"
            data-testid="step1-confirm-timeframes-btn"
            onClick={onConfirmTimeframesPhase}
            disabled={tfRangeInvalid}
            className="w-full min-h-[44px] sm:min-h-0 py-2.5 px-3 sm:px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <span className="truncate">تأیید تایم‌فریم ({confirmedHighestTF} ← {confirmedLowestTF}) و انتخاب کف</span>
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangePhase('TIMEFRAMES')}
              className="min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>تایم‌فریم</span>
            </button>

            <button
              type="button"
              data-testid="step1-confirm-bottom-btn"
              onClick={onProceedToStep2}
              disabled={!canProceedToStep2}
              className="flex-1 min-h-[44px] sm:min-h-0 py-2.5 px-3 sm:px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <span className="truncate">تأیید کف مطلق و کشف سناریوها</span>
              <ArrowLeft className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

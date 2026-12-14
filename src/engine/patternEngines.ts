/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * PatternEngines:
 * Deterministic domain engines covering Bahari Elliott Wave Sessions 9, 10, 11, 12, 13, 14, 15, and 18:
 * - 008-diagonal-patterns-engine (Leading Ideal/Anti, Impulsive, Anti-Diagonal, Ending Diagonal)
 * - 009-zigzag-patterns-engine (Ideal 5-3-5, Simple 3-3-3, Anti 3-5-5, Truncated/Normal/Extended, AB=CD)
 * - 010-entry-strategy-engine (Start W3, >=50% min, 61.8%/78.6%, 50% fallback, W2 vs A, multi-step plan)
 * - 011/012-flat-pattern-types-engine (8 Flat types, B > 61.8%, Market-End restriction, Knot-Untangler)
 * - 013/014-triangle-advanced-engine (Contracting/Expanding/Ascending/Descending/Limited/Unlimited, 50% rule, Ending Triangle)
 * - 017-wave-extension-tmv-engine (Wave 1/3/5 extensions with <38.2% confirmation & Trailing Stop progression)
 */

import {
  Candle,
  ComplexAnalysisOptions,
  ComplexPatternReport,
  DiagonalAnalysisReport,
  EntryStepPlan,
  EntryStrategyOptions,
  EntryStrategyReport,
  ExtensionTmvTrailingReport,
  FlatAnalysisOptions,
  FlatAnalysisReport,
  FlatSubtype,
  InputDataValidationReport,
  TriangleAnalysisOptions,
  TriangleAnalysisReport,
  WaveCharacteristicsReport,
  WaveDirection,
  WavePersonalityItem,
  WaveRole,
  WaveScenario,
  ZigzagAnalysisReport
} from '../types/elliott';
import { PivotDetector } from './pivotDetector';

const roundPrice = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.abs(val) >= 500 ? Math.round(val) : Math.round(val * 10) / 10;
};

const estimateSubwaveCount = (
  candles: Candle[],
  startCandleIdx: number,
  endCandleIdx: number,
  expectedFallback: 3 | 5
): 3 | 5 => {
  if (!candles.length) return expectedFallback;
  const sIdx = Math.max(0, Math.min(candles.length - 1, Math.min(startCandleIdx, endCandleIdx)));
  const eIdx = Math.max(sIdx, Math.min(candles.length - 1, Math.max(startCandleIdx, endCandleIdx)));
  const slice = candles.slice(sIdx, eIdx + 1);
  if (slice.length < 7) return expectedFallback;
  const pivots = PivotDetector.detectPivots(slice, 1, 1, 0.45);
  return pivots.length >= 4 ? 5 : 3;
};

const resolveVertexSubwave = (
  vertexEnd: WaveScenario['vertices'][number] | undefined,
  candles: Candle[],
  startCandleIdx: number,
  endCandleIdx: number,
  expectedFallback: 3 | 5
): 3 | 5 => {
  if (vertexEnd) {
    const ext = vertexEnd as WaveScenario['vertices'][number] & {
      subwaveCount?: number;
      subwaves?: unknown[] | number;
    };
    const raw =
      typeof ext.subwaveCount === 'number'
        ? ext.subwaveCount
        : typeof ext.subwaves === 'number'
        ? ext.subwaves
        : Array.isArray(ext.subwaves)
        ? ext.subwaves.length
        : null;
    if (raw === 3 || raw === 5) return raw;
  }
  return estimateSubwaveCount(candles, startCandleIdx, endCandleIdx, expectedFallback);
};

export class PatternEngines {
  /**
   * Session 9 (008-diagonal-patterns-engine):
   * Analyzes 3-3-3-3-3 structure, 100% Wave 2 coverage confirmation, wave strength ordering,
   * location rarity (1, 3, 5, A, C), and post-diagonal correction target (50-61.8% vs >61.8%).
   */
  public static analyzeDiagonal(
    scenario: WaveScenario,
    candles: Candle[],
    parentWaveLabel: string = ''
  ): DiagonalAnalysisReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];
    const notes: string[] = [];

    const cleanParent = parentWaveLabel.replace(/[()VW\s]/g, '').toUpperCase();
    const locMatch = cleanParent.match(/([135AC])$/) || cleanParent.match(/([135AC])/);
    const waveLocation: '1' | '3' | '5' | 'A' | 'C' = locMatch
      ? (locMatch[1] as '1' | '3' | '5' | 'A' | 'C')
      : scenario.patternType === 'LEADING_DIAGONAL' || scenario.patternType === 'ANTI_LEADING_DIAGONAL'
      ? '1'
      : '5';

    const isCommonLocation = waveLocation === '1' || waveLocation === '5' || waveLocation === 'C';
    if (!isCommonLocation) {
      warnings.push(`تشکیل الگوی قطر در موج ${waveLocation} نادر است؛ شمارش را مجدداً کنترل کنید.`);
    }

    if (verts.length < 6) {
      return {
        detected: false,
        diagonalVariant: null,
        variantLabelFa: 'داده ناکافی (نیاز به ۵ موج قطر)',
        wave2Covered100: false,
        strengthPattern: 'MIXED',
        waveLocation,
        isCommonLocation,
        correctionDepthFa: '۵۰–۶۱.۸٪',
        correctionTargetRangeFa: 'نامشخص',
        confidence: 0.25,
        warnings,
        notes: ['برای تحلیل دقیق قطر حداقل ۶ پیوت (۵ موج کامل) لازم است.']
      };
    }

    const isBull = scenario.direction === 'BULLISH';
    const sign = isBull ? 1 : -1;
    const len1 = Math.max(0.01, Math.abs(verts[1].price - verts[0].price));
    const len3 = Math.max(0.01, Math.abs(verts[3].price - verts[2].price));
    const len5 = Math.max(0.01, Math.abs(verts[5].price - verts[4].price));
    const wave2Covered100 = isBull ? verts[3].price > verts[1].price : verts[3].price < verts[1].price;

    if (!wave2Covered100) {
      warnings.push('پوشش ۱۰۰٪ موج ۲ توسط موج ۳ هنوز تکمیل نشده است (قطر تایید قطعی ندارد).');
    }

    let strengthPattern: 'DECREASING' | 'INCREASING' | 'MIXED' = 'MIXED';
    if (len1 < len3 && len3 < len5) {
      strengthPattern = 'INCREASING';
    } else if (len1 > len3 && len3 > len5) {
      strengthPattern = 'DECREASING';
    } else if (len5 < len3) {
      strengthPattern = 'DECREASING';
    }

    const w1Subs = resolveVertexSubwave(verts[1], candles, verts[0].candleIndex, verts[1].candleIndex, 3);
    const w2Subs = resolveVertexSubwave(verts[2], candles, verts[1].candleIndex, verts[2].candleIndex, 3);
    const w3Subs = resolveVertexSubwave(verts[3], candles, verts[2].candleIndex, verts[3].candleIndex, 3);
    const w4Subs = resolveVertexSubwave(verts[4], candles, verts[3].candleIndex, verts[4].candleIndex, 3);
    const w5Subs = resolveVertexSubwave(verts[5], candles, verts[4].candleIndex, verts[5].candleIndex, 3);

    const diagonalSubwaveErrors: string[] = [];
    if (w3Subs === 5) diagonalSubwaveErrors.push('موج ۳ قطر ساختار ۵موجی نشان می‌دهد (در قطر استاندارد ۳-۳-۳-۳-۳ غیرمجاز)');
    if (w5Subs === 5) diagonalSubwaveErrors.push('موج ۵ قطر ساختار ۵موجی نشان می‌دهد (در قطر استاندارد ۳-۳-۳-۳-۳ غیرمجاز)');
    if (diagonalSubwaveErrors.length > 0) {
      warnings.push(...diagonalSubwaveErrors);
    }

    const hasRule3Overlap = isBull ? verts[4].price <= verts[1].price : verts[4].price >= verts[1].price;

    let diagonalVariant: DiagonalAnalysisReport['diagonalVariant'] = 'IMPULSIVE';
    let variantLabelFa = 'قطر شتابدار (Impulsive Diagonal: ۳-۳-۳-۳-۳)';

    if (scenario.patternType === 'ANTI_DIAGONAL' || strengthPattern === 'INCREASING') {
      diagonalVariant = 'ANTI_DIAGONAL';
      variantLabelFa = 'آنتی‌قطر قیف بازشونده (Anti-Diagonal: موج ۵ قوی‌ترین)';
    } else if (scenario.patternType === 'ENDING_DIAGONAL' || waveLocation === '5' || waveLocation === 'C') {
      diagonalVariant = 'ENDING';
      variantLabelFa = 'قطر پایانی (Ending Diagonal — هشدار ریزش سریع تا مبدأ قطر)';
    } else if (scenario.patternType === 'ANTI_LEADING_DIAGONAL' || (w1Subs === 3 && w2Subs === 5)) {
      diagonalVariant = 'LEADING_ANTI';
      variantLabelFa = 'قطر پیشرو آنتی (Leading Anti: موج ۱-۲ به‌صورت ۳-۵)';
    } else if (scenario.patternType === 'LEADING_DIAGONAL' || (w1Subs === 5 && w2Subs === 3)) {
      diagonalVariant = 'LEADING_IDEAL';
      variantLabelFa = 'قطر پیشرو ایده‌آل (Leading Ideal: موج ۱-۲ به‌صورت ۵-۳)';
    }

    if ((diagonalVariant === 'LEADING_IDEAL' || diagonalVariant === 'LEADING_ANTI') && !hasRule3Overlap) {
      notes.push('جدول ۹.۴: قطر پیشرو بدون هم‌پوشانی موج ۴ و ۱ تشکیل شده است (حالت نادر؛ نیازمند تفکیک از سیکل ایده‌آل).');
    }

    const diagStart = verts[0].price;
    const diagEnd = verts[5].price;
    const diagSpan = Math.max(0.01, Math.abs(diagEnd - diagStart));

    // Table 9: Post-Wave-5 trailing candles sharp drop confirmation in Ending Diagonal
    let postDiagonalDropConfirmed = false;
    let postDiagonalDropPct: number | null = null;
    if (diagonalVariant === 'ENDING' && candles.length > verts[5].candleIndex + 1) {
      const trailingBars = candles.slice(verts[5].candleIndex + 1);
      let postExtreme = diagEnd;
      for (const bar of trailingBars) {
        if (isBull && bar.low < postExtreme) postExtreme = bar.low;
        if (!isBull && bar.high > postExtreme) postExtreme = bar.high;
      }
      const dropAmt = isBull ? diagEnd - postExtreme : postExtreme - diagEnd;
      postDiagonalDropPct = Math.round((Math.max(0, dropAmt) / diagSpan) * 1000) / 10;
      if (postDiagonalDropPct >= 85) {
        postDiagonalDropConfirmed = true;
        notes.push(`جدول ۹: بازگشت سریع ${postDiagonalDropPct}٪ (≥ ۸۵٪) پس از موج ۵ قطر پایانی تایید شد (سیگنال خروج/ریزش فعال).`);
      } else {
        warnings.push(`جدول ۹: بازگشت پس از قطر پایانی فعلاً ${postDiagonalDropPct}٪ (< ۸۵٪) است؛ ریزش سریع هنوز کامل نشده است.`);
      }
    }

    const rev50 = roundPrice(diagEnd - sign * diagSpan * 0.5);
    const rev618 = roundPrice(diagEnd - sign * diagSpan * 0.618);
    const isAnti = diagonalVariant === 'ANTI_DIAGONAL';
    const correctionDepthFa = isAnti ? 'بیش از ۶۱.۸٪ کل الگو' : '۵۰٪ تا ۶۱.۸٪ کل الگو';
    const correctionTargetRangeFa = isAnti
      ? `${rev618.toLocaleString()} تا مبدأ قطر (${roundPrice(diagStart).toLocaleString()})`
      : `${Math.min(rev50, rev618).toLocaleString()} – ${Math.max(rev50, rev618).toLocaleString()}`;

    notes.push(`تأیید پوشش ۱۰۰٪ موج ۲: ${wave2Covered100 ? 'بله' : 'خیر'}`);
    notes.push(`الگوی قدرت امواج (۱ / ۳ / ۵): ${strengthPattern === 'INCREASING' ? 'صعودی (آنتی‌قطر)' : strengthPattern === 'DECREASING' ? 'نزولی (گوه‌ای)' : 'مختلط'}`);
    warnings.push('توصیه مدیریت ریسک جلسه ۹: به دلیل پیچیدگی و ضعف روند درون قطر، تا تکمیل الگو و شکست قطعی از معامله پرهیز کنید.');

    const isAll3WaveSub = w1Subs === 3 && w2Subs === 3 && w3Subs === 3 && w4Subs === 3 && w5Subs === 3;
    const detected =
      wave2Covered100 &&
      (scenario.patternType.includes('DIAGONAL') || strengthPattern !== 'MIXED' || isAll3WaveSub);
    const confidence =
      !wave2Covered100
        ? 0.45
        : diagonalVariant === 'ENDING'
        ? 0.85
        : isAnti
        ? 0.75
        : isCommonLocation
        ? 0.8
        : 0.65;

    return {
      detected,
      diagonalVariant,
      variantLabelFa,
      wave2Covered100,
      strengthPattern,
      waveLocation,
      isCommonLocation,
      correctionDepthFa,
      correctionTargetRangeFa,
      hasRule3Overlap,
      diagonalSubwaveErrors,
      postDiagonalDropConfirmed,
      postDiagonalDropPct,
      confidence,
      warnings,
      notes
    };
  }

  /**
   * Session 9 (§2.1 & §2.2):
   * Classifies 5-leg subwave signature:
   * - [3,3,3,3,3] with Rule 3 overlap -> DIAGONAL (weak trend)
   * - [3,3,3,3,3] without Rule 3 overlap -> LEADING_DIAGONAL
   * - [5,3,5,3,5] -> IDEAL_CYCLE (not Diagonal)
   * - [3,3,5,3,3] -> FLAT (not Diagonal)
   * - Any other mixed 5-wave (e.g. [3,3,3,5,3] or [3,3,3,3,5]) -> INVALID diagonal structure
   */
  public static classifyDiagonalStructureSignature(
    subwaveCounts: [number, number, number, number, number],
    options?: { hasRule3Overlap?: boolean; postAntiCycle?: boolean }
  ): {
    classification: 'DIAGONAL' | 'LEADING_DIAGONAL' | 'IDEAL_CYCLE' | 'FLAT' | 'INVALID';
    isValidDiagonal: boolean;
    isLeadingDiagonal: boolean;
    isWeakTrend: boolean;
    reasonFa: string;
  } {
    const sig = subwaveCounts.join('-');
    if (sig === '3-3-3-3-3') {
      const noOverlap = options?.hasRule3Overlap === false;
      if (noOverlap) {
        return {
          classification: 'LEADING_DIAGONAL',
          isValidDiagonal: true,
          isLeadingDiagonal: true,
          isWeakTrend: true,
          reasonFa:
            'ساختار ۳-۳-۳-۳-۳ بدون نقض قانون ۳: الگوی محتمل قطر پیشرو (Leading Diagonal) با نشانه ضعف روند است.'
        };
      }
      return {
        classification: 'DIAGONAL',
        isValidDiagonal: true,
        isLeadingDiagonal: false,
        isWeakTrend: true,
        reasonFa: options?.postAntiCycle
          ? 'ساختار ۳-۳-۳-۳-۳ پس از آنتی‌سیکل با هم‌پوشانی ۴ و ۱: الگوی قطر (نشانه ضعف روند) تشخیص داده شد.'
          : 'ساختار ۳-۳-۳-۳-۳ با هم‌پوشانی قانون ۳: الگوی قطر معتبر است و ضعف کلی روند را نشان می‌دهد.'
      };
    }

    if (sig === '5-3-5-3-5') {
      return {
        classification: 'IDEAL_CYCLE',
        isValidDiagonal: false,
        isLeadingDiagonal: false,
        isWeakTrend: false,
        reasonFa: 'ساختار ۵-۳-۵-۳-۵ مربوط به سیکل ایده‌آل است، نه الگوی قطر.'
      };
    }

    if (sig === '3-3-5-3-3') {
      return {
        classification: 'FLAT',
        isValidDiagonal: false,
        isLeadingDiagonal: false,
        isWeakTrend: false,
        reasonFa: 'ساختار ۳-۳-۵-۳-۳ مربوط به ساختارهای اصلاحی فلت است، نه الگوی قطر.'
      };
    }

    return {
      classification: 'INVALID',
      isValidDiagonal: false,
      isLeadingDiagonal: false,
      isWeakTrend: false,
      reasonFa: `ساختار ${sig} برای الگوی قطر نامعتبر است (در قطر هر ۵ موج باید سه‌موجی ۳-۳-۳-۳-۳ باشند).`
    };
  }

  /**
   * Session 9 (§2.3 & §2.4):
   * Early Diagonal detection from Wave 1 & Wave 2 subwave structure + Wave 2 100% coverage confirmation.
   */
  public static detectEarlyDiagonalFromWave1And2(
    w1Subwaves: 3 | 5,
    w2Subwaves: 3 | 5,
    options?: { w3CoversW2Pct?: number; hasRule3Overlap?: boolean }
  ): {
    hypothesis: 'DIAGONAL' | 'IDEAL_CYCLE' | 'ANTI_CYCLE' | 'UNCONFIRMED';
    isProbableDiagonal: boolean;
    isDiagonalConfirmed: boolean;
    hasRule3Overlap: boolean;
    reasonFa: string;
  } {
    const w3Covers = options?.w3CoversW2Pct;
    const hasOverlap = Boolean(options?.hasRule3Overlap);

    if (w1Subwaves === 5 && w2Subwaves === 3) {
      return {
        hypothesis: 'IDEAL_CYCLE',
        isProbableDiagonal: false,
        isDiagonalConfirmed: false,
        hasRule3Overlap: hasOverlap,
        reasonFa: 'موج ۱ پنج‌موجی و موج ۲ سه‌موجی است؛ ساختار سیکل ایده‌آل است و قطر نیست.'
      };
    }

    if (w1Subwaves === 3 && w2Subwaves === 5) {
      return {
        hypothesis: 'ANTI_CYCLE',
        isProbableDiagonal: false,
        isDiagonalConfirmed: false,
        hasRule3Overlap: hasOverlap,
        reasonFa: 'موج ۱ سه‌موجی و موج ۲ پنج‌موجی است؛ ساختار آنتی‌سیکل ۳-۵ است و قطر نیست.'
      };
    }

    if (w1Subwaves === 3 && w2Subwaves === 3) {
      // §2.4: Wave 3 must exceed 100% of Wave 2 for confirmation (> 100%, not <= 99%)
      const confirmed = w3Covers === undefined ? false : w3Covers > 100;
      if (w3Covers !== undefined && w3Covers <= 100) {
        return {
          hypothesis: 'UNCONFIRMED',
          isProbableDiagonal: true,
          isDiagonalConfirmed: false,
          hasRule3Overlap: hasOverlap,
          reasonFa: `موج ۱ و ۲ هر دو سه‌موجی هستند اما موج ۳ تنها ${w3Covers}٪ موج ۲ را پوشش داده (< ۱۰۰٪)؛ قطر هنوز تایید نشده است.`
        };
      }
      return {
        hypothesis: 'DIAGONAL',
        isProbableDiagonal: true,
        isDiagonalConfirmed: confirmed,
        hasRule3Overlap: hasOverlap,
        reasonFa: confirmed
          ? hasOverlap
            ? 'موج ۱ و ۲ سه‌موجی + پوشش > ۱۰۰٪ موج ۲ توسط موج ۳ (حتی با ورود موج ۴ به محدوده ۱): قطر تایید شد.'
            : 'موج ۱ و ۲ سه‌موجی + پوشش > ۱۰۰٪ موج ۲ توسط موج ۳: الگوی قطر تایید شد.'
          : 'موج ۱ و ۲ هر دو سه‌موجی هستند: احتمال بالای شکل‌گیری الگوی قطر (در انتظار پوشش ۱۰۰٪ موج ۲).'
      };
    }

    return {
      hypothesis: 'UNCONFIRMED',
      isProbableDiagonal: false,
      isDiagonalConfirmed: false,
      hasRule3Overlap: hasOverlap,
      reasonFa: 'ساختار ۱ و ۲ با الگوهای استاندارد مطابقت ندارد.'
    };
  }

  /**
   * Session 9 (§2.5 & §2.8):
   * Leading Diagonal classification when Wave 3 forms as a 3-3-3-3-3 Diagonal:
   * - W3 = Diagonal (3-3-3-3-3) + W1=5, W2=3 (Ideal) -> LEADING_DIAGONAL
   * - W3 = Diagonal (3-3-3-3-3) + W1=3, W2=5 (Anti-Cycle) -> ANTI_LEADING_DIAGONAL
   * - W3 = Diagonal (3-3-3-3-3) + W1=3, W2=3 (All 3-wave) -> IMPULSIVE_DIAGONAL (not Leading)
   * - W3 = 5-3-5 (or Ideal Cycle) -> NOT_LEADING_DIAGONAL
   */
  public static classifyLeadingDiagonalFromWave3(params: {
    w3SubwaveCounts: [number, number, number, number, number] | [number, number, number];
    w1Subwaves: 3 | 5;
    w2Subwaves: 3 | 5;
  }): {
    pattern: 'LEADING_DIAGONAL' | 'ANTI_LEADING_DIAGONAL' | 'IMPULSIVE_DIAGONAL' | 'NOT_LEADING_DIAGONAL';
    isLeadingDiagonal: boolean;
    isAntiLeadingDiagonal: boolean;
    reasonFa: string;
  } {
    const { w3SubwaveCounts, w1Subwaves, w2Subwaves } = params;
    const isW3Diagonal =
      w3SubwaveCounts.length === 5 && w3SubwaveCounts.every(c => c === 3);

    if (!isW3Diagonal) {
      return {
        pattern: 'NOT_LEADING_DIAGONAL',
        isLeadingDiagonal: false,
        isAntiLeadingDiagonal: false,
        reasonFa: `موج ۳ دارای ساختار ${w3SubwaveCounts.join('-')} است و قطر ۳-۳-۳-۳-۳ نیست؛ قطر پیشرو رد شد.`
      };
    }

    if (w1Subwaves === 5 && w2Subwaves === 3) {
      return {
        pattern: 'LEADING_DIAGONAL',
        isLeadingDiagonal: true,
        isAntiLeadingDiagonal: false,
        reasonFa: 'موج ۳ به‌صورت قطر ۳-۳-۳-۳-۳ و امواج ۱ و ۲ به‌صورت ایده‌آل ۵-۳ است: الگوی قطر پیشرو ایده‌آل (Leading Diagonal).'
      };
    }

    if (w1Subwaves === 3 && w2Subwaves === 3) {
      return {
        pattern: 'IMPULSIVE_DIAGONAL',
        isLeadingDiagonal: false,
        isAntiLeadingDiagonal: false,
        reasonFa: 'امواج ۱ و ۲ نیز همانند موج ۳ سه‌موجی هستند (ساختار تمام‌سه‌موجی): الگوی قطر شتابدار (Impulsive Diagonal)، نه قطر پیشرو.'
      };
    }

    return {
      pattern: 'ANTI_LEADING_DIAGONAL',
      isLeadingDiagonal: true,
      isAntiLeadingDiagonal: true,
      reasonFa: 'موج ۳ به‌صورت قطر ۳-۳-۳-۳-۳ و امواج ۱ و ۲ غیرایده‌آل (آنتی‌سیکل ۳-۵) است: الگوی قطر پیشرو آنتی (Anti-Leading Diagonal).'
    };
  }

  /**
   * Session 9 (§2.6):
   * Impulsive Diagonal (قطر شتابدار):
   * - ALL 5 waves (1,2,3,4,5) have 3-wave internal structure (NONE is 5-wave).
   * - Wave 1 = 5-wave -> NOT Impulsive Diagonal (Leading Diagonal / Ideal Cycle with W3 Diagonal).
   * - Wave 3 = 5-wave -> NOT Impulsive Diagonal.
   */
  public static classifyImpulsiveDiagonal(
    subwaveCounts: [number, number, number, number, number],
    options?: { hasRule3Overlap?: boolean }
  ): {
    isImpulsiveDiagonal: boolean;
    diagonalType: 'IMPULSIVE_DIAGONAL' | 'LEADING_DIAGONAL' | 'NOT_IMPULSIVE_DIAGONAL';
    strengthRank: 'STRONGEST_DIAGONAL' | 'SECONDARY' | 'INVALID';
    hasRule3Overlap: boolean;
    reasonFa: string;
  } {
    const hasOverlap = Boolean(options?.hasRule3Overlap);
    const allThree = subwaveCounts.every(c => c === 3);

    if (allThree) {
      return {
        isImpulsiveDiagonal: true,
        diagonalType: 'IMPULSIVE_DIAGONAL',
        strengthRank: 'STRONGEST_DIAGONAL',
        hasRule3Overlap: hasOverlap,
        reasonFa: hasOverlap
          ? 'همه امواج ۱ تا ۵ سه‌موجی (۳-۳-۳-۳-۳) همراه با هم‌پوشانی ۴ و ۱: الگوی قطر شتابدار (قوی‌ترین نوع قطر) تایید شد.'
          : 'همه امواج ۱ تا ۵ سه‌موجی (۳-۳-۳-۳-۳): الگوی قطر شتابدار (قوی‌ترین نوع قطر) تایید شد.'
      };
    }

    if (subwaveCounts[0] === 5 && subwaveCounts[2] === 3) {
      return {
        isImpulsiveDiagonal: false,
        diagonalType: 'LEADING_DIAGONAL',
        strengthRank: 'SECONDARY',
        hasRule3Overlap: hasOverlap,
        reasonFa: 'موج ۱ پنج‌موجی است؛ ساختار قطر شتابدار نیست (ممکن است قطر پیشرو یا سیکل ایده‌آل با قطر در موج ۳ باشد).'
      };
    }

    return {
      isImpulsiveDiagonal: false,
      diagonalType: 'NOT_IMPULSIVE_DIAGONAL',
      strengthRank: 'INVALID',
      hasRule3Overlap: hasOverlap,
      reasonFa:
        subwaveCounts[2] === 5
          ? 'موج ۳ پنج‌موجی است و شرط ساختار تمام‌سه‌موجی قطر شتابدار را نقض می‌کند.'
          : `ساختار ${subwaveCounts.join('-')} شرط تمام‌سه‌موجی قطر شتابدار (۳-۳-۳-۳-۳) را برآورده نمی‌کند.`
    };
  }

  /**
   * Session 9 (§2.7):
   * Anti-Diagonal vs Standard Diagonal by Wave 1, 3, 5 strength/length ordering (3-3-3-3-3 structure):
   * - len1 < len3 < len5 (increasing, broadening wedge) -> ANTI_DIAGONAL
   * - len1 > len3 > len5 (decreasing, contracting wedge) -> DIAGONAL
   * - len1 < len3 > len5 (or any non-monotone strength) -> INVALID (neither Diagonal nor Anti-Diagonal)
   */
  public static classifyDiagonalStrengthOrder(
    len1: number,
    len3: number,
    len5: number
  ): {
    diagonalClass: 'ANTI_DIAGONAL' | 'DIAGONAL' | 'INVALID';
    strengthPattern: 'INCREASING' | 'DECREASING' | 'MIXED';
    isBroadeningWedge: boolean;
    reasonFa: string;
  } {
    if (len1 < len3 - 1e-9 && len3 < len5 - 1e-9) {
      return {
        diagonalClass: 'ANTI_DIAGONAL',
        strengthPattern: 'INCREASING',
        isBroadeningWedge: true,
        reasonFa: 'قدرت امواج افزایشی است (موج ۱ < موج ۳ < موج ۵) با ساختار قیف بازشونده: الگوی آنتی‌قطر (Anti-Diagonal).'
      };
    }

    if (len1 > len3 + 1e-9 && len3 > len5 + 1e-9) {
      return {
        diagonalClass: 'DIAGONAL',
        strengthPattern: 'DECREASING',
        isBroadeningWedge: false,
        reasonFa: 'قدرت امواج کاهشی است (موج ۱ > موج ۳ > موج ۵): الگوی قطر معمولی.'
      };
    }

    return {
      diagonalClass: 'INVALID',
      strengthPattern: 'MIXED',
      isBroadeningWedge: false,
      reasonFa: 'ترتیب قدرت امواج (۱ / ۳ / ۵) نه صعودی یکنواخت است و نه نزولی یکنواخت؛ ساختار قطر / آنتی‌قطر نامعتبر است.'
    };
  }

  /**
   * Session 9 (§2.9 & §2.12):
   * Ending Diagonal (Wave 5 of Ideal/Terminal Cycle forms as 3-3-3-3-3 Diagonal)
   * and post-Ending-Diagonal reversal drop assessment:
   * - W5 = Diagonal -> ENDING_DIAGONAL; W3 = Diagonal -> LEADING_DIAGONAL (not Ending Diagonal)
   * - Sharp drop returning to Diagonal origin (~85..115% of Diagonal span) -> STRONG_SELL (standard)
   * - Drop < 85% of Diagonal origin -> warning (incomplete / rare shallow return)
   * - Drop > 115% beyond Diagonal origin -> requires extra confirmation
   */
  public static classifyEndingDiagonalContext(params: {
    cycleType?: 'IDEAL_CYCLE' | 'TERMINAL';
    diagonalWaveSlot: '1' | '3' | '5' | 'A' | 'C';
    postDropRetracementPct?: number;
  }): {
    pattern: 'ENDING_DIAGONAL' | 'LEADING_DIAGONAL';
    isEndingDiagonal: boolean;
    signalStrength: 'STRONG_SELL' | 'WARNING' | 'NEEDS_CONFIRMATION' | 'NONE';
    dropAssessment: 'STANDARD_TO_ORIGIN' | 'SHALLOW_INCOMPLETE' | 'OVERSHOOT_ORIGIN' | 'PENDING';
    reasonFa: string;
  } {
    const { cycleType = 'IDEAL_CYCLE', diagonalWaveSlot, postDropRetracementPct } = params;

    if (diagonalWaveSlot === '3' || diagonalWaveSlot === '1' || diagonalWaveSlot === 'A') {
      return {
        pattern: 'LEADING_DIAGONAL',
        isEndingDiagonal: false,
        signalStrength: 'NONE',
        dropAssessment: 'PENDING',
        reasonFa: `قطر در موج ${diagonalWaveSlot} تشکیل شده که قطر پیشرو محسوب می‌شود، نه قطر پایانی.`
      };
    }

    if (postDropRetracementPct === undefined) {
      return {
        pattern: 'ENDING_DIAGONAL',
        isEndingDiagonal: true,
        signalStrength: 'NONE',
        dropAssessment: 'PENDING',
        reasonFa: `موج ${diagonalWaveSlot} در سیکل ${cycleType === 'TERMINAL' ? 'ترمینال' : 'ایده‌آل'} به‌صورت قطر پایانی شکل گرفته است؛ انتظار بازگشت سریع تا مبدأ قطر.`
      };
    }

    if (postDropRetracementPct < 85) {
      return {
        pattern: 'ENDING_DIAGONAL',
        isEndingDiagonal: true,
        signalStrength: 'WARNING',
        dropAssessment: 'SHALLOW_INCOMPLETE',
        reasonFa: `هشدار: ریزش پس از قطر پایانی (${postDropRetracementPct}٪) هنوز به مبدأ قطر (≥۸۵٪–۱۰۰٪) نرسیده است.`
      };
    }

    if (postDropRetracementPct > 115) {
      return {
        pattern: 'ENDING_DIAGONAL',
        isEndingDiagonal: true,
        signalStrength: 'NEEDS_CONFIRMATION',
        dropAssessment: 'OVERSHOOT_ORIGIN',
        reasonFa: `ریزش پس از قطر پایانی (${postDropRetracementPct}٪) از مبدأ قطر عبور کرده است و نیاز به تأیید اضافی شکست ساختار دارد.`
      };
    }

    return {
      pattern: 'ENDING_DIAGONAL',
      isEndingDiagonal: true,
      signalStrength: 'STRONG_SELL',
      dropAssessment: 'STANDARD_TO_ORIGIN',
      reasonFa: `سیگنال فروش قوی: قطر پایانی تکمیل و ریزش سریع تا محدوده شروع قطر (${postDropRetracementPct}٪) تایید شد.`
    };
  }

  /**
   * Session 9 (§2.11):
   * Post-Diagonal Correction Depth:
   * - Standard Diagonal + 50%..61.8% -> STANDARD
   * - Anti-Diagonal + > 61.8% -> STANDARD
   * - < 50% -> SHALLOW
   * - > 78.6% (non-anti) -> DEEP_RARE
   */
  public static evaluatePostDiagonalCorrection(
    isAntiDiagonal: boolean,
    correctionPct: number
  ): {
    classification: 'STANDARD' | 'SHALLOW' | 'DEEP_RARE';
    isStandard: boolean;
    reasonFa: string;
  } {
    if (isAntiDiagonal) {
      if (correctionPct > 61.8) {
        return {
          classification: 'STANDARD',
          isStandard: true,
          reasonFa: `اصلاح ${correctionPct}٪ (>۶۱.۸٪) پس از آنتی‌قطر کاملاً استاندارد است.`
        };
      }
      if (correctionPct < 50) {
        return {
          classification: 'SHALLOW',
          isStandard: false,
          reasonFa: `اصلاح ${correctionPct}٪ (<۵۰٪) پس از آنتی‌قطر کم‌عمق است.`
        };
      }
      return {
        classification: 'STANDARD',
        isStandard: true,
        reasonFa: `اصلاح ${correctionPct}٪ پس از آنتی‌قطر در محدوده قابل قبول است.`
      };
    }

    if (correctionPct < 50) {
      return {
        classification: 'SHALLOW',
        isStandard: false,
        reasonFa: `اصلاح ${correctionPct}٪ (<۵۰٪) پس از قطر معمولی یک اصلاح کم‌عمق است.`
      };
    }
    if (correctionPct <= 61.8) {
      return {
        classification: 'STANDARD',
        isStandard: true,
        reasonFa: `اصلاح ${correctionPct}٪ در بازه استاندارد ۵۰٪ تا ۶۱.۸٪ پس از قطر معمولی قرار دارد.`
      };
    }
    if (correctionPct <= 78.6) {
      return {
        classification: 'STANDARD',
        isStandard: true,
        reasonFa: `اصلاح ${correctionPct}٪ پس از قطر قابل قبول (نزدیک ۶۱.۸٪–۷۸.۶٪) است.`
      };
    }
    return {
      classification: 'DEEP_RARE',
      isStandard: false,
      reasonFa: `اصلاح ${correctionPct}٪ (>۷۸.۶٪) پس از قطر معمولی نادر و عمیق است.`
    };
  }

  /**
   * Session 9 (§2.13):
   * Post-completion Diagonal Trading Decision (avoid trading inside weak Diagonal):
   * - Wave 5 + Drop confirmed -> SELL_AFTER_DIAGONAL
   * - Wave 1 + Rise/Breakout confirmed -> BUY_AFTER_DIAGONAL
   * - Wave 3 or unconfirmed -> WAIT_DO_NOT_TRADE (high risk / rare Wave 3 diagonal)
   */
  public static getDiagonalTradingSignal(params: {
    diagonalWaveSlot: '1' | '3' | '5' | 'A' | 'C';
    postDropConfirmed?: boolean;
    postRiseConfirmed?: boolean;
  }): {
    action: 'SELL_AFTER_DIAGONAL' | 'BUY_AFTER_DIAGONAL' | 'WAIT_DO_NOT_TRADE';
    isSafeToTrade: boolean;
    reasonFa: string;
  } {
    const { diagonalWaveSlot, postDropConfirmed, postRiseConfirmed } = params;
    if (diagonalWaveSlot === '3') {
      return {
        action: 'WAIT_DO_NOT_TRADE',
        isSafeToTrade: false,
        reasonFa: 'هشدار صبر (جلسه ۹): تشکیل قطر در موج ۳ نادر و پرریسک است؛ تا تایید تکمیل ساختار معامله نکنید.'
      };
    }

    if ((diagonalWaveSlot === '5' || diagonalWaveSlot === 'C') && postDropConfirmed) {
      return {
        action: 'SELL_AFTER_DIAGONAL',
        isSafeToTrade: true,
        reasonFa: `سیگنال فروش پس از قطر پایانی موج ${diagonalWaveSlot}: تکمیل الگو و شروع ریزش تایید شد.`
      };
    }

    if ((diagonalWaveSlot === '1' || diagonalWaveSlot === 'A') && postRiseConfirmed) {
      return {
        action: 'BUY_AFTER_DIAGONAL',
        isSafeToTrade: true,
        reasonFa: `سیگنال خرید پس از قطر پیشرو موج ${diagonalWaveSlot}: شکست و صعود تایید شد.`
      };
    }

    return {
      action: 'WAIT_DO_NOT_TRADE',
      isSafeToTrade: false,
      reasonFa: 'قطر نشانه ضعف روند و نوسان پیچیده است؛ تا تکمیل الگو و شکست قطعی از معامله پرهیز کنید.'
    };
  }

  /**
   * Session 10 (009-zigzag-patterns-engine):
   * Analyzes Ideal (5-3-5) / Simple (3-3-3) / Anti (3-5-5), strict C >= 100% B rule,
   * Truncated / Normal / Extended classification, Post-Pattern Move prediction, AB=CD detection,
   * and market-end confidence penalty.
   */
  public static analyzeZigzag(scenario: WaveScenario, candles: Candle[]): ZigzagAnalysisReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];
    const notes: string[] = [];

    if (verts.length < 4) {
      return {
        detected: false,
        subType: 'IDEAL',
        subTypeLabelFa: 'زیگزاگ در حال تشکیل',
        structureLabel: '۵-۳-؟',
        cCoversB100: false,
        cOverARatioPct: 0,
        bOverARatioPct: 0,
        waveCClass: 'INVALID',
        waveCClassFa: 'ناقص',
        postPatternTargetPct: 61.8,
        postPatternBasisFa: 'منتظر تکمیل موج C',
        postPatternTargetPrice: 0,
        isAbCd: false,
        abCdTolerancePct: 0,
        confidence: 0.4,
        warnings: ['برای تحلیل زیگزاگ حداقل ۳ موج A-B-C (۴ پیوت) لازم است.'],
        notes: []
      };
    }

    const isBull = scenario.direction === 'BULLISH';
    const sign = isBull ? 1 : -1;
    const lenA = Math.max(0.01, Math.abs(verts[1].price - verts[0].price));
    const lenB = Math.max(0.01, Math.abs(verts[2].price - verts[1].price));
    const lenC = Math.max(0.01, Math.abs(verts[3].price - verts[2].price));

    const bOverARatioPct = Math.round((lenB / lenA) * 1000) / 10;
    const cOverARatioPct = Math.round((lenC / lenA) * 1000) / 10;
    const cCoversB100 = isBull ? verts[3].price >= verts[1].price * 0.999 : verts[3].price <= verts[1].price * 1.001;

    const sa = resolveVertexSubwave(verts[1], candles, verts[0].candleIndex, verts[1].candleIndex, 5);
    const sb = resolveVertexSubwave(verts[2], candles, verts[1].candleIndex, verts[2].candleIndex, 3);
    const sc = resolveVertexSubwave(verts[3], candles, verts[2].candleIndex, verts[3].candleIndex, 5);
    const structureLabel = `${sa}-${sb}-${sc}`;

    let subType: ZigzagAnalysisReport['subType'] = 'IDEAL';
    let subTypeLabelFa = 'زیگزاگ ایده‌آل (۵-۳-۵)';
    if (sc === 3 && bOverARatioPct >= 61.8) {
      subType = 'SIMPLE';
      subTypeLabelFa = `ساختار ${structureLabel} ترکیبی (موج C سه‌موجی و B ≥ ۶۱.۸٪ — جدول ۶.۵)`;
      warnings.push('جدول ۶ (ردیف ۵): در صورت ۳موجی بودن C و اصلاح B ≥ ۶۱.۸٪ موج A، الگوی ترکیبی محتمل‌تر از زیگزاگ است.');
    } else if (sa === 3 && sb === 3 && sc === 3) {
      subType = 'SIMPLE';
      subTypeLabelFa = 'زیگزاگ سیمپل (۳-۳-۳ با B < ۶۱.۸٪ — جدول ۶)';
    } else if (sa === 3 && sb === 5 && sc === 5) {
      subType = 'ANTI';
      subTypeLabelFa = 'زیگزاگ آنتی‌ای (۳-۵-۵)';
    }

    let waveCClass: ZigzagAnalysisReport['waveCClass'] = 'NORMAL';
    let waveCClassFa = 'معمولی (۱۰۰–۱۶۱.۸٪ موج A)';
    const cRatio = lenC / lenA;
    const isBorderlineC1618 = Math.abs(cRatio - 1.618) <= 0.015;
    if (cRatio < 0.618) {
      waveCClass = 'INVALID';
      waveCClassFa = 'نامعتبر (< ۶۱.۸٪ موج A — احتمال فلت / ۵۰٪ غیرمعتبر)';
    } else if (Math.abs(cRatio - 0.618) <= 0.015) {
      waveCClass = 'TRUNCATED';
      waveCClassFa = 'مرزی کوتاه‌شده / نامعتبر (C ≈ ۶۱.۸٪ موج A — جدول ۶.۶)';
    } else if (cRatio < 1.0) {
      waveCClass = 'TRUNCATED';
      waveCClassFa = 'کوتاه‌شده (۶۱.۸–۱۰۰٪ موج A)';
    } else if (Math.abs(cRatio - 1.0) <= 0.015) {
      waveCClass = 'NORMAL';
      waveCClassFa = 'مرزی کوتاه‌شده/معمولی (C ≈ ۱۰۰٪ موج A — جدول ۶.۷)';
    } else if (isBorderlineC1618) {
      waveCClass = 'NORMAL';
      waveCClassFa = 'مرزی معمولی/کشیده (C ≈ ۱۶۱.۸٪ موج A — جدول ۶.۸)';
      notes.push('جدول ۶: نسبت C/A روی مرز ۱۶۱.۸٪ (±۱.۵٪) قرار دارد.');
    } else if (cRatio < 1.618) {
      waveCClass = 'NORMAL';
      waveCClassFa = 'معمولی (۱۰۰–۱۶۱.۸٪ موج A)';
    } else {
      waveCClass = 'EXTENDED';
      waveCClassFa = 'کشیده (> ۱۶۱.۸٪ موج A)';
    }

    const bLarge = bOverARatioPct > 61.8;
    let postPatternTargetPct = 61.8;
    let postPatternBasisFa = '۶۱.۸٪ کل الگوی زیگزاگ';
    const wholeSpan = Math.max(0.01, Math.abs(verts[3].price - verts[0].price));
    let targetMoveSpan = wholeSpan * 0.618;

    if (waveCClass === 'NORMAL') {
      postPatternTargetPct = bLarge ? 61.8 : 38.2;
      postPatternBasisFa = bLarge ? '۶۱.۸٪ کل الگوی زیگزاگ' : '۳۸.۲٪ کل الگوی زیگزاگ';
      targetMoveSpan = wholeSpan * (postPatternTargetPct / 100);
    } else if (waveCClass === 'TRUNCATED') {
      postPatternTargetPct = bLarge ? 81.0 : 38.2;
      postPatternBasisFa = bLarge ? '۸۱٪ موج C (یا ۶۱.۸٪ کل الگو)' : '۳۸.۲٪ کل الگوی زیگزاگ';
      targetMoveSpan = bLarge ? lenC * 0.81 : wholeSpan * 0.382;
    } else if (waveCClass === 'EXTENDED') {
      postPatternTargetPct = bLarge ? 38.2 : 23.6;
      postPatternBasisFa = bLarge ? '۳۸.۲٪ کل الگوی زیگزاگ' : '۲۳.۶٪ کل الگوی زیگزاگ';
      targetMoveSpan = wholeSpan * (postPatternTargetPct / 100);
    }

    const postPatternTargetPrice = roundPrice(verts[3].price - sign * targetMoveSpan);

    const abCdTolerancePct = Math.round((Math.abs(lenA - lenC) / lenA) * 1000) / 10;
    const isAbCd = abCdTolerancePct <= 5.0;

    const isMarketEnd = candles.length > 0 && verts[3].candleIndex >= candles.length - 6;
    const hasConfirmation = scenario.validityScore >= 75 && cCoversB100;
    const isExactC100B = isBull
      ? Math.abs(verts[3].price - verts[1].price) / Math.max(0.01, lenB) <= 0.005
      : Math.abs(verts[1].price - verts[3].price) / Math.max(0.01, lenB) <= 0.005;

    let confidence = 0.85;
    if (!cCoversB100) {
      confidence = 0.2;
      warnings.push('قانون طلایی زیگزاگ نقض شده: موج C هنوز ۱۰۰٪ موج B را پوشش نداده است.');
    } else if (isExactC100B) {
      confidence = 0.65;
      notes.push('حالت مرزی جدول ۶ (ردیف ۲): C دقیقاً برابر ۱۰۰٪ انتهای موج A/پوشش B است؛ منتظر تثبیت کندلی بمانید.');
    } else if (isMarketEnd) {
      confidence = hasConfirmation ? 0.7 : 0.5;
      warnings.push('زیگزاگ در انتهای بازار است؛ احتمال الگوهای جایگزین (ترمینال/قطر/ترکیبی) وجود دارد.');
    }

    notes.push(`نسبت C/A برابر ${cOverARatioPct}% (${waveCClassFa})`);
    if (isAbCd) {
      notes.push(
        abCdTolerancePct <= 0.6
          ? `الگوی دقیق AB=CD تایید شد (تطابق ${100 - abCdTolerancePct}% — جدول ۶.۱۰).`
          : `الگوی تقریبی AB=CD با تلورانس ${abCdTolerancePct}% (≤ ۵٪ — جدول ۶.۱۱) تایید شد.`
      );
    }

    return {
      detected: cCoversB100 && waveCClass !== 'INVALID',
      subType,
      subTypeLabelFa,
      structureLabel,
      cCoversB100,
      cOverARatioPct,
      bOverARatioPct,
      waveCClass,
      waveCClassFa,
      isBorderlineC1618,
      postPatternTargetPct,
      postPatternBasisFa,
      postPatternTargetPrice,
      isAbCd,
      abCdTolerancePct,
      confidence,
      warnings,
      notes
    };
  }

  /**
   * Session 10 (§2.1):
   * Intro classification of a corrective wave:
   * - 3-wave A-B-C -> IDEAL (valid)
   * - 5-wave (Anti-Cycle) -> NON_IDEAL_VALID (valid)
   * - Accelerated/impulsive without clear internal count -> IMPULSIVE_ASSUME_3 (assume 3-wave, valid)
   */
  public static classifyCorrectiveStructureMode(params: {
    waveCount: 3 | 5 | 'IMPULSIVE';
    hasAntiCycle?: boolean;
  }): {
    classification: 'IDEAL' | 'NON_IDEAL_VALID' | 'IMPULSIVE_ASSUME_3';
    isValid: boolean;
    isIdeal: boolean;
    assumedWaves: 3 | 5;
    reasonFa: string;
  } {
    if (params.waveCount === 3) {
      return {
        classification: 'IDEAL',
        isValid: true,
        isIdeal: true,
        assumedWaves: 3,
        reasonFa: 'موج اصلاحی با ساختار سه‌موجی (A-B-C): حالت ایده‌آل و معتبر.'
      };
    }
    if (params.waveCount === 5 || params.hasAntiCycle) {
      return {
        classification: 'NON_IDEAL_VALID',
        isValid: true,
        isIdeal: false,
        assumedWaves: 5,
        reasonFa: 'موج اصلاحی پنج‌موجی (آنتی‌سیکل): غیرایده‌آل اما طبق قواعد الیوت پیشرفته معتبر است.'
      };
    }
    return {
      classification: 'IMPULSIVE_ASSUME_3',
      isValid: true,
      isIdeal: false,
      assumedWaves: 3,
      reasonFa: 'موج اصلاحی شتابدار بدون ساختار مشخص: فرض ساختار ۳ موجی (A-B-C) لحاظ شد.'
    };
  }

  /**
   * Session 10 (§2.2):
   * Corrective 3-leg / 5-leg internal signature classifier:
   * - [5,3,5] -> IDEAL_ZIGZAG
   * - [3,3,5] -> FLAT
   * - [3,3,3] (3 legs) -> SIMPLE_ZIGZAG; (5 legs [3,3,3,3,3]) -> TRIANGLE
   * - [3,5,5] -> ANTI_ZIGZAG
   * - [5,5,3] or other -> INVALID
   */
  public static classifyCorrectiveSignature(
    subwaves: [number, number, number] | [number, number, number, number, number]
  ): {
    pattern: 'IDEAL_ZIGZAG' | 'SIMPLE_ZIGZAG' | 'ANTI_ZIGZAG' | 'FLAT' | 'TRIANGLE' | 'INVALID';
    isValid: boolean;
    isIdeal: boolean;
    reasonFa: string;
  } {
    if (subwaves.length === 5) {
      if (subwaves.every(w => w === 3)) {
        return {
          pattern: 'TRIANGLE',
          isValid: true,
          isIdeal: true,
          reasonFa: 'ساختار پنج‌ضلعی ۳-۳-۳-۳-۳: الگوی مثلث اصلاحی.'
        };
      }
      return {
        pattern: 'INVALID',
        isValid: false,
        isIdeal: false,
        reasonFa: `ساختار ${subwaves.join('-')} برای الگوی اصلاحی ۵ ضلعی نامعتبر است.`
      };
    }

    const sig = subwaves.join('-');
    if (sig === '5-3-5') {
      return {
        pattern: 'IDEAL_ZIGZAG',
        isValid: true,
        isIdeal: true,
        reasonFa: 'ساختار ۵-۳-۵: زیگزاگ ایده‌آل (A=۵، B=۳، C=۵).'
      };
    }
    if (sig === '3-3-5') {
      return {
        pattern: 'FLAT',
        isValid: true,
        isIdeal: true,
        reasonFa: 'ساختار ۳-۳-۵: الگوی اصلاحی فلت (A=۳، B=۳، C=۵).'
      };
    }
    if (sig === '3-3-3') {
      return {
        pattern: 'SIMPLE_ZIGZAG',
        isValid: true,
        isIdeal: false,
        reasonFa: 'ساختار سه‌موجی ۳-۳-۳: زیگزاگ سیمپل.'
      };
    }
    if (sig === '3-5-5') {
      return {
        pattern: 'ANTI_ZIGZAG',
        isValid: true,
        isIdeal: false,
        reasonFa: 'ساختار ۳-۵-۵: زیگزاگ آنتی‌ای (غیرایده‌آل).'
      };
    }
    return {
      pattern: 'INVALID',
      isValid: false,
      isIdeal: false,
      reasonFa: `ساختار ${sig} برای امواج اصلاحی نامعتبر است (نقص ترتیب ۵/۳ در A-B-C).`
    };
  }

  /**
   * Session 10 (§2.3 & §2.4):
   * Evaluates Zigzag Wave C coverage of Wave B + Ideal (5-3-5) check:
   * - cCoversB100Pct > 100 -> VALID_ZIGZAG
   * - cCoversB100Pct == 100 -> BORDERLINE_ZIGZAG (valid borderline)
   * - cCoversB100Pct < 100 -> INVALID_PROBABLE_FLAT
   */
  public static evaluateZigzagWaveC(
    cCoversB100Pct: number,
    subwaves?: [3 | 5, 3 | 5, 3 | 5]
  ): {
    status: 'VALID_ZIGZAG' | 'BORDERLINE_ZIGZAG' | 'INVALID_PROBABLE_FLAT';
    isValid: boolean;
    isBorderline: boolean;
    isIdeal: boolean;
    probableAlternative: 'FLAT' | null;
    reasonFa: string;
  } {
    const isIdealSig = subwaves ? subwaves[0] === 5 && subwaves[1] === 3 && subwaves[2] === 5 : false;
    if (cCoversB100Pct > 100 + 1e-4) {
      return {
        status: 'VALID_ZIGZAG',
        isValid: true,
        isBorderline: false,
        isIdeal: isIdealSig,
        probableAlternative: null,
        reasonFa: isIdealSig
          ? `زیگزاگ ایده‌آل (۵-۳-۵): موج C (${cCoversB100Pct}%) بیش از ۱۰۰٪ موج B را پوشش داده است.`
          : `زیگزاگ معتبر: موج C (${cCoversB100Pct}%) بیش از ۱۰۰٪ موج B را پوشش داده است.`
      };
    }
    if (Math.abs(cCoversB100Pct - 100) <= 1e-4) {
      return {
        status: 'BORDERLINE_ZIGZAG',
        isValid: true,
        isBorderline: true,
        isIdeal: isIdealSig,
        probableAlternative: null,
        reasonFa: 'زیگزاگ معتبر مرزی: موج C دقیقاً ۱۰۰٪ موج B را پوشش داده است.'
      };
    }
    return {
      status: 'INVALID_PROBABLE_FLAT',
      isValid: false,
      isBorderline: false,
      isIdeal: false,
      probableAlternative: 'FLAT',
      reasonFa: `زیگزاگ نامعتبر: موج C (${cCoversB100Pct}%) کمتر از ۱۰۰٪ موج B را پوشش داده است (احتمالاً فلت).`
    };
  }

  /**
   * Session 10 (§2.5):
   * Simple Zigzag (3-3-3) boundary rules:
   * - C < 100% B -> DEFICIENT_FLAT (not Zigzag)
   * - B > 61.8% A (with 3-3-3) -> COMBINATION_PATTERN (not pure Simple Zigzag)
   * - B <= 61.8% A & C >= 100% B -> SIMPLE_ZIGZAG
   */
  public static classifySimpleZigzag333(params: {
    subwaves: [number, number, number];
    bPctOfA: number;
    cCoversB100Pct: number;
  }): {
    classification: 'SIMPLE_ZIGZAG' | 'COMBINATION_PATTERN' | 'DEFICIENT_FLAT' | 'OTHER';
    isSimpleZigzag: boolean;
    reasonFa: string;
  } {
    const { subwaves, bPctOfA, cCoversB100Pct } = params;
    const is333 = subwaves[0] === 3 && subwaves[1] === 3 && subwaves[2] === 3;
    if (!is333) {
      return {
        classification: 'OTHER',
        isSimpleZigzag: false,
        reasonFa: `ساختار ${subwaves.join('-')} ساختار ۳-۳-۳ زیگزاگ سیمپل نیست.`
      };
    }
    if (cCoversB100Pct < 100 - 1e-6) {
      return {
        classification: 'DEFICIENT_FLAT',
        isSimpleZigzag: false,
        reasonFa: `ساختار ۳-۳-۳ با پوشش ناکامل موج B (${cCoversB100Pct}% < ۱۰۰٪): فلت ناقص است، نه زیگزاگ سیمپل.`
      };
    }
    if (bPctOfA > 61.8 + 1e-6) {
      return {
        classification: 'COMBINATION_PATTERN',
        isSimpleZigzag: false,
        reasonFa: `ساختار ۳-۳-۳ با موج B = ${bPctOfA}% (> ۶۱.۸٪ موج A): الگوی ترکیبی (نه زیگزاگ سیمپل خالص).`
      };
    }
    return {
      classification: 'SIMPLE_ZIGZAG',
      isSimpleZigzag: true,
      reasonFa: `زیگزاگ سیمپل (۳-۳-۳): موج B (${bPctOfA}% ≤ ۶۱.۸٪ موج A) و پوشش کامل موج B توسط C (${cCoversB100Pct}%).`
    };
  }

  /**
   * Session 10 (§2.6):
   * Anti-Zigzag (3-5-5) vs Ideal Zigzag (5-3-5):
   * - A=3, B=5, C=5 & C >= 100% B -> ANTI_ZIGZAG (valid non-ideal)
   * - A=3, B=5, C=5 & C < 100% B -> INVALID
   * - A=5, B=3, C=5 & C >= 100% B -> IDEAL_ZIGZAG
   */
  public static classifyAntiZigzag355(params: {
    subwaves: [number, number, number];
    cCoversB100Pct: number;
  }): {
    classification: 'ANTI_ZIGZAG' | 'IDEAL_ZIGZAG' | 'INVALID';
    isValid: boolean;
    isIdeal: boolean;
    reasonFa: string;
  } {
    const { subwaves, cCoversB100Pct } = params;
    const sig = subwaves.join('-');
    if (sig === '3-5-5') {
      if (cCoversB100Pct >= 100 - 1e-6) {
        return {
          classification: 'ANTI_ZIGZAG',
          isValid: true,
          isIdeal: false,
          reasonFa: `زیگزاگ آنتی‌ای (۳-۵-۵) معتبر (غیرایده‌آل): موج C (${cCoversB100Pct}%) موج B را پوشش داده است.`
        };
      }
      return {
        classification: 'INVALID',
        isValid: false,
        isIdeal: false,
        reasonFa: `زیگزاگ آنتی‌ای (۳-۵-۵) نامعتبر: موج C (${cCoversB100Pct}% < ۱۰۰٪) موج B را پوشش نداده است.`
      };
    }
    if (sig === '5-3-5' && cCoversB100Pct >= 100 - 1e-6) {
      return {
        classification: 'IDEAL_ZIGZAG',
        isValid: true,
        isIdeal: true,
        reasonFa: 'ساختار ۵-۳-۵ زیگزاگ ایده‌آل است (نه آنتی‌ای).'
      };
    }
    return {
      classification: 'INVALID',
      isValid: false,
      isIdeal: false,
      reasonFa: `ساختار ${sig} با پوشش ${cCoversB100Pct}% شرط زیگزاگ آنتی‌ای معتبر را ندارد.`
    };
  }

  /**
   * Session 10 (§2.8):
   * Zigzag naming based on 3-point Fibonacci Projection of Wave C relative to Wave A:
   * - C < 61.8% A -> INVALID (probable Flat)
   * - 61.8% <= C < 100% A -> TRUNCATED (کوتاه‌شده)
   * - 100% <= C <= 161.8% A -> NORMAL (معمولی)
   * - C > 161.8% A -> EXTENDED (کشیده)
   */
  public static classifyZigzagByWaveCProjection(
    cProjectionPctOfA: number
  ): {
    type: 'TRUNCATED' | 'NORMAL' | 'EXTENDED' | 'INVALID';
    labelFa: string;
    isValid: boolean;
    isBorderline: boolean;
    probableAlternative: 'FLAT' | null;
    reasonFa: string;
  } {
    if (cProjectionPctOfA < 61.8 - 1e-4) {
      return {
        type: 'INVALID',
        labelFa: 'نامعتبر (احتمالاً فلت)',
        isValid: false,
        isBorderline: false,
        probableAlternative: 'FLAT',
        reasonFa: `موج C برابر ${cProjectionPctOfA}% موج A (< ۶۱.۸٪) است؛ زیگزاگ نامعتبر و احتمالاً فلت است.`
      };
    }
    if (cProjectionPctOfA < 100 - 1e-4) {
      const isBorder = Math.abs(cProjectionPctOfA - 61.8) <= 1e-4;
      return {
        type: 'TRUNCATED',
        labelFa: 'زیگزاگ کوتاه‌شده (Truncated)',
        isValid: true,
        isBorderline: isBorder,
        probableAlternative: null,
        reasonFa: `موج C برابر ${cProjectionPctOfA}% موج A (بین ۶۱.۸٪ و ۱۰۰٪): زیگزاگ کوتاه‌شده.`
      };
    }
    if (cProjectionPctOfA <= 161.8 + 1e-4) {
      const isBorder = Math.abs(cProjectionPctOfA - 100) <= 1e-4 || Math.abs(cProjectionPctOfA - 161.8) <= 1e-4;
      return {
        type: 'NORMAL',
        labelFa: 'زیگزاگ معمولی (Normal)',
        isValid: true,
        isBorderline: isBorder,
        probableAlternative: null,
        reasonFa: `موج C برابر ${cProjectionPctOfA}% موج A (بین ۱۰۰٪ تا ۱۶۱.۸٪): زیگزاگ معمولی.`
      };
    }
    return {
      type: 'EXTENDED',
      labelFa: 'زیگزاگ کشیده (Extended)',
      isValid: true,
      isBorderline: false,
      probableAlternative: null,
      reasonFa: `موج C برابر ${cProjectionPctOfA}% موج A (> ۱۶۱.۸٪): زیگزاگ کشیده.`
    };
  }

  /**
   * Session 10 (§2.9):
   * Post-pattern initial move target after Zigzag completion based on Zigzag type & Wave B size:
   * - NORMAL: B > 61.8% -> 61.8% of FULL_PATTERN; B <= 61.8% -> 38.2% of FULL_PATTERN
   * - TRUNCATED: B > 61.8% -> 61.8% (or 81%) of WAVE_C; B <= 61.8% -> 38.2% of FULL_PATTERN
   * - EXTENDED: B > 61.8% -> 38.2% of FULL_PATTERN; B <= 61.8% -> 23.6% of FULL_PATTERN
   */
  public static getZigzagPostPatternTarget(params: {
    zigzagType: 'TRUNCATED' | 'NORMAL' | 'EXTENDED';
    bPctOfA: number;
  }): {
    targetPct: number;
    altTargetPct?: number;
    referenceBase: 'FULL_PATTERN' | 'WAVE_C';
    isLargeB: boolean;
    reasonFa: string;
  } {
    const isLargeB = params.bPctOfA > 61.8;
    if (params.zigzagType === 'NORMAL') {
      return isLargeB
        ? {
            targetPct: 61.8,
            referenceBase: 'FULL_PATTERN',
            isLargeB,
            reasonFa: 'زیگزاگ معمولی با موج B بزرگ (> ۶۱.۸٪): هدف اولیه حرکت پساالگویی ۶۱.۸٪ کل الگو است.'
          }
        : {
            targetPct: 38.2,
            referenceBase: 'FULL_PATTERN',
            isLargeB,
            reasonFa: 'زیگزاگ معمولی با موج B کوچک (≤ ۶۱.۸٪): هدف اولیه حرکت پساالگویی ۳۸.۲٪ کل الگو است.'
          };
    }
    if (params.zigzagType === 'TRUNCATED') {
      return isLargeB
        ? {
            targetPct: 61.8,
            altTargetPct: 81,
            referenceBase: 'WAVE_C',
            isLargeB,
            reasonFa: 'زیگزاگ کوتاه‌شده با موج B بزرگ (> ۶۱.۸٪): هدف اولیه ۶۱.۸٪ یا ۸۱٪ موج C است.'
          }
        : {
            targetPct: 38.2,
            referenceBase: 'FULL_PATTERN',
            isLargeB,
            reasonFa: 'زیگزاگ کوتاه‌شده با موج B کوچک (≤ ۶۱.۸٪): هدف اولیه ۳۸.۲٪ کل الگو است.'
          };
    }
    return isLargeB
      ? {
          targetPct: 38.2,
          referenceBase: 'FULL_PATTERN',
          isLargeB,
          reasonFa: 'زیگزاگ کشیده با موج B بزرگ (> ۶۱.۸٪): هدف اولیه ۳۸.۲٪ کل الگو است.'
        }
      : {
          targetPct: 23.6,
          referenceBase: 'FULL_PATTERN',
          isLargeB,
          reasonFa: 'زیگزاگ کشیده با موج B کوچک (≤ ۶۱.۸٪): هدف اولیه ۲۳.۶٪ کل الگو است.'
        };
  }

  /**
   * Session 10 (§2.10):
   * Key 38.2% & 61.8% Zigzag post-pattern targeting & PRZ confluence:
   * - HIGH validity: 38.2% FULL overlaps 61.8% C
   * - MEDIUM validity: 61.8% FULL overlaps 100% C (or 81% C in Truncated Zigzag)
   * - LOW validity: no overlap
   */
  public static evaluateZigzagTargetConfluence(params: {
    zigzagType: 'TRUNCATED' | 'NORMAL' | 'EXTENDED';
    fullPattern382Price: number;
    fullPattern618Price: number;
    waveC618Price?: number;
    waveC810Price?: number;
    waveC100Price?: number;
    tolerancePct?: number;
  }): {
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    overlapPairs: string[];
    primaryTargetPct: 38.2 | 61.8;
    reasonFa: string;
  } {
    const tol = params.tolerancePct ?? 2.5;
    const isNear = (a?: number, b?: number) => {
      if (a === undefined || b === undefined) return false;
      const denom = Math.max(1e-6, Math.abs(a));
      return (Math.abs(a - b) / denom) * 100 <= tol;
    };

    const overlapPairs: string[] = [];
    if (isNear(params.fullPattern382Price, params.waveC618Price)) {
      overlapPairs.push('38.2% کل الگو ≈ 61.8% موج C');
    }
    if (isNear(params.fullPattern618Price, params.waveC100Price)) {
      overlapPairs.push('61.8% کل الگو ≈ 100% موج C');
    }
    if (params.zigzagType === 'TRUNCATED' && isNear(params.fullPattern618Price, params.waveC810Price)) {
      overlapPairs.push('61.8% کل الگو ≈ 81% موج C');
    }

    const primaryTargetPct: 38.2 | 61.8 = params.zigzagType === 'EXTENDED' ? 38.2 : 61.8;
    if (overlapPairs.includes('38.2% کل الگو ≈ 61.8% موج C')) {
      return {
        confidence: 'HIGH',
        overlapPairs,
        primaryTargetPct,
        reasonFa: 'اعتبار بالا (PRZ همپوشان): تراز ۳۸.۲٪ کل الگو با ۶۱.۸٪ موج C همپوشانی دارد.'
      };
    }
    if (overlapPairs.length > 0) {
      return {
        confidence: 'MEDIUM',
        overlapPairs,
        primaryTargetPct,
        reasonFa: `اعتبار متوسط: همپوشانی ${overlapPairs.join(' و ')} شناسایی شد.`
      };
    }
    return {
      confidence: 'LOW',
      overlapPairs: [],
      primaryTargetPct,
      reasonFa: 'اعتبار کم: همپوشانی مستقیمی بین ترازهای ۳۸.۲٪/۶۱.۸٪ کل الگو و موج C وجود ندارد.'
    };
  }

  /**
   * Session 10 (§2.12):
   * Evaluates correspondence between Ideal Zigzag (5-3-5) and Harmonic AB=CD:
   * - |C - A| / A == 0 -> EXACT_ABCD (isABCD: true)
   * - |C - A| / A <= 5% -> APPROX_ABCD (isABCD: true, isApproximate: true)
   * - |C - A| / A > 5% -> NOT_ABCD (isABCD: false, standard Zigzag)
   */
  public static evaluateZigzagAsABCD(
    lenA: number,
    lenC: number
  ): {
    classification: 'EXACT_ABCD' | 'APPROX_ABCD' | 'NOT_ABCD';
    isABCD: boolean;
    isApproximate: boolean;
    diffPct: number;
    ratioCA: number;
    reasonFa: string;
  } {
    const safeA = Math.max(1e-9, Math.abs(lenA));
    const safeC = Math.abs(lenC);
    const diffPct = Math.round((Math.abs(safeC - safeA) / safeA) * 10000) / 100;
    const ratioCA = Math.round((safeC / safeA) * 1000) / 1000;

    if (diffPct <= 1e-3) {
      return {
        classification: 'EXACT_ABCD',
        isABCD: true,
        isApproximate: false,
        diffPct: 0,
        ratioCA,
        reasonFa: 'الگوی دقیق AB=CD (طول موج C دقیقاً برابر طول موج A — زیرمجموعه زیگزاگ ایده‌آل ۵-۳-۵).'
      };
    }
    if (diffPct <= 5 + 1e-4) {
      return {
        classification: 'APPROX_ABCD',
        isABCD: true,
        isApproximate: true,
        diffPct,
        ratioCA,
        reasonFa: `الگوی تقریبی AB=CD (اختلاف ${diffPct}% ≤ ۵٪ بین موج A و C).`
      };
    }
    return {
      classification: 'NOT_ABCD',
      isABCD: false,
      isApproximate: false,
      diffPct,
      ratioCA,
      reasonFa: `زیگزاگ معمولی بدون تناسب AB=CD (اختلاف ${diffPct}% > ۵٪ بین طول A و C).`
    };
  }

  /**
   * Session 10 (§2.14 practical workflow):
   * End-to-end Zigzag analyzer combining:
   * 1) Internal structure (5-3-5 / 3-3-3 / 3-5-5)
   * 2) Hard rule C >= 100% B
   * 3) Naming by Wave C projection vs A (TRUNCATED / NORMAL / EXTENDED / INVALID)
   * 4) Post-pattern target based on Wave B & Zigzag type
   * 5) Setup readiness at completion of Wave C
   */
  public static analyzeZigzagWorkflow(params: {
    symbol?: string;
    subwaves: [3 | 5, 3 | 5, 3 | 5];
    bPctOfA: number;
    cCoversB100Pct: number;
    cProjectionPctOfA: number;
    isMarketEnd?: boolean;
    hasExtraConfirmation?: boolean;
  }): {
    isValid: boolean;
    structureType: 'IDEAL_ZIGZAG' | 'SIMPLE_ZIGZAG' | 'ANTI_ZIGZAG' | 'COMBINATION_PATTERN' | 'DEFICIENT_FLAT' | 'INVALID';
    projectionType: 'TRUNCATED' | 'NORMAL' | 'EXTENDED' | 'INVALID';
    postPatternTarget: ReturnType<typeof PatternEngines.getZigzagPostPatternTarget> | null;
    interpretationFa: string;
    setupActionFa: string;
    setupRecommended: boolean;
    marketEndConfidence: 'HIGH' | 'MEDIUM' | 'LOW';
    summaryFa: string;
  } {
    const sig = PatternEngines.classifyCorrectiveSignature(params.subwaves);
    const cCov = PatternEngines.evaluateZigzagWaveC(params.cCoversB100Pct, params.subwaves);
    const proj = PatternEngines.classifyZigzagByWaveCProjection(params.cProjectionPctOfA);

    let structureType: 'IDEAL_ZIGZAG' | 'SIMPLE_ZIGZAG' | 'ANTI_ZIGZAG' | 'COMBINATION_PATTERN' | 'DEFICIENT_FLAT' | 'INVALID' =
      sig.pattern === 'IDEAL_ZIGZAG'
        ? 'IDEAL_ZIGZAG'
        : sig.pattern === 'SIMPLE_ZIGZAG'
        ? 'SIMPLE_ZIGZAG'
        : sig.pattern === 'ANTI_ZIGZAG'
        ? 'ANTI_ZIGZAG'
        : 'INVALID';

    if (sig.pattern === 'SIMPLE_ZIGZAG') {
      const s333 = PatternEngines.classifySimpleZigzag333({
        subwaves: params.subwaves,
        bPctOfA: params.bPctOfA,
        cCoversB100Pct: params.cCoversB100Pct
      });
      if (s333.classification === 'COMBINATION_PATTERN') structureType = 'COMBINATION_PATTERN';
      else if (s333.classification === 'DEFICIENT_FLAT') structureType = 'DEFICIENT_FLAT';
    } else if (sig.pattern === 'ANTI_ZIGZAG') {
      const a355 = PatternEngines.classifyAntiZigzag355({
        subwaves: params.subwaves,
        cCoversB100Pct: params.cCoversB100Pct
      });
      if (!a355.isValid) structureType = 'INVALID';
    }

    const isValid =
      sig.isValid &&
      cCov.isValid &&
      proj.isValid &&
      (structureType === 'IDEAL_ZIGZAG' || structureType === 'SIMPLE_ZIGZAG' || structureType === 'ANTI_ZIGZAG');

    const postPatternTarget =
      isValid && proj.type !== 'INVALID'
        ? PatternEngines.getZigzagPostPatternTarget({
            zigzagType: proj.type,
            bPctOfA: params.bPctOfA
          })
        : null;

    const interpretationFa =
      proj.type === 'TRUNCATED'
        ? 'اصلاح ضعیف (کوتاه‌شده)'
        : proj.type === 'EXTENDED'
        ? 'اصلاح قوی (کشیده)'
        : proj.type === 'NORMAL'
        ? 'اصلاح استاندارد (معمولی)'
        : 'ساختار نامعتبر زیگزاگ';

    const setupActionFa = !isValid
      ? 'عدم ورود — نقض شروط زیگزاگ'
      : proj.type === 'TRUNCATED'
      ? 'ورود در انتهای موج C (با تایید برگشت)'
      : proj.type === 'EXTENDED'
      ? 'صبر برای اصلاح بیشتر / تثبیت ساختار'
      : 'ستاپ استاندارد پس از تکمیل موج C';

    const marketEndConfidence: 'HIGH' | 'MEDIUM' | 'LOW' = !params.isMarketEnd
      ? 'HIGH'
      : params.hasExtraConfirmation
      ? 'MEDIUM'
      : 'LOW';
    const prefix = params.symbol ? `${params.symbol}: ` : '';
    const marketEndNote = params.isMarketEnd
      ? marketEndConfidence === 'MEDIUM'
        ? ' — انتهای بازار با تایید اضافه (اعتبار متوسط).'
        : ' — هشدار انتهای بازار بدون تایید: اعتبار کم و احتمال تبدیل به فلت یا مثلث.'
      : '';
    const summaryFa = isValid
      ? `${prefix}${proj.labelFa} با ساختار ${params.subwaves.join('-')} (${structureType}) — هدف پساالگویی: ${postPatternTarget?.targetPct}%${marketEndNote}`
      : `${prefix}الگوی زیگزاگ نامعتبر (${cCov.reasonFa})`;

    return {
      isValid,
      structureType,
      projectionType: proj.type,
      postPatternTarget,
      interpretationFa,
      setupActionFa,
      setupRecommended: isValid && marketEndConfidence !== 'LOW',
      marketEndConfidence,
      summaryFa
    };
  }

  /**
   * Session 12 Helper (Concept 12-1: Correction Evolution):
   * Models market evolution from simple zigzags (low analyst adoption) toward flats & complex patterns (high adoption / Iran 1401).
   */
  public static evaluateCorrectionEvolution(params: {
    analystAdoptionPct?: number;
    marketProfile?: FlatAnalysisOptions['marketProfile'];
  }): {
    dominantFamily: 'SIMPLE_ZIGZAG' | 'FLAT' | 'FLAT_OR_COMPLEX';
    labelFa: string;
  } {
    const { analystAdoptionPct = 30, marketProfile } = params;
    if (marketProfile === 'IRAN_1401') {
      return {
        dominantFamily: 'FLAT_OR_COMPLEX',
        labelFa: 'بازار ایران (۱۴۰۱): الگوهای فلت و ترکیبی رایج‌تر از زیگزاگ ساده هستند.'
      };
    }
    if (marketProfile === 'LOW_ANALYST' || analystAdoptionPct <= 25) {
      return {
        dominantFamily: 'SIMPLE_ZIGZAG',
        labelFa: `بازار با تحلیلگران کم (${analystAdoptionPct}٪): زیگزاگ ساده الگوی غالب است.`
      };
    }
    if (marketProfile === 'HIGH_ANALYST' || analystAdoptionPct >= 40) {
      return {
        dominantFamily: 'FLAT',
        labelFa: `بازار با تحلیلگران زیاد (${analystAdoptionPct}٪): فلت برای فریب تحلیلگران محتمل‌تر از زیگزاگ ساده است.`
      };
    }
    return {
      dominantFamily: 'FLAT_OR_COMPLEX',
      labelFa: 'بازار در حال بلوغ: هر دو الگوی زیگزاگ و فلت در رقابت هستند.'
    };
  }

  /**
   * Session 12 Helper (Concept 12-2: Actor & Stop-Hunt Psychology):
   * Evaluates market-maker escalation from Zigzag -> Flat -> Triangle/Complex based on clustered stops.
   */
  public static evaluateActorStopPsychology(params: {
    currentPatternFamily: 'SIMPLE_ZIGZAG' | 'FLAT';
    stopClusterDensity: 'LOW' | 'HIGH';
  }): {
    likelyOutcome: 'ZIGZAG_VALID' | 'FLAT_LIKELY' | 'TRIANGLE_OR_COMPLEX_LIKELY';
    explanationFa: string;
  } {
    const { currentPatternFamily, stopClusterDensity } = params;
    if (currentPatternFamily === 'SIMPLE_ZIGZAG') {
      if (stopClusterDensity === 'LOW') {
        return {
          likelyOutcome: 'ZIGZAG_VALID',
          explanationFa: 'زیگزاگ ساده با تراکم استاپ کم: بازیگر اصلاح ساده را می‌پذیرد و زیگزاگ معتبر است.'
        };
      }
      return {
        likelyOutcome: 'FLAT_LIKELY',
        explanationFa: 'تراکم بالای استاپ روی زیگزاگ ساده: بازیگر برای جمع‌آوری سهام و فعال‌سازی استاپ‌ها احتمالاً فلت می‌سازد.'
      };
    }
    if (stopClusterDensity === 'HIGH') {
      return {
        likelyOutcome: 'TRIANGLE_OR_COMPLEX_LIKELY',
        explanationFa: 'تراکم بالای استاپ روی فلت: احتمال تبدیل ساختار به مثلث یا الگوی ترکیبی بسیار بالا است.'
      };
    }
    return {
      likelyOutcome: 'FLAT_LIKELY',
      explanationFa: 'فلت با تراکم استاپ کنترل‌شده: تکمیل موج C ساختار فلت ۳-۳-۵ محتمل‌تر است.'
    };
  }

  /**
   * Session 12 & 13 (011/012-flat-pattern-types-engine — Concepts 12-1..12-14):
   * Validates 3-3-5 Flat vs 3-3-3 Simple Zigzag vs 5-3-5 Ideal Zigzag vs Complex Combination,
   * enforces B > 61.8% A law, confirms A-B (3-3) + C (5 Anti-Cycle) composition, classifies all 8 Flat subtypes,
   * resolves Wave C 5-wave shape (Ideal / Diagonal / Terminal), evaluates market-end risk, and models evolution/actor psychology.
   */
  public static analyzeFlat(
    scenario: WaveScenario,
    candles: Candle[],
    options?: FlatAnalysisOptions
  ): FlatAnalysisReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];
    const notes: string[] = [];

    const evolutionInfo =
      options?.analystAdoptionPct !== undefined || options?.marketProfile !== undefined
        ? PatternEngines.evaluateCorrectionEvolution({
            analystAdoptionPct: options.analystAdoptionPct,
            marketProfile: options.marketProfile
          })
        : undefined;

    const actorInfo =
      options?.stopClusterDensity !== undefined
        ? PatternEngines.evaluateActorStopPsychology({
            currentPatternFamily: scenario.patternType === 'ZIGZAG' ? 'SIMPLE_ZIGZAG' : 'FLAT',
            stopClusterDensity: options.stopClusterDensity
          })
        : undefined;

    if (verts.length < 4) {
      return {
        detected: false,
        subtype: 'REGULAR',
        subtypeLabelFa: 'فلت نیازمند ۳ موج کامل A-B-C',
        bPctOfA: 0,
        cPctOfB: 0,
        structureSignature: 'نامشخص',
        validStructure335: false,
        idealPlusAntiCycleConfirmed: false,
        disambiguationKind: 'INVALID',
        bOver618Valid: false,
        usableAtCurrentContext: false,
        contextCredibilityTier: 'LOW',
        cSubStructure: options?.cSubStructure ?? 'IDEAL',
        cSubStructureLabelFa: 'نامشخص (کمبود پیوت)',
        vsSimpleZigzagFa: 'برای تفکیک از زیگزاگ سیمپل حداقل ۴ پیوت لازم است.',
        evolutionDominantPatternFa: evolutionInfo?.labelFa,
        actorPsychologyNoteFa: actorInfo?.explanationFa,
        knotUntanglerRecommended: false,
        confidence: 0.3,
        warnings: ['نقاط پیوت برای ارزیابی ۸ نوع فلت کافی نیست.'],
        notes: []
      };
    }

    const lenA = Math.max(0.01, Math.abs(verts[1].price - verts[0].price));
    const lenB = Math.max(0.01, Math.abs(verts[2].price - verts[1].price));
    const lenC = Math.max(0.01, Math.abs(verts[3].price - verts[2].price));

    const bPctOfA = Math.round((lenB / lenA) * 1000) / 10;
    const cPctOfB = Math.round((lenC / lenB) * 1000) / 10;
    const bOver618Valid = bPctOfA >= 61.8;
    const isBorderlineB618 = Math.abs(bPctOfA - 61.8) <= 0.6;

    // Resolve [subA, subB, subC] internal subwave counts (Session 12-3, 12-5, 12-6, 12-14)
    const hasExplicitVertSubs =
      typeof (verts[1] as { subwaveCount?: number }).subwaveCount === 'number' ||
      typeof (verts[2] as { subwaveCount?: number }).subwaveCount === 'number' ||
      typeof (verts[3] as { subwaveCount?: number }).subwaveCount === 'number';

    const subA: 3 | 5 = options?.internalSubwaves
      ? options.internalSubwaves[0]
      : hasExplicitVertSubs
      ? resolveVertexSubwave(verts[1], candles, verts[0].candleIndex, verts[1].candleIndex, 3)
      : scenario.patternType.startsWith('FLAT_')
      ? 3
      : resolveVertexSubwave(verts[1], candles, verts[0].candleIndex, verts[1].candleIndex, 3);

    const subB: 3 | 5 = options?.internalSubwaves
      ? options.internalSubwaves[1]
      : hasExplicitVertSubs
      ? resolveVertexSubwave(verts[2], candles, verts[1].candleIndex, verts[2].candleIndex, 3)
      : scenario.patternType.startsWith('FLAT_')
      ? 3
      : resolveVertexSubwave(verts[2], candles, verts[1].candleIndex, verts[2].candleIndex, 3);

    const estimatedSc = estimateSubwaveCount(candles, verts[2].candleIndex, verts[3].candleIndex, 5);
    const subC: 3 | 5 = options?.internalSubwaves
      ? options.internalSubwaves[2]
      : hasExplicitVertSubs
      ? resolveVertexSubwave(verts[3], candles, verts[2].candleIndex, verts[3].candleIndex, 5)
      : scenario.patternType.startsWith('FLAT_')
      ? 5
      : estimatedSc;

    const structureSignature = `${subA}-${subB}-${subC}`;
    const is335 = subA === 3 && subB === 3 && subC === 5;
    const is535 = subA === 5 && subB === 3 && subC === 5;
    const is333 = subA === 3 && subB === 3 && subC === 3;
    const is355 = subA === 3 && subB === 5 && subC === 5;
    const validStructure335 = is335;

    let disambiguationKind: FlatAnalysisReport['disambiguationKind'] = 'INVALID';
    if (is535) {
      disambiguationKind = 'IDEAL_ZIGZAG';
    } else if (is355) {
      disambiguationKind = 'RARE_ANTICYCLE_FLAT';
    } else if (is333) {
      disambiguationKind = bPctOfA > 61.8 ? 'COMPLEX_COMBINATION' : 'SIMPLE_ZIGZAG';
    } else if (is335) {
      disambiguationKind = bOver618Valid ? 'FLAT' : 'SIMPLE_ZIGZAG';
    } else {
      disambiguationKind = 'INVALID';
    }

    const idealPlusAntiCycleConfirmed = is335 && bOver618Valid;

    // Session 12-12: Wave C 5-wave internal geometry (IDEAL / DIAGONAL / TERMINAL)
    let cSubStructure: FlatAnalysisReport['cSubStructure'] = options?.cSubStructure ?? 'IDEAL';
    if (!options?.cSubStructure && candles.length >= 10 && verts[3].candleIndex > verts[2].candleIndex + 6) {
      const cSlice = candles.slice(
        Math.max(0, verts[2].candleIndex),
        Math.min(candles.length, verts[3].candleIndex + 1)
      );
      const rawCPivots = PivotDetector.detectPivots(cSlice, 1, 1, 0.4);
      const bullC = verts[3].price > verts[2].price;
      const expectedFirstType = bullC ? 'HIGH' : 'LOW';
      const alternating: typeof rawCPivots = [];
      let nextExpected: 'HIGH' | 'LOW' = expectedFirstType;
      for (const piv of rawCPivots) {
        if (piv.type === nextExpected) {
          alternating.push(piv);
          nextExpected = nextExpected === 'HIGH' ? 'LOW' : 'HIGH';
        }
      }
      if (alternating.length >= 4) {
        const w1End = alternating[0].price;
        const w4End = alternating[3].price;
        const hasW4Overlap = bullC ? w4End < w1End : w4End > w1End;
        if (hasW4Overlap) {
          cSubStructure = 'TERMINAL';
        }
      }
    }
    const cSubStructureLabelFa =
      cSubStructure === 'IDEAL'
        ? 'موج C ایده‌آل (ساختار ۵-۳-۵-۳-۵ استاندارد)'
        : cSubStructure === 'DIAGONAL'
        ? 'موج C قطری (ساختار ۳-۳-۳-۳-۳ در فلت)'
        : 'موج C ترمینال (هم‌پوشانی موج ۴ در انتهای فلت)';

    const isSevereRunning = bPctOfA > 100 && cPctOfB < 45;
    let subtype: FlatSubtype = 'REGULAR';
    let subtypeLabelFa = 'فلت متعارف (Regular: B=۸۱–۱۰۰٪، C=۸۱–۱۰۰٪)';

    if (bPctOfA > 100 && cPctOfB < 61.8) {
      subtype = 'RUNNING_DEPRECATED';
      subtypeLabelFa = isSevereRunning
        ? 'فلت جاری شدید (Severe Running — بسیار پرریسک و فاقد اعتبار معاملاتی)'
        : 'فلت جاری (Running — منسوخ و پرریسک)';
      warnings.push('فلت جاری (B > ۱۰۰٪ و C < ۶۱.۸٪) ساختار فرکتال را به هم می‌ریزد و برای معامله توصیه نمی‌شود.');
    } else if (bPctOfA > 138.2) {
      if (cPctOfB < 81) {
        subtype = 'IRREGULAR_DEFICIENT';
        subtypeLabelFa = 'فلت نامنظم ناقص (Irregular-Deficient: B > ۱۳۸.۲٪ و C < ۸۱٪)';
      } else if (cPctOfB >= 100) {
        subtype = 'IRREGULAR_EXTENDED';
        subtypeLabelFa = 'فلت نامنظم کشیده (Irregular-Extended: B > ۱۳۸.۲٪ و C ≥ ۱۰۰٪)';
      } else {
        subtype = 'IRREGULAR';
        subtypeLabelFa = 'فلت نامنظم (Irregular: B > ۱۳۸.۲٪ و C در بازه ۸۱–۱۰۰٪)';
      }
    } else if (bPctOfA > 100) {
      subtype = cPctOfB < 81 ? 'IRREGULAR_DEFICIENT' : 'IRREGULAR';
      subtypeLabelFa =
        cPctOfB < 81
          ? 'فلت نامنظم ناقص (Irregular-Deficient: C < ۸۱٪)'
          : 'فلت نامنظم (Irregular: B=۱۰۰–۱۳۸.۲٪)';
    } else if (bPctOfA < 81) {
      if (cPctOfB < 81) {
        subtype = 'DOUBLE_DEFICIENT';
        subtypeLabelFa = 'فلت ناقص دوگانه (Double-Deficient — بسیار پرریسک)';
        warnings.push('فلت ناقص دوگانه ریسک بالایی دارد؛ احتمال تبدیل به مثلث یا ساختار ترکیبی زیاد است.');
      } else {
        subtype = 'B_DEFICIENT';
        subtypeLabelFa = 'فلت B ناقص (B-Deficient: B=۶۱.۸–۸۱٪)';
      }
    } else {
      if (cPctOfB < 81) {
        subtype = 'C_DEFICIENT';
        subtypeLabelFa = 'فلت C ناقص (C-Deficient: C=۶۱.۸–۸۱٪ — پرریسک)';
        warnings.push('بخش ۱۳-۸: فلت ناقص C پرریسک است؛ به‌دلیل کوتاه ماندن موج C ممکن است بازار به‌جای ادامه حرکت، معکوس شود.');
      } else {
        subtype = 'REGULAR';
        subtypeLabelFa = 'فلت متعارف (Regular Flat: B و C در بازه ۸۱–۱۰۰٪)';
      }
    }

    let vsSimpleZigzagFa = '';
    if (disambiguationKind === 'IDEAL_ZIGZAG') {
      vsSimpleZigzagFa = `ساختار ${structureSignature} مطابق زیگزاگ ایده‌آل (۵-۳-۵) است نه فلت ۳-۳-۵.`;
    } else if (disambiguationKind === 'RARE_ANTICYCLE_FLAT') {
      vsSimpleZigzagFa = `ساختار ${structureSignature} ترکیب نادر آنتی‌سیکل + فلت است؛ شمارش را با دقت بررسی کنید.`;
      warnings.push('ترکیب نادر ۳-۵-۵ تشخیص داده شد.');
    } else if (disambiguationKind === 'COMPLEX_COMBINATION') {
      vsSimpleZigzagFa = `B=${bPctOfA}٪ (> ۶۱.۸٪) همراه با موج C سه‌موجی (${structureSignature}): نه فلت است و نه زیگزاگ سیمپل، بلکه الگوی ترکیبی محسوب می‌شود.`;
    } else if (disambiguationKind === 'INVALID') {
      vsSimpleZigzagFa = `ساختار ${structureSignature} برای الگوی فلت یا زیگزاگ نامعتبر است.`;
      warnings.push(`ساختار درونی ${structureSignature} نامعتبر است.`);
    } else if (!bOver618Valid) {
      vsSimpleZigzagFa = `B=${bPctOfA}٪ (< ۶۱.۸٪ موج A)؛ به‌جای فلت، زیگزاگ سیمپل محتمل‌تر است.`;
    } else {
      vsSimpleZigzagFa = `B=${bPctOfA}٪ (> ۶۱.۸٪) و ساختار ${structureSignature} (ترکیب ایده‌آل A-B و آنتی‌سیکل C) تاییدکننده فلت است.`;
    }

    const isMarketEnd =
      options?.isMarketEnd !== undefined
        ? options.isMarketEnd
        : candles.length > 0 && verts[3].candleIndex >= candles.length - 6;
    const hasConfirmation =
      options?.hasConfirmation !== undefined ? options.hasConfirmation : scenario.validityScore >= 75;
    const usableAtCurrentContext =
      subtype === 'RUNNING_DEPRECATED' || subtype === 'DOUBLE_DEFICIENT'
        ? !isMarketEnd
        : !isMarketEnd || hasConfirmation;

    let confidence = 0.8;
    let contextCredibilityTier: FlatAnalysisReport['contextCredibilityTier'] = 'HIGH';
    if (subtype === 'DOUBLE_DEFICIENT') confidence -= 0.15;
    if (subtype === 'RUNNING_DEPRECATED') confidence -= 0.15;
    if (isMarketEnd) {
      // جدول ۷ (ردیف ۱۱ تا ۱۳) & بخش ۱۲-۱۱ / ۱۲-۱۳: اعتبار فلت در انتهای بازار
      if (subtype === 'RUNNING_DEPRECATED') {
        confidence = 0.25;
        contextCredibilityTier = 'LOW';
        warnings.push('بخش ۱۲-۱۱: فلت جاری در انتهای بازار فاقد اعتبار است.');
      } else if (subtype === 'DOUBLE_DEFICIENT') {
        confidence = 0.3;
        contextCredibilityTier = 'LOW';
        warnings.push('جدول ۷ (۷.۱۳) / بخش ۱۳-۹: فلت ناقص دوگانه در انتهای بازار اعتبار بسیار پایینی (۰.۳۰) دارد و نباید استفاده شود.');
      } else if (hasConfirmation) {
        confidence = 0.6;
        contextCredibilityTier = 'MEDIUM';
        warnings.push('جدول ۷ (۷.۱۲): فلت در انتهای بازار با تأیید جزئی دارای اعتبار متوسط (۰.۶۰) است.');
      } else {
        confidence = 0.4;
        contextCredibilityTier = 'LOW';
        warnings.push('جدول ۷ (۷.۱۱): از فلت در انتهای بازار بدون تأیید برای معامله استفاده نکنید (اعتبار ۰.۴۰؛ فقط برای گره‌گشایی گذشته بازار).');
      }
    } else {
      contextCredibilityTier = confidence >= 0.72 ? 'HIGH' : 'MEDIUM';
    }

    const isSevereIrregularExtended = bPctOfA >= 180 && cPctOfB >= 100;
    const isRunningDeprecatedCourse = subtype === 'RUNNING_DEPRECATED';

    let tradingPolicyAction: FlatAnalysisReport['tradingPolicyAction'] = 'ALLOW_PAST_KNOT_UNTANGLING';
    let tradingPolicyReasonFa = 'فلت در گذشته بازار برای باز کردن گره‌های شمارش مجاز است (ابزار شمارش گذشته).';
    if (isRunningDeprecatedCourse) {
      tradingPolicyAction = 'DEPRECATE_REMOVE';
      tradingPolicyReasonFa = 'بخش ۱۳-۱۳: فلت جاری قوانین فرکتال را برهم می‌ریزد و برای معامله/شمارش استاندارد حذف شده است.';
    } else if (isMarketEnd) {
      if (subtype === 'DOUBLE_DEFICIENT') {
        tradingPolicyAction = 'FORBID_AT_MARKET_END';
        tradingPolicyReasonFa = 'بخش ۱۳-۹: فلت ناقص دوگانه بسیار پرریسک است (احتمال تبدیل به مثلث/ترکیبی) و در انتهای بازار نباید استفاده شود.';
      } else if (hasConfirmation) {
        tradingPolicyAction = 'ALLOW_WITH_CAUTION';
        tradingPolicyReasonFa = 'بخش ۱۳-۱: فلت در انتهای بازار با تأیید قوی فقط با احتیاط مجاز است.';
      } else {
        tradingPolicyAction = 'FORBID_AT_MARKET_END';
        tradingPolicyReasonFa = 'بخش ۱۳-۱: استفاده از فلت در انتهای بازار بدون تأیید ممنوع است؛ منتظر الگوی واضح‌تر بمانید.';
      }
    }

    const isBorderline81 =
      Math.abs(bPctOfA - 81) <= 1.0 || Math.abs(cPctOfB - 81) <= 1.0;
    const isBorderline100 =
      Math.abs(bPctOfA - 100) <= 1.5 || Math.abs(cPctOfB - 100) <= 1.5;
    const isBorderline1382 = Math.abs(bPctOfA - 138.2) <= 1.5;
    const isBorderlineC618 = Math.abs(cPctOfB - 61.8) <= 2.2;

    const borderlineNotesFa: string[] = [];
    if (isBorderlineB618) {
      borderlineNotesFa.push('جدول ۷ (۱۲-۴ / ۱۳-۵): B ≈ ۶۱.۸٪ موج A (مرز فلت ناقص B و زیگزاگ سیمپل).');
    }
    if (isBorderline81) {
      borderlineNotesFa.push('بخش ۱۳-۶..۱۳-۹: مقدار ≈ ۸۱٪ (مرز فلت متعارف و فلت ناقص B / ناقص C / ناقص دوگانه).');
    }
    if (isBorderline100) {
      borderlineNotesFa.push('بخش ۱۳-۶ / ۱۳-۱۰ / ۱۳-۱۱: مقدار ≈ ۱۰۰٪ (مرز فلت متعارف و فلت نامنظم).');
    }
    if (isBorderline1382) {
      borderlineNotesFa.push('بخش ۱۳-۱۰..۱۳-۱۲: B ≈ ۱۳۸.۲٪ موج A (مرز فلت نامنظم و نامنظم کشیده).');
    }
    if (isBorderlineC618) {
      borderlineNotesFa.push('بخش ۱۳-۸ / ۱۳-۱۳: C ≈ ۶۱.۸٪ موج B (مرز فلت جاری و ناقص C / نامنظم ناقص).');
    }
    if (isSevereIrregularExtended) {
      notes.push('بخش ۱۳-۱۲: فلت نامنظم کشیده شدید (B ≥ ۱۸۰٪).');
    }
    notes.push(...borderlineNotesFa);
    if (evolutionInfo) notes.push(evolutionInfo.labelFa);
    if (actorInfo) notes.push(actorInfo.explanationFa);

    const knotUntanglerRecommended = !isMarketEnd && bOver618Valid && scenario.validityScore < 75;
    const isWave4KnotUntangler = estimatedSc === 5 || knotUntanglerRecommended;
    if (isWave4KnotUntangler) {
      notes.push('جدول ۷ / بخش ۱۳-۱۴: در صورت وجود ۵+ زیرموج و بن‌بست شمارش گذشته، فلت گره‌گشایی است.');
    }
    notes.push('اولویت شمارش جلسه ۱۳: ایده‌آل ← ترمینال/قطر ← زیگزاگ ← فلت ← ترکیبی.');

    return {
      detected: disambiguationKind === 'FLAT' && bOver618Valid,
      subtype,
      subtypeLabelFa,
      bPctOfA,
      cPctOfB,
      structureSignature,
      validStructure335,
      idealPlusAntiCycleConfirmed,
      disambiguationKind,
      bOver618Valid,
      isBorderlineB618,
      isBorderline81,
      isBorderline100,
      isBorderline1382,
      isBorderlineC618,
      isSevereRunning,
      isSevereIrregularExtended,
      isRunningDeprecatedCourse,
      tradingPolicyAction,
      tradingPolicyReasonFa,
      recommendedCountingPriority: 'FLAT',
      usableAtCurrentContext,
      contextCredibilityTier,
      cSubStructure,
      cSubStructureLabelFa,
      vsSimpleZigzagFa,
      evolutionDominantPatternFa: evolutionInfo?.labelFa,
      actorPsychologyNoteFa: actorInfo?.explanationFa,
      knotUntanglerRecommended,
      borderlineNotesFa,
      isWave4KnotUntangler,
      confidence: Math.max(0, Math.min(1, confidence)),
      warnings,
      notes
    };
  }

  /**
   * Session 13 (Concept 13-2: Past-Market Counting Priority):
   * Priority: 1) Ideal Cycle -> 2) Terminal / Diagonal -> 3) Zigzag -> 4) Flat -> 5) Combination.
   */
  public static evaluateFlatCountingPriority(params: {
    zigzagCountable: boolean;
    flatCountable: boolean;
    combinationCountable?: boolean;
  }): {
    recommendedChoice: 'ZIGZAG' | 'FLAT' | 'COMPLEX_COMBINATION' | 'WAIT';
    useFlat: boolean;
    priorityOrder: Array<'IDEAL_CYCLE' | 'TERMINAL_OR_DIAGONAL' | 'ZIGZAG' | 'FLAT' | 'COMPLEX_COMBINATION'>;
    reasonFa: string;
  } {
    const priorityOrder: Array<'IDEAL_CYCLE' | 'TERMINAL_OR_DIAGONAL' | 'ZIGZAG' | 'FLAT' | 'COMPLEX_COMBINATION'> = [
      'IDEAL_CYCLE',
      'TERMINAL_OR_DIAGONAL',
      'ZIGZAG',
      'FLAT',
      'COMPLEX_COMBINATION'
    ];
    if (params.zigzagCountable) {
      return {
        recommendedChoice: 'ZIGZAG',
        useFlat: false,
        priorityOrder,
        reasonFa: 'شمارش با زیگزاگ ممکن است؛ طبق اولویت جلسه ۱۳ از فلت استفاده نکنید.'
      };
    }
    if (params.flatCountable) {
      return {
        recommendedChoice: 'FLAT',
        useFlat: true,
        priorityOrder,
        reasonFa: 'شمارش با زیگزاگ ممکن نیست اما فلت گره را باز می‌کند؛ فلت را انتخاب کنید.'
      };
    }
    if (params.combinationCountable) {
      return {
        recommendedChoice: 'COMPLEX_COMBINATION',
        useFlat: false,
        priorityOrder,
        reasonFa: 'زیگزاگ و فلت پاسخ نمی‌دهند؛ بالاجبار از الگوی ترکیبی استفاده کنید.'
      };
    }
    return {
      recommendedChoice: 'WAIT',
      useFlat: false,
      priorityOrder,
      reasonFa: 'هیچ‌یک از الگوهای اصلاحی تایید نشدند؛ منتظر تکمیل ساختار بمانید.'
    };
  }

  /**
   * Session 13 (Concept 13-14: Flat as Knot-Untangler in Wave 4):
   */
  public static evaluateWave4FlatKnotUntangler(params: {
    wave4SubwaveCount: number;
    hasCountingDeadEnd: boolean;
  }): {
    action: 'NO_FLAT_NEEDED' | 'USE_FLAT_KNOT_UNTANGLER' | 'WAIT_COUNT_MAY_BE_WRONG';
    useFlat: boolean;
    reasonFa: string;
  } {
    if (params.wave4SubwaveCount <= 3) {
      return {
        action: 'NO_FLAT_NEEDED',
        useFlat: false,
        reasonFa: 'موج ۴ ساختار سه‌موجی استاندارد دارد؛ نیازی به فلت گره‌گشا نیست.'
      };
    }
    if (params.hasCountingDeadEnd) {
      return {
        action: 'USE_FLAT_KNOT_UNTANGLER',
        useFlat: true,
        reasonFa: 'موج ۴ دارای ۵+ موج و بن‌بست شمارش در گذشته بازار است؛ فلت گره‌گشایی مجاز است.'
      };
    }
    return {
      action: 'WAIT_COUNT_MAY_BE_WRONG',
      useFlat: false,
      reasonFa: 'موج ۴ دارای ۵+ موج بدون گره شمارش است؛ صبر کنید زیرا احتمال اشتباه در شمارش بالاست.'
    };
  }

  /**
   * Session 13 (Concept 13-15: Practical Simple Counting Decision):
   */
  public static evaluateSimpleCountingClassification(params: {
    subwaves: [number, number, number];
    isComplexWaveC?: boolean;
  }): {
    classification: 'SIMPLE_ZIGZAG' | 'FLAT' | 'COMPLEX_COMBINATION';
    reasonFa: string;
  } {
    const [a, b, c] = params.subwaves;
    if (a === 3 && b === 3 && c === 3 && !params.isComplexWaveC) {
      return {
        classification: 'SIMPLE_ZIGZAG',
        reasonFa: 'ساده‌شماری ۳-۳-۳: اول زیگزاگ سیمپل تشخیص داده می‌شود.'
      };
    }
    if (a === 3 && b === 3 && c === 5 && !params.isComplexWaveC) {
      return {
        classification: 'FLAT',
        reasonFa: 'ساده‌شماری ۳-۳-۵: ساختار فلت (A=۳، B=۳، C=۵) تشخیص داده می‌شود.'
      };
    }
    return {
      classification: 'COMPLEX_COMBINATION',
      reasonFa: 'ساختار پیچیده (۵+ موج در C یا غیر ۳-۳-۵): به‌عنوان الگوی ترکیبی دسته‌بندی می‌شود.'
    };
  }

  /**
   * Session 13 (Concept 13-16: Practical Wave 4 Irregular Flat Example):
   */
  public static evaluatePracticalWave4Flat(params: {
    w4Pattern: 'STANDARD_ZIGZAG' | 'IRREGULAR_FLAT' | 'DOUBLE_DEFICIENT_FLAT';
  }): {
    decision: 'DIRECT_ZIGZAG' | 'COUNT_WITH_IRREGULAR_FLAT' | 'COUNT_WITH_COMBINATION';
    reasonFa: string;
  } {
    if (params.w4Pattern === 'STANDARD_ZIGZAG') {
      return {
        decision: 'DIRECT_ZIGZAG',
        reasonFa: 'موج ۴ زیگزاگ استاندارد است؛ شمارش مستقیم بدون فلت انجام می‌شود.'
      };
    }
    if (params.w4Pattern === 'IRREGULAR_FLAT') {
      return {
        decision: 'COUNT_WITH_IRREGULAR_FLAT',
        reasonFa: 'موج ۴ فلت نامنظم است (B > A)؛ از فلت نامنظم برای باز کردن گره بین موج ۳ و ۵ استفاده می‌شود.'
      };
    }
    return {
      decision: 'COUNT_WITH_COMBINATION',
      reasonFa: 'فلت ناقص دوگانه در موج ۴ پرریسک است و به دلیل احتمال تبدیل بالا به‌عنوان ترکیبی شمارش می‌شود.'
    };
  }

  /**
   * Session 14 & 15 (013/014-triangle-engine):
   * Evaluates Tradability (14.1), Contracting vs Expanding vs Parallel (14.2, 14.8),
   * Corrective Position (2, 4, B only — 14.3, 14.11), 5-wave A-B-C-D-E naming (14.4, 14.6),
   * 3-3-3-3-3 internal subwaves (14.5), Market Indecision (14.7), Continuation & End=Correction End (14.9, 14.10),
   * Counter-trend alignment (14.12), Zob practical W4 (14.13), and Trendline touch scoring (14.14).
   */
  public static analyzeTriangle(
    scenario: WaveScenario,
    candles: Candle[],
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = '',
    options?: TriangleAnalysisOptions
  ): TriangleAnalysisReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];
    const notes: string[] = [];

    const normalizedPosRaw = parentWaveLabel
      .replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
      .replace(/[٠-٩]/g, ch => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
      .replace(/ریزموج|موج|SUBWAVE|WAVE/gi, '');
    const cleanPos = normalizedPosRaw.replace(/[()VW\s]/g, '').toUpperCase();
    const posChar = cleanPos.includes('2')
      ? '2'
      : cleanPos.includes('B')
      ? 'B'
      : cleanPos.includes('4')
      ? '4'
      : cleanPos.includes('5')
      ? '5'
      : cleanPos.includes('1')
      ? '1'
      : cleanPos.includes('3')
      ? '3'
      : cleanPos.includes('A')
      ? 'A'
      : cleanPos.includes('C')
      ? 'C'
      : parentRole === 'ROOT'
      ? '4'
      : '4';

    const freqMap: Record<string, string> = { '2': '۲۰٪', '4': '۵۰٪', B: '۳۰٪', '5': 'نادر', A: 'بسیار نادر', C: 'نامعتبر' };
    const freqRankMap: Record<string, TriangleAnalysisReport['frequencyRank']> = {
      '4': 'MOST_COMMON',
      B: 'COMMON',
      '2': 'LESS_COMMON'
    };
    const hasExplicitSlot =
      cleanPos.includes('2') ||
      cleanPos.includes('B') ||
      cleanPos.includes('4') ||
      cleanPos.includes('5') ||
      cleanPos.includes('A') ||
      cleanPos.includes('C') ||
      cleanPos.includes('1') ||
      cleanPos.includes('3');
    const positionValid =
      posChar === '2' ||
      posChar === '4' ||
      posChar === 'B' ||
      (!hasExplicitSlot && parentRole === 'ROOT');
    const isInvalidMotiveSlot =
      posChar === '1' ||
      posChar === '3' ||
      posChar === '5' ||
      (!hasExplicitSlot && parentRole === 'MOTIVE');
    const frequencyPct = freqMap[posChar] || '۰٪';
    const frequencyRank: TriangleAnalysisReport['frequencyRank'] =
      positionValid ? freqRankMap[posChar] || 'MOST_COMMON' : 'INVALID';
    const endingTriangle = posChar === '5';
    const expectedReplacementPattern: TriangleAnalysisReport['expectedReplacementPattern'] =
      posChar === '5'
        ? 'ENDING_DIAGONAL'
        : posChar === '1' || posChar === '3' || posChar === 'C'
        ? 'IDEAL_CYCLE'
        : null;

    if (!positionValid && !endingTriangle) {
      if (posChar === 'A' || posChar === 'C') {
        warnings.push(
          `مثلث در موج ${posChar} (اصلی) خطا است؛ در این جایگاه الگوی قطر یا زیگزاگ بررسی شود (مثلث فقط در ۲، ۴ یا B مجاز است).`
        );
      } else {
        warnings.push(
          `مثلث در موج ${posChar} (اصلی) خطا است؛ چون هم‌جهت با روند اصلی حرکت می‌کند الگوی قطر (Diagonal) یا سیکل ایده‌آل است و مثلث فقط در امواج اصلاحی (۲، ۴ یا B) تشکیل می‌شود.`
        );
      }
    }
    if (endingTriangle) {
      warnings.push('مثلث در موج ۵ مجاز نیست (باید قطر پایانی باشد)؛ در حالت نادر مثلث پایانی پس از E ریزش پرقدرت رخ می‌دهد.');
    }

    const coreLabels = verts.slice(1, 6).map(v => v.label.replace(/[()VW\s]/g, '').toUpperCase());
    const isABCDE =
      verts.length >= 6 &&
      coreLabels[0] === 'A' &&
      coreLabels[1] === 'B' &&
      coreLabels[2] === 'C' &&
      coreLabels[3] === 'D' &&
      coreLabels[4] === 'E';
    const is12345 =
      verts.length >= 6 &&
      coreLabels[0] === '1' &&
      coreLabels[1] === '2' &&
      coreLabels[2] === '3' &&
      coreLabels[3] === '4' &&
      coreLabels[4] === '5';
    const is3WaveABC =
      verts.length === 4 &&
      coreLabels[0] === 'A' &&
      coreLabels[1] === 'B' &&
      coreLabels[2] === 'C';

    const isDeclaredTriangle =
      scenario.patternType === 'TRIANGLE_CONVERGING' ||
      scenario.patternType === 'TRIANGLE_EXPANDING';
    const namingValid = isABCDE;
    const namingPatternKind: TriangleAnalysisReport['namingPatternKind'] = isABCDE
      ? 'TRIANGLE_ABCDE'
      : is12345
      ? isDeclaredTriangle
        ? 'MISLABELED_TRIANGLE'
        : 'DIAGONAL_12345'
      : is3WaveABC
      ? 'ZIGZAG_ABC'
      : 'MISLABELED_TRIANGLE';

    if (!namingValid && verts.length >= 6) {
      warnings.push('نام‌گذاری مثلث باید A-B-C-D-E باشد (نه ۱-۲-۳-۴-۵ که مخصوص قطر است).');
    }

    const nextExpectedWave: TriangleAnalysisReport['nextExpectedWave'] =
      posChar === '4'
        ? 'WAVE_5'
        : posChar === 'B'
        ? 'WAVE_C'
        : posChar === '2'
        ? 'WAVE_3'
        : 'PENDING';
    const nextExpectedWaveLabelFa =
      nextExpectedWave === 'WAVE_5'
        ? 'پایان موج E = پایان اصلاح موج ۴ ← شروع موج ۵'
        : nextExpectedWave === 'WAVE_C'
        ? 'پایان موج E = پایان اصلاح موج B ← شروع موج C'
        : nextExpectedWave === 'WAVE_3'
        ? 'پایان موج E = پایان اصلاح موج ۲ ← شروع موج ۳'
        : 'در انتظار تعیین جایگاه اصلاحی مثلث';

    if (verts.length < 5) {
      if (verts.length === 4) {
        warnings.push('جدول ۸: مثلث حداقل ۵ ضلع (A-B-C-D-E) دارد؛ ساختار ۳موجی فعلی احتمالاً زیگزاگ است.');
      }
      return {
        detected: false,
        triangleType: 'CONTRACTING',
        triangleTypeLabelFa: 'مثلث در حال شکل‌گیری',
        positionValid,
        positionSlotLabelFa: `موقعیت: موج ${posChar}`,
        frequencyPct,
        frequencyRank,
        expectedReplacementPattern: verts.length === 4 ? 'ZIGZAG' : expectedReplacementPattern,
        namingValid: false,
        namingPatternKind: verts.length === 4 ? 'ZIGZAG_ABC' : namingPatternKind,
        subwaveSignature: options?.internalSubwaves?.join('-') || '3-3-3-?',
        subwaveStructureValid: false,
        is5WaveABCDE: false,
        is33333Subwave: false,
        trendlinesConverge: false,
        trendlinesDiverge: false,
        isContracting: false,
        isExpanding: false,
        isInvalidTriangle: isInvalidMotiveSlot || verts.length < 5,
        invalidTriangleReasonFa: isInvalidMotiveSlot
          ? `مثلث در موج ${posChar} (اصلی) مجاز نیست؛ فقط در امواج اصلاحی ۲، ۴ یا B مجاز است.`
          : 'ساختار ۵ ضلعی A-B-C-D-E با ساختار درونی ۳-۳-۳-۳-۳ تکمیل نشده است.',
        tradabilityStatus: 'NOT_TRADABLE',
        tradabilityLabelFa: 'غیرمعامله‌پذیر (ساختار ناقص بدون پایان E)',
        isTradable: false,
        continuationLabelFa: 'در انتظار تکمیل اضلاع D و E',
        continuationVerdict: 'PENDING',
        nextExpectedWave: 'PENDING',
        nextExpectedWaveLabelFa,
        isCounterTrendAligned: true,
        idealRetracement50: false,
        idealCompletionBeforeBox3: false,
        timingZone: 'BEFORE_BOX_3',
        timingSpanRatio: 0,
        tradingApproachFa: 'صبر تا تکمیل موج E و شکست خط روند',
        endingTriangle,
        upperTrendlineTouches: options?.trendlineUpperTouches ?? 1,
        lowerTrendlineTouches: options?.trendlineLowerTouches ?? 1,
        trendlineStrengthStatus: 'WEAK',
        confidence: 0.45,
        warnings,
        notes: ['حداقل ۵ ضلع (A-B-C-D-E) برای تشخیص مثلث لازم است؛ ساختار سه‌موجی زیگزاگ محسوب می‌شود.']
      };
    }

    const legA = Math.abs(verts[1].price - verts[0].price);
    const legB = Math.abs(verts[2].price - verts[1].price);
    const legC = Math.abs(verts[3].price - verts[2].price);
    const legD = Math.abs(verts[4].price - verts[3].price);

    // Table 8 & Session 14.5: Subwave counts across legs A..E (3-3-3-3-3 mandatory for Triangle)
    const configuredSubwaves =
      options?.internalSubwaves && options.internalSubwaves.length === 5
        ? options.internalSubwaves
        : scenario.metadata?.internalSubwaves && scenario.metadata.internalSubwaves.length === 5
        ? scenario.metadata.internalSubwaves
        : undefined;
    const subwaveCounts: number[] =
      configuredSubwaves
        ? [...configuredSubwaves]
        : Array.from({ length: Math.min(5, verts.length - 1) }, (_, li) =>
            resolveVertexSubwave(verts[li + 1], candles, verts[li].candleIndex, verts[li + 1].candleIndex, 3)
          );
    const subwaveSignature = subwaveCounts.join('-');
    const all3Subwaves = subwaveCounts.length >= 4 && subwaveCounts.every(c => c === 3);
    const all5Subwaves = subwaveCounts.length >= 4 && subwaveCounts.every(c => c === 5);
    const isMixedSubwaves = subwaveCounts.length >= 4 && !all3Subwaves && !all5Subwaves;
    const subwaveStructureValid = all3Subwaves && subwaveCounts.length === 5;

    let subwaveMismatchWarningFa: string | undefined;
    if (all5Subwaves) {
      subwaveMismatchWarningFa = 'جدول ۸ / ۱۴.۵: هر ۵ ضلع ساختار ۵زیرموجی دارند؛ این الگو قطر (Diagonal) یا ایمپالس است نه مثلث (۳-۳-۳-۳-۳).';
      warnings.push(subwaveMismatchWarningFa);
    } else if (isMixedSubwaves) {
      subwaveMismatchWarningFa = `ساختار درونی مختلط (${subwaveSignature}) برای مثلث نامعتبر است؛ تمام اضلاع مثلث باید سه‌موجی (۳-۳-۳-۳-۳) باشند.`;
      warnings.push(subwaveMismatchWarningFa);
    }

    // جدول ۸ (۸.۹ و ۸.۱۰) + جلسه ۱۴/۱۵: بررسی مستطیل (موازی)، صعودی/نزولی، محدود/نامحدود و خطوط روند مختلط
    const topA = verts[1].price;
    const topC = verts[3].price;
    const botB = verts[2].price;
    const botD = verts[4].price;
    const upperA = Math.max(topA, botB);
    const upperC = Math.max(topC, botD);
    const lowerB = Math.min(topA, botB);
    const lowerD = Math.min(topC, botD);

    const triangleHeight = Math.max(0.01, upperA - lowerB);
    const upperFlat = Math.abs(upperC - upperA) / triangleHeight <= 0.08;
    const lowerFlat = Math.abs(lowerD - lowerB) / triangleHeight <= 0.08;
    const upperFalling = upperC < upperA && !upperFlat;
    const upperRising = upperC > upperA && !upperFlat;
    const lowerRising = lowerD > lowerB && !lowerFlat;
    const lowerFalling = lowerD < lowerB && !lowerFlat;

    const directionalVariant: TriangleAnalysisReport['directionalVariant'] =
      upperFlat && lowerRising
        ? 'ASCENDING'
        : lowerFlat && upperFalling
        ? 'DESCENDING'
        : 'SYMMETRIC';

    const isParallelRectangle =
      (upperFlat && lowerFlat) ||
      (legA > 0 &&
        legB > 0 &&
        Math.abs(legC - legA) / legA <= 0.06 &&
        Math.abs(legD - legB) / legB <= 0.06 &&
        directionalVariant === 'SYMMETRIC');

    const isConvergingSides =
      (upperFalling && (lowerRising || lowerFlat)) ||
      (upperFlat && lowerRising);
    const isDivergingSides =
      (upperRising && (lowerFalling || lowerFlat)) ||
      (upperFlat && lowerFalling);

    const isMixedTrendlines =
      !isParallelRectangle && !isConvergingSides && !isDivergingSides;
    const isRareWaveATriangle = posChar === 'A' || cleanPos === 'A' || Boolean(options?.waveAIsTriangle);
    const isRareWaveBTriangle = Boolean(options?.waveBIsTriangle);

    const scopeEval = PatternEngines.evaluateTriangleScope({
      waveAIsTriangle: isRareWaveATriangle || subwaveCounts[0] === 5,
      waveBIsTriangle: isRareWaveBTriangle
    });
    const scopeVariant: TriangleAnalysisReport['scopeVariant'] = scopeEval.scope;
    const unlimitedSourceWave = scopeEval.unlimitedSourceWave;

    const legNaming = PatternEngines.classifyTriangleByLargestWave({
      legA,
      legB,
      legC,
      legD
    });
    const dominantWaveName = legNaming.classification;
    const dominantWaveLabelFa = legNaming.labelFa;

    const legE = verts[5] ? Math.abs(verts[5].price - verts[4].price) : legD * 0.7;

    const gapAB = Math.max(0.01, upperA - lowerB);
    const gapCD = Math.max(0.01, upperC - lowerD);
    const upperDx = Math.max(1, verts[3].candleIndex - verts[1].candleIndex);
    const lowerDx = Math.max(1, verts[4].candleIndex - verts[2].candleIndex);
    const upperSlope = (upperC - upperA) / upperDx;
    const lowerSlope = (lowerD - lowerB) / lowerDx;

    const trendlinesConverge =
      !isParallelRectangle &&
      !isMixedTrendlines &&
      (isConvergingSides || (gapCD < gapAB * 0.94 && upperSlope < lowerSlope));
    const trendlinesDiverge =
      !isParallelRectangle &&
      !isMixedTrendlines &&
      !trendlinesConverge &&
      (isDivergingSides || (gapCD > gapAB * 1.06 && upperSlope > lowerSlope));

    const isContracting =
      !isParallelRectangle &&
      !isMixedTrendlines &&
      (trendlinesConverge || (legC < legA && (scenario.patternType === 'TRIANGLE_CONVERGING' || legE <= legC)));
    const isExpanding =
      !isParallelRectangle &&
      !isMixedTrendlines &&
      !isContracting &&
      (trendlinesDiverge || (legC > legA && (scenario.patternType === 'TRIANGLE_EXPANDING' || legE >= legC)));
    const triangleType: TriangleAnalysisReport['triangleType'] = isExpanding
      ? 'EXPANDING'
      : isContracting
      ? 'CONTRACTING'
      : 'INVALID';

    const isInvalidTriangle = isInvalidMotiveSlot || !subwaveStructureValid;
    const invalidTriangleReasonFa = isInvalidMotiveSlot
      ? `مثلث در موج ${posChar} (اصلی ۱، ۳ یا ۵) نامعتبر است؛ مثلث فقط در امواج اصلاحی ۲، ۴ یا B تشکیل می‌شود.`
      : !subwaveStructureValid
      ? `ساختار درونی ${subwaveSignature} است و با الگوی الزامی ۳-۳-۳-۳-۳ مثلث مطابقت ندارد.`
      : undefined;

    // Counter-trend alignment check (Session 14.12 & 15.1)
    const netDrift = Math.abs(verts[verts.length - 1].price - verts[0].price);
    const isCounterTrendAligned =
      positionValid && netDrift <= Math.max(0.01, Math.max(legA, legB) * 1.15);

    const mainTrendDir: WaveDirection = options?.mainTrendDirection ?? scenario.direction;
    const upperMidSlope = upperC - upperA;
    const lowerMidSlope = lowerD - lowerB;
    const netSlopeSign = upperMidSlope + lowerMidSlope;
    const counterTrendSlopeClass: TriangleAnalysisReport['counterTrendSlopeClass'] =
      netSlopeSign < -triangleHeight * 0.05
        ? 'DESCENDING'
        : netSlopeSign > triangleHeight * 0.05
        ? 'ASCENDING'
        : 'SYMMETRIC';

    const counterTrendVerdict: TriangleAnalysisReport['counterTrendVerdict'] = !positionValid
      ? 'INVALID_POSITION'
      : (mainTrendDir === 'BULLISH' && counterTrendSlopeClass === 'ASCENDING') ||
        (mainTrendDir === 'BEARISH' && counterTrendSlopeClass === 'DESCENDING')
      ? 'RARE_ENDING_TRIANGLE'
      : 'VALID';

    if (counterTrendVerdict === 'RARE_ENDING_TRIANGLE') {
      warnings.push(
        `جلسه ۱۴.۱۲: مثلث در روند ${mainTrendDir === 'BULLISH' ? 'صعودی' : 'نزولی'} شیب هم‌جهت دارد (نادر — مثلث پایانی).`
      );
    }

    if (isParallelRectangle) {
      warnings.push('جدول ۸ (۸.۹) / ۱۴.۲: خطوط روند تقریباً موازی هستند؛ الگوی مستطیل است و مثلث محسوب نمی‌شود.');
    }
    if (isMixedTrendlines) {
      warnings.push('جدول ۸ (۸.۱۰): خطوط روند مختلط هستند (یک ضلع همگرا و ضلع مقابل واگرا)؛ مثلث نامعتبر است.');
    }
    if (isRareWaveATriangle || scopeVariant === 'UNLIMITED') {
      warnings.push('جدول ۸ (۸.۱۷–۸.۱۸) / جلسه ۱۵.۹: مثلث نامحدود (موج A به صورت مثلث یا جایگاه موج A) بسیار نادر است.');
    }
    if (triangleType === 'EXPANDING') {
      warnings.push('مثلث واگرا / گستشی (Expanding) نایاب‌تر از مثلث مانع است؛ شمارش را بادقت کنترل کنید.');
    }
    if (!isCounterTrendAligned) {
      warnings.push('هشدار جلسه ۱۵.۱: مثلث هم‌جهت با روند اصلی (به جای اصلاحی) احتمالاً الگوی قطر است.');
    }

    const dirSuffix =
      directionalVariant === 'ASCENDING'
        ? ' — صعودی (Ascending: سقف افقی و کف‌های بالاتر)'
        : directionalVariant === 'DESCENDING'
        ? ' — نزولی (Descending: کف افقی و سقف‌های پایین‌تر)'
        : '';

    const triangleTypeLabelFa = isParallelRectangle
      ? 'مستطیل / خطوط موازی (مثلث نیست — جدول ۸.۹)'
      : isMixedTrendlines
      ? 'خطوط روند مختلط — مثلث نامعتبر (جدول ۸.۱۰)'
      : triangleType === 'EXPANDING'
      ? `مثلث واگرا / گسترشی (Expanding)${dirSuffix}`
      : triangleType === 'CONTRACTING'
      ? `مثلث مانع / همگرا (Contracting — رایج)${dirSuffix}`
      : 'هندسه مثلث نیازمند بازبینی خطوط روند';

    const retraceRatios = [legB / Math.max(0.01, legA), legC / Math.max(0.01, legB), legD / Math.max(0.01, legC)];
    const retraceRatiosPct = retraceRatios.map(r => Math.round(r * 1000) / 10);
    const retrace50Eval = PatternEngines.evaluateTriangle50Retracement(retraceRatiosPct, 48);
    const idealRetracement50 = retrace50Eval.status === 'IDEAL';
    const allUnder50 = retrace50Eval.status === 'WEAK';

    if (allUnder50) {
      warnings.push('جدول ۸ (۸.۱۴): همه اضلاع مثلث کمتر از ۵۰٪ اصلاح داشته‌اند؛ مثلث بسیار ضعیف است.');
    } else if (!idealRetracement50) {
      warnings.push('جدول ۸ (۸.۱۵): برخی اضلاع مثلث کمتر از ۵۰٪ بازگشت داشته‌اند (غیرایده‌آل).');
    }

    // Table 8 & Session 15.7: Ideal completion before 3rd box (< 2/3 = 0.667, inside box 3 = 0.667..0.85, after = > 0.85)
    const lastVertIdx = verts[verts.length - 1].candleIndex;
    const computedTimingRatio =
      candles.length > 0
        ? Math.round(((lastVertIdx - verts[0].candleIndex) / Math.max(1, candles.length - verts[0].candleIndex)) * 100) / 100
        : 0.55;
    const timingSpanRatio = options?.timingSpanRatio ?? computedTimingRatio;
    const boxTimingEval = PatternEngines.evaluateTriangleBoxTiming(timingSpanRatio);
    const timingZone = boxTimingEval.timingZone;
    const timingQualityStatus = boxTimingEval.qualityStatus;
    const idealCompletionBeforeBox3 = timingZone === 'BEFORE_BOX_3';
    if (timingZone === 'AFTER_BOX_3') {
      warnings.push('جدول ۸ / ۱۵.۷: مثلث پس از باکس سوم (نسبت زمانی > ۸۵٪) تکمیل شده است (غیرایده‌آل — احتمال ضعف پرتاب).');
    }

    const lastClose = candles.length > 0 ? candles[candles.length - 1].close : verts[verts.length - 1].price;
    const upperBound = Math.max(verts[1].price, verts[3].price);
    const lowerBound = Math.min(verts[1].price, verts[3].price);
    const inferredBrokeOut =
      scenario.direction === 'BULLISH' ? lastClose > upperBound : lastClose < lowerBound;
    const brokeOut = options?.breakoutConfirmed ?? inferredBrokeOut;

    // Session 14.14 & 15.12: Trendline touches (visual aid; 3+ valid / 2 moderate / 1 weak / 0 invalid)
    const computeLineTouches = (pts: Array<{ x: number; y: number }>, lineA: { x: number; y: number }, lineB: { x: number; y: number }) => {
      const dx = lineB.x - lineA.x;
      if (Math.abs(dx) < 1e-6) return 2;
      let count = 0;
      for (const p of pts) {
        const expected = lineA.y + ((lineB.y - lineA.y) * (p.x - lineA.x)) / dx;
        if (Math.abs(p.y - expected) <= triangleHeight * 0.08) count++;
      }
      return Math.max(2, count);
    };
    const upperPts = verts.filter((_, i) => i % 2 === 1).map(v => ({ x: v.candleIndex, y: v.price }));
    const lowerPts = verts.filter((_, i) => i > 0 && i % 2 === 0).map(v => ({ x: v.candleIndex, y: v.price }));
    const upperTrendlineTouches =
      options?.trendlineUpperTouches ??
      (upperPts.length >= 2 ? computeLineTouches(upperPts, upperPts[0], upperPts[1]) : upperPts.length);
    const lowerTrendlineTouches =
      options?.trendlineLowerTouches ??
      (lowerPts.length >= 2 ? computeLineTouches(lowerPts, lowerPts[0], lowerPts[1]) : lowerPts.length);
    const minTouches = Math.min(upperTrendlineTouches, lowerTrendlineTouches);
    const trendlineStrengthStatus: TriangleAnalysisReport['trendlineStrengthStatus'] =
      minTouches <= 0 ? 'INVALID' : minTouches === 1 ? 'WEAK' : 'VALID';
    const trendlineCredibilityTier = PatternEngines.evaluateTriangleTrendlineCredibility(minTouches).credibilityTier;

    const rarityEval = PatternEngines.evaluateTriangleRarity({
      triangleType,
      isUnlimited: scopeVariant === 'UNLIMITED',
      waveAIsTriangle: isRareWaveATriangle
    });

    // Session 14.1: Tradability evaluation
    const isMarketEndCtx =
      options?.isMarketEnd ?? (candles.length > 0 && lastVertIdx >= candles.length - 4);
    const clear5Waves =
      (options?.hasClearStructure ?? (triangleType !== 'INVALID' && subwaveStructureValid && !all5Subwaves)) &&
      verts.length >= 5;
    const definedEnd = options?.hasDefinedEnd ?? verts.length >= 6;
    const tradabilityEval = PatternEngines.evaluateTriangleTradability({
      hasClear5Waves: clear5Waves,
      hasDefinedEnd: definedEnd,
      isMarketEnd: isMarketEndCtx,
      breakoutConfirmed: brokeOut
    });

    // Session 14.7: Market Indecision assessment
    const indecisionEval = PatternEngines.evaluateTriangleMarketIndecision({
      marketState: options?.marketState ?? (triangleType !== 'INVALID' ? 'INDECISIVE' : 'CONFIDENT_TREND'),
      subwaves: subwaveCounts,
      diagonalPossible: options?.diagonalPossible ?? all5Subwaves
    });

    // Session 14.9 & 14.10: Continuation & Wave Exit
    const contEval = PatternEngines.evaluateTriangleContinuationAndExit({
      mainTrend: mainTrendDir,
      breakoutDirection:
        options?.breakoutDirection ?? (brokeOut ? 'WITH_TREND' : 'NONE'),
      correctiveSlot: posChar === '2' || posChar === '4' || posChar === 'B' ? posChar : '4',
      isEComplete: definedEnd
    });

    // Session 15.8: Trade Entry Risk Evaluation (Before vs After Trendline Breakout)
    const entryEval = PatternEngines.evaluateTriangleTradingEntry({
      entryStyle:
        options?.entryStyle ?? (brokeOut ? 'AFTER_BREAKOUT_PULLBACK' : 'AT_E_BEFORE_BREAKOUT'),
      beforeBox3: idealCompletionBeforeBox3
    });

    // Session 15.14: Wave 5 Ending Triangle check
    const wave5Eval = options?.wave5Structure
      ? PatternEngines.evaluateWave5EndingTriangle(options.wave5Structure)
      : endingTriangle
      ? PatternEngines.evaluateWave5EndingTriangle('TRIANGLE')
      : undefined;

    const tradingApproachFa = endingTriangle
      ? 'مثلث پایانی (موج ۵): با تکمیل E آماده سیو سود فوری و خروج باشید (جدول ۱۰.۱۱ / ۱۱.۱۰).'
      : entryEval.recommendationFa;

    const continuationLabelFa = contEval.continuationLabelFa;

    notes.push(`فراوانی موقعیت در موج ${posChar}: ${frequencyPct} | دامنه: ${scopeVariant === 'UNLIMITED' ? 'نامحدود (Unlimited)' : 'محدود (Limited)'} | نام‌گذاری غالباً: ${dominantWaveName}`);
    notes.push(
      idealRetracement50
        ? 'قاعده بازگشت ۵۰٪ در اضلاع مثلث برقرار است (مثلث ایده‌آل).'
        : allUnder50
        ? 'تمام اضلاع کمتر از ۵۰٪ بازگشت داشته‌اند (ضعیف).'
        : 'برخی اضلاع کمتر از ۵۰٪ بازگشت داشته‌اند (مثلث غیرایده‌آل).'
    );

    const detected =
      triangleType !== 'INVALID' &&
      !isParallelRectangle &&
      !isMixedTrendlines &&
      !all5Subwaves &&
      !isMixedSubwaves;

    const confidence =
      (positionValid ? 0.8 : 0.35) -
      (isParallelRectangle || isMixedTrendlines ? 0.25 : 0) -
      (!subwaveStructureValid ? 0.22 : 0) -
      (triangleType === 'EXPANDING' ? 0.1 : 0) -
      (allUnder50 ? 0.12 : idealRetracement50 ? 0 : 0.06) -
      (brokeOut ? 0 : 0.08);

    return {
      detected,
      triangleType,
      triangleTypeLabelFa,
      directionalVariant,
      scopeVariant,
      unlimitedSourceWave,
      rarityTier: rarityEval.rarity,
      rarityLabelFa: rarityEval.labelFa,
      dominantWaveName,
      dominantWaveLabelFa,
      positionValid,
      positionSlotLabelFa: `موج ${posChar} (${positionValid ? 'اصلاحی مجاز' : endingTriangle ? 'پایانی' : 'نامعتبر'})`,
      frequencyPct,
      frequencyRank,
      expectedReplacementPattern: all5Subwaves ? 'ENDING_DIAGONAL' : expectedReplacementPattern,
      namingValid,
      namingPatternKind,
      subwaveSignature,
      subwaveStructureValid,
      tradabilityStatus: tradabilityEval.status,
      tradabilityLabelFa: tradabilityEval.labelFa,
      isTradable: tradabilityEval.isTradable,
      continuationLabelFa,
      continuationVerdict: contEval.continuationVerdict,
      nextExpectedWave: contEval.nextExpectedWave,
      nextExpectedWaveLabelFa: contEval.nextExpectedWaveLabelFa,
      isCounterTrendAligned,
      counterTrendSlopeClass,
      counterTrendVerdict,
      idealRetracement50,
      retracement50Status: retrace50Eval.status,
      retraceRatiosPct,
      idealCompletionBeforeBox3,
      timingZone,
      timingQualityStatus,
      timingSpanRatio,
      subwaveCounts,
      subwaveMismatchWarningFa,
      tradingApproachFa,
      tradingEntryRisk: entryEval.riskLevel,
      tradingEntryLabelFa: entryEval.labelFa,
      endingTriangle,
      endingTriangleVerdict: wave5Eval?.verdict,
      isParallelRectangle,
      isMixedTrendlines,
      isRareWaveATriangle,
      upperTrendlineTouches,
      lowerTrendlineTouches,
      trendlineStrengthStatus,
      trendlineCredibilityTier,
      is5WaveABCDE: isABCDE,
      is33333Subwave: subwaveStructureValid,
      trendlinesConverge: triangleType === 'CONTRACTING' ? true : trendlinesConverge,
      trendlinesDiverge: triangleType === 'EXPANDING' ? true : trendlinesDiverge,
      isContracting: triangleType === 'CONTRACTING',
      isExpanding: triangleType === 'EXPANDING',
      isInvalidTriangle,
      invalidTriangleReasonFa,
      indecisionAssessmentFa: indecisionEval.reasonFa,
      confidence: Math.max(0.15, Math.min(0.95, confidence)),
      warnings,
      notes
    };
  }

  /**
   * Session 14 (§2.1, T-14.1..T-14.3):
   * Triangle Tradability Evaluator:
   * - Clear 5 waves + defined E -> TRADABLE
   * - Ambiguous / undefined E -> NOT_TRADABLE
   * - Market end without breakout -> WITH_CAUTION (may expand)
   */
  public static evaluateTriangleTradability(params: {
    hasClear5Waves: boolean;
    hasDefinedEnd: boolean;
    isMarketEnd?: boolean;
    breakoutConfirmed?: boolean;
  }): {
    status: 'TRADABLE' | 'NOT_TRADABLE' | 'WITH_CAUTION';
    isTradable: boolean;
    labelFa: string;
  } {
    const { hasClear5Waves, hasDefinedEnd, isMarketEnd = false, breakoutConfirmed = false } = params;
    if (!hasClear5Waves || !hasDefinedEnd) {
      return {
        status: 'NOT_TRADABLE',
        isTradable: false,
        labelFa: 'غیرمعامله‌پذیر (مثلث مبهم یا بدون پایان مشخص موج E)'
      };
    }
    if (isMarketEnd && !breakoutConfirmed) {
      return {
        status: 'WITH_CAUTION',
        isTradable: true,
        labelFa: 'معامله با احتیاط در انتهای بازار (احتمال گسترش موج E تا شکست خط روند)'
      };
    }
    return {
      status: 'TRADABLE',
      isTradable: true,
      labelFa: 'معامله‌پذیر (ساختار واضح ۵موجی A-B-C-D-E و پایان مشخص)'
    };
  }

  /**
   * Session 14 (§2.4, §2.5, §2.6, T-14.11..T-14.19):
   * Structure & Naming Disambiguator:
   * - A-B-C-D-E + [3,3,3,3,3] -> TRIANGLE
   * - 1-2-3-4-5 + [5,3,5,3,5] or [3,3,3,3,3] -> DIAGONAL / IMPULSE
   * - A-B-C (3 waves) -> ZIGZAG
   * - A-B-C-D-E labeled as 1-2-3-4-5 or mixed subwaves -> INVALID / MISLABELED
   */
  public static classifyTriangleStructureAndNaming(params: {
    labels: string[];
    subwaves?: number[];
    declaredAsTriangle?: boolean;
  }): {
    classification: 'TRIANGLE' | 'DIAGONAL' | 'ZIGZAG' | 'INVALID';
    isValid: boolean;
    namingValid: boolean;
    subwaveStructureValid: boolean;
    reasonFa: string;
  } {
    const norm = params.labels
      .map(l => l.replace(/[()VW\s]/g, '').toUpperCase())
      .filter(l => l !== '0');
    const sig = norm.join('-');
    const subs = params.subwaves;
    const all3 = subs ? subs.length === 5 && subs.every(s => s === 3) : true;
    const all5 = subs ? subs.length === 5 && subs.every(s => s === 5) : false;

    if (sig === 'A-B-C') {
      return {
        classification: 'ZIGZAG',
        isValid: !params.declaredAsTriangle,
        namingValid: false,
        subwaveStructureValid: false,
        reasonFa: 'ساختار ۳ موجی A-B-C یک زیگزاگ است، نه مثلث ۵موجی A-B-C-D-E.'
      };
    }

    if (sig === '1-2-3-4-5') {
      if (params.declaredAsTriangle) {
        return {
          classification: 'INVALID',
          isValid: false,
          namingValid: false,
          subwaveStructureValid: all3,
          reasonFa: 'خطا: نام‌گذاری مثلث باید A-B-C-D-E باشد؛ استفاده از ۱-۲-۳-۴-۵ مخصوص قطر است.'
        };
      }
      return {
        classification: 'DIAGONAL',
        isValid: true,
        namingValid: true,
        subwaveStructureValid: all3 || all5,
        reasonFa: 'ساختار ۱-۲-۳-۴-۵ مربوط به الگوی قطر / ایمپالس است، نه مثلث.'
      };
    }

    if (sig === 'A-B-C-D-E') {
      if (all5) {
        return {
          classification: 'DIAGONAL',
          isValid: false,
          namingValid: true,
          subwaveStructureValid: false,
          reasonFa: 'ساختار ۵زیرموجی (۵-۵-۵-۵-۵) الگوی قطر است، نه مثلث (۳-۳-۳-۳-۳).'
        };
      }
      if (!all3) {
        return {
          classification: 'INVALID',
          isValid: false,
          namingValid: true,
          subwaveStructureValid: false,
          reasonFa: `ساختار درونی مختلط (${subs?.join('-')}) برای مثلث نامعتبر است؛ هر ۵ ضلع باید سه‌موجی (۳-۳-۳-۳-۳) باشند.`
        };
      }
      return {
        classification: 'TRIANGLE',
        isValid: true,
        namingValid: true,
        subwaveStructureValid: true,
        reasonFa: 'ساختار A-B-C-D-E با زیرموج‌های ۳-۳-۳-۳-۳: الگوی مثلث معتبر.'
      };
    }

    return {
      classification: 'INVALID',
      isValid: false,
      namingValid: false,
      subwaveStructureValid: false,
      reasonFa: `نام‌گذاری «${sig}» با ساختار استاندارد A-B-C-D-E مثلث منطبق نیست.`
    };
  }

  /**
   * Session 14 (§2.7, T-14.20..T-14.22):
   * Market Indecision Psychology Evaluator:
   * - Confident direct trend -> NOT_TRIANGLE
   * - Indecisive market + 3-3-3-3-3 -> DEFINITIVE_TRIANGLE
   * - Indecisive market + diagonalPossible -> BOTH_TRIANGLE_AND_DIAGONAL
   */
  public static evaluateTriangleMarketIndecision(params: {
    marketState: 'CONFIDENT_TREND' | 'INDECISIVE';
    subwaves?: number[];
    diagonalPossible?: boolean;
  }): {
    verdict: 'NOT_TRIANGLE' | 'DEFINITIVE_TRIANGLE' | 'BOTH_TRIANGLE_AND_DIAGONAL';
    possiblePatterns: Array<'TRIANGLE' | 'DIAGONAL' | 'DIRECT_TREND'>;
    reasonFa: string;
  } {
    const all3 = params.subwaves ? params.subwaves.length === 5 && params.subwaves.every(s => s === 3) : false;
    if (params.marketState === 'CONFIDENT_TREND') {
      return {
        verdict: 'NOT_TRIANGLE',
        possiblePatterns: ['DIRECT_TREND'],
        reasonFa: 'بازار در روند مطمئن و مستقیم است؛ مثلث محصول دودلی بازار است و در این حالت تشکیل نمی‌شود.'
      };
    }
    if (params.diagonalPossible && !all3) {
      return {
        verdict: 'BOTH_TRIANGLE_AND_DIAGONAL',
        possiblePatterns: ['TRIANGLE', 'DIAGONAL'],
        reasonFa: 'در فضای دودلی بازار پیش از تکمیل زیرساختار، هر دو سناریوی مثلث و قطر باید در پیش‌بینی لحاظ شوند.'
      };
    }
    if (all3) {
      return {
        verdict: 'DEFINITIVE_TRIANGLE',
        possiblePatterns: params.diagonalPossible ? ['TRIANGLE', 'DIAGONAL'] : ['TRIANGLE'],
        reasonFa: 'دودلی بازار همراه با ساختار درونی ۳-۳-۳-۳-۳: الگوی مثلث قطعی تشخیص داده شد.'
      };
    }
    return {
      verdict: 'BOTH_TRIANGLE_AND_DIAGONAL',
      possiblePatterns: ['TRIANGLE', 'DIAGONAL'],
      reasonFa: 'دودلی بازار فعال است؛ با تایید ساختار ۳-۳-۳-۳-۳ سناریوی مثلث تقویت می‌شود.'
    };
  }

  /**
   * Session 14 (§2.9 & §2.10, T-14.26..T-14.31):
   * Continuation Pattern & Wave-E Exit = End of Corrective Wave.
   */
  public static evaluateTriangleContinuationAndExit(params: {
    mainTrend: WaveDirection;
    breakoutDirection?: 'WITH_TREND' | 'COUNTER_TREND' | 'NONE';
    correctiveSlot: '2' | '4' | 'B';
    isEComplete?: boolean;
  }): {
    continuationVerdict: 'CONTINUATION_BULLISH' | 'CONTINUATION_BEARISH' | 'RARE_TERMINAL_BREAKOUT' | 'PENDING';
    continuationLabelFa: string;
    nextExpectedWave: 'WAVE_5' | 'WAVE_C' | 'WAVE_3' | 'PENDING';
    nextExpectedWaveLabelFa: string;
    isRare: boolean;
  } {
    const { mainTrend, breakoutDirection = 'WITH_TREND', correctiveSlot, isEComplete = true } = params;
    const nextExpectedWave: 'WAVE_5' | 'WAVE_C' | 'WAVE_3' | 'PENDING' = !isEComplete
      ? 'PENDING'
      : correctiveSlot === '4'
      ? 'WAVE_5'
      : correctiveSlot === 'B'
      ? 'WAVE_C'
      : 'WAVE_3';

    const nextExpectedWaveLabelFa =
      nextExpectedWave === 'WAVE_5'
        ? 'پایان مثلث موج ۴ (E) = پایان موج اصلاحی ← شروع موج ۵'
        : nextExpectedWave === 'WAVE_C'
        ? 'پایان مثلث موج B (E) = پایان موج اصلاحی ← شروع موج C'
        : nextExpectedWave === 'WAVE_3'
        ? 'پایان مثلث موج ۲ (E) = پایان موج اصلاحی ← شروع موج ۳'
        : 'در انتظار تکمیل موج E';

    if (breakoutDirection === 'COUNTER_TREND') {
      return {
        continuationVerdict: 'RARE_TERMINAL_BREAKOUT',
        continuationLabelFa: 'شکست خلاف روند اصلی (نادر — مثلث پایانی)',
        nextExpectedWave,
        nextExpectedWaveLabelFa,
        isRare: true
      };
    }

    if (breakoutDirection === 'NONE') {
      return {
        continuationVerdict: 'PENDING',
        continuationLabelFa:
          mainTrend === 'BULLISH'
            ? 'الگوی ادامه‌دهنده صعودی (در انتظار شکست رو به بالا)'
            : 'الگوی ادامه‌دهنده نزولی (در انتظار شکست رو به پایین)',
        nextExpectedWave,
        nextExpectedWaveLabelFa,
        isRare: false
      };
    }

    return {
      continuationVerdict: mainTrend === 'BULLISH' ? 'CONTINUATION_BULLISH' : 'CONTINUATION_BEARISH',
      continuationLabelFa:
        mainTrend === 'BULLISH'
          ? 'الگوی ادامه‌دهنده صعودی: پس از شکست رو به بالا، صعود ادامه می‌یابد'
          : 'الگوی ادامه‌دهنده نزولی: پس از شکست رو به پایین، نزول ادامه می‌یابد',
      nextExpectedWave,
      nextExpectedWaveLabelFa,
      isRare: false
    };
  }

  /**
   * Session 14 (§2.12, T-14.35..T-14.37):
   * Counter-Trend Alignment:
   * - Bullish main trend + Descending triangle -> VALID
   * - Bullish main trend + Ascending triangle -> RARE (ending triangle)
   * - Bearish main trend + Ascending triangle -> VALID
   */
  public static evaluateTriangleCounterTrend(params: {
    mainTrend: WaveDirection;
    triangleSlope: 'ASCENDING' | 'DESCENDING' | 'SYMMETRIC';
  }): {
    isValid: boolean;
    isRare: boolean;
    verdict: 'VALID' | 'RARE_ENDING_TRIANGLE';
    reasonFa: string;
  } {
    const { mainTrend, triangleSlope } = params;
    if (
      (mainTrend === 'BULLISH' && triangleSlope === 'DESCENDING') ||
      (mainTrend === 'BEARISH' && triangleSlope === 'ASCENDING') ||
      triangleSlope === 'SYMMETRIC'
    ) {
      return {
        isValid: true,
        isRare: false,
        verdict: 'VALID',
        reasonFa: `مثلث با شیب ${triangleSlope === 'DESCENDING' ? 'نزولی' : triangleSlope === 'ASCENDING' ? 'صعودی' : 'متقارن'} خلاف جهت روند ${mainTrend === 'BULLISH' ? 'صعودی' : 'نزولی'} است و صحیح می‌باشد.`
      };
    }
    return {
      isValid: true,
      isRare: true,
      verdict: 'RARE_ENDING_TRIANGLE',
      reasonFa: 'مثلث هم‌جهت با روند اصلی (مثلاً مثلث صعودی در روند صعودی) نادر است و احتمال مثلث پایانی دارد.'
    };
  }

  /**
   * Session 14 (§2.13, T-14.38..T-14.40):
   * Practical Case Study — Zob Ahan (ذوب):
   * - Wave 4 Contracting or Expanding Triangle (A-B-C-D-E, 3-3-3-3-3) -> VALID (leads into Wave 5)
   * - Wave 5 Triangle -> INVALID (must be Ending Diagonal)
   */
  public static evaluateZobPracticalTriangle(params: {
    waveSlot: '2' | '4' | 'B' | '5' | '1' | '3';
    triangleType: 'CONTRACTING' | 'EXPANDING';
    subwaves?: number[];
    breakoutPullbackConfirmed?: boolean;
  }): {
    isValid: boolean;
    nextWave: '5' | '3' | 'C' | 'NONE';
    recommendedSetupFa: string;
    errorPatternSuggestion?: 'ENDING_DIAGONAL' | 'IDEAL_CYCLE';
    reasonFa: string;
  } {
    const { waveSlot, triangleType, subwaves = [3, 3, 3, 3, 3], breakoutPullbackConfirmed = false } = params;
    if (waveSlot === '5') {
      return {
        isValid: false,
        nextWave: 'NONE',
        recommendedSetupFa: 'خطا: در موج ۵ باید الگوی قطر پایانی (Ending Diagonal) بررسی شود',
        errorPatternSuggestion: 'ENDING_DIAGONAL',
        reasonFa: 'در مثال ذوب مثلث در موج ۵ مجاز نیست؛ ساختار موج ۵ باید قطر پایانی باشد.'
      };
    }
    if (waveSlot === '1' || waveSlot === '3') {
      return {
        isValid: false,
        nextWave: 'NONE',
        recommendedSetupFa: 'خطا: مثلث در موج ۱ یا ۳ مجاز نیست',
        errorPatternSuggestion: 'IDEAL_CYCLE',
        reasonFa: `مثلث در موج ${waveSlot} مجاز نیست.`
      };
    }
    const all3 = subwaves.length === 5 && subwaves.every(s => s === 3);
    if (!all3) {
      return {
        isValid: false,
        nextWave: 'NONE',
        recommendedSetupFa: 'خطا: ساختار درونی اضلاع مثلث باید ۳-۳-۳-۳-۳ باشد',
        errorPatternSuggestion: 'ENDING_DIAGONAL',
        reasonFa: 'ساختار درونی اضلاع مثلث ذوب با الگوی ۳-۳-۳-۳-۳ تطابق ندارد.'
      };
    }
    const nextWave = waveSlot === '4' ? '5' : waveSlot === 'B' ? 'C' : '3';
    return {
      isValid: true,
      nextWave,
      recommendedSetupFa: breakoutPullbackConfirmed
        ? `ستاپ ذوب تایید شد: شکست خط روند بالا + پولبک ← شروع موج ${nextWave} شتابدار`
        : `در انتظار شکست خط روند بالا و پولبک برای ورود موج ${nextWave}`,
      reasonFa: `مثلث ${triangleType === 'EXPANDING' ? 'گستشی' : 'مانع'} در موج ${waveSlot} ذوب معتبر است و پایان E آغازگر موج ${nextWave} خواهد بود.`
    };
  }

  /**
   * Session 14 (§2.14, T-14.41..T-14.43):
   * Triangle Trendline Helper Rule (no strict mathematical law, visual aid):
   * - 2+ touches -> VALID (more touches = higher credibility)
   * - 1 touch -> WEAK
   * - 0 touches -> INVALID
   */
  public static evaluateTriangleTrendlineTouches(touches: number): {
    status: 'VALID' | 'WEAK' | 'INVALID';
    isValid: boolean;
    touches: number;
    reasonFa: string;
  } {
    if (touches >= 2) {
      return {
        status: 'VALID',
        isValid: true,
        touches,
        reasonFa: `خط روند مثلث با ${touches} برخورد معتبر است (ابزار نمایشی؛ برخورد بیشتر = اعتبار بالاتر).`
      };
    }
    if (touches === 1) {
      return {
        status: 'WEAK',
        isValid: false,
        touches,
        reasonFa: 'خط روند مثلث تنها ۱ برخورد دارد و ضعیف است (ابزار نمایشی؛ بدون نقش تایید قطعی).'
      };
    }
    return {
      status: 'INVALID',
      isValid: false,
      touches,
      reasonFa: 'خط روند با ۰ برخورد نامعتبر است و مثلث را نمایش نمی‌دهد.'
    };
  }

  /**
   * Session 15 (§2.5 & §2.9, T-15.13..15, T-15.25..27):
   * Evaluates Limited (simple 5-wave A-E) vs Unlimited (Wave A or Wave B is itself a Triangle).
   */
  public static evaluateTriangleScope(params: {
    waveAIsTriangle?: boolean;
    waveBIsTriangle?: boolean;
  }): {
    scope: 'LIMITED' | 'UNLIMITED';
    unlimitedSourceWave: 'WAVE_A' | 'WAVE_B' | 'NONE';
    rarityNote: 'STANDARD' | 'RARE' | 'RARER';
    labelFa: string;
  } {
    if (params.waveBIsTriangle) {
      return {
        scope: 'UNLIMITED',
        unlimitedSourceWave: 'WAVE_B',
        rarityNote: 'RARER',
        labelFa: 'مثلث نامحدود (موج B به‌صورت مثلث — نادرتر)'
      };
    }
    if (params.waveAIsTriangle) {
      return {
        scope: 'UNLIMITED',
        unlimitedSourceWave: 'WAVE_A',
        rarityNote: 'RARE',
        labelFa: 'مثلث نامحدود (موج A به‌صورت مثلث — نادر)'
      };
    }
    return {
      scope: 'LIMITED',
      unlimitedSourceWave: 'NONE',
      rarityNote: 'STANDARD',
      labelFa: 'مثلث محدود (۵ موج استاندارد A-B-C-D-E)'
    };
  }

  /**
   * Session 15 (§2.6, T-15.16..18):
   * 50% Retracement Feature (not a strict law):
   * - All waves >= threshold -> IDEAL
   * - Mixed -> NON_IDEAL
   * - All < threshold -> WEAK
   */
  public static evaluateTriangle50Retracement(
    ratiosPct: number[],
    minThresholdPct: number = 50
  ): {
    status: 'IDEAL' | 'NON_IDEAL' | 'WEAK';
    isIdeal: boolean;
    reasonFa: string;
  } {
    if (!ratiosPct.length) {
      return {
        status: 'NON_IDEAL',
        isIdeal: false,
        reasonFa: 'نسبت بازگشت امواج مثلث در دسترس نیست.'
      };
    }
    const allAbove = ratiosPct.every(r => r >= minThresholdPct - 1e-4);
    const allBelow = ratiosPct.every(r => r < 50 - 1e-4);
    if (allAbove) {
      return {
        status: 'IDEAL',
        isIdeal: true,
        reasonFa: 'تمام امواج مثلث حداقل ۵۰٪ موج قبلی را بازگشت داده‌اند (مثلث ایده‌آل).'
      };
    }
    if (allBelow) {
      return {
        status: 'WEAK',
        isIdeal: false,
        reasonFa: 'تمام امواج کمتر از ۵۰٪ بازگشت داشته‌اند (مثلث ضعیف).'
      };
    }
    return {
      status: 'NON_IDEAL',
      isIdeal: false,
      reasonFa: 'برخی امواج کمتر از ۵۰٪ بازگشت داشته‌اند (مثلث غیرایده‌آل اما معتبر).'
    };
  }

  /**
   * Session 15 (§2.7, T-15.19..21):
   * Ideal Triangle Completion Relative to 3rd Time Box:
   * - < 0.667 -> BEFORE_BOX_3 (IDEAL — strong post-E thrust)
   * - 0.667..0.85 -> INSIDE_BOX_3 (STANDARD)
   * - > 0.85 -> AFTER_BOX_3 (NON_IDEAL — weaker thrust)
   */
  public static evaluateTriangleBoxTiming(spanRatio: number): {
    timingZone: 'BEFORE_BOX_3' | 'INSIDE_BOX_3' | 'AFTER_BOX_3';
    qualityStatus: 'IDEAL' | 'STANDARD' | 'NON_IDEAL';
    strongThrustExpected: boolean;
    labelFa: string;
  } {
    if (spanRatio < 0.667) {
      return {
        timingZone: 'BEFORE_BOX_3',
        qualityStatus: 'IDEAL',
        strongThrustExpected: true,
        labelFa: 'تکمیل پیش از باکس سوم (< ۶۶.۷٪): مثلث ایده‌آل با انتظار جهش قوی'
      };
    }
    if (spanRatio <= 0.85) {
      return {
        timingZone: 'INSIDE_BOX_3',
        qualityStatus: 'STANDARD',
        strongThrustExpected: false,
        labelFa: 'تکمیل درون باکس سوم (۶۶.۷٪ تا ۸۵٪): مثلث استاندارد'
      };
    }
    return {
      timingZone: 'AFTER_BOX_3',
      qualityStatus: 'NON_IDEAL',
      strongThrustExpected: false,
      labelFa: 'تکمیل پس از باکس سوم (> ۸۵٪): مثلث غیرایده‌آل / ضعیف'
    };
  }

  /**
   * Session 15 (§2.8, T-15.22..24):
   * Triangle Trade Entry Approach:
   * - AT_E_BEFORE_BREAKOUT -> HIGH risk
   * - AFTER_BREAKOUT_PULLBACK -> LOW risk (best approach)
   * - AFTER_BREAKOUT_NO_PULLBACK -> MEDIUM risk
   */
  public static evaluateTriangleTradingEntry(params: {
    entryStyle: 'AT_E_BEFORE_BREAKOUT' | 'AFTER_BREAKOUT_PULLBACK' | 'AFTER_BREAKOUT_NO_PULLBACK';
    beforeBox3?: boolean;
  }): {
    riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
    isBestApproach: boolean;
    labelFa: string;
    recommendationFa: string;
  } {
    if (params.entryStyle === 'AFTER_BREAKOUT_PULLBACK') {
      return {
        riskLevel: 'LOW',
        isBestApproach: true,
        labelFa: 'ورود پس از شکست خط روند + پولبک (کم‌ترین ریسک — بهترین ستاپ)',
        recommendationFa:
          params.beforeBox3 === false
            ? 'شکست خط روند + پولبک با ریسک کم تایید شد؛ به زمان تکمیل در باکس سوم دقت کنید.'
            : 'شکست خط روند + پولبک پیش از باکس سوم رخ داده است — بهترین ورود با ریسک کم.'
      };
    }
    if (params.entryStyle === 'AFTER_BREAKOUT_NO_PULLBACK') {
      return {
        riskLevel: 'MEDIUM',
        isBestApproach: false,
        labelFa: 'ورود پس از شکست خط روند بدون پولبک (ریسک متوسط)',
        recommendationFa: 'خط روند شکسته شده اما بدون پولبک است؛ ورود با ریسک متوسط و مدیریت حجم انجام شود.'
      };
    }
    return {
      riskLevel: 'HIGH',
      isBestApproach: false,
      labelFa: 'ورود در انتهای موج E پیش از شکست خط روند (ریسک بالا)',
      recommendationFa: 'ورود پیش از شکست خط روند (در انتهای E) ریسک بالایی دارد؛ بهترین رویکرد صبر برای شکست + پولبک است.'
    };
  }

  /**
   * Session 15 (§2.10, T-15.28..30):
   * Rarity Evaluator:
   * - Contracting -> COMMON
   * - Expanding -> RARE
   * - Expanding + Wave A is Triangle -> VERY_RARE
   */
  public static evaluateTriangleRarity(params: {
    triangleType: 'CONTRACTING' | 'EXPANDING' | 'INVALID';
    isUnlimited?: boolean;
    waveAIsTriangle?: boolean;
  }): {
    rarity: 'COMMON' | 'RARE' | 'VERY_RARE';
    labelFa: string;
  } {
    if (params.triangleType === 'EXPANDING' && (params.waveAIsTriangle || params.isUnlimited)) {
      return {
        rarity: 'VERY_RARE',
        labelFa: 'بسیار نادر (مثلث واگرای نامحدود با موج A مثلثی)'
      };
    }
    if (params.triangleType === 'EXPANDING') {
      return {
        rarity: 'RARE',
        labelFa: 'نادر (مثلث واگرا / گستشی کمتر در نمودار دیده می‌شود)'
      };
    }
    return {
      rarity: 'COMMON',
      labelFa: 'رایج (مثلث همگرا / مانع استاندارد)'
    };
  }

  /**
   * Session 15 (§2.11, T-15.31..34):
   * Triangle Naming Based on Largest Wave:
   * - Wave A largest -> COUNTER
   * - Wave B largest -> IRREGULAR
   * - Wave C largest -> LIMITED
   * - Wave D largest -> UNLIMITED
   */
  public static classifyTriangleByLargestWave(legs: {
    legA: number;
    legB: number;
    legC: number;
    legD: number;
  }): {
    classification: 'COUNTER' | 'IRREGULAR' | 'LIMITED' | 'UNLIMITED';
    largestWave: 'A' | 'B' | 'C' | 'D';
    labelFa: string;
  } {
    const maxLeg = Math.max(legs.legA, legs.legB, legs.legC, legs.legD);
    if (maxLeg === legs.legA) {
      return {
        classification: 'COUNTER',
        largestWave: 'A',
        labelFa: 'کانتر (Counter — موج A بزرگ‌ترین ضلع)'
      };
    }
    if (maxLeg === legs.legB) {
      return {
        classification: 'IRREGULAR',
        largestWave: 'B',
        labelFa: 'نامنظم (Irregular — موج B بزرگ‌ترین ضلع)'
      };
    }
    if (maxLeg === legs.legC) {
      return {
        classification: 'LIMITED',
        largestWave: 'C',
        labelFa: 'محدود (Limited — موج C بزرگ‌ترین ضلع)'
      };
    }
    return {
      classification: 'UNLIMITED',
      largestWave: 'D',
      labelFa: 'نامحدود (Unlimited — موج D بزرگ‌ترین ضلع)'
    };
  }

  /**
   * Session 15 (§2.12, T-15.35..37):
   * Visual Trendline Credibility Scale (non-strict helper):
   * - 3+ touches -> VALID (معتبر)
   * - 2 touches -> MODERATE (متوسط)
   * - 1 touch -> WEAK (ضعیف)
   * - 0 touches -> INVALID (نامعتبر)
   */
  public static evaluateTriangleTrendlineCredibility(touches: number): {
    credibilityTier: 'VALID' | 'MODERATE' | 'WEAK' | 'INVALID';
    isValid: boolean;
    touches: number;
    reasonFa: string;
  } {
    if (touches >= 3) {
      return {
        credibilityTier: 'VALID',
        isValid: true,
        touches,
        reasonFa: `خط روند مثلث با ${touches} برخورد معتبر است (تأیید بصری قوی).`
      };
    }
    if (touches === 2) {
      return {
        credibilityTier: 'MODERATE',
        isValid: true,
        touches,
        reasonFa: 'خط روند مثلث با ۲ برخورد اعتبار متوسط دارد (خط روند با برخورد بیشتر معتبرتر است).'
      };
    }
    if (touches === 1) {
      return {
        credibilityTier: 'WEAK',
        isValid: false,
        touches,
        reasonFa: 'خط روند مثلث تنها ۱ برخورد دارد و ضعیف است.'
      };
    }
    return {
      credibilityTier: 'INVALID',
      isValid: false,
      touches,
      reasonFa: 'خط روند با ۰ برخورد نامعتبر است.'
    };
  }

  /**
   * Session 15 (§2.14, T-15.41..43):
   * Ending Triangle in Wave 5:
   * - TRIANGLE -> ENDING_TRIANGLE (rare, similar to Ending Diagonal, sharp reversal warning)
   * - DIAGONAL -> ENDING_DIAGONAL
   * - IDEAL -> STANDARD_WAVE_5
   */
  public static evaluateWave5EndingTriangle(
    wave5Structure: 'TRIANGLE' | 'DIAGONAL' | 'IDEAL'
  ): {
    verdict: 'ENDING_TRIANGLE' | 'ENDING_DIAGONAL' | 'STANDARD_WAVE_5';
    isRare: boolean;
    sharpReversalExpected: boolean;
    labelFa: string;
  } {
    if (wave5Structure === 'TRIANGLE') {
      return {
        verdict: 'ENDING_TRIANGLE',
        isRare: true,
        sharpReversalExpected: true,
        labelFa: 'مثلث پایانی (Ending Triangle — نادر؛ هشدار ریزش پرقدرت پس از پایان E مشابه قطر پایانی)'
      };
    }
    if (wave5Structure === 'DIAGONAL') {
      return {
        verdict: 'ENDING_DIAGONAL',
        isRare: false,
        sharpReversalExpected: true,
        labelFa: 'قطر پایانی (Ending Diagonal — الگوی استاندارد پایان روند در موج ۵)'
      };
    }
    return {
      verdict: 'STANDARD_WAVE_5',
      isRare: false,
      sharpReversalExpected: false,
      labelFa: 'موج ۵ شتابدار استاندارد (سیکل ایده‌آل)'
    };
  }

  /**
   * Session 11 Helper (Concepts 11-9..11-12):
   * Multi-factor W2 vs Wave A evaluator combining internal subwave signature (5-3-5 / 3-3-3 / 3-5-5 / 3-3-5),
   * Fibonacci retracement depth (<=38.2%, 50%, 61.8%, 78.6%), and Classic Support/Resistance confluence.
   */
  public static evaluateWave2VsWaveAScenario(params: {
    retracementPct: number;
    subwaveSignature: string;
    hasClassicSR: boolean;
    validityScore?: number;
    brokeWave1?: boolean;
  }): {
    w2VsAScenario: EntryStrategyReport['w2VsAScenario'];
    w2ProbabilityPct: number;
    waveAProbabilityPct: number;
    scenarioConfidence: number;
    credibilityTier: EntryStrategyReport['credibilityTier'];
    credibilityFactorsFa: string[];
    w2VsALabelFa: string;
  } {
    const { retracementPct, subwaveSignature, hasClassicSR, validityScore = 75, brokeWave1 = false } = params;
    const factors: string[] = [];
    let w2Score = 0;
    let aScore = 0;

    // Factor 1: Internal Structure (Section 11-12)
    if (subwaveSignature === '5-3-5') {
      w2Score += 44;
      aScore += 6;
      factors.push('ساختار ۵-۳-۵: وزن بسیار بالا به نفع موج ۲ (+۴۴)');
    } else if (subwaveSignature === '3-3-3') {
      aScore += 44;
      w2Score += 8;
      factors.push('ساختار ۳-۳-۳: احتمال بالای موج A یا اصلاح ترکیبی (+۴۴ به A)');
    } else if (subwaveSignature === '3-5-5') {
      aScore += 42;
      w2Score += 8;
      factors.push('ساختار آنتی ۳-۵-۵: شانس پایین موج ۲');
    } else if (subwaveSignature === '3-3-5') {
      w2Score += 16;
      aScore += 26;
      factors.push('ساختار ۳-۳-۵ فلت: امکان هر دو سناریوی W2 و A (نیازمند ورود پله‌ای)');
    } else if (subwaveSignature.startsWith('5')) {
      w2Score += 30;
      aScore += 14;
      factors.push('ساختار شروع ۵موجی: متمایل به موج ۲');
    } else if (subwaveSignature.startsWith('3')) {
      aScore += 26;
      w2Score += 16;
      factors.push('ساختار شروع ۳موجی: نیازمند تایید بیشتر برای تفکیک W2 از A');
    } else {
      w2Score += 18;
      aScore += 18;
      factors.push('ساختار نامشخص: دو سناریو متعادل');
    }

    // Factor 2: Fibonacci Retracement % (Section 11-10)
    if (retracementPct >= 74) {
      w2Score += 36;
      aScore += 4;
      factors.push(`رتریسمنت ${retracementPct}٪ (تراز ۷۸.۶٪): اعتبار خیلی بالای موج ۲ (شتاب‌گیری)`);
    } else if (retracementPct >= 58) {
      w2Score += 32;
      aScore += 8;
      factors.push(`رتریسمنت ${retracementPct}٪ (تراز ۶۱.۸٪): اعتبار بالای موج ۲`);
    } else if (retracementPct >= 48) {
      w2Score += 19;
      aScore += 19;
      factors.push(`رتریسمنت ${retracementPct}٪ (تراز ۵۰٪): اعتبار متوسط و دوگانه W2/A`);
    } else if (retracementPct <= 42) {
      aScore += 34;
      w2Score += 6;
      factors.push(`رتریسمنت کم‌عمق ${retracementPct}٪ (≤۳۸.۲٪): احتمال بالای موج A`);
    } else {
      aScore += 20;
      w2Score += 14;
      factors.push(`رتریسمنت ${retracementPct}٪ (بازه ۴۲–۴۸٪): تمایل جزئی به موج A`);
    }

    // Factor 3: Classic S/R Confluence (Section 11-11)
    if (hasClassicSR) {
      w2Score += retracementPct >= 48 ? 14 : 6;
      factors.push('هم‌پوشانی با حمایت/مقاومت کلاسیک تاریخی: جهش اعتبار سطح');
    } else {
      factors.push('بدون هم‌پوشانی حمایت/مقاومت کلاسیک شاخص');
    }

    if (brokeWave1) {
      w2Score += 35;
      factors.push('شکست سقف/کف موج ۱: تایید نهایی سناریوی موج ۲ ← ۳');
    } else if (validityScore >= 82 && subwaveSignature === '5-3-5') {
      w2Score += 6;
    }

    const total = Math.max(1, w2Score + aScore);
    const w2ProbabilityPct = Math.max(5, Math.min(95, Math.round((w2Score / total) * 100)));
    const waveAProbabilityPct = 100 - w2ProbabilityPct;

    let w2VsAScenario: EntryStrategyReport['w2VsAScenario'] = 'UNCERTAIN';
    if (w2ProbabilityPct >= 62) {
      w2VsAScenario = 'W2';
    } else if (waveAProbabilityPct >= 62) {
      w2VsAScenario = 'A';
    }

    const dominantPct = Math.max(w2ProbabilityPct, waveAProbabilityPct);
    const scenarioConfidence = Math.min(0.95, Math.max(0.5, Math.round((dominantPct / 100) * 100) / 100));

    // Credibility Tier (Section 11-10 + 11-11 + 11-12)
    let credibilityTier: EntryStrategyReport['credibilityTier'] = 'MEDIUM';
    if (
      brokeWave1 ||
      (retracementPct >= 74 && w2VsAScenario === 'W2') ||
      (retracementPct >= 58 && hasClassicSR && (subwaveSignature === '5-3-5' || w2VsAScenario !== 'A'))
    ) {
      credibilityTier = 'VERY_HIGH';
    } else if (retracementPct >= 58 && (subwaveSignature === '5-3-5' || hasClassicSR || w2VsAScenario === 'W2')) {
      credibilityTier = 'HIGH';
    } else if (retracementPct <= 42) {
      credibilityTier = hasClassicSR ? 'MEDIUM' : 'LOW';
    } else if (retracementPct >= 48 && retracementPct < 58) {
      credibilityTier = hasClassicSR && subwaveSignature === '5-3-5' ? 'HIGH' : 'MEDIUM';
    } else {
      credibilityTier = hasClassicSR ? 'MEDIUM' : 'LOW';
    }

    const w2VsALabelFa =
      w2VsAScenario === 'W2'
        ? 'احتمال غالب: موج ۲ (انتظار شروع موج ۳ پرقدرت)'
        : w2VsAScenario === 'A'
        ? 'احتمال غالب: موج A اصلاحی (ریسک ادامه ریزش با موج C)'
        : 'سناریوی دوگانه (W2 در برابر A) — توصیه به ورود پله‌ای';

    return {
      w2VsAScenario,
      w2ProbabilityPct,
      waveAProbabilityPct,
      scenarioConfidence,
      credibilityTier,
      credibilityFactorsFa: factors,
      w2VsALabelFa
    };
  }

  /**
   * Session 11 Helper (Concepts 11-5 & 11-14):
   * Detects Fallback 50% pullback setup when wave turned around ~55% (before 61.8%),
   * bounced above 50%, and either cleanly pulls back to 50% (valid), stops at 38.2% (wait), or runs without pullback (wait).
   */
  public static evaluatePullbackEntry(params: {
    priorTurnPct?: number;
    pullbackToPct?: number | null;
    rawRetracementPct: number;
    extremeRetracementPct: number;
    brokeWave1: boolean;
    hasSignal: boolean;
  }): {
    status: 'VALID_50_PULLBACK' | 'SHALLOW_382_WAIT' | 'NO_PULLBACK_WAIT' | 'NONE';
    isFallback50: boolean;
    explanationFa: string;
  } {
    const { priorTurnPct, pullbackToPct, rawRetracementPct, extremeRetracementPct, brokeWave1, hasSignal } = params;
    const hasExplicitPullback = pullbackToPct !== undefined;
    const turned50To618 =
      (priorTurnPct !== undefined && priorTurnPct >= 50 && priorTurnPct < 61.8) ||
      (extremeRetracementPct >= 50 && extremeRetracementPct < 61.8);

    if (brokeWave1 || (!turned50To618 && !hasExplicitPullback)) {
      return { status: 'NONE', isFallback50: false, explanationFa: '' };
    }

    if (pullbackToPct === null) {
      return {
        status: 'NO_PULLBACK_WAIT',
        isFallback50: false,
        explanationFa: 'چرخش از محدوده ۵۵٪ و حرکت پرشتاب بدون پول‌بک؛ تا پول‌بک روی ۵۰٪ یا شکست سقف موج ۱ صبر کنید.'
      };
    }

    if (pullbackToPct !== undefined) {
      if (pullbackToPct >= 46 && pullbackToPct <= 54) {
        return {
          status: 'VALID_50_PULLBACK',
          isFallback50: true,
          explanationFa: hasSignal
            ? `پول‌بک تاییدشده روی ۵۰٪ پس از چرخش از ${priorTurnPct ?? extremeRetracementPct}٪ (Fallback فعال با سیگنال)`
            : `رسیدن پول‌بک به ۵۰٪ پس از چرخش ${priorTurnPct ?? extremeRetracementPct}٪ — در انتظار کندل تایید`
        };
      }
      if (pullbackToPct < 46) {
        return {
          status: 'SHALLOW_382_WAIT',
          isFallback50: false,
          explanationFa: `پول‌بک فقط تا ${pullbackToPct}٪ (حدود ۳۸.۲٪) بوده و به ۵۰٪ نرسیده است؛ صبر برای ۵۰٪ یا شکست موج ۱.`
        };
      }
    }

    // Auto-inferred from raw retracement (e.g. ZIGZAG at ~50%)
    if (Math.abs(rawRetracementPct - 50) <= 6) {
      return {
        status: 'VALID_50_PULLBACK',
        isFallback50: true,
        explanationFa: 'ورود جایگزین (Fallback): پول‌بک از ۵۵٪ روی سطح ۵۰٪'
      };
    }

    if (rawRetracementPct < 44) {
      return {
        status: 'NO_PULLBACK_WAIT',
        isFallback50: false,
        explanationFa: 'قیمت بالای ۵۰٪ حرکت کرده اما هنوز پول‌بکی به سطح ۵۰٪ نداده است؛ صبر کنید.'
      };
    }

    return { status: 'NONE', isFallback50: false, explanationFa: '' };
  }

  /**
   * Session 11 (010-entry-strategy-engine — Concepts 11-1..11-14):
   * Determines optimal entry zone (Start W3, Subwave 3 of 3, 61.8%, 78.6% acceleration, 50% pullback fallback),
   * enforces minimum 50% retracement rule with controlled 11-7 structured exception, scores W2 vs Wave A via
   * 3-factor credibility (5-3-5 structure, Fibonacci %, classic S/R pivots), checks strong vs weak wave (>161.8% vs <100%),
   * and outputs single-step (definite W2) or two-step 50%/50% (uncertain W2/A) buy plan.
   */
  public static analyzeEntryStrategy(
    scenario: WaveScenario,
    candles: Candle[],
    options?: EntryStrategyOptions
  ): EntryStrategyReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];
    const notes: string[] = [];

    if (verts.length < 2) {
      return {
        retracementPct: 0,
        meetsMin50: false,
        entryZone: 'NONE',
        entryZoneLabelFa: 'داده ناکافی برای تحلیل ستاپ ورود',
        entryAction: 'DO_NOT_ENTER',
        entryActionLabelFa: 'عدم ورود — داده ناکافی',
        wave3ConfirmationStrength: 'NONE',
        isSubwave3Of3: false,
        isStructuredException: false,
        worthRisking: false,
        priorWaveRatioPct: 0,
        w2VsAScenario: 'UNCERTAIN',
        w2VsALabelFa: 'نامشخص',
        scenarioConfidence: 0.5,
        w2ProbabilityPct: 50,
        waveAProbabilityPct: 50,
        credibilityTier: 'LOW',
        credibilityFactorsFa: [],
        classicSrConfluence: false,
        detectedSubwaveSignature: 'نامشخص',
        stepMode: 'NO_BUY',
        riskLevel: 'HIGH',
        isFallback50: false,
        accelerationAt786: false,
        waveStrengthClass: 'WEAK',
        candleSignal: 'NEUTRAL',
        candleSignalLabelFa: 'داده ناکافی برای ارزیابی کندل تأیید',
        riskRewardRatio: null,
        riskRewardVerdictFa: 'نامشخص — حداقل موج ۱ لازم است',
        stopLossPrice: null,
        stopLossInvalidationDescFa: 'نامشخص',
        isFomoBlocked: true,
        steps: [],
        warnings: ['حداقل موج ۱ (۲ پیوت) برای استخراج سطوح ورود لازم است.'],
        notes: []
      };
    }

    const isBull = scenario.direction === 'BULLISH';
    const sign = isBull ? 1 : -1;

    const cleanParent = (options?.parentWaveLabel || '').trim();
    const lastLabel = (verts[verts.length - 1]?.label || '').toUpperCase();
    const isWave4Context =
      options?.waveRole === 'W4' ||
      /(?:^|[.\s])4$/.test(cleanParent) ||
      (verts.length >= 5 && lastLabel === '4');
    const waveRole: 'W2' | 'W4' = isWave4Context ? 'W4' : 'W2';
    const isSubwave3Of3 =
      options?.isSubwave3Of3 === true || /(?:3\.3|3\/3|iii\s*of\s*3)/i.test(cleanParent);

    // Reference motive wave (Wave 1 for W2 context, or Wave 3 when verts >= 5 in W4 context)
    const useW3Ref = waveRole === 'W4' && verts.length >= 5;
    const anchorStartVert = useW3Ref ? verts[2] : verts[0];
    const anchorEndVert = useW3Ref ? verts[3] : verts[1];
    const corrEndVert = useW3Ref ? verts[4] : verts.length >= 3 ? verts[2] : undefined;

    const p0 = anchorStartVert.price;
    const p1 = anchorEndVert.price;
    const len1 = Math.max(0.01, Math.abs(p1 - p0));
    const currentPrice = candles.length > 0 ? candles[candles.length - 1].close : verts[verts.length - 1].price;

    // Candle Signal Analysis at Latest Bar (Table 13: Hammer/Strong = Entry, Doji = Wait)
    let candleSignal: EntryStrategyReport['candleSignal'] = 'NEUTRAL';
    let candleSignalLabelFa = 'کندل خنثی — منتظر کندل تأیید یا شکست ساختار';
    if (candles.length >= 2) {
      const last = candles[candles.length - 1];
      const prev = candles[candles.length - 2];
      const range = Math.max(1e-9, last.high - last.low);
      const body = Math.abs(last.close - last.open);
      const bodyRatio = body / range;
      const lowerWick = Math.min(last.open, last.close) - last.low;
      const upperWick = last.high - Math.max(last.open, last.close);
      const isDirClose = isBull ? last.close > last.open : last.close < last.open;
      const isHammer = isBull
        ? lowerWick >= Math.max(body * 1.8, range * 0.48) && upperWick <= range * 0.25 && bodyRatio <= 0.45
        : upperWick >= Math.max(body * 1.8, range * 0.48) && lowerWick <= range * 0.25 && bodyRatio <= 0.45;
      const isEngulfing =
        isDirClose &&
        Math.abs(last.close - last.open) > Math.abs(prev.close - prev.open) * 1.15 &&
        (isBull ? last.close > Math.max(prev.open, prev.close) : last.close < Math.min(prev.open, prev.close));

      if (isHammer || isEngulfing || (isDirClose && bodyRatio >= 0.58)) {
        candleSignal = 'HAMMER_OR_ENGULFING';
        candleSignalLabelFa = isHammer
          ? 'سیگنال قوی چکش/پین‌بار (جدول ۱۰.۱۵): تأیید برگشت در محدوده PRZ'
          : 'کندل مومنتوم/پوشای هم‌جهت: تأیید ورود';
      } else if (bodyRatio <= 0.12) {
        candleSignal = 'DOJI_WEAK';
        candleSignalLabelFa = 'سیگنال ضعیف (کندل دوجی — جدول ۱۰.۱۴): صبر تا کندل تأیید';
      }
    }

    const hasSignal =
      options?.hasSetupSignal !== undefined
        ? options.hasSetupSignal
        : candleSignal === 'HAMMER_OR_ENGULFING';

    if (options?.hasSetupSignal === true && candleSignal === 'NEUTRAL') {
      candleSignalLabelFa = 'ستاپ/کندل تأیید فعال‌شده در نقطه چرخش';
    } else if (options?.hasSetupSignal === false) {
      candleSignalLabelFa = 'بدون ستاپ و کندل تأیید — ورود پرریسک است؛ منتظر بمانید';
    }

    const p2Extreme = corrEndVert ? corrEndVert.price : currentPrice;
    const rawRetracement = isBull ? (p1 - currentPrice) / len1 : (currentPrice - p1) / len1;
    const extremeRetracement = isBull ? (p1 - p2Extreme) / len1 : (p2Extreme - p1) / len1;

    // Scan open corrective candles only when corrEndVert is not yet completed (preserves explicit wave-2 pivots)
    let candleExtremeRet = extremeRetracement;
    if (!corrEndVert && candles.length > 0 && anchorEndVert.candleIndex < candles.length - 1) {
      const scanStart = Math.max(0, Math.min(candles.length - 1, anchorEndVert.candleIndex));
      for (let i = scanStart; i < candles.length; i++) {
        const px = isBull ? candles[i].low : candles[i].high;
        const r = isBull ? (p1 - px) / len1 : (px - p1) / len1;
        if (r > candleExtremeRet) candleExtremeRet = r;
      }
    }

    const retracementPct = Math.round(Math.max(0, Math.min(180, rawRetracement * 100)) * 10) / 10;
    const extremeRetPct = Math.round(Math.max(0, Math.min(180, candleExtremeRet * 100)) * 10) / 10;
    const effectiveTurnPct = options?.priorTurnPct ?? (extremeRetPct > retracementPct ? extremeRetPct : undefined);

    const meetsMin50 =
      retracementPct >= 50.0 ||
      extremeRetracement >= 0.5 ||
      (options?.priorTurnPct !== undefined && options.priorTurnPct >= 50);

    const w2CompleteAndBrokeW1 =
      (verts.length >= 3 || (effectiveTurnPct ?? 0) >= 50) &&
      (isBull ? currentPrice > p1 : currentPrice < p1);

    const turningUpWithoutBreakingW1 =
      !w2CompleteAndBrokeW1 &&
      (extremeRetracement >= 0.5 || (effectiveTurnPct ?? 0) >= 50) &&
      rawRetracement < Math.max(extremeRetracement, (effectiveTurnPct ?? 0) / 100) - 0.08 &&
      retracementPct < 45 &&
      options?.pullbackToPct === undefined;

    const wave3ConfirmationStrength: EntryStrategyReport['wave3ConfirmationStrength'] = w2CompleteAndBrokeW1
      ? 'STRONG'
      : turningUpWithoutBreakingW1
      ? 'WEAK'
      : 'NONE';

    const p500 = roundPrice(p1 - sign * len1 * 0.5);
    const p618 = roundPrice(p1 - sign * len1 * 0.618);
    const p786 = roundPrice(p1 - sign * len1 * 0.786);

    // Classic S/R Confluence detection from historical pivots before anchorEnd (Section 11-11)
    let autoClassicSR = false;
    if (candles.length >= 12 && anchorEndVert.candleIndex > 4) {
      const histSlice = candles.slice(0, Math.max(6, anchorEndVert.candleIndex));
      const histPivots = PivotDetector.detectPivots(histSlice, 2, 2, 0.5);
      const refZones = [currentPrice, p618, p500];
      autoClassicSR = histPivots.some(pv =>
        refZones.some(z => Math.abs(pv.price - z) / len1 <= 0.045)
      );
    }
    const classicSrConfluence = options?.hasClassicSR !== undefined ? options.hasClassicSR : autoClassicSR;

    // Resolve internal subwave signature (Section 11-12)
    const leg1Sub = resolveVertexSubwave(
      anchorEndVert,
      candles,
      anchorStartVert.candleIndex,
      anchorEndVert.candleIndex,
      5
    );
    let detectedSubwaveSignature = 'نامشخص';
    if (options?.internalSubwaves) {
      detectedSubwaveSignature = options.internalSubwaves.join('-');
    } else if (verts.length >= 4 && scenario.patternType === 'ZIGZAG') {
      const sA = resolveVertexSubwave(verts[1], candles, verts[0].candleIndex, verts[1].candleIndex, 5);
      const sB = resolveVertexSubwave(verts[2], candles, verts[1].candleIndex, verts[2].candleIndex, 3);
      const sC = resolveVertexSubwave(verts[3], candles, verts[2].candleIndex, verts[3].candleIndex, 5);
      detectedSubwaveSignature = `${sA}-${sB}-${sC}`;
    } else if (scenario.patternType === 'ZIGZAG') {
      detectedSubwaveSignature = leg1Sub === 5 ? '5-3-5' : '3-3-3';
    } else if (scenario.patternType.startsWith('FLAT_')) {
      detectedSubwaveSignature = '3-3-5';
    } else if (scenario.patternType === 'ANTI_CYCLE') {
      detectedSubwaveSignature = '3-5-5';
    } else if (scenario.validityScore >= 70) {
      detectedSubwaveSignature = leg1Sub === 5 ? '5-3-5' : '3-3-5';
    }

    const effectiveEvalRetPct =
      options?.pullbackToPct !== undefined && options.pullbackToPct !== null
        ? options.pullbackToPct
        : retracementPct;

    const scenarioEval = PatternEngines.evaluateWave2VsWaveAScenario({
      retracementPct: effectiveEvalRetPct,
      subwaveSignature: detectedSubwaveSignature,
      hasClassicSR: classicSrConfluence,
      validityScore: scenario.validityScore,
      brokeWave1: w2CompleteAndBrokeW1
    });

    const {
      w2VsAScenario,
      w2ProbabilityPct,
      waveAProbabilityPct,
      scenarioConfidence,
      credibilityTier,
      credibilityFactorsFa,
      w2VsALabelFa
    } = scenarioEval;

    const isExplicitCorrectivePattern =
      scenario.patternType === 'ZIGZAG' || scenario.patternType.startsWith('FLAT_');
    const isStructuredCorrective =
      options?.isStructuredCorrective !== undefined
        ? options.isStructuredCorrective
        : options?.internalSubwaves !== undefined
        ? detectedSubwaveSignature === '5-3-5' || detectedSubwaveSignature === '3-3-5'
        : isExplicitCorrectivePattern &&
          (detectedSubwaveSignature === '5-3-5' || detectedSubwaveSignature === '3-3-5');

    // Prior wave strength (Section 11-8: >161.8% Strong vs <100% Weak)
    const priorWaveRatioPct =
      options?.priorWaveRatioPct !== undefined
        ? options.priorWaveRatioPct
        : verts.length >= 4
        ? Math.round((Math.abs(verts[3].price - verts[2].price) / len1) * 1000) / 10
        : 120;
    const waveStrengthClass: EntryStrategyReport['waveStrengthClass'] =
      priorWaveRatioPct >= 161.8 ? 'STRONG' : priorWaveRatioPct >= 100 ? 'MODERATE' : 'WEAK';

    if (waveStrengthClass === 'WEAK') {
      warnings.push(
        `بخش ۱۱-۸: موج مرجع قبلی ضعیف (${priorWaveRatioPct}٪ < ۱۰۰٪) است؛ معامله ارزش ریسک ندارد.`
      );
    }

    // Pullback Fallback evaluation (Sections 11-5 & 11-14)
    const pullbackEval = PatternEngines.evaluatePullbackEntry({
      priorTurnPct: effectiveTurnPct,
      pullbackToPct: options?.pullbackToPct,
      rawRetracementPct: retracementPct,
      extremeRetracementPct: extremeRetPct,
      brokeWave1: w2CompleteAndBrokeW1,
      hasSignal
    });

    const isFallback50 = pullbackEval.isFallback50;
    const at786 = Math.abs(rawRetracement - 0.786) <= 0.045;
    const at618 = Math.abs(rawRetracement - 0.618) <= 0.045;
    const at50Structured = isStructuredCorrective && Math.abs(retracementPct - 50) <= 4.5;
    const isCrossing618To786 = rawRetracement > 0.65 && rawRetracement < 0.74;
    const isAmbiguousStructure =
      !at618 &&
      !at786 &&
      (options?.isStructuredCorrective === false ||
        (!isStructuredCorrective &&
          options?.internalSubwaves === undefined &&
          w2VsAScenario === 'UNCERTAIN' &&
          scenario.validityScore < 70));

    let entryZone: EntryStrategyReport['entryZone'] = 'NONE';
    let entryZoneLabelFa = 'عدم ورود (رتریسمنت کمتر از حداقل ۵۰٪ — جلوگیری از FOMO)';
    let entryAction: EntryStrategyReport['entryAction'] = 'DO_NOT_ENTER';
    let entryActionLabelFa = 'عدم ورود';
    let riskLevel: EntryStrategyReport['riskLevel'] = waveRole === 'W4' ? 'MEDIUM' : 'HIGH';
    let isStructuredException = false;
    let isFomoBlocked = false;

    if (isSubwave3Of3) {
      entryZone = 'SUBWAVE_3_OF_3';
      entryZoneLabelFa = 'بهترین نقطه ورود: ریزموج ۳ از ۳ (کمترین ریسک، بیشترین شتاب و بازده)';
      entryAction = options?.hasSetupSignal === false ? 'WAIT' : 'ENTER';
      entryActionLabelFa = entryAction === 'ENTER' ? 'ورود ممتاز (ریزموج ۳ از ۳)' : 'در انتظار کندل تایید در ریزموج ۳ از ۳';
      riskLevel = 'LOW';
    } else if (w2CompleteAndBrokeW1) {
      entryZone = 'START_WAVE_3';
      entryZoneLabelFa = 'بهترین نقطه ورود: شروع موج ۳ (پس از شکست سقف موج ۱ با تایید قوی)';
      entryAction = options?.hasSetupSignal === false ? 'WAIT' : 'ENTER';
      entryActionLabelFa = 'ورود تاییدشده در شروع موج ۳ (کمترین ریسک)';
      riskLevel = 'LOW';
    } else if (turningUpWithoutBreakingW1) {
      entryZone = 'NONE';
      entryZoneLabelFa = 'برگشت قیمت بدون شکست سقف موج ۱ — تایید ضعیف (احتمال موج B)';
      entryAction = 'WAIT';
      entryActionLabelFa = 'صبر تا شکست سقف موج ۱ یا پول‌بک معتبر روی ۵۰٪';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : 'HIGH';
      isFomoBlocked = true;
      warnings.push('بخش ۱۱-۲: موج ۱ هنوز شکسته نشده است؛ حرکت صعودی ممکن است فقط موج B باشد.');
    } else if (
      pullbackEval.status === 'SHALLOW_382_WAIT' ||
      pullbackEval.status === 'NO_PULLBACK_WAIT'
    ) {
      entryZone = 'NONE';
      entryZoneLabelFa = pullbackEval.explanationFa;
      entryAction = 'WAIT';
      entryActionLabelFa = 'صبر تا رسیدن پول‌بک به ۵۰٪ یا شکست سقف موج ۱';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : 'HIGH';
      isFomoBlocked = true;
      notes.push(pullbackEval.explanationFa);
    } else if (
      pullbackEval.status === 'VALID_50_PULLBACK' &&
      (options?.priorTurnPct !== undefined || options?.pullbackToPct !== undefined)
    ) {
      entryZone = '50%_PULLBACK';
      entryZoneLabelFa = pullbackEval.explanationFa;
      const okToEnter = hasSignal || (options?.hasSetupSignal === undefined && candleSignal !== 'DOJI_WEAK');
      entryAction = okToEnter ? 'ENTER' : 'WAIT';
      entryActionLabelFa = okToEnter ? 'ورود Fallback روی پول‌بک ۵۰٪' : 'صبر تا کندل تایید روی پول‌بک ۵۰٪';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : hasSignal ? 'LOW' : 'MEDIUM';
      isFomoBlocked = !okToEnter;
    } else if (isCrossing618To786) {
      entryZone = '78.6%';
      entryZoneLabelFa = 'عبور قیمت از ۶۱.۸٪ به سمت ۷۸.۶٪ — صبر تا رسیدن به ۷۸.۶٪ و تأیید کندل (جدول ۱۳)';
      entryAction = 'WAIT_786';
      entryActionLabelFa = 'انتظار تا رسیدن به تراز ۷۸.۶٪';
      riskLevel = 'MEDIUM';
      isFomoBlocked = true;
      warnings.push('جدول ۱۳ (۱۱-۴): تراز ۶۱.۸٪ شکسته شده و قیمت در مسیر ۷۸.۶٪ است؛ تا رسیدن به ۷۸.۶٪ وارد نشوید.');
    } else if (!meetsMin50) {
      // Section 11-7 Controlled Structured Exception (42%..49.9% + clear structure + setup signal)
      if (isStructuredCorrective && retracementPct >= 42 && retracementPct < 50) {
        if (hasSignal) {
          isStructuredException = true;
          entryZone = '50%_PULLBACK';
          entryZoneLabelFa = `استثنای موج ساختارمند در ${retracementPct}٪ (پیش از PRZ کامل — همراه با سیگنال ستاپ)`;
          entryAction = 'ENTER_RISKY_STRUCTURED';
          entryActionLabelFa = 'ورود کنترل‌شده پرریسک (ساختار شفاف + ستاپ تاییدشده)';
          riskLevel = 'MEDIUM';
          isFomoBlocked = false;
          warnings.push('بخش ۱۱-۷: قیمت به PRZ کامل (۶۱.۸٪) نرسیده اما به دلیل ساختار شفاف و ستاپ تاییدشده ورود کنترل‌شده با استاپ اکید مجاز است.');
        } else {
          entryZone = 'NONE';
          entryZoneLabelFa = `اصلاح ساختارمند ${retracementPct}٪ بدون ستاپ تایید — منتظر سیگنال یا ۵۰–۶۱.۸٪ بمانید`;
          entryAction = 'WAIT';
          entryActionLabelFa = 'صبر تا تایید ستاپ یا رسیدن به ۵۰٪';
          riskLevel = waveRole === 'W4' ? 'MEDIUM' : 'HIGH';
          isFomoBlocked = true;
        }
      } else {
        entryZone = 'NONE';
        entryZoneLabelFa =
          isStructuredCorrective && retracementPct >= 34
            ? `رتریسمنت ${retracementPct}٪ در ساختار ${detectedSubwaveSignature} کافی نیست؛ تا ۵۰٪ یا ۶۱.۸٪ صبر کنید (۱۱-۶)`
            : 'عدم ورود (رتریسمنت کمتر از حداقل ۵۰٪ — جلوگیری از FOMO)';
        entryAction = isStructuredCorrective && retracementPct >= 34 ? 'WAIT' : 'DO_NOT_ENTER';
        entryActionLabelFa = entryAction === 'WAIT' ? 'صبر برای اصلاح ۵۰٪+' : 'عدم ورود (منع FOMO < ۵۰٪)';
        riskLevel = waveRole === 'W4' ? 'MEDIUM' : 'HIGH';
        isFomoBlocked = true;
        warnings.push(`جدول ۱۳ (۱۱-۳): رتریسمنت فعلی (${retracementPct}٪) کمتر از حداقل ۵۰٪ است؛ برای جلوگیری از FOMO ورود نکنید.`);
      }
    } else if (isAmbiguousStructure) {
      entryZone = 'NONE';
      entryZoneLabelFa = 'ساختار موجی مبهم است؛ تا رفع ابهام و تأیید کندل معتبر صبر کنید (جدول ۱۳)';
      entryAction = 'WAIT';
      entryActionLabelFa = 'صبر تا شفاف‌شدن ساختار';
      riskLevel = 'HIGH';
      isFomoBlocked = true;
      warnings.push('جدول ۱۳ (۱۱-۶): ساختار موج نامشخص/مبهم است؛ از ورود پیش‌هنگام خودداری کنید.');
    } else if (at786) {
      entryZone = '78.6%';
      const okEnter = hasSignal;
      entryZoneLabelFa = okEnter
        ? 'ورود تأییدشده در ۷۸.۶٪ (همراه با شتاب‌گیری موج ۳)'
        : 'محدوده طلایی ۷۸.۶٪ (همراه با پتانسیل شتاب‌گیری موج ۳ — منتظر کندل تأیید)';
      entryAction = okEnter ? 'ENTER' : 'WAIT';
      entryActionLabelFa = okEnter ? 'ورود در ۷۸.۶٪ (شتاب‌گیری)' : 'انتظار برای کندل تایید در ۷۸.۶٪';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : okEnter ? 'LOW' : 'HIGH';
      isFomoBlocked = candleSignal === 'DOJI_WEAK';
    } else if (at618) {
      entryZone = '61.8%';
      entryZoneLabelFa = hasSignal
        ? 'ورود تأییدشده در ۶۱.۸٪ با کندل چکش/پوشا (جدول ۱۳)'
        : candleSignal === 'DOJI_WEAK'
        ? 'تراز ۶۱.۸٪ روی دوجی — صبر تا کندل تأیید چکش/پوشا (جدول ۱۳.۶)'
        : 'تراز ۶۱.۸٪ بدون سیگنال کندلی — منتظر کندل تأیید بمانید (جدول ۱۳)';
      entryAction = hasSignal ? 'ENTER' : 'WAIT';
      entryActionLabelFa = hasSignal ? 'ورود تاییدشده در ۶۱.۸٪' : 'صبر تا سیگنال/کندل تایید در ۶۱.۸٪';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : hasSignal ? 'LOW' : 'HIGH';
      isFomoBlocked = candleSignal === 'DOJI_WEAK';
    } else if (at50Structured) {
      entryZone = '50%_PULLBACK';
      const okEnter = hasSignal || (options?.hasSetupSignal === undefined && candleSignal !== 'DOJI_WEAK');
      entryZoneLabelFa = okEnter
        ? `ورود مجاز در ۵۰٪ (ساختار واضح ${detectedSubwaveSignature} پیش از ۶۱.۸٪ — جدول ۱۳)`
        : `تراز ۵۰٪ روی ساختار ${detectedSubwaveSignature} — منتظر کندل تایید بمانید`;
      entryAction = okEnter ? 'ENTER' : 'WAIT';
      entryActionLabelFa = okEnter ? 'ورود در ۵۰٪ (ساختار معتبر)' : 'صبر برای تایید در ۵۰٪';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : hasSignal ? 'LOW' : 'MEDIUM';
      isFomoBlocked = !okEnter;
      notes.push(`جدول ۱۳ (۱۱-۶): به دلیل وضوح ساختار ${detectedSubwaveSignature}، ناحیه ۵۰٪ به‌عنوان محدوده ورود ارزیابی شد.`);
    } else if (isFallback50) {
      entryZone = '50%_PULLBACK';
      const okEnter = hasSignal || (options?.hasSetupSignal === undefined && candleSignal !== 'DOJI_WEAK');
      entryZoneLabelFa = 'ورود جایگزین (Fallback): پول‌بک از ۵۵٪ روی سطح ۵۰٪';
      entryAction = okEnter ? 'ENTER' : 'WAIT';
      entryActionLabelFa = okEnter ? 'ورود Fallback روی ۵۰٪' : 'صبر برای تایید روی ۵۰٪';
      riskLevel = 'MEDIUM';
      isFomoBlocked = !okEnter;
    } else {
      entryZone = '61.8%';
      entryZoneLabelFa = `انتظار در محدوده طلایی ۶۱.۸٪ (${p618.toLocaleString()}) و ۷۸.۶٪`;
      entryAction = 'WAIT';
      entryActionLabelFa = 'صبر تا رسیدن به محدوده ۶۱.۸٪ / ۷۸.۶٪';
      riskLevel = waveRole === 'W4' ? 'MEDIUM' : 'HIGH';
    }

    // Weak prior wave blocks risking (Section 11-8)
    if (waveStrengthClass === 'WEAK' && !isSubwave3Of3) {
      entryAction = 'DO_NOT_ENTER';
      entryActionLabelFa = 'عدم ورود — موج قبلی ضعیف (< ۱۰۰٪) و فاقد ارزش ریسک';
      isFomoBlocked = true;
      riskLevel = 'HIGH';
    }

    // Definite Wave A scenario in non-W4 context blocks bullish buy plan
    if (w2VsAScenario === 'A' && waveRole !== 'W4' && !w2CompleteAndBrokeW1 && !isSubwave3Of3) {
      isFomoBlocked = true;
      if (entryAction === 'ENTER') {
        entryAction = 'DO_NOT_ENTER';
        entryActionLabelFa = 'عدم خرید — سناریوی غالب موج A اصلاحی است';
      }
    }

    if (candleSignal === 'DOJI_WEAK' && meetsMin50 && !w2CompleteAndBrokeW1) {
      warnings.push('جدول ۱۰.۱۴: آخرین کندل دوجی (سیگنال ضعیف) است؛ تا بسته‌شدن کندل تایید چکش صبر کنید.');
    }

    const worthRisking =
      waveStrengthClass !== 'WEAK' &&
      !(w2VsAScenario === 'A' && waveRole !== 'W4' && !w2CompleteAndBrokeW1) &&
      entryAction !== 'DO_NOT_ENTER';

    // Stepped Buying Plan (Section 11-13)
    let stepMode: EntryStrategyReport['stepMode'] = 'TWO_STEP';
    let steps: EntryStepPlan[] = [];
    if (w2VsAScenario === 'A' && waveRole !== 'W4' && !w2CompleteAndBrokeW1) {
      stepMode = 'NO_BUY';
      steps = [];
    } else if (isFallback50) {
      stepMode = 'SINGLE_STEP';
      steps = [
        {
          stepNumber: 1,
          labelFa: 'ورود Fallback در پول‌بک ۵۰٪',
          price: p500,
          sizePct: 100,
          reasonFa: 'اصلاح ۵۵٪ بدون رسیدن به ۶۱.۸٪ و پول‌بک روی ۵۰٪ (استاپ زیر ۵۰٪)'
        }
      ];
    } else if (w2VsAScenario === 'W2' || w2CompleteAndBrokeW1 || isSubwave3Of3) {
      stepMode = 'SINGLE_STEP';
      steps = [
        {
          stepNumber: 1,
          labelFa: isSubwave3Of3
            ? 'ورود تک‌پله‌ای متمرکز (ریزموج ۳ از ۳)'
            : 'ورود تک‌پله‌ای متمرکز (۶۱.۸٪ یا شروع W3)',
          price: w2CompleteAndBrokeW1 || isSubwave3Of3 ? roundPrice(p1) : p618,
          sizePct: 100,
          reasonFa: 'برتری قطعی سناریوی W2 بر موج A — خرید یک‌مرحله‌ای مجاز است'
        }
      ];
    } else {
      stepMode = 'TWO_STEP';
      steps = [
        {
          stepNumber: 1,
          labelFa: 'پله اول — تراز ۶۱.۸٪ رتریسمنت',
          price: p618,
          sizePct: 50,
          reasonFa: 'شروع خرید پله‌ای ۵۰٪ در تراز طلایی با تایید کندلی'
        },
        {
          stepNumber: 2,
          labelFa: 'پله دوم — تراز ۷۸.۶٪ (حد ابطال زیر ۱۰۰٪ موج ۱)',
          price: p786,
          sizePct: 50,
          reasonFa: 'پله دوم ۵۰٪ در سنگر نهایی پیش از موج ۳ با مدیریت ریسک دقیق'
        }
      ];
    }

    // Table 14 Rules 11.12 & 11.13: Risk/Reward ratio evaluation
    const plannedEntry = steps[0]?.price ?? (isFallback50 ? p500 : p618);
    const stopAnchor = isFallback50 ? p500 - sign * len1 * 0.04 : p0;
    const stopLossPrice = roundPrice(stopAnchor);
    const stopLossInvalidationDescFa = isFallback50
      ? `استاپ زیر محدوده پول‌بک ۵۰٪ (${stopLossPrice.toLocaleString()})`
      : `حد ابطال زیر ۱۰۰٪ مبدأ موج ۱ (${stopLossPrice.toLocaleString()})`;
    const tmvIdealTarget = (corrEndVert?.price ?? p618) + sign * len1 * 1.0;
    const riskDist = Math.abs(plannedEntry - stopLossPrice);
    const rewardDist = isBull ? tmvIdealTarget - plannedEntry : plannedEntry - tmvIdealTarget;
    const riskRewardRatio =
      riskDist > 0.0001 && rewardDist > 0
        ? Math.round((rewardDist / riskDist) * 100) / 100
        : riskDist > 0.0001
        ? 0
        : null;

    let riskRewardVerdictFa = 'نامشخص';
    if (riskRewardRatio !== null) {
      if (riskRewardRatio < 1.0) {
        riskRewardVerdictFa = `نامطلوب (R/R = ${riskRewardRatio} < ۱) — طبق جدول ۱۴.۸ ورود نکنید`;
        warnings.push(`جدول ۱۴ (۱۱.۱۲): نسبت ریوارد به ریسک (${riskRewardRatio}) کمتر از ۱ است؛ معامله مجاز نیست.`);
      } else if (riskRewardRatio >= 2.0) {
        riskRewardVerdictFa = `عالی و تاییدشده (R/R = ${riskRewardRatio} ≥ ۲ — جدول ۱۴.۹)`;
      } else {
        riskRewardVerdictFa = `متوسط (R/R = ${riskRewardRatio}) — نیازمند تایید کندلی و مدیریت پله‌ای`;
      }
    }

    if (isFallback50) {
      notes.push(`تراز ${p500.toLocaleString()} (۵۰٪) به‌عنوان نقطه Fallback در صورت نرسیدن به ۶۱.۸٪ فعال شده است (استاپ زیر ۵۰٪).`);
    }
    if (at786) {
      notes.push('تشخیص تراز ۷۸.۶٪: پتانسیل شتاب‌گیری بالا و موج ۱ کشیده فعال است.');
    }

    return {
      retracementPct,
      meetsMin50,
      entryZone,
      entryZoneLabelFa,
      entryAction,
      entryActionLabelFa,
      wave3ConfirmationStrength,
      isSubwave3Of3,
      isStructuredException,
      worthRisking,
      priorWaveRatioPct,
      w2VsAScenario,
      w2VsALabelFa,
      scenarioConfidence,
      w2ProbabilityPct,
      waveAProbabilityPct,
      credibilityTier,
      credibilityFactorsFa,
      classicSrConfluence,
      detectedSubwaveSignature,
      priorTurnPct: effectiveTurnPct,
      pullbackDetectedPct: options?.pullbackToPct,
      stepMode,
      riskLevel,
      isFallback50,
      accelerationAt786: at786,
      waveStrengthClass,
      candleSignal,
      candleSignalLabelFa,
      riskRewardRatio,
      riskRewardVerdictFa,
      stopLossPrice,
      stopLossInvalidationDescFa,
      isFomoBlocked,
      steps,
      warnings,
      notes
    };
  }

  /**
   * Session 18 & Table 14 (017-wave-extension-tmv-engine):
   * Detects confirmed Wave 1 (W2 < 38.2%), Wave 3 (>161.8% W1 + W4 < 38.2%), or Wave 5 (>161.8% W3),
   * Ending Triangle / Ending Diagonal / Terminal immediate profit taking,
   * assigns severity (MODERATE / STRONG / SEVERE), and recommends TMV Trailing Stop progression + 50%/50% profit taking.
   */
  public static analyzeExtensionAndTrailing(
    scenario: WaveScenario,
    candles: Candle[],
    tmvPrime?: number,
    tmvIdeal?: number,
    tmvAlternate?: number,
    parentWaveLabel: string = ''
  ): ExtensionTmvTrailingReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];

    let extendedWave: ExtensionTmvTrailingReport['extendedWave'] = null;
    let severity: ExtensionTmvTrailingReport['severity'] = null;
    let extensionLabelFa = 'بدون کشیدگی خاص (تناسب استاندارد امواج)';
    let extensionUnconfirmedReasonFa: string | undefined;
    let isTerminalFromW3ExtOverlap = false;

    const isBull = scenario.direction === 'BULLISH';
    const sign = isBull ? 1 : -1;

    if (verts.length >= 2 && verts.length < 5 && verts[0].candleIndex === 0) {
      extensionUnconfirmedReasonFa =
        'کشیدگی موج ۱ از کف مطلق بدون مرجع موج ۲ و ۳ قابل تشخیص نیست (جلسه ۱۸ — Edge Case).';
      warnings.push(extensionUnconfirmedReasonFa);
    }

    if (verts.length >= 5) {
      const len1 = Math.max(0.01, Math.abs(verts[1].price - verts[0].price));
      const len2 = Math.max(0.01, Math.abs(verts[2].price - verts[1].price));
      const len3 = Math.max(0.01, Math.abs(verts[3].price - verts[2].price));
      const len4 = Math.max(0.01, Math.abs(verts[4].price - verts[3].price));
      const len5 = verts[5] ? Math.max(0.01, Math.abs(verts[5].price - verts[4].price)) : 0;

      const ratio31 = len3 / len1;
      const ratio43 = len4 / len3;
      const ratio21 = len2 / len1;
      const ratio53 = len5 > 0 ? len5 / len3 : 0;
      const w4OverlapsW1 = isBull ? verts[4].price <= verts[1].price : verts[4].price >= verts[1].price;

      // Table 11.13: W3 extended + W4 overlaps W1 -> Terminal / Diagonal
      if (ratio31 >= 1.618 && w4OverlapsW1) {
        isTerminalFromW3ExtOverlap = true;
        warnings.push('جدول ۱۱.۱۳: موج ۳ کشیده شده اما موج ۴ با موج ۱ هم‌پوشانی دارد ← تبدیل ساختار به ترمینال / قطر.');
      }

      // Strict < 38.2% confirmation (0.1% float cushion => < 0.383)
      if (ratio31 >= 1.618 && ratio43 < 0.383) {
        extendedWave = 'WAVE_3';
        severity = ratio31 >= 2.618 ? 'SEVERE' : ratio31 >= 2.0 ? 'STRONG' : 'MODERATE';
        extensionLabelFa = `کشیدگی تاییدشده موج ۳ (${(ratio31 * 100).toFixed(0)}٪ موج ۱ و موج ۴ < ۳۸.۲٪)؛ احتمال کوتاه‌شدگی موج ۵`;
      } else if (len5 > 0 && ratio53 >= 1.618) {
        extendedWave = 'WAVE_5';
        severity = ratio53 >= 2.618 ? 'SEVERE' : ratio53 >= 2.0 ? 'STRONG' : 'MODERATE';
        extensionLabelFa = `کشیدگی موج ۵ (${(ratio53 * 100).toFixed(0)}٪ موج ۳)؛ زنگ خطر چرخش شدید!`;
        if (Math.abs(ratio53 - 1.618) <= 0.02) {
          warnings.push('جدول ۱۱: کشیدگی موج ۵ روی مرز ۱۶۱.۸٪ موج ۳ قرار دارد؛ آماده واکنش سریع باشید.');
        }
        if (ratio53 >= 2.0) {
          warnings.push('هشدار جلسه ۱۸ (جدول ۱۱.۱۱–۱۲): موج ۵ بیش از ۲۰۰٪ موج ۳ امتداد یافته است؛ سیو سود فوری توصیه می‌شود.');
        }
      } else if (ratio21 < 0.383 && ratio31 < 1.0) {
        extendedWave = 'WAVE_1';
        severity = 'MODERATE';
        extensionLabelFa = 'کشیدگی تاییدشده موج ۱ (اصلاح موج ۲ < ۳۸.۲٪ و موج ۳ کوتاه‌تر از ۱)؛ احتمال تداخل موج ۴';
      } else if (ratio31 >= 1.618 && ratio43 >= 0.383) {
        extensionUnconfirmedReasonFa = `موج ۳ ≥ ۱۶۱.۸٪ موج ۱ اما اصلاح موج ۴ (${(ratio43 * 100).toFixed(1)}٪) ≥ ۳۸.۲٪ است؛ کشیدگی موج ۳ تایید قطعی ندارد (جدول ۱۱).`;
        warnings.push(extensionUnconfirmedReasonFa);
      } else if (ratio31 < 1.0 && ratio21 >= 0.383) {
        extensionUnconfirmedReasonFa = `موج ۲ (${(ratio21 * 100).toFixed(1)}٪) ≥ ۳۸.۲٪ است؛ کشیدگی موج ۱ بدون تایید قطعی باقی می‌ماند (جدول ۱۱).`;
        warnings.push(extensionUnconfirmedReasonFa);
      }
    }

    const lastPrice = candles.length > 0 ? candles[candles.length - 1].close : verts[verts.length - 1]?.price ?? 0;
    const cleanParent = parentWaveLabel.replace(/[()VW\s]/g, '').toUpperCase();
    const isTriangle =
      scenario.patternType === 'TRIANGLE_CONVERGING' || scenario.patternType === 'TRIANGLE_EXPANDING';
    const endingTriangleTriggered = isTriangle && cleanParent.includes('5');
    const isTerminalOrEndingDiag =
      scenario.patternType === 'TERMINAL' ||
      scenario.patternType === 'ENDING_DIAGONAL' ||
      scenario.patternType === 'ANTI_DIAGONAL';

    let trailingStopStage: ExtensionTmvTrailingReport['trailingStopStage'] = 'INITIAL_BELOW_WAVE_2';
    let trailingStopLabelFa = 'حد ضرر اولیه زیر انتهای موج ۲';
    let trailingStopDescFa = 'تا پیش از لمس TMV Prime (سقف موج ۱)، حد ضرر در کف موج ۲ حفظ شود.';
    let trailingLockPct: number | null = null;
    let trailingStopStatus: ExtensionTmvTrailingReport['trailingStopStatus'] = 'ACTIVE';

    const w2Anchor = verts[2]?.price ?? verts[0]?.price ?? lastPrice;
    const ret618Stop =
      verts.length >= 2
        ? verts[1].price - sign * Math.abs(verts[1].price - verts[0].price) * 0.618
        : w2Anchor;
    const proj100Stop =
      tmvIdeal ??
      (verts.length >= 3 ? verts[2].price + sign * Math.abs(verts[1].price - verts[0].price) : lastPrice);

    let trailingStopPrice: number | null =
      verts.length >= 2 ? roundPrice(isBull ? w2Anchor * 0.995 : w2Anchor * 1.005) : null;

    if (verts.length < 2) {
      trailingStopStatus = 'INACTIVE_WARNING';
      warnings.push('هشدار NO_TRAILING_STOP (جدول ۱۴): استاپ متحرک فعال نیست؛ حد ابطال تعیین نشده است.');
    }

    const hitPrice = (lvl?: number) =>
      lvl !== undefined && (isBull ? lastPrice >= lvl : lastPrice <= lvl);

    if (extendedWave === 'WAVE_5') {
      trailingStopStage = 'IMMEDIATE_PROFIT_TAKING';
      trailingStopStatus = 'IMMEDIATE_EXIT';
      trailingStopPrice = roundPrice(lastPrice);
      trailingStopLabelFa = 'سیو سود فوری (کشیدگی موج ۵)';
      trailingStopDescFa = 'موج ۵ وارد فاز کشیدگی پرریسک شده است؛ حد ضرر را بلافاصله روی قیمت فعلی/زیر کف موج ۴ قرار دهید.';
      trailingLockPct = 2;
    } else if (endingTriangleTriggered || isTerminalOrEndingDiag) {
      trailingStopStage = 'IMMEDIATE_PROFIT_TAKING';
      trailingStopStatus = 'IMMEDIATE_EXIT';
      trailingStopPrice = roundPrice(isBull ? lastPrice * 0.98 : lastPrice * 1.02);
      trailingStopLabelFa = endingTriangleTriggered
        ? 'سیو سود فوری (مثلث پایانی — جدول ۱۴.۱۲)'
        : scenario.patternType === 'TERMINAL'
        ? 'سیو سود فوری (الگوی ترمینال — جدول ۱۴.۱۰)'
        : 'سیو سود فوری (قطر پایانی — جدول ۱۴.۱۱)';
      trailingStopDescFa = 'در انتهای ترمینال، قطر پایانی یا مثلث پایانی برگشت تند قیمتی رخ می‌دهد؛ خروج پله‌ای و قفل سود انجام شود.';
      trailingLockPct = 3;
    } else if (hitPrice(tmvAlternate)) {
      trailingStopStage = 'BELOW_100_PROJECTION';
      trailingStopStatus = 'ACTIVE';
      trailingStopPrice = roundPrice(
        isBull ? Math.max(lastPrice * 0.95, proj100Stop * 0.995) : Math.min(lastPrice * 1.05, proj100Stop * 1.005)
      );
      trailingStopLabelFa = 'انتقال حد ضرر زیر ۱۰۰٪ پروجکشن / ۵٪ زیر قیمت (TMV Alt hit)';
      trailingStopDescFa = 'هدف TMV Alternate (۱۶۱.۸٪) تاچ شده است؛ استاپ ۵٪ زیر قیمت یا زیر ۱۰۰٪ پروجکشن تثبیت شود.';
      trailingLockPct = 5;
    } else if (hitPrice(tmvIdeal)) {
      trailingStopStage = 'BELOW_618_RETRACEMENT';
      trailingStopStatus = 'ACTIVE';
      trailingStopPrice = roundPrice(
        isBull ? Math.max(lastPrice * 0.93, ret618Stop) : Math.min(lastPrice * 1.07, ret618Stop)
      );
      trailingStopLabelFa = 'انتقال حد ضرر زیر ۶۱.۸٪ رتریسمنت / ۷٪ زیر قیمت (TMV Ideal hit)';
      trailingStopDescFa = 'هدف TMV Ideal (۱۰۰٪ پروجکشن) لمس شده است؛ معامله بدون ریسک و استاپ ۷٪ زیر قیمت یا زیر ۶۱.۸٪ منتقل شود.';
      trailingLockPct = 7;
    } else if (hitPrice(tmvPrime)) {
      trailingStopStage = 'BELOW_WAVE_2';
      trailingStopStatus = 'ACTIVE';
      trailingStopPrice = roundPrice(
        isBull
          ? Math.max(lastPrice * 0.9, w2Anchor * 0.995)
          : Math.min(lastPrice * 1.1, w2Anchor * 1.005)
      );
      trailingStopLabelFa = 'انتقال حد ضرر زیر موج ۲ / ۱۰٪ زیر قیمت (TMV Prime hit)';
      trailingStopDescFa = 'قیمت از سقف موج قبلی (TMV Prime) عبور کرده است؛ استاپ ۱۰٪ زیر قیمت یا زیر انتهای موج ۲ تثبیت شود.';
      trailingLockPct = 10;
    }

    const partialProfitPlanFa = [
      'پله اول سیو سود در ۱۰۰٪ TMV (Ideal): فروش ۵۰٪ حجم موقعیت و انتقال استاپ به سر‌به‌سر / ۶۱.۸٪ (جدول ۱۱.۵).',
      'پله دوم سیو سود در ۱۶۱.۸٪ TMV (Alternate): فروش ۵۰٪ باقیمانده یا قفل سود با استاپ متحرک ۵٪ (جدول ۱۱.۶).'
    ];

    return {
      extendedWave,
      severity,
      extensionLabelFa,
      extensionUnconfirmedReasonFa,
      isTerminalFromW3ExtOverlap,
      trailingStopStage,
      trailingStopPrice,
      trailingStopStatus,
      trailingStopLabelFa,
      trailingStopDescFa,
      trailingLockPct,
      partialProfitPlanFa,
      endingTriangleTriggered,
      warnings
    };
  }

  /**
   * Session 18 (§2.1, T-18.1..4):
   * Relative Wave Extension classifier: compares wave lengths against each other.
   * >= 161.8% relative dominance marks extension; equal waves -> NONE.
   */
  public static evaluateRelativeWaveExtension(params: {
    wave1Len: number;
    wave3Len: number;
    wave5Len: number;
  }): {
    extendedWave: 'WAVE_1' | 'WAVE_3' | 'WAVE_5' | null;
    rarity: 'COMMON' | 'LESS_COMMON' | 'RARE' | 'NONE';
    dominantRatioPct: number;
    reasonFa: string;
  } {
    const w1 = Math.max(0.0001, Math.abs(params.wave1Len));
    const w3 = Math.max(0.0001, Math.abs(params.wave3Len));
    const w5 = Math.max(0.0001, Math.abs(params.wave5Len));

    const r1vs3 = (w1 / w3) * 100;
    const r3vs1 = (w3 / w1) * 100;
    const r5vs3 = (w5 / w3) * 100;

    if (r3vs1 >= 161.8 && w3 >= w1 && w3 >= w5) {
      return {
        extendedWave: 'WAVE_3',
        rarity: 'COMMON',
        dominantRatioPct: Math.round(r3vs1 * 10) / 10,
        reasonFa: `کشیدگی موج ۳ (${Math.round(r3vs1)}٪ موج ۱ — رایج‌ترین حالت کشیدگی).`
      };
    }
    if (r1vs3 >= 161.8 && w1 >= w3 && w1 >= w5) {
      return {
        extendedWave: 'WAVE_1',
        rarity: 'LESS_COMMON',
        dominantRatioPct: Math.round(r1vs3 * 10) / 10,
        reasonFa: `کشیدگی موج ۱ (${Math.round(r1vs3)}٪ موج ۳ — موج اول فراتر از شخصیت معمول حرکت کرده است).`
      };
    }
    if (r5vs3 >= 161.8 && w5 >= w3 && w5 >= w1) {
      return {
        extendedWave: 'WAVE_5',
        rarity: 'RARE',
        dominantRatioPct: Math.round(r5vs3 * 10) / 10,
        reasonFa: `کشیدگی موج ۵ (${Math.round(r5vs3)}٪ موج ۳ — نادر و همراه با زنگ خطر برگشت).`
      };
    }
    return {
      extendedWave: null,
      rarity: 'NONE',
      dominantRatioPct: 100,
      reasonFa: 'همه امواج هم‌اندازه یا متعادل هستند؛ کشیدگی خاصی وجود ندارد.'
    };
  }

  /**
   * Session 18 (§2.2 & §2.5, T-18.5..7, T-18.14..16):
   * Wave 1 Extension confirmation:
   * - Requires prior correction reference (not absolute bottom) + 100% coverage of prior move + W2 < 38.2%
   * - Consequences: W3 < 100% W1, W4 overlaps W1 (Terminal tendency), W5 short.
   */
  public static evaluateWave1Extension(params: {
    afterCorrection: boolean;
    priorMoveCoveragePct: number;
    wave2RetracePct: number;
    fromAbsoluteBottom?: boolean;
  }): {
    status: 'CONFIRMED' | 'BORDERLINE' | 'UNCONFIRMED_NO_REFERENCE' | 'NOT_CONFIRMED';
    extended: boolean;
    consequencesFa: string[];
    reasonFa: string;
  } {
    if (params.fromAbsoluteBottom || !params.afterCorrection) {
      return {
        status: 'UNCONFIRMED_NO_REFERENCE',
        extended: false,
        consequencesFa: [],
        reasonFa: 'موج ۱ از کف مطلق شروع شده و مرجع قبلی ندارد؛ کشیدگی موج ۱ قابل تشخیص نیست.'
      };
    }
    if (params.priorMoveCoveragePct < 100 - 1e-6) {
      return {
        status: 'NOT_CONFIRMED',
        extended: false,
        consequencesFa: [],
        reasonFa: 'موج ۱ هنوز ۱۰۰٪ حرکت قبلی را پوشش نداده است؛ کشیدگی موج ۱ تأیید نمی‌شود.'
      };
    }
    if (Math.abs(params.wave2RetracePct - 38.2) <= 0.1) {
      return {
        status: 'BORDERLINE',
        extended: true,
        consequencesFa: [
          'موج ۳ کوتاه‌تر از ۱۰۰٪ موج ۱',
          'احتمال ورود موج ۴ به محدوده موج ۱ (ترمینال)',
          'کوتاه‌شدگی موج ۵'
        ],
        reasonFa: 'اصلاح موج ۲ دقیقاً روی مرز ۳۸.۲٪ است؛ کشیدگی موج ۱ مرزی (تأیید با احتیاط).'
      };
    }
    if (params.wave2RetracePct < 38.2) {
      return {
        status: 'CONFIRMED',
        extended: true,
        consequencesFa: [
          'موج ۳ کوتاه‌تر از ۱۰۰٪ موج ۱ می‌شود',
          'موج ۴ احتمالاً وارد محدوده ۱ می‌شود (ترمینال)',
          'موج ۵ کوتاه می‌شود'
        ],
        reasonFa: `کشیدگی موج ۱ تأیید شد (پوشش ${params.priorMoveCoveragePct}٪ و اصلاح موج ۲=${params.wave2RetracePct}٪ < ۳۸.۲٪).`
      };
    }
    return {
      status: 'NOT_CONFIRMED',
      extended: false,
      consequencesFa: [],
      reasonFa: `اصلاح موج ۲ (${params.wave2RetracePct}٪) بیش از ۳۸.۲٪ است؛ کشیدگی موج ۱ تأیید نمی‌شود.`
    };
  }

  /**
   * Session 18 (§2.3 & §2.6, T-18.8..10, T-18.17..19):
   * Wave 3 Extension confirmation:
   * - Requires W3 > 161.8% W1 and W4 < 38.2% W3 (BORDERLINE at 38.2%; >38.2% not confirmed)
   * - W3 > 261.8% -> SEVERE
   */
  public static evaluateWave3Extension(params: {
    wave3PctOf1: number;
    wave4RetracePct: number;
  }): {
    status: 'CONFIRMED' | 'BORDERLINE' | 'NOT_CONFIRMED';
    extended: boolean;
    severity: 'MODERATE' | 'STRONG' | 'SEVERE' | 'NONE';
    trailingStopRequired: boolean;
    reasonFa: string;
  } {
    if (params.wave3PctOf1 <= 161.8 + 1e-6) {
      return {
        status: 'NOT_CONFIRMED',
        extended: false,
        severity: 'NONE',
        trailingStopRequired: false,
        reasonFa: `موج ۳ (${params.wave3PctOf1}٪) بیشتر از ۱۶۱.۸٪ موج ۱ نیست؛ کشیدگی موج ۳ تأیید نمی‌شود.`
      };
    }
    if (params.wave4RetracePct > 38.2 + 0.1) {
      return {
        status: 'NOT_CONFIRMED',
        extended: false,
        severity: 'NONE',
        trailingStopRequired: false,
        reasonFa: `اصلاح موج ۴ (${params.wave4RetracePct}٪) بیشتر از ۳۸.۲٪ است؛ کشیدگی موج ۳ تأیید نمی‌شود.`
      };
    }
    const severity: 'MODERATE' | 'STRONG' | 'SEVERE' =
      params.wave3PctOf1 >= 261.8
        ? 'SEVERE'
        : params.wave3PctOf1 >= 200
        ? 'STRONG'
        : 'MODERATE';
    if (Math.abs(params.wave4RetracePct - 38.2) <= 0.1) {
      return {
        status: 'BORDERLINE',
        extended: true,
        severity,
        trailingStopRequired: true,
        reasonFa: `اصلاح موج ۴ روی مرز ۳۸.۲٪ است؛ کشیدگی موج ۳ مرزی (${severity}).`
      };
    }
    return {
      status: 'CONFIRMED',
      extended: true,
      severity,
      trailingStopRequired: true,
      reasonFa:
        severity === 'SEVERE'
          ? `کشیدگی شدید موج ۳ (${params.wave3PctOf1}٪ > ۲۶۱.۸٪) و موج ۴=${params.wave4RetracePct}٪ < ۳۸.۲٪ — Trailing Stop ضروری است.`
          : `کشیدگی موج ۳ (${params.wave3PctOf1}٪ > ۱۶۱.۸٪ و موج ۴ < ۳۸.۲٪) تأیید شد — احتمال کوتاه‌شدگی موج ۵.`
    };
  }

  /**
   * Session 18 (§2.4 & §2.7, T-18.11..13, T-18.20..22):
   * Wave 5 Extension confirmation:
   * - < 161.8% -> NONE
   * - = 161.8% -> BORDERLINE
   * - > 161.8% -> EXTENDED
   * - > 200% -> SEVERE_ALARM (danger bell: imminent drop, profit taking required)
   * - > 261.8% -> EXTREME_SEVERE
   */
  public static evaluateWave5Extension(params: {
    wave5PctOf3: number;
  }): {
    status: 'NONE' | 'BORDERLINE' | 'EXTENDED' | 'SEVERE_ALARM' | 'EXTREME_SEVERE';
    extended: boolean;
    dangerBell: boolean;
    takeProfitRequired: boolean;
    reasonFa: string;
  } {
    const pct = params.wave5PctOf3;
    if (Math.abs(pct - 161.8) <= 0.1) {
      return {
        status: 'BORDERLINE',
        extended: true,
        dangerBell: false,
        takeProfitRequired: true,
        reasonFa: 'موج ۵ دقیقاً روی مرز ۱۶۱.۸٪ موج ۳ است (مرزی) — آماده سیو سود باشید.'
      };
    }
    if (pct < 161.8) {
      return {
        status: 'NONE',
        extended: false,
        dangerBell: false,
        takeProfitRequired: false,
        reasonFa: `موج ۵ (${pct}٪) زیر ۱۶۱.۸٪ موج ۳ است؛ کشیدگی موج ۵ رخ نداده است.`
      };
    }
    if (pct > 261.8) {
      return {
        status: 'EXTREME_SEVERE',
        extended: true,
        dangerBell: true,
        takeProfitRequired: true,
        reasonFa: `کشیدگی بسیار شدید موج ۵ (${pct}٪ > ۲۶۱.۸٪ موج ۳) — هشدار ریزش شدید و خروج فوری!`
      };
    }
    if (pct > 200) {
      return {
        status: 'SEVERE_ALARM',
        extended: true,
        dangerBell: true,
        takeProfitRequired: true,
        reasonFa: `زنگ خطر کشیدگی شدید موج ۵ (${pct}٪ > ۲۰۰٪ موج ۳) — هر لحظه امکان ریزش وجود دارد؛ سیو سود ضروری است.`
      };
    }
    return {
      status: 'EXTENDED',
      extended: true,
      dangerBell: false,
      takeProfitRequired: true,
      reasonFa: `کشیدگی موج ۵ (${pct}٪ > ۱۶۱.۸٪ موج ۳) — مدیریت معامله و سیو سود پله‌ای توصیه می‌شود.`
    };
  }

  /**
   * Session 18 (§2.8, §2.10, §2.11, §2.12, T-18.23..25, T-18.29..34):
   * Calculates TMV Prime (Wave 1 high/low), TMV Ideal (100% 3-pt projection Z + (Y-X)),
   * TMV Alternate (161.8% and 261.8% projection), and rejects Alternate < 100%.
   */
  public static evaluateTmvTargets(params: {
    x: number;
    y: number;
    z: number;
    direction?: 'BULLISH' | 'BEARISH';
    alternateRatioPct?: number;
  }): {
    isValid: boolean;
    tmvPrime: number;
    tmvIdeal100: number;
    tmvAlternate127: number;
    tmvAlternate1618: number;
    tmvAlternate2618: number;
    selectedAlternatePrice: number | null;
    reasonFa: string;
  } {
    const dir = params.direction ?? (params.y >= params.x ? 'BULLISH' : 'BEARISH');
    const signedMove = params.y - params.x; // positive in bullish, negative in bearish
    const tmvPrime = roundPrice(params.y);
    const tmvIdeal100 = roundPrice(params.z + signedMove);
    const tmvAlternate127 = roundPrice(params.z + signedMove * 1.27);
    const tmvAlternate1618 = roundPrice(params.z + signedMove * 1.618);
    const tmvAlternate2618 = roundPrice(params.z + signedMove * 2.618);

    const reqAlt = params.alternateRatioPct ?? 161.8;
    if (reqAlt < 100) {
      return {
        isValid: false,
        tmvPrime,
        tmvIdeal100,
        tmvAlternate127,
        tmvAlternate1618,
        tmvAlternate2618,
        selectedAlternatePrice: null,
        reasonFa: `نسبت TMV Alternate (${reqAlt}٪) کمتر از ۱۰۰٪ نامعتبر است.`
      };
    }

    const selectedAlternatePrice = roundPrice(params.z + signedMove * (reqAlt / 100));
    return {
      isValid: true,
      tmvPrime,
      tmvIdeal100,
      tmvAlternate127,
      tmvAlternate1618,
      tmvAlternate2618,
      selectedAlternatePrice,
      reasonFa:
        dir === 'BULLISH'
          ? `اهداف صعودی TMV: Prime=${tmvPrime} (سقف موج ۱) ← Ideal=${tmvIdeal100} (۱۰۰٪) ← Alt=${tmvAlternate1618} (۱۶۱.۸٪).`
          : `اهداف نزولی TMV: Prime=${tmvPrime} (کف موج ۱) ← Ideal=${tmvIdeal100} (۱۰۰٪) ← Alt=${tmvAlternate1618} (۱۶۱.۸٪).`
    };
  }

  /**
   * Session 18 (§2.9, T-18.26..28):
   * PRZ (Potential Reversal Zone) classifier:
   * - 61.8% -> Wave 2 reversal zone
   * - 78.6% -> Wave 2 accelerated reversal zone
   * - 38.2% -> Wave 4 reversal zone
   */
  public static evaluatePrzReversalZone(params: {
    retracementPct: number;
  }): {
    zoneType: 'WAVE_2_PRZ' | 'WAVE_2_ACCELERATED_PRZ' | 'WAVE_4_PRZ' | 'OTHER_PRZ';
    expectedWave: '2' | '4' | 'UNKNOWN';
    isAcceleratedReversal: boolean;
    distinctionFa: string;
    reasonFa: string;
  } {
    const r = params.retracementPct;
    const distinctionFa =
      'TMV هدف حرکتی موج است که قیمت برای رسیدن به آن حرکت می‌کند؛ PRZ محدوده پرپتانسیل چرخش است که قیمت ممکن است در آن برگردد.';
    if (Math.abs(r - 78.6) <= 1.5) {
      return {
        zoneType: 'WAVE_2_ACCELERATED_PRZ',
        expectedWave: '2',
        isAcceleratedReversal: true,
        distinctionFa,
        reasonFa: 'PRZ روی ۷۸.۶٪: محدوده چرخش موج ۲ همراه با شتاب‌گیری قیمت.'
      };
    }
    if (Math.abs(r - 61.8) <= 1.5) {
      return {
        zoneType: 'WAVE_2_PRZ',
        expectedWave: '2',
        isAcceleratedReversal: false,
        distinctionFa,
        reasonFa: 'PRZ روی ۶۱.۸٪: محدوده کلاسیک چرخش موج ۲.'
      };
    }
    if (Math.abs(r - 38.2) <= 1.5) {
      return {
        zoneType: 'WAVE_4_PRZ',
        expectedWave: '4',
        isAcceleratedReversal: false,
        distinctionFa,
        reasonFa: 'PRZ روی ۳۸.۲٪: محدوده چرخش متداول موج ۴.'
      };
    }
    return {
      zoneType: 'OTHER_PRZ',
      expectedWave: 'UNKNOWN',
      isAcceleratedReversal: false,
      distinctionFa,
      reasonFa: `PRZ روی ${r}٪: محدوده بازگشت غیرکلاسیک نیازمند هم‌پوشانی با حمایت/مقاومت.`
    };
  }

  /**
   * Session 18 (§2.13, T-18.35..37):
   * Explicit TMV-based Trailing Stop progression helper.
   */
  public static evaluateTmvTrailingStopStep(params: {
    tmvPrimeHit?: boolean;
    tmvIdealHit?: boolean;
    tmvAlternateHit?: boolean;
    wave5Extended?: boolean;
    wave2Low?: number;
    ret618Level?: number;
    proj100Level?: number;
    currentPrice?: number;
  }): {
    stage:
      | 'INITIAL_BELOW_WAVE_2'
      | 'BELOW_WAVE_2'
      | 'BELOW_618_RETRACEMENT'
      | 'BELOW_100_PROJECTION'
      | 'IMMEDIATE_PROFIT_TAKING';
    action: 'HOLD_INITIAL_STOP' | 'TRAIL_STOP' | 'IMMEDIATE_PROFIT_TAKING';
    stopBasisFa: string;
    suggestedStopPrice: number | null;
  } {
    if (params.wave5Extended) {
      return {
        stage: 'IMMEDIATE_PROFIT_TAKING',
        action: 'IMMEDIATE_PROFIT_TAKING',
        stopBasisFa: 'کشیدگی موج ۵: سیو سود فوری و خروج یا بستن استاپ روی قیمت فعلی.',
        suggestedStopPrice: params.currentPrice !== undefined ? roundPrice(params.currentPrice) : null
      };
    }
    if (params.tmvAlternateHit) {
      return {
        stage: 'BELOW_100_PROJECTION',
        action: 'TRAIL_STOP',
        stopBasisFa: 'عبور از TMV Alternate (۱۶۱.۸٪): انتقال استاپ به زیر ۱۰۰٪ پروجکشن.',
        suggestedStopPrice: params.proj100Level !== undefined ? roundPrice(params.proj100Level) : null
      };
    }
    if (params.tmvIdealHit) {
      return {
        stage: 'BELOW_618_RETRACEMENT',
        action: 'TRAIL_STOP',
        stopBasisFa: 'عبور از TMV Ideal (۱۰۰٪): انتقال استاپ به زیر ۶۱.۸٪ رتریسمنت.',
        suggestedStopPrice: params.ret618Level !== undefined ? roundPrice(params.ret618Level) : null
      };
    }
    if (params.tmvPrimeHit) {
      return {
        stage: 'BELOW_WAVE_2',
        action: 'TRAIL_STOP',
        stopBasisFa: 'عبور از TMV Prime (سقف موج ۱): انتقال استاپ به زیر انتهای موج ۲.',
        suggestedStopPrice: params.wave2Low !== undefined ? roundPrice(params.wave2Low) : null
      };
    }
    return {
      stage: 'INITIAL_BELOW_WAVE_2',
      action: 'HOLD_INITIAL_STOP',
      stopBasisFa: 'ورود روی ۶۱.۸٪ موج ۲: حد ضرر اولیه زیر کف موج ۲ قرار گیرد.',
      suggestedStopPrice: params.wave2Low !== undefined ? roundPrice(params.wave2Low) : null
    };
  }

  /**
   * Session 18 Contract CLI JSON in/out handler (017-wave-extension-tmv-engine).
   */
  public static runSession18ExtensionTmvCli(requestJson: string): string {
    try {
      const req = JSON.parse(requestJson) as {
        action:
          | 'detect_relative_extension'
          | 'evaluate_wave1_extension'
          | 'evaluate_wave3_extension'
          | 'evaluate_wave5_extension'
          | 'calculate_tmv'
          | 'evaluate_prz'
          | 'evaluate_trailing';
        payload: Record<string, unknown>;
      };

      let result: unknown;
      if (req.action === 'detect_relative_extension') {
        result = PatternEngines.evaluateRelativeWaveExtension({
          wave1Len: Number(req.payload?.wave1Len ?? 100),
          wave3Len: Number(req.payload?.wave3Len ?? 100),
          wave5Len: Number(req.payload?.wave5Len ?? 100)
        });
      } else if (req.action === 'evaluate_wave1_extension') {
        result = PatternEngines.evaluateWave1Extension({
          afterCorrection: Boolean(req.payload?.afterCorrection),
          priorMoveCoveragePct: Number(req.payload?.priorMoveCoveragePct ?? 100),
          wave2RetracePct: Number(req.payload?.wave2RetracePct ?? 30),
          fromAbsoluteBottom: Boolean(req.payload?.fromAbsoluteBottom)
        });
      } else if (req.action === 'evaluate_wave3_extension') {
        result = PatternEngines.evaluateWave3Extension({
          wave3PctOf1: Number(req.payload?.wave3PctOf1 ?? 200),
          wave4RetracePct: Number(req.payload?.wave4RetracePct ?? 30)
        });
      } else if (req.action === 'evaluate_wave5_extension') {
        result = PatternEngines.evaluateWave5Extension({
          wave5PctOf3: Number(req.payload?.wave5PctOf3 ?? 170)
        });
      } else if (req.action === 'calculate_tmv') {
        result = PatternEngines.evaluateTmvTargets({
          x: Number(req.payload?.x ?? 100),
          y: Number(req.payload?.y ?? 200),
          z: Number(req.payload?.z ?? 150),
          direction: req.payload?.direction as 'BULLISH' | 'BEARISH' | undefined,
          alternateRatioPct:
            req.payload?.alternateRatioPct !== undefined
              ? Number(req.payload.alternateRatioPct)
              : undefined
        });
      } else if (req.action === 'evaluate_prz') {
        result = PatternEngines.evaluatePrzReversalZone({
          retracementPct: Number(req.payload?.retracementPct ?? 61.8)
        });
      } else if (req.action === 'evaluate_trailing') {
        result = PatternEngines.evaluateTmvTrailingStopStep({
          tmvPrimeHit: Boolean(req.payload?.tmvPrimeHit),
          tmvIdealHit: Boolean(req.payload?.tmvIdealHit),
          tmvAlternateHit: Boolean(req.payload?.tmvAlternateHit),
          wave5Extended: Boolean(req.payload?.wave5Extended),
          wave2Low: req.payload?.wave2Low !== undefined ? Number(req.payload.wave2Low) : undefined,
          ret618Level: req.payload?.ret618Level !== undefined ? Number(req.payload.ret618Level) : undefined,
          proj100Level: req.payload?.proj100Level !== undefined ? Number(req.payload.proj100Level) : undefined,
          currentPrice: req.payload?.currentPrice !== undefined ? Number(req.payload.currentPrice) : undefined
        });
      } else {
        return JSON.stringify({
          status: 'error',
          feature: '017-wave-extension-tmv-engine',
          error: `Unsupported CLI action: ${String(req.action)}`
        });
      }

      return JSON.stringify({
        status: 'ok',
        feature: '017-wave-extension-tmv-engine',
        action: req.action,
        result
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        feature: '017-wave-extension-tmv-engine',
        error: err instanceof Error ? err.message : 'Invalid JSON payload'
      });
    }
  }

  /**
   * Step 0 Pre-Flight Check (Tables 1 & 2):
   * Validates candle feed integrity (empty, <10 candles, <=10% NaN forward-fill vs >10% error,
   * duplicate/out-of-order timestamps, zero price movement, >50% Doji rate, negative prices, high < low,
   * <30 days incomplete history warning, >20 years monthly compression warning) and recommends start TF.
   */
  public static validateInputData(candles: Candle[], timeframe: string): InputDataValidationReport {
    const errors: string[] = [];
    const warnings: string[] = [];
    const historyWarnings: string[] = [];

    if (!candles || candles.length === 0) {
      return {
        valid: false,
        candleCount: 0,
        nanCount: 0,
        nanPct: 0,
        forwardFilledCount: 0,
        historySpanDays: 0,
        dojiPct: 0,
        recommendedStartTf: '1W',
        errors: ['داده کندلی خالی است؛ حداقل ۱۰ کندل معتبر برای آغاز شمارش مورد نیاز است (جدول ۱.۲).'],
        warnings: [],
        historyWarnings: []
      };
    }

    if (candles.length < 10) {
      errors.push(`تعداد کندل‌ها (${candles.length}) کمتر از حداقل ۱۰ کندل برای تشخیص پیوت است (جدول ۱.۱).`);
    }

    let nanCount = 0;
    let firstCandleHasNan = false;
    let forwardFilledCount = 0;
    let hasNegative = false;
    let hasHighLowInv = false;
    let hasDuplicateTs = false;
    let hasOutOfOrderTs = false;
    let zeroVolumeCount = 0;
    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let dojiCount = 0;
    const validPrices: number[] = [];
    const seenTimestamps = new Set<number>();

    const workingCopy: Candle[] = candles.map(c => ({ ...c }));

    for (let i = 0; i < workingCopy.length; i++) {
      const c = workingCopy[i];
      if (Number.isFinite(c.timestamp)) {
        if (seenTimestamps.has(c.timestamp)) hasDuplicateTs = true;
        seenTimestamps.add(c.timestamp);
      }
      if (i > 0 && c.timestamp < workingCopy[i - 1].timestamp) {
        hasOutOfOrderTs = true;
      }
    }

    // Auto-sort out-of-order timestamps chronologically (Table 1.6 / 1.9 edge case)
    if (hasOutOfOrderTs) {
      workingCopy.sort((a, b) => a.timestamp - b.timestamp);
      warnings.push('ترتیب زمانی کندل‌ها خارج از نظم صعودی بود و به‌صورت خودکار مرتب‌سازی شد (جدول ۱.۶).');
    }

    const sanitizedCandles: Candle[] = [];
    let lastValidCandle: Candle | null = null;

    for (let i = 0; i < workingCopy.length; i++) {
      const c = workingCopy[i];
      const isInvalidNum =
        !Number.isFinite(c.open) ||
        !Number.isFinite(c.high) ||
        !Number.isFinite(c.low) ||
        !Number.isFinite(c.close) ||
        !Number.isFinite(c.timestamp);

      let cleanBar = { ...c };
      if (isInvalidNum) {
        nanCount++;
        if (lastValidCandle) {
          forwardFilledCount++;
          cleanBar = {
            ...lastValidCandle,
            time: c.time || lastValidCandle.time,
            timestamp: Number.isFinite(c.timestamp) ? c.timestamp : lastValidCandle.timestamp + 86400000
          };
        } else {
          firstCandleHasNan = true;
        }
      } else {
        lastValidCandle = cleanBar;
        validPrices.push(cleanBar.close);
        minPrice = Math.min(minPrice, cleanBar.low);
        maxPrice = Math.max(maxPrice, cleanBar.high);
      }

      if (cleanBar.volume === 0 || !Number.isFinite(cleanBar.volume)) {
        zeroVolumeCount++;
        cleanBar.volume = 0;
      }

      if (cleanBar.open <= 0 || cleanBar.high <= 0 || cleanBar.low <= 0 || cleanBar.close <= 0) {
        hasNegative = true;
      }
      if (cleanBar.high < cleanBar.low) {
        hasHighLowInv = true;
      }

      const range = Math.max(1e-9, cleanBar.high - cleanBar.low);
      const body = Math.abs(cleanBar.close - cleanBar.open);
      if (
        body / range < 0.08 ||
        (cleanBar.open === cleanBar.high && cleanBar.high === cleanBar.low && cleanBar.low === cleanBar.close)
      ) {
        dojiCount++;
      }
      sanitizedCandles.push(cleanBar);
    }

    const nanPct = Math.round((nanCount / candles.length) * 1000) / 10;
    if (nanCount > 0) {
      if (nanPct > 10 || firstCandleHasNan) {
        errors.push(`تعداد یا جایگاه مقادیر نامعتبر NaN (${nanCount} مورد، ${nanPct}٪) قابل جایگزینی امن نیست (جدول ۱.۳).`);
      } else {
        warnings.push(`${nanCount} مقدار NaN (${nanPct}٪ ≤ ۱۰٪) شناسایی و با Forward-fill جایگزین شد (جدول ۱.۴).`);
      }
    }

    if (hasNegative) errors.push('قیمت منفی یا صفر در تاریخچه کندل‌ها مجاز نیست (جدول ۱.۹).');
    if (hasHighLowInv) errors.push('در برخی کندل‌ها سقف کندل پایین‌تر از کف ثبت شده است (High < Low — جدول ۱.۱۰).');
    if (hasDuplicateTs) {
      errors.push('برچسب زمانی تکراری در کندل‌ها وجود دارد (Duplicate timestamps — جدول ۱.۵).');
    }

    const distinctCloses = new Set(validPrices).size;
    if (distinctCloses <= 1 || (maxPrice !== -Infinity && maxPrice - minPrice <= 1e-6)) {
      errors.push('نوسان قیمتی صفر (No price movement)؛ بازار کاملاً متوقف است (جدول ۱.۴ / ۱.۷).');
    }

    const hasZeroVolumeCandles = zeroVolumeCount > 0;
    if (hasZeroVolumeCandles) {
      warnings.push(`${zeroVolumeCount} کندل با حجم صفر شناسایی شد (شمارش معتبر است؛ در محاسبه حجم نادیده گرفته می‌شوند — جدول ۱.۷).`);
    }

    const dojiPct = Math.round((dojiCount / candles.length) * 100);
    if (dojiCount === candles.length) {
      errors.push('تمام کندل‌ها دوجی مطلق بدون نوسان قیمت هستند (جدول ۱.۷).');
    } else if (dojiPct > 50) {
      warnings.push(`نرخ کندل‌های دوجی/خنثی (${dojiPct}٪) بیش از ۵۰٪ است؛ نویز حرکتی بالا و تایم‌فریم نامناسب (جدول ۱.۸).`);
    }

    const firstTs = sanitizedCandles[0]?.timestamp ?? 0;
    const lastTs = sanitizedCandles[sanitizedCandles.length - 1]?.timestamp ?? 0;
    const historySpanDays = Math.max(1, Math.round((lastTs - firstTs) / 86400000));

    // Table 1.11 (>10 years -> 1W compressed monthly), 1.12 (<1 year -> 1W), <6 months -> 1D
    let recommendedStartTf: '1D' | '1W' | '1M' = '1W';
    let recommendedStartReasonFa = 'تاریخچه متعادل — تایم‌فریم هفتگی یا ماهانه مناسب آغاز شمارش است.';
    if (historySpanDays < 180) {
      recommendedStartTf = '1D';
      recommendedStartReasonFa = 'تاریخچه کمتر از ۶ ماه است؛ شروع از تایم‌فریم 1D توصیه می‌شود.';
    } else if (historySpanDays < 365) {
      recommendedStartTf = '1W';
      recommendedStartReasonFa = 'دیتای کمتر از ۱ سال: کف مطلق در تایم ماهانه قابل تشخیص نیست؛ از هفتگی (1W) شروع کنید (جدول ۱.۱۲).';
    } else if (historySpanDays > 3650) {
      recommendedStartTf = '1W';
      recommendedStartReasonFa = 'دیتای بیش از ۱۰ سال: تایم‌فریم ماهانه ممکن است بیش‌ازحد فشرده باشد؛ از هفتگی (1W) شروع کنید (جدول ۱.۱۱).';
    } else if (historySpanDays > 1825) {
      recommendedStartTf = '1M';
      recommendedStartReasonFa = 'تاریخچه ۵ تا ۱۰ ساله — مناسب شناسایی کف مطلق کلان در 1M.';
    }

    if (historySpanDays < 30) {
      const msg = `طول تاریخچه کمتر از ۱ ماه (${historySpanDays} روز) است؛ موج‌شماری ممکن است ناقص باشد (جدول ۱.۱۲ / ۲.۹).`;
      warnings.push(msg);
      historyWarnings.push(msg);
    }
    if (historySpanDays > 3650) {
      historyWarnings.push(recommendedStartReasonFa);
    }
    if (timeframe === '1M' && recommendedStartTf !== '1M') {
      warnings.push(recommendedStartReasonFa);
    }

    return {
      valid: errors.length === 0,
      candleCount: sanitizedCandles.length,
      nanCount,
      nanPct,
      forwardFilledCount,
      historySpanDays,
      dojiPct,
      recommendedStartTf,
      recommendedStartReasonFa,
      sanitizedCandles,
      sortedOutOfOrder: hasOutOfOrderTs,
      hasZeroVolumeCandles,
      zeroVolumeCount,
      hasDuplicateTimestamps: hasDuplicateTs,
      errors,
      warnings,
      historyWarnings
    };
  }

  /**
   * Session 16 (§2.1, §2.3, §2.7, §2.8, §2.10, §2.11):
   * Classifies pattern signature abbreviations (I, G, T, F, Z, Tri, X) into:
   * - Single simple pattern ('Z', 'F', 'T', 'I', 'G') -> isComplex: false
   * - Standard 2-pattern combination ('Z-X-Z'..'T-X-T', 'I-X-Z', 'G-X-F', 'I-X-I', etc.)
   * - Non-standard 3-pattern ('Z-X-Z-X-Z', 'Z-X-F-X-Z') and Severe 4+ ('Z-X-Z-X-Z-X-Z')
   */
  public static evaluateComplexCombinationSignature(
    signatureInput: string | string[]
  ): {
    signature: string;
    parts: string[];
    isComplex: boolean;
    isStandard: boolean;
    combinationTier: ComplexPatternReport['combinationTier'];
    combinationCategory: ComplexPatternReport['combinationCategory'];
    rarityStatus: ComplexPatternReport['rarityStatus'];
    rarityTier17: 'MOST_COMMON' | 'COMMON' | 'LESS_COMMON' | 'RARE' | 'RAREST' | 'VERY_RARE';
    complexity: ComplexPatternReport['complexity'];
    abbreviationsUsed: string[];
    labelFa: string;
  } {
    const rawStr = Array.isArray(signatureInput)
      ? signatureInput.join('-')
      : signatureInput;
    const normalized = rawStr
      .trim()
      .toUpperCase()
      .replace(/T_TERM/g, 'TERM')
      .replace(/T_TRI/g, 'T')
      .replace(/TRI/g, 'T')
      .replace(/\s+/g, '')
      .replace(/\+/g, '-');
    const tokens = normalized.split('-').filter(Boolean);
    const parts = tokens.filter(t => t !== 'X' && t !== 'XX' && t !== 'X1' && t !== 'X2');
    const canonicalSig = parts.join('-X-') || 'Z';

    const STANDARD_CORRECTIVE_COMMON = new Set([
      'Z-X-Z',
      'Z-X-F',
      'Z-X-T',
      'F-X-Z',
      'F-X-T',
      'T-X-Z',
      'T-X-F'
    ]);
    const STANDARD_CORRECTIVE_RARE = new Set(['F-X-F']);
    const STANDARD_CORRECTIVE_RAREST = new Set(['T-X-T']);
    const MAIN_MOST_COMMON = new Set(['I-X-Z']);
    const MAIN_COMMON = new Set(['Z-X-I', 'T-X-I']);
    const MAIN_LESS_COMMON = new Set([
      'G-X-F',
      'G-X-Z',
      'G-X-T',
      'F-X-I',
      'D-X-Z',
      'D-X-F',
      'D-X-T',
      'Z-X-G',
      'F-X-G',
      'TERM-X-Z'
    ]);
    const MAIN_RARE = new Set(['G-X-G', 'D-X-D', 'I-X-G', 'G-X-I', 'I-X-F', 'TERM-X-TERM', 'TERM-X-F', 'TERM-X-T', 'I-X-T']);
    const MAIN_VERY_RARE = new Set(['I-X-I']);

    const abbreviationsUsed = Array.from(
      new Set(tokens.length > 0 ? tokens : [canonicalSig])
    );

    if (parts.length <= 1) {
      return {
        signature: parts[0] || 'Z',
        parts,
        isComplex: false,
        isStandard: false,
        combinationTier: 'NONE',
        combinationCategory: 'SIMPLE_SINGLE',
        rarityStatus: 'COMMON',
        rarityTier17: 'COMMON',
        complexity: 'LOW',
        abbreviationsUsed,
        labelFa: `الگوی ساده تک‌ساختار (${parts[0] || 'Z'}) — ترکیبی محسوب نمی‌شود.`
      };
    }

    if (parts.length === 2) {
      const isCorrCommon = STANDARD_CORRECTIVE_COMMON.has(canonicalSig);
      const isCorrRare = STANDARD_CORRECTIVE_RARE.has(canonicalSig);
      const isCorrRarest = STANDARD_CORRECTIVE_RAREST.has(canonicalSig);
      const isMainMostCommon = MAIN_MOST_COMMON.has(canonicalSig);
      const isMainCommon = MAIN_COMMON.has(canonicalSig);
      const isMainLessCommon = MAIN_LESS_COMMON.has(canonicalSig);
      const isMainRare = MAIN_RARE.has(canonicalSig);
      const isMainVeryRare = MAIN_VERY_RARE.has(canonicalSig);
      const isMain = isMainMostCommon || isMainCommon || isMainLessCommon || isMainRare || isMainVeryRare;
      const isRare = isCorrRare || isCorrRarest || isMainRare || isMainVeryRare;
      const rarityTier17: 'MOST_COMMON' | 'COMMON' | 'LESS_COMMON' | 'RARE' | 'RAREST' | 'VERY_RARE' =
        isMainVeryRare
          ? 'VERY_RARE'
          : isCorrRarest
          ? 'RAREST'
          : isCorrRare || isMainRare
          ? 'RARE'
          : isMainLessCommon
          ? 'LESS_COMMON'
          : isMainMostCommon
          ? 'MOST_COMMON'
          : isCorrCommon || isMainCommon
          ? 'COMMON'
          : 'COMMON';

      return {
        signature: canonicalSig,
        parts,
        isComplex: true,
        isStandard: true,
        combinationTier: 'STANDARD_2',
        combinationCategory: isMain
          ? 'MAIN_INCLUDED'
          : isCorrRare || isCorrRarest
          ? 'CORRECTIVE_RARE'
          : 'CORRECTIVE_STANDARD',
        rarityStatus: isRare ? 'RARE' : 'COMMON',
        rarityTier17,
        complexity: 'MEDIUM',
        abbreviationsUsed,
        labelFa: isMain
          ? isMainVeryRare
            ? `ترکیب بسیار نادر الگوهای اصلی (${canonicalSig}) — ۲ الگوی مجاز با موج رابط X.`
            : isMainRare
            ? `ترکیب نادر الگوهای اصلی (${canonicalSig}) — ۲ الگوی مجاز با موج رابط X.`
            : isMainLessCommon
            ? `ترکیب کمتر رایج شامل الگوی اصلی (${canonicalSig}) — معتبر.`
            : `ترکیب استاندارد رایج شامل الگوی اصلی (${canonicalSig}) — معتبر.`
          : isCorrRarest
          ? `ترکیب اصلاحی استاندارد اما نادرترین (${canonicalSig}) — با احتیاط بررسی شود.`
          : isCorrRare
          ? `ترکیب اصلاحی استاندارد اما نادرتر (${canonicalSig}) — با احتیاط بررسی شود.`
          : `ترکیب اصلاحی استاندارد (${canonicalSig}) — دو الگوی ساده با موج رابط X.`
      };
    }

    if (parts.length === 3) {
      return {
        signature: canonicalSig,
        parts,
        isComplex: true,
        isStandard: false,
        combinationTier: 'NON_STANDARD_3',
        combinationCategory: 'NON_STANDARD_CHAIN',
        rarityStatus: 'RARE',
        rarityTier17: 'VERY_RARE',
        complexity: 'HIGH',
        abbreviationsUsed,
        labelFa: `الگوی ترکیبی غیراستاندارد سه‌تایی (${canonicalSig}) — ترکیب چند الگوی ترکیبی (ریسک و خطای بالا).`
      };
    }

    return {
      signature: canonicalSig,
      parts,
      isComplex: true,
      isStandard: false,
      combinationTier: 'SEVERE_NON_STANDARD',
      combinationCategory: 'NON_STANDARD_CHAIN',
      rarityStatus: 'VERY_RARE',
      rarityTier17: 'VERY_RARE',
      complexity: 'TOO_COMPLEX',
      abbreviationsUsed,
      labelFa: `الگوی ترکیبی غیراستاندارد شدید (${parts.length} الگو: ${canonicalSig}) — احتمال شمارش نادرست؛ بازنگری الزامی است.`
    };
  }

  /**
   * Session 16 (§2.2 & §2.9, T-16.4..6, T-16.25..28):
   * Validates X-Wave connecting link:
   * - Allowed forms: ZIGZAG (5-3-5 / 3-3-3), IMPULSIVE (motive/accelerated), SINGLE wave
   * - Mandatory minimum length: >= 3 candles; < 3 candles -> INVALID
   */
  public static evaluateXWave(params: {
    kind?: 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'AUTO';
    candleCount: number;
    subwaves?: number[];
    subwaveSignature?: string;
    slotRole?: 'CORRECTIVE' | 'MOTIVE';
    hasCountableStructure?: boolean;
    direction?: 'BULLISH' | 'BEARISH';
  }): {
    isValid: boolean;
    xWaveType: ComplexPatternReport['xWaveType'];
    xWaveSubType:
      | 'SINGLE'
      | 'ZIGZAG_IDEAL_535'
      | 'ZIGZAG_SIMPLE_333'
      | 'ZIGZAG_ANTI_355'
      | 'IMPULSIVE_RARE'
      | 'INVALID';
    xWaveRarity: 'SIMPLEST' | 'STANDARD' | 'RARE' | 'RAREST' | 'INVALID';
    reclassifiedFromImpulsive: boolean;
    candleCount: number;
    labelFa: string;
  } {
    const {
      kind = 'AUTO',
      candleCount,
      subwaves,
      subwaveSignature,
      slotRole = 'CORRECTIVE',
      hasCountableStructure = false
    } = params;
    const sigStr = subwaveSignature || (subwaves ? subwaves.join('-') : '');

    if (candleCount < 3) {
      return {
        isValid: false,
        xWaveType: 'INVALID',
        xWaveSubType: 'INVALID',
        xWaveRarity: 'INVALID',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa: `موج رابط X نامعتبر (${candleCount} کندل < حداقل ۳ کندل).`
      };
    }

    if (kind === 'ZIGZAG') {
      if (sigStr === '3-5-5') {
        return {
          isValid: true,
          xWaveType: 'ZIGZAG_SIMPLE',
          xWaveSubType: 'ZIGZAG_ANTI_355',
          xWaveRarity: 'STANDARD',
          reclassifiedFromImpulsive: false,
          candleCount,
          labelFa: 'موج X به صورت زیگزاگ آنتی‌ای (۳-۵-۵) — استاندارد و معتبر.'
        };
      }
      if (sigStr === '3-3-3') {
        return {
          isValid: true,
          xWaveType: 'ZIGZAG_SIMPLE',
          xWaveSubType: 'ZIGZAG_SIMPLE_333',
          xWaveRarity: 'STANDARD',
          reclassifiedFromImpulsive: false,
          candleCount,
          labelFa: 'موج X به صورت زیگزاگ سیمپل (۳-۳-۳) — استاندارد و معتبر.'
        };
      }
      const isIdeal = sigStr === '5-3-5' || candleCount >= 10;
      return {
        isValid: true,
        xWaveType: isIdeal ? 'ZIGZAG_IDEAL' : 'ZIGZAG_SIMPLE',
        xWaveSubType: isIdeal ? 'ZIGZAG_IDEAL_535' : 'ZIGZAG_SIMPLE_333',
        xWaveRarity: 'STANDARD',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa: isIdeal
          ? 'موج X به صورت زیگزاگ ایده‌آل (۵-۳-۵) — استاندارد و معتبر.'
          : 'موج X به صورت زیگزاگ ساده (۳-۳-۳) — استاندارد و معتبر.'
      };
    }

    if (kind === 'IMPULSIVE') {
      const countable535 =
        hasCountableStructure ||
        sigStr === '5-3-5' ||
        (subwaves && subwaves.length === 5);
      if (countable535) {
        return {
          isValid: true,
          xWaveType: 'ZIGZAG_IDEAL',
          xWaveSubType: 'ZIGZAG_IDEAL_535',
          xWaveRarity: 'STANDARD',
          reclassifiedFromImpulsive: true,
          candleCount,
          labelFa: 'موج X دارای ساختار قابل شمارش ۵ موجی (۵-۳-۵) است ← بازتشخیص به عنوان زیگزاگ.'
        };
      }
      return {
        isValid: true,
        xWaveType: 'IMPULSIVE',
        xWaveSubType: 'IMPULSIVE_RARE',
        xWaveRarity: slotRole === 'MOTIVE' ? 'RARE' : 'RAREST',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa:
          slotRole === 'MOTIVE'
            ? 'موج X شتاب‌دار در جایگاه اصلی — نادر و نیازمند احتیاط.'
            : 'موج X به صورت شتاب‌دار (بدون ساختار قابل شمارش) — معتبر (نادرترین نوع X-Wave).'
      };
    }

    if (kind === 'SINGLE') {
      return {
        isValid: true,
        xWaveType: 'SINGLE',
        xWaveSubType: 'SINGLE',
        xWaveRarity: 'SIMPLEST',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa: `موج X تک‌موجی ساده‌ترین حالت معتبر (${candleCount} کندل ≥ ۳ کندل).`
      };
    }

    if (subwaves && subwaves.length === 5) {
      return {
        isValid: true,
        xWaveType: 'IMPULSIVE',
        xWaveSubType: 'IMPULSIVE_RARE',
        xWaveRarity: 'RAREST',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa: 'موج X شتاب‌دار ۵ موجی — معتبر.'
      };
    }
    if (candleCount >= 10) {
      return {
        isValid: true,
        xWaveType: 'ZIGZAG_IDEAL',
        xWaveSubType: 'ZIGZAG_IDEAL_535',
        xWaveRarity: 'STANDARD',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa: 'موج X زیگزاگ ایده‌آل — معتبر.'
      };
    }
    if (candleCount >= 6) {
      return {
        isValid: true,
        xWaveType: 'ZIGZAG_SIMPLE',
        xWaveSubType: 'ZIGZAG_SIMPLE_333',
        xWaveRarity: 'STANDARD',
        reclassifiedFromImpulsive: false,
        candleCount,
        labelFa: 'موج X زیگزاگ ساده — معتبر.'
      };
    }
    return {
      isValid: true,
      xWaveType: 'SINGLE',
      xWaveSubType: 'SINGLE',
      xWaveRarity: 'SIMPLEST',
      reclassifiedFromImpulsive: false,
      candleCount,
      labelFa: `موج X تک‌موجی سریع (${candleCount} کندل ≥ ۳ کندل) — معتبر.`
    };
  }

  /**
   * Session 16 (§2.4, T-16.10..12):
   * In Complex Combinations, ONLY the 3 Cardinal Rules must hold:
   * 1. Wave 2 does not cover 100% of Wave 1 (< 100%)
   * 2. Wave 3 is NOT the shortest among Waves 1, 3, 5
   * 3. Wave 4 does not cover 100% of Wave 3 (< 100%)
   * Non-cardinal rules (degree consistency, fractal symmetry, strict overlap) are relaxed.
   */
  public static evaluateComplexThreeCardinalRules(params: {
    wave2RetracePctOf1: number;
    wave3Len: number;
    wave1Len: number;
    wave5Len: number;
    wave4RetracePctOf3?: number;
  }): {
    passed: boolean;
    violatedRules: number[];
    nonCardinalRelaxed: boolean;
    reasonFa: string;
  } {
    const violatedRules: number[] = [];
    if (params.wave2RetracePctOf1 >= 100 - 1e-6) {
      violatedRules.push(1);
    }
    if (params.wave3Len < params.wave1Len - 1e-6 && params.wave3Len < params.wave5Len - 1e-6) {
      violatedRules.push(2);
    }
    if ((params.wave4RetracePctOf3 ?? 50) >= 100 - 1e-6) {
      violatedRules.push(3);
    }
    const passed = violatedRules.length === 0;
    return {
      passed,
      violatedRules,
      nonCardinalRelaxed: true,
      reasonFa: passed
        ? 'هر ۳ قانون بنیادین در الگوی ترکیبی رعایت شده است (قوانین فرعی درجه و تقارن آزادند).'
        : `نقض قانون ${violatedRules.join(' و ')} در الگوی ترکیبی: حتی در الگوهای ترکیبی، ۳ قانون بنیادین شکستنی نیستند.`
    };
  }

  /**
   * Session 16 (§2.5, T-16.13..15):
   * Strictly enforces the 7-tier counting priority ladder:
   * 1. Ideal -> 2. Diagonal -> 3. Terminal -> 4. Zigzag -> 5. Flat -> 6. Triangle -> 7. Complex
   */
  public static selectPatternByCountingPriority(candidates: {
    ideal?: boolean;
    diagonal?: boolean;
    terminal?: boolean;
    zigzag?: boolean;
    flat?: boolean;
    triangle?: boolean;
    complex?: boolean;
  }): {
    selectedPattern:
      | 'IDEAL_CYCLE'
      | 'DIAGONAL'
      | 'TERMINAL'
      | 'ZIGZAG'
      | 'FLAT'
      | 'TRIANGLE'
      | 'COMPLEX_COMBINATION'
      | 'NONE';
    priorityRank: number;
    labelFa: string;
  } {
    if (candidates.ideal) {
      return { selectedPattern: 'IDEAL_CYCLE', priorityRank: 1, labelFa: 'رتبه ۱ — سیکل ایده‌آل (اولویت نخست)' };
    }
    if (candidates.diagonal) {
      return { selectedPattern: 'DIAGONAL', priorityRank: 2, labelFa: 'رتبه ۲ — الگوی قطر' };
    }
    if (candidates.terminal) {
      return { selectedPattern: 'TERMINAL', priorityRank: 3, labelFa: 'رتبه ۳ — ترمینال / آنتی‌سیکل' };
    }
    if (candidates.zigzag) {
      return { selectedPattern: 'ZIGZAG', priorityRank: 4, labelFa: 'رتبه ۴ — زیگزاگ' };
    }
    if (candidates.flat) {
      return { selectedPattern: 'FLAT', priorityRank: 5, labelFa: 'رتبه ۵ — فلت' };
    }
    if (candidates.triangle) {
      return { selectedPattern: 'TRIANGLE', priorityRank: 6, labelFa: 'رتبه ۶ — مثلث' };
    }
    if (candidates.complex) {
      return { selectedPattern: 'COMPLEX_COMBINATION', priorityRank: 7, labelFa: 'رتبه ۷ — الگوی ترکیبی (آخرین راه‌حل)' };
    }
    return { selectedPattern: 'NONE', priorityRank: 0, labelFa: 'هیچ الگوی معتبری در ۷ سطح یافت نشد.' };
  }

  /**
   * Session 16 (§2.6, T-16.16..18):
   * Credibility cost of Complex Patterns (~1% analyst visibility vs public simple counts):
   * - Simple pattern -> HIGH
   * - Complex + simple confirmation -> MEDIUM
   * - Pure complex -> LOW
   */
  public static evaluateComplexCredibility(params: {
    isComplex: boolean;
    hasSimpleConfirmation?: boolean;
  }): {
    credibilityTier: 'HIGH' | 'MEDIUM' | 'LOW';
    estimatedPublicVisibilityPct: number;
    noteFa: string;
  } {
    if (!params.isComplex) {
      return {
        credibilityTier: 'HIGH',
        estimatedPublicVisibilityPct: 80,
        noteFa: 'شمارش ساده با دید عمومی بالا: اعتبار بالا برای محدوده‌های عمومی معامله‌گران.'
      };
    }
    if (params.hasSimpleConfirmation) {
      return {
        credibilityTier: 'MEDIUM',
        estimatedPublicVisibilityPct: 25,
        noteFa: 'الگوی ترکیبی همراه با تأیید الگوی ساده: اعتبار متوسط.'
      };
    }
    return {
      credibilityTier: 'LOW',
      estimatedPublicVisibilityPct: 1,
      noteFa: 'هشدار اعتبار کم (~۱٪ تحلیلگران): استفاده زیاد از ترکیبی باعث خروج از محدوده‌های عمومی بازار می‌شود.'
    };
  }

  /**
   * Session 16 (§2.12, T-16.35..37):
   * Market-End Restriction on Complex Patterns:
   * - Past market -> ALLOW_PAST_KNOT (allowed to untangle past counts)
   * - Market end + simple pattern possible -> PREFER_SIMPLE
   * - Market end + complex only + no strong confirmation -> FORBID_AT_MARKET_END
   * - Market end + strong confirmation -> ALLOW_WITH_CONFIRMATION
   */
  public static evaluateComplexMarketEndRestriction(params: {
    isMarketEnd: boolean;
    simplePatternPossible?: boolean;
    hasStrongConfirmation?: boolean;
  }): {
    decision: 'ALLOW_PAST_KNOT' | 'FORBID_AT_MARKET_END' | 'ALLOW_WITH_CONFIRMATION' | 'PREFER_SIMPLE';
    isRestricted: boolean;
    reasonFa: string;
  } {
    if (!params.isMarketEnd) {
      return {
        decision: 'ALLOW_PAST_KNOT',
        isRestricted: false,
        reasonFa: 'گذشته بازار: استفاده از الگوی ترکیبی برای باز کردن گره شمارش مجاز است.'
      };
    }
    if (params.simplePatternPossible) {
      return {
        decision: 'PREFER_SIMPLE',
        isRestricted: true,
        reasonFa: 'انتهای بازار با امکان ساده‌شماری: الگوی ساده حتماً بر ترکیبی ترجیح داده می‌شود.'
      };
    }
    if (params.hasStrongConfirmation) {
      return {
        decision: 'ALLOW_WITH_CONFIRMATION',
        isRestricted: false,
        reasonFa: 'انتهای بازار با تأیید قوی: الگوی ترکیبی فقط با احتیاط کامل قابل بررسی است.'
      };
    }
    return {
      decision: 'FORBID_AT_MARKET_END',
      isRestricted: true,
      reasonFa: 'ممنوعیت انتهای بازار (جلسه ۱۶): به‌کارگیری الگوی ترکیبی بدون تأیید در انتهای بازار به دلیل سناریوهای زیاد ممنوع است.'
    };
  }

  /**
   * Session 16 (§2.13, T-16.38..40):
   * Practical Case Study — Fars (فارس):
   * Evaluates Z-X-Z (standard), Z-X-F-X-Z (non-standard multi-complex), and I-X-Z (valid main-included).
   */
  public static evaluateFarsComplexCase(params: {
    signature: string;
    cardinalRulesPassed?: boolean;
    xWaveCandles?: number;
  }): {
    isValid: boolean;
    classification: 'STANDARD' | 'NON_STANDARD' | 'INVALID';
    signatureEval: ReturnType<typeof PatternEngines.evaluateComplexCombinationSignature>;
    reasonFa: string;
  } {
    const sigEval = PatternEngines.evaluateComplexCombinationSignature(params.signature);
    const rulesOk = params.cardinalRulesPassed ?? true;
    const xOk = (params.xWaveCandles ?? 4) >= 3;
    if (!rulesOk || !xOk) {
      return {
        isValid: false,
        classification: 'INVALID',
        signatureEval: sigEval,
        reasonFa: !xOk
          ? 'مثال فارس نامعتبر: موج رابط X کمتر از ۳ کندل دارد.'
          : 'مثال فارس نامعتبر: یکی از ۳ قانون بنیادین نقض شده است.'
      };
    }
    return {
      isValid: true,
      classification: sigEval.isStandard ? 'STANDARD' : 'NON_STANDARD',
      signatureEval: sigEval,
      reasonFa: `نماد فارس (${sigEval.signature}): ${sigEval.labelFa}`
    };
  }

  /**
   * Session 16 (§2.14, T-16.41..43):
   * Standard Complex vs Simple Counting Decision:
   * - Both simple & complex possible -> PREFER_SIMPLE
   * - Only complex possible -> USE_COMPLEX_STANDARD
   * - Neither possible -> INVALID_COUNT
   */
  public static recommendSimpleVsComplex(params: {
    simplePossible: boolean;
    complexPossible: boolean;
  }): {
    decision: 'PREFER_SIMPLE' | 'USE_COMPLEX_STANDARD' | 'INVALID_COUNT';
    isValid: boolean;
    reasonFa: string;
  } {
    if (params.simplePossible) {
      return {
        decision: 'PREFER_SIMPLE',
        isValid: true,
        reasonFa: 'ساده‌شماری ممکن است: الگوی ساده بر ترکیبی استاندارد ارجحیت قطعی دارد.'
      };
    }
    if (params.complexPossible) {
      return {
        decision: 'USE_COMPLEX_STANDARD',
        isValid: true,
        reasonFa: 'هیچ الگوی ساده‌ای پاسخگو نیست: استفاده از الگوی ترکیبی استاندارد (W-X-Y) مجاز است.'
      };
    }
    return {
      decision: 'INVALID_COUNT',
      isValid: false,
      reasonFa: 'خطا: نه الگوی ساده و نه الگوی ترکیبی با داده‌ها و قوانین سه‌گانه هم‌خوانی ندارند.'
    };
  }

  /**
   * Session 17 (§2.12, T-17.35..37):
   * Simplest counting recommendation inside Complex analysis:
   * Always prefer simple Z when possible, then standard Z-X-Z, and simplify multi-X chains back toward Z-X-Z.
   */
  public static recommendSimpleCountingInComplex(params: {
    simpleZPossible: boolean;
    standardZXZPossible: boolean;
    nonStandardChainPossible?: boolean;
  }): {
    selectedCount: 'Z' | 'Z-X-Z' | 'Z-X-Z-X-Z' | 'NONE';
    simplificationApplied: boolean;
    isStandard: boolean;
    reasonFa: string;
  } {
    if (params.simpleZPossible) {
      return {
        selectedCount: 'Z',
        simplificationApplied: false,
        isStandard: true,
        reasonFa: 'ساده‌شماری اولویت دارد: زیگزاگ ساده (Z) ممکن است و نباید Z-X-Z انتخاب شود.'
      };
    }
    if (params.standardZXZPossible) {
      return {
        selectedCount: 'Z-X-Z',
        simplificationApplied: false,
        isStandard: true,
        reasonFa: 'زیگزاگ ساده پاسخگو نیست؛ ترکیب استاندارد Z-X-Z انتخاب می‌شود.'
      };
    }
    if (params.nonStandardChainPossible) {
      return {
        selectedCount: 'Z-X-Z',
        simplificationApplied: true,
        isStandard: true,
        reasonFa:
          'توصیه ساده‌شماری جلسه ۱۷: حتی در شمارش ترکیبی پیچیده، ساده‌ترین ترکیب استاندارد (Z-X-Z) بر زنجیره‌های غیراستاندارد ترجیح داده می‌شود.'
      };
    }
    return {
      selectedCount: 'NONE',
      simplificationApplied: false,
      isStandard: false,
      reasonFa: 'هیچ شمارش ساده یا ترکیبی معتبری در این ساختار یافت نشد.'
    };
  }

  /**
   * Session 17 (§2.13 & §2.14, T-17.38..43):
   * Practical Case Study — Fars (فارس) Z-X-F-X-Z breakdown (A=Z, X1, B=F, X2, C=Z) & standard Z-X-Z / I-X-Z check.
   */
  public static evaluateFarsWaveStructure(params: {
    signature: string;
    x1Candles?: number;
    x2Candles?: number;
    cardinalRulesPassed?: boolean;
  }): {
    isValid: boolean;
    classification: 'STANDARD' | 'NON_STANDARD' | 'INVALID';
    signatureEval: ReturnType<typeof PatternEngines.evaluateComplexCombinationSignature>;
    legsBreakdown: Array<{ slot: string; code: string; labelFa: string }>;
    reasonFa: string;
  } {
    const sigEval = PatternEngines.evaluateComplexCombinationSignature(params.signature);
    const x1Ok = (params.x1Candles ?? 4) >= 3;
    const x2Ok = sigEval.parts.length >= 3 ? (params.x2Candles ?? 4) >= 3 : true;
    const rulesOk = params.cardinalRulesPassed ?? true;

    const codeNamesFa: Record<string, string> = {
      Z: 'زیگزاگ (Zigzag)',
      F: 'فلت (Flat)',
      T: 'مثلث (Triangle)',
      I: 'سیکل ایده‌آل (Ideal)',
      G: 'قطر (Diagonal)',
      TERM: 'ترمینال (Terminal)'
    };

    const legsBreakdown: Array<{ slot: string; code: string; labelFa: string }> = [];
    const slotNames = ['موج A', 'موج B', 'موج C', 'موج D'];
    sigEval.parts.forEach((code, idx) => {
      legsBreakdown.push({
        slot: slotNames[idx] || `بخش ${idx + 1}`,
        code,
        labelFa: codeNamesFa[code] || code
      });
      if (idx < sigEval.parts.length - 1) {
        legsBreakdown.push({
          slot: `X-Wave ${idx + 1}`,
          code: `X${idx + 1}`,
          labelFa: 'موج رابط X'
        });
      }
    });

    if (!x1Ok || !x2Ok || !rulesOk) {
      return {
        isValid: false,
        classification: 'INVALID',
        signatureEval: sigEval,
        legsBreakdown,
        reasonFa: !rulesOk
          ? 'مثال عملی فارس نامعتبر: نقض ۳ قانون بنیادین.'
          : 'مثال عملی فارس نامعتبر: طول موج رابط X کمتر از ۳ کندل است.'
      };
    }

    return {
      isValid: true,
      classification: sigEval.isStandard ? 'STANDARD' : 'NON_STANDARD',
      signatureEval: sigEval,
      legsBreakdown,
      reasonFa: sigEval.isStandard
        ? `نماد فارس (${sigEval.signature}): ترکیب استاندارد معتبر.`
        : `نماد فارس (${sigEval.signature}): ترکیب غیراستاندارد (${sigEval.parts.length} الگو) — ساختار ${legsBreakdown.map(l => l.code).join('-')}.`
    };
  }

  /**
   * Session 17 Contract CLI JSON in/out handler (016-complex-patterns-advanced-engine).
   */
  public static runSession17ComplexCli(requestJson: string): string {
    try {
      const req = JSON.parse(requestJson) as {
        action:
          | 'detect_standard'
          | 'detect_nonstd'
          | 'evaluate_x_wave'
          | 'recommend'
          | 'evaluate_fars';
        payload: Record<string, unknown>;
      };

      let result: unknown;
      if (req.action === 'detect_standard' || req.action === 'detect_nonstd') {
        result = PatternEngines.evaluateComplexCombinationSignature(
          String(req.payload?.signature || 'Z-X-Z')
        );
      } else if (req.action === 'evaluate_x_wave') {
        result = PatternEngines.evaluateXWave({
          kind: (req.payload?.kind as 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'AUTO') || 'AUTO',
          candleCount: Number(req.payload?.candleCount ?? 3),
          subwaveSignature: req.payload?.subwaveSignature as string | undefined,
          subwaves: req.payload?.subwaves as number[] | undefined,
          slotRole: req.payload?.slotRole as 'CORRECTIVE' | 'MOTIVE' | undefined,
          hasCountableStructure: Boolean(req.payload?.hasCountableStructure),
          direction: req.payload?.direction as 'BULLISH' | 'BEARISH' | undefined
        });
      } else if (req.action === 'recommend') {
        result = PatternEngines.recommendSimpleCountingInComplex({
          simpleZPossible: Boolean(req.payload?.simpleZPossible),
          standardZXZPossible: Boolean(req.payload?.standardZXZPossible),
          nonStandardChainPossible: Boolean(req.payload?.nonStandardChainPossible)
        });
      } else if (req.action === 'evaluate_fars') {
        result = PatternEngines.evaluateFarsWaveStructure({
          signature: String(req.payload?.signature || 'Z-X-F-X-Z'),
          x1Candles: Number(req.payload?.x1Candles ?? 5),
          x2Candles: Number(req.payload?.x2Candles ?? 5),
          cardinalRulesPassed:
            req.payload?.cardinalRulesPassed !== undefined
              ? Boolean(req.payload.cardinalRulesPassed)
              : true
        });
      } else {
        return JSON.stringify({
          status: 'error',
          feature: '016-complex-patterns-advanced-engine',
          error: `Unsupported CLI action: ${String(req.action)}`
        });
      }

      return JSON.stringify({
        status: 'ok',
        feature: '016-complex-patterns-advanced-engine',
        action: req.action,
        result
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        feature: '016-complex-patterns-advanced-engine',
        error: err instanceof Error ? err.message : 'Invalid JSON payload'
      });
    }
  }

  /**
   * Sessions 16 & 17 (015/016-complex-patterns-and-counting-order):
   * Evaluates 9 standard corrective combinations (Z-X-Z..T-X-T) & main combinations (I-X-Z, G-X-F, I-X-I, G-X-G, T-X-T),
   * X-Wave validity (>=3 candles; Single/Zigzag/Impulsive), 3-Cardinal-Rule-only enforcement,
   * priority ranking 1..7, simplest-counting preference, and market-end restriction.
   */
  public static analyzeComplexPattern(
    scenario: WaveScenario,
    candles: Candle[],
    options?: ComplexAnalysisOptions
  ): ComplexPatternReport {
    const verts = scenario.vertices;
    const warnings: string[] = [];
    const notes: string[] = [];

    const legCount = Math.max(0, verts.length - 1);
    const isComplexType = scenario.patternType === 'COMPLEX_COMBINATION';

    // Determine inferred signature from explicit override, vertex labels, or wave ratios
    let inferredSignature = options?.signature || '';
    if (!inferredSignature) {
      const vertLabels = verts.slice(1).map(v => v.label.toUpperCase());
      const hasDoubleX = vertLabels.some(l => l === 'XX' || l === 'X2') || legCount >= 7;
      if (hasDoubleX && legCount >= 7) {
        inferredSignature = 'Z-X-F-X-T';
      } else if (legCount >= 5 && (isComplexType || vertLabels.some(l => l === 'X' || l === 'W' || l === 'Y'))) {
        const r21 =
          verts.length >= 3
            ? Math.abs(verts[2].price - verts[1].price) / Math.max(0.01, Math.abs(verts[1].price - verts[0].price))
            : 0.618;
        const r43 =
          verts.length >= 5
            ? Math.abs(verts[4].price - verts[3].price) / Math.max(0.01, Math.abs(verts[3].price - verts[2].price))
            : 0.618;
        const p1 = r21 > 0.786 ? 'F' : 'Z';
        const p2 = r43 > 0.786 ? 'F' : legCount >= 6 ? 'T' : 'Z';
        inferredSignature = `${p1}-X-${p2}`;
      } else if (isComplexType) {
        inferredSignature = 'Z-X-Z';
      } else if (scenario.patternType === 'IDEAL_CYCLE') {
        inferredSignature = 'I';
      } else if (scenario.patternType === 'ZIGZAG') {
        inferredSignature = 'Z';
      } else if (scenario.patternType.startsWith('FLAT')) {
        inferredSignature = 'F';
      } else if (scenario.patternType.startsWith('TRIANGLE')) {
        inferredSignature = 'T';
      } else if (scenario.patternType.includes('DIAGONAL')) {
        inferredSignature = 'G';
      } else {
        inferredSignature = 'Z';
      }
    }

    const sigEval = PatternEngines.evaluateComplexCombinationSignature(inferredSignature);
    const patternSignature = sigEval.signature;
    const isComplexPattern = sigEval.isComplex;
    const parts = sigEval.parts;
    const isTripleOrMore = parts.length >= 3;
    const standard = sigEval.isStandard;
    const complexity = sigEval.complexity;

    // X-Wave inspection (typically leg index 2 or middle linking leg)
    const xIdx = verts.length >= 4 ? 2 : Math.max(0, verts.length - 2);
    const xStart = verts[xIdx];
    const xEnd = verts[xIdx + 1];
    const xWaveCandleCount =
      options?.xWaveCandles !== undefined
        ? options.xWaveCandles
        : xStart && xEnd
        ? Math.max(1, Math.abs(xEnd.candleIndex - xStart.candleIndex))
        : 0;
    const inferredSubwaves =
      xStart && xEnd && candles.length > 0
        ? [estimateSubwaveCount(candles, xStart.candleIndex, xEnd.candleIndex, 3)]
        : undefined;
    const xEval = PatternEngines.evaluateXWave({
      kind: options?.xWaveKind ?? 'AUTO',
      candleCount: xWaveCandleCount,
      subwaves:
        inferredSubwaves && inferredSubwaves[0] === 5 ? [3, 3, 3, 3, 3] : undefined
    });
    const xWaveValid = xEval.isValid;
    const xWaveType = xEval.xWaveType;
    const xWaveTypeFa = xEval.labelFa;
    if (!xWaveValid) {
      warnings.push('هشدار جلسه ۱۶: موج رابط X حداقل باید ۳ کندل معتبر داشته باشد.');
    }

    // 3 Cardinal Rules Check (Session 16 §2.4 & Session 17: only 3 cardinal rules are sacred)
    const violatedRules: number[] = [];
    if (options?.wave2RetracePctOf1 !== undefined || options?.wave4RetracePctOf3 !== undefined) {
      const l1 = verts.length >= 2 ? Math.abs(verts[1].price - verts[0].price) : 100;
      const l3 = verts.length >= 4 ? Math.abs(verts[3].price - verts[2].price) : 120;
      const l5 = verts.length >= 6 ? Math.abs(verts[5].price - verts[4].price) : 110;
      const cardEval = PatternEngines.evaluateComplexThreeCardinalRules({
        wave2RetracePctOf1: options?.wave2RetracePctOf1 ?? 50,
        wave3Len: l3,
        wave1Len: l1,
        wave5Len: l5,
        wave4RetracePctOf3: options?.wave4RetracePctOf3 ?? 50
      });
      violatedRules.push(...cardEval.violatedRules);
    } else if (verts.length >= 4) {
      const isBull = scenario.direction === 'BULLISH';
      const w1Start = verts[0].price;
      const w1End = verts[1].price;
      const w2End = verts[2].price;
      const w3End = verts[3].price;
      if ((isBull && w2End <= w1Start) || (!isBull && w2End >= w1Start)) violatedRules.push(1);
      if (verts.length >= 6) {
        const l1 = Math.abs(w1End - w1Start);
        const l3 = Math.abs(w3End - w2End);
        const l5 = Math.abs(verts[5].price - verts[4].price);
        if (l3 < l1 && l3 < l5) violatedRules.push(2);
      }
      if (verts.length >= 5) {
        const w4End = verts[4].price;
        if ((isBull && w4End <= w2End) || (!isBull && w4End >= w2End)) violatedRules.push(3);
      }
    }
    const threeCardinalPassed = violatedRules.length === 0;

    // Priority rank 1..7 (Ideal -> Diagonal -> Terminal -> Zigzag -> Flat -> Triangle -> Complex)
    const priorityMap: Record<string, { rank: number; label: string }> = {
      IDEAL_CYCLE: { rank: 1, label: 'رتبه ۱ — سیکل ایده‌آل (اولویت نخست)' },
      LEADING_DIAGONAL: { rank: 2, label: 'رتبه ۲ — الگوی قطر پیشرو' },
      ANTI_LEADING_DIAGONAL: { rank: 2, label: 'رتبه ۲ — قطر پیشرو آنتی' },
      ENDING_DIAGONAL: { rank: 2, label: 'رتبه ۲ — الگوی قطر پایانی' },
      ANTI_DIAGONAL: { rank: 2, label: 'رتبه ۲ — آنتی‌قطر' },
      TERMINAL: { rank: 3, label: 'رتبه ۳ — ترمینال' },
      ANTI_TERMINAL: { rank: 3, label: 'رتبه ۳ — آنتی‌ترمینال' },
      ANTI_CYCLE: { rank: 3, label: 'رتبه ۳ — آنتی‌سیکل' },
      ZIGZAG: { rank: 4, label: 'رتبه ۴ — زیگزاگ ساده' },
      FLAT_REGULAR: { rank: 5, label: 'رتبه ۵ — فلت متعارف' },
      FLAT_EXPANDED: { rank: 5, label: 'رتبه ۵ — فلت نامنظم' },
      FLAT_RUNNING: { rank: 5, label: 'رتبه ۵ — فلت دونده' },
      TRIANGLE_CONVERGING: { rank: 6, label: 'رتبه ۶ — مثلث همگرا' },
      TRIANGLE_CONTRACTING: { rank: 6, label: 'رتبه ۶ — مثلث همگرا' },
      TRIANGLE_EXPANDING: { rank: 6, label: 'رتبه ۶ — مثلث واگرا' },
      COMPLEX_COMBINATION: { rank: 7, label: 'رتبه ۷ — الگوی ترکیبی (آخرین انتخاب)' }
    };
    const prio =
      !isComplexPattern && patternSignature === 'Z'
        ? { rank: 4, label: 'رتبه ۴ — زیگزاگ ساده' }
        : priorityMap[scenario.patternType] || { rank: 7, label: 'رتبه ۷ — الگوی ترکیبی' };

    const credEval = PatternEngines.evaluateComplexCredibility({
      isComplex: isComplexPattern,
      hasSimpleConfirmation: options?.hasSimpleConfirmation
    });

    const isMarketEnd =
      options?.isMarketEnd !== undefined
        ? options.isMarketEnd
        : verts.length >= 6 && !verts[verts.length - 1]?.isConfirmed;
    const marketEndEval = PatternEngines.evaluateComplexMarketEndRestriction({
      isMarketEnd,
      simplePatternPossible: options?.simplePatternPossible,
      hasStrongConfirmation: options?.hasStrongConfirmation
    });
    const isMarketEndRestricted = marketEndEval.isRestricted;

    const svcRec = PatternEngines.recommendSimpleVsComplex({
      simplePossible: Boolean(options?.simplePatternPossible) || !isComplexPattern,
      complexPossible: isComplexPattern && xWaveValid && threeCardinalPassed
    });

    const recommend: ComplexPatternReport['recommend'] =
      isTripleOrMore || complexity === 'TOO_COMPLEX'
        ? 'RECOUNT'
        : isComplexPattern && !options?.simplePatternPossible
        ? parts.length >= 3
          ? 'COMPLEX_3'
          : 'COMPLEX_2'
        : 'SIMPLE';

    const recommendFa =
      recommend === 'SIMPLE'
        ? 'اولویت جلسه ۱۶ و ۱۷: الگوی ساده کفایت می‌کند؛ از پیچیده‌سازی با موج X پرهیز شود.'
        : recommend === 'COMPLEX_2'
        ? 'ترکیب دوالگویی استاندارد (W-X-Y) تنها در صورت رد کامل الگوهای ساده معتبر است.'
        : 'هشدار سه‌الگویی یا پیچیدگی زیاد: احتمالاً شمارش اشتباه است؛ بازبینی از تایم‌فریم بالاتر توصیه می‌شود.';

    if (isComplexPattern && isMarketEndRestricted) {
      warnings.push(marketEndEval.reasonFa);
    }
    if (!threeCardinalPassed) {
      warnings.push(`قوانین بنیادین نقض‌شده: قانون ${violatedRules.join('، ')}`);
    }
    if (isComplexPattern) {
      notes.push('۹ ترکیب استاندارد اصلاحی: Z-X-Z, Z-X-F, Z-X-T, F-X-Z, F-X-F, F-X-T, T-X-Z, T-X-F, T-X-T');
      notes.push('ترکیب‌های اصلی مجاز: I-X-Z, G-X-F, I-X-I, G-X-G, T-X-T');
      notes.push(credEval.noteFa);
    }

    let confidence = !isComplexPattern ? 88 : credEval.credibilityTier === 'MEDIUM' ? 78 : 68;
    if (!xWaveValid && isComplexPattern) confidence -= 20;
    if (complexity === 'TOO_COMPLEX') confidence -= 25;
    if (!threeCardinalPassed) confidence -= 20;
    if (sigEval.rarityStatus === 'RARE') confidence -= 6;
    confidence = Math.max(20, Math.min(98, confidence));

    return {
      detected: (isComplexType || (isComplexPattern && options?.signature !== undefined)) && isComplexPattern,
      isComplexPattern,
      patternSignature,
      standard,
      combinationTier: sigEval.combinationTier,
      combinationCategory: sigEval.combinationCategory,
      rarityStatus: sigEval.rarityStatus,
      complexity,
      priorityRank: prio.rank,
      priorityLabelFa: prio.label,
      credibilityTier: credEval.credibilityTier,
      credibilityNoteFa: credEval.noteFa,
      xWaveValid,
      xWaveType,
      xWaveTypeFa,
      xWaveCandleCount,
      threeCardinalPassed,
      violatedRules,
      recommend,
      recommendFa,
      simpleVsComplexDecision: svcRec.decision,
      marketEndDecision: marketEndEval.decision,
      isMarketEndRestricted,
      abbreviationsUsed: sigEval.abbreviationsUsed,
      confidence,
      warnings,
      notes
    };
  }

  /**
   * Session 19 (018-eight-waves-characteristics):
   * Evaluates personality, volume profile, subwave count, and length traits of Waves 1..5 & A..C,
   * flags Wave A identification difficulty, and generates the Capital/Signal/Risk management checklist.
   */
  public static analyzeWaveCharacteristics(
    scenario: WaveScenario,
    candles: Candle[]
  ): WaveCharacteristicsReport {
    const verts = scenario.vertices;
    const items: WavePersonalityItem[] = [];
    const warnings: string[] = [];

    const len = (idx: number): number =>
      verts[idx] && verts[idx + 1] ? Math.abs(verts[idx + 1].price - verts[idx].price) : 0;

    const avgVolForLeg = (idx: number): number => {
      if (!candles.length || !verts[idx] || !verts[idx + 1]) return 0;
      const s = Math.max(0, Math.min(verts[idx].candleIndex, verts[idx + 1].candleIndex));
      const e = Math.min(candles.length - 1, Math.max(verts[idx].candleIndex, verts[idx + 1].candleIndex));
      const slice = candles.slice(s, e + 1).filter(c => c.volume > 0);
      if (!slice.length) return 0;
      return slice.reduce((acc, c) => acc + c.volume, 0) / slice.length;
    };

    const nonZeroVolBars = candles.filter(c => c.volume > 0);
    const globalAvgVol =
      nonZeroVolBars.length > 0
        ? nonZeroVolBars.reduce((acc, c) => acc + c.volume, 0) / nonZeroVolBars.length
        : 1;

    const w1Len = len(0);
    const w3Len = len(2);
    const w5Len = len(4);
    const isBull = scenario.direction === 'BULLISH';
    let waveASubwaveMatchStandard: boolean | undefined;

    for (let i = 0; i < Math.min(verts.length - 1, 8); i++) {
      const v0 = verts[i];
      const v1 = verts[i + 1];
      const lbl = v1.label.replace(/[\(\)]/g, '').toUpperCase();
      const span = Math.max(1, Math.abs(v1.candleIndex - v0.candleIndex));
      const subwaves = estimateSubwaveCount(candles, v0.candleIndex, v1.candleIndex, i % 2 === 0 ? 5 : 3);
      const legVol = avgVolForLeg(i);
      const volumeProfile: WavePersonalityItem['volumeProfile'] =
        legVol >= globalAvgVol * 1.15 ? 'HIGH' : legVol <= globalAvgVol * 0.85 ? 'LOW' : 'MODERATE';

      const segLen = len(i);
      let lengthPctOfRef: number | null = null;
      let role: WaveRole = i % 2 === 0 ? 'MOTIVE' : 'CORRECTIVE';
      let traitFa = '';
      let valid = span >= 3;

      if (lbl === '1' || i === 0) {
        role = 'MOTIVE';
        const w1Trait =
          w3Len > 0
            ? PatternEngines.evaluateWave1Characteristics({
                wave1Len: segLen,
                wave3Len: w3Len,
                wave5Len: w5Len > 0 ? w5Len : segLen * 1.1,
                volumeProfile
              })
            : null;
        traitFa = w1Trait?.isExtended
          ? 'موج ۱: کشیدگی موج ۱ (نادر — بلندتر از موج ۳) با آغاز تغییر روند.'
          : 'موج ۱: ضعیف و کم‌حجم با ساختار شتابدار یا قطری در فضای دودلی بازار (معمولاً کوتاه‌تر از موج ۳ و ۵).';
      } else if (lbl === '2' || i === 1) {
        role = 'CORRECTIVE';
        lengthPctOfRef = w1Len > 0 ? Math.round((segLen / w1Len) * 100) : null;
        const w2Eval =
          lengthPctOfRef !== null
            ? PatternEngines.evaluateWave2Characteristics({
                retracePct: lengthPctOfRef,
                structureType: 'ZIGZAG'
              })
            : null;
        traitFa =
          w2Eval?.classification === 'ANTI_CYCLE_VIOLATION'
            ? `موج ۲ (${lengthPctOfRef}٪ > ۱۰۰٪ موج ۱): نقض قانون ۱ — تغییر سناریو به آنتی‌سیکل.`
            : w2Eval?.classification === 'IDEAL'
            ? `موج ۲ (${lengthPctOfRef}٪ موج ۱): اصلاح ایده‌آل ۵۰–۶۱.۸٪ (زیگزاگ، کاهش شدید حجم و اوج دودلی معامله‌گران).`
            : `موج ۲ (${lengthPctOfRef ?? '--'}٪ موج ۱): معمولاً زیگزاگ با کاهش شدید حجم و اصلاح ۵۰ تا ۶۱.۸٪ (یا ۷۸.۶٪ در فلت).`;
        valid = valid && (scenario.patternType === 'ANTI_CYCLE' || lengthPctOfRef === null || lengthPctOfRef < 100);
      } else if (lbl === '3' || i === 2) {
        role = 'MOTIVE';
        lengthPctOfRef = w1Len > 0 ? Math.round((segLen / w1Len) * 100) : null;
        const w3IsShortest = w5Len > 0 && w1Len > 0 && w3Len < w1Len * 0.999 && w3Len < w5Len * 0.999;
        const w3Clear3Wave =
          !scenario.patternType.includes('DIAGONAL') &&
          candles.length > 0 &&
          span >= 10 &&
          PivotDetector.detectPivots(
            candles.slice(
              Math.max(0, Math.min(v0.candleIndex, v1.candleIndex)),
              Math.min(candles.length, Math.max(v0.candleIndex, v1.candleIndex) + 1)
            ),
            1,
            1,
            0.45
          ).length === 2;
        if (w3Clear3Wave || w3IsShortest) {
          valid = false;
          warnings.push(
            w3IsShortest
              ? 'خطای جلسه ۱۹ (قانون ۲): موج ۳ کوتاه‌ترین موج بین ۱، ۳ و ۵ است.'
              : 'خطای جلسه ۱۹ (T-19.9): موج ۳ ساختار ۳موجی واضح دارد (امواج اصلی باید ۵موجی یا شتابدار باشند).'
          );
        }
        traitFa =
          lengthPctOfRef !== null && lengthPctOfRef > 161.8
            ? `موج ۳ (${lengthPctOfRef}٪ > ۱۶۱.۸٪ موج ۱): قوی‌ترین موج با شیب تند، بیشترین حجم و کشیدگی رایج (فرصت ترید اصلی).`
            : `موج ۳ (${lengthPctOfRef ?? '--'}٪ موج ۱): قوی و پرشتاب با شیب تند، بیشترین حجم معاملات و ساختار ۵موجی ایده‌آل.`;
      } else if (lbl === '4' || i === 3) {
        role = 'CORRECTIVE';
        lengthPctOfRef = w3Len > 0 ? Math.round((segLen / w3Len) * 100) : null;
        traitFa = `موج ۴ (${lengthPctOfRef ?? '--'}٪ موج ۳): معمولاً مثلث یا فلت متناوب با موج ۲؛ اصلاح متداول ۲۳.۶ تا ۳۸.۲٪.`;
      } else if (lbl === '5' || i === 4) {
        role = 'MOTIVE';
        lengthPctOfRef = w3Len > 0 ? Math.round((segLen / w3Len) * 100) : null;
        const w4Len = len(3);
        const w5CoversW4 = verts[3] ? (isBull ? v1.price >= verts[3].price * 0.999 : v1.price <= verts[3].price * 1.001) : true;
        const w5Eval = PatternEngines.evaluateWave5Characteristics({
          wave5Len: segLen,
          wave3Len: w3Len > 0 ? w3Len : segLen * 1.1,
          wave4Len: w5CoversW4 ? undefined : Math.max(w4Len, segLen + 1),
          structureType: scenario.patternType === 'ENDING_DIAGONAL' ? 'ENDING_DIAGONAL' : 'IMPULSIVE'
        });
        if (!w5CoversW4) {
          valid = false;
          warnings.push('خطای جلسه ۱۹ (CB-Wave): موج ۵ حداقل ۱۰۰٪ موج ۴ را پوشش نداده است.');
        }
        traitFa = `موج ۵ (${lengthPctOfRef ?? '--'}٪ موج ۳): ${w5Eval.reasonFa}`;
      } else if (lbl === 'A' || i === 5) {
        role = 'MOTIVE';
        lengthPctOfRef = w5Len > 0 ? Math.round((segLen / w5Len) * 100) : null;
        const w5Item = items[4];
        const w5Subs: 3 | 5 = w5Item && w5Item.estimatedSubwaves <= 3 ? 3 : 5;
        const wASubs: 3 | 5 = subwaves >= 5 ? 5 : 3;
        const wAEval = PatternEngines.evaluateWaveACharacteristics({
          wave5Subwaves: w5Subs,
          waveASubwaves: wASubs,
          waveARetracePctOf5: lengthPctOfRef ?? 0
        });
        if (wAEval.classification === 'STANDARD') {
          waveASubwaveMatchStandard = true;
        }
        traitFa = `موج A (${lengthPctOfRef ?? '--'}٪ موج ۵): ${wAEval.reasonFa}`;
      } else if (lbl === 'B' || i === 6) {
        role = 'CORRECTIVE';
        const aLen = len(5);
        lengthPctOfRef = aLen > 0 ? Math.round((segLen / aLen) * 100) : null;
        const wBEval = PatternEngines.evaluateWaveBCharacteristics({
          subwaves: subwaves >= 5 ? 5 : 3,
          retracePctOfA: lengthPctOfRef ?? 0
        });
        traitFa = `موج B (${lengthPctOfRef ?? '--'}٪ موج A): ${wBEval.reasonFa}`;
      } else {
        role = 'MOTIVE';
        const bLen = len(6);
        lengthPctOfRef = bLen > 0 ? Math.round((segLen / bLen) * 100) : null;
        const cCoversB100 = bLen <= 0 || segLen >= bLen * 0.999;
        const cMeets92W5 = w5Len <= 0 || segLen >= w5Len * 0.92;
        const cPctOfW5 = w5Len > 0 ? Math.round((segLen / w5Len) * 100) : 100;
        const wCEval = PatternEngines.evaluateWaveCCharacteristics({
          coversWaveB100Pct: cCoversB100,
          pctOfWave5: cPctOfW5,
          structureType:
            scenario.patternType === 'TERMINAL'
              ? 'TERMINAL'
              : scenario.patternType === 'ENDING_DIAGONAL'
              ? 'DIAGONAL'
              : 'IMPULSIVE'
        });
        if (!cCoversB100) {
          valid = false;
          warnings.push('خطای جلسه ۱۹ (T-19.22): موج C باید ۱۰۰٪ موج B را پوشش دهد.');
        } else if (!cMeets92W5) {
          warnings.push('هشدار جلسه ۱۹ (T-19.23): موج C هنوز به حداقل ۹۲٪ موج ۵ نرسیده است.');
        }
        traitFa = `موج C (${lengthPctOfRef ?? '--'}٪ موج B): ${wCEval.reasonFa}`;
      }

      items.push({
        label: v1.label,
        role,
        lengthPctOfRef,
        candleSpan: span,
        estimatedSubwaves: subwaves,
        volumeProfile,
        traitFa,
        valid
      });
    }

    const waveAIdentificationWarningFa =
      items.some(it => it.label.toUpperCase().includes('A')) || verts.length >= 6
        ? 'نکته جلسه ۱۹: موج A سخت‌ترین موج برای تشخیص در لحظه وقوع است (ریسک اشتباه با موج ۴)؛ تا تأیید ۵۰–۶۱.۸٪ یا شکست ساختار صبر کنید.'
        : undefined;

    if (items.some(it => !it.valid)) {
      warnings.push('برخی امواج از حیث تعداد کندل (< ۳ کندل) یا پوشش قوانین اصلی نیازمند بازبینی هستند.');
    }

    const capitalManagementChecklistFa = [
      'چک‌لیست مدیریت سرمایه و سیگنال‌گیری (جلسه ۱۹):',
      '۱. مدیریت سرمایه: تفکیک بخش‌های سرمایه و پرهیز از ورود یکجا پیش از تأیید موج ۲ یا کف معتبر.',
      '۲. حد ضرر (SL): تثبیت زیر مبدأ موج ۱ (در موج ۲) و جابجایی پلکانی (TMV Trailing) پس از تاچ اهداف.',
      '۳. مدیریت ریسک: نسبت ریسک به ریوارد حداقل ۱ به ۲ و خروج پله‌ای روی نواحی PRZ/TMV.',
      '۴. ثبت تاریخچه: مستندسازی خطاهای موج‌شماری و پایبندی به ساده‌ترین سناریوی معتبر.'
    ];

    const signalGenerationChecklistFa = [
      'سیگنال‌گیری ۳بعدی (جلسه ۱۹):',
      '۱. اندیکاتورها: واگرایی MACD/RSI و میانگین متحرک هم‌راستا با جهت موج شماری.',
      '۲. الگوهای کلاسیک: شکست خط روند، حمایت/مقاومت و کندل‌های تأییدی روی نقاط PRZ.',
      '۳. تابلوخوانی: بررسی حجم معاملات، جریان نقدینگی، کد به کد، نسبت خریدار/فروشنده و عوامل غیرتکنیکال/خبر.'
    ];
    const riskManagementSummaryFa =
      'مدیریت ریسک (جلسه ۱۹): فعال‌سازی حد ضرر متحرک (Trailing Stop) روی سطوح TMV و سیو سود پله‌ای؛ بدون Trailing Stop ریسک معامله بالا است.';
    const priceActionRoleFa =
      'جایگاه پرایس اکشن: ابزار ستاپ‌گیری در کنار موج‌شماری است نه یک استراتژی مستقل؛ ترکیب پرایس اکشن + اندیکاتور + تابلوخوانی + موج‌شماری کامل‌ترین رویکرد است.';

    const validPct = items.length ? items.filter(i => i.valid).length / items.length : 0.8;
    const overallConfidence = Math.round(65 + validPct * 30);

    return {
      items,
      waveAIdentificationWarningFa,
      waveASubwaveMatchStandard,
      capitalManagementChecklistFa,
      signalGenerationChecklistFa,
      riskManagementSummaryFa,
      priceActionRoleFa,
      overallConfidence,
      warnings
    };
  }

  /**
   * Session 19 (§2.1, T-19.1..3): Wave 1 Characteristics
   */
  public static evaluateWave1Characteristics(params: {
    wave1Len: number;
    wave3Len: number;
    wave5Len: number;
    internalStructure?: 'DIAGONAL' | 'IMPULSIVE' | 'IDEAL_5_WAVE';
    volumeProfile?: 'LOW' | 'MODERATE' | 'HIGH';
  }): {
    classification: 'WEAK_STANDARD' | 'EXTENDED_RARE' | 'IDEAL_5_POSSIBLE_RARE';
    isWeak: boolean;
    isExtended: boolean;
    possible: boolean;
    reasonFa: string;
  } {
    if (params.wave1Len > params.wave3Len) {
      return {
        classification: 'EXTENDED_RARE',
        isWeak: false,
        isExtended: true,
        possible: true,
        reasonFa: 'موج ۱ بلندتر از موج ۳ است — کشیدگی موج ۱ (نادر).'
      };
    }
    if (params.internalStructure === 'IDEAL_5_WAVE') {
      return {
        classification: 'IDEAL_5_POSSIBLE_RARE',
        isWeak: params.wave1Len < params.wave3Len && params.wave1Len < params.wave5Len,
        isExtended: false,
        possible: true,
        reasonFa: 'ساختار ۵موجی ایده‌آل در موج ۱ ممکن است اما نادر محسوب می‌شود.'
      };
    }
    return {
      classification: 'WEAK_STANDARD',
      isWeak: params.wave1Len < params.wave3Len && params.wave1Len < params.wave5Len,
      isExtended: false,
      possible: true,
      reasonFa: 'موج ۱ ضعیف و کم‌حجم با ساختار شتابدار/قطری و فضای تردید بازار است.'
    };
  }

  /**
   * Session 19 (§2.2, T-19.4..6): Wave 2 Characteristics
   */
  public static evaluateWave2Characteristics(params: {
    retracePct: number;
    structureType: 'ZIGZAG' | 'FLAT' | 'TRIANGLE';
  }): {
    classification: 'IDEAL' | 'POSSIBLE' | 'RARE_20_PCT' | 'ANTI_CYCLE_VIOLATION';
    validImpulseWave2: boolean;
    reasonFa: string;
  } {
    if (params.retracePct > 100) {
      return {
        classification: 'ANTI_CYCLE_VIOLATION',
        validImpulseWave2: false,
        reasonFa: 'اصلاح موج ۲ بیش از ۱۰۰٪ موج ۱ است؛ نقض قانون ۱ و تغییر سناریو به آنتی‌سیکل.'
      };
    }
    if (params.structureType === 'TRIANGLE') {
      return {
        classification: 'RARE_20_PCT',
        validImpulseWave2: true,
        reasonFa: 'موج ۲ مثلث بسیار نادر است (احتمال حدود ۲۰٪).'
      };
    }
    if (params.structureType === 'ZIGZAG' && params.retracePct >= 50 && params.retracePct <= 65) {
      return {
        classification: 'IDEAL',
        validImpulseWave2: true,
        reasonFa: `موج ۲ زیگزاگ با اصلاح ${params.retracePct}٪ (محدوده ۵۰–۶۱.۸٪) ایده‌آل است.`
      };
    }
    return {
      classification: 'POSSIBLE',
      validImpulseWave2: true,
      reasonFa: `ساختار ${params.structureType} با اصلاح ${params.retracePct}٪ برای موج ۲ ممکن است.`
    };
  }

  /**
   * Session 19 (§2.3, T-19.7..9): Wave 3 Characteristics
   */
  public static evaluateWave3Characteristics(params: {
    wave1Len: number;
    wave3Len: number;
    wave5Len: number;
    subwaveCount?: 3 | 5;
  }): {
    classification: 'IDEAL' | 'EXTENDED' | 'STANDARD_NON_SHORTEST' | 'INVALID_3_WAVE' | 'INVALID_SHORTEST';
    valid: boolean;
    extended: boolean;
    reasonFa: string;
  } {
    if (params.subwaveCount === 3) {
      return {
        classification: 'INVALID_3_WAVE',
        valid: false,
        extended: false,
        reasonFa: 'خطا: موج ۳ نمی‌تواند ساختار ۳موجی باشد؛ شمارش اشتباه است.'
      };
    }
    if (params.wave3Len < params.wave1Len && params.wave3Len < params.wave5Len) {
      return {
        classification: 'INVALID_SHORTEST',
        valid: false,
        extended: false,
        reasonFa: 'خطا: موج ۳ کوتاه‌ترین موج بین امواج ۱، ۳ و ۵ است (نقض قانون ۲).'
      };
    }
    const pctOf1 = params.wave1Len > 0 ? (params.wave3Len / params.wave1Len) * 100 : 0;
    if (pctOf1 > 161.8) {
      return {
        classification: 'EXTENDED',
        valid: true,
        extended: true,
        reasonFa: `موج ۳ کشیده (${Math.round(pctOf1 * 10) / 10}٪ > ۱۶۱.۸٪ موج ۱) با شیب تند، قدرت و حجم بالا.`
      };
    }
    const isLongest = params.wave3Len > params.wave1Len && params.wave3Len > params.wave5Len;
    if (isLongest) {
      return {
        classification: 'IDEAL',
        valid: true,
        extended: false,
        reasonFa: 'موج ۳ قوی‌ترین موج (بلندتر از موج ۱ و ۵) با شیب تند، حجم بالا و ساختار ۵موجی ایده‌آل است.'
      };
    }
    return {
      classification: 'STANDARD_NON_SHORTEST',
      valid: true,
      extended: false,
      reasonFa: 'موج ۳ معتبر است (کوتاه‌ترین موج نیست، اما بلندترین موج روند نیز نمی‌باشد).'
    };
  }

  /**
   * Session 19 (§2.4, T-19.10..12): Wave 4 Characteristics
   */
  public static evaluateWave4Characteristics(params: {
    retracePctOf3: number;
    structureType: 'TRIANGLE' | 'FLAT' | 'ZIGZAG' | 'COMPLEX';
  }): {
    classification: 'IDEAL' | 'POSSIBLE' | 'DEEP_CORRECTION' | 'TERMINAL_OR_DIAGONAL';
    reasonFa: string;
  } {
    if (params.retracePctOf3 > 100) {
      return {
        classification: 'TERMINAL_OR_DIAGONAL',
        reasonFa: 'موج ۴ بیش از ۱۰۰٪ اصلاح کرده یا وارد حریم موج ۱ شده؛ سناریو ترمینال/قطر است.'
      };
    }
    if (params.retracePctOf3 > 50) {
      return {
        classification: 'DEEP_CORRECTION',
        reasonFa: `موج ۴ (${params.retracePctOf3}٪ > ۵۰٪ موج ۳) اصلاح عمیق دارد؛ ممکن است اما غیرمعمول.`
      };
    }
    if (params.structureType === 'TRIANGLE' && params.retracePctOf3 >= 23 && params.retracePctOf3 <= 40) {
      return {
        classification: 'IDEAL',
        reasonFa: `موج ۴ مثلث با اصلاح ${params.retracePctOf3}٪ (۲۳–۳۸.۲٪) ایده‌آل است.`
      };
    }
    return {
      classification: 'POSSIBLE',
      reasonFa: `ساختار ${params.structureType} با اصلاح ${params.retracePctOf3}٪ برای موج ۴ ممکن است.`
    };
  }

  /**
   * Session 19 (§2.5, T-19.13..15): Wave 5 Characteristics
   */
  public static evaluateWave5Characteristics(params: {
    wave5Len: number;
    wave3Len: number;
    wave4Len?: number;
    structureType?: 'IMPULSIVE' | 'ENDING_DIAGONAL';
  }): {
    classification: 'STANDARD' | 'COMMON_ENDING_DIAGONAL' | 'EXTENDED_RARE' | 'INVALID_CB_WAVE';
    valid: boolean;
    reasonFa: string;
  } {
    if (params.wave4Len !== undefined && params.wave5Len < params.wave4Len) {
      return {
        classification: 'INVALID_CB_WAVE',
        valid: false,
        reasonFa: 'نقض موج ۵: پوشش کمتر از ۱۰۰٪ موج ۴ (احتمال CB-Wave).'
      };
    }
    if (params.structureType === 'ENDING_DIAGONAL') {
      return {
        classification: 'COMMON_ENDING_DIAGONAL',
        valid: true,
        reasonFa: 'موج ۵ به صورت قطر پایانی (Ending Diagonal) تشکیل شده که بسیار رایج است.'
      };
    }
    if (params.wave5Len > params.wave3Len) {
      return {
        classification: 'EXTENDED_RARE',
        valid: true,
        reasonFa: 'موج ۵ بلندتر از موج ۳ است — کشیدگی موج ۵ (نادر و هشدار واگرایی).'
      };
    }
    return {
      classification: 'STANDARD',
      valid: true,
      reasonFa: 'موج ۵ کوتاه‌تر از موج ۳ با کاهش حجم و واگرایی استاندارد است.'
    };
  }

  /**
   * Session 19 (§2.6, T-19.16..18): Wave A Characteristics
   */
  public static evaluateWaveACharacteristics(params: {
    wave5Subwaves: 3 | 5;
    waveASubwaves: 3 | 5;
    waveARetracePctOf5: number;
  }): {
    classification: 'STANDARD' | 'POSSIBLE' | 'MISMATCH';
    confirmed: boolean;
    hardestWaveWarningFa: string;
    reasonFa: string;
  } {
    const confirmed = params.waveARetracePctOf5 > 38.2;
    let classification: 'STANDARD' | 'POSSIBLE' | 'MISMATCH' = 'MISMATCH';
    let reasonFa = '';
    if (params.wave5Subwaves === 3 && params.waveASubwaves === 5) {
      classification = 'STANDARD';
      reasonFa = 'موج ۵ سه‌موجی و موج A پنج‌موجی است — ساختار استاندارد موج A.';
    } else if (params.wave5Subwaves === 5 && params.waveASubwaves === 3) {
      classification = 'POSSIBLE';
      reasonFa = 'موج ۵ پنج‌موجی و موج A سه‌موجی است — ساختار ممکن برای موج A.';
    } else {
      classification = 'POSSIBLE';
      reasonFa = 'الگوی ریزموجی موج A نیاز به بررسی دقیق‌تر دارد.';
    }
    if (confirmed) {
      reasonFa += ` عبور موج A از ۳۸.۲٪ موج ۵ (${params.waveARetracePctOf5}٪) تغییر روند را تأیید می‌کند.`;
    } else {
      reasonFa += ` اصلاح موج A (${params.waveARetracePctOf5}٪ ≤ ۳۸.۲٪ موج ۵) هنوز تأیید قطعی ندارد؛ سخت‌ترین موج برای شناسایی است.`;
    }
    return {
      classification,
      confirmed,
      hardestWaveWarningFa: 'موج A سخت‌ترین موج برای تشخیص پایان است؛ با حمایت/مقاومت و سقف موج ۳/۴/۵ تأیید بگیرید.',
      reasonFa
    };
  }

  /**
   * Session 19 (§2.7, T-19.19..21): Wave B Characteristics
   */
  public static evaluateWaveBCharacteristics(params: {
    subwaves: 3 | 5;
    retracePctOfA: number;
  }): {
    patternType: 'FLAT' | 'SIMPLE_ZIGZAG' | 'IRREGULAR_FLAT';
    isXWaveLike: boolean;
    reasonFa: string;
  } {
    if (params.retracePctOfA > 100) {
      return {
        patternType: 'IRREGULAR_FLAT',
        isXWaveLike: true,
        reasonFa: `موج B (${params.retracePctOfA}٪ > ۱۰۰٪ موج A) الگوی فلت نامنظم با رفتار X-Wave و پیوت کلیدی معامله‌گران است.`
      };
    }
    if (params.subwaves === 3 && params.retracePctOfA >= 61.8 - 0.1) {
      return {
        patternType: 'FLAT',
        isXWaveLike: true,
        reasonFa: `موج B سه‌موجی با اصلاح ${params.retracePctOfA}٪ (≥ ۶۱.۸٪ موج A) الگوی فلت و پیوت مهم X-Wave تشکیل می‌دهد.`
      };
    }
    return {
      patternType: 'SIMPLE_ZIGZAG',
      isXWaveLike: true,
      reasonFa: `موج B (${params.retracePctOfA}٪ < ۶۱.۸٪ موج A) نشانگر زیگزاگ ساده و پیوت کلیدی شبیه X-Wave است.`
    };
  }

  /**
   * Session 19 (§2.8, T-19.22..24): Wave C Characteristics
   */
  public static evaluateWaveCCharacteristics(params: {
    coversWaveB100Pct: boolean;
    pctOfWave5: number;
    structureType?: 'IMPULSIVE' | 'DIAGONAL' | 'TERMINAL';
  }): {
    status: 'STANDARD' | 'VALID_BELOW_92_W5' | 'POSSIBLE_DIAGONAL_TERMINAL' | 'INVALID_MISSING_B_COVERAGE';
    valid: boolean;
    meets92PctWave5: boolean;
    reasonFa: string;
  } {
    if (!params.coversWaveB100Pct) {
      return {
        status: 'INVALID_MISSING_B_COVERAGE',
        valid: false,
        meets92PctWave5: params.pctOfWave5 >= 92,
        reasonFa: 'خطا: موج C باید حداقل ۱۰۰٪ موج B را پوشش دهد.'
      };
    }
    if (params.structureType === 'DIAGONAL' || params.structureType === 'TERMINAL') {
      return {
        status: 'POSSIBLE_DIAGONAL_TERMINAL',
        valid: true,
        meets92PctWave5: params.pctOfWave5 >= 92,
        reasonFa: `تشکیل موج C به صورت ${params.structureType === 'TERMINAL' ? 'ترمینال' : 'قطر'} (با پوشش ۱۰۰٪ B) ممکن است.`
      };
    }
    const meets92PctWave5 = params.pctOfWave5 >= 92;
    return {
      status: meets92PctWave5 ? 'STANDARD' : 'VALID_BELOW_92_W5',
      valid: true,
      meets92PctWave5,
      reasonFa: meets92PctWave5
        ? `موج C با پوشش ۱۰۰٪ B و ${params.pctOfWave5}٪ (≥ ۹۲٪) موج ۵ استاندارد و معتبر است.`
        : `موج C ۱۰۰٪ B را پوشش داده اما هنوز به هدف استاندارد ۹۲٪ موج ۵ نرسیده است.`
    };
  }

  /**
   * Session 19 (§2.9, T-19.25..26): Capital Management Post Chart Engineering
   */
  public static evaluateCapitalManagementPostChart(params: {
    hasWaveCounting: boolean;
    hasRiskManagement: boolean;
    hasPositionSizing: boolean;
    hasExitPlan: boolean;
  }): {
    status: 'COMPLETE' | 'INCOMPLETE' | 'NO_DIRECTION';
    complete: boolean;
    reasonFa: string;
  } {
    if (!params.hasWaveCounting) {
      return {
        status: 'NO_DIRECTION',
        complete: false,
        reasonFa: 'مدیریت سرمایه بدون موج‌شماری فاقد جهت تحلیلی است.'
      };
    }
    const complete = params.hasRiskManagement && params.hasPositionSizing && params.hasExitPlan;
    return {
      status: complete ? 'COMPLETE' : 'INCOMPLETE',
      complete,
      reasonFa: complete
        ? 'چرخه مهندسی چارت + مدیریت ریسک، مدیریت سرمایه و برنامه خروج کامل است.'
        : 'موج‌شماری بدون مدیریت سرمایه/ریسک/خروج ناقص است.'
    };
  }

  /**
   * Session 19 (§2.10, T-19.27..28): Signal Generation Methods
   */
  public static evaluateSignalGenerationMethods(params: {
    hasWaveCounting: boolean;
    usesIndicators?: boolean;
    usesClassicPatterns?: boolean;
    usesTabloFlow?: boolean;
  }): {
    status: 'COMPLETE' | 'UNCONFIRMED_ENTRY' | 'UNCLEAR_DIRECTION';
    complete: boolean;
    methodsCount: number;
    reasonFa: string;
  } {
    if (!params.hasWaveCounting) {
      return {
        status: 'UNCLEAR_DIRECTION',
        complete: false,
        methodsCount: 0,
        reasonFa: 'سیگنال‌گیری بدون موج‌شماری جهت بازار را نامشخص می‌گذارد.'
      };
    }
    const count =
      Number(Boolean(params.usesIndicators)) +
      Number(Boolean(params.usesClassicPatterns)) +
      Number(Boolean(params.usesTabloFlow));
    const complete = count >= 1;
    return {
      status: complete ? 'COMPLETE' : 'UNCONFIRMED_ENTRY',
      complete,
      methodsCount: count,
      reasonFa: complete
        ? `موج‌شماری همراه با ${count} ابزار سیگنال‌گیری (اندیکاتور/کلاسیک/تابلو) کامل است.`
        : 'موج‌شماری بدون سیگنال‌گیری، ورود بدون تأیید محسوب می‌شود (ناقص).'
    };
  }

  /**
   * Session 19 (§2.11, T-19.29..30): Risk Management (Trailing Stop & Stepped Take Profit)
   */
  public static evaluateRiskManagementReadiness(params: {
    trailingStopActive: boolean;
    steppedTakeProfit?: boolean;
  }): {
    status: 'COMPLETE_RISK_MANAGEMENT' | 'HIGH_RISK';
    riskLevel: 'CONTROLLED' | 'HIGH';
    reasonFa: string;
  } {
    if (params.trailingStopActive) {
      return {
        status: 'COMPLETE_RISK_MANAGEMENT',
        riskLevel: 'CONTROLLED',
        reasonFa: 'Trailing Stop فعال است؛ مدیریت ریسک و سیو سود کامل ارزیابی می‌شود.'
      };
    }
    return {
      status: 'HIGH_RISK',
      riskLevel: 'HIGH',
      reasonFa: 'بدون Trailing Stop معامله دارای ریسک بالا است.'
    };
  }

  /**
   * Session 19 (§2.12, T-19.31..32): Price Action as Tool, Not Strategy
   */
  public static evaluatePriceActionRole(params: {
    usesPriceAction: boolean;
    hasWaveCounting: boolean;
    usesIndicators?: boolean;
    usesTablo?: boolean;
  }): {
    status: 'COMPLETE' | 'USEFUL_TOOL' | 'INCOMPLETE_STANDALONE';
    isUseful: boolean;
    reasonFa: string;
  } {
    if (params.usesPriceAction && !params.hasWaveCounting) {
      return {
        status: 'INCOMPLETE_STANDALONE',
        isUseful: false,
        reasonFa: 'پرایس اکشن به‌تنهایی استراتژی کامل نیست و بدون موج‌شماری ناقص است.'
      };
    }
    if (params.usesPriceAction && params.hasWaveCounting && params.usesIndicators && params.usesTablo) {
      return {
        status: 'COMPLETE',
        isUseful: true,
        reasonFa: 'پرایس اکشن + موج‌شماری + اندیکاتور + تابلوخوانی یک سیستم کامل است.'
      };
    }
    return {
      status: 'USEFUL_TOOL',
      isUseful: params.usesPriceAction && params.hasWaveCounting,
      reasonFa: 'پرایس اکشن در کنار موج‌شماری یک ابزار ستاپ‌گیری بسیار مفید است.'
    };
  }

  /**
   * Session 19 (§2.13, T-19.33..34): Post-Course Learning Path
   */
  public static evaluatePostCoursePath(params: {
    readsGlennNeelyBook: boolean;
    studiesPackages: boolean;
    practicesCharts: boolean;
  }): {
    status: 'COMPLETE' | 'INCOMPLETE';
    complete: boolean;
    reasonFa: string;
  } {
    const complete = params.readsGlennNeelyBook && params.studiesPackages && params.practicesCharts;
    return {
      status: complete ? 'COMPLETE' : 'INCOMPLETE',
      complete,
      reasonFa: complete
        ? 'مسیر پس از دوره (کتاب گلن نیلی + پکیج‌های تخصصی + تمرین صدها تحلیل) کامل است.'
        : 'اکتفا به بخشی از مسیر بدون تمرین و مطالعه تکمیلی ناقص است.'
    };
  }

  /**
   * Session 19 (§2.14, T-19.35..36): Final Advice on Wave Counting Affinity
   */
  public static evaluateFinalWaveCountingFit(params: {
    connectsWithWaveCounting: boolean;
  }): {
    decision: 'CONTINUE' | 'STOP_DO_NOT_WASTE_TIME';
    shouldContinue: boolean;
    reasonFa: string;
  } {
    if (params.connectsWithWaveCounting) {
      return {
        decision: 'CONTINUE',
        shouldContinue: true,
        reasonFa: 'ارتباط با موج‌شماری برقرار شده است؛ با تمرین مستمر ادامه دهید.'
      };
    }
    return {
      decision: 'STOP_DO_NOT_WASTE_TIME',
      shouldContinue: false,
      reasonFa: 'اگر با موج‌شماری ارتباط برقرار نکردید، ادامه ندهید تا وقت و سرمایه هدر نرود.'
    };
  }

  /**
   * Session 19 CLI JSON Contract (`018-eight-waves-characteristics`).
   */
  public static runSession19CharacteristicsCli(jsonInput: string): string {
    try {
      const req = JSON.parse(jsonInput) as {
        action?: string;
        payload?: Record<string, unknown>;
      };
      const p = req.payload || {};
      let result: unknown;
      switch (req.action) {
        case 'evaluate_wave1':
          result = PatternEngines.evaluateWave1Characteristics({
            wave1Len: Number(p.wave1Len ?? 100),
            wave3Len: Number(p.wave3Len ?? 160),
            wave5Len: Number(p.wave5Len ?? 120),
            internalStructure: p.internalStructure as 'DIAGONAL' | 'IMPULSIVE' | 'IDEAL_5_WAVE' | undefined
          });
          break;
        case 'evaluate_wave2':
          result = PatternEngines.evaluateWave2Characteristics({
            retracePct: Number(p.retracePct ?? 61.8),
            structureType: (p.structureType as 'ZIGZAG' | 'FLAT' | 'TRIANGLE') ?? 'ZIGZAG'
          });
          break;
        case 'evaluate_wave3':
          result = PatternEngines.evaluateWave3Characteristics({
            wave1Len: Number(p.wave1Len ?? 100),
            wave3Len: Number(p.wave3Len ?? 180),
            wave5Len: Number(p.wave5Len ?? 110),
            subwaveCount: p.subwaveCount as 3 | 5 | undefined
          });
          break;
        case 'evaluate_wave4':
          result = PatternEngines.evaluateWave4Characteristics({
            retracePctOf3: Number(p.retracePctOf3 ?? 38.2),
            structureType: (p.structureType as 'TRIANGLE' | 'FLAT' | 'ZIGZAG' | 'COMPLEX') ?? 'TRIANGLE'
          });
          break;
        case 'evaluate_wave5':
          result = PatternEngines.evaluateWave5Characteristics({
            wave5Len: Number(p.wave5Len ?? 90),
            wave3Len: Number(p.wave3Len ?? 160),
            wave4Len: p.wave4Len !== undefined ? Number(p.wave4Len) : undefined,
            structureType: p.structureType as 'IMPULSIVE' | 'ENDING_DIAGONAL' | undefined
          });
          break;
        case 'evaluate_wave_a':
          result = PatternEngines.evaluateWaveACharacteristics({
            wave5Subwaves: (Number(p.wave5Subwaves ?? 3) === 5 ? 5 : 3) as 3 | 5,
            waveASubwaves: (Number(p.waveASubwaves ?? 5) === 3 ? 3 : 5) as 3 | 5,
            waveARetracePctOf5: Number(p.waveARetracePctOf5 ?? 45)
          });
          break;
        case 'evaluate_wave_b':
          result = PatternEngines.evaluateWaveBCharacteristics({
            subwaves: (Number(p.subwaves ?? 3) === 5 ? 5 : 3) as 3 | 5,
            retracePctOfA: Number(p.retracePctOfA ?? 61.8)
          });
          break;
        case 'evaluate_wave_c':
          result = PatternEngines.evaluateWaveCCharacteristics({
            coversWaveB100Pct: Boolean(p.coversWaveB100Pct ?? true),
            pctOfWave5: Number(p.pctOfWave5 ?? 95),
            structureType: p.structureType as 'IMPULSIVE' | 'DIAGONAL' | 'TERMINAL' | undefined
          });
          break;
        case 'evaluate_capital_management':
          result = PatternEngines.evaluateCapitalManagementPostChart({
            hasWaveCounting: Boolean(p.hasWaveCounting ?? true),
            hasRiskManagement: Boolean(p.hasRiskManagement ?? true),
            hasPositionSizing: Boolean(p.hasPositionSizing ?? true),
            hasExitPlan: Boolean(p.hasExitPlan ?? true)
          });
          break;
        case 'evaluate_signal_generation':
          result = PatternEngines.evaluateSignalGenerationMethods({
            hasWaveCounting: Boolean(p.hasWaveCounting ?? true),
            usesIndicators: Boolean(p.usesIndicators ?? true),
            usesClassicPatterns: Boolean(p.usesClassicPatterns ?? false),
            usesTabloFlow: Boolean(p.usesTabloFlow ?? false)
          });
          break;
        case 'evaluate_risk_management':
          result = PatternEngines.evaluateRiskManagementReadiness({
            trailingStopActive: Boolean(p.trailingStopActive ?? true),
            steppedTakeProfit: Boolean(p.steppedTakeProfit ?? true)
          });
          break;
        case 'evaluate_price_action_role':
          result = PatternEngines.evaluatePriceActionRole({
            usesPriceAction: Boolean(p.usesPriceAction ?? true),
            hasWaveCounting: Boolean(p.hasWaveCounting ?? true),
            usesIndicators: Boolean(p.usesIndicators ?? false),
            usesTablo: Boolean(p.usesTablo ?? false)
          });
          break;
        case 'evaluate_post_course_path':
          result = PatternEngines.evaluatePostCoursePath({
            readsGlennNeelyBook: Boolean(p.readsGlennNeelyBook ?? true),
            studiesPackages: Boolean(p.studiesPackages ?? true),
            practicesCharts: Boolean(p.practicesCharts ?? true)
          });
          break;
        case 'evaluate_final_fit':
          result = PatternEngines.evaluateFinalWaveCountingFit({
            connectsWithWaveCounting: Boolean(p.connectsWithWaveCounting ?? true)
          });
          break;
        default:
          return JSON.stringify({
            status: 'error',
            feature: '018-eight-waves-characteristics',
            message: `Unknown action: ${req.action}`
          });
      }
      return JSON.stringify({
        status: 'ok',
        feature: '018-eight-waves-characteristics',
        action: req.action,
        result
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        feature: '018-eight-waves-characteristics',
        message: err instanceof Error ? err.message : 'Invalid JSON payload'
      });
    }
  }
}


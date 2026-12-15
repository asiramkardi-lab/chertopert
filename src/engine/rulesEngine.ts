/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * FEI Rules Engine - Complete Bahari Elliott Wave Validator & Multi-Hypothesis Scenario Generator
 * Covers: C06, C07 (R1, R2, R3), C08, C09, C10, C11, C17, C18, C19, C20, C21, C22, C23, C24, C26, C30
 */

import {
  PatternFamily,
  PatternHypothesisEvaluation,
  PatternMatrixCategory,
  WaveVertex,
  RuleValidationItem,
  WaveDirection,
  TargetItem,
  Candle,
  WaveScenario,
  WaveDegree,
  WaveRole,
  ScenarioProjectionReport,
  PatternIdealnessClass,
  DrawnWaveStructureKind,
  CorrectiveWaveLegInspection,
  UnifiedPatternCandidateSummary,
  UnifiedPatternDetectionReport,
  DiagonalAnalysisReport,
  ZigzagAnalysisReport,
  FlatAnalysisReport,
  FlatSubtype,
  TriangleAnalysisOptions,
  TriangleAnalysisReport,
  ComplexAnalysisOptions,
  ComplexPatternReport,
  MarketTerminalScenarioWarning,
  SequentialWavePhaseDescriptor,
  ScenarioCategory
} from '../types/elliott';
import { PivotDetector, getPivotWindowForTimeframe } from './pivotDetector';
import {
  FractalEngine,
  identifyDiagonal,
  identifyZigzag,
  calculateZigzagTargets,
  DiagonalVertexInput
} from './fractalEngine';
import { PatternEngines } from './patternEngines';
import { TargetProjectionEngine } from './targetProjectionEngine';
import { TrendStrengthIndicator } from './trendStrengthIndicator';
import {
  evaluateWave2Retracement,
  evaluateWave3NotShortest,
  evaluateWave4Overlap,
  evaluateZigzagWaveB,
  evaluateFlatWaveB,
  cleanFloat
} from './waveToleranceLayer';

let scenarioIdSeq = 0;
function nextScenarioStamp(): string {
  scenarioIdSeq += 1;
  return `${Date.now()}_${scenarioIdSeq}`;
}

export type WaveExtensionTarget = 'WAVE_1' | 'WAVE_3' | 'WAVE_5' | null;
export type MislabelingStatus = 'CLEAN' | 'MISLABELING' | 'VALID_ALTERNATIVE' | 'INVALID';

export interface AbsoluteBottomEvaluation {
  formed: boolean;
  absoluteBottomIdx: number;
  absoluteBottomPrice: number;
  validLowIdx: number | null;
  validLowInvalidated: boolean;
  boundaryIssuesFa?: string[];
  reasonFa: string;
}

export interface NonIdealPatternFlag {
  isNonIdeal: boolean;
  category: 'DIAGONAL' | 'ANTI_DIAGONAL' | 'TERMINAL' | 'ANTI_TERMINAL' | 'ANTI_CYCLE';
  subCategory?: string;
  isDetected33333Diagonal: boolean;
  suggestedPattern?: PatternFamily;
  labelFa: string;
  reasonFa: string;
}

export interface FlatPatternFlag {
  isFlaggedFlat: boolean;
  isStructure335: boolean;
  structureSignature: string;
  bRetracePct: number;
  cPctOfB: number;
  meetsB618Rule: boolean;
  macroCategory: 'REGULAR' | 'IRREGULAR' | 'RUNNING';
  subtype: FlatSubtype;
  subtypeLabelFa: string;
  subtypeLabelEn: string;
  suggestedPattern: 'FLAT_REGULAR' | 'FLAT_EXPANDED' | 'FLAT_RUNNING';
  isRunningExcluded: boolean;
  isSevereRunning?: boolean;
  exclusionReasonFa?: string;
  nonFlatStructureKind?: 'SIMPLE_ZIGZAG' | 'IDEAL_ZIGZAG' | 'ANTI_ZIGZAG' | 'OTHER';
  borderlineNotesFa?: string[];
  labelFa: string;
  reasonFa: string;
}

export interface MarketTerminalFlag {
  isFlatAtMarketEnd: boolean;
  isFlatScenario: boolean;
  terminalCandleIndex: number;
  totalCandles: number;
  distanceFromEndCandles: number;
  thresholdCandles: number;
  warningLabelFa: string;
  warningReasonFa: string;
  countingPriorityNoteFa: string;
}

export interface ValidationSummary {
  patternType: PatternFamily;
  direction: WaveDirection;
  isValid: boolean;
  validityScore: number;
  idealnessScore: number;
  confidenceScore: number;
  rules: RuleValidationItem[];
  suggestedAlternative?: PatternFamily;
  alternativeReason?: string;
  targets: TargetItem[];
  invalidationPrice: number;
  detectedExtension?: WaveExtensionTarget;
  mislabelingStatus?: MislabelingStatus;
  mislabelingReasonFa?: string;
  relabelingScopeFa?: string;
  wave5TerminalWarning?: boolean;
  wave5TerminalDetected?: boolean;
  wave5TerminalSignalStrength?: 'STRONG_SELL' | 'STRONG_BUY' | 'WEAK' | 'NONE';
  wave1ExtensionProbable?: boolean;
  wave4ComplexCorrectionProbable?: boolean;
  wave5TruncationOrTerminalHint?: boolean;
  nonIdealPatternFlag?: NonIdealPatternFlag;
  flatPatternFlag?: FlatPatternFlag;
  marketTerminalFlag?: MarketTerminalFlag;
  triangleReport?: TriangleAnalysisReport;
  unifiedDetection?: UnifiedPatternDetectionReport;
}

export type MarketTrendRegime = 'IMPULSE' | 'CORRECTION' | 'SIDE';

export interface MarketTrendClassification {
  regime: MarketTrendRegime;
  labelFa: string;
  shortLabelFa: string;
  confidence: number;
  efficiencyRatio: number;
  rangeAtrRatio: number;
  descriptionFa: string;
}

export interface WaveFixSuggestion {
  id: string;
  ruleId: string;
  kind: 'MORPH_PATTERN' | 'ADJUST_VERTICES';
  titleFa: string;
  descriptionFa: string;
  previewDiffFa: string;
  impactBadgeFa: string;
  targetPattern?: PatternFamily;
  updatedVertices?: WaveVertex[];
}

export const SCENARIO_COLORS = [
  '#38bdf8', // Sky Blue
  '#f59e0b', // Amber
  '#a855f7', // Purple
  '#10b981', // Emerald
  '#fb7185', // Rose
  '#2dd4bf', // Teal
  '#e879f9', // Fuchsia
  '#60a5fa'  // Blue
];

export const PATTERN_LABELS_FA: Record<PatternFamily, string> = {
  IDEAL_CYCLE: 'سیکل ایده‌آل (Ideal 5-Wave)',
  TERMINAL: 'ترمینال (Terminal - موج ۵ کوتاه)',
  ANTI_TERMINAL: 'آنتی‌ترمینال (Anti-Terminal - موج ۵ ممتد)',
  LEADING_DIAGONAL: 'قطر پیشرو (Leading Diagonal)',
  ANTI_LEADING_DIAGONAL: 'قطر پیشرو آنتی (Anti-Leading Diagonal)',
  ENDING_DIAGONAL: 'قطر پایانی (Ending Diagonal)',
  ANTI_DIAGONAL: 'آنتی‌قطر (Anti-Diagonal)',
  ANTI_CYCLE: 'آنتی‌سیکل (Anti-Cycle 3-5)',
  ZIGZAG: 'زیگزاگ اصلاحی (Zigzag 5-3-5)',
  FLAT_REGULAR: 'فلت متعارف (Regular Flat 3-3-5)',
  FLAT_EXPANDED: 'فلت گسترش‌یافته (Expanded Flat)',
  FLAT_RUNNING: 'فلت رانینگ (Running Flat)',
  TRIANGLE_CONVERGING: 'مثلث همگرا / مانع (A-B-C-D-E)',
  TRIANGLE_EXPANDING: 'مثلث واگرا / گستشی (Expanding)',
  COMPLEX_COMBINATION: 'ساختار ترکیبی (W-X-Y)'
};

export function inferWaveRole(
  label: string,
  parentPatternType?: PatternFamily,
  legIndex?: number,
  parentScenario?: WaveScenario
): WaveRole {
  const clean = label.replace(/[()VW\s]/g, '').toUpperCase();
  let effectivePattern = parentPatternType;
  if (
    parentScenario?.metadata?.sequencePhases &&
    parentScenario.metadata.sequencePhases.length > 0 &&
    legIndex !== undefined
  ) {
    const endVertexIndex = legIndex + 1;
    const owningPhase = parentScenario.metadata.sequencePhases.find(
      p => endVertexIndex > p.startVertexIndex && endVertexIndex <= p.endVertexIndex
    );
    if (owningPhase) {
      effectivePattern = owningPhase.patternType;
    }
  }

  if (effectivePattern) {
    if (
      effectivePattern === 'TRIANGLE_CONVERGING' ||
      effectivePattern === 'TRIANGLE_EXPANDING' ||
      effectivePattern === 'COMPLEX_COMBINATION' ||
      effectivePattern === 'ENDING_DIAGONAL' ||
      effectivePattern === 'ANTI_DIAGONAL' ||
      effectivePattern === 'LEADING_DIAGONAL' ||
      effectivePattern === 'ANTI_LEADING_DIAGONAL'
    ) {
      return 'CORRECTIVE';
    }
    if (
      effectivePattern === 'FLAT_REGULAR' ||
      effectivePattern === 'FLAT_EXPANDED' ||
      effectivePattern === 'FLAT_RUNNING'
    ) {
      return clean === 'C' ? 'MOTIVE' : 'CORRECTIVE';
    }
    if (effectivePattern === 'ZIGZAG') {
      return clean === 'B' ? 'CORRECTIVE' : 'MOTIVE';
    }
  }
  if (['2', '4', 'B', 'X', 'XX', 'D', 'W', 'Y', 'Z', 'E'].includes(clean)) return 'CORRECTIVE';
  return 'MOTIVE';
}

export function getScenarioCategory(sc: WaveScenario): ScenarioCategory {
  if (sc.metadata?.scenarioCategory) return sc.metadata.scenarioCategory;
  if (
    sc.metadata?.sequenceKind ||
    (sc.metadata?.sequencePhases && sc.metadata.sequencePhases.length >= 2)
  ) {
    return 'SEQUENTIAL';
  }
  if (
    [
      'ZIGZAG',
      'FLAT_REGULAR',
      'FLAT_EXPANDED',
      'FLAT_RUNNING',
      'TRIANGLE_CONVERGING',
      'TRIANGLE_EXPANDING',
      'COMPLEX_COMBINATION'
    ].includes(sc.patternType)
  ) {
    return 'CORRECTIVE';
  }
  return 'MOTIVE';
}

function normalizeLabelAscii(raw: string): string {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return raw
    .replace(/[۰-۹]/g, ch => String(fa.indexOf(ch)))
    .replace(/[٠-٩]/g, ch => String(ar.indexOf(ch)))
    .trim()
    .toUpperCase();
}

export interface AntiCyclePlacementClassification {
  extendedAllowed: boolean;
  motiveHarmonicOnlySlot: boolean;
  slotLabelFa: string;
  forbiddenReasonFa?: string;
}

/**
 * Bahari Session 6 (2.12 & Harmonic vs Extended Anti-Cycle):
 * - Harmonic-only slots: Wave 1, 2, 3, and 4 (Extended in Wave 2 violates Rule 1; Extended in Wave 4 violates Rule 3 unless Terminal).
 * - Extended-allowed slots: Wave B & C, subwaves 2-5 of Wave A/C, and subwaves 4-5 of Wave 3 (plus ROOT).
 */
export function classifyAntiCyclePlacement(
  parentRole: WaveRole,
  parentWaveLabel: string = ''
): AntiCyclePlacementClassification {
  const norm = normalizeLabelAscii(parentWaveLabel);
  const compact = norm.replace(/موج|ریزموج|SUBWAVE|WAVE/g, '').replace(/[()VW\s]/g, '');

  const isSubOf3 =
    /([45]\s*(از|OF|IN)\s*(موج\s*)?3)/.test(norm) ||
    /(موج\s*3|WAVE\s*3|\b3\b).*[→\.\/\-]\s*(موج\s*)?[45]\b/.test(norm) ||
    /^3[\.\/\-→][45]$/.test(compact);

  if (isSubOf3) {
    return {
      extendedAllowed: true,
      motiveHarmonicOnlySlot: false,
      slotLabelFa: 'ریزموج ۴ یا ۵ از موج ۳'
    };
  }

  const isSubOfAC =
    /([2345]\s*(از|OF|IN)\s*(موج\s*)?[AC])/.test(norm) ||
    /((موج\s*)?[AC]\b).*[→\.\/\-]\s*(موج\s*)?[2345]\b/.test(norm) ||
    /^[AC][\.\/\-→][2345]$/.test(compact);

  if (isSubOfAC) {
    return {
      extendedAllowed: true,
      motiveHarmonicOnlySlot: false,
      slotLabelFa: 'ریزموج ۲ تا ۵ از موج A یا C'
    };
  }

  const tail = compact.split(/[→\.\/\-]/).pop() || compact;
  const isWaveBOrC = /\b[BC]\b/.test(norm) || compact === 'B' || compact === 'C' || compact === 'BC' || compact === 'B&C' || compact.includes('B') || compact.includes('C');
  const isExplicitWave2 = tail === '2' || /^موج\s*2$/.test(norm);
  const isExplicitWave4 = tail === '4' || /^موج\s*4$/.test(norm);
  const isExplicitWave1Or3 = tail === '1' || tail === '3' || /^موج\s*[13]$/.test(norm);

  if (isExplicitWave2) {
    return {
      extendedAllowed: false,
      motiveHarmonicOnlySlot: true,
      slotLabelFa: 'موج ۲',
      forbiddenReasonFa: 'آنتی‌سیکل گسترده (>۱۰۰٪) در موج ۲ باعث نقض قانون ۱ شده و نامعتبر است (در موج ۱، ۲، ۳ و ۴ فقط نوع هارمونیک مجاز است).'
    };
  }

  if (isExplicitWave4) {
    return {
      extendedAllowed: false,
      motiveHarmonicOnlySlot: true,
      slotLabelFa: 'موج ۴',
      forbiddenReasonFa: 'آنتی‌سیکل گسترده (>۱۰۰٪) در موج ۴ باعث نقض قانون ۳ شده و نامعتبر است (مگر ترمینال؛ در موج ۱، ۲، ۳ و ۴ فقط نوع هارمونیک مجاز است).'
    };
  }

  if (isExplicitWave1Or3 || (parentRole === 'MOTIVE' && !isWaveBOrC)) {
    return {
      extendedAllowed: false,
      motiveHarmonicOnlySlot: true,
      slotLabelFa: parentWaveLabel || 'موج ۱ / ۳',
      forbiddenReasonFa: 'در موج ۱، ۲، ۳ و ۴ فقط آنتی‌سیکل هارمونیک مجاز است و آنتی‌سیکل گسترده در این موقعیت نامعتبر می‌باشد.'
    };
  }

  return {
    extendedAllowed: true,
    motiveHarmonicOnlySlot: false,
    slotLabelFa: isWaveBOrC ? 'موج B / C' : parentWaveLabel || 'کلان'
  };
}

const FLAT_SUBTYPE_METADATA: Record<FlatSubtype, { en: string; fa: string }> = {
  REGULAR: { en: 'Regular', fa: 'فلت متعارف' },
  B_DEFICIENT: { en: 'B-Deficient', fa: 'فلت B ناقص' },
  C_DEFICIENT: { en: 'C-Deficient', fa: 'فلت C ناقص' },
  DOUBLE_DEFICIENT: { en: 'Double-Deficient', fa: 'فلت ناقص دوگانه' },
  IRREGULAR: { en: 'Irregular', fa: 'فلت نامنظم' },
  IRREGULAR_DEFICIENT: { en: 'Irregular-Deficient', fa: 'فلت نامنظم ناقص' },
  IRREGULAR_EXTENDED: { en: 'Irregular-Extended', fa: 'فلت نامنظم کشیده' },
  RUNNING_DEPRECATED: { en: 'Running', fa: 'فلت جاری (حذف از معامله)' }
};

export class RulesEngine {
  /**
   * Session 13 Helper: Identifies 'Running' Flat patterns (B > 100% A and C < 61.8% B)
   * so they can be excluded from standard counting & trading.
   */
  public static identifyRunningFlatForExclusion(params: {
    bRetracePct: number;
    cPctOfB?: number;
    hasCVertex?: boolean;
    pattern?: PatternFamily;
    subtype?: FlatSubtype;
  }): {
    isRunningFlat: boolean;
    shouldExclude: boolean;
    isSevereRunning: boolean;
    reasonFa: string;
  } {
    const hasC = params.hasCVertex ?? params.cPctOfB !== undefined;
    const cPct = params.cPctOfB ?? 0;
    const isRunningByRatios =
      params.bRetracePct > 100.1 && (hasC ? cPct < 61.8 : params.pattern === 'FLAT_RUNNING');
    const isRunningFlat = params.subtype === 'RUNNING_DEPRECATED' || isRunningByRatios;
    const isSevereRunning = isRunningFlat && hasC && cPct < 45;

    return {
      isRunningFlat,
      shouldExclude: isRunningFlat,
      isSevereRunning,
      reasonFa: isRunningFlat
        ? isSevereRunning
          ? `فلت جاری شدید (B=${params.bRetracePct}% > ۱۰۰٪ و C=${cPct}% < ۴۵٪): قوانین فرکتال را برهم می‌ریزد و برای معامله/شمارش حذف می‌شود.`
          : `فلت جاری (Running Flat: B=${params.bRetracePct}% > ۱۰۰٪ و C=${hasC ? `${cPct}% < ۶۱.۸٪` : 'ناقص'}): طبق جلسه ۱۳ منسوخ بوده و از شمارش استاندارد مستثنی (Exclude) می‌شود.`
        : 'الگوی جاری نیست و نیازی به حذف ندارد.'
    };
  }

  /**
   * Session 13 Helper: Returns true if the given WaveScenario is a 'Running' Flat
   * (B > 100% A and C < 61.8% B, or subtype RUNNING_DEPRECATED) flagged for exclusion/removal.
   */
  public static isExcludedFlat(scenario: WaveScenario, candles?: Candle[]): boolean {
    if (!scenario) return false;
    if (scenario.vertices.length < 3) {
      return scenario.patternType === 'FLAT_RUNNING';
    }
    const check = this.FlatPatternValidator(
      scenario.patternType,
      scenario.vertices,
      scenario.direction,
      candles
    );
    if (check.isRunningExcluded || check.subtype === 'RUNNING_DEPRECATED') {
      return true;
    }
    if (check.flag) {
      return this.identifyRunningFlatForExclusion({
        bRetracePct: check.flag.bRetracePct,
        cPctOfB: check.flag.cPctOfB,
        hasCVertex: scenario.vertices.length >= 4,
        pattern: scenario.patternType,
        subtype: check.flag.subtype
      }).shouldExclude;
    }
    return scenario.patternType === 'FLAT_RUNNING';
  }

  /**
   * Session 13 Helper: Filters a list of WaveScenarios, separating standard scenarios from
   * 'Running' Flat scenarios flagged for exclusion.
   */
  public static excludeRunningFlats(
    scenarios: WaveScenario[],
    candles?: Candle[]
  ): {
    retained: WaveScenario[];
    excluded: Array<{ scenario: WaveScenario; reasonFa: string; isSevereRunning: boolean }>;
  } {
    const retained: WaveScenario[] = [];
    const excluded: Array<{ scenario: WaveScenario; reasonFa: string; isSevereRunning: boolean }> = [];
    for (const sc of scenarios) {
      const check = this.FlatPatternValidator(sc.patternType, sc.vertices, sc.direction, candles);
      const ratioCheck = check.flag
        ? this.identifyRunningFlatForExclusion({
            bRetracePct: check.flag.bRetracePct,
            cPctOfB: check.flag.cPctOfB,
            hasCVertex: sc.vertices.length >= 4,
            pattern: sc.patternType,
            subtype: check.flag.subtype
          })
        : { isRunningFlat: false, shouldExclude: false, isSevereRunning: false, reasonFa: '' };
      if (this.isExcludedFlat(sc, candles) || check.isRunningExcluded || ratioCheck.shouldExclude) {
        excluded.push({
          scenario: sc,
          reasonFa: check.exclusionReasonFa || ratioCheck.reasonFa,
          isSevereRunning: ratioCheck.isSevereRunning
        });
      } else {
        retained.push(sc);
      }
    }
    return { retained, excluded };
  }

  public static evaluateFlat335Rule(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    candles?: Candle[],
    internalSubwaves?: [3 | 5, 3 | 5, 3 | 5]
  ): FlatPatternFlag | undefined {
    if (vertices.length < 3) return undefined;
    const isBull = direction === 'BULLISH';
    const p0 = vertices[0].price;
    const p1 = vertices[1].price;
    const p2 = vertices[2].price;
    const p3 = vertices[3]?.price;

    const lenA = Math.abs(p1 - p0);
    // In corrective 0-A-B-C, B moves opposite to A
    const aIsUp = p1 >= p0;
    const retraceB = aIsUp ? Math.max(0, p1 - p2) : Math.max(0, p2 - p1);
    if (lenA <= 1e-6) return undefined;

    const bRetracePct = Math.round((retraceB / lenA) * 1000) / 10;
    const lenC = p3 !== undefined ? Math.abs(p3 - p2) : 0;
    const cPctOfB = retraceB > 1e-6 && p3 !== undefined ? Math.round((lenC / retraceB) * 1000) / 10 : 0;

    const resolveSubwave = (vIdx: number, fallback: 3 | 5 | null): 3 | 5 | null => {
      const v = vertices[vIdx] as (WaveVertex & { subwaveCount?: number }) | undefined;
      if (v && (v.subwaveCount === 3 || v.subwaveCount === 5)) return v.subwaveCount;
      if (candles && candles.length >= 12 && vIdx > 0 && vertices[vIdx]) {
        const s = Math.max(0, Math.min(candles.length - 1, Math.min(vertices[vIdx - 1].candleIndex, vertices[vIdx].candleIndex)));
        const e = Math.max(s, Math.min(candles.length - 1, Math.max(vertices[vIdx - 1].candleIndex, vertices[vIdx].candleIndex)));
        const slice = candles.slice(s, e + 1);
        if (slice.length >= 7) {
          const pivCount = PivotDetector.detectPivots(slice, 1, 1, 0.45).length;
          if (pivCount >= 4) return 5;
          if (pivCount >= 2) return 3;
        }
      }
      return fallback;
    };

    const isFlatSelected = pattern === 'FLAT_REGULAR' || pattern === 'FLAT_EXPANDED' || pattern === 'FLAT_RUNNING';
    const subA = internalSubwaves ? internalSubwaves[0] : resolveSubwave(1, isFlatSelected ? 3 : null);
    const subB = internalSubwaves ? internalSubwaves[1] : resolveSubwave(2, isFlatSelected ? 3 : null);
    const subC =
      vertices.length >= 4
        ? internalSubwaves
          ? internalSubwaves[2]
          : resolveSubwave(3, isFlatSelected ? 5 : null)
        : isFlatSelected
        ? 5
        : null;

    const sigParts = [subA ?? '?', subB ?? '?', ...(vertices.length >= 4 || internalSubwaves ? [subC ?? '?'] : [])];
    const structureSignature = sigParts.join('-');
    const isStructure335 =
      subA === 3 && subB === 3 && (vertices.length >= 4 || internalSubwaves ? subC === 5 : isFlatSelected);

    // Strict > 61.8% retracement rule per Session 12.4
    const meetsB618Rule = bRetracePct > 61.8 + 1e-4;
    const isFlaggedFlat = isStructure335 && meetsB618Rule;

    const macroCategory: FlatPatternFlag['macroCategory'] =
      bRetracePct > 100.1 && (vertices.length >= 4 ? cPctOfB < 61.8 : pattern === 'FLAT_RUNNING')
        ? 'RUNNING'
        : bRetracePct > 100.1
        ? 'IRREGULAR'
        : 'REGULAR';

    const suggestedPattern: FlatPatternFlag['suggestedPattern'] =
      macroCategory === 'RUNNING' ? 'FLAT_RUNNING' : macroCategory === 'IRREGULAR' ? 'FLAT_EXPANDED' : 'FLAT_REGULAR';

    // Classify all 8 Session 13 Flat Sub-types with explicit Irregular (100 < B <= 138.2) vs Irregular-Extended (B > 138.2)
    let subtype: FlatSubtype = 'REGULAR';
    if (vertices.length >= 4) {
      if (bRetracePct > 100.1 && cPctOfB < 61.8) {
        subtype = 'RUNNING_DEPRECATED';
      } else if (bRetracePct > 138.2 + 1e-4) {
        if (cPctOfB < 81) {
          subtype = 'IRREGULAR_DEFICIENT';
        } else if (cPctOfB >= 100 - 1e-4) {
          subtype = 'IRREGULAR_EXTENDED';
        } else {
          subtype = 'IRREGULAR';
        }
      } else if (bRetracePct > 100.1) {
        subtype = cPctOfB < 81 ? 'IRREGULAR_DEFICIENT' : 'IRREGULAR';
      } else if (bRetracePct < 81) {
        subtype = cPctOfB < 81 ? 'DOUBLE_DEFICIENT' : 'B_DEFICIENT';
      } else {
        subtype = cPctOfB < 81 ? 'C_DEFICIENT' : 'REGULAR';
      }
    } else if (macroCategory === 'RUNNING') {
      subtype = 'RUNNING_DEPRECATED';
    } else if (macroCategory === 'IRREGULAR') {
      subtype = bRetracePct > 138.2 + 1e-4 ? 'IRREGULAR_EXTENDED' : 'IRREGULAR';
    } else if (bRetracePct < 81) {
      subtype = 'B_DEFICIENT';
    }

    const subtypeMeta = FLAT_SUBTYPE_METADATA[subtype];
    const runningExclusion = this.identifyRunningFlatForExclusion({
      bRetracePct,
      cPctOfB,
      hasCVertex: vertices.length >= 4,
      pattern,
      subtype
    });

    const macroLabelFa =
      macroCategory === 'RUNNING'
        ? 'فلت جاری (Running Flat)'
        : macroCategory === 'IRREGULAR'
        ? subtype === 'IRREGULAR_EXTENDED'
          ? 'فلت نامنظم کشیده (Irregular-Extended)'
          : subtype === 'IRREGULAR_DEFICIENT'
          ? 'فلت نامنظم ناقص (Irregular-Deficient)'
          : 'فلت نامنظم (Irregular Flat)'
        : `${subtypeMeta.fa} (${subtypeMeta.en})`;

    const nonFlatStructureKind: FlatPatternFlag['nonFlatStructureKind'] = isStructure335
      ? undefined
      : structureSignature === '3-3-3'
      ? 'SIMPLE_ZIGZAG'
      : structureSignature === '5-3-5'
      ? 'IDEAL_ZIGZAG'
      : structureSignature === '3-5-5'
      ? 'ANTI_ZIGZAG'
      : 'OTHER';

    const nonFlatDescFa =
      nonFlatStructureKind === 'SIMPLE_ZIGZAG'
        ? 'ساختار ۳-۳-۳ متعلق به زیگزاگ سیمپل است (نه فلت؛ تمام ۸ نوع فلت باید ۳-۳-۵ باشند)'
        : nonFlatStructureKind === 'IDEAL_ZIGZAG'
        ? 'ساختار ۵-۳-۵ متعلق به زیگزاگ ایده‌آل است (نه فلت؛ تمام ۸ نوع فلت باید ۳-۳-۵ باشند)'
        : nonFlatStructureKind === 'ANTI_ZIGZAG'
        ? 'ساختار ۳-۵-۵ متعلق به زیگزاگ آنتی‌ای است (نه فلت؛ تمام ۸ نوع فلت باید ۳-۳-۵ باشند)'
        : `امضای درونی ${structureSignature} با ساختار الزامی ۳-۳-۵ فلت متفاوت است`;

    const labelFa = isFlaggedFlat
      ? `الگوی فلت شناسایی شد: ${subtypeMeta.fa} (${subtypeMeta.en}) · ۳-۳-۵`
      : isStructure335 && !meetsB618Rule
      ? `ساختار ۳-۳-۵ با موج B ضعیف (${bRetracePct}٪ ≤ ۶۱.۸٪ — زیگزاگ سیمپل محتمل‌تر است)`
      : nonFlatStructureKind === 'SIMPLE_ZIGZAG'
      ? `ساختار ۳-۳-۳: زیگزاگ سیمپل (نه فلت)`
      : nonFlatStructureKind === 'IDEAL_ZIGZAG'
      ? `ساختار ۵-۳-۵: زیگزاگ ایده‌آل (نه فلت)`
      : nonFlatStructureKind === 'ANTI_ZIGZAG'
      ? `ساختار ۳-۵-۵: زیگزاگ آنتی‌ای (نه فلت)`
      : `ساختار ${structureSignature} (${bRetracePct > 61.8 ? 'B > ۶۱.۸٪' : 'B ≤ ۶۱.۸٪'})`;

    const reasonFa = isFlaggedFlat
      ? runningExclusion.shouldExclude
        ? `${runningExclusion.reasonFa} (ساختار ۳-۳-۵، B=${bRetracePct}٪، C=${cPctOfB}٪).`
        : `ساختار درونی ۳-۳-۵ و اصلاح موج B برابر ${bRetracePct}٪ (> ۶۱.۸٪ موج A) است؛ سناریو به‌طور خودکار به عنوان ${macroLabelFa} پرچم‌گذاری شد.`
      : isStructure335
      ? `ساختار ۳-۳-۵ انتخاب شده اما اصلاح موج B برابر ${bRetracePct}٪ (کمتر یا مساوی ۶۱.۸٪ موج A) است؛ برای تایید فلت باید B > ۶۱.۸٪ باشد.`
      : nonFlatDescFa;

    const borderlineNotesFa: string[] = [];
    if (Math.abs(bRetracePct - 61.8) <= 0.6) {
      borderlineNotesFa.push('مرز B=۶۱.۸٪ (مرز فلت ناقص B و زیگزاگ سیمپل).');
    }
    if (Math.abs(bRetracePct - 81) <= 1.0) {
      borderlineNotesFa.push('مرز B=۸۱٪ (مرز فلت ناقص B و فلت متعارف).');
    }
    if (Math.abs(bRetracePct - 100) <= 1.0) {
      borderlineNotesFa.push('مرز B=۱۰۰٪ (مرز فلت متعارف و فلت نامنظم).');
    }
    if (Math.abs(bRetracePct - 138.2) <= 1.2) {
      borderlineNotesFa.push('مرز B=۱۳۸.۲٪ (مرز فلت نامنظم و فلت نامنظم کشیده).');
    }
    if (vertices.length >= 4 && Math.abs(cPctOfB - 61.8) <= 2.2) {
      borderlineNotesFa.push('مرز C=۶۱.۸٪ (مرز فلت جاری و فلت ناقص C / نامنظم ناقص).');
    }
    if (vertices.length >= 4 && Math.abs(cPctOfB - 81) <= 1.0) {
      borderlineNotesFa.push('مرز C=۸۱٪ (مرز فلت ناقص C / ناقص دوگانه / نامنظم ناقص و متعارف / نامنظم).');
    }
    if (vertices.length >= 4 && Math.abs(cPctOfB - 100) <= 1.0) {
      borderlineNotesFa.push('مرز C=۱۰۰٪ (مرز بالای فلت متعارف و فلت نامنظم).');
    }

    return {
      isFlaggedFlat,
      isStructure335,
      structureSignature,
      bRetracePct,
      cPctOfB,
      meetsB618Rule,
      macroCategory,
      subtype,
      subtypeLabelFa: subtypeMeta.fa,
      subtypeLabelEn: subtypeMeta.en,
      suggestedPattern,
      isRunningExcluded: runningExclusion.shouldExclude,
      isSevereRunning: runningExclusion.isSevereRunning,
      exclusionReasonFa: runningExclusion.shouldExclude ? runningExclusion.reasonFa : undefined,
      nonFlatStructureKind,
      borderlineNotesFa: borderlineNotesFa.length > 0 ? borderlineNotesFa : undefined,
      labelFa,
      reasonFa
    };
  }

  /**
   * RulesEngine 'FlatPatternValidator' Rule:
   * Monitors any scenario with a 3-3-5 vertex structure, automatically calculates B-wave retracement,
   * classifies all 8 Session 13 Flat sub-types (including Irregular vs Irregular-Extended),
   * and flags Running flats for exclusion.
   */
  public static FlatPatternValidator(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    candles?: Candle[],
    internalSubwaves?: [3 | 5, 3 | 5, 3 | 5]
  ): {
    flag?: FlatPatternFlag;
    rule?: RuleValidationItem;
    isPotentialFlat: boolean;
    subtype?: FlatSubtype;
    subtypeLabelFa?: string;
    subtypeLabelEn?: string;
    isRunningExcluded: boolean;
    isSevereRunning?: boolean;
    exclusionReasonFa?: string;
  } {
    const evaluatedFlat = this.evaluateFlat335Rule(
      pattern,
      vertices,
      direction,
      candles,
      internalSubwaves
    );
    if (!evaluatedFlat) {
      return { isPotentialFlat: false, isRunningExcluded: false, isSevereRunning: false };
    }

    const alreadyFlat =
      pattern === 'FLAT_REGULAR' || pattern === 'FLAT_EXPANDED' || pattern === 'FLAT_RUNNING';

    if (evaluatedFlat.isFlaggedFlat) {
      return {
        flag: evaluatedFlat,
        isPotentialFlat: true,
        subtype: evaluatedFlat.subtype,
        subtypeLabelFa: evaluatedFlat.subtypeLabelFa,
        subtypeLabelEn: evaluatedFlat.subtypeLabelEn,
        isRunningExcluded: evaluatedFlat.isRunningExcluded,
        isSevereRunning: evaluatedFlat.isSevereRunning,
        exclusionReasonFa: evaluatedFlat.exclusionReasonFa,
        rule: {
          ruleId: 'FlatPatternValidator',
          name: 'FlatPatternValidator',
          nameFa: `اعتبارسنج الگوی فلت (FlatPatternValidator): ${evaluatedFlat.subtypeLabelFa} (${evaluatedFlat.subtypeLabelEn})`,
          type: 'STRUCTURE',
          passed: alreadyFlat && !evaluatedFlat.isRunningExcluded,
          score: evaluatedFlat.isRunningExcluded ? 30 : alreadyFlat ? 100 : 48,
          conceptId: 'C23',
          details: `${evaluatedFlat.macroCategory}:${evaluatedFlat.subtype}`,
          messageFa: evaluatedFlat.reasonFa,
          canBeSolvedByAlternate: alreadyFlat ? undefined : evaluatedFlat.suggestedPattern
        }
      };
    }

    if (
      evaluatedFlat.isStructure335 &&
      !evaluatedFlat.meetsB618Rule &&
      (alreadyFlat || internalSubwaves?.join('-') === '3-3-5')
    ) {
      return {
        flag: evaluatedFlat,
        isPotentialFlat: false,
        subtype: evaluatedFlat.subtype,
        subtypeLabelFa: evaluatedFlat.subtypeLabelFa,
        subtypeLabelEn: evaluatedFlat.subtypeLabelEn,
        isRunningExcluded: evaluatedFlat.isRunningExcluded,
        exclusionReasonFa: evaluatedFlat.exclusionReasonFa,
        rule: {
          ruleId: 'FlatPatternValidator',
          name: 'FlatPatternValidator',
          nameFa: 'اعتبارسنج الگوی فلت (FlatPatternValidator): بررسی قانون ۶۱.۸٪ در ساختار ۳-۳-۵',
          type: 'STRUCTURE',
          passed: false,
          score: 35,
          conceptId: 'C23',
          details: 'BELOW_618',
          messageFa: evaluatedFlat.reasonFa,
          canBeSolvedByAlternate: 'ZIGZAG'
        }
      };
    }

    if (alreadyFlat && !evaluatedFlat.isStructure335) {
      return {
        flag: evaluatedFlat,
        isPotentialFlat: false,
        subtype: evaluatedFlat.subtype,
        subtypeLabelFa: evaluatedFlat.subtypeLabelFa,
        subtypeLabelEn: evaluatedFlat.subtypeLabelEn,
        isRunningExcluded: evaluatedFlat.isRunningExcluded,
        exclusionReasonFa: evaluatedFlat.exclusionReasonFa,
        rule: {
          ruleId: 'FlatPatternValidator',
          name: 'FlatPatternValidator',
          nameFa: 'اعتبارسنج الگوی فلت (FlatPatternValidator): الزام ساختار ۳-۳-۵ در همه انواع فلت',
          type: 'STRUCTURE',
          passed: false,
          score: 30,
          conceptId: 'C23',
          details: `NON_335:${evaluatedFlat.structureSignature}`,
          messageFa: evaluatedFlat.reasonFa,
          canBeSolvedByAlternate:
            evaluatedFlat.nonFlatStructureKind === 'SIMPLE_ZIGZAG' ||
            evaluatedFlat.nonFlatStructureKind === 'IDEAL_ZIGZAG'
              ? 'ZIGZAG'
              : 'COMPLEX_COMBINATION'
        }
      };
    }

    return {
      flag: evaluatedFlat,
      isPotentialFlat: false,
      subtype: evaluatedFlat.subtype,
      subtypeLabelFa: evaluatedFlat.subtypeLabelFa,
      subtypeLabelEn: evaluatedFlat.subtypeLabelEn,
      isRunningExcluded: evaluatedFlat.isRunningExcluded,
      exclusionReasonFa: evaluatedFlat.exclusionReasonFa
    };
  }

  /**
   * Session 14 Helper: Returns true if a Triangle scenario is detected in wave 1, 3, or 5
   * (motive waves where triangles are forbidden), OR if its internal structure is not 3-3-3-3-3,
   * flagging it for potential removal from the scenario tree.
   */
  public static isInvalidTriangle(
    scenario: WaveScenario,
    candles: Candle[] = [],
    options?: {
      parentRole?: WaveRole;
      parentWaveLabel?: string;
      internalSubwaves?: number[];
    }
  ): boolean {
    if (!scenario) return false;
    const verts = scenario.vertices || [];
    const coreLabels = verts.slice(1, 6).map(v => v.label.replace(/[()VW\s]/g, '').toUpperCase());
    const hasABCDEVerts =
      verts.length >= 6 &&
      coreLabels[0] === 'A' &&
      coreLabels[1] === 'B' &&
      coreLabels[2] === 'C' &&
      coreLabels[3] === 'D' &&
      coreLabels[4] === 'E';
    const isTriScenario =
      scenario.patternType === 'TRIANGLE_CONVERGING' ||
      scenario.patternType === 'TRIANGLE_EXPANDING' ||
      hasABCDEVerts;
    if (!isTriScenario) return false;

    const rawWaveLabel = (options?.parentWaveLabel ?? scenario.parentLegLabel ?? '')
      .split(/[←→]/)
      .pop()
      ?.trim() || '';
    const cleanSlot = normalizeLabelAscii(rawWaveLabel)
      .replace(/ریزموج|موج|SUBWAVE|WAVE/gi, '')
      .replace(/[()VW\s]/g, '');
    const isCorrectiveExplicitSlot =
      cleanSlot.includes('2') || cleanSlot.includes('4') || cleanSlot.includes('B');
    const isWave135Slot =
      cleanSlot.includes('1') ||
      cleanSlot.includes('3') ||
      cleanSlot.includes('5') ||
      (options?.parentRole === 'MOTIVE' && !isCorrectiveExplicitSlot);

    if (isWave135Slot) return true;
    if (
      scenario.rulesResults?.some(
        r => (r.ruleId === 'TRIANGLE_POSITION' || r.ruleId === 'TRIANGLE_CORRECTIVE_ONLY') && !r.passed
      )
    ) {
      return true;
    }

    const explicitSubs = options?.internalSubwaves ?? scenario.metadata?.internalSubwaves;
    if (explicitSubs && explicitSubs.length > 0) {
      const isValid33333 = explicitSubs.length === 5 && explicitSubs.every(c => c === 3);
      if (!isValid33333) return true;
    }

    if (scenario.rulesResults?.some(r => r.ruleId === 'TRIANGLE_SUBWAVES_33333' && !r.passed)) {
      return true;
    }

    if (verts.length < 6) {
      return true;
    }

    const resolvedRole: WaveRole =
      options?.parentRole ??
      (isCorrectiveExplicitSlot ? 'CORRECTIVE' : 'ROOT');
    const val = this.TrianglePatternValidator(
      scenario.patternType,
      verts,
      scenario.direction,
      resolvedRole,
      rawWaveLabel,
      candles,
      explicitSubs ? { internalSubwaves: explicitSubs } : undefined
    );
    return !val.is33333Subwave || !val.report.positionValid || Boolean(val.isInvalidTriangle);
  }

  /**
   * RulesEngine 'TrianglePatternValidator' (Session 14 §2.1..§2.14):
   * Identifies 5-wave structures (A-B-C-D-E) with 3-3-3-3-3 internal structure, checks whether
   * trendlines converge (Contracting) or diverge (Expanding) vs parallel rectangle,
   * and evaluates corrective slot validity (2, 4, B only — flagging 1, 3, 5 or non-3-3-3-3-3).
   */
  public static TrianglePatternValidator(
    scenario: WaveScenario,
    candles?: Candle[],
    options?: TriangleAnalysisOptions,
    parentRole?: WaveRole,
    parentWaveLabel?: string
  ): {
    isTriangleScenario: boolean;
    isValidTriangle: boolean;
    triangleType: TriangleAnalysisReport['triangleType'];
    triangleLabel: 'Contracting' | 'Expanding' | 'Invalid';
    triangleTypeLabelFa: string;
    is5WaveABCDE: boolean;
    is33333Subwave: boolean;
    trendlinesConverge: boolean;
    trendlinesDiverge: boolean;
    isContracting: boolean;
    isExpanding: boolean;
    isParallelRectangle: boolean;
    isInvalidTriangle: boolean;
    invalidTriangleReasonFa?: string;
    labeledScenario: WaveScenario;
    report: TriangleAnalysisReport;
    rules: RuleValidationItem[];
  };
  public static TrianglePatternValidator(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    direction?: WaveDirection,
    parentRole?: WaveRole,
    parentWaveLabel?: string,
    candles?: Candle[],
    options?: TriangleAnalysisOptions
  ): {
    isTriangleScenario: boolean;
    isValidTriangle: boolean;
    triangleType: TriangleAnalysisReport['triangleType'];
    triangleLabel: 'Contracting' | 'Expanding' | 'Invalid';
    triangleTypeLabelFa: string;
    is5WaveABCDE: boolean;
    is33333Subwave: boolean;
    trendlinesConverge: boolean;
    trendlinesDiverge: boolean;
    isContracting: boolean;
    isExpanding: boolean;
    isParallelRectangle: boolean;
    isInvalidTriangle: boolean;
    invalidTriangleReasonFa?: string;
    labeledScenario?: WaveScenario;
    report: TriangleAnalysisReport;
    rules: RuleValidationItem[];
  };
  public static TrianglePatternValidator(
    patternOrScenario: PatternFamily | WaveScenario,
    verticesOrCandles?: WaveVertex[] | Candle[],
    directionOrOptions?: WaveDirection | TriangleAnalysisOptions,
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = '',
    candlesArg: Candle[] = [],
    optionsArg?: TriangleAnalysisOptions
  ): {
    isTriangleScenario: boolean;
    isValidTriangle: boolean;
    triangleType: TriangleAnalysisReport['triangleType'];
    triangleLabel: 'Contracting' | 'Expanding' | 'Invalid';
    triangleTypeLabelFa: string;
    is5WaveABCDE: boolean;
    is33333Subwave: boolean;
    trendlinesConverge: boolean;
    trendlinesDiverge: boolean;
    isContracting: boolean;
    isExpanding: boolean;
    isParallelRectangle: boolean;
    isInvalidTriangle: boolean;
    invalidTriangleReasonFa?: string;
    labeledScenario?: WaveScenario;
    report: TriangleAnalysisReport;
    rules: RuleValidationItem[];
  } {
    const isScenarioInput = typeof patternOrScenario === 'object' && patternOrScenario !== null;
    const resolvedPattern: PatternFamily = isScenarioInput
      ? patternOrScenario.patternType
      : patternOrScenario;
    const resolvedVertices: WaveVertex[] = isScenarioInput
      ? patternOrScenario.vertices
      : ((verticesOrCandles as WaveVertex[] | undefined) ?? []);
    const resolvedDirection: WaveDirection = isScenarioInput
      ? patternOrScenario.direction
      : ((directionOrOptions as WaveDirection | undefined) ?? 'BULLISH');
    const resolvedCandles: Candle[] = isScenarioInput
      ? ((verticesOrCandles as Candle[] | undefined) ?? [])
      : candlesArg;
    const resolvedOptions: TriangleAnalysisOptions | undefined = isScenarioInput
      ? (directionOrOptions as TriangleAnalysisOptions | undefined)
      : optionsArg;
    const effectiveWaveLabel = parentWaveLabel || (isScenarioInput ? patternOrScenario.parentLegLabel || '' : '');
    const effectiveRole: WaveRole =
      parentRole !== 'ROOT'
        ? parentRole
        : effectiveWaveLabel
        ? inferWaveRole(effectiveWaveLabel.split(/[←→]/).pop() || effectiveWaveLabel)
        : 'ROOT';

    const tempScenario: WaveScenario = isScenarioInput
      ? {
          ...patternOrScenario,
          parentLegLabel: effectiveWaveLabel || patternOrScenario.parentLegLabel
        }
      : {
          id: 'tri_val',
          name: 'Triangle Validation',
          color: '#38bdf8',
          isPrimary: false,
          isLocked: false,
          isSelectedForTree: false,
          patternType: resolvedPattern,
          degree: 'PRIMARY',
          direction: resolvedDirection,
          vertices: resolvedVertices,
          currentWave: resolvedVertices[resolvedVertices.length - 1]?.label || 'E',
          completionPercentage: 100,
          validityScore: 80,
          idealnessScore: 80,
          confidenceScore: 80,
          invalidationPrice: resolvedVertices[0]?.price ?? 0,
          targets: [],
          rulesResults: [],
          source: 'AI',
          timeframe: '1D',
          parentLegLabel: effectiveWaveLabel || undefined
        };

    const report = PatternEngines.analyzeTriangle(
      tempScenario,
      resolvedCandles,
      effectiveRole,
      effectiveWaveLabel,
      resolvedOptions
    );
    const rules: RuleValidationItem[] = [];
    const is5WaveABCDE = Boolean(report.is5WaveABCDE ?? report.namingPatternKind === 'TRIANGLE_ABCDE');
    const is33333Subwave = Boolean(report.is33333Subwave ?? report.subwaveStructureValid);
    const isContracting = Boolean(report.isContracting ?? report.triangleType === 'CONTRACTING');
    const isExpanding = Boolean(report.isExpanding ?? report.triangleType === 'EXPANDING');
    const trendlinesConverge = Boolean(report.trendlinesConverge ?? isContracting);
    const trendlinesDiverge = Boolean(report.trendlinesDiverge ?? isExpanding);
    const isParallelRectangle = Boolean(report.isParallelRectangle);
    const isTriangleScenario =
      resolvedPattern === 'TRIANGLE_CONVERGING' ||
      resolvedPattern === 'TRIANGLE_EXPANDING' ||
      is5WaveABCDE;

    if (resolvedVertices.length >= 5) {
      rules.push({
        ruleId: 'TRIANGLE_NAMING_ABCDE',
        name: 'Triangle A-B-C-D-E Naming (Session 14 §2.4 & §2.6)',
        nameFa: 'نام‌گذاری ۵موجی مثلث (A-B-C-D-E — نه ۱-۲-۳-۴-۵)',
        type: 'STRUCTURE',
        passed: report.namingValid,
        score: report.namingValid ? 100 : 35,
        conceptId: 'C24',
        messageFa: report.namingValid
          ? 'نام‌گذاری ۵ ضلع مثلث به‌درستی با حروف A-B-C-D-E ثبت شده است.'
          : 'خطا: نام‌گذاری مثلث باید A-B-C-D-E باشد (استفاده از ۱-۲-۳-۴-۵ مربوط به قطر است).',
        canBeSolvedByAlternate: !report.namingValid && report.namingPatternKind === 'MISLABELED_TRIANGLE'
          ? 'ENDING_DIAGONAL'
          : undefined
      });
    }

    if (isTriangleScenario && resolvedVertices.length >= 5) {
      const convergencePassed = !isParallelRectangle && !report.isMixedTrendlines && (trendlinesConverge || isExpanding);
      rules.push({
        ruleId: 'TRIANGLE_CONVERGENCE_CHECK',
        name: 'Triangle Trendline Convergence (Session 14 §2.2)',
        nameFa: 'بررسی همگرایی خطوط روند (تشخیص مثلث مانع در مقابل گستشی و مستطیل)',
        type: 'STRUCTURE',
        passed: convergencePassed,
        score: isContracting ? 100 : isExpanding ? 88 : 30,
        conceptId: 'C24',
        details: isParallelRectangle
          ? 'PARALLEL_RECTANGLE'
          : isContracting
          ? 'CONTRACTING'
          : isExpanding
          ? 'EXPANDING'
          : 'INVALID',
        messageFa: isParallelRectangle
          ? 'خطوط روند موازی هستند — الگوی مستطیل است و مثلث محسوب نمی‌شود.'
          : isContracting
          ? 'خطوط روند همگرا هستند — مثلث مانع (Contracting) شناسایی شد.'
          : isExpanding
          ? 'خطوط روند واگرا هستند — مثلث گستشی (Expanding) شناسایی شد.'
          : 'خطوط روند مثلث نامعتبر است.'
      });
    }

    const isInvalidTriangleFlag =
      Boolean(report.isInvalidTriangle) ||
      !report.positionValid ||
      !is33333Subwave;

    const isValidTriangle =
      report.detected &&
      report.positionValid &&
      report.namingValid &&
      is33333Subwave;

    const triangleLabel: 'Contracting' | 'Expanding' | 'Invalid' =
      report.triangleType === 'CONTRACTING'
        ? 'Contracting'
        : report.triangleType === 'EXPANDING'
        ? 'Expanding'
        : 'Invalid';

    const labeledScenario: WaveScenario | undefined = isScenarioInput
      ? {
          ...patternOrScenario,
          patternType:
            report.triangleType === 'EXPANDING'
              ? 'TRIANGLE_EXPANDING'
              : report.triangleType === 'CONTRACTING'
              ? 'TRIANGLE_CONVERGING'
              : patternOrScenario.patternType,
          isInvalidTriangle: isInvalidTriangleFlag,
          invalidTriangleReasonFa: isInvalidTriangleFlag ? report.invalidTriangleReasonFa : undefined,
          metadata: {
            ...(patternOrScenario.metadata ?? {}),
            triangleType: report.triangleType,
            triangleLabel,
            isInvalidTriangle: isInvalidTriangleFlag,
            ...(isInvalidTriangleFlag && report.invalidTriangleReasonFa
              ? { invalidTriangleReasonFa: report.invalidTriangleReasonFa }
              : {})
          }
        }
      : undefined;

    return {
      isTriangleScenario,
      isValidTriangle,
      triangleType: report.triangleType,
      triangleLabel,
      triangleTypeLabelFa: report.triangleTypeLabelFa,
      is5WaveABCDE,
      is33333Subwave,
      trendlinesConverge,
      trendlinesDiverge,
      isContracting,
      isExpanding,
      isParallelRectangle,
      isInvalidTriangle: isInvalidTriangleFlag,
      invalidTriangleReasonFa: report.invalidTriangleReasonFa,
      ...(labeledScenario ? { labeledScenario } : {}),
      report,
      rules
    };
  }

  /**
   * RulesEngine 'ComplexPatternValidator' (Session 16 §2.1..§2.14):
   * Evaluates Complex Combinations (Z-X-Z..T-X-T, I-X-Z, G-X-F, multi-complex chains),
   * X-Wave validity (>=3 candles; Single/Zigzag/Impulsive), 3-Cardinal-Rule-only enforcement,
   * 7-tier priority rank, credibility cost, and market-end restriction.
   */
  public static ComplexPatternValidator(
    scenario: WaveScenario,
    candles: Candle[] = [],
    options?: ComplexAnalysisOptions
  ): {
    isComplexPattern: boolean;
    isStandardCombination: boolean;
    isValidComplex: boolean;
    report: ComplexPatternReport;
    rules: RuleValidationItem[];
  } {
    const report = PatternEngines.analyzeComplexPattern(scenario, candles, options);
    const rules: RuleValidationItem[] = [
      {
        ruleId: 'COMPLEX_SIGNATURE_CLASS',
        name: 'Complex Combination Structure (Session 16 §2.1, §2.7–2.11)',
        nameFa: 'نوع ترکیب الگویی (استاندارد ۲الگویی / غیراستاندارد / ساده‌شماری)',
        type: 'STRUCTURE',
        passed: !report.isComplexPattern || report.standard,
        score: !report.isComplexPattern ? 100 : report.standard ? 85 : 40,
        conceptId: 'C26',
        details: report.patternSignature,
        messageFa: !report.isComplexPattern
          ? `الگوی ساده (${report.patternSignature}) — ساده‌شماری بر ترکیبی ترجیح دارد.`
          : report.standard
          ? `ترکیب استاندارد (${report.patternSignature}) با ۲ الگو و موج رابط X.`
          : `ترکیب غیراستاندارد (${report.patternSignature}): پیچیدگی بالا و احتمال شمارش نادرست.`
      },
      {
        ruleId: 'COMPLEX_X_WAVE_VALIDITY',
        name: 'X-Wave Minimum 3 Candles & Type (Session 16 §2.2 & §2.9)',
        nameFa: 'اعتبار موج رابط X (حداقل ۳ کندل)',
        type: 'HARD',
        passed: report.xWaveValid,
        score: report.xWaveValid ? 100 : 0,
        conceptId: 'C26',
        messageFa: report.xWaveTypeFa
      },
      {
        ruleId: 'COMPLEX_THREE_CARDINAL_RULES',
        name: 'Three Cardinal Rules in Complex Patterns (Session 16 §2.4)',
        nameFa: 'اجرای ۳ قانون بنیادین در الگوی ترکیبی',
        type: 'HARD',
        passed: report.threeCardinalPassed,
        score: report.threeCardinalPassed ? 100 : 0,
        conceptId: 'C07',
        messageFa: report.threeCardinalPassed
          ? 'هر ۳ قانون بنیادین (موج ۳ کوتاه‌ترین نباشد، موج ۲ < ۱۰۰٪ ۱ و موج ۴ < ۱۰۰٪ ۳) رعایت شده‌اند.'
          : `نقض قانون ${report.violatedRules.join(' و ')} در الگوی ترکیبی.`
      },
      {
        ruleId: 'COMPLEX_MARKET_END_CHECK',
        name: 'Complex Pattern Market-End Restriction (Session 16 §2.12)',
        nameFa: 'محدودیت استفاده در انتهای بازار',
        type: 'SOFT',
        passed: !report.isMarketEndRestricted,
        score: report.isMarketEndRestricted ? 35 : 90,
        conceptId: 'C30',
        messageFa: report.isMarketEndRestricted
          ? 'هشدار جلسه ۱۶: در انتهای بازار از الگوی ترکیبی بدون تأیید قوی استفاده نکنید و ساده‌شماری را ترجیح دهید.'
          : 'شرایط زمینه برای ارزیابی الگوی ترکیبی مجاز است.'
      }
    ];

    const isValidComplex =
      report.isComplexPattern &&
      report.xWaveValid &&
      report.threeCardinalPassed &&
      !report.isMarketEndRestricted;

    return {
      isComplexPattern: report.isComplexPattern,
      isStandardCombination: report.standard,
      isValidComplex,
      report,
      rules
    };
  }

  /**
   * RulesEngine 'XWaveValidator':
   * Enforces the X-Wave requirement of having at least 3 candles (>= 3)
   * and allows it to take the form of a Zigzag, Impulsive wave, or a Simple 3-candle leg.
   */
  public static XWaveValidator(
    scenarioOrParams:
      | WaveScenario
      | {
          vertices?: WaveVertex[];
          candles?: Candle[];
          candleCount?: number;
          xWaveCandles?: number;
          kind?: 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'SIMPLE_3_CANDLE' | 'AUTO' | string;
          subwaves?: number[];
          patternType?: PatternFamily;
        },
    candlesArg: Candle[] = [],
    optionsArg?: {
      kind?: 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'SIMPLE_3_CANDLE' | 'AUTO' | string;
      xWaveCandles?: number;
      candleCount?: number;
      subwaves?: number[];
    }
  ): {
    isValid: boolean;
    candleCount: number;
    minCandlesRequired: 3;
    xWaveForm: 'ZIGZAG' | 'IMPULSIVE' | 'SIMPLE_3_CANDLE' | 'INVALID';
    xWaveType: ComplexPatternReport['xWaveType'];
    allowedForms: readonly ['ZIGZAG', 'IMPULSIVE', 'SIMPLE_3_CANDLE'];
    reasonFa: string;
    reasonEn: string;
    rule: RuleValidationItem;
  } {
    const allowedForms = ['ZIGZAG', 'IMPULSIVE', 'SIMPLE_3_CANDLE'] as const;
    const isScenarioInput =
      typeof scenarioOrParams === 'object' &&
      scenarioOrParams !== null &&
      'patternType' in scenarioOrParams &&
      'vertices' in scenarioOrParams &&
      'id' in scenarioOrParams;

    const vertices: WaveVertex[] = isScenarioInput
      ? (scenarioOrParams as WaveScenario).vertices
      : ((scenarioOrParams as { vertices?: WaveVertex[] }).vertices ?? []);
    const candles: Candle[] = isScenarioInput
      ? candlesArg
      : ((scenarioOrParams as { candles?: Candle[] }).candles ?? candlesArg);
    const opts = isScenarioInput
      ? (optionsArg ?? {})
      : (scenarioOrParams as {
          kind?: string;
          xWaveCandles?: number;
          candleCount?: number;
          subwaves?: number[];
        });

    const explicitCandles = opts.candleCount ?? opts.xWaveCandles;
    let candleCount = 0;

    if (explicitCandles !== undefined) {
      candleCount = Math.max(0, Math.round(explicitCandles));
    } else if (vertices.length >= 3) {
      const xSpans: number[] = [];
      for (let i = 1; i < vertices.length; i++) {
        const lbl = (vertices[i].label || '').trim().toUpperCase();
        if (lbl === 'X' || lbl === 'XX' || lbl === 'X1' || lbl === 'X2') {
          xSpans.push(Math.abs(vertices[i].candleIndex - vertices[i - 1].candleIndex));
        }
      }
      if (xSpans.length > 0) {
        candleCount = Math.min(...xSpans);
      } else {
        candleCount = Math.abs(vertices[2].candleIndex - vertices[1].candleIndex);
      }
    }

    const rawKind = (opts.kind ?? 'AUTO').toString().trim().toUpperCase();
    const mappedKind: 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'AUTO' | 'UNSUPPORTED' =
      rawKind === 'ZIGZAG'
        ? 'ZIGZAG'
        : rawKind === 'IMPULSIVE'
        ? 'IMPULSIVE'
        : rawKind === 'SINGLE' || rawKind === 'SIMPLE_3_CANDLE' || rawKind === 'SIMPLE'
        ? 'SINGLE'
        : rawKind === 'AUTO'
        ? 'AUTO'
        : 'UNSUPPORTED';

    if (mappedKind === 'UNSUPPORTED') {
      const reasonEn = `Unsupported X-Wave structure "${opts.kind}". Allowed forms: Zigzag, Impulsive, or Simple 3-candle leg.`;
      const reasonFa = `ساختار "${opts.kind}" برای موج رابط X مجاز نیست؛ موج X فقط می‌تواند زیگزاگ، شتاب‌دار یا تک‌موج حداقل ۳ کندلی باشد.`;
      return {
        isValid: false,
        candleCount,
        minCandlesRequired: 3,
        xWaveForm: 'INVALID',
        xWaveType: 'INVALID',
        allowedForms,
        reasonFa,
        reasonEn,
        rule: {
          ruleId: 'X_WAVE_MIN_3_CANDLES',
          name: 'X-Wave Minimum 3 Candles & Allowed Forms (C26)',
          nameFa: 'اعتبار موج رابط X (حداقل ۳ کندل و فرم مجاز)',
          type: 'HARD',
          passed: false,
          score: 0,
          conceptId: 'C26',
          messageFa: reasonFa,
          canBeSolvedByAlternate: 'ZIGZAG'
        }
      };
    }

    const xEval = PatternEngines.evaluateXWave({
      kind: mappedKind,
      candleCount,
      subwaves: opts.subwaves
    });

    const isValid = xEval.isValid;
    const xWaveForm: 'ZIGZAG' | 'IMPULSIVE' | 'SIMPLE_3_CANDLE' | 'INVALID' = !isValid
      ? 'INVALID'
      : xEval.xWaveType === 'IMPULSIVE'
      ? 'IMPULSIVE'
      : xEval.xWaveType === 'ZIGZAG_IDEAL' || xEval.xWaveType === 'ZIGZAG_SIMPLE'
      ? 'ZIGZAG'
      : 'SIMPLE_3_CANDLE';

    const reasonEn = isValid
      ? `Valid X-Wave (${xWaveForm}) with ${candleCount} candles (>= 3 required).`
      : `Invalid X-Wave: requires at least 3 candles (got ${candleCount}). Allowed forms: Zigzag, Impulsive, or Simple 3-candle leg.`;

    return {
      isValid,
      candleCount,
      minCandlesRequired: 3,
      xWaveForm,
      xWaveType: xEval.xWaveType,
      allowedForms,
      reasonFa: xEval.labelFa,
      reasonEn,
      rule: {
        ruleId: 'X_WAVE_MIN_3_CANDLES',
        name: 'X-Wave Minimum 3 Candles & Allowed Forms (C26)',
        nameFa: 'قانون موج رابط X (حداقل ۳ کندل)',
        type: 'HARD',
        passed: isValid,
        score: isValid ? 100 : 0,
        conceptId: 'C26',
        messageFa: xEval.labelFa,
        canBeSolvedByAlternate: isValid ? undefined : 'ZIGZAG'
      }
    };
  }

  /**
   * Guards scenario creation & branching flows against invalid X-Wave structures.
   */
  public static validateScenarioCreation(
    input: {
      patternType: PatternFamily;
      vertices: WaveVertex[];
      xWaveKind?: 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'SIMPLE_3_CANDLE' | 'AUTO' | string;
      xWaveCandles?: number;
    },
    candles: Candle[] = []
  ): {
    allowed: boolean;
    requiresXWaveCheck: boolean;
    xWaveValidation?: ReturnType<typeof RulesEngine.XWaveValidator>;
    reasonFa: string;
    reasonEn: string;
  } {
    const hasExplicitXLabels = input.vertices.some(v => {
      const lbl = (v.label || '').trim().toUpperCase();
      return lbl === 'X' || lbl === 'XX' || lbl === 'X1' || lbl === 'X2';
    });
    const requiresXWaveCheck =
      input.patternType === 'COMPLEX_COMBINATION' ||
      (hasExplicitXLabels && input.vertices.length >= 3);

    if (!requiresXWaveCheck) {
      return {
        allowed: true,
        requiresXWaveCheck: false,
        reasonFa: 'ایجاد سناریو مجاز است.',
        reasonEn: 'Scenario creation allowed.'
      };
    }

    const xWaveValidation = this.XWaveValidator(
      {
        vertices: input.vertices,
        candles,
        kind: input.xWaveKind,
        xWaveCandles: input.xWaveCandles
      },
      candles
    );

    if (!xWaveValidation.isValid) {
      return {
        allowed: false,
        requiresXWaveCheck: true,
        xWaveValidation,
        reasonFa: `ایجاد سناریوی ترکیبی مسدود شد: ${xWaveValidation.reasonFa}`,
        reasonEn: `Scenario creation blocked: ${xWaveValidation.reasonEn}`
      };
    }

    return {
      allowed: true,
      requiresXWaveCheck: true,
      xWaveValidation,
      reasonFa: `سناریوی موج رابط X معتبر است (${xWaveValidation.candleCount} کندل).`,
      reasonEn: xWaveValidation.reasonEn
    };
  }

  /**
   * RulesEngine 'ComplexPatternEngine' Module:
   * Links two simple patterns using an X-Wave, detects the 9 standard combinations
   * (Z-X-Z, Z-X-F, Z-X-T, F-X-Z, F-X-F, F-X-T, T-X-Z, T-X-F, T-X-T),
   * validates the 3 core rules (Wave 2 <= Wave 1, Wave 3 not shortest, Wave 4 <= Wave 3),
   * and scans existing scenarios for complex-pattern conversion candidates.
   */
  public static readonly ComplexPatternEngine: {
    readonly STANDARD_9_COMBINATIONS: readonly [
      'Z-X-Z',
      'Z-X-F',
      'Z-X-T',
      'F-X-Z',
      'F-X-F',
      'F-X-T',
      'T-X-Z',
      'T-X-F',
      'T-X-T'
    ];
    normalizePatternCode: (pattern: PatternFamily | string) => 'Z' | 'F' | 'T' | 'I' | 'G';
    detectStandardCombination: (
      signatureOrScenario: string | WaveScenario,
      candles?: Candle[]
    ) => {
      detected: boolean;
      isStandard9: boolean;
      isStandardCombination: boolean;
      signature: string;
      firstCode: string;
      secondCode: string;
      combinationCategory: ComplexPatternReport['combinationCategory'];
      rarityStatus: ComplexPatternReport['rarityStatus'];
      labelFa: string;
    };
    validateCoreRules: (params: {
      wave1Len?: number;
      wave2Len?: number;
      wave2RetracePctOf1?: number;
      wave3Len?: number;
      wave4Len?: number;
      wave4RetracePctOf3?: number;
      wave5Len?: number;
      vertices?: WaveVertex[];
      direction?: WaveDirection;
    }) => {
      passed: boolean;
      rule1Passed: boolean;
      rule2Passed: boolean;
      rule3Passed: boolean;
      violatedRules: number[];
      rules: RuleValidationItem[];
      reasonFa: string;
    };
    linkPatterns: (input: {
      firstPattern: PatternFamily | string;
      secondPattern: PatternFamily | string;
      xWave?: {
        kind?: 'ZIGZAG' | 'IMPULSIVE' | 'SINGLE' | 'SIMPLE_3_CANDLE' | 'AUTO' | string;
        candleCount?: number;
        subwaves?: number[];
        vertices?: WaveVertex[];
      };
      direction?: WaveDirection;
      waveMeasurements?: {
        wave1Len: number;
        wave2Len?: number;
        wave2RetracePctOf1?: number;
        wave3Len: number;
        wave4Len?: number;
        wave4RetracePctOf3?: number;
        wave5Len: number;
      };
      vertices?: WaveVertex[];
      candles?: Candle[];
      timeframe?: string;
      degree?: WaveDegree;
    }) => {
      linked: boolean;
      isValid: boolean;
      signature: string;
      isStandard9: boolean;
      isMainIncluded: boolean;
      rarityStatus: ComplexPatternReport['rarityStatus'];
      xWaveValidation: ReturnType<typeof RulesEngine.XWaveValidator>;
      coreRules: {
        passed: boolean;
        rule1Passed: boolean;
        rule2Passed: boolean;
        rule3Passed: boolean;
        violatedRules: number[];
        rules: RuleValidationItem[];
        reasonFa: string;
      };
      scenario?: WaveScenario;
      reasonFa: string;
    };
    scanForComplexCandidates: (
      scenariosOrScenario: WaveScenario | WaveScenario[],
      candles?: Candle[]
    ) => Array<{
      candidateId: string;
      sourceScenarioIds: string[];
      sourceScenarioNames: string[];
      candidateKind: 'PAIRED_SCENARIOS' | 'INTERNAL_SPLIT';
      suggestedSignature: string;
      isStandard9: boolean;
      splitLegIndex: number;
      xWaveCandles: number;
      xWaveValid: boolean;
      coreRulesPassed: boolean;
      confidence: number;
      suggestedVertices: WaveVertex[];
      reasonFa: string;
    }>;
    analyze: (
      scenario: WaveScenario,
      candles?: Candle[],
      options?: ComplexAnalysisOptions
    ) => {
      detected: boolean;
      isStandard9: boolean;
      isStandardCombination: boolean;
      signature: string;
      firstCode: string;
      secondCode: string;
      combinationCategory: ComplexPatternReport['combinationCategory'];
      rarityStatus: ComplexPatternReport['rarityStatus'];
      labelFa: string;
      xWaveValidation: ReturnType<typeof RulesEngine.XWaveValidator>;
      coreRules: {
        passed: boolean;
        rule1Passed: boolean;
        rule2Passed: boolean;
        rule3Passed: boolean;
        violatedRules: number[];
        rules: RuleValidationItem[];
        reasonFa: string;
      };
      report: ComplexPatternReport;
      isValid: boolean;
    };
  } = {
    STANDARD_9_COMBINATIONS: [
      'Z-X-Z',
      'Z-X-F',
      'Z-X-T',
      'F-X-Z',
      'F-X-F',
      'F-X-T',
      'T-X-Z',
      'T-X-F',
      'T-X-T'
    ] as const,

    normalizePatternCode(pattern: PatternFamily | string): 'Z' | 'F' | 'T' | 'I' | 'G' {
      const upper = String(pattern || 'Z').trim().toUpperCase();
      if (upper === 'Z' || upper === 'ZIGZAG') return 'Z';
      if (upper === 'F' || upper === 'FLAT' || upper.startsWith('FLAT_')) return 'F';
      if (
        upper === 'T' ||
        upper === 'TRI' ||
        upper === 'TRIANGLE' ||
        upper.startsWith('TRIANGLE_') ||
        upper === 'TERMINAL' ||
        upper === 'ANTI_TERMINAL'
      ) {
        return 'T';
      }
      if (upper === 'I' || upper === 'IDEAL' || upper === 'IDEAL_CYCLE') return 'I';
      if (upper === 'G' || upper === 'D' || upper.includes('DIAGONAL')) return 'G';
      return 'Z';
    },

    detectStandardCombination(signatureOrScenario: string | WaveScenario, candles: Candle[] = []) {
      const rawSig =
        typeof signatureOrScenario === 'string'
          ? signatureOrScenario
          : PatternEngines.analyzeComplexPattern(signatureOrScenario, candles).patternSignature;
      const evalSig = PatternEngines.evaluateComplexCombinationSignature(rawSig);
      const isStandard9 = (
        RulesEngine.ComplexPatternEngine.STANDARD_9_COMBINATIONS as readonly string[]
      ).includes(evalSig.signature);

      return {
        detected: evalSig.isComplex && evalSig.isStandard,
        isStandard9,
        isStandardCombination: evalSig.isStandard,
        signature: evalSig.signature,
        firstCode: evalSig.parts[0] || evalSig.signature,
        secondCode: evalSig.parts[1] || '',
        combinationCategory: evalSig.combinationCategory,
        rarityStatus: evalSig.rarityStatus,
        labelFa: evalSig.labelFa
      };
    },

    validateCoreRules(params: {
      wave1Len?: number;
      wave2Len?: number;
      wave2RetracePctOf1?: number;
      wave3Len?: number;
      wave4Len?: number;
      wave4RetracePctOf3?: number;
      wave5Len?: number;
      vertices?: WaveVertex[];
      direction?: WaveDirection;
    }) {
      let len1 = params.wave1Len ?? 100;
      let len3 = params.wave3Len ?? 140;
      let len5 = params.wave5Len ?? 110;
      let w2Pct =
        params.wave2RetracePctOf1 ??
        (params.wave2Len !== undefined && len1 > 0 ? (params.wave2Len / len1) * 100 : 50);
      let w4Pct =
        params.wave4RetracePctOf3 ??
        (params.wave4Len !== undefined && len3 > 0 ? (params.wave4Len / len3) * 100 : 50);

      if (params.vertices && params.vertices.length >= 3) {
        const verts = params.vertices;
        len1 = Math.max(0.0001, Math.abs(verts[1].price - verts[0].price));
        const len2 = Math.abs(verts[2].price - verts[1].price);
        if (params.wave2RetracePctOf1 === undefined && params.wave2Len === undefined) {
          w2Pct = (len2 / len1) * 100;
        }
        if (verts.length >= 4) {
          len3 = Math.max(0.0001, Math.abs(verts[3].price - verts[2].price));
        }
        if (verts.length >= 5) {
          const len4 = Math.abs(verts[4].price - verts[3].price);
          if (params.wave4RetracePctOf3 === undefined && params.wave4Len === undefined) {
            w4Pct = (len4 / len3) * 100;
          }
        }
        if (verts.length >= 6) {
          len5 = Math.max(0.0001, Math.abs(verts[5].price - verts[4].price));
        }
      }

      const evalCard = PatternEngines.evaluateComplexThreeCardinalRules({
        wave2RetracePctOf1: w2Pct,
        wave1Len: len1,
        wave3Len: len3,
        wave5Len: len5,
        wave4RetracePctOf3: w4Pct
      });

      const rule1Passed = !evalCard.violatedRules.includes(1);
      const rule2Passed = !evalCard.violatedRules.includes(2);
      const rule3Passed = !evalCard.violatedRules.includes(3);

      const rules: RuleValidationItem[] = [
        {
          ruleId: 'COMPLEX_CORE_RULE_1',
          name: 'Wave 2 does not exceed Wave 1',
          nameFa: 'قانون ۱: موج ۲ از ۱۰۰٪ موج ۱ فراتر نرود',
          type: 'HARD',
          passed: rule1Passed,
          score: rule1Passed ? 100 : 0,
          conceptId: 'C07',
          messageFa: rule1Passed
            ? `موج ۲ (${Math.round(w2Pct * 10) / 10}٪) از موج ۱ فراتر نرفته است.`
            : `نقض قانون ۱: موج ۲ (${Math.round(w2Pct * 10) / 10}٪) از ۱۰۰٪ موج ۱ فراتر رفته است.`
        },
        {
          ruleId: 'COMPLEX_CORE_RULE_2',
          name: 'Wave 3 is not the shortest wave',
          nameFa: 'قانون ۲: موج ۳ کوتاه‌ترین موج نباشد',
          type: 'HARD',
          passed: rule2Passed,
          score: rule2Passed ? 100 : 0,
          conceptId: 'C07',
          messageFa: rule2Passed
            ? 'موج ۳ کوتاه‌ترین موج میان امواج اصلی نیست.'
            : 'نقض قانون ۲: موج ۳ کوتاه‌ترین موج است.'
        },
        {
          ruleId: 'COMPLEX_CORE_RULE_3',
          name: 'Wave 4 does not exceed Wave 3',
          nameFa: 'قانون ۳: موج ۴ از ۱۰۰٪ موج ۳ فراتر نرود',
          type: 'HARD',
          passed: rule3Passed,
          score: rule3Passed ? 100 : 0,
          conceptId: 'C07',
          messageFa: rule3Passed
            ? `موج ۴ (${Math.round(w4Pct * 10) / 10}٪) از موج ۳ فراتر نرفته است.`
            : `نقض قانون ۳: موج ۴ (${Math.round(w4Pct * 10) / 10}٪) از ۱۰۰٪ موج ۳ فراتر رفته است.`
        }
      ];

      return {
        passed: evalCard.passed,
        rule1Passed,
        rule2Passed,
        rule3Passed,
        violatedRules: evalCard.violatedRules,
        rules,
        reasonFa: evalCard.reasonFa
      };
    },

    linkPatterns(input) {
      const code1 = RulesEngine.ComplexPatternEngine.normalizePatternCode(input.firstPattern);
      const code2 = RulesEngine.ComplexPatternEngine.normalizePatternCode(input.secondPattern);
      const signature = `${code1}-X-${code2}`;
      const comboDetect = RulesEngine.ComplexPatternEngine.detectStandardCombination(signature);

      const xCandles = input.xWave?.candleCount ?? (input.vertices && input.vertices.length >= 3 ? undefined : 4);
      const xWaveValidation = RulesEngine.XWaveValidator(
        {
          vertices: input.xWave?.vertices ?? input.vertices,
          candles: input.candles,
          candleCount: xCandles,
          kind: input.xWave?.kind ?? 'AUTO',
          subwaves: input.xWave?.subwaves
        },
        input.candles
      );

      const coreRules = RulesEngine.ComplexPatternEngine.validateCoreRules(
        input.waveMeasurements
          ? {
              wave1Len: input.waveMeasurements.wave1Len,
              wave2Len: input.waveMeasurements.wave2Len,
              wave2RetracePctOf1: input.waveMeasurements.wave2RetracePctOf1,
              wave3Len: input.waveMeasurements.wave3Len,
              wave4Len: input.waveMeasurements.wave4Len,
              wave4RetracePctOf3: input.waveMeasurements.wave4RetracePctOf3,
              wave5Len: input.waveMeasurements.wave5Len
            }
          : {
              vertices: input.vertices,
              direction: input.direction ?? 'BULLISH'
            }
      );

      const linked = xWaveValidation.isValid && coreRules.passed && comboDetect.isStandardCombination;
      const isValid = linked;
      const isMainIncluded = comboDetect.combinationCategory === 'MAIN_INCLUDED';

      let scenario: WaveScenario | undefined;
      if (linked) {
        const baseTs = input.candles?.[0]?.timestamp ?? 1746057600;
        const xSpan = Math.max(3, xWaveValidation.candleCount);
        const dir = input.direction ?? 'BULLISH';
        const sign = dir === 'BULLISH' ? 1 : -1;
        const synthVertices: WaveVertex[] =
          input.vertices && input.vertices.length >= 4
            ? input.vertices
            : [
                { label: '0', price: 100, candleIndex: 0, timestamp: baseTs, isConfirmed: true },
                { label: 'W', price: 100 + sign * 60, candleIndex: 6, timestamp: baseTs + 6 * 86400, isConfirmed: true },
                {
                  label: 'X',
                  price: 100 + sign * 30,
                  candleIndex: 6 + xSpan,
                  timestamp: baseTs + (6 + xSpan) * 86400,
                  isConfirmed: true
                },
                {
                  label: 'Y',
                  price: 100 + sign * 110,
                  candleIndex: 12 + xSpan,
                  timestamp: baseTs + (12 + xSpan) * 86400,
                  isConfirmed: true
                }
              ];

        scenario = {
          id: `sc_complex_${signature.toLowerCase()}_${Date.now()}`,
          name: `الگوی ترکیبی ${signature}`,
          color: '#8b5cf6',
          isPrimary: false,
          isLocked: false,
          isSelectedForTree: true,
          patternType: 'COMPLEX_COMBINATION',
          degree: input.degree ?? 'PRIMARY',
          direction: dir,
          vertices: synthVertices,
          currentWave: 'Y',
          completionPercentage: 100,
          validityScore: 85,
          idealnessScore: comboDetect.rarityStatus === 'RARE' ? 74 : 82,
          confidenceScore: 76,
          invalidationPrice: synthVertices[0].price,
          targets: [],
          rulesResults: [xWaveValidation.rule, ...coreRules.rules],
          source: 'AI',
          timeframe: input.timeframe ?? '1D',
          metadata: {
            complexSignature: signature,
            isStandard9: comboDetect.isStandard9,
            xWaveForm: xWaveValidation.xWaveForm,
            xWaveCandles: xWaveValidation.candleCount
          }
        };
      }

      const reasonFa = !xWaveValidation.isValid
        ? `پیوند نامعتبر به دلیل موج رابط X: ${xWaveValidation.reasonFa}`
        : !coreRules.passed
        ? `پیوند نامعتبر به دلیل نقض قوانین بنیادین: ${coreRules.reasonFa}`
        : `پیوند موفق الگوی ${signature} (${comboDetect.isStandard9 ? 'جزو ۹ ترکیب استاندارد اصلاحی' : 'ترکیب استاندارد با الگوی اصلی'}) با موج رابط ${xWaveValidation.candleCount} کندلی.`;

      return {
        linked,
        isValid,
        signature,
        isStandard9: comboDetect.isStandard9,
        isMainIncluded,
        rarityStatus: comboDetect.rarityStatus,
        xWaveValidation,
        coreRules,
        ...(scenario ? { scenario } : {}),
        reasonFa
      };
    },

    scanForComplexCandidates(
      scenariosOrScenario: WaveScenario | WaveScenario[],
      candles: Candle[] = []
    ) {
      const list = Array.isArray(scenariosOrScenario) ? scenariosOrScenario : [scenariosOrScenario];
      const candidates: Array<{
        candidateId: string;
        sourceScenarioIds: string[];
        sourceScenarioNames: string[];
        candidateKind: 'PAIRED_SCENARIOS' | 'INTERNAL_SPLIT';
        suggestedSignature: string;
        isStandard9: boolean;
        splitLegIndex: number;
        xWaveCandles: number;
        xWaveValid: boolean;
        coreRulesPassed: boolean;
        confidence: number;
        suggestedVertices: WaveVertex[];
        reasonFa: string;
      }> = [];

      const correctiveCodes = new Set(['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING', 'TRIANGLE_CONVERGING', 'TRIANGLE_CONTRACTING', 'TRIANGLE_EXPANDING']);

      // 1. Pairwise scan: detect two identified simple/corrective structures (e.g., Zigzag + Zigzag) separated by >= 3 candles
      for (let i = 0; i < list.length; i++) {
        for (let j = 0; j < list.length; j++) {
          if (i === j) continue;
          const sc1 = list[i];
          const sc2 = list[j];
          if (sc1.patternType === 'COMPLEX_COMBINATION' || sc2.patternType === 'COMPLEX_COMBINATION') continue;
          if (!correctiveCodes.has(sc1.patternType) && !correctiveCodes.has(sc2.patternType)) continue;
          if (sc1.vertices.length < 2 || sc2.vertices.length < 2) continue;

          const sc1Start = sc1.vertices[0];
          const sc1End = sc1.vertices[sc1.vertices.length - 1];
          const sc2Start = sc2.vertices[0];
          const sc2End = sc2.vertices[sc2.vertices.length - 1];
          const xSpan = sc2Start.candleIndex - sc1End.candleIndex;
          if (xSpan < 3) continue;

          const c1 = RulesEngine.ComplexPatternEngine.normalizePatternCode(sc1.patternType);
          const c2 = RulesEngine.ComplexPatternEngine.normalizePatternCode(sc2.patternType);
          const sig = `${c1}-X-${c2}`;
          const comboDet = RulesEngine.ComplexPatternEngine.detectStandardCombination(sig);
          const suggestedVertices: WaveVertex[] = [
            { ...sc1Start, label: '0' },
            { ...sc1End, label: 'W' },
            { ...sc2Start, label: 'X' },
            { ...sc2End, label: 'Y' }
          ];
          const xCheck = RulesEngine.XWaveValidator({ vertices: suggestedVertices, candles }, candles);
          const core = RulesEngine.ComplexPatternEngine.validateCoreRules({
            vertices: suggestedVertices,
            direction: sc1.direction
          });

          if (xCheck.isValid) {
            candidates.push({
              candidateId: `cand_pair_${sc1.id}_${sc2.id}`,
              sourceScenarioIds: [sc1.id, sc2.id],
              sourceScenarioNames: [sc1.name, sc2.name],
              candidateKind: 'PAIRED_SCENARIOS',
              suggestedSignature: sig,
              isStandard9: comboDet.isStandard9,
              splitLegIndex: 1,
              xWaveCandles: xCheck.candleCount,
              xWaveValid: xCheck.isValid,
              coreRulesPassed: core.passed,
              confidence: core.passed ? (comboDet.isStandard9 ? 86 : 74) : 52,
              suggestedVertices,
              reasonFa: `دو ساختار مجزای «${sc1.name}» و «${sc2.name}» با فاصله ${xCheck.candleCount} کندلی شناسایی شدند؛ پیشنهاد پیوند با موج رابط X در قالب ${sig}.`
            });
          }
        }
      }

      // 2. Single-scenario internal split scan:
      // Identify scenarios with 4+ vertices (3-wave A-B-C with deep B > 61.8%, or 5..7+ wave structures with two Zigzag wings)
      for (const sc of list) {
        const verts = sc.vertices;
        if (verts.length < 4 || sc.patternType === 'COMPLEX_COMBINATION') continue;

        if (verts.length >= 6) {
          // Two consecutive wings joined by middle linking leg (verts[2] -> verts[3] or verts[1] -> verts[2])
          const splitLegIndex = verts.length >= 7 ? 3 : 2;
          const xStart = verts[splitLegIndex];
          const xEnd = verts[splitLegIndex + 1];
          const xSpan = xStart && xEnd ? Math.abs(xEnd.candleIndex - xStart.candleIndex) : 0;
          if (xSpan >= 3) {
            const firstHalfLen = Math.abs(verts[splitLegIndex].price - verts[0].price);
            const secondHalfLen = Math.abs(verts[verts.length - 1].price - verts[splitLegIndex + 1].price);
            const ratio2 = firstHalfLen > 0 ? secondHalfLen / firstHalfLen : 1;
            const c1 = RulesEngine.ComplexPatternEngine.normalizePatternCode(sc.patternType);
            const sig = c1 === 'Z' || c1 === 'F' || c1 === 'T' ? `${c1}-X-${ratio2 > 1.3 ? 'F' : 'Z'}` : 'Z-X-Z';
            const comboDet = RulesEngine.ComplexPatternEngine.detectStandardCombination(sig);
            const suggestedVertices: WaveVertex[] = [
              { ...verts[0], label: '0' },
              { ...verts[splitLegIndex], label: 'W' },
              { ...verts[splitLegIndex + 1], label: 'X' },
              { ...verts[verts.length - 1], label: 'Y' }
            ];
            const core = RulesEngine.ComplexPatternEngine.validateCoreRules({
              vertices: suggestedVertices,
              direction: sc.direction
            });
            candidates.push({
              candidateId: `cand_split_${sc.id}_multi`,
              sourceScenarioIds: [sc.id],
              sourceScenarioNames: [sc.name],
              candidateKind: 'INTERNAL_SPLIT',
              suggestedSignature: sig,
              isStandard9: comboDet.isStandard9,
              splitLegIndex,
              xWaveCandles: xSpan,
              xWaveValid: true,
              coreRulesPassed: core.passed,
              confidence: core.passed ? 82 : 58,
              suggestedVertices,
              reasonFa: `ساختار چندبخشی «${sc.name}» دارای شکاف ${xSpan} کندلی بین دو ساختار زیگزاگ/اصلاحی است؛ پیشنهاد جداسازی با موج X (${sig}).`
            });
          }
        } else if (verts.length >= 4 && (sc.patternType === 'ZIGZAG' || sc.patternType.startsWith('FLAT_'))) {
          // 3-wave A-B-C where leg 1->2 (B) >= 3 candles and B/A >= 61.8% -> candidate for W-X-Y (Z-X-Z or Z-X-F)
          const lenA = Math.max(0.0001, Math.abs(verts[1].price - verts[0].price));
          const lenB = Math.abs(verts[2].price - verts[1].price);
          const bRatioPct = (lenB / lenA) * 100;
          const xSpan = Math.abs(verts[2].candleIndex - verts[1].candleIndex);
          if (xSpan >= 3 && bRatioPct >= 61.8) {
            const sig = sc.patternType.startsWith('FLAT_') ? 'Z-X-F' : 'Z-X-Z';
            const comboDet = RulesEngine.ComplexPatternEngine.detectStandardCombination(sig);
            const suggestedVertices: WaveVertex[] = [
              { ...verts[0], label: '0' },
              { ...verts[1], label: 'W' },
              { ...verts[2], label: 'X' },
              { ...verts[3], label: 'Y' }
            ];
            const core = RulesEngine.ComplexPatternEngine.validateCoreRules({
              vertices: suggestedVertices,
              direction: sc.direction
            });
            candidates.push({
              candidateId: `cand_split_${sc.id}_abc`,
              sourceScenarioIds: [sc.id],
              sourceScenarioNames: [sc.name],
              candidateKind: 'INTERNAL_SPLIT',
              suggestedSignature: sig,
              isStandard9: comboDet.isStandard9,
              splitLegIndex: 1,
              xWaveCandles: xSpan,
              xWaveValid: true,
              coreRulesPassed: core.passed,
              confidence: core.passed ? 78 : 54,
              suggestedVertices,
              reasonFa: `در سناریوی «${sc.name}»، اصلاح موج میانی ${Math.round(bRatioPct)}٪ (≥ ۶۱.۸٪) با ${xSpan} کندل است؛ کاندیدای تبدیل به ترکیب ${sig} با موج رابط X.`
            });
          }
        }
      }

      return candidates.sort((a, b) => b.confidence - a.confidence);
    },

    analyze(
      scenario: WaveScenario,
      candles: Candle[] = [],
      options?: ComplexAnalysisOptions
    ) {
      const report = PatternEngines.analyzeComplexPattern(scenario, candles, options);
      const detection = RulesEngine.ComplexPatternEngine.detectStandardCombination(
        report.patternSignature
      );
      const xWaveValidation = RulesEngine.XWaveValidator(scenario, candles, {
        kind: options?.xWaveKind,
        xWaveCandles: options?.xWaveCandles
      });
      const coreRules = RulesEngine.ComplexPatternEngine.validateCoreRules({
        vertices: scenario.vertices,
        direction: scenario.direction,
        wave2RetracePctOf1: options?.wave2RetracePctOf1,
        wave4RetracePctOf3: options?.wave4RetracePctOf3
      });

      return {
        ...detection,
        xWaveValidation,
        coreRules,
        report,
        isValid: xWaveValidation.isValid && coreRules.passed && report.isComplexPattern
      };
    }
  };

  /**
   * Builds scenario-level warning metadata from a MarketTerminalFlag when a Flat pattern sits at chart end.
   */
  public static buildMarketTerminalWarningMetadata(
    flag?: MarketTerminalFlag
  ): MarketTerminalScenarioWarning | undefined {
    if (!flag || !flag.isFlatAtMarketEnd) return undefined;
    return {
      isFlatAtMarketEnd: true,
      code: 'FLAT_AT_MARKET_END',
      terminalCandleIndex: flag.terminalCandleIndex,
      finalCandleIndex: Math.max(0, flag.totalCandles - 1),
      distanceFromEndCandles: flag.distanceFromEndCandles,
      warningLabelFa: flag.warningLabelFa,
      warningReasonFa: flag.warningReasonFa,
      countingPriorityNoteFa: flag.countingPriorityNoteFa
    };
  }

  /**
   * Returns an updated copy of a WaveScenario annotated with MarketTerminalValidator
   * warning metadata (when Flat is near chart end), Running Flat exclusion status,
   * and Session 14 invalid Triangle exclusion status.
   */
  public static withScenarioValidationMetadata(
    scenario: WaveScenario,
    summary: ValidationSummary,
    candles?: Candle[]
  ): WaveScenario {
    const warningMeta = this.buildMarketTerminalWarningMetadata(summary.marketTerminalFlag);
    const isExcluded = this.isExcludedFlat(scenario, candles);
    const invalidTri = this.isInvalidTriangle(scenario, candles);
    const nextMetadata = { ...(scenario.metadata ?? {}) };
    if (warningMeta) {
      nextMetadata.marketPhaseWarning = true;
      nextMetadata.marketTerminalWarning = warningMeta;
    } else {
      delete nextMetadata.marketPhaseWarning;
      delete nextMetadata.marketTerminalWarning;
    }
    if (summary.flatPatternFlag?.subtype) {
      nextMetadata.flatSubtype = summary.flatPatternFlag.subtype;
    }
    const triMetaReport =
      summary.triangleReport ??
      (scenario.patternType === 'TRIANGLE_CONVERGING' || scenario.patternType === 'TRIANGLE_EXPANDING'
        ? this.TrianglePatternValidator(scenario, candles).report
        : undefined);
    if (triMetaReport) {
      nextMetadata.triangleType = triMetaReport.triangleType;
      nextMetadata.triangleLabel =
        triMetaReport.triangleType === 'CONTRACTING'
          ? 'Contracting'
          : triMetaReport.triangleType === 'EXPANDING'
          ? 'Expanding'
          : 'Invalid';
    }
    nextMetadata.isExcludedFlat = isExcluded;
    if (invalidTri) {
      nextMetadata.isInvalidTriangle = true;
      if (summary.triangleReport?.invalidTriangleReasonFa) {
        nextMetadata.invalidTriangleReasonFa = summary.triangleReport.invalidTriangleReasonFa;
      }
    } else {
      delete nextMetadata.isInvalidTriangle;
      delete nextMetadata.invalidTriangleReasonFa;
    }

    const next: WaveScenario = {
      ...scenario,
      isExcludedRunningFlat: isExcluded,
      isInvalidTriangle: invalidTri,
      invalidTriangleReasonFa: invalidTri ? summary.triangleReport?.invalidTriangleReasonFa : undefined,
      metadata: nextMetadata
    };
    if (warningMeta) {
      next.marketPhaseWarning = true;
      next.marketTerminalWarning = warningMeta;
    } else {
      if ('marketPhaseWarning' in next) delete next.marketPhaseWarning;
      if ('marketTerminalWarning' in next) delete next.marketTerminalWarning;
    }
    return next;
  }

  /**
   * RulesEngine 'MarketTerminalValidator' Rule (Session 13 §2.1 & §2.2):
   * Flags any scenario containing a Flat pattern if its terminal vertex is close to the end of
   * the current market data chart, injecting `marketTerminalWarning` metadata into the scenario
   * when provided and warning that Flat patterns must NOT be used in the current market's end-phase.
   */
  public static MarketTerminalValidator(
    scenario: WaveScenario,
    candles?: Candle[],
    options?: { terminalWindowCandles?: number }
  ): {
    flag?: MarketTerminalFlag;
    rule?: RuleValidationItem;
    isFlatAtMarketEnd: boolean;
    warningMetadata?: MarketTerminalScenarioWarning;
    scenario: WaveScenario;
  };
  public static MarketTerminalValidator(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    candles?: Candle[],
    flatFlag?: FlatPatternFlag,
    options?: { terminalWindowCandles?: number; scenario?: WaveScenario }
  ): {
    flag?: MarketTerminalFlag;
    rule?: RuleValidationItem;
    isFlatAtMarketEnd: boolean;
    warningMetadata?: MarketTerminalScenarioWarning;
    scenario?: WaveScenario;
  };
  public static MarketTerminalValidator(
    patternOrScenario: PatternFamily | WaveScenario,
    verticesOrCandles?: WaveVertex[] | Candle[],
    candlesOrOptions?: Candle[] | { terminalWindowCandles?: number },
    flatFlag?: FlatPatternFlag,
    options?: { terminalWindowCandles?: number; scenario?: WaveScenario }
  ): {
    flag?: MarketTerminalFlag;
    rule?: RuleValidationItem;
    isFlatAtMarketEnd: boolean;
    warningMetadata?: MarketTerminalScenarioWarning;
    scenario?: WaveScenario;
  } {
    const isScenarioInput = typeof patternOrScenario === 'object' && patternOrScenario !== null;
    const targetScenario = isScenarioInput ? patternOrScenario : options?.scenario;
    const pattern = isScenarioInput ? patternOrScenario.patternType : patternOrScenario;
    const vertices = isScenarioInput
      ? patternOrScenario.vertices
      : ((verticesOrCandles as WaveVertex[] | undefined) ?? []);
    const candles = isScenarioInput
      ? (verticesOrCandles as Candle[] | undefined)
      : (candlesOrOptions as Candle[] | undefined);
    const resolvedOptions = isScenarioInput
      ? (candlesOrOptions as { terminalWindowCandles?: number } | undefined)
      : options;

    const resolvedFlatFlag = isScenarioInput
      ? this.FlatPatternValidator(pattern, vertices, patternOrScenario.direction, candles).flag
      : flatFlag;

    const isFlatScenario =
      pattern === 'FLAT_REGULAR' ||
      pattern === 'FLAT_EXPANDED' ||
      pattern === 'FLAT_RUNNING' ||
      Boolean(resolvedFlatFlag?.isFlaggedFlat);

    if (!isFlatScenario || vertices.length < 3 || !candles || candles.length === 0) {
      if (targetScenario) {
        if ('marketPhaseWarning' in targetScenario) delete targetScenario.marketPhaseWarning;
        if ('marketTerminalWarning' in targetScenario) delete targetScenario.marketTerminalWarning;
        if (targetScenario.metadata) {
          delete targetScenario.metadata.marketPhaseWarning;
          delete targetScenario.metadata.marketTerminalWarning;
        }
      }
      return {
        isFlatAtMarketEnd: false,
        ...(targetScenario ? { scenario: targetScenario } : {})
      };
    }

    const totalCandles = candles.length;
    const lastVertex = vertices[vertices.length - 1];
    const terminalCandleIndex = lastVertex.candleIndex;
    const distanceFromEndCandles = Math.max(0, totalCandles - 1 - terminalCandleIndex);
    // Within the last 10 candles of active chart data (indices length-10 .. length-1 -> distance <= 9)
    const thresholdCandles = resolvedOptions?.terminalWindowCandles ?? 9;
    const isFlatAtMarketEnd = distanceFromEndCandles <= thresholdCandles;

    const countingPriorityNoteFa =
      'اولویت شمارش گذشته (بخش ۱۳-۲): ۱. سیکل ایده‌آل ← ۲. ترمینال/قطر ← ۳. زیگزاگ ← ۴. فلت (باز کردن گره) ← ۵. ترکیبی.';

    const warningLabelFa = isFlatAtMarketEnd
      ? 'هشدار انتهای بازار: فلت ابزار گره‌گشایی گذشته است و نباید در فاز پایانی بدون احتیاط شدید استفاده شود'
      : 'فلت در گذشته بازار: مجاز فقط برای باز کردن گره شمارش';

    const warningReasonFa = isFlatAtMarketEnd
      ? `راس پایانی فلت (کندل ${terminalCandleIndex}، فاصله ${distanceFromEndCandles} کندل تا انتهای چارت) در ۱۰ کندل پایانی بازار فعلی قرار دارد؛ طبق جلسه ۱۳ (۲-۱ و ۲-۲)، الگوهای فلت عمدتاً ابزار باز کردن گره‌های گذشته بازار هستند و در فاز پایانی بازار فعلی نباید بدون احتیاط شدید و تأیید قوی برای معامله استفاده شوند.`
      : `راس پایانی فلت در گذشته بازار قرار دارد (فاصله ${distanceFromEndCandles} کندل تا انتهای چارت) و تنها به‌عنوان ابزار گره‌گشایی زمانی مجاز است که سیکل ایده‌آل، ترمینال/قطر و زیگزاگ قادر به توضیح شمارش نباشند.`;

    const flag: MarketTerminalFlag = {
      isFlatAtMarketEnd,
      isFlatScenario,
      terminalCandleIndex,
      totalCandles,
      distanceFromEndCandles,
      thresholdCandles,
      warningLabelFa,
      warningReasonFa,
      countingPriorityNoteFa
    };

    const warningMetadata = this.buildMarketTerminalWarningMetadata(flag);
    if (targetScenario) {
      targetScenario.metadata = { ...(targetScenario.metadata ?? {}) };
      if (warningMetadata) {
        targetScenario.marketPhaseWarning = true;
        targetScenario.marketTerminalWarning = warningMetadata;
        targetScenario.metadata.marketPhaseWarning = true;
        targetScenario.metadata.marketTerminalWarning = warningMetadata;
      } else {
        delete targetScenario.marketPhaseWarning;
        delete targetScenario.marketTerminalWarning;
        delete targetScenario.metadata.marketPhaseWarning;
        delete targetScenario.metadata.marketTerminalWarning;
      }
    }

    const rule: RuleValidationItem = {
      ruleId: 'MarketTerminalValidator',
      name: 'MarketTerminalValidator',
      nameFa: isFlatAtMarketEnd
        ? 'هشدار انتهای بازار فلت (MarketTerminalValidator): ممنوعیت استفاده در فاز پایانی'
        : 'جایگاه زمانی فلت (MarketTerminalValidator): گره‌گشایی در گذشته بازار',
      type: 'STRUCTURE',
      passed: !isFlatAtMarketEnd,
      score: isFlatAtMarketEnd ? 35 : 100,
      conceptId: 'C23',
      details: isFlatAtMarketEnd ? 'FLAT_AT_MARKET_END' : 'FLAT_IN_PAST_MARKET',
      messageFa: `${warningReasonFa} ${countingPriorityNoteFa}`
    };

    return {
      flag,
      rule,
      isFlatAtMarketEnd,
      warningMetadata,
      ...(targetScenario ? { scenario: targetScenario } : {})
    };
  }

  /**
   * Session 13 §2.14 (T-13.45..T-13.47): Evaluates whether a Flat pattern (often deficient)
   * should be used as a past-market Knot-Untangler when Wave 4 has 5+ subwaves and counting hits a dead end.
   */
  public static evaluateWave4FlatKnotUntangler(params: {
    wave4SubwaveCount: number;
    hasCountingDeadEnd: boolean;
    isPastMarket?: boolean;
  }): {
    action: 'NO_FLAT_NEEDED' | 'USE_FLAT_KNOT_UNTANGLER' | 'WAIT_COUNT_MAY_BE_WRONG';
    useFlat: boolean;
    reasonFa: string;
    rule: RuleValidationItem;
  } {
    const inPast = params.isPastMarket ?? true;
    if (params.wave4SubwaveCount <= 3) {
      const reasonFa = 'موج ۴ ساختار سه‌موجی استاندارد دارد؛ نیازی به فلت گره‌گشا نیست (از زیگزاگ/الگوی استاندارد استفاده کنید).';
      return {
        action: 'NO_FLAT_NEEDED',
        useFlat: false,
        reasonFa,
        rule: {
          ruleId: 'WAVE4_FLAT_KNOT_UNTANGLER',
          name: 'Wave 4 Flat Knot-Untangler (Session 13 §2.14)',
          nameFa: 'گره‌گشایی موج ۴ با فلت (بخش ۱۳-۱۴): ساختار سه‌موجی استاندارد',
          type: 'STRUCTURE',
          passed: true,
          score: 100,
          conceptId: 'C23',
          details: 'NO_FLAT_NEEDED',
          messageFa: reasonFa
        }
      };
    }

    if (params.hasCountingDeadEnd && inPast) {
      const reasonFa =
        'موج ۴ در گذشته بازار دارای ۵+ زیرموج و بن‌بست شمارش است؛ استفاده از فلت (به‌ویژه فلت ناقص) به‌عنوان گره‌گشا مجاز است تا موج ۵ شتابدار شمارش شود.';
      return {
        action: 'USE_FLAT_KNOT_UNTANGLER',
        useFlat: true,
        reasonFa,
        rule: {
          ruleId: 'WAVE4_FLAT_KNOT_UNTANGLER',
          name: 'Wave 4 Flat Knot-Untangler (Session 13 §2.14)',
          nameFa: 'گره‌گشایی موج ۴ با فلت (بخش ۱۳-۱۴): تایید گره‌گشا در گذشته بازار',
          type: 'STRUCTURE',
          passed: true,
          score: 92,
          conceptId: 'C23',
          details: 'USE_FLAT_KNOT_UNTANGLER',
          messageFa: reasonFa,
          canBeSolvedByAlternate: 'FLAT_REGULAR'
        }
      };
    }

    const reasonFa = !inPast
      ? 'موج ۴ در انتهای بازار قرار دارد؛ طبق جلسه ۱۳ فلت نباید در فاز پایانی استفاده شود — صبر کنید.'
      : 'موج ۴ دارای ۵+ زیرموج بدون گره شمارش است؛ فلت استفاده نکنید و صبر کنید زیرا احتمال اشتباه در شمارش بالاست.';
    return {
      action: 'WAIT_COUNT_MAY_BE_WRONG',
      useFlat: false,
      reasonFa,
      rule: {
        ruleId: 'WAVE4_FLAT_KNOT_UNTANGLER',
        name: 'Wave 4 Flat Knot-Untangler (Session 13 §2.14)',
        nameFa: 'گره‌گشایی موج ۴ با فلت (بخش ۱۳-۱۴): هشدار صبر و بازبینی شمارش',
        type: 'STRUCTURE',
        passed: false,
        score: 40,
        conceptId: 'C23',
        details: 'WAIT_COUNT_MAY_BE_WRONG',
        messageFa: reasonFa
      }
    };
  }

  /**
   * Session 13 §2.15 (T-13.48..T-13.50): Practical Simple Counting priority order:
   * 1. First Zigzag (3-3-3) -> 2. Flat (3-3-5) -> 3. Complex Combination (5+ / complex C).
   */
  public static evaluateSimpleCountingClassification(params: {
    subwaves: [number, number, number];
    isComplexWaveC?: boolean;
  }): {
    classification: 'SIMPLE_ZIGZAG' | 'FLAT' | 'COMPLEX_COMBINATION';
    priorityStep: 1 | 2 | 3;
    reasonFa: string;
    rule: RuleValidationItem;
  } {
    const [a, b, c] = params.subwaves;
    if (a === 3 && b === 3 && c === 3 && !params.isComplexWaveC) {
      const reasonFa = 'ساده‌شماری مرحله ۱ (۳-۳-۳): ابتدا زیگزاگ سیمپل انتخاب می‌شود (اولویت بر فلت).';
      return {
        classification: 'SIMPLE_ZIGZAG',
        priorityStep: 1,
        reasonFa,
        rule: {
          ruleId: 'SIMPLE_COUNTING_PRIORITY',
          name: 'Simple Counting Priority (Session 13 §2.15)',
          nameFa: 'ساده‌شماری تشخیص اصلاح (بخش ۱۳-۱۵): اولویت ۱ — زیگزاگ سیمپل',
          type: 'STRUCTURE',
          passed: true,
          score: 100,
          conceptId: 'C23',
          details: 'STEP_1_SIMPLE_ZIGZAG',
          messageFa: reasonFa,
          canBeSolvedByAlternate: 'ZIGZAG'
        }
      };
    }

    if (a === 3 && b === 3 && c === 5 && !params.isComplexWaveC) {
      const reasonFa = 'ساده‌شماری مرحله ۲ (۳-۳-۵): ساختار با زیگزاگ ۳-۳-۳ جور درنیامد؛ فلت (A=۳، B=۳، C=۵) تشخیص داده می‌شود.';
      return {
        classification: 'FLAT',
        priorityStep: 2,
        reasonFa,
        rule: {
          ruleId: 'SIMPLE_COUNTING_PRIORITY',
          name: 'Simple Counting Priority (Session 13 §2.15)',
          nameFa: 'ساده‌شماری تشخیص اصلاح (بخش ۱۳-۱۵): اولویت ۲ — فلت (۳-۳-۵)',
          type: 'STRUCTURE',
          passed: true,
          score: 88,
          conceptId: 'C23',
          details: 'STEP_2_FLAT',
          messageFa: reasonFa,
          canBeSolvedByAlternate: 'FLAT_REGULAR'
        }
      };
    }

    const reasonFa =
      'ساده‌شماری مرحله ۳: ساختار C پیچیده یا ۵+ موجی است و در قالب ۳-۳-۳ یا ۳-۳-۵ قرار نمی‌گیرد ← الگوی ترکیبی.';
    return {
      classification: 'COMPLEX_COMBINATION',
      priorityStep: 3,
      reasonFa,
      rule: {
        ruleId: 'SIMPLE_COUNTING_PRIORITY',
        name: 'Simple Counting Priority (Session 13 §2.15)',
        nameFa: 'ساده‌شماری تشخیص اصلاح (بخش ۱۳-۱۵): اولویت ۳ — الگوی ترکیبی',
        type: 'STRUCTURE',
        passed: true,
        score: 75,
        conceptId: 'C23',
        details: 'STEP_3_COMPLEX_COMBINATION',
        messageFa: reasonFa,
        canBeSolvedByAlternate: 'COMPLEX_COMBINATION'
      }
    };
  }

  /**
   * Session 13 §2.16 (T-13.51..T-13.53): Practical Wave 4 Irregular Flat example
   * (W3 = 5-wave, W4 = Irregular Flat with 3-3-5 & B > 100% & C >= 81%, W5 = 5-wave impulsive).
   */
  public static evaluatePracticalWave4Flat(params: {
    w4Pattern: 'STANDARD_ZIGZAG' | 'IRREGULAR_FLAT' | 'DOUBLE_DEFICIENT_FLAT';
    bPctOfA?: number;
    cPctOfB?: number;
    subwaves?: [number, number, number];
  }): {
    decision: 'DIRECT_ZIGZAG' | 'COUNT_WITH_IRREGULAR_FLAT' | 'COUNT_WITH_COMBINATION';
    practicalStepsOk: boolean;
    reasonFa: string;
    rule: RuleValidationItem;
  } {
    if (params.w4Pattern === 'STANDARD_ZIGZAG') {
      const reasonFa = 'موج ۴ زیگزاگ استاندارد است؛ شمارش مستقیم بدون نیاز به فلت انجام می‌شود.';
      return {
        decision: 'DIRECT_ZIGZAG',
        practicalStepsOk: true,
        reasonFa,
        rule: {
          ruleId: 'PRACTICAL_W4_IRREGULAR_FLAT',
          name: 'Practical Wave 4 Irregular Flat Check (Session 13 §2.16)',
          nameFa: 'مثال عملی موج ۴ (بخش ۱۳-۱۶): شمارش مستقیم زیگزاگ',
          type: 'STRUCTURE',
          passed: true,
          score: 100,
          conceptId: 'C23',
          details: 'DIRECT_ZIGZAG',
          messageFa: reasonFa,
          canBeSolvedByAlternate: 'ZIGZAG'
        }
      };
    }

    if (params.w4Pattern === 'IRREGULAR_FLAT') {
      const has335 = !params.subwaves || (params.subwaves[0] === 3 && params.subwaves[1] === 3 && params.subwaves[2] === 5);
      const hasBOver100 = params.bPctOfA === undefined || params.bPctOfA > 100;
      const hasCOver81 = params.cPctOfB === undefined || params.cPctOfB >= 81;
      const practicalStepsOk = has335 && hasBOver100 && hasCOver81;
      const reasonFa = practicalStepsOk
        ? 'موج ۴ فلت نامنظم (۳-۳-۵، B > ۱۰۰٪ و C ≥ ۸۱٪) است؛ جایگزین زیگزاگ شده و گره بین موج ۳ و موج ۵ شتابدار را باز می‌کند.'
        : 'موج ۴ با فرض فلت نامنظم بررسی شد اما گام‌های عملی (۳-۳-۵، B > ۱۰۰٪، C ≥ ۸۱٪) به‌طور کامل احراز نشد.';
      return {
        decision: 'COUNT_WITH_IRREGULAR_FLAT',
        practicalStepsOk,
        reasonFa,
        rule: {
          ruleId: 'PRACTICAL_W4_IRREGULAR_FLAT',
          name: 'Practical Wave 4 Irregular Flat Check (Session 13 §2.16)',
          nameFa: 'مثال عملی موج ۴ (بخش ۱۳-۱۶): گره‌گشایی با فلت نامنظم',
          type: 'STRUCTURE',
          passed: practicalStepsOk,
          score: practicalStepsOk ? 90 : 55,
          conceptId: 'C23',
          details: 'COUNT_WITH_IRREGULAR_FLAT',
          messageFa: reasonFa,
          canBeSolvedByAlternate: 'FLAT_EXPANDED'
        }
      };
    }

    const reasonFa =
      'موج ۴ فلت ناقص دوگانه است (بسیار پرریسک)؛ به جای فلت به‌عنوان الگوی ترکیبی شمارش می‌شود.';
    return {
      decision: 'COUNT_WITH_COMBINATION',
      practicalStepsOk: true,
      reasonFa,
      rule: {
        ruleId: 'PRACTICAL_W4_IRREGULAR_FLAT',
        name: 'Practical Wave 4 Irregular Flat Check (Session 13 §2.16)',
        nameFa: 'مثال عملی موج ۴ (بخش ۱۳-۱۶): شمارش با الگوی ترکیبی (ناقص دوگانه)',
        type: 'STRUCTURE',
        passed: true,
        score: 70,
        conceptId: 'C23',
        details: 'COUNT_WITH_COMBINATION',
        messageFa: reasonFa,
        canBeSolvedByAlternate: 'COMPLEX_COMBINATION'
      }
    };
  }

  /**
   * Validate a wave structure against rules corresponding to its declared PatternFamily & optional ParentRole
   */
  public static detectSequentialPhasesFromVertices(
    primaryPattern: PatternFamily,
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH'
  ): SequentialWavePhaseDescriptor[] | null {
    if (!vertices || vertices.length < 5 || primaryPattern === 'ANTI_CYCLE') return null;

    const cleanTok = (raw: string): string =>
      raw
        .replace(/[()VW\[\]\s]/g, '')
        .toUpperCase();

    const isMotiveTok = (t: string) => ['1', '2', '3', '4', '5'].includes(t);
    const isCorrTok = (t: string) => ['A', 'B', 'C', 'D', 'E', 'W', 'X', 'XX', 'Y', 'Z'].includes(t);

    const tokens = vertices.map(v => cleanTok(v.label));
    // Group contiguous segments after vertex 0 by role ('MOTIVE' vs 'CORRECTIVE')
    const rawRuns: Array<{ role: 'MOTIVE' | 'CORRECTIVE'; startVertexIndex: number; endVertexIndex: number; tokens: string[] }> = [];
    for (let i = 1; i < vertices.length; i++) {
      const tok = tokens[i];
      const segRole: 'MOTIVE' | 'CORRECTIVE' | null = isMotiveTok(tok)
        ? 'MOTIVE'
        : isCorrTok(tok)
        ? 'CORRECTIVE'
        : null;
      if (!segRole) return null;

      const prevRun = rawRuns[rawRuns.length - 1];
      const startsNewMotive = prevRun && prevRun.role === 'MOTIVE' && segRole === 'MOTIVE' && tok === '1';
      const startsNewCorr = prevRun && prevRun.role === 'CORRECTIVE' && segRole === 'CORRECTIVE' && (tok === 'A' || tok === 'W');
      if (!prevRun || prevRun.role !== segRole || startsNewMotive || startsNewCorr) {
        rawRuns.push({
          role: segRole,
          startVertexIndex: i - 1,
          endVertexIndex: i,
          tokens: [tok]
        });
      } else {
        prevRun.endVertexIndex = i;
        prevRun.tokens.push(tok);
      }
    }

    if (rawRuns.length < 2) return null;

    return rawRuns.map((run, idx) => {
      const vAnchor = vertices[run.startVertexIndex];
      const vNext = vertices[run.startVertexIndex + 1];
      const segDir: WaveDirection =
        vNext && vAnchor
          ? vNext.price >= vAnchor.price
            ? 'BULLISH'
            : 'BEARISH'
          : idx === 0
          ? direction
          : direction === 'BULLISH'
          ? 'BEARISH'
          : 'BULLISH';

      let phasePattern: PatternFamily = primaryPattern;
      if (run.role === 'MOTIVE') {
        phasePattern =
          idx === 0 &&
          ['IDEAL_CYCLE', 'TERMINAL', 'ANTI_TERMINAL', 'LEADING_DIAGONAL', 'ENDING_DIAGONAL', 'ANTI_DIAGONAL'].includes(
            primaryPattern
          )
            ? primaryPattern
            : 'IDEAL_CYCLE';
      } else {
        const hasDE = run.tokens.includes('D') || run.tokens.includes('E');
        const hasWXY = run.tokens.includes('W') || run.tokens.includes('X');
        if (hasWXY) {
          phasePattern = 'COMPLEX_COMBINATION';
        } else if (hasDE) {
          phasePattern = 'TRIANGLE_CONVERGING';
        } else if (
          idx === 0 &&
          ['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING'].includes(primaryPattern)
        ) {
          phasePattern = primaryPattern;
        } else {
          // Classify A-B-C automatically by Wave B retracement & Wave C projection
          const sIdx = run.startVertexIndex;
          const v0 = vertices[sIdx];
          const vA = vertices[sIdx + 1];
          const vB = vertices[sIdx + 2];
          const vC = vertices[sIdx + 3];
          if (v0 && vA && vB) {
            const lenA = Math.abs(vA.price - v0.price);
            const retB = lenA > 0 ? Math.abs(vB.price - vA.price) / lenA : 0;
            const lenB = Math.abs(vB.price - vA.price);
            const lenC = vC ? Math.abs(vC.price - vB.price) : 0;
            if (retB > 1.001) {
              phasePattern = vC && lenB > 0 && lenC / lenB < 0.618 ? 'FLAT_RUNNING' : 'FLAT_EXPANDED';
            } else if (retB >= 0.618) {
              phasePattern = 'FLAT_REGULAR';
            } else {
              phasePattern = 'ZIGZAG';
            }
          } else {
            phasePattern = 'ZIGZAG';
          }
        }
      }

      const shortName = PATTERN_LABELS_FA[phasePattern]?.split('(')[0]?.trim() || phasePattern;
      const sig = run.tokens.join('-');
      return {
        phaseIndex: idx + 1,
        role: run.role,
        patternType: phasePattern,
        direction: segDir,
        startVertexIndex: run.startVertexIndex,
        endVertexIndex: run.endVertexIndex,
        labelFa: `${run.role === 'MOTIVE' ? 'موج اصلی' : 'موج اصلاحی'} (${shortName})`,
        subwaveSignature: sig
      };
    });
  }

  /**
   * Master Bahari Sessions 3 & 5 (§2.8 / §2.12):
   * Maximum allowed fractal wave degrees by timeframe and market type.
   * Iranian Bourse: Daily/Intraday = 4, Weekly = 3, Monthly = 2. Forex = 15.
   */
  public static getMaxAllowedDegreesForTimeframe(
    timeframe: string,
    marketType: 'BOURSE' | 'FOREX' | 'CRYPTO' = 'BOURSE'
  ): number {
    if (marketType === 'FOREX') return 15;
    if (marketType === 'CRYPTO') return 6;
    const tf = String(timeframe || '1D').trim().toUpperCase();
    if (tf === '1M' || tf === 'M' || tf === 'MN' || tf === 'MONTHLY') return 2;
    if (tf === '1W' || tf === 'W' || tf === 'WEEKLY') return 3;
    return 4;
  }

  /**
   * Master Bahari Sessions 8 (§2.5) & 18 (§2.14):
   * Validates Fibonacci tool placement (e.g. Retracement on Wave 5 or Wave C is strictly forbidden
   * because the final wave of a trend has no same-degree correction).
   */
  public static validateFibonacciPlacement(
    tool: 'RETRACEMENT' | 'EXTENSION' | 'PROJECTION',
    targetWaveLabel: string,
    sourceWavePair?: string
  ): { valid: boolean; reasonFa: string; conceptId: string } {
    const normalizeDigit = (s: string) =>
      s
        .replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
        .replace(/موج|WAVE/gi, '')
        .replace(/[()VW\s]/g, '')
        .toUpperCase();
    const token = normalizeDigit(targetWaveLabel).split(/[→./\-]/).pop() || '';

    if (tool === 'RETRACEMENT') {
      if (token === '5' || token === 'C') {
        return {
          valid: false,
          conceptId: 'C17',
          reasonFa: `خطای سبک الیوت پیشرفته (جلسه ۸ و ۱۸): موج ${token} آخرین موج روند است و اصلاح هم‌درجه ندارد؛ رسم فیبوناچی رتریسمنت روی موج ${token} اشتباه است (اگر اصلاح وجود دارد، شمارش را بازبینی کنید — احتمالاً موج ${token === '5' ? '۳' : 'A'} است).`
        };
      }
      if (['1', '3', 'A'].includes(token)) {
        const nextCorr = token === '1' ? '۲' : token === '3' ? '۴' : 'B';
        return {
          valid: true,
          conceptId: 'C09',
          reasonFa: `رسم رتریسمنت روی موج ${token} برای پیش‌بینی محدوده PRZ موج اصلاحی ${nextCorr} کاملاً صحیح است.`
        };
      }
      return {
        valid: true,
        conceptId: 'C09',
        reasonFa: `رسم رتریسمنت روی موج ${token || targetWaveLabel} در چارچوب بررسی بازگشت قیمتی مجاز است.`
      };
    }

    if (tool === 'PROJECTION') {
      const pairNorm = sourceWavePair ? normalizeDigit(sourceWavePair) : '';
      const validPairs = ['1-2', '12', '3-4', '34', 'A-B', 'AB', 'W-X', 'WX'];
      if (pairNorm && !validPairs.some(vp => pairNorm.includes(vp))) {
        return {
          valid: false,
          conceptId: 'C09',
          reasonFa: `جفت موج «${sourceWavePair}» برای فیبوناچی پروجکشن (سه‌نقطه‌ای) استاندارد نیست؛ جفت‌های معتبر: ۱-۲ (برای موج ۳)، ۳-۴ (برای موج ۵) یا A-B (برای موج C).`
        };
      }
      return {
        valid: true,
        conceptId: 'C09',
        reasonFa: `کاربرد فیبوناچی پروجکشن برای هدف‌گذاری TMV موج ${token || targetWaveLabel} مطابق اصول جلسه ۸ و ۱۸ صحیح است.`
      };
    }

    // EXTENSION
    if (['2', '4', 'B'].includes(token)) {
      return {
        valid: true,
        conceptId: 'C09',
        reasonFa: `رسم اکستنشن معکوس روی موج اصلاحی ${token} برای سنجش شکست سقف/کف قبلی صحیح است.`
      };
    }
    return {
      valid: true,
      conceptId: 'C09',
      reasonFa: `رسم فیبوناچی اکستنشن روی موج ${token || targetWaveLabel} مجاز است.`
    };
  }

  /**
   * Master Bahari Sessions 12, 13 & 18:
   * Strict evaluation of Wave 3 >= 1.618 * Wave 1 minimum ratio for standard Impulse structures.
   * Respects Bahari exemptions: Diagonals (contracting/broadening), Wave 1 Extension (W1 >= 1.618 * W3),
   * and Wave 5 Extension (W5 > 1.618 * W3 with W3 >= W1).
   */
  public static evaluateWave3MinRatio1618(
    len1: number,
    len3: number,
    len5: number,
    pattern: PatternFamily
  ): {
    ratio: number;
    meets1618: boolean;
    isExempt: boolean;
    passed: boolean;
    tier: 'EXTENDED_2618' | 'BAHARI_IDEAL_1618' | 'EXEMPT_PATTERN' | 'SUB_OPTIMAL_1272' | 'WEAK_1000' | 'BELOW_1000';
    score: number;
    messageFa: string;
  } {
    const ratio = len1 > 0 ? cleanFloat(len3 / len1, 6) : 0;
    const isDiagonal = pattern.includes('DIAGONAL');
    const isWave1Extended = len1 > 0 && len3 > 0 && len1 >= 1.618 * len3 - 1e-6;
    const isWave5Extended = len5 > 0 && len3 > 0 && len5 > 1.618 * len3 && ratio >= 1.0 - 0.001;
    const isExempt = isDiagonal || isWave1Extended || isWave5Extended;
    const meets1618 = ratio >= 1.618 - 0.001;
    const passed = isExempt || meets1618;

    if (ratio >= 2.618 - 0.001) {
      return {
        ratio,
        meets1618: true,
        isExempt,
        passed: true,
        tier: 'EXTENDED_2618',
        score: 100,
        messageFa: `نسبت موج ۳ به موج ۱ برابر ${(ratio * 100).toFixed(1)}٪ (≥ ۲۶۱.۸٪) است — کشیدگی قدرتمند موج ۳ کاملاً مطابق سخت‌گیری جلسه ۱۲، ۱۳ و ۱۸ الیوت پیشرفته.`
      };
    }
    if (meets1618) {
      return {
        ratio,
        meets1618: true,
        isExempt,
        passed: true,
        tier: 'BAHARI_IDEAL_1618',
        score: 100,
        messageFa: `نسبت موج ۳ به موج ۱ برابر ${(ratio * 100).toFixed(1)}٪ (≥ ۱۶۱.۸٪) است — شرط حداقل ۱.۶۱۸ موج سوم نسبت به موج اول الیوت پیشرفته برقرار است.`
      };
    }
    if (isExempt) {
      const reason = isDiagonal
        ? 'الگوی قطر (ساختار ۳-۳-۳-۳-۳)'
        : isWave1Extended
        ? 'کشیدگی موج ۱ (W1 ≥ ۱.۶۱۸ × W3)'
        : 'کشیدگی موج ۵ (W5 > ۱.۶۱۸ × W3)';
      return {
        ratio,
        meets1618: false,
        isExempt: true,
        passed: true,
        tier: 'EXEMPT_PATTERN',
        score: isDiagonal ? 92 : 90,
        messageFa: `نسبت موج ۳ به موج ۱ برابر ${(ratio * 100).toFixed(1)}٪ است اما به‌دلیل ${reason} از الزام ۱۶۱.۸٪ موج ۳ مستثنی است.`
      };
    }
    if (ratio >= 1.272 - 0.001) {
      return {
        ratio,
        meets1618: false,
        isExempt: false,
        passed: false,
        tier: 'SUB_OPTIMAL_1272',
        score: 58,
        messageFa: `هشدار سخت‌گیرانه جلسه ۱۲ و ۱۳ الیوت پیشرفته: نسبت موج ۳ به موج ۱ برابر ${(ratio * 100).toFixed(1)}٪ و کمتر از حداقل استاندارد ۱۶۱.۸٪ است (موج ۳ ضعیف‌تر از حد مطلوب ایمپالس ایده‌آل).`
      };
    }
    if (ratio >= 1.0 - 0.001) {
      return {
        ratio,
        meets1618: false,
        isExempt: false,
        passed: false,
        tier: 'WEAK_1000',
        score: 40,
        messageFa: `هشدار سخت‌گیرانه جلسه ۱۲ و ۱۳ الیوت پیشرفته: نسبت موج ۳ به موج ۱ برابر ${(ratio * 100).toFixed(1)}٪ (بسیار کمتر از حداقل ۱۶۱.۸٪) است ← احتمال الگوی غیرشتابدار، قطر پیشرو یا شمارش اصلاحی بررسی شود.`
      };
    }
    return {
      ratio,
      meets1618: false,
      isExempt: false,
      passed: false,
      tier: 'BELOW_1000',
      score: 18,
      messageFa: `نقض شدید نسبت قدرت موج ۳ (${(ratio * 100).toFixed(1)}٪ < ۱۰۰٪ و بسیار کمتر از حداقل ۱۶۱.۸٪ الیوت پیشرفته): در نبود کشیدگی موج ۱، ساختار بیشتر شبیه اصلاح (زیگزاگ/فلت) یا قطر است تا ایمپالس استاندارد.`
    };
  }

  /**
   * Master Bahari Sessions 12 & 13 Channeling Validator:
   * Evaluates Elliott/Bahari trend channels for Motives (0-2 || 1 base channel & 2-4 || 3/1 confirmation channel),
   * converging/broadening wedge channels for Diagonals, parallel/expanding/running channels for Flats,
   * corrective channels for Zigzags, and horizontal consolidation channels for Complex Combinations.
   */
  public static evaluateBahariChanneling(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    direction: WaveDirection,
    _candles?: Candle[]
  ): {
    passed: boolean;
    score: number;
    channelType: string;
    detailsFa: string;
    suggestedAlternative?: PatternFamily;
  } {
    const isBull = direction === 'BULLISH';
    const sign = isBull ? 1 : -1;
    const lineAt = (x0: number, y0: number, x1: number, y1: number, x: number): number => {
      const dx = x1 - x0;
      if (Math.abs(dx) < 1e-6) return y1;
      return y0 + ((y1 - y0) / dx) * (x - x0);
    };

    const p0 = vertices[0]?.price ?? 0;
    const p1 = vertices[1]?.price ?? 0;
    const p2 = vertices[2]?.price ?? 0;
    const p3 = vertices[3]?.price ?? 0;
    const p4 = vertices[4]?.price ?? 0;
    const p5 = vertices[5]?.price ?? 0;
    const x0 = vertices[0]?.candleIndex ?? 0;
    const x1 = vertices[1]?.candleIndex ?? 1;
    const x2 = vertices[2]?.candleIndex ?? 2;
    const x3 = vertices[3]?.candleIndex ?? 3;
    const x4 = vertices[4]?.candleIndex ?? 4;
    const x5 = vertices[5]?.candleIndex ?? 5;
    const len1 = Math.abs(p1 - p0);
    const scale = Math.max(1e-6, len1);

    // 1. Flat Channeling (Sessions 12 & 13: Horizontal/Parallel Regular, Controlled Expanding Irregular, Deprecated Running)
    if (pattern === 'FLAT_REGULAR' || pattern === 'FLAT_EXPANDED' || pattern === 'FLAT_RUNNING') {
      const retrace2 = Math.abs(p2 - p1);
      const lenC = Math.abs(p3 - p2);
      const bPct = len1 > 0 ? (retrace2 / len1) * 100 : 0;
      const cPctOfB = retrace2 > 0 ? (lenC / retrace2) * 100 : 0;
      const topDrift = Math.abs(p2 - p0) / scale;
      const botDrift = Math.abs(p3 - p1) / scale;

      if (pattern === 'FLAT_RUNNING') {
        const isRunningGeom = bPct > 100.1 && cPctOfB < 61.8 - 1e-4;
        return {
          passed: false,
          score: isRunningGeom ? 76 : 42,
          channelType: 'FLAT_RUNNING_EXCLUDED',
          detailsFa: isRunningGeom
            ? `کانال فلت جاری/رانینگ (B=${bPct.toFixed(1)}٪ > ۱۰۰٪، C=${cPctOfB.toFixed(1)}٪ < ۶۱.۸٪) شناسایی شد؛ هشدار سخت‌گیرانه جلسه ۱۳ الیوت پیشرفته: این نوع منسوخ و غیرقابل اتکا است.`
            : `نسبت‌های فعلی (B=${bPct.toFixed(1)}٪، C=${cPctOfB.toFixed(1)}٪) با کانال فلت جاری/رانینگ مطابقت ندارد.`,
          suggestedAlternative: bPct > 100.1 && cPctOfB >= 61.8 ? 'FLAT_EXPANDED' : 'FLAT_REGULAR'
        };
      }

      if (pattern === 'FLAT_REGULAR') {
        const insideBox = bPct > 61.8 && bPct <= 100.5 && cPctOfB >= 61.8 && botDrift <= 0.65;
        const tightParallel = bPct >= 80.5 && bPct <= 100.5 && cPctOfB >= 80.5 && topDrift <= 0.2 && botDrift <= 0.25;
        return {
          passed: insideBox,
          score: tightParallel ? 100 : insideBox ? 86 : 48,
          channelType: tightParallel ? 'FLAT_HORIZONTAL_PARALLEL' : insideBox ? 'FLAT_DEFICIENT_CHANNEL' : 'FLAT_CHANNEL_BREACH',
          detailsFa: tightParallel
            ? `کانال افقی-موازی فلت متعارف (جلسه ۱۲ و ۱۳) کاملاً برقرار است: سقف 0→B و کف A→C هم‌تراز و درون کانال رنج قرار دارند.`
            : insideBox
            ? `کانال اصلاحی فلت (ناقص B/C/دوگانه) درون محدوده مجاز 0→B و A→C حفظ شده است (انحراف مرز C برابر ${(botDrift * 100).toFixed(0)}٪).`
            : `عدم انطباق کانال موازی فلت متعارف (B=${bPct.toFixed(1)}٪، انحراف A→C=${(botDrift * 100).toFixed(0)}٪) ← الگوی فلت گسترش‌یافته یا زیگزاگ بررسی شود.`,
          suggestedAlternative: !insideBox ? (bPct > 100.5 ? 'FLAT_EXPANDED' : 'ZIGZAG') : undefined
        };
      }

      // FLAT_EXPANDED
      const validExpanded = bPct > 100.1 && cPctOfB >= 61.8;
      const controlledExpanded = validExpanded && bPct <= 138.5 && cPctOfB >= 80.5;
      const extremeExpanded = validExpanded && bPct > 138.5;
      return {
        passed: validExpanded,
        score: controlledExpanded ? 100 : extremeExpanded ? 86 : validExpanded ? 82 : 46,
        channelType: controlledExpanded
          ? 'FLAT_EXPANDING_CONTROLLED'
          : extremeExpanded
          ? 'FLAT_EXPANDING_EXTENDED'
          : validExpanded
          ? 'FLAT_EXPANDING_DEFICIENT'
          : 'FLAT_EXPANDING_INVALID',
        detailsFa: controlledExpanded
          ? `کانال واگرای کنترل‌شده فلت نامنظم (جلسه ۱۳): شکست B در بازه ۱۰۰–۱۳۸.۲٪ (${bPct.toFixed(1)}٪) و تکمیل C (${cPctOfB.toFixed(1)}٪ موج B) برقرار است.`
          : extremeExpanded
          ? `کانال واگرای کشیده فلت نامنظم (B=${bPct.toFixed(1)}٪ > ۱۳۸.۲٪): فلت نامنظم کشیده (ریسک بالاتر در کانال‌بندی جلسه ۱۳).`
          : validExpanded
          ? `کانال واگرای فلت نامنظم ناقص (B=${bPct.toFixed(1)}٪، C=${cPctOfB.toFixed(1)}٪) معتبر اما نیازمند تایید شکست خط روند است.`
          : `شرط کانال واگرای فلت گسترش‌یافته نقض شده (موج B برابر ${bPct.toFixed(1)}٪ از مبدأ 0 عبور نکرده یا موج C زیر ۶۱.۸٪ B است).`,
        suggestedAlternative: !validExpanded ? (bPct <= 100.1 && bPct > 61.8 ? 'FLAT_REGULAR' : 'ZIGZAG') : undefined
      };
    }

    // 2. Zigzag Corrective Channel (0-B parallel through A)
    if (pattern === 'ZIGZAG') {
      const lenC = Math.abs(p3 - p2);
      const cCoversB = isBull ? p3 >= p1 - 1e-6 : p3 <= p1 + 1e-6;
      const slope0B = (p2 - p0) / Math.max(1, x2 - x0);
      const parallelAAtX3 = p1 + slope0B * (x3 - x1);
      const base0BAtX3 = lineAt(x0, p0, x2, p2, x3);
      const cOnCorrectSideOf0B = sign * (p3 - base0BAtX3) > 0;
      const distFromChannelRatio = Math.abs(p3 - parallelAAtX3) / scale;
      const cToARatio = len1 > 0 ? lenC / len1 : 0;
      const channelOk = cCoversB && cOnCorrectSideOf0B && cToARatio >= 0.618 - 0.001 && distFromChannelRatio <= 2.2;
      const tightFit = channelOk && distFromChannelRatio <= 0.85;
      return {
        passed: channelOk,
        score: tightFit ? 100 : channelOk ? 84 : 46,
        channelType: tightFit ? 'ZIGZAG_PARALLEL_CHANNEL' : channelOk ? 'ZIGZAG_WIDE_CHANNEL' : 'ZIGZAG_CHANNEL_BREACH',
        detailsFa: tightFit
          ? `کانال اصلاحی زیگزاگ (خط 0→B و موازی از A) کاملاً منظم است و موج C با نسبت ${(cToARatio * 100).toFixed(0)}٪ در محدوده کانال پایان یافته است.`
          : channelOk
          ? `موج C زیگزاگ جهت کانال 0→B را حفظ کرده اما اندکی از خط موازی A کشیده‌تر/فاصله‌دارتر است (نسبت C/A برابر ${(cToARatio * 100).toFixed(0)}٪).`
          : `نقض کانال اصلاحی زیگزاگ: موج C نتوانسته محدوده کانال 0→B را به شکل معتبر تکمیل کند.`
      };
    }

    // 3. Complex Combination Horizontal Consolidation Channel (0→X vs W→Y)
    if (pattern === 'COMPLEX_COMBINATION') {
      const lenW = Math.max(1e-6, len1);
      const lenY = Math.abs(p3 - p2);
      const yToWRatio = lenY / lenW;
      const xNotBeyond0 = isBull ? p2 > p0 - lenW * 0.05 : p2 < p0 + lenW * 0.05;
      const bounded = xNotBeyond0 && yToWRatio >= 0.382 && yToWRatio <= 2.618;
      return {
        passed: bounded,
        score: bounded ? (yToWRatio >= 0.618 && yToWRatio <= 1.618 ? 96 : 82) : 45,
        channelType: bounded ? 'COMPLEX_SIDEWAYS_CHANNEL' : 'COMPLEX_CHANNEL_OVEREXTENDED',
        detailsFa: bounded
          ? `کانال اصلاحی الگوی ترکیبی (0→X در برابر W→Y) پایدار و مهارشده است (نسبت Y/W برابر ${(yToWRatio * 100).toFixed(0)}٪).`
          : `خروج غیرمتعارف از کانال اصلاحی ترکیبی (نسبت Y/W برابر ${(yToWRatio * 100).toFixed(0)}٪) — بازبینی با الگوی ساده پیشنهاد می‌شود.`
      };
    }

    // 4. Diagonal Converging Wedge vs Anti-Diagonal Broadening Funnel Channel (Sessions 9, 12, 13)
    if (pattern.includes('DIAGONAL')) {
      const w3CoversW2 = isBull ? p3 >= p1 - scale * 0.001 : p3 <= p1 + scale * 0.001;
      if (vertices.length < 5) {
        return {
          passed: w3CoversW2,
          score: w3CoversW2 ? 88 : 42,
          channelType: 'DIAGONAL_PARTIAL_CHANNEL',
          detailsFa: w3CoversW2
            ? 'ساختار اولیه کانال قطر با پوشش موج ۲ توسط موج ۳ همخوان است.'
            : 'کانال قطر ناقص است: موج ۳ هنوز موج ۲ را پوشش نداده است.'
        };
      }
      const line13AtX2 = lineAt(x1, p1, x3, p3, x2);
      const line13AtX4 = lineAt(x1, p1, x3, p3, x4);
      const gap2 = Math.max(1e-6, Math.abs(line13AtX2 - p2));
      const gap4 = Math.abs(line13AtX4 - p4);
      const isConverging = gap4 <= gap2 * 1.08;
      const isDiverging = gap4 >= gap2 * 0.96;

      if (pattern === 'ANTI_DIAGONAL') {
        const ok = w3CoversW2 && isDiverging;
        return {
          passed: ok,
          score: ok ? (gap4 > gap2 * 1.04 ? 100 : 88) : 48,
          channelType: ok ? 'DIAGONAL_BROADENING_CHANNEL' : 'DIAGONAL_CONVERGING_MISMATCH',
          detailsFa: ok
            ? 'کانال واگرای قیف بازشونده (خط ۱→۳ و ۲→۴) در الگوی آنتی‌قطر تایید شد.'
            : 'خطوط کانال ۱→۳ و ۲→۴ همگرا هستند؛ الگوی قطر همگرا (پایانی/پیشرو) به‌جای آنتی‌قطر محتمل‌تر است.',
          suggestedAlternative: !ok && isConverging ? 'ENDING_DIAGONAL' : undefined
        };
      }
      if (pattern === 'ANTI_LEADING_DIAGONAL') {
        return {
          passed: w3CoversW2,
          score: w3CoversW2 ? 90 : 45,
          channelType: 'ANTI_LEADING_DIAGONAL_CHANNEL',
          detailsFa: w3CoversW2
            ? 'کانال قطر پیشرو آنتی با پوشش کامل موج ۲ توسط موج ۳ معتبر است.'
            : 'در قطر پیشرو آنتی، موج ۳ نتوانسته ۱۰۰٪ موج ۲ را پوشش دهد.'
        };
      }
      // LEADING_DIAGONAL / ENDING_DIAGONAL
      const ok = w3CoversW2 && isConverging;
      return {
        passed: ok,
        score: ok ? (gap4 < gap2 * 0.96 ? 100 : 86) : 48,
        channelType: ok ? 'DIAGONAL_CONVERGING_WEDGE' : 'DIAGONAL_BROADENING_MISMATCH',
        detailsFa: ok
          ? 'کانال همگرای گوه‌ای (خط ۱→۳ و ۲→۴ همگرا) مطابق استاندارد کانال‌بندی قطر الیوت پیشرفته تایید شد.'
          : 'خطوط کانال ۱→۳ و ۲→۴ در حال واگرا شدن (بازشدن) هستند؛ الگوی آنتی‌قطر محتمل‌تر است.',
        suggestedAlternative: !ok && isDiverging ? 'ANTI_DIAGONAL' : undefined
      };
    }

    // 5. Motive Impulse Channeling (IDEAL_CYCLE / TERMINAL / ANTI_TERMINAL) — Sessions 12 & 13
    const slope02 = (p2 - p0) / Math.max(1, x2 - x0);
    const baseUpperAtX3 = p1 + slope02 * (x3 - x1);
    const w3ChannelThrust = (sign * (p3 - baseUpperAtX3)) / scale;
    const len3 = Math.abs(p3 - p2);
    const w3Ratio = len1 > 0 ? len3 / len1 : 0;

    let score = 90;
    let passed = true;
    const notes: string[] = [];

    if (w3ChannelThrust >= -0.08) {
      score = 100;
      notes.push('موج ۳ با قدرت به سقف کانال پایه (۰→۲ موازی از ۱) رسیده یا آن را شکسته است');
    } else if (w3ChannelThrust >= -0.45) {
      score = 84;
      notes.push('موج ۳ درون کانال پایه ۰→۲ قرار دارد');
    } else {
      score = 62;
      if (pattern === 'IDEAL_CYCLE' && w3Ratio < 1.618 - 0.001) {
        passed = false;
      }
      notes.push('موج ۳ بسیار پایین‌تر از سقف کانال پایه ۰→۲ متوقف شده (ضعف شتاب روند)');
    }

    if (vertices.length >= 5) {
      const baseLowerAtX4 = lineAt(x0, p0, x2, p2, x4);
      const w4BreakBelow02 = (sign * (baseLowerAtX4 - p4)) / scale;
      if (w4BreakBelow02 <= 0.18) {
        notes.push('موج ۴ خط روند حمایتی ۰→۲ کانال پایه را حفظ کرده است');
      } else if (pattern === 'IDEAL_CYCLE') {
        score = Math.min(score, w4BreakBelow02 > 0.45 ? 52 : 70);
        if (w4BreakBelow02 > 0.45) passed = false;
        notes.push('شکست عمیق موج ۴ به زیر خط روند ۰→۲ (هشدار ضعف کانال ایده‌آل)');
      } else {
        notes.push('نفوذ موج ۴ به زیر خط روند ۰→۲ در ساختار غیرایده‌آل (ترمینال/آنتی‌ترمینال) قابل انتظار است');
      }
    }

    if (vertices.length >= 6) {
      const slope24 = (p4 - p2) / Math.max(1, x4 - x2);
      const l24AtX5 = lineAt(x2, p2, x4, p4, x5);
      const w5Respects24 = sign * (p5 - l24AtX5) > 0;
      // Elliott/Bahari acceleration channel: if W3 extended (>=1.618), project parallel through W1; else through W3
      const anchorX = w3Ratio >= 1.618 - 0.001 ? x1 : x3;
      const anchorP = w3Ratio >= 1.618 - 0.001 ? p1 : p3;
      const upper24AtX5 = anchorP + slope24 * (x5 - anchorX);
      const w5ToUpper = (sign * (p5 - upper24AtX5)) / Math.max(1e-6, len3);

      if (!w5Respects24) {
        passed = false;
        score = Math.min(score, 45);
        notes.push('نقض کانال تایید ۲→۴: انتهای موج ۵ نتوانسته بالای خط روند ۲→۴ باقی بماند');
      } else if (Math.abs(w5ToUpper) <= 0.45) {
        score = Math.min(100, Math.max(score, 94));
        notes.push('موج ۵ با دقت مطلوب به سقف کانال تایید (۲→۴ موازی از ۳/۱) واکنش نشان داده است');
      } else if (w5ToUpper > 0.45) {
        notes.push('موج ۵ از سقف کانال ۲→۴ فراتر رفته (Throw-over / احتمال کشیدگی یا پایان هیجانی)');
      } else {
        score = Math.min(score, 80);
        notes.push('موج ۵ پیش از رسیدن به سقف کانال ۲→۴ متوقف شده (احتمال ضعف یا کوتاه‌شدگی)');
      }
    }

    return {
      passed,
      score,
      channelType:
        vertices.length >= 6
          ? passed
            ? 'MOTIVE_TREND_CHANNEL_2_4'
            : 'MOTIVE_CHANNEL_BREACH'
          : passed
          ? 'MOTIVE_BASE_CHANNEL_0_2'
          : 'MOTIVE_BASE_CHANNEL_WEAK',
      detailsFa: `کانال‌بندی سخت‌گیرانه جلسه ۱۲ و ۱۳ الیوت پیشرفته: ${notes.join('؛ ')}.`,
      suggestedAlternative: !passed && pattern === 'IDEAL_CYCLE' ? 'TERMINAL' : undefined
    };
  }

  /**
   * Validate a wave structure against rules corresponding to its declared PatternFamily & optional ParentRole
   */
  public static validateStructure(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = '',
    candles?: Candle[],
    options?: {
      skipUnifiedDetection?: boolean;
      skipSequenceValidation?: boolean;
      sequencePhases?: SequentialWavePhaseDescriptor[];
      internalSubwaves?: [3 | 5, 3 | 5, 3 | 5];
      triangleOptions?: TriangleAnalysisOptions;
      strictBahari1618?: boolean;
    }
  ): ValidationSummary {
    const rules: RuleValidationItem[] = [];
    let suggestedAlternative: PatternFamily | undefined;
    let alternativeReason: string | undefined;
    let nonIdealPatternFlag: NonIdealPatternFlag | undefined;
    let flatPatternFlag: FlatPatternFlag | undefined;
    let marketTerminalFlag: MarketTerminalFlag | undefined;
    let triangleReport: TriangleAnalysisReport | undefined;

    if (vertices.length < 2) {
      return {
        patternType: pattern,
        direction,
        isValid: false,
        validityScore: 0,
        idealnessScore: 0,
        confidenceScore: 0,
        rules: [
          {
            ruleId: 'MIN_POINTS',
            name: 'Minimum Wave Points',
            nameFa: 'حداقل نقاط پیوت',
            type: 'HARD',
            passed: false,
            score: 0,
            conceptId: 'C06',
            messageFa: 'حداقل ۲ نقطه برای تعریف یک موج لازم است.'
          }
        ],
        targets: [],
        invalidationPrice: 0
      };
    }

    // Sequential Multi-Phase Wave Validation (e.g., 1-5 + A-B-C, A-B-C + 1-5, or 3 chained phases)
    const detectedPhases = !options?.skipSequenceValidation
      ? (options?.sequencePhases && options.sequencePhases.length >= 2
          ? options.sequencePhases
          : this.detectSequentialPhasesFromVertices(pattern, vertices, direction))
      : null;

    if (detectedPhases && detectedPhases.length >= 2) {
      const mergedRules: RuleValidationItem[] = [];
      const phaseSummaries: ValidationSummary[] = [];

      for (const ph of detectedPhases) {
        const slice = vertices.slice(ph.startVertexIndex, ph.endVertexIndex + 1);
        if (slice.length < 2) continue;
        const normalizedSlice: WaveVertex[] = slice.map((v, idx) => ({
          ...v,
          label: idx === 0 ? '0' : v.label
        }));
        const phSummary = this.validateStructure(
          ph.patternType,
          normalizedSlice,
          ph.direction,
          ph.phaseIndex === 1 ? parentRole : 'ROOT',
          ph.phaseIndex === 1 ? parentWaveLabel : '',
          candles,
          {
            skipUnifiedDetection: true,
            skipSequenceValidation: true,
            strictBahari1618: options?.strictBahari1618
          }
        );
        phaseSummaries.push(phSummary);

        for (const r of phSummary.rules) {
          const isPrimaryMainRule =
            ph.role === 'MOTIVE' &&
            [
              'CARDINAL_RULE_1',
              'CARDINAL_RULE_1_W4_W3',
              'CARDINAL_RULE_2',
              'CARDINAL_RULE_3',
              'CB_WAVE5_COVERS_W4',
              'BAHARI_W3_MIN_1618',
              'BAHARI_CHANNELING_S12_13'
            ].includes(r.ruleId);
          mergedRules.push({
            ...r,
            ruleId: isPrimaryMainRule ? r.ruleId : `PHASE${ph.phaseIndex}_${r.ruleId}`,
            nameFa: `[فاز ${ph.phaseIndex}: ${ph.subwaveSignature}] ${r.nameFa}`,
            messageFa: r.messageFa
          });
        }
      }

      // Session 19 §2.8: In a full 8-wave cycle (5-wave Motive + 3-wave Corrective A-B-C), Wave C covers 100% of Wave B and reaches >= 92% of Wave 5
      for (let i = 0; i < detectedPhases.length - 1; i++) {
        const mPh = detectedPhases[i];
        const cPh = detectedPhases[i + 1];
        if (
          mPh.role === 'MOTIVE' &&
          cPh.role === 'CORRECTIVE' &&
          mPh.endVertexIndex - mPh.startVertexIndex >= 5 &&
          cPh.endVertexIndex - cPh.startVertexIndex >= 3
        ) {
          const v4 = vertices[mPh.endVertexIndex - 1];
          const v5 = vertices[mPh.endVertexIndex];
          const vA = vertices[cPh.startVertexIndex + 1];
          const vB = vertices[cPh.startVertexIndex + 2];
          const vC = vertices[cPh.startVertexIndex + 3];
          if (v4 && v5 && vA && vB && vC) {
            const lenW5 = Math.abs(v5.price - v4.price);
            const lenWC = Math.abs(vC.price - vB.price);
            const corrIsDown = cPh.direction === 'BEARISH';
            const cCoversB = corrIsDown ? vC.price <= vA.price + 1e-6 : vC.price >= vA.price - 1e-6;
            const cToW5Pct = lenW5 > 0 ? (lenWC / lenW5) * 100 : 0;
            const meets92 = cCoversB && cToW5Pct >= 92 - 0.1;
            mergedRules.push({
              ruleId: 'WAVE_C_MIN_92_OF_W5',
              name: 'Session 19 §2.8: Wave C Covers 100% B & Reaches >= 92% Wave 5',
              nameFa: 'قاعده جلسه ۱۹ (۲-۸): پوشش ۱۰۰٪ موج B و رسیدن موج C به حداقل ۹۲٪ موج ۵',
              type: 'SOFT',
              passed: meets92,
              score: meets92 ? 100 : cCoversB ? 94 : 60,
              conceptId: 'C22',
              messageFa: !cCoversB
                ? `موج C هنوز ۱۰۰٪ موج B را پوشش نداده است (نسبت فعلی به موج ۵ برابر ${cToW5Pct.toFixed(1)}٪).`
                : meets92
                ? `موج C ضمن پوشش کامل موج B به ${cToW5Pct.toFixed(1)}٪ طول موج ۵ (≥ ۹۲٪ استاندارد جلسه ۱۹ الیوت پیشرفته) رسیده است.`
                : `موج C موج B را پوشش داده اما طول آن برابر ${cToW5Pct.toFixed(1)}٪ (< ۹۲٪) موج ۵ است؛ احتمال ادامه یا اصلاح ترکیبی موج C وجود دارد.`
            });
          }
        }
      }

      // Boundary handoff rule between sequential phases
      const handoffOk = detectedPhases.every((ph, idx) => {
        if (idx === 0) return true;
        const prev = detectedPhases[idx - 1];
        const anchor = vertices[ph.startVertexIndex];
        const prevStart = vertices[prev.startVertexIndex];
        return Boolean(anchor && prevStart && ph.startVertexIndex === prev.endVertexIndex);
      });
      mergedRules.push({
        ruleId: 'SEQUENTIAL_PHASE_TRANSITION',
        name: 'Sequential Multi-Phase Wave Transition',
        nameFa: 'پیوستگی و تغییر فاز در توالی موج‌های متوالی (پیشرو و اصلاحی)',
        type: 'STRUCTURE',
        passed: handoffOk,
        score: handoffOk ? 100 : 40,
        conceptId: 'C17',
        messageFa: handoffOk
          ? `توالی ${detectedPhases.length} فازی بدون گسست پیوتی برقرار است: ${detectedPhases.map(p => `${p.labelFa} [${p.subwaveSignature}]`).join(' ← ')}.`
          : 'گسست یا عدم تراز در نقطه تبدیل فاز بین امواج متوالی وجود دارد.'
      });

      const hardRules = mergedRules.filter(r => r.type === 'HARD');
      const allHardPassed = hardRules.every(r => r.passed);
      const softRules = mergedRules.filter(r => r.type !== 'HARD');
      const softAvg =
        softRules.length > 0
          ? Math.round(softRules.reduce((acc, r) => acc + r.score, 0) / softRules.length)
          : 85;
      const validityScore = allHardPassed ? Math.max(74, softAvg) : 25;
      const idealnessScore = allHardPassed ? softAvg : 15;
      const confidenceScore = Math.round(validityScore * 0.6 + idealnessScore * 0.4);
      const lastSummary = phaseSummaries[phaseSummaries.length - 1];
      const firstSummary = phaseSummaries[0];
      const lastPhase = detectedPhases[detectedPhases.length - 1];
      const activeAnchorPrice =
        vertices[lastPhase.startVertexIndex]?.price ?? vertices[0].price;

      const unifiedDetection =
        !options?.skipUnifiedDetection && vertices.length >= 3
          ? this.detectUnifiedPatternsAndCorrectiveWaves(
              vertices,
              direction,
              parentRole,
              parentWaveLabel,
              candles,
              pattern,
              allHardPassed
            )
          : undefined;

      const wave5TerminalDetected = phaseSummaries.some(s => Boolean(s.wave5TerminalDetected));
      const wave5TerminalWarning = phaseSummaries.some(s => Boolean(s.wave5TerminalWarning));
      const wave5TerminalSignalStrength =
        phaseSummaries.find(s => s.wave5TerminalSignalStrength && s.wave5TerminalSignalStrength !== 'NONE')
          ?.wave5TerminalSignalStrength;

      return {
        patternType: pattern,
        direction: lastPhase.direction,
        isValid: allHardPassed,
        validityScore,
        idealnessScore,
        confidenceScore,
        rules: mergedRules,
        targets: lastSummary?.targets ?? [],
        invalidationPrice: activeAnchorPrice,
        detectedExtension: phaseSummaries.find(s => s.detectedExtension)?.detectedExtension,
        wave1ExtensionProbable: firstSummary?.wave1ExtensionProbable,
        wave4ComplexCorrectionProbable: firstSummary?.wave4ComplexCorrectionProbable,
        wave5TruncationOrTerminalHint: firstSummary?.wave5TruncationOrTerminalHint,
        wave5TerminalWarning,
        wave5TerminalDetected,
        wave5TerminalSignalStrength,
        nonIdealPatternFlag: phaseSummaries.find(s => s.nonIdealPatternFlag)?.nonIdealPatternFlag,
        flatPatternFlag: phaseSummaries.find(s => s.flatPatternFlag)?.flatPatternFlag,
        marketTerminalFlag: lastSummary?.marketTerminalFlag ?? phaseSummaries.find(s => s.marketTerminalFlag)?.marketTerminalFlag,
        triangleReport: phaseSummaries.find(s => s.triangleReport)?.triangleReport,
        unifiedDetection,
        mislabelingStatus: allHardPassed ? 'CLEAN' : 'MISLABELING',
        mislabelingReasonFa: allHardPassed
          ? `ساختار چندفازی (${detectedPhases.map(p => p.subwaveSignature).join(' → ')}) قوانین هر فاز را رعایت کرده است.`
          : 'در یکی از فازهای متوالی قانون سخت‌گیرانه الیوت نقض شده است.'
      };
    }

    // Check Parent-Child Fractal Consistency (C04 / P07) including subwave labels
    if (parentRole !== 'ROOT') {
      const consistency = FractalEngine.checkConsistency(parentRole, parentWaveLabel, pattern, vertices);
      rules.push({
        ruleId: 'FRACTAL_CONSISTENCY',
        name: 'Parent-Child Fractal Consistency',
        nameFa: 'هم‌خوانی فرکتالی با موج مادر',
        type: 'HARD',
        passed: consistency.isConsistent,
        score: consistency.isConsistent ? 100 : 0,
        conceptId: 'C04',
        messageFa: consistency.isConsistent
          ? `ساختار انتخابی با نقش ${parentRole === 'MOTIVE' ? 'اصلی (۵ موجی)' : 'اصلاحی (۳ موجی)'} موج مادر «${parentWaveLabel}» سازگار است.`
          : consistency.warningFa || 'عدم هم‌خوانی با موج مادر.'
      });
    }

    // Check Minimum 3-Candle Qualification per leg (directional, ignoring Dojis) + Shadow Exception under Trend Pressure (C11 / Session 2.6 & 5.1)
    const shortLegs: string[] = [];
    const shadowQualifiedLegs: string[] = [];
    const atrSeries = candles && candles.length > 0 ? PivotDetector.calculateATR(candles, 14) : [];
    const isBull = direction === 'BULLISH';

    for (let i = 1; i < vertices.length; i++) {
      const span = Math.abs(vertices[i].candleIndex - vertices[i - 1].candleIndex);
      const legIsUp = vertices[i].price >= vertices[i - 1].price;
      let netDirectional = span;

      if (candles && candles.length >= 3) {
        const sIdx = Math.max(0, Math.min(candles.length - 1, Math.min(vertices[i - 1].candleIndex, vertices[i].candleIndex)));
        const eIdx = Math.max(0, Math.min(candles.length - 1, Math.max(vertices[i - 1].candleIndex, vertices[i].candleIndex)));
        let sameDir = 0;
        let oppDir = 0;
        for (let k = sIdx; k <= eIdx; k++) {
          const c = candles[k];
          const body = Math.abs(c.close - c.open);
          const fullRange = Math.max(0.0001, c.high - c.low);
          const isDoji = body <= fullRange * 0.08;
          if (isDoji) continue;
          if (legIsUp) {
            if (c.close > c.open) sameDir++;
            else oppDir++;
          } else {
            if (c.close < c.open) sameDir++;
            else oppDir++;
          }
        }
        netDirectional = Math.max(sameDir, span >= 3 ? sameDir - Math.floor(oppDir * 0.5) : sameDir);
      }

      if (span < 3 || (candles && candles.length >= 3 && netDirectional < 2 && span < 4)) {
        let hasShadowPressureException = false;
        let shadowMissingTrendBeforeAfter = false;
        if (candles && candles.length >= 10) {
          const sIdx = Math.max(0, Math.min(candles.length - 1, Math.min(vertices[i - 1].candleIndex, vertices[i].candleIndex)));
          const eIdx = Math.max(0, Math.min(candles.length - 1, Math.max(vertices[i - 1].candleIndex, vertices[i].candleIndex)));
          const smaStart = Math.max(0, eIdx - 13);
          let smaSum = 0;
          for (let k = smaStart; k <= eIdx; k++) smaSum += candles[k].close;
          const sma = smaSum / Math.max(1, eIdx - smaStart + 1);
          const curAtr = atrSeries[eIdx] || Math.max(0.01, candles[eIdx].high - candles[eIdx].low);
          const maDistAtr = Math.abs(candles[eIdx].close - sma) / Math.max(0.0001, curAtr);

          const legInMacroTrend = isBull ? legIsUp : !legIsUp;
          let hasExtremeWick = false;
          for (let k = sIdx; k <= eIdx; k++) {
            const c = candles[k];
            const fullRange = Math.max(0.0001, c.high - c.low);
            const body = Math.max(0.0001, Math.abs(c.close - c.open));
            const upperWick = c.high - Math.max(c.close, c.open);
            const lowerWick = Math.min(c.close, c.open) - c.low;
            const wickInTrendDir = legIsUp
              ? upperWick > body * 1.6 || (body <= fullRange * 0.12 && upperWick >= fullRange * 0.55)
              : lowerWick > body * 1.6 || (body <= fullRange * 0.12 && lowerWick >= fullRange * 0.55);
            if (wickInTrendDir) {
              hasExtremeWick = true;
              break;
            }
          }

          // Check visible trend strength BOTH BEFORE and AFTER the shadow/wick leg in the same direction
          const beforeStart = Math.max(0, sIdx - 4);
          const beforeEnd = sIdx - 1;
          let beforeStrong = false;
          if (beforeEnd >= beforeStart) {
            let beforeMove = 0;
            let beforeDirBars = 0;
            for (let k = beforeStart; k <= beforeEnd; k++) {
              const c = candles[k];
              const sameDirBar = legIsUp ? c.close > c.open : c.close < c.open;
              const barBody = Math.abs(c.close - c.open);
              const barRange = Math.max(0.0001, c.high - c.low);
              if (sameDirBar) {
                beforeMove += barBody;
                if (barBody >= curAtr * 0.45 && barBody >= barRange * 0.45) beforeDirBars++;
              }
            }
            beforeStrong = beforeDirBars >= 2 && beforeMove >= curAtr * 1.4;
          }

          const afterStart = eIdx + 1;
          const afterEnd = Math.min(candles.length - 1, eIdx + 4);
          let afterStrong = false;
          if (afterEnd >= afterStart) {
            let afterMove = 0;
            let afterDirBars = 0;
            for (let k = afterStart; k <= afterEnd; k++) {
              const c = candles[k];
              const sameDirBar = legIsUp ? c.close > c.open : c.close < c.open;
              const barBody = Math.abs(c.close - c.open);
              const barRange = Math.max(0.0001, c.high - c.low);
              if (sameDirBar) {
                afterMove += barBody;
                if (barBody >= curAtr * 0.45 && barBody >= barRange * 0.45) afterDirBars++;
              }
            }
            afterStrong = afterDirBars >= 2 && afterMove >= curAtr * 1.4;
          }

          if (legInMacroTrend && maDistAtr >= 1.15 && hasExtremeWick && beforeStrong && afterStrong) {
            hasShadowPressureException = true;
          } else if (hasExtremeWick && (!legInMacroTrend || (maDistAtr >= 1.15 && (!beforeStrong || !afterStrong)))) {
            shadowMissingTrendBeforeAfter = true;
          }
        }

        if (hasShadowPressureException) {
          shadowQualifiedLegs.push(`${vertices[i - 1].label}→${vertices[i].label} (${span} کندل + شدو با فشار روند قبل و بعد)`);
        } else if (shadowMissingTrendBeforeAfter) {
          shortLegs.push(`${vertices[i - 1].label}→${vertices[i].label} (${span} کندل — شدو بدون قدرت روند قبل/بعد)`);
        } else {
          shortLegs.push(
            `${vertices[i - 1].label}→${vertices[i].label} (${span} کندل${span <= 2 ? ' — احتمال ریزموج درونی' : ''})`
          );
        }
      }
    }
    rules.push({
      ruleId: 'MIN_3_CANDLES',
      name: 'Minimum 3-Candle Rule (Guideline) & Shadow Exception (C11)',
      nameFa: 'قاعده حداقل ۳ کندل جهتی (قاعده، نه قانون) و استثنای شدو (C11)',
      type: 'SOFT',
      passed: shortLegs.length === 0,
      score: shortLegs.length === 0 ? (shadowQualifiedLegs.length > 0 ? 88 : 100) : 60,
      conceptId: 'C11',
      messageFa:
        shortLegs.length === 0
          ? shadowQualifiedLegs.length > 0
            ? `استثنای شدو در فشار روند شدید تایید شد (قدرت روند قبل و بعد مشهود است): ${shadowQualifiedLegs.join('، ')}.`
            : 'تمامی امواج حداقل ۳ کندل هم‌جهت دارند (دوجی‌ها لحاظ نشده‌اند).'
          : `قاعده (نه قانون) حداقل ۳ کندل در این امواج رعایت نشده (حرکت ۱–۲ کندلی ممکن است تنها یک ریزموج درونی باشد، نه حرکت مستقل): ${shortLegs.join('، ')}.`
    });

    // Wave Behavior Recognition: Single Unified Move (جهت غالب هر موج به‌عنوان یک حرکت واحد)
    if (candles && candles.length >= 12 && vertices.length >= 2) {
      const fragmentedLegs: string[] = [];
      for (let i = 1; i < vertices.length; i++) {
        const sIdx = Math.max(0, Math.min(candles.length - 1, Math.min(vertices[i - 1].candleIndex, vertices[i].candleIndex)));
        const eIdx = Math.max(0, Math.min(candles.length - 1, Math.max(vertices[i - 1].candleIndex, vertices[i].candleIndex)));
        const span = eIdx - sIdx;
        if (span < 10) continue;
        const legIsUp = vertices[i].price >= vertices[i - 1].price;
        let sameDir = 0;
        let oppDir = 0;
        for (let k = sIdx; k <= eIdx; k++) {
          const c = candles[k];
          if (Math.abs(c.close - c.open) <= Math.max(0.0001, c.high - c.low) * 0.08) continue;
          if ((legIsUp && c.close > c.open) || (!legIsUp && c.close < c.open)) sameDir++;
          else oppDir++;
        }
        const closeOpposesLeg = legIsUp
          ? candles[eIdx].close < candles[sIdx].close
          : candles[eIdx].close > candles[sIdx].close;
        if (oppDir > sameDir + 2 && closeOpposesLeg) {
          fragmentedLegs.push(`${vertices[i - 1].label}→${vertices[i].label}`);
        }
      }
      rules.push({
        ruleId: 'WAVE_BEHAVIOR_SINGLE_MOVE',
        name: 'Wave Behavior Recognition (Unified Single Move)',
        nameFa: 'حرکت‌شناسی امواج: تشخیص حرکت واحد با جهت غالب',
        type: 'SOFT',
        passed: fragmentedLegs.length === 0,
        score: fragmentedLegs.length === 0 ? 100 : 72,
        conceptId: 'C11',
        messageFa:
          fragmentedLegs.length === 0
            ? 'تمامی گام‌ها دارای جهت غالب هم‌راستا هستند و هر موج به‌درستی به‌عنوان یک حرکت واحد شمارش شده است (کندل‌های خلاف‌جهت میانی شمارش را تکه‌تکه نکرده‌اند).'
            : `هشدار حرکت‌شناسی: در گام ${fragmentedLegs.join('، ')} کندل‌های خلاف‌جهت بیشتر از هم‌جهت است؛ بررسی کنید آیا یک حرکت چندتکه شمرده شده یا بالعکس.`
      });
    }

    // Check Degree Consistency across sibling waves of same role (C13 / Session 2.6)
    if (vertices.length >= 4) {
      const legSpans: number[] = [];
      const legPrices: number[] = [];
      for (let i = 1; i < vertices.length; i++) {
        legSpans.push(Math.max(1, Math.abs(vertices[i].candleIndex - vertices[i - 1].candleIndex)));
        legPrices.push(Math.max(0.0001, Math.abs(vertices[i].price - vertices[i - 1].price)));
      }
      const oddSpans = legSpans.filter((_, idx) => idx % 2 === 0);
      const evenSpans = legSpans.filter((_, idx) => idx % 2 === 1);
      const oddPrices = legPrices.filter((_, idx) => idx % 2 === 0);
      const evenPrices = legPrices.filter((_, idx) => idx % 2 === 1);

      const oddSpanRatio = oddSpans.length >= 2 ? Math.max(...oddSpans) / Math.max(1, Math.min(...oddSpans)) : 1;
      const evenSpanRatio = evenSpans.length >= 2 ? Math.max(...evenSpans) / Math.max(1, Math.min(...evenSpans)) : 1;
      const worstSpanRatio = Math.max(oddSpanRatio, evenSpanRatio);

      const evenPriceRatio = evenPrices.length >= 2 ? Math.max(...evenPrices) / Math.max(0.0001, Math.min(...evenPrices)) : 1;
      const oddPriceRatio = oddPrices.length >= 2 ? Math.max(...oddPrices) / Math.max(0.0001, Math.min(...oddPrices)) : 1;
      const extremeCandleMismatch =
        evenSpans.length >= 2 && Math.min(...evenSpans) <= 2 && Math.max(...evenSpans) >= 15;
      const extremeSizeMismatch = evenPriceRatio > 8.5 || oddPriceRatio > 12;
      const degreeConsistent = worstSpanRatio <= 6.5 && !extremeCandleMismatch && !extremeSizeMismatch;

      rules.push({
        ruleId: 'DEGREE_CONSISTENCY',
        name: 'Sibling Degree Time & Size Consistency (C13)',
        nameFa: 'هم‌خوانی درجات (قاعده، نه قانون): تشابه اندازه و ساختار امواج هم‌درجه',
        type: 'SOFT',
        passed: degreeConsistent,
        score: degreeConsistent ? (worstSpanRatio <= 3.5 ? 100 : 82) : 45,
        conceptId: 'C13',
        messageFa: degreeConsistent
          ? `اندازه و زمان امواج هم‌درجه متناسب و قابل قبول است (نسبت زمانی ${worstSpanRatio.toFixed(1)}x — موج ۴ می‌تواند پیچیده‌تر از ۲ باشد).`
          : extremeCandleMismatch
          ? `عدم هم‌خوانی شدید درجات: اختلاف کندلی امواج اصلاحی (${Math.min(...evenSpans)} در برابر ${Math.max(...evenSpans)} کندل) بیش از حد مجاز است؛ احتمالاً یکی از این‌ها ریزموج است.`
          : `عدم هم‌خوانی درجات: اختلاف اندازه یا زمان (${worstSpanRatio.toFixed(1)}x) بیانگر اختلاط دو درجه متفاوت است.`
      });
    }

    const p0 = vertices[0]?.price ?? 0;
    const p1 = vertices[1]?.price ?? 0;
    const p2 = vertices[2]?.price ?? 0;
    const p3 = vertices[3]?.price ?? 0;
    const p4 = vertices[4]?.price ?? 0;
    const p5 = vertices[5]?.price ?? 0;

    // Lengths
    const len1 = isBull ? p1 - p0 : p0 - p1;
    const retrace2 = isBull ? p1 - p2 : p2 - p1;
    const len3 = isBull ? p3 - p2 : p2 - p3;
    const retrace4 = isBull ? p3 - p4 : p4 - p3;
    const len5 = isBull ? p5 - p4 : p4 - p5;

    const isCorrectivePattern = [
      'ZIGZAG',
      'FLAT_REGULAR',
      'FLAT_EXPANDED',
      'FLAT_RUNNING',
      'TRIANGLE_CONVERGING',
      'TRIANGLE_EXPANDING',
      'COMPLEX_COMBINATION'
    ].includes(pattern);

    let detectedW5TerminalInIdeal = false;
    let w5TermSignalStrength: 'STRONG_SELL' | 'STRONG_BUY' | 'WEAK' | 'NONE' = 'NONE';

    if (isCorrectivePattern) {
      if (vertices.length >= 2 && len1 <= 0) {
        rules.push({
          ruleId: 'CORRECTIVE_WAVE_A_DIRECTION',
          name: 'Corrective Wave A Initial Direction Integrity',
          nameFa: 'هم‌جهت بودن گام اول اصلاح (موج A) با جهت ساختار اصلاحی',
          type: 'HARD',
          passed: false,
          score: 0,
          conceptId: 'C22',
          messageFa: `موج اول اصلاح (${vertices[0].label}→${vertices[1].label}) برخلاف جهت ${isBull ? 'صعودی' : 'نزولی'} الگو حرکت کرده است.`
        });
      }
      // Corrective pattern validations (C22, C23, C24, C26)
      if (pattern === 'ZIGZAG' && vertices.length >= 3 && len1 > 0) {
        const zzB = evaluateZigzagWaveB(len1, retrace2);
        const bRatio = zzB.ratio;
        rules.push({
          ruleId: 'ZIGZAG_B_RETRACE',
          name: 'Zigzag Wave B < 100% Wave A',
          nameFa: 'موج B در زیگزاگ باید کمتر از ۱۰۰٪ موج A اصلاح کند',
          type: 'HARD',
          passed: zzB.passed,
          score: zzB.passed ? 100 : 0,
          conceptId: 'C22',
          messageFa: `اصلاح موج B برابر ${(bRatio * 100).toFixed(1)}٪ موج A است.`,
          canBeSolvedByAlternate: !zzB.passed ? 'FLAT_EXPANDED' : undefined
        });

        if (vertices.length >= 4) {
          const cCoversB = isBull ? p3 >= p1 - 1e-6 : p3 <= p1 + 1e-6;
          rules.push({
            ruleId: 'ZIGZAG_C_COVERS_B',
            name: 'Zigzag Wave C Covers Wave B',
            nameFa: 'موج C در زیگزاگ باید ۱۰۰٪ موج B را پوشش دهد',
            type: 'HARD',
            passed: cCoversB,
            score: cCoversB ? 100 : 0,
            conceptId: 'C22',
            messageFa: cCoversB
              ? 'موج C از انتهای موج A عبور کرده و موج B را کاملاً پوشش داده است.'
              : 'موج C هنوز از انتهای موج A عبور نکرده (زیگزاگ ناقص یا فلت ناقص C محتمل است).'
          });
          const bPctOfA = len1 > 0 ? (retrace2 / len1) * 100 : 0;
          rules.push({
            ruleId: 'IDEAL_CORRECTIVE_COVERAGE',
            name: 'Ideal Corrective Wave B 100% Coverage Feature (2.9)',
            nameFa: 'ویژگی ایده‌آل (نه قانون): پوشش ۱۰۰٪ موج B توسط موج C',
            type: 'SOFT',
            passed: cCoversB && bPctOfA <= 100.1,
            score: cCoversB && bPctOfA <= 100.1 ? 100 : 75,
            conceptId: 'C22',
            messageFa: !cCoversB
              ? 'ویژگی ایده‌آل برقرار نیست: موج B به‌طور کامل توسط موج C پوشش داده نشده (حالت غیرایده‌آل / فلت ناقص C محتمل است).'
              : bPctOfA > 100.1
              ? 'ویژگی ایده‌آل نقض شده (فلت نامنظم): موج B بیش از ۱۰۰٪ موج A اصلاح کرده است.'
              : 'موج اصلاحی B به‌طور کامل توسط موج C پوشش داده شده (ویژگی ایده‌آل برقرار است).'
          });
          const cLen = Math.abs(p3 - p2);
          const cProjPctOfA = len1 > 0 ? (cLen / len1) * 100 : 0;
          const zzSubtype =
            cProjPctOfA < 61.8 - 1e-4
              ? 'INVALID_PROBABLE_FLAT'
              : cProjPctOfA < 100 - 1e-4
              ? 'TRUNCATED'
              : cProjPctOfA <= 161.8 + 1e-4
              ? 'NORMAL'
              : 'EXTENDED';
          rules.push({
            ruleId: 'ZIGZAG_C_PROJECTION_TYPE',
            name: 'Zigzag Naming by Wave C Projection (Session 10.2.8)',
            nameFa: 'نام‌گذاری زیگزاگ بر اساس فیبوناچی پروجکشن موج C به A',
            type: zzSubtype === 'INVALID_PROBABLE_FLAT' ? 'HARD' : 'STRUCTURE',
            passed: zzSubtype !== 'INVALID_PROBABLE_FLAT',
            score: zzSubtype === 'INVALID_PROBABLE_FLAT' ? 0 : zzSubtype === 'TRUNCATED' ? 82 : 100,
            conceptId: 'C22',
            messageFa:
              zzSubtype === 'INVALID_PROBABLE_FLAT'
                ? `پروجکشن موج C برابر ${cProjPctOfA.toFixed(1)}٪ (< ۶۱.۸٪ موج A) است — زیگزاگ نامعتبر (احتمالاً فلت).`
                : zzSubtype === 'TRUNCATED'
                ? `زیگزاگ کوتاه‌شده (Truncated): موج C برابر ${cProjPctOfA.toFixed(1)}٪ موج A (بین ۶۱.۸٪ تا ۱۰۰٪).`
                : zzSubtype === 'NORMAL'
                ? `زیگزاگ معمولی (Normal): موج C برابر ${cProjPctOfA.toFixed(1)}٪ موج A (بین ۱۰۰٪ تا ۱۶۱.۸٪).`
                : `زیگزاگ کشیده (Extended): موج C برابر ${cProjPctOfA.toFixed(1)}٪ (> ۱۶۱.۸٪ موج A).`,
            canBeSolvedByAlternate: zzSubtype === 'INVALID_PROBABLE_FLAT' ? 'FLAT_REGULAR' : undefined
          });

          // Bahari Fibonacci Ratio Scoring for Zigzag (B in 38.2%-61.8% A; C near 61.8% / 100% / 161.8% A)
          const bRatioFib = len1 > 0 ? retrace2 / len1 : 0;
          const cRatioFib = len1 > 0 ? cLen / len1 : 0;
          const bFibScore =
            bRatioFib >= 0.382 && bRatioFib <= 0.618
              ? 100
              : bRatioFib >= 0.236 && bRatioFib <= 0.786
              ? 86
              : bRatioFib > 0 && bRatioFib < 1.0
              ? 68
              : 0;
          const zzFibTargets = [0.618, 1.0, 1.272, 1.618, 2.618];
          const minCFibDist = Math.min(...zzFibTargets.map(t => Math.abs(cRatioFib - t)));
          const cFibScore =
            cRatioFib < 0.618 - 1e-4
              ? 38
              : minCFibDist <= 0.12
              ? 100
              : minCFibDist <= 0.24
              ? 88
              : 72;
          const zzFibCombined = Math.round(bFibScore * 0.5 + cFibScore * 0.5);
          rules.push({
            ruleId: 'FIB_ZIGZAG_BC_RATIO',
            name: 'Advanced Elliott Zigzag Fibonacci Proportions (B Retrace & C/A Extension)',
            nameFa: 'تناسب فیبوناچی زیگزاگ استاندارد (اصلاح B و پروجکشن C نسبت به A)',
            type: 'FIBONACCI',
            passed: bRatioFib < 1.0 && cRatioFib >= 0.618 && zzFibCombined >= 70,
            score: zzFibCombined,
            conceptId: 'C22',
            messageFa: `اصلاح موج B برابر ${(bRatioFib * 100).toFixed(1)}٪ موج A (ناحیه طلایی الیوت: ۳۸.۲–۶۱.۸٪) و نسبت موج C به A برابر ${(cRatioFib * 100).toFixed(1)}٪ (تارگت‌های ۶۱.۸ / ۱۰۰ / ۱۶۱.۸٪) است.`
          });

          // Session 10 §2.12: AB=CD Harmonic Symmetry Subset inside Zigzag (Exact <= 0.5%, Approximate <= 5%)
          const abcdDiffRatio = len1 > 0 ? Math.abs(cLen - len1) / len1 : 1;
          const abcdKind =
            abcdDiffRatio <= 0.005 ? 'EXACT_ABCD' : abcdDiffRatio <= 0.05 + 1e-6 ? 'APPROX_ABCD' : 'NON_ABCD';
          rules.push({
            ruleId: 'ZIGZAG_ABCD_SYMMETRY',
            name: 'Zigzag AB=CD Symmetry Detection (Session 10 §2.12)',
            nameFa: 'بررسی تقارن هارمونیک AB=CD در زیگزاگ (جلسه ۱۰)',
            type: 'SOFT',
            passed: true,
            score: abcdKind === 'EXACT_ABCD' ? 100 : abcdKind === 'APPROX_ABCD' ? 98 : 96,
            conceptId: 'C22',
            details: abcdKind,
            messageFa:
              abcdKind === 'EXACT_ABCD'
                ? 'تقارن دقیق AB=CD شناسایی شد (طول موج C دقیقاً برابر موج A — زیرمجموعه ایده‌آل زیگزاگ).'
                : abcdKind === 'APPROX_ABCD'
                ? `تقارن تقریبی AB=CD شناسایی شد (اختلاف طول C و A برابر ${(abcdDiffRatio * 100).toFixed(1)}٪ ≤ ۵٪).`
                : `زیگزاگ بدون تقارن AB=CD (نسبت C/A برابر ${(cRatioFib * 100).toFixed(1)}٪، اختلاف بیش از ۵٪).`
          });
        }
      } else if (
        (pattern === 'FLAT_REGULAR' || pattern === 'FLAT_EXPANDED' || pattern === 'FLAT_RUNNING') &&
        vertices.length >= 3 &&
        len1 > 0
      ) {
        const flatB = evaluateFlatWaveB(len1, retrace2);
        const bRatio = flatB.ratio;
        const flatBValid = flatB.passed;
        rules.push({
          ruleId: 'FLAT_B_MIN',
          name: 'Flat Wave B >= 61.8% Wave A',
          nameFa: 'شرط فلت: اصلاح موج B باید بیش از ۶۱.۸٪ موج A باشد',
          type: 'HARD',
          passed: flatBValid,
          score: flatBValid ? 100 : 0,
          conceptId: 'C23',
          messageFa: flatBValid
            ? `اصلاح موج B برابر ${(bRatio * 100).toFixed(1)}٪ (>۶۱.۸٪) و با الگوی فلت سازگار است.`
            : `اصلاح موج B برابر ${(bRatio * 100).toFixed(1)}٪ (<۶۱.۸٪) است؛ الگو به زیگزاگ نزدیک‌تر است.`,
          canBeSolvedByAlternate: flatBValid ? undefined : 'ZIGZAG'
        });
        if (vertices.length >= 4 && retrace2 > 0) {
          const bPct = bRatio * 100;
          const lenC = isBull ? p3 - p2 : p2 - p3;
          const cPctOfB = (Math.max(0, lenC) / retrace2) * 100;
          const cCoversB = isBull ? p3 >= p1 - 1e-6 : p3 <= p1 + 1e-6;

          // Complete Session 12 §2.7–2.11 & Session 13 §2.3–2.13 8-Subtype Classification
          let flatSubtypeCode:
            | 'REGULAR'
            | 'B_DEFICIENT'
            | 'C_DEFICIENT'
            | 'DOUBLE_DEFICIENT'
            | 'IRREGULAR'
            | 'IRREGULAR_DEFICIENT'
            | 'IRREGULAR_EXTENDED'
            | 'RUNNING'
            | 'INVALID' = 'INVALID';
          let flatSubtypeFa = 'خارج از بازه استاندارد فلت';
          let flatSubtypeScore = 52;

          if (bPct > 100.1) {
            if (cPctOfB < 61.8 - 1e-4) {
              flatSubtypeCode = 'RUNNING';
              flatSubtypeFa = 'فلت جاری/رانینگ (منسوخ و پرریسک — جلسه ۱۳)';
              flatSubtypeScore = 92;
            } else if (bPct > 138.2 + 1e-4 && cPctOfB >= 100 - 0.5) {
              flatSubtypeCode = 'IRREGULAR_EXTENDED';
              flatSubtypeFa = 'فلت نامنظم کشیده (B > ۱۳۸.۲٪ و C ≥ ۱۰۰٪ B)';
              flatSubtypeScore = 90;
            } else if (cPctOfB >= 80.5) {
              flatSubtypeCode = 'IRREGULAR';
              flatSubtypeFa = 'فلت نامنظم متعارف (B در ۱۰۰–۱۳۸.۲٪ و C ≥ ۸۱٪ B)';
              flatSubtypeScore = 100;
            } else {
              flatSubtypeCode = 'IRREGULAR_DEFICIENT';
              flatSubtypeFa = 'فلت نامنظم ناقص (B > ۱۰۰٪ و C بین ۶۱.۸–۸۱٪ B)';
              flatSubtypeScore = 84;
            }
          } else if (bPct >= 61.8 - 0.1) {
            if (bPct >= 80.5 && cPctOfB >= 80.5) {
              flatSubtypeCode = 'REGULAR';
              flatSubtypeFa = 'فلت متعارف ایده‌آل (B و C در بازه ۸۱–۱۰۰٪)';
              flatSubtypeScore = 100;
            } else if (bPct < 80.5 && cPctOfB >= 80.5) {
              flatSubtypeCode = 'B_DEFICIENT';
              flatSubtypeFa = 'فلت B ناقص (B بین ۶۱.۸–۸۱٪ A و C در ۸۱–۱۰۰٪ B)';
              flatSubtypeScore = 88;
            } else if (bPct >= 80.5 && cPctOfB >= 61.8 - 0.1) {
              flatSubtypeCode = 'C_DEFICIENT';
              flatSubtypeFa = 'فلت C ناقص (B در ۸۱–۱۰۰٪ A و C بین ۶۱.۸–۸۱٪ B)';
              flatSubtypeScore = 88;
            } else if (cPctOfB >= 61.8 - 0.1) {
              flatSubtypeCode = 'DOUBLE_DEFICIENT';
              flatSubtypeFa = 'فلت ناقص دوگانه (B و C هر دو ۶۱.۸–۸۱٪ — ریسک بالا در جلسه ۱۳)';
              flatSubtypeScore = 74;
            }
          }

          const subtypeMatch =
            pattern === 'FLAT_REGULAR'
              ? ['REGULAR', 'B_DEFICIENT', 'C_DEFICIENT', 'DOUBLE_DEFICIENT'].includes(flatSubtypeCode)
              : pattern === 'FLAT_EXPANDED'
              ? ['IRREGULAR', 'IRREGULAR_DEFICIENT', 'IRREGULAR_EXTENDED'].includes(flatSubtypeCode)
              : flatSubtypeCode === 'RUNNING';

          rules.push({
            ruleId: 'FLAT_VARIANT_FIT',
            name: 'Flat 8-Subtype Proportion Fit (Sessions 12 & 13)',
            nameFa: 'تطبیق ۸ زیرنوع فلت (متعارف / ناقص B، C، دوگانه / نامنظم / رانینگ)',
            type: 'STRUCTURE',
            passed: subtypeMatch,
            score: subtypeMatch ? flatSubtypeScore : 52,
            conceptId: 'C23',
            details: flatSubtypeCode,
            messageFa:
              pattern === 'FLAT_RUNNING'
                ? subtypeMatch
                  ? `فلت رانینگ (B=${bPct.toFixed(1)}٪ > ۱۰۰٪ و C=${cPctOfB.toFixed(1)}٪ < ۶۱.۸٪)؛ هشدار جلسه ۱۳: این نوع منسوخ و پرریسک است.`
                  : `نسبت‌های فعلی (B=${bPct.toFixed(1)}٪، C=${cPctOfB.toFixed(1)}٪) با فلت رانینگ مطابقت ندارد.`
                : subtypeMatch
                ? `زیرنوع شناسایی‌شده: ${flatSubtypeFa} (B=${bPct.toFixed(1)}٪ A و C=${cPctOfB.toFixed(1)}٪ B).`
                : `نسبت B=${bPct.toFixed(1)}٪ و C=${cPctOfB.toFixed(1)}٪ (${flatSubtypeFa}) با الگوی ${
                    pattern === 'FLAT_EXPANDED' ? 'فلت گسترش‌یافته/نامنظم (B > ۱۰۰٪)' : 'فلت متعارف/ناقص (۶۱.۸–۱۰۰٪)'
                  } هماهنگ نیست.`,
            canBeSolvedByAlternate:
              !subtypeMatch && flatBValid
                ? bPct > 100.1
                  ? cPctOfB < 61.8
                    ? 'FLAT_RUNNING'
                    : 'FLAT_EXPANDED'
                  : 'FLAT_REGULAR'
                : undefined
          });
          rules.push({
            ruleId: 'IDEAL_CORRECTIVE_COVERAGE',
            name: 'Ideal Corrective Wave B Coverage Feature (2.9)',
            nameFa: 'ویژگی ایده‌آل (نه قانون): پوشش ۱۰۰٪ موج B در فلت',
            type: 'SOFT',
            passed: cCoversB && bPct <= 100.1,
            score: cCoversB && bPct <= 100.1 ? 100 : 75,
            conceptId: 'C23',
            messageFa: !cCoversB
              ? 'ویژگی ایده‌آل برقرار نیست (نه قانون): در حالت غیرایده‌آل (فلت ناقص C) ممکن است موج B به‌طور کامل پوشش داده نشود و شمارش همچنان معتبر می‌ماند.'
              : bPct > 100.1
              ? 'ویژگی ایده‌آل تغییر کرده (فلت نامنظم): موج B بیش از ۱۰۰٪ موج A اصلاح کرده اما ساختار معتبر است.'
              : 'موج B به‌طور کامل توسط موج C پوشش داده شده است.'
          });

          // Bahari Fibonacci Ratio Scoring for Regular / Expanded / Running Flat
          const cOfAPct = len1 > 0 ? (Math.max(0, lenC) / len1) * 100 : 0;
          let flatBFib = 45;
          let flatCFib = 55;
          if (pattern === 'FLAT_REGULAR') {
            flatBFib = bPct >= 88 && bPct <= 101 ? 100 : bPct >= 78.6 && bPct <= 105 ? 90 : flatBValid ? 72 : 25;
            flatCFib = cOfAPct >= 85 && cOfAPct <= 112 ? 100 : cOfAPct >= 61.8 && cOfAPct <= 127.2 ? 84 : 60;
          } else if (pattern === 'FLAT_EXPANDED') {
            flatBFib = bPct >= 115 && bPct <= 145 ? 100 : bPct > 100.1 && bPct <= 161.8 ? 88 : bPct > 161.8 ? 72 : 30;
            flatCFib = cPctOfB >= 100 || (cOfAPct >= 100 && cOfAPct <= 165) ? 100 : cPctOfB >= 78.6 ? 86 : 62;
          } else {
            flatBFib = bPct > 100.1 && bPct <= 145 ? 85 : bPct > 100.1 ? 72 : 25;
            flatCFib = cPctOfB < 61.8 ? 82 : 42;
          }
          const flatFibScore = Math.round(flatBFib * 0.5 + flatCFib * 0.5);
          rules.push({
            ruleId: 'FIB_FLAT_BC_RATIO',
            name: 'Advanced Elliott Flat Fibonacci Proportions (Wave B > 61.8% & C Extension)',
            nameFa: 'تناسب فیبوناچی فلت استاندارد (نسبت موج B و پروجکشن C)',
            type: 'FIBONACCI',
            passed: flatBValid && flatFibScore >= 72,
            score: flatFibScore,
            conceptId: 'C23',
            messageFa: `اصلاح موج B برابر ${bPct.toFixed(1)}٪ موج A (استاندارد > ۶۱.۸٪) و نسبت موج C برابر ${cOfAPct.toFixed(1)}٪ موج A (${cPctOfB.toFixed(1)}٪ موج B) است.`
          });
        }
        if (!flatBValid) {
          suggestedAlternative = 'ZIGZAG';
          alternativeReason = 'موج B کمتر از ۶۱.۸٪ موج A اصلاح کرده؛ بررسی به‌عنوان زیگزاگ پیشنهاد می‌شود.';
        }
      } else if (
        pattern === 'TRIANGLE_CONVERGING' ||
        pattern === 'TRIANGLE_EXPANDING'
      ) {
        // Triangle Position Rule: ONLY allowed in Corrective waves (2, 4, B) — NEVER in waves 1, 3, 5, A, C
        const cleanParentTri = normalizeLabelAscii(parentWaveLabel)
          .replace(/ریزموج|موج|SUBWAVE|WAVE/gi, '')
          .replace(/[()VW\s]/g, '');
        const tailTriToken = cleanParentTri.split('→').pop() || cleanParentTri;
        const invalidTriSlot =
          ['1', '3', '5', 'A', 'C'].includes(tailTriToken) ||
          (parentRole === 'MOTIVE' && !['2', '4', 'B'].includes(tailTriToken));
        if ((parentRole !== 'ROOT' || ['1', '3', '5', 'A', 'C'].includes(tailTriToken)) && tailTriToken) {
          rules.push({
            ruleId: 'TRIANGLE_POSITION',
            name: 'Triangle Allowed Only in Corrective Waves (2, 4, B)',
            nameFa: 'موقعیت مجاز مثلث (فقط در امواج اصلاحی ۲، ۴ یا B — خلاف روند)',
            type: 'HARD',
            passed: !invalidTriSlot,
            score: invalidTriSlot ? 0 : 100,
            conceptId: 'C24',
            messageFa: invalidTriSlot
              ? `خطا: الگوی مثلث در موج اصلی ${tailTriToken} مجاز نیست (فقط در امواج ۲، ۴ یا B رخ می‌دهد؛ در موج ۵ باید قطر پایانی باشد).`
              : `جایگاه مثلث در موج اصلاحی «${parentWaveLabel}» معتبر و خلاف جهت روند است.`,
            canBeSolvedByAlternate: invalidTriSlot
              ? tailTriToken === '5'
                ? 'ENDING_DIAGONAL'
                : 'IDEAL_CYCLE'
              : undefined
          });
        }

        if (vertices.length < 5) {
          rules.push({
            ruleId: 'TRIANGLE_MIN_LEGS',
            name: 'Triangle 5-Leg (A-B-C-D-E) Requirement',
            nameFa: 'حداقل اضلاع مثلث (A-B-C-D-E)',
            type: 'HARD',
            passed: false,
            score: 0,
            conceptId: 'C24',
            messageFa: `مثلث حداقل ۵ ضلع (۵ تا ۶ پیوت) دارد؛ اکنون ${vertices.length} پیوت ثبت شده است.`,
            canBeSolvedByAlternate: 'ZIGZAG'
          });
        } else {
          const legA = Math.abs(p1 - p0);
          const legC = Math.abs(p3 - p2);
          const upperA = Math.max(p1, p2);
          const upperC = Math.max(p3, p4);
          const lowerB = Math.min(p1, p2);
          const lowerD = Math.min(p3, p4);
          const triHeight = Math.max(0.01, upperA - lowerB);
          const upperFlat = Math.abs(upperC - upperA) / triHeight <= 0.08;
          const lowerFlat = Math.abs(lowerD - lowerB) / triHeight <= 0.08;
          const isMonotonicTrending = isBull
            ? p3 > p1 * 1.03 && p4 > p2 * 1.03 && (vertices.length < 6 || p5 > p3 * 1.01)
            : p3 < p1 * 0.97 && p4 < p2 * 0.97 && (vertices.length < 6 || p5 < p3 * 0.99);
          const isConvergingSides =
            !isMonotonicTrending &&
            ((upperC < upperA && !upperFlat && (lowerD > lowerB || lowerFlat)) ||
              (upperFlat && lowerD > lowerB && !lowerFlat) ||
              legC < legA);
          const isDivergingSides =
            !isMonotonicTrending &&
            ((upperC > upperA && !upperFlat && (lowerD < lowerB || lowerFlat)) ||
              (upperFlat && lowerD < lowerB && !lowerFlat) ||
              legC > legA);
          const ok = pattern === 'TRIANGLE_CONVERGING' ? isConvergingSides : isDivergingSides;
          rules.push({
            ruleId: 'TRIANGLE_GEOMETRY',
            name: 'Triangle Converging/Diverging Geometry',
            nameFa: 'هندسه خطوط همگرا/صعودی/نزولی/واگرا در مثلث (A-B-C-D-E)',
            type: 'STRUCTURE',
            passed: ok,
            score: ok ? 100 : isMonotonicTrending ? 20 : 40,
            conceptId: 'C24',
            messageFa: ok
              ? 'نسبت طول و شیب خطوط مثلث با هندسه انتخاب‌شده هم‌خوانی دارد.'
              : isMonotonicTrending
              ? 'ساختار دارای روند پله‌ای هم‌جهت (Impulse/Diagonal) است و هندسه مثلث جانبی/اصلاحی را ندارد.'
              : 'هندسه موج‌های مثلث با نوع همگرا/واگرا مطابقت ندارد.'
          });

          const triValidator = this.TrianglePatternValidator(
            pattern,
            vertices,
            direction,
            parentRole,
            parentWaveLabel,
            candles || [],
            options?.triangleOptions
          );
          triangleReport = triValidator.report;
          rules.push(...triValidator.rules);

          const hasOverrideSubs = Boolean(options?.triangleOptions?.internalSubwaves?.length);
          if (hasOverrideSubs || (candles && candles.length >= 15)) {
            const subCounts = triValidator.report.subwaveCounts || [3, 3, 3, 3, 3];
            const fiveWaveLegCount = subCounts.filter(c => c === 5).length;
            const triSubOk = Boolean(triValidator.report.subwaveStructureValid);
            rules.push({
              ruleId: 'TRIANGLE_SUBWAVES_33333',
              name: 'Triangle 3-3-3-3-3 Internal Subwaves',
              nameFa: 'ساختار درونی سه‌موجی اضلاع مثلث (۳-۳-۳-۳-۳)',
              type: 'STRUCTURE',
              passed: triSubOk,
              score: triSubOk ? 100 : 40,
              conceptId: 'C24',
              messageFa: triSubOk
                ? 'اضلاع مثلث از ساختار سه‌موجی (۳-۳-۳-۳-۳) پیروی می‌کنند.'
                : fiveWaveLegCount === subCounts.length
                ? 'هر ۵ ضلع مثلث ساختار ۵موجی دارند؛ این الگو قطر (Diagonal) است نه مثلث.'
                : `ساختار درونی اضلاع (${subCounts.join('-')}) با الگوی سه‌موجی مثلث (۳-۳-۳-۳-۳) مطابقت ندارد.`,
              canBeSolvedByAlternate: !triSubOk && fiveWaveLegCount >= 4 ? 'ENDING_DIAGONAL' : undefined
            });
          }

          // Bahari Triangle Fibonacci Ratio Scoring (alternating legs C/A, D/B, E/C around 0.618-0.786 or 1.272-1.618)
          const lA = Math.max(1e-6, Math.abs(p1 - p0));
          const lB = Math.max(1e-6, Math.abs(p2 - p1));
          const lC = Math.abs(p3 - p2);
          const lD = Math.abs(p4 - p3);
          const lE = vertices.length >= 6 ? Math.abs(p5 - p4) : null;
          const altRatios = [lC / lA, lD / lB, ...(lE !== null && lC > 1e-6 ? [lE / lC] : [])];
          const isConvTri = pattern === 'TRIANGLE_CONVERGING';
          const ratioScores = altRatios.map(r => {
            if (isConvTri) {
              if (r >= 0.5 && r <= 0.85) return 100;
              if (r >= 0.35 && r <= 0.96) return 86;
              return 42;
            }
            if (r >= 1.15 && r <= 1.72) return 100;
            if (r >= 1.03 && r <= 2.1) return 84;
            return 42;
          });
          const triFibScore = Math.round(ratioScores.reduce((acc, s) => acc + s, 0) / Math.max(1, ratioScores.length));
          rules.push({
            ruleId: 'FIB_TRIANGLE_RATIO',
            name: 'Advanced Elliott Triangle Alternating Fibonacci Leg Ratio (C/A, D/B, E/C)',
            nameFa: 'تناسب فیبوناچی اضلاع متناوب مثلث استاندارد (C/A و D/B و E/C)',
            type: 'FIBONACCI',
            passed: ok && triFibScore >= 72,
            score: ok ? triFibScore : Math.min(55, triFibScore),
            conceptId: 'C24',
            messageFa: `نسبت‌های فیبوناچی اضلاع متناوب مثلث (${altRatios.map(r => `${(r * 100).toFixed(1)}٪`).join('، ')}) ${
              isConvTri ? 'در محدوده انقباضی ۰.۵۰–۰.۸۵' : 'در محدوده انبساطی ۱.۱۵–۱.۷۲'
            } ارزیابی شد.`
          });
        }
      } else if (pattern === 'COMPLEX_COMBINATION' && vertices.length >= 3) {
        const xCheck = this.XWaveValidator({ vertices, candles }, candles);
        rules.push(xCheck.rule);

        if (vertices.length >= 4 && len1 > 0) {
          const xRetracePct = (retrace2 / len1) * 100;
          const yLen = Math.abs(p3 - p2);
          const ywRatio = yLen / len1;
          const xScore =
            xRetracePct >= 38.2 && xRetracePct <= 78.6
              ? 100
              : xRetracePct > 20 && xRetracePct <= 95
              ? 82
              : 45;
          const yTargets = [0.618, 1.0, 1.272, 1.618];
          const minYDist = Math.min(...yTargets.map(t => Math.abs(ywRatio - t)));
          const yScore = minYDist <= 0.16 ? 100 : minYDist <= 0.3 ? 84 : 66;
          const complexFibScore = Math.round(xScore * 0.5 + yScore * 0.5);
          rules.push({
            ruleId: 'FIB_COMPLEX_RATIO',
            name: 'Advanced Elliott Complex W-X-Y Fibonacci Retracement & Extension Ratio',
            nameFa: 'تناسب فیبوناچی الگوی ترکیبی استاندارد (اصلاح X و نسبت Y به W)',
            type: 'FIBONACCI',
            passed: xCheck.isValid && complexFibScore >= 70,
            score: complexFibScore,
            conceptId: 'C26',
            messageFa: `موج رابط X برابر ${xRetracePct.toFixed(1)}٪ موج W و نسبت موج Y به W برابر ${(ywRatio * 100).toFixed(1)}٪ است.`
          });
        }

        // Table 12.12-12.14: Cardinal Rules 1, 2, 3 remain sacred even inside Complex Combinations
        if (len1 > 0) {
          const r1Eval = evaluateWave2Retracement(cleanFloat(len1), cleanFloat(retrace2));
          if (!r1Eval.passed) {
            rules.push({
              ruleId: 'CARDINAL_RULE_1',
              name: 'Cardinal Rule 1 inside Complex Pattern',
              nameFa: 'قانون اول در الگوی ترکیبی (عدم پوشش ۱۰۰٪ مبدأ — جدول ۱۲.۱۲)',
              type: 'HARD',
              passed: false,
              score: 0,
              conceptId: 'C07',
              messageFa: 'نقض قانون ۱ در الگوی ترکیبی: موج میانی/اصلاحی از مبدأ موج اول عبور کرده است.'
            });
          }
        }
        if (vertices.length >= 6 && len1 > 0 && len3 > 0 && len5 > 0) {
          const r2Eval = evaluateWave3NotShortest(cleanFloat(len1), cleanFloat(len3), cleanFloat(len5));
          if (!r2Eval.passed) {
            rules.push({
              ruleId: 'CARDINAL_RULE_2',
              name: 'Cardinal Rule 2 inside Complex Pattern',
              nameFa: 'قانون دوم در الگوی ترکیبی (موج میانی کوتاه‌ترین نباشد — جدول ۱۲.۱۳)',
              type: 'HARD',
              passed: false,
              score: 0,
              conceptId: 'C07',
              messageFa: `نقض قانون ۲ در الگوی ترکیبی (${r2Eval.shortfallPct.toFixed(1)}٪ کسری): گام میانی W3/Y (${Math.round(len3).toLocaleString()}) کوتاه‌ترین موج است. حداقل طول معتبر ${Math.round(r2Eval.minOtherLen).toLocaleString()} است و با ساختار ترکیبی توجیه نمی‌شود.`
            });
          }
        }
        if (vertices.length >= 5 && len1 > 0) {
          const r3Eval = evaluateWave4Overlap(p1, p4, len1, isBull);
          if (r3Eval.hasOverlap) {
            rules.push({
              ruleId: 'CARDINAL_RULE_3',
              name: 'Cardinal Rule 3 inside Complex Pattern',
              nameFa: 'قانون سوم در الگوی ترکیبی (عدم هم‌پوشانی حریم موج اول — جدول ۱۲.۱۴)',
              type: 'HARD',
              passed: false,
              score: 0,
              conceptId: 'C07',
              messageFa: 'نقض قانون ۳ در الگوی ترکیبی: موج اصلاحی چهارم وارد محدوده قیمتی گام اول شده است.'
            });
          }
        }
        if (vertices.length >= 5 && len3 > 0) {
          const w4VsW3Complex = evaluateWave2Retracement(cleanFloat(len3), cleanFloat(retrace4));
          if (!w4VsW3Complex.passed) {
            rules.push({
              ruleId: 'CARDINAL_RULE_1_W4_W3',
              name: 'Cardinal Rule 1 (Wave 4 < 100% Wave 3) inside Complex Pattern (Session 16 §2.4)',
              nameFa: 'قانون اول (عدم پوشش ۱۰۰٪ موج ۳ توسط موج ۴) در الگوی ترکیبی',
              type: 'HARD',
              passed: false,
              score: 0,
              conceptId: 'C07',
              messageFa: `نقض قانون ۱ در الگوی ترکیبی (جلسه ۱۶): موج اصلاحی چهارم ${(w4VsW3Complex.ratio * 100).toFixed(1)}٪ (≥ ۱۰۰٪) موج سوم را پوشش داده است.`
            });
          }
        }

        const simpleFits = len1 > 0 && retrace2 / len1 < 1.0 && (vertices.length < 4 || (isBull ? p3 > p1 : p3 < p1));
        if (simpleFits) {
          const complexTarget = isBull ? p2 + len1 : p2 - len1;
          const simpleAltTarget = isBull ? p0 + len1 * 1.618 : p0 - len1 * 1.618;
          rules.push({
            ruleId: 'COMPLEX_LAST_RESORT',
            name: 'Complex Pattern Last-Resort Rule & Target Comparison (C26)',
            nameFa: 'اصل اولویت الگوهای ساده و مقایسه هدف ترکیبی (جدول ۱۲.۱۵–۱۶)',
            type: 'SOFT',
            passed: false,
            score: 65,
            conceptId: 'C26',
            messageFa: `ساختار فعلی با الگوی ساده‌تر زیگزاگ قابل توجیه است (هدف ساده: ${Math.round(simpleAltTarget).toLocaleString()} در برابر هدف ترکیبی: ${Math.round(complexTarget).toLocaleString()}).`,
            canBeSolvedByAlternate: 'ZIGZAG'
          });
        }
      }
    } else if (pattern === 'ANTI_CYCLE') {
      // Anti-Cycle (3-5): Opposite of Ideal (5-3) — Phase 1 is 3-wave, Phase 2 is 5-wave & covers 100% of last leg of Phase 1
      if (vertices.length >= 3) {
        const coveredPhase1Origin = isBull ? p2 <= p0 + 1e-6 : p2 >= p0 - 1e-6;
        const lastIdx = vertices.length - 1;
        const phase2End = vertices[lastIdx]?.price ?? p2;
        const coveredLastLegPhase1 = isBull ? phase2End <= p0 + 1e-6 || p2 <= p0 + 1e-6 : phase2End >= p0 - 1e-6 || p2 >= p0 - 1e-6;
        const covered = coveredPhase1Origin || coveredLastLegPhase1;
        const placement = classifyAntiCyclePlacement(parentRole, parentWaveLabel);
        const isAtMarketEnd =
          candles && candles.length > 0 ? vertices[vertices.length - 1].candleIndex >= candles.length - 6 : false;

        let subCheckFa = '';
        let structure35Ok = true;
        let isThreeThreeMismatch = false;
        let altSuggestion: PatternFamily | undefined;
        if (candles && candles.length >= 20 && vertices.length >= 3) {
          const countSub = (aIdx: number, bIdx: number): 3 | 5 | null => {
            const s = Math.max(0, Math.min(candles.length - 1, Math.min(aIdx, bIdx)));
            const e = Math.max(s, Math.min(candles.length - 1, Math.max(aIdx, bIdx)));
            const slice = candles.slice(s, e + 1);
            if (slice.length < 10) return null;
            const pivCount = PivotDetector.detectPivots(slice, 1, 1, 0.45).length;
            if (pivCount < 2) return null;
            return pivCount >= 4 ? 5 : 3;
          };
          const p1Sub = countSub(vertices[0].candleIndex, vertices[1].candleIndex);
          const p2Sub = countSub(vertices[1].candleIndex, vertices[2].candleIndex);
          if (p1Sub === 5 && p2Sub === 3) {
            structure35Ok = false;
            altSuggestion = 'IDEAL_CYCLE';
            subCheckFa = ' (هشدار: فاز اول ۵موجی و فاز دوم ۳موجی دیده شد — سیکل ایده‌آل محتمل‌تر است)';
          } else if (p1Sub === 3 && p2Sub === 3) {
            structure35Ok = false;
            isThreeThreeMismatch = true;
            altSuggestion = 'FLAT_REGULAR';
            subCheckFa = ' (ساختار ۳-۳ به‌جای ۳-۵ دیده شد — شمارش اشتباه است و احتمالاً فلت می‌باشد)';
          } else {
            subCheckFa = ' (ساختار ۳-۵: فاز اول سه‌موجی، فاز دوم پنج‌موجی)';
          }
        }

        const variantLabel = covered ? 'آنتی‌سیکل گسترده (Extended)' : 'آنتی‌سیکل هارمونیک (Harmonic)';
        const placementViolation = coveredPhase1Origin && placement.motiveHarmonicOnlySlot;
        const marketEndCoverageFail = !covered && isAtMarketEnd && !placement.motiveHarmonicOnlySlot;
        const hardAntiCycleFail = placementViolation || isThreeThreeMismatch || marketEndCoverageFail;
        const passedAll = !hardAntiCycleFail && structure35Ok;

        rules.push({
          ruleId: 'ANTI_CYCLE_COVERAGE',
          name: 'Anti-Cycle 3-5 Structure & 100% Phase-1 Last-Leg Coverage',
          nameFa: `${variantLabel} — ساختار ۳-۵ و پوشش ۱۰۰٪ آخرین موج فاز اول (۲-۱۰ / ۲-۱۲)`,
          type: hardAntiCycleFail ? 'HARD' : 'STRUCTURE',
          passed: passedAll,
          score: hardAntiCycleFail ? 0 : !structure35Ok ? 48 : covered ? 100 : placement.motiveHarmonicOnlySlot ? 92 : 88,
          conceptId: 'C21',
          messageFa: placementViolation
            ? placement.forbiddenReasonFa ||
              `خطا: آنتی‌سیکل گسترده (>۱۰۰٪) در موقعیت «${placement.slotLabelFa}» مجاز نیست (در موج ۱، ۲، ۳ و ۴ فقط نوع هارمونیک مجاز است).`
            : isThreeThreeMismatch
            ? `نقض ساختار ۳-۵ آنتی‌سیکل: ساختار ۳-۳ به‌جای ۳-۵ دیده شد ← شمارش اشتباه است و احتمالاً فلت می‌باشد${subCheckFa}.`
            : !structure35Ok
            ? `ساختار فعلی برعکس آنتی‌سیکل (۵-۳ به‌جای ۳-۵) است${subCheckFa}.`
            : marketEndCoverageFail
            ? `قانون اصلاح ۱۰۰٪ در انتهای بازار (۲-۱۰): برای ستاپ معاملاتی در انتهای بازار، فاز دوم آنتی‌سیکل باید ۱۰۰٪ آخرین موج فاز اول را پوشش دهد${subCheckFa}.`
            : covered
            ? `${variantLabel} در «${placement.slotLabelFa}»: فاز دوم ۱۰۰٪ آخرین موج فاز اول را پوشش داده و کاملاً معتبر است${subCheckFa}.`
            : placement.motiveHarmonicOnlySlot
            ? `آنتی‌سیکل هارمونیک در «${placement.slotLabelFa}» معتبر است (در موج ۱، ۲، ۳ و ۴ فقط نوع هارمونیک مجاز است)${subCheckFa}.`
            : `آنتی‌سیکل در گذشته بازار (<۱۰۰٪): برای شمارش تاریخی معتبر است (۲-۱۰)${subCheckFa}.`,
          canBeSolvedByAlternate: altSuggestion
        });

        if (vertices.length >= 5 && len1 > 0) {
          const antiR3 = evaluateWave4Overlap(p1, p4, len1, isBull);
          if (antiR3.hasOverlap) {
            rules.push({
              ruleId: 'ANTI_CYCLE_R3_PERMITTED',
              name: 'Anti-Cycle Rule 3 Overlap Boundary',
              nameFa: 'شرط مرزی آنتی‌سیکل: مجازبودن نقض هم‌زمان قانون ۳ (۶-۱۲)',
              type: 'STRUCTURE',
              passed: true,
              score: 100,
              conceptId: 'C21',
              messageFa: 'در الگوی آنتی‌سیکل، هم‌پوشانی موج چهارم با حریم موج اول (نقض قانون ۳) نیز مجاز و معتبر است.'
            });
          }
        }
      }
    } else {
      // Motive Patterns (Ideal Cycle, Terminal, Anti-Terminal, Diagonals)
      let rule1PassedState = true;
      let rule2PassedState = true;

      // 1. RULE 1 (Cardinal): Wave 2 cannot retrace 100% of Wave 1 (0.1% float-safe Tolerance Layer)
      if (vertices.length >= 3) {
        const w2Eval = evaluateWave2Retracement(cleanFloat(len1), cleanFloat(retrace2));
        const retraceRatio2 = w2Eval.ratio;
        const rule1Passed = w2Eval.passed;
        rule1PassedState = rule1Passed;
        const isBorderline99 = w2Eval.isBorderline999;

        rules.push({
          ruleId: 'CARDINAL_RULE_1',
          name: 'Cardinal Rule 1: Wave 2 Retracement',
          nameFa: 'قانون اول: موج ۲ نمی‌تواند ۱۰۰٪ موج ۱ را پوشش دهد',
          type: 'HARD',
          passed: rule1Passed,
          score: rule1Passed ? (isBorderline99 ? 88 : 100) : 0,
          conceptId: 'C07',
          messageFa: rule1Passed
            ? isBorderline99
              ? `موج ۲ در مرز بحرانی (${(retraceRatio2 * 100).toFixed(1)}٪ < ۱۰۰٪) موج ۱ قرار دارد — معتبر مرزی (جدول ۴.۲).`
              : `موج ۲ به میزان ${(retraceRatio2 * 100).toFixed(1)}٪ موج ۱ را اصلاح کرده و مبدأ موج ۱ را نشکسته است.`
            : 'نقض قانون ۱: موج ۲ ۱۰۰٪ (یا بیشتر) موج ۱ را پوشش داده است ← شمارش اشتباه است یا الگوی آنتی‌سیکل در جریان است.',
          canBeSolvedByAlternate: rule1Passed ? undefined : 'ANTI_CYCLE'
        });

        if (!rule1Passed) {
          suggestedAlternative = 'ANTI_CYCLE';
          alternativeReason = 'موج ۲ ۱۰۰٪ موج ۱ را پوشش داده است ← شمارش اشتباه است یا الگوی آنتی‌سیکل (۳-۵) در جریان است.';
        }
      }

      // 2. RULE 2 (Cardinal): Wave 3 cannot be the shortest among 1, 3, 5 (0.1% float-safe Tolerance Layer)
      if (vertices.length >= 6) {
        const w3Eval = evaluateWave3NotShortest(cleanFloat(len1), cleanFloat(len3), cleanFloat(len5));
        const rule2Passed = w3Eval.passed;
        const isW3Longest = len3 >= len1 && len3 >= len5;
        const ratioW3ToW1 = len1 > 0 ? len3 / len1 : 0;
        const ratioW3ToW5 = len5 > 0 ? len3 / len5 : 0;
        rule2PassedState = rule2Passed;

        rules.push({
          ruleId: 'CARDINAL_RULE_2',
          name: 'Cardinal Rule 2: Wave 3 Not Shortest',
          nameFa: 'قانون دوم: موج ۳ نمی‌تواند کوتاه‌ترین موج بین ۱، ۳ و ۵ باشد',
          type: 'HARD',
          passed: rule2Passed,
          score: rule2Passed ? (w3Eval.isEqualBoundary ? 88 : isW3Longest ? 100 : 94) : 0,
          conceptId: 'C07',
          messageFa: rule2Passed
            ? w3Eval.isEqualBoundary
              ? `موج ۳ (${Math.round(len3).toLocaleString()}) در مرز برابری بحرانی با کوتاه‌ترین موج دیگر (${Math.round(w3Eval.minOtherLen).toLocaleString()}) قرار دارد — معتبر مرزی؛ بازبینی دقیق پیشنهاد می‌شود.`
              : isW3Longest
              ? `موج ۳ (${Math.round(len3).toLocaleString()}) بلندترین موج محرک است (نسبت به ۱: ${ratioW3ToW1.toFixed(2)}x، نسبت به ۵: ${ratioW3ToW5.toFixed(2)}x).`
              : `موج ۳ (${Math.round(len3).toLocaleString()}) کوتاه‌ترین موج نیست و نقش موج میانی معتبر دارد (موج ۱: ${Math.round(len1).toLocaleString()}، موج ۵: ${Math.round(len5).toLocaleString()}).`
            : `نقض قانون ۲ (${w3Eval.shortfallPct.toFixed(1)}٪ کسری): موج ۳ (${Math.round(len3).toLocaleString()}) کوتاه‌ترین موج بین ۱ (${Math.round(len1).toLocaleString()}) و ۵ (${Math.round(len5).toLocaleString()}) است. حداقل طول لازم برای موج ۳ برابر ${Math.round(w3Eval.minOtherLen).toLocaleString()} است ← شمارش اشتباه است یا موج ۳ در واقع موج ۱ است.`
        });
      }

      // 1b. RULE 1b (Cardinal — Session 4 §2.2 & Session 16 §2.4): Wave 4 cannot retrace >= 100% of Wave 3
      // Applies to ALL Motive patterns (including Terminal, Anti-Terminal, and Diagonals where Rule 3 overlap is allowed)
      if (vertices.length >= 5 && len3 > 0) {
        const w4VsW3Eval = evaluateWave2Retracement(cleanFloat(len3), cleanFloat(retrace4));
        const w4VsW3Passed = w4VsW3Eval.passed;
        if (!w4VsW3Passed) {
          rule1PassedState = false;
        }
        rules.push({
          ruleId: 'CARDINAL_RULE_1_W4_W3',
          name: 'Cardinal Rule 1: Wave 4 Cannot Retrace 100% of Wave 3 (Session 4 §2.2)',
          nameFa: 'قانون اول (بخش دوم): موج ۴ نمی‌تواند ۱۰۰٪ موج ۳ را پوشش دهد',
          type: 'HARD',
          passed: w4VsW3Passed,
          score: w4VsW3Passed ? (w4VsW3Eval.isBorderline999 ? 88 : 100) : 0,
          conceptId: 'C07',
          messageFa: w4VsW3Passed
            ? w4VsW3Eval.isBorderline999
              ? `موج ۴ در مرز بحرانی (${(w4VsW3Eval.ratio * 100).toFixed(1)}٪ < ۱۰۰٪) موج ۳ متوقف شده است — معتبر مرزی.`
              : `موج ۴ به میزان ${(w4VsW3Eval.ratio * 100).toFixed(1)}٪ موج ۳ را اصلاح کرده و مبدأ موج ۳ را نشکسته است.`
            : `نقض قانون ۱ (جلسه ۴): موج ۴ به میزان ${(w4VsW3Eval.ratio * 100).toFixed(1)}٪ (≥ ۱۰۰٪) موج ۳ را پوشش داده است ← شمارش در همه الگوهای محرک (حتی ترمینال و قطر) نامعتبر است.`
        });
      }

      // 1c. Session 9 §2.4 (T-9.10 / T-9.11): In Diagonals, Wave 3 MUST cover 100% of Wave 2 (p3 >= p1 bullish / p3 <= p1 bearish)
      if (pattern.includes('DIAGONAL') && vertices.length >= 4 && len1 > 0) {
        const tolDiag = Math.max(len1 * 0.001, 1e-6);
        const w3CoversW2Diag = isBull ? p3 >= p1 - tolDiag : p3 <= p1 + tolDiag;
        rules.push({
          ruleId: 'DIAGONAL_W3_COVERS_W2',
          name: 'Diagonal Wave 3 Must Cover 100% of Wave 2 (Session 9 §2.4)',
          nameFa: 'قانون قطر (جلسه ۹): موج ۳ باید ۱۰۰٪ موج ۲ را پوشش دهد',
          type: 'HARD',
          passed: w3CoversW2Diag,
          score: w3CoversW2Diag ? 100 : 0,
          conceptId: 'C20',
          messageFa: w3CoversW2Diag
            ? 'موج ۳ از انتهای موج ۱ عبور کرده و ۱۰۰٪ موج ۲ را به‌درستی پوشش داده است (شرط تایید قطر).'
            : 'نقض شرط قطر (جلسه ۹): موج ۳ هنوز ۱۰۰٪ موج ۲ را پوشش نداده است ← الگوی قطر تایید نمی‌شود و شمارش اشتباه است.'
        });
      }

      // 3. RULE 3 (Cardinal): Wave 4 overlap with Wave 1 (0.1% float-safe Tolerance Layer)
      if (vertices.length >= 5) {
        const w4Eval = evaluateWave4Overlap(p1, p4, len1, isBull);
        const hasExactTouch = w4Eval.hasExactTouch;
        const hasOverlap = w4Eval.hasOverlap;
        const w5CoversW4Pre = vertices.length < 6 || (isBull ? p5 >= p3 * 0.999 : p5 <= p3 * 1.001);
        const isOverallStructureIdeal = rule1PassedState && rule2PassedState && w5CoversW4Pre;

        if (pattern === 'IDEAL_CYCLE') {
          const rule3Passed = w4Eval.passedIdealCycle;
          const altForRule3: PatternFamily | undefined = hasOverlap && isOverallStructureIdeal
            ? vertices.length >= 6 && len5 > len3
              ? 'ANTI_TERMINAL'
              : 'TERMINAL'
            : undefined;

          rules.push({
            ruleId: 'CARDINAL_RULE_3',
            name: 'Cardinal Rule 3: Wave 4 Price Overlap',
            nameFa: 'قانون سوم: موج ۴ نمی‌تواند وارد محدوده قیمتی موج ۱ شود',
            type: 'HARD',
            passed: rule3Passed,
            score: rule3Passed ? (hasExactTouch ? 88 : 100) : 0,
            conceptId: 'C07',
            messageFa: rule3Passed
              ? hasExactTouch
                ? `موج ۴ (${p4.toLocaleString()}) با سقف موج ۱ تماس مرزی دارد بدون نفوذ — معتبر مرزی (جدول ۴.۵).`
                : `موج ۴ (${p4.toLocaleString()}) وارد حریم موج ۱ (${p1.toLocaleString()}) نشده است.`
              : isOverallStructureIdeal
              ? `نقض قانون ۳ (${w4Eval.penetrationPct}٪ نفوذ): موج ۴ وارد محدوده موج ۱ شده اما ساختار کلی ایده‌آل است ← سیکل ${altForRule3 === 'ANTI_TERMINAL' ? 'آنتی‌ترمینال (موج ۵ کشیده)' : 'ترمینال (موج ۵ کوتاه)'}.`
              : `نقض قانون ۳ (${w4Eval.penetrationPct}٪ نفوذ): موج ۴ وارد محدوده موج ۱ شده و ساختار کلی ایده‌آل نیست ← شمارش اشتباه است.`,
            canBeSolvedByAlternate: altForRule3
          });

          if (hasOverlap && isOverallStructureIdeal && altForRule3) {
            suggestedAlternative = altForRule3;
            alternativeReason = `ساختار کلی ایده‌آل است ← به‌دلیل هم‌پوشانی موج ۴ و ۱، الگو به ${
              altForRule3 === 'TERMINAL' ? 'سیکل ترمینال (موج ۵ کوتاه)' : 'آنتی‌ترمینال (موج ۵ کشیده)'
            } تبدیل می‌شود.`;
          } else if (hasOverlap && !isOverallStructureIdeal && rule1PassedState) {
            suggestedAlternative = undefined;
            alternativeReason = 'موج ۴ وارد محدوده موج ۱ شده و ساختار کلی نیز ایده‌آل نیست ← شمارش اشتباه است و باید بازشماری شود.';
          }
        } else {
          // Terminal, Anti-Terminal, Diagonals allow/expect overlap (boundary conditions)
          rules.push({
            ruleId: 'OVERLAP_FEATURE',
            name: 'Non-Ideal Overlap Boundary Condition',
            nameFa: pattern.includes('DIAGONAL')
              ? 'شرط مرزی قطر: ورود موج ۴ به محدوده ۱ (قانون ۳ نقض اما الگو معتبر)'
              : pattern === 'ANTI_TERMINAL'
              ? 'شرط مرزی آنتی‌ترمینال: ورود موج ۴ به ۱ + کشیدگی موج ۵'
              : 'شرط مرزی ترمینال: ورود موج ۴ به ۱ + کوتاه‌شدگی موج ۵',
            type: 'STRUCTURE',
            passed: hasOverlap || hasExactTouch,
            score: hasOverlap ? 100 : hasExactTouch ? 75 : 50,
            conceptId: pattern.includes('DIAGONAL') ? 'C20' : 'C19',
            messageFa: hasOverlap
              ? pattern.includes('DIAGONAL')
                ? 'در الگوی قطر، موج ۴ وارد محدوده قیمتی موج ۱ می‌شود (قانون ۳ نقض می‌شود اما الگو معتبر است).'
                : pattern === 'ANTI_TERMINAL'
                ? 'در آنتی‌ترمینال، موج ۴ وارد محدوده ۱ می‌شود و کشیدگی موج ۵ ساختار را معتبر می‌کند.'
                : 'در ترمینال گوه‌ای، موج ۴ وارد محدوده ۱ می‌شود و موج ۵ کوتاه‌تر است.'
              : pattern === 'TERMINAL'
              ? 'کاهش دامنه بدون نقض قانون ۳: الگوی محتمل‌تر سیکل ایده‌آل (احتمالاً با کشیدگی موج ۱) است و ترمینال محسوب نمی‌شود (۲.۱۱).'
              : 'توجه: موج ۴ هنوز وارد محدوده موج ۱ نشده است؛ سیکل ایده‌آل نیز محتمل است.',
            canBeSolvedByAlternate: pattern === 'TERMINAL' && !hasOverlap && !hasExactTouch ? 'IDEAL_CYCLE' : undefined
          });
        }
      }

      // 3b. Session 9: Identify 3-3-3-3-3 Sequence Structure via identifyDiagonal (Distinct Non-Ideal Pattern Type)
      if (vertices.length >= 6) {
        const cleanDiagParentForLoc = parentWaveLabel
          .replace(/موج/g, '')
          .replace(/[()VW\s]/g, '')
          .toUpperCase();
        const diagTailForLoc = cleanDiagParentForLoc.split('→').pop() || '';
        const inferredDiagLocation: '1' | '3' | '5' | 'A' | 'C' = ['1', '3', '5', 'A', 'C'].includes(diagTailForLoc)
          ? (diagTailForLoc as '1' | '3' | '5' | 'A' | 'C')
          : pattern === 'LEADING_DIAGONAL' || pattern === 'ANTI_LEADING_DIAGONAL'
          ? '1'
          : '5';

        const getExplicitVertexSubwaves = (v: WaveVertex): 3 | 5 | null => {
          const ext = v as WaveVertex & { subwaveCount?: number; subwaves?: unknown[] | number };
          const raw =
            typeof ext.subwaveCount === 'number'
              ? ext.subwaveCount
              : typeof ext.subwaves === 'number'
              ? ext.subwaves
              : Array.isArray(ext.subwaves)
              ? ext.subwaves.length
              : null;
          return raw === 3 || raw === 5 ? raw : null;
        };

        const detectLegSubwaveFromCandles = (aIdx: number, bIdx: number): 3 | 5 | null => {
          if (!candles || candles.length < 12) return null;
          const s = Math.max(0, Math.min(candles.length - 1, Math.min(aIdx, bIdx)));
          const e = Math.max(s, Math.min(candles.length - 1, Math.max(aIdx, bIdx)));
          const slice = candles.slice(s, e + 1);
          if (slice.length < 7) return null;
          const pivCount = PivotDetector.detectPivots(slice, 1, 1, 0.45).length;
          if (pivCount >= 4) return 5;
          if (pivCount >= 2) return 3;
          return null;
        };

        const resolvedLegs: Array<3 | 5 | null> = [1, 2, 3, 4, 5].map(
          idx =>
            getExplicitVertexSubwaves(vertices[idx]) ??
            detectLegSubwaveFromCandles(vertices[idx - 1].candleIndex, vertices[idx].candleIndex)
        );
        const isDetected33333 = resolvedLegs.every(c => c === 3);

        if (isDetected33333) {
          const diagVertices: DiagonalVertexInput[] = vertices.slice(0, 6).map((v, idx) => ({
            ...v,
            subwaveCount: idx === 0 ? undefined : 3
          }));
          const isLeadingPattern = pattern === 'LEADING_DIAGONAL' || pattern === 'ANTI_LEADING_DIAGONAL';
          const diagEval = identifyDiagonal(diagVertices, {
            subwaveCounts: [3, 3, 3, 3, 3],
            waveLocation: inferredDiagLocation,
            direction,
            requireRule3Overlap: isLeadingPattern ? false : undefined
          });

          const suggestedDiagPattern: PatternFamily =
            diagEval.category === 'ANTI_DIAGONAL'
              ? 'ANTI_DIAGONAL'
              : diagEval.category === 'ANTI_LEADING_DIAGONAL'
              ? 'ANTI_LEADING_DIAGONAL'
              : diagEval.category === 'LEADING_DIAGONAL'
              ? 'LEADING_DIAGONAL'
              : diagEval.hasRule3Overlap
              ? 'ENDING_DIAGONAL'
              : 'LEADING_DIAGONAL';

          if (!pattern.includes('DIAGONAL')) {
            rules.push({
              ruleId: 'DIAGONAL_33333_PATTERN_FLAG',
              name: 'Non-Ideal 3-3-3-3-3 Diagonal Pattern Detection (identifyDiagonal)',
              nameFa: 'هشدار ساختار غیرآیده‌آل ۳-۳-۳-۳-۳: الگوی متمایز قطر شناسایی شد',
              type: 'STRUCTURE',
              passed: false,
              score: diagEval.isValid ? 35 : 48,
              conceptId: 'C20',
              details: diagEval.category,
              messageFa: diagEval.isValid
                ? `ساختار درونی ۵ موج به صورت ۳-۳-۳-۳-۳ تشخیص داده شد که یک الگوی متمایز غیرایده‌آل (${diagEval.macroCategory === 'ANTI_DIAGONAL' ? 'آنتی‌قطر' : 'قطر'} — نشانه ضعف روند) است، نه ${PATTERN_LABELS_FA[pattern].split('(')[0].trim()} ← ${diagEval.reasonFa}`
                : `ساختار درونی ۵ موج به صورت ۳-۳-۳-۳-۳ تشخیص داده شد (احتمال الگوی متمایز غیرایده‌آل قطر / پیشرو به جای ${PATTERN_LABELS_FA[pattern].split('(')[0].trim()}): ${diagEval.reasonFa}`,
              canBeSolvedByAlternate: suggestedDiagPattern
            });

            if (pattern === 'IDEAL_CYCLE' || !suggestedAlternative) {
              suggestedAlternative = suggestedDiagPattern;
              alternativeReason = `ساختار ۵ موجی دارای ترکیب درونی ۳-۳-۳-۳-۳ است؛ این ساختار یک الگوی متمایز غیرایده‌آل (${PATTERN_LABELS_FA[suggestedDiagPattern].split('(')[0].trim()}) محسوب می‌شود و نباید به‌عنوان سیکل ایده‌آل (۵-۳-۵-۳-۵) یا ترمینال شمارش شود.`;
            }

            nonIdealPatternFlag = {
              isNonIdeal: true,
              category: diagEval.macroCategory === 'ANTI_DIAGONAL' ? 'ANTI_DIAGONAL' : 'DIAGONAL',
              subCategory: diagEval.category,
              isDetected33333Diagonal: true,
              suggestedPattern: suggestedDiagPattern,
              labelFa:
                diagEval.macroCategory === 'ANTI_DIAGONAL'
                  ? 'الگوی غیرآیده‌آل شناسایی‌شده: آنتی‌قطر (۳-۳-۳-۳-۳)'
                  : 'الگوی غیرآیده‌آل شناسایی‌شده: قطر (۳-۳-۳-۳-۳)',
              reasonFa: diagEval.reasonFa
            };
          } else {
            rules.push({
              ruleId: 'DIAGONAL_33333_PATTERN_FLAG',
              name: 'Non-Ideal 3-3-3-3-3 Diagonal Pattern Validation (identifyDiagonal)',
              nameFa: 'تایید الگوی متمایز غیرایده‌آل ۳-۳-۳-۳-۳ (قطر)',
              type: 'STRUCTURE',
              passed: diagEval.isValid || isLeadingPattern,
              score: diagEval.isValid ? 100 : isLeadingPattern ? 85 : 55,
              conceptId: 'C20',
              details: diagEval.category,
              messageFa: diagEval.reasonFa,
              canBeSolvedByAlternate:
                !diagEval.isValid && diagEval.category === 'ANTI_DIAGONAL'
                  ? 'ANTI_DIAGONAL'
                  : undefined
            });

            nonIdealPatternFlag = {
              isNonIdeal: true,
              category:
                diagEval.macroCategory === 'ANTI_DIAGONAL' || pattern.includes('ANTI')
                  ? 'ANTI_DIAGONAL'
                  : 'DIAGONAL',
              subCategory: diagEval.category,
              isDetected33333Diagonal: true,
              suggestedPattern:
                !diagEval.isValid && diagEval.category === 'ANTI_DIAGONAL'
                  ? 'ANTI_DIAGONAL'
                  : undefined,
              labelFa:
                diagEval.macroCategory === 'ANTI_DIAGONAL' || pattern.includes('ANTI')
                  ? 'الگوی غیرآیده‌آل فعال: آنتی‌قطر (۳-۳-۳-۳-۳)'
                  : 'الگوی غیرآیده‌آل فعال: قطر (۳-۳-۳-۳-۳)',
              reasonFa: diagEval.reasonFa
            };
          }
        } else if (pattern.includes('DIAGONAL')) {
          const isLeadingPattern = pattern === 'LEADING_DIAGONAL' || pattern === 'ANTI_LEADING_DIAGONAL';
          const diagEval = identifyDiagonal(vertices.slice(0, 6), {
            subwaveCounts: [3, 3, 3, 3, 3],
            waveLocation: inferredDiagLocation,
            direction,
            requireRule3Overlap: isLeadingPattern ? false : undefined
          });
          const diagCat: 'DIAGONAL' | 'ANTI_DIAGONAL' =
            pattern === 'ANTI_DIAGONAL' || pattern === 'ANTI_LEADING_DIAGONAL' || diagEval.macroCategory === 'ANTI_DIAGONAL'
              ? 'ANTI_DIAGONAL'
              : 'DIAGONAL';
          nonIdealPatternFlag = {
            isNonIdeal: true,
            category: diagCat,
            subCategory: diagEval.category,
            isDetected33333Diagonal: false,
            labelFa:
              diagCat === 'ANTI_DIAGONAL'
                ? 'الگوی غیرآیده‌آل: آنتی‌قطر (نشانه ضعف روند)'
                : 'الگوی غیرآیده‌آل: قطر (نشانه ضعف روند)',
            reasonFa: diagEval.reasonFa
          };
        }
      }

      // 3c. Table 9: Diagonal Subwave (3-3-3-3-3) & Location (Leading in 1/A, Ending in 5/C) Verification
      if (pattern.includes('DIAGONAL') && vertices.length >= 6) {
        let sub1 = 3;
        let sub2 = 3;
        let sub3 = 3;
        let sub4 = 3;
        let sub5 = 3;
        if (candles && candles.length >= 12) {
          const countSub = (aIdx: number, bIdx: number) => {
            const s = Math.max(0, Math.min(candles.length - 1, Math.min(aIdx, bIdx)));
            const e = Math.max(s, Math.min(candles.length - 1, Math.max(aIdx, bIdx)));
            const slice = candles.slice(s, e + 1);
            if (slice.length < 7) return 3;
            return PivotDetector.detectPivots(slice, 1, 1, 0.45).length >= 4 ? 5 : 3;
          };
          sub1 = countSub(vertices[0].candleIndex, vertices[1].candleIndex);
          sub2 = countSub(vertices[1].candleIndex, vertices[2].candleIndex);
          sub3 = countSub(vertices[2].candleIndex, vertices[3].candleIndex);
          sub4 = countSub(vertices[3].candleIndex, vertices[4].candleIndex);
          sub5 = countSub(vertices[4].candleIndex, vertices[5].candleIndex);
          const isEndingDiag = pattern === 'ENDING_DIAGONAL' || pattern === 'ANTI_DIAGONAL';
          const diagSubOk = isEndingDiag
            ? sub1 === 3 && sub2 === 3 && sub3 === 3 && sub4 === 3 && sub5 === 3
            : sub2 === 3 && sub3 === 3 && sub4 === 3 && sub5 === 3;
          const badLegs = [
            sub1 === 5 && isEndingDiag ? '۱' : null,
            sub2 === 5 ? '۲' : null,
            sub3 === 5 ? '۳' : null,
            sub4 === 5 ? '۴' : null,
            sub5 === 5 ? '۵' : null
          ].filter(Boolean);

          rules.push({
            ruleId: 'DIAGONAL_SUBWAVES',
            name: 'Diagonal 3-3-3-3-3 Subwave Check (Table 9)',
            nameFa: 'کنترل ساختار درونی ۳-۳-۳-۳-۳ الگوی قطر (جدول ۹)',
            type: 'STRUCTURE',
            passed: diagSubOk,
            score: diagSubOk ? 100 : 45,
            conceptId: 'C20',
            messageFa: diagSubOk
              ? `ساختار درونی ۵ موج قطر (${sub1}-${sub2}-${sub3}-${sub4}-${sub5}) با الگوی ۳-۳-۳-۳-۳ منطبق است.`
              : `هشدار قطر: زیرموج‌های ۵موجی غیرمنتظره در موج ${badLegs.join(' و ')} مشاهده شد (باید ۳-۳-۳-۳-۳ باشد).`
          });
        }

        const cleanDiagParent = parentWaveLabel
          .replace(/موج/g, '')
          .replace(/[()VW\s]/g, '')
          .toUpperCase();
        const diagTailToken = cleanDiagParent.split('→').pop() || '';
        if (diagTailToken && ['1', '3', '5', 'A', 'C'].includes(diagTailToken)) {
          const isLeadingType = pattern === 'LEADING_DIAGONAL' || pattern === 'ANTI_LEADING_DIAGONAL';
          const isEndingType = pattern === 'ENDING_DIAGONAL' || pattern === 'ANTI_DIAGONAL';
          const locMatched =
            (isLeadingType && ['1', '3', 'A'].includes(diagTailToken)) ||
            (isEndingType && ['5', 'C'].includes(diagTailToken));
          const isRareDiagWave3OrA = locMatched && (diagTailToken === '3' || diagTailToken === 'A');
          rules.push({
            ruleId: 'DIAGONAL_LOCATION',
            name: 'Diagonal Positional Fit (Leading in 1/3/A, Ending in 5/C — Session 9 §2.10)',
            nameFa: 'جایگاه استاندارد قطر (پیشرو در ۱/A، پایانی در ۵/C و احتیاط در ۳/A)',
            type: 'STRUCTURE',
            passed: locMatched,
            score: !locMatched ? 60 : isRareDiagWave3OrA ? 78 : 100,
            conceptId: 'C20',
            details: isRareDiagWave3OrA ? 'RARE_WAVE_3_OR_A' : locMatched ? 'STANDARD' : 'MISMATCH',
            messageFa: isRareDiagWave3OrA
              ? `احتیاط جلسه ۹ (۲-۱۰): تشکیل قطر در موج ${diagTailToken} بسیار نادر است؛ از درستی شمارش و احتمال اشتباه نبودن آن مطمئن شوید.`
              : locMatched
              ? `الگوی ${isLeadingType ? 'قطر پیشرو' : 'قطر پایانی'} در جایگاه استاندارد موج ${diagTailToken} قرار دارد.`
              : isLeadingType
              ? `قطر پیشرو معمولاً در موج ۱، ۳ یا A رخ می‌دهد، اما اکنون در موج ${diagTailToken} انتخاب شده است.`
              : `قطر پایانی معمولاً در موج ۵ یا C رخ می‌دهد، اما اکنون در موج ${diagTailToken} انتخاب شده است.`,
            canBeSolvedByAlternate: !locMatched
              ? ['1', '3', 'A'].includes(diagTailToken)
                ? 'LEADING_DIAGONAL'
                : ['5', 'C'].includes(diagTailToken)
                ? 'ENDING_DIAGONAL'
                : undefined
              : undefined
          });
        }

        const w5CoversW4Diag = isBull ? p5 >= p3 * 0.999 : p5 <= p3 * 1.001;
        const isDecreasingWedge = len5 <= len3 * 1.05 && (len3 <= len1 * 1.05 || len5 < len1);
        const isIncreasingFunnel = len5 > len3 || (len3 > len1 && len5 >= len3 * 0.95);
        const variantPassed =
          pattern === 'ANTI_DIAGONAL'
            ? isIncreasingFunnel && w5CoversW4Diag
            : pattern === 'ANTI_LEADING_DIAGONAL'
            ? (sub1 === 3 || (len1 > 0 && retrace2 / len1 >= 0.55)) && w5CoversW4Diag
            : isDecreasingWedge && w5CoversW4Diag;

        rules.push({
          ruleId: 'DIAGONAL_VARIANT_PROFILE',
          name: 'Diagonal / Anti-Diagonal Strength & Slope Profile (Session 9)',
          nameFa:
            pattern === 'ANTI_DIAGONAL'
              ? 'ویژگی قیف بازشونده آنتی‌قطر (قدرت افزایشی — جلسه ۹)'
              : pattern === 'ANTI_LEADING_DIAGONAL'
              ? 'ویژگی قطر پیشرو آنتی (موج ۱ سه‌موجی / اصلاح عمیق ۲ — جلسه ۹)'
              : 'ویژگی شیب همگرا / کاهش قدرت در قطر (جلسه ۹)',
          type: 'STRUCTURE',
          passed: variantPassed,
          score: variantPassed ? 98 : 48,
          conceptId: 'C20',
          messageFa: !w5CoversW4Diag
            ? 'موج ۵ هنوز ۱۰۰٪ موج ۴ را پوشش نداده است (CB-Wave).'
            : variantPassed
            ? pattern === 'ANTI_DIAGONAL'
              ? 'قدرت امواج افزایشی (موج ۵ > موج ۳) و مطابق الگوی آنتی‌قطر است.'
              : pattern === 'ANTI_LEADING_DIAGONAL'
              ? 'ساختار و شیب امواج با الگوی قطر پیشرو آنتی سازگار است.'
              : 'شیب کاهشی/همگرا در طول امواج ۱ تا ۵ با الگوی قطر سازگار است.'
            : pattern === 'ANTI_DIAGONAL'
            ? 'آنتی‌قطر نیازمند قدرت افزایشی (موج ۵ بزرگ‌تر از ۳) است؛ قطر پایانی/پیشرو محتمل‌تر است.'
            : 'قدرت امواج کاهشی نیست (موج ۵ کشیده‌تر از ۳ شده)؛ بررسی به‌عنوان آنتی‌قطر پیشنهاد می‌شود.',
          canBeSolvedByAlternate:
            !variantPassed && pattern !== 'ANTI_DIAGONAL' && isIncreasingFunnel
              ? 'ANTI_DIAGONAL'
              : !variantPassed && pattern === 'ANTI_DIAGONAL' && isDecreasingWedge
              ? 'ENDING_DIAGONAL'
              : undefined
        });
      }

      // 4. Terminal vs Anti-Terminal Wave 5 & CB-Wave 100% Coverage Behavior (C19 / Session 2.7, 2.8, 2.9, 2.11)
      if (vertices.length >= 6) {
        const w5CoversW4 = isBull ? p5 >= p3 * 0.999 : p5 <= p3 * 1.001;

        if (pattern === 'IDEAL_CYCLE' || pattern === 'TERMINAL' || pattern === 'ANTI_TERMINAL') {
          rules.push({
            ruleId: 'CB_WAVE5_COVERS_W4',
            name: 'CB-Wave Wave 5 100% Coverage of Wave 4',
            nameFa: 'الزام پوشش ۱۰۰٪ موج ۴ توسط موج ۵ در سبک الیوت پیشرفته (CB-Wave)',
            type: 'HARD',
            passed: w5CoversW4,
            score: w5CoversW4 ? 100 : 0,
            conceptId: 'C19',
            messageFa: w5CoversW4
              ? 'موج ۵ از انتهای موج ۳ عبور کرده و ۱۰۰٪ موج ۴ را به‌درستی پوشش داده است.'
              : pattern === 'TERMINAL'
              ? 'خطای سبک الیوت پیشرفته (CB-Wave): در ترمینال نیز موج ۵ باید حتماً ۱۰۰٪ موج ۴ را پوشش دهد؛ در غیر این صورت ترمینال نیست و شمارش اشتباه است.'
              : 'خطای سبک الیوت پیشرفته (CB-Wave): موج ۵ حتی ۱۰۰٪ موج ۴ را پوشش نداده است؛ شمارش اشتباه است و باید بازبینی شود.'
          });
        }

        if (pattern === 'TERMINAL') {
          const isW5Short = len5 < len3;
          const isWedgeShape = len5 < len3 && len3 <= len1;
          const w3Span = Math.max(1, Math.abs(vertices[3].candleIndex - vertices[2].candleIndex));
          const w5Span = Math.max(1, Math.abs(vertices[5].candleIndex - vertices[4].candleIndex));
          const slopeDecreasing = len5 / w5Span < len3 / w3Span;
          let volDecreasing: boolean | null = null;
          if (candles && candles.length >= 10) {
            const avgVol = (aIdx: number, bIdx: number) => {
              const s = Math.max(0, Math.min(candles.length - 1, Math.min(aIdx, bIdx)));
              const e = Math.max(s, Math.min(candles.length - 1, Math.max(aIdx, bIdx)));
              const sl = candles.slice(s, e + 1);
              return sl.length ? sl.reduce((acc, c) => acc + (c.volume || 0), 0) / sl.length : 0;
            };
            const v3 = avgVol(vertices[2].candleIndex, vertices[3].candleIndex);
            const v5 = avgVol(vertices[4].candleIndex, vertices[5].candleIndex);
            if (v3 > 0 && v5 > 0) volDecreasing = v5 < v3;
          }
          const wedgeDetails = [
            isWedgeShape ? 'کاهش دامنه گوه‌ای (۵ < ۳ ≤ ۱)' : null,
            slopeDecreasing ? 'کاهش شیب' : null,
            volDecreasing ? 'کاهش حجم' : null
          ]
            .filter(Boolean)
            .join(' + ');

          rules.push({
            ruleId: 'TERMINAL_W5_TRUNCATION',
            name: 'Terminal Wave 5 Truncation, Wedge Geometry & PRZ vs TMV (2.8 / 2.11)',
            nameFa: 'کوتاه‌شدگی موج ۵، شکل گوه‌ای و رسیدن به PRZ بدون TMV در ترمینال',
            type: 'STRUCTURE',
            passed: isW5Short && w5CoversW4,
            score: isW5Short && w5CoversW4 ? (isWedgeShape ? 100 : 92) : 30,
            conceptId: 'C19',
            messageFa: !w5CoversW4
              ? 'خطای سبک الیوت پیشرفته (CB-Wave): موج ۵ به محدوده پوشش ۱۰۰٪ موج ۴ نرسیده است — ترمینال نیست و شمارش اشتباه است.'
              : isW5Short
              ? `موج ۵ از موج ۳ کوتاه‌تر است، به PRZ (پوشش ۱۰۰٪ موج ۴) رسیده اما به TMV نمی‌رسد${wedgeDetails ? ` (${wedgeDetails})` : ''}.`
              : 'موج ۵ بلندتر از موج ۳ شده (افزایش دامنه)؛ ساختار به آنتی‌ترمینال (قیف بازشونده) نزدیک‌تر است.',
            canBeSolvedByAlternate: w5CoversW4 && !isW5Short ? 'ANTI_TERMINAL' : undefined
          });

          const normTermParent = normalizeLabelAscii(parentWaveLabel);
          const termTail = normTermParent.replace(/موج|WAVE/g, '').replace(/[()VW\s]/g, '').split(/[→\.\/\-]/).pop() || '';
          if (termTail === '5' || termTail === '3') {
            rules.push({
              ruleId: 'TERMINAL_WAVE5_FORMATION',
              name: 'Terminal Location in Wave 5 vs Wave 3 (2.9)',
              nameFa: 'تشکیل ترمینال در موج ۵ (معمول) در برابر موج ۳ (نادر) — ۲.۹',
              type: 'STRUCTURE',
              passed: true,
              score: termTail === '5' ? 100 : 82,
              conceptId: 'C19',
              messageFa:
                termTail === '5'
                  ? 'تشکیل ترمینال در جایگاه استاندارد موج ۵ (پس از ۱-۲-۳-۴ ایده‌آل): انتظار اصلاح ۱۰۰٪ موج ۵ توسط موج A بعدی (سیگنال قوی بازگشت).'
                  : 'تشکیل ترمینال در موج ۳ ممکن است اما نادر می‌باشد (ترمینال‌ها معمولاً در موج ۵ شکل می‌گیرند).'
            });
          }
        } else if (pattern === 'ANTI_TERMINAL') {
          const isW5Extended = len5 > len3;
          const isW3TruncatedValid = len3 < len1 && len3 >= len5 - Math.max(len1, len5) * 0.001;
          const isBroadening = len5 > len3 && len3 >= len1 * 0.9;
          rules.push({
            ruleId: 'ANTI_TERMINAL_W5_EXT',
            name: 'Anti-Terminal Wave 5 Extension / Wave 3 Truncation & CB-Wave Coverage (2.7)',
            nameFa: 'کشیدگی موج ۵ / کوتاه‌شدگی غیرکوتاه‌ترین موج ۳ در آنتی‌ترمینال (۲-۷)',
            type: 'STRUCTURE',
            passed: (isW5Extended || isW3TruncatedValid) && w5CoversW4,
            score:
              isW5Extended && w5CoversW4
                ? isBroadening
                  ? 100
                  : 90
                : isW3TruncatedValid && w5CoversW4
                ? 86
                : 35,
            conceptId: 'C19',
            messageFa: !w5CoversW4
              ? 'خطای CB-Wave: موج ۵ پوشش ۱۰۰٪ موج ۴ را کامل نکرده است؛ شمارش اشتباه است.'
              : isW5Extended
              ? 'موج ۵ کشیدگی دارد (بزرگ‌تر از موج ۳) و رفتار قیف بازشونده آنتی‌ترمینال برقرار است.'
              : isW3TruncatedValid
              ? 'کوتاه‌شدگی موج ۳ نسبت به موج ۱ با رعایت قانون ۲ (موج ۳ بلندتر از ۵) و پوشش ۱۰۰٪ موج ۴ در آنتی‌ترمینال معتبر است (۲-۷).'
              : 'موج ۵ کشیدگی ندارد؛ الگوی ترمینال محتمل‌تر است.',
            canBeSolvedByAlternate: !isW5Extended && !isW3TruncatedValid ? 'TERMINAL' : undefined
          });
        } else if (pattern === 'IDEAL_CYCLE') {
          // 2.8 PRZ vs TMV check (T-6.20)
          const w3Ratio = len1 > 0 ? len3 / len1 : 1;
          const expectedTmvSpan = w3Ratio >= 2.618 ? len3 * 0.382 : w3Ratio >= 1.618 ? len3 * 0.618 : Math.min(len1, len3);
          if (expectedTmvSpan > 0 && len5 >= expectedTmvSpan * 0.999) {
            rules.push({
              ruleId: 'IDEAL_WAVE5_TMV_REACHED',
              name: 'Ideal Cycle Wave 5 Reaches TMV Target (2.8)',
              nameFa: 'رسیدن موج ۵ به هدف حرکت موج (TMV) در سیکل ایده‌آل (۲-۸)',
              type: 'FIBONACCI',
              passed: true,
              score: 100,
              conceptId: 'C08',
              messageFa: 'موج ۵ در سیکل ایده‌آل به هدف حرکت موج (TMV) رسیده است (همپوشانی PRZ و TMV).'
            });
          }

          // 2.9 Detect Terminal inside Wave 5 subwaves when Waves 1-4 are ideal (T-6.22)
          if (candles && candles.length >= 16) {
            const s4 = Math.max(0, Math.min(candles.length - 1, vertices[4].candleIndex));
            const s5 = Math.max(s4, Math.min(candles.length - 1, vertices[5].candleIndex));
            const w5Slice = candles.slice(s4, s5 + 1);
            if (w5Slice.length >= 10) {
              const rawSubPivs = PivotDetector.detectPivots(w5Slice, 1, 1, 0.35);
              const expectedStartType = isBull ? 'HIGH' : 'LOW';
              const subPivs: typeof rawSubPivs = [];
              for (const pv of rawSubPivs) {
                if (subPivs.length === 0) {
                  if (pv.type === expectedStartType) subPivs.push(pv);
                } else {
                  const last = subPivs[subPivs.length - 1];
                  if (pv.type !== last.type) {
                    subPivs.push(pv);
                  } else if (
                    (pv.type === 'HIGH' && pv.price > last.price) ||
                    (pv.type === 'LOW' && pv.price < last.price)
                  ) {
                    subPivs[subPivs.length - 1] = pv;
                  }
                }
              }
              if (subPivs.length >= 4) {
                const subPts = [
                  { price: p4 },
                  ...subPivs.slice(0, 4).map(p => ({ price: p.price })),
                  { price: p5 }
                ];
                const subLen1 = Math.abs(subPts[1].price - subPts[0].price);
                const subLen3 = Math.abs(subPts[3].price - subPts[2].price);
                const subLen5 = Math.abs(subPts[5].price - subPts[4].price);
                const subOverlap = evaluateWave4Overlap(subPts[1].price, subPts[4].price, subLen1, isBull);
                const subW5CoversW4 = isBull ? subPts[5].price >= subPts[3].price * 0.999 : subPts[5].price <= subPts[3].price * 1.001;
                if (subLen1 > 0 && subOverlap.hasOverlap && subLen5 <= subLen3 && subW5CoversW4) {
                  detectedW5TerminalInIdeal = true;
                  rules.push({
                    ruleId: 'IDEAL_WAVE5_TERMINAL_DETECTED',
                    name: 'Terminal Formed Inside Wave 5 of Ideal Cycle (2.9)',
                    nameFa: 'تشکیل ترمینال در موج ۵ یک سیکل ایده‌آل (۲-۹)',
                    type: 'STRUCTURE',
                    passed: true,
                    score: 96,
                    conceptId: 'C19',
                    messageFa:
                      'امواج ۱ تا ۴ ایده‌آل هستند اما در ریزموج‌های موج ۵ ساختار ترمینال (نقض قانون ۳ داخلی + کوتاه‌شدگی) تشکیل شده است؛ احتمال اصلاح ۱۰۰٪ موج ۵ توسط موج A بعدی بالاست.'
                  });
                }
              }
            }
          }
        }

        // 2.9 Post-Wave-5 Terminal Signal when Wave A (vertices[6]) is present (T-6.23)
        if ((pattern === 'TERMINAL' || detectedW5TerminalInIdeal) && vertices.length >= 7 && len5 > 0) {
          const p6 = vertices[6].price;
          const waveARetrace = isBull ? (p5 - p6) / len5 : (p6 - p5) / len5;
          if (waveARetrace > 0) {
            const covers100 = waveARetrace >= 0.999;
            w5TermSignalStrength = covers100 ? (isBull ? 'STRONG_SELL' : 'STRONG_BUY') : 'WEAK';
            rules.push({
              ruleId: 'TERMINAL_WAVE5_POST_SIGNAL',
              name: 'Post-Terminal Wave A 100% Retracement Signal (2.9)',
              nameFa: 'سیگنال اصلاح ۱۰۰٪ موج ۵ پس از ترمینال توسط موج A (۲-۹)',
              type: 'STRUCTURE',
              passed: true,
              score: covers100 ? 100 : 78,
              conceptId: 'C19',
              messageFa: covers100
                ? `${isBull ? 'سیگنال فروش قوی' : 'سیگنال خرید قوی'}: پس از ترمینال موج ۵، موج A بیش از ۱۰۰٪ (${Math.round(waveARetrace * 100)}٪) موج ۵ را اصلاح کرده است.`
                : `پس از ترمینال موج ۵، موج A فعلاً ${Math.round(waveARetrace * 100)}٪ (<۱۰۰٪) موج ۵ را اصلاح کرده است (ممکن اما سیگنال ضعیف‌تر).`
            });
          }
        }
      }

      // 4b. Wave Extension Detection (2.6 & 2.12) & Ideal Corrective Coverage (2.9) & Wave 4 Complexity (2.10)
      if (vertices.length >= 4 && len1 > 0) {
        const w2CoveredByW3 = isBull ? p3 > p1 : p3 < p1;
        const w4CoveredByW5 = vertices.length < 6 ? true : isBull ? p5 > p3 : p5 < p3;
        const allCorrectiveCovered = w2CoveredByW3 && w4CoveredByW5;
        rules.push({
          ruleId: 'IDEAL_CORRECTIVE_COVERAGE',
          name: 'Ideal 100% Corrective Wave Coverage Feature (2.9)',
          nameFa: 'ویژگی ایده‌آل (نه قانون): پوشش ۱۰۰٪ امواج اصلاحی (۲ و ۴)',
          type: 'SOFT',
          passed: allCorrectiveCovered,
          score: allCorrectiveCovered ? 100 : 74,
          conceptId: 'C08',
          messageFa: allCorrectiveCovered
            ? 'امواج اصلاحی (۲ و ۴) به‌طور کامل توسط امواج بعدی پوشش داده شده‌اند (ویژگی ایده‌آل برقرار است).'
            : !w2CoveredByW3
            ? 'ویژگی ایده‌آل برقرار نیست (نه قانون): موج ۲ هنوز ۱۰۰٪ پوشش داده نشده (به حالت غیرایده‌آل می‌رود؛ اگر ۱۰۰٪ موج ۱ شود ← نقض قانون ۱).'
            : 'ویژگی ایده‌آل برقرار نیست (نه قانون): موج ۴ توسط موج ۵ به‌طور کامل پوشش داده نشده (در حالت غیرایده‌آل ممکن است؛ ولی اگر موج ۴ به محدوده ۱ برسد ← نقض قانون ۳).'
        });
      }

      if (vertices.length >= 6 && len1 > 0 && len3 > 0 && len5 > 0) {
        const ext = this.detectWaveExtension(vertices, direction);
        const isDiag = pattern.includes('DIAGONAL');
        const minMotiveLen = Math.min(len1, len3, len5);
        const extendedLegs = [
          len1 > 1.618 * minMotiveLen ? 'موج ۱' : null,
          len3 > 1.618 * minMotiveLen ? 'موج ۳' : null,
          len5 > 1.618 * minMotiveLen ? 'موج ۵' : null
        ].filter(Boolean) as string[];
        const isDoubleExtension = !ext && extendedLegs.length >= 2;
        const w4EnteredW1 = evaluateWave4Overlap(p1, p4, len1, isBull).hasOverlap;

        if (isDoubleExtension) {
          rules.push({
            ruleId: 'WAVE_EXTENSION_CHECK',
            name: 'Wave Extension Uniqueness (Max 1 Extended Wave)',
            nameFa: 'محدودیت کشیدگی هم‌زمان دو موج (۲-۶)',
            type: 'SOFT',
            passed: false,
            score: 68,
            conceptId: 'C10',
            messageFa: `هشدار: کشیدگی هم‌زمان دو موج (${extendedLegs.join(' و ')}) دیده شد؛ در هر سیکل حداکثر یک موج می‌تواند ممتد باشد و شمارش نیاز به بازبینی دارد.`
          });
        } else if (ext) {
          const extLabel = ext === 'WAVE_1' ? 'موج ۱' : ext === 'WAVE_3' ? 'موج ۳' : 'موج ۵';
          const w3ExtWithW4Overlap = ext === 'WAVE_3' && w4EnteredW1 && pattern === 'IDEAL_CYCLE';
          const w2RetracePct = len1 > 0 ? (retrace2 / len1) * 100 : 100;
          const w4RetracePct = len3 > 0 ? (retrace4 / len3) * 100 : 100;
          const w3ToW1Pct = len1 > 0 ? (len3 / len1) * 100 : 0;
          const w5ToW3Pct = len3 > 0 ? (len5 / len3) * 100 : 0;

          const w1ExtConfirmed = ext === 'WAVE_1' && w2RetracePct <= 38.2 + 0.5;
          const w3ExtConfirmed = ext === 'WAVE_3' && w4RetracePct <= 38.2 + 0.5;
          const w3ExtSevere = ext === 'WAVE_3' && w3ToW1Pct > 261.8;
          const w5Danger200 = ext === 'WAVE_5' && w5ToW3Pct > 200;
          const w5Extreme2618 = ext === 'WAVE_5' && w5ToW3Pct > 261.8;

          const extDetailTag =
            ext === 'WAVE_1'
              ? w1ExtConfirmed
                ? 'WAVE_1_CONFIRMED_W2_LT_382'
                : 'WAVE_1_UNCONFIRMED_W2_GT_382'
              : ext === 'WAVE_3'
              ? w3ExtSevere
                ? 'WAVE_3_SEVERE_GT_2618'
                : w3ExtConfirmed
                ? 'WAVE_3_CONFIRMED_W4_LT_382'
                : 'WAVE_3_UNCONFIRMED_W4_GT_382'
              : w5Extreme2618
              ? 'WAVE_5_EXTREME_DANGER_GT_2618'
              : w5Danger200
              ? 'WAVE_5_DANGER_ALARM_GT_200'
              : 'WAVE_5_EXTENDED_GT_1618';

          rules.push({
            ruleId: 'WAVE_EXTENSION_CHECK',
            name: 'Wave Extension Detection & Session 18 Confirmation (C10 / Session 18 §2.2–2.7)',
            nameFa: 'تشخیص و تایید کشیدگی امواج (> ۱۶۱.۸٪ — جلسه ۱۸)',
            type: 'SOFT',
            passed: !isDiag && !w3ExtWithW4Overlap,
            score: isDiag
              ? 60
              : w3ExtWithW4Overlap
              ? 55
              : (ext === 'WAVE_1' && !w1ExtConfirmed) || (ext === 'WAVE_3' && !w3ExtConfirmed)
              ? 86
              : 100,
            conceptId: 'C10',
            details: extDetailTag,
            messageFa: isDiag
              ? `هشدار قطر: ${extLabel} کشیدگی دارد اما در الگوی قطر معمولاً امواج بدون کشیدگی و ضعیف هستند.`
              : w3ExtWithW4Overlap
              ? 'شرط مرزی ناممکن: موج ۳ ممتد است اما موج ۴ وارد محدوده ۱ شده است ← شمارش اشتباه است و باید بازبینی شود.'
              : ext === 'WAVE_1'
              ? w1ExtConfirmed
                ? `کشیدگی موج ۱ (نادر) با شرط جلسه ۱۸ تایید شد (اصلاح موج ۲ برابر ${w2RetracePct.toFixed(1)}٪ ≤ ۳۸.۲٪): موج ۳ کوتاه‌تر می‌شود، موج ۴ ممکن است وارد محدوده ۱ شود و موج ۵ کوتاه‌تر خواهد بود.`
                : `کشیدگی موج ۱ (نادر) شناسایی شد: موج ۳ کوتاه‌تر می‌شود، موج ۴ ممکن است وارد محدوده ۱ شود (نقض قانون ۳) و موج ۵ کوتاه‌تر خواهد بود (احتیاط جلسه ۱۸: اصلاح موج ۲ برابر ${w2RetracePct.toFixed(1)}٪ > ۳۸.۲٪ است).`
              : ext === 'WAVE_3'
              ? `کشیدگی ${w3ExtSevere ? 'شدید (> ۲۶۱.۸٪) ' : ''}موج ۳ (${w3ToW1Pct.toFixed(0)}٪ موج ۱) شناسایی شد: قانون ۲ خودکار رعایت و موج ۴ بالاتر از حریم ۱ متوقف شده است${
                  w3ExtConfirmed
                    ? ` (تایید جلسه ۱۸: اصلاح موج ۴ برابر ${w4RetracePct.toFixed(1)}٪ ≤ ۳۸.۲٪)`
                    : ` (احتیاط جلسه ۱۸: اصلاح موج ۴ برابر ${w4RetracePct.toFixed(1)}٪ > ۳۸.۲٪)`
                }؛ موج ۵ کوتاه‌تر و به TMV نمی‌رسد (سیو سود و Trailing Stop ضروری است).`
              : w5Extreme2618
              ? `زنگ خطر بسیار شدید کشیدگی موج ۵ (${w5ToW3Pct.toFixed(0)}٪ > ۲۶۱.۸٪ موج ۳ — جلسه ۱۸): احتمال ریزش شارپ قریب‌الوقوع بسیار بالاست؛ سیو سود فوری ضروری است.`
              : w5Danger200
              ? `زنگ خطر کشیدگی شدید موج ۵ (${w5ToW3Pct.toFixed(0)}٪ > ۲۰۰٪ موج ۳ — جلسه ۱۸): هر لحظه امکان ریزش شدید وجود دارد؛ سیو سود فوری توصیه می‌شود.`
              : `کشیدگی موج ۵ (${w5ToW3Pct.toFixed(0)}٪ > ۱۶۱.۸٪ موج ۳ — نادر) شناسایی شد: پس از پایان موج ۵ احتمال ریزش پرقدرت وجود دارد و سیو سود ضروری است.`
          });
        }
      }

      if (vertices.length >= 5) {
        const span2 = Math.max(1, Math.abs(vertices[2].candleIndex - vertices[1].candleIndex));
        const span4 = Math.max(1, Math.abs(vertices[4].candleIndex - vertices[3].candleIndex));
        const dur2 = Math.abs((vertices[2].timestamp || 0) - (vertices[1].timestamp || 0));
        const dur4 = Math.abs((vertices[4].timestamp || 0) - (vertices[3].timestamp || 0));
        let sub2Pivots = 0;
        let sub4Pivots = 0;
        if (candles && candles.length >= 12) {
          const slicePivots = (aIdx: number, bIdx: number) => {
            const s = Math.max(0, Math.min(candles.length - 1, Math.min(aIdx, bIdx)));
            const e = Math.max(s, Math.min(candles.length - 1, Math.max(aIdx, bIdx)));
            const slice = candles.slice(s, e + 1);
            return slice.length >= 6 ? PivotDetector.detectPivots(slice, 1, 1, 0.45).length : 0;
          };
          sub2Pivots = slicePivots(vertices[1].candleIndex, vertices[2].candleIndex);
          sub4Pivots = slicePivots(vertices[3].candleIndex, vertices[4].candleIndex);
        }

        const w2IsComplex = sub2Pivots >= 4 || span2 >= 10;
        const w4IsComplex = sub4Pivots >= 4 || span4 >= 10;
        const w4MoreTime = dur2 > 0 && dur4 > 0 ? dur4 >= dur2 * 0.85 : span4 >= span2 * 0.85;
        const w4IdealComplexity =
          span4 >= span2 * 0.55 && !(w2IsComplex && !w4IsComplex && span4 < span2 * 0.8);

        rules.push({
          ruleId: 'WAVE_4_COMPLEXITY_ALT',
          name: 'Wave 4 More Complex Than Wave 2 (Session 2.10)',
          nameFa: 'ویژگی ایده‌آل (نه قانون): موج ۴ پیچیده‌تر و زمان‌برتر از موج ۲',
          type: 'SOFT',
          passed: w4IdealComplexity,
          score: span4 >= span2 && (!w2IsComplex || w4IsComplex) ? 100 : w4IdealComplexity ? 84 : 58,
          conceptId: 'C08',
          messageFa:
            span4 >= span2 && w4MoreTime
              ? w2IsComplex && w4IsComplex
                ? `موج ۲ و موج ۴ هر دو ساختار پیچیده دارند (ممکن است؛ موج ۴ با ${span4} کندل ویژگی ایده‌آل را رعایت کرده است).`
                : `موج ۴ (${span4} کندل) از موج ۲ (${span2} کندل) کندل‌ها و زمان بیشتری دارد (ویژگی ایده‌آل الیوت برقرار است).`
              : w4IdealComplexity
              ? w2IsComplex && !w4IsComplex
                ? `موج ۲ پیچیده و موج ۴ ساده است (${span4} در برابر ${span2} کندل): ممکن است اما نادر؛ از کامل‌شدن موج ۴ مطمئن شوید.`
                : `موج ۲ و ۴ هر دو ساده و نزدیک‌به‌هم هستند (${span4} در برابر ${span2} کندل — در حالت مرزی مجاز است).`
              : `ویژگی ایده‌آل (نه قانون) برقرار نیست: موج ۲ (${span2} کندل) پیچیده‌تر/طولانی‌تر از موج ۴ (${span4} کندل) است ← احتمالاً موج ۴ هنوز کامل نشده یا در واقع موج ۲ جدیدی در کار است (شمارش بازبینی شود).`
        });
      }

      // 5. Fibonacci Proportions & Structural Guidelines (C08, C09, Session 7.7)
      if (vertices.length >= 3 && len1 > 0) {
        const fibRatio2 = retrace2 / len1;
        const isFib2Ideal = fibRatio2 >= 0.382 && fibRatio2 <= 0.65;
        const isShallow236 = fibRatio2 > 0 && fibRatio2 <= 0.242;
        const isAccel786 = fibRatio2 >= 0.76 && fibRatio2 <= 0.81;
        rules.push({
          ruleId: 'FIB_WAVE_2',
          name: 'Wave 2 Fibonacci Proportion',
          nameFa: 'تناسب فیبوناچی موج ۲ (ایده‌آل: ۵۰–۶۱.۸٪)',
          type: 'FIBONACCI',
          passed: isFib2Ideal,
          score: isFib2Ideal ? 100 : isAccel786 ? 86 : Math.max(30, Math.round(100 - Math.abs(fibRatio2 - 0.55) * 110)),
          conceptId: 'C09',
          messageFa: `اصلاح موج ۲ برابر ${(fibRatio2 * 100).toFixed(1)}٪ موج ۱ است (${
            isShallow236
              ? 'حدود ۲۳.۶٪ ← احتمال کشیدگی موج ۱'
              : isAccel786
              ? 'ناحیه ۷۸.۶٪: چرخش موج ۲ همراه با شتاب‌گیری و احتمال کشیدگی موج ۱'
              : isFib2Ideal
              ? 'محدوده مطلوب الیوت'
              : 'خارج از محدوده ایده‌آل'
          }).`
        });
      }

      if (vertices.length >= 4 && len1 > 0) {
        const w3MinEval = this.evaluateWave3MinRatio1618(len1, len3, vertices.length >= 6 ? len5 : 0, pattern);
        rules.push({
          ruleId: 'FIB_WAVE_3_EXT',
          name: 'Wave 3 Minimum 1.618 Extension Ratio (Sessions 12, 13 & 18)',
          nameFa: 'قدرت و حداقل نسبت ۱.۶۱۸ موج ۳ نسبت به موج ۱',
          type: 'FIBONACCI',
          passed: w3MinEval.passed,
          score: w3MinEval.score,
          conceptId: 'C10',
          details: w3MinEval.tier,
          messageFa: w3MinEval.messageFa
        });
        rules.push({
          ruleId: 'BAHARI_W3_MIN_1618',
          name: 'Advanced Elliott Strict Wave 3 >= 1.618 Wave 1 Rule (Sessions 12 & 13)',
          nameFa: 'قاعده سخت‌گیرانه جلسه ۱۲ و ۱۳ الیوت پیشرفته: حداقل نسبت ۱.۶۱۸ موج ۳ به موج ۱',
          type: options?.strictBahari1618 ? 'HARD' : 'STRUCTURE',
          passed: w3MinEval.passed,
          score: w3MinEval.score,
          conceptId: 'C10',
          details: w3MinEval.tier,
          messageFa: w3MinEval.messageFa,
          canBeSolvedByAlternate: !w3MinEval.passed
            ? w3MinEval.ratio < 1.0
              ? 'ZIGZAG'
              : 'LEADING_DIAGONAL'
            : undefined
        });
      }

      if (vertices.length >= 5 && len3 > 0) {
        const fibRatio4 = retrace4 / len3;
        const isFib4Ideal = fibRatio4 >= 0.236 && fibRatio4 <= 0.5;
        const isDeepOver50 = fibRatio4 > 0.5 + 1e-7;
        rules.push({
          ruleId: 'FIB_WAVE_4',
          name: 'Wave 4 Fibonacci Proportion',
          nameFa: 'تناسب فیبوناچی موج ۴ (مطلوب: ۲۳.۶–۳۸.۲٪)',
          type: 'FIBONACCI',
          passed: isFib4Ideal,
          score: isFib4Ideal ? 100 : 60,
          conceptId: 'C09',
          messageFa: `اصلاح موج ۴ برابر ${(fibRatio4 * 100).toFixed(1)}٪ موج ۳ است (${
            isDeepOver50
              ? 'بیش از ۵۰٪ موج ۳ ← احتمال اصلاح پیچیده‌تر (فلت / مثلث)'
              : 'مناسب'
          }).`
        });
      }

      if (vertices.length >= 6 && len3 > 0 && len5 < len3 - 1e-7 && !pattern.includes('DIAGONAL')) {
        rules.push({
          ruleId: 'WAVE_5_TRUNCATION_OR_TERMINAL',
          name: 'Wave 5 Shorter Than Wave 3 Heuristic',
          nameFa: 'نسبت موج ۵ کوتاه‌تر از موج ۳ (کوتاه‌شدگی / ترمینال)',
          type: 'SOFT',
          passed: true,
          score: 100,
          conceptId: 'C19',
          messageFa:
            pattern === 'TERMINAL'
              ? `موج ۵ (${Math.round(len5).toLocaleString()}) کوتاه‌تر از موج ۳ (${Math.round(len3).toLocaleString()}) است و شرط ترمینال را تایید می‌کند.`
              : `موج ۵ (${Math.round(len5).toLocaleString()}) کوتاه‌تر از موج ۳ (${Math.round(len3).toLocaleString()}) است ← احتمال کوتاه‌شدگی (Truncation) یا الگوی ترمینال.`
        });
      }
    }

    // Session 4.3 & 5.5: Absolute Bottom Formation Verification at Cycle Start
    if (!isCorrectivePattern && pattern !== 'ANTI_CYCLE' && vertices.length >= 3 && len1 > 0) {
      const startsAtChartOrigin = vertices[0].candleIndex <= 6;
      const w2BreaksOrigin = isBull ? p2 <= p0 : p2 >= p0;
      if (startsAtChartOrigin && w2BreaksOrigin) {
        rules.push({
          ruleId: 'ABSOLUTE_BOTTOM_STATUS',
          name: 'Absolute Bottom Formation Check (Session 4.3 / C14)',
          nameFa: 'تشکیل کف مطلق پیش از شروع شمارش (۴-۳)',
          type: 'HARD',
          passed: false,
          score: 0,
          conceptId: 'C14',
          messageFa: 'کف مطلق هنوز تشکیل نشده است: نمودار از موج ۱ شروع شده و موج ۲ آن را ۱۰۰٪ پوشش داده است؛ باید تا تثبیت کف جدید صبر کرد.'
        });
      }
    }

    // Session 2.7 / 2.10: Last wave of a trend has no same-degree correction (C17)
    if (
      (isCorrectivePattern && vertices.length >= 4) ||
      (!isCorrectivePattern && vertices.length >= 6)
    ) {
      const lastLbl = vertices[vertices.length - 1]?.label || '';
      rules.push({
        ruleId: 'LAST_WAVE_C17',
        name: 'Last Wave of Trend Boundary (C17)',
        nameFa: 'قانون آخرین موج روند (۲-۷ / C17)',
        type: 'STRUCTURE',
        passed: true,
        score: 100,
        conceptId: 'C17',
        messageFa: isCorrectivePattern
          ? `نقطه پایانی ${lastLbl} (موج C) آخرین موج روند اصلاحی است و اصلاح هم‌درجه ندارد؛ ساختار ۵موجی بعدی شروع روند جدید (موج ۱ سیکل بعد) محسوب می‌شود.`
          : `نقطه پایانی ${lastLbl} (موج ۵) آخرین موج این روند است و اصلاح هم‌درجه ندارد؛ ساختار سه‌موجی بعدی شروع روند جدید (موج A از سیکل بعدی) است، نه اصلاح موج ۵.`
      });
    }

    // Master Bahari Sessions 12 & 13 Strict Channeling Rule (Motive, Diagonals, Flats, Zigzag, Complex Combination)
    if (
      vertices.length >= 4 &&
      pattern !== 'TRIANGLE_CONVERGING' &&
      pattern !== 'TRIANGLE_EXPANDING' &&
      pattern !== 'ANTI_CYCLE'
    ) {
      const chEval = this.evaluateBahariChanneling(pattern, vertices, direction, candles);
      rules.push({
        ruleId: 'BAHARI_CHANNELING_S12_13',
        name: 'Advanced Elliott Strict Channeling Rule (Sessions 12 & 13)',
        nameFa: 'قاعده سخت‌گیرانه کانال‌بندی امواج (جلسات ۱۲ و ۱۳ الیوت پیشرفته)',
        type: pattern === 'FLAT_RUNNING' ? 'SOFT' : 'STRUCTURE',
        passed: chEval.passed,
        score: chEval.score,
        conceptId: 'C23',
        details: chEval.channelType,
        messageFa: chEval.detailsFa,
        canBeSolvedByAlternate: chEval.suggestedAlternative
      });
    }

    // Automatic Session 12 FlatPatternValidator (3-3-5 & B > 61.8% A) Rule Validator & Scenario Tree Flag
    const canEvaluateFlatFlag =
      vertices.length >= 3 &&
      (vertices.length <= 4 ||
        pattern === 'FLAT_REGULAR' ||
        pattern === 'FLAT_EXPANDED' ||
        pattern === 'FLAT_RUNNING' ||
        pattern === 'ZIGZAG' ||
        Boolean(options?.internalSubwaves));
    if (canEvaluateFlatFlag) {
      const flatValidation = this.FlatPatternValidator(
        pattern,
        vertices,
        direction,
        candles,
        options?.internalSubwaves
      );
      if (flatValidation.flag) {
        flatPatternFlag = flatValidation.flag;
      }
      if (flatValidation.rule) {
        rules.push(flatValidation.rule);
        if (
          flatValidation.isPotentialFlat &&
          flatValidation.flag &&
          flatValidation.rule.canBeSolvedByAlternate &&
          !suggestedAlternative
        ) {
          suggestedAlternative = flatValidation.flag.suggestedPattern;
          alternativeReason = flatValidation.flag.reasonFa;
        }
      }

      // Session 13 MarketTerminalValidator: flag Flat patterns whose terminal vertex sits at current market end-phase
      const marketTermValidation = this.MarketTerminalValidator(
        pattern,
        vertices,
        candles,
        flatPatternFlag
      );
      if (marketTermValidation.flag) {
        marketTerminalFlag = marketTermValidation.flag;
      }
      if (marketTermValidation.rule) {
        rules.push(marketTermValidation.rule);
      }
    }

    let unifiedDetection: UnifiedPatternDetectionReport | undefined;
    if (!options?.skipUnifiedDetection && vertices.length >= 3) {
      const prelimHardPassed = rules.filter(r => r.type === 'HARD').every(r => r.passed);
      unifiedDetection = this.detectUnifiedPatternsAndCorrectiveWaves(
        vertices,
        direction,
        parentRole,
        parentWaveLabel,
        candles,
        pattern,
        prelimHardPassed
      );

      // Add Corrective / Drawn Wave Type inspection rule for "ارزیابی قوانین"
      const cwList = unifiedDetection.correctiveWaves;
      const cwHasSevereWarning = cwList.some(c =>
        c.warningsFa.some(w => w.includes('نقض') || w.includes('منسوخ') || w.includes('پرریسک'))
      );
      const cwSummaryParts = cwList.map(c => `${c.labelFa}: ${c.typeLabelFa}`);
      rules.push({
        ruleId: 'CORRECTIVE_DRAWN_WAVE_TYPE',
        name: 'Corrective & Drawn Wave Type Inspection',
        nameFa: 'بررسی نوع موج اصلاحی و ساختار موج رسم‌شده',
        type: 'STRUCTURE',
        passed: true,
        score: cwHasSevereWarning ? 84 : 100,
        conceptId: 'C22',
        details: unifiedDetection.drawnWaveKind,
        messageFa:
          cwSummaryParts.length > 0
            ? `ساختار رسم‌شده (${unifiedDetection.drawnWaveKindLabelFa}) — ${cwSummaryParts.join(' | ')}`
            : `ساختار موج رسم‌شده: ${unifiedDetection.drawnWaveKindLabelFa} (${unifiedDetection.primaryPatternLabelFa})`,
        canBeSolvedByAlternate:
          cwList.find(c => c.legId === 'DRAWN_CORRECTIVE' && c.suggestedPattern && c.suggestedPattern !== pattern)
            ?.suggestedPattern
      });

      const autoMatchesOrValid =
        unifiedDetection.matchesSelectedPattern || unifiedDetection.selectedPatternStatus !== 'INVALID';
      rules.push({
        ruleId: 'AUTO_UNIFIED_PATTERN_MATCH',
        name: 'Unified Automatic Ideal / Non-Ideal Pattern Detection',
        nameFa: 'تشخیص یکپارچه و خودکار الگوهای ایده‌آل و غیرایده‌آل',
        type: 'STRUCTURE',
        passed: autoMatchesOrValid,
        score: unifiedDetection.matchesSelectedPattern ? 100 : autoMatchesOrValid ? 90 : 62,
        conceptId: 'C08',
        details: unifiedDetection.primaryDetectedPattern,
        messageFa: autoMatchesOrValid
          ? `تشخیص خودکار (${unifiedDetection.idealness === 'IDEAL' ? 'الگوی ایده‌آل' : 'الگوی غیرایده‌آل'}): ${unifiedDetection.primaryPatternLabelFa} — ${unifiedDetection.primarySubtypeLabelFa} · ساختار ${unifiedDetection.subwaveSignature} (اطمینان ${unifiedDetection.confidenceScore}٪).`
          : `الگوی انتخابی با ساختار رسم‌شده منطبق نیست؛ تشخیص خودکار (${unifiedDetection.idealness === 'IDEAL' ? 'ایده‌آل' : 'غیرایده‌آل'}): ${unifiedDetection.primaryPatternLabelFa} — ${unifiedDetection.primarySubtypeLabelFa} (امضای ${unifiedDetection.subwaveSignature}).`,
        canBeSolvedByAlternate:
          !unifiedDetection.matchesSelectedPattern && unifiedDetection.selectedPatternStatus === 'INVALID'
            ? unifiedDetection.primaryDetectedPattern
            : undefined
      });
    }

    // Score calculation: Hard rules cannot be compensated by soft guidelines (C08)
    const hardRules = rules.filter(r => r.type === 'HARD');
    const allHardPassed = hardRules.every(r => r.passed);

    const softRules = rules.filter(r => r.type !== 'HARD');
    const softAvg = softRules.length > 0 ? Math.round(softRules.reduce((a, b) => a + b.score, 0) / softRules.length) : 85;

    const validityScore = allHardPassed ? Math.max(75, softAvg) : 25;
    const idealnessScore = allHardPassed ? softAvg : 15;
    const confidenceScore = Math.round(validityScore * 0.6 + idealnessScore * 0.4);

    // Targets & Invalidation (P10) — Pattern & Phase Aware (synced with TMV/TargetProjectionEngine)
    const invalidationPrice = p0;
    const targets: TargetItem[] = [];

    if (len1 > 0) {
      const sign = isBull ? 1 : -1;
      const lastVert = vertices[vertices.length - 1];
      const totalNetSpan = Math.max(0.01, Math.abs(lastVert.price - p0));

      if (vertices.length === 2) {
        targets.push(
          {
            id: 'T_W2_618',
            label: 'هدف ۶۱.۸٪ موج ۲ (PRZ)',
            ratioLabel: '0.618 Ret W1',
            price: Math.round((p1 - sign * len1 * 0.618) * 10) / 10,
            descriptionFa: 'نسبت طلایی اصلاح موج ۲',
            type: 'FIB_RETRACEMENT',
            confidence: 90
          },
          {
            id: 'T_W2_786',
            label: 'هدف ۷۸.۶٪ موج ۲',
            ratioLabel: '0.786 Ret W1',
            price: Math.round((p1 - sign * len1 * 0.786) * 10) / 10,
            descriptionFa: 'حداکثر اصلاح پرشتاب موج ۲',
            type: 'FIB_RETRACEMENT',
            confidence: 80
          }
        );
      } else if (vertices.length === 3) {
        const ratioIdeal = isCorrectivePattern ? 1.0 : 1.618;
        const ratioExt = isCorrectivePattern ? 1.618 : 2.618;
        targets.push(
          {
            id: 'T_EXT_100',
            label: isCorrectivePattern ? 'هدف ۱۰۰٪ موج C' : 'هدف پایه ۱۰۰٪ موج ۳',
            ratioLabel: '1.000 Fib',
            price: Math.round((p2 + sign * len1 * 1.0) * 10) / 10,
            descriptionFa: 'برابری طول موج بعدی با موج اول',
            type: 'WAVE_EQUALITY',
            confidence: 84
          },
          {
            id: isCorrectivePattern ? 'T_C_IDEAL' : 'T_EXT_1618',
            label: isCorrectivePattern ? 'تارگت اکستنشن ۱.۶۱۸ موج C' : 'تارگت ایده‌آل ۱.۶۱۸ موج ۳',
            ratioLabel: `${ratioIdeal.toFixed(3)} Fib`,
            price: Math.round((p2 + sign * len1 * ratioIdeal) * 10) / 10,
            descriptionFa: 'هدف ایده‌آل موج ۳ یا C',
            type: 'FIB_EXTENSION',
            confidence: 92
          },
          {
            id: 'T_EXT_ALT',
            label: 'هدف ممتد جایگزین',
            ratioLabel: `${ratioExt.toFixed(3)} Fib`,
            price: Math.round((p2 + sign * len1 * ratioExt) * 10) / 10,
            descriptionFa: 'اکستنشن ممتد ساختار',
            type: 'FIB_EXTENSION',
            confidence: 72
          }
        );
      } else if (vertices.length === 4) {
        if (isCorrectivePattern) {
          targets.push(
            {
              id: 'T_C1_382',
              label: 'هدف اولیه موج ۱ جدید (۳۸.۲٪)',
              ratioLabel: '0.382 Ret (0→C)',
              price: Math.round((p3 - sign * totalNetSpan * 0.382) * 10) / 10,
              descriptionFa: 'اولین هدف چرخش پس از اتمام ساختار اصلاحی',
              type: 'FIB_RETRACEMENT',
              confidence: 85
            },
            {
              id: 'T_C1_618',
              label: 'هدف ۶۱.۸٪ بازگشت اصلاحی',
              ratioLabel: '0.618 Ret (0→C)',
              price: Math.round((p3 - sign * totalNetSpan * 0.618) * 10) / 10,
              descriptionFa: 'تأیید چرخش روند پس از اصلاح',
              type: 'FIB_RETRACEMENT',
              confidence: 89
            }
          );
        } else {
          targets.push(
            {
              id: 'T_W4_382',
              label: 'هدف کلاسیک ۳۸.۲٪ موج ۴',
              ratioLabel: '0.382 Ret W3',
              price: Math.round((p3 - sign * len3 * 0.382) * 10) / 10,
              descriptionFa: 'ناحیه استاندارد اصلاح موج ۴',
              type: 'FIB_RETRACEMENT',
              confidence: 91
            },
            {
              id: 'T_W4_500',
              label: 'مرز ۵۰٪ موج ۴',
              ratioLabel: '0.500 Ret W3',
              price: Math.round((p3 - sign * len3 * 0.5) * 10) / 10,
              descriptionFa: 'حداکثر اصلاح متعارف موج ۴',
              type: 'FIB_RETRACEMENT',
              confidence: 78
            }
          );
        }
      } else if (vertices.length === 5) {
        const w3Ratio = len3 / Math.max(0.01, len1);
        const w5Factor =
          pattern === 'TERMINAL'
            ? 0.618
            : w3Ratio >= 2.618
            ? 0.382
            : w3Ratio >= 1.618
            ? 0.618
            : 1.0;
        const baseSpan = pattern === 'TERMINAL' || w3Ratio >= 1.618 ? len3 : len1;
        targets.push(
          {
            id: 'T5_EQ',
            label: w3Ratio >= 1.618 ? 'هدف تعدیل‌شده موج ۵ (موج ۳ کشیده)' : 'تارگت برابری موج ۵ با موج ۱',
            ratioLabel: w3Ratio >= 1.618 ? `${w5Factor} W3` : '1.000 Fib W1',
            price: Math.round((p4 + sign * baseSpan * w5Factor) * 10) / 10,
            descriptionFa: 'هدف کلاسیک موج ۵ بر اساس قانون جفت‌ها',
            type: pattern === 'TERMINAL' ? 'TMV' : 'WAVE_EQUALITY',
            confidence: 88
          },
          {
            id: 'T5_0618_03',
            label: 'تارگت تلاقی ۰.۶۱۸ (۰←۳)',
            ratioLabel: '0.618 (0→3)',
            price: Math.round((p4 + sign * Math.max(0.01, Math.abs(p3 - p0)) * 0.618) * 10) / 10,
            descriptionFa: 'نسبت طلایی مسیر ۰ تا ۳ از کف موج ۴',
            type: 'FIB_EXTENSION',
            confidence: 86
          }
        );
      } else {
        // 6+ vertices (completed or completing Wave 5)
        if (pattern === 'TERMINAL') {
          targets.push(
            {
              id: 'T_TERM_W4',
              label: 'هدف بازگشت ۱۰۰٪ موج ۵ توسط موج A (محدوده موج ۴)',
              ratioLabel: '100% W5 / Wave 4 Base',
              price: Math.round(p4 * 10) / 10,
              descriptionFa: 'بازگشت سریع موج A برابر ۱۰۰٪ کل موج ۵ ترمینال به محدوده کف/سقف موج ۴ (۶-۹)',
              type: 'TMV',
              confidence: 92
            },
            {
              id: 'T_TERM_50',
              label: 'اصلاح ۵۰٪ کل ساختار ترمینال',
              ratioLabel: '0.500 Ret (0→5)',
              price: Math.round((lastVert.price - sign * totalNetSpan * 0.5) * 10) / 10,
              descriptionFa: 'هدف میانی اصلاح پس از ترمینال',
              type: 'FIB_RETRACEMENT',
              confidence: 82
            }
          );
        } else {
          targets.push(
            {
              id: 'T_A_382',
              label: 'هدف اصلی موج A (۳۸.۲٪ کل سیکل)',
              ratioLabel: '0.382 Ret (0→5)',
              price: Math.round((lastVert.price - sign * totalNetSpan * 0.382) * 10) / 10,
              descriptionFa: 'نخستین ناحیه بازگشتی اصلی پس از سیکل ۵ موجی',
              type: 'FIB_RETRACEMENT',
              confidence: 90
            },
            {
              id: 'T_ABC_500',
              label: 'هدف اصلاح کامل ۵۰٪ سیکل',
              ratioLabel: '0.500 Ret (0→5)',
              price: Math.round((lastVert.price - sign * totalNetSpan * 0.5) * 10) / 10,
              descriptionFa: 'ناحیه تعادل اصلاح متعاقب موج ۵',
              type: 'FIB_RETRACEMENT',
              confidence: 81
            }
          );
        }
      }
      targets.push({
        id: 'INV_LEVEL',
        label: 'سطح ابطال سناریو',
        ratioLabel: 'Invalidation',
        price: p0,
        descriptionFa: 'شکست مبدأ موج شمارش را باطل می‌کند',
        type: 'INVALIDATION',
        confidence: 100,
        isInvalidation: true
      });
    }

    const detectedExtension = this.detectWaveExtension(vertices, direction);
    const wave1ExtensionProbable =
      !isCorrectivePattern &&
      pattern !== 'ANTI_CYCLE' &&
      vertices.length >= 3 &&
      len1 > 0 &&
      retrace2 > 0 &&
      retrace2 / len1 <= 0.242;
    const wave4ComplexCorrectionProbable =
      !isCorrectivePattern &&
      pattern !== 'ANTI_CYCLE' &&
      vertices.length >= 5 &&
      len3 > 0 &&
      retrace4 / len3 > 0.5 + 1e-7;
    const wave5TruncationOrTerminalHint =
      !isCorrectivePattern &&
      pattern !== 'ANTI_CYCLE' &&
      vertices.length >= 6 &&
      len3 > 0 &&
      len5 < len3 - 1e-7;
    const wave5TerminalDetected =
      typeof detectedW5TerminalInIdeal !== 'undefined' && detectedW5TerminalInIdeal
        ? true
        : pattern === 'TERMINAL' && normalizeLabelAscii(parentWaveLabel).includes('5');
    const wave5TerminalSignalStrength: 'STRONG_SELL' | 'STRONG_BUY' | 'WEAK' | 'NONE' =
      typeof w5TermSignalStrength !== 'undefined' ? w5TermSignalStrength : 'NONE';
    const wave5TerminalWarning =
      wave5TerminalDetected ||
      (!isCorrectivePattern &&
        pattern === 'IDEAL_CYCLE' &&
        vertices.length >= 6 &&
        len3 > 0 &&
        len5 < len3 * 0.65 &&
        retrace4 / len3 >= 0.45);

    let mislabelingStatus: MislabelingStatus = 'CLEAN';
    let mislabelingReasonFa = 'ساختار موجی با تمامی قوانین سخت‌گیرانه سازگار است.';
    let relabelingScopeFa: string | undefined;

    if (!allHardPassed) {
      const r1Failed = hardRules.some(r => r.ruleId === 'CARDINAL_RULE_1' && !r.passed);
      const r2Failed = hardRules.some(r => r.ruleId === 'CARDINAL_RULE_2' && !r.passed);
      const r3Failed = hardRules.some(r => r.ruleId === 'CARDINAL_RULE_3' && !r.passed);
      const rCb5Failed = hardRules.some(r => r.ruleId === 'CB_WAVE5_COVERS_W4' && !r.passed);

      if (r2Failed) {
        mislabelingStatus = 'MISLABELING';
        const w5TriggeredR2 = len5 > len3 && len1 > len3;
        mislabelingReasonFa = w5TriggeredR2
          ? 'نقض قانون ۲ (موج ۵): ممکن است موج ۵ در واقع موج ۳ جدید بوده یا موج ۳ کوتاه‌ترین به‌نظررسیده موج ۱ باشد ← کل ساختار باید بازشمارش شود.'
          : 'نقض قانون ۲: شمارش اشتباه است؛ ممکن است موج ۳ کوتاه‌ترین به‌نظررسیده در واقع موج ۱ باشد و باید بازشمارش شود.';
        relabelingScopeFa =
          'فقط لیبل‌های درجه فعلی پاک و از نقطه شروع معتبر بازشمارش شوند؛ به لیبل‌های درجات بالاتر (W و V) آسیبی وارد نمی‌شود.';
      } else if (r1Failed) {
        mislabelingStatus = 'MISLABELING';
        mislabelingReasonFa =
          'نقض قانون ۱ در موج ۲: ممکن است موج ۱ در واقع موج A و موج ۲ موج B بوده یا الگوی آنتی‌سیکل (۳-۵) در جریان باشد ← کل سیکل درجه فعلی باید بازشمارش شود.';
        relabelingScopeFa =
          'پاک‌کردن و بازشمارش فقط در درجه فعلی (موج ۱ و ۲ ← A و B) انجام می‌شود و درجات بالاتر (W و V) بدون تغییر باقی می‌مانند.';
      } else if (r3Failed && !suggestedAlternative) {
        mislabelingStatus = 'MISLABELING';
        mislabelingReasonFa =
          'نقض قانون ۳ در موج ۴: ممکن است موج ۳ سه‌موجی بوده و موج ۴ یک موج ۲ جدید باشد ← موج ۳ و ۴ باید بازشمارش شوند (یا موج ۳ به‌عنوان موج ممتد بلندتر انتخاب شود).';
        relabelingScopeFa =
          'بازشمارش موج ۳ و ۴ تنها در درجه فعلی انجام می‌شود و لیبل‌های درجات بالاتر (W و V) دست‌نخورده می‌مانند.';
      } else if (r3Failed && suggestedAlternative) {
        mislabelingStatus = 'VALID_ALTERNATIVE';
        mislabelingReasonFa = `نقض قانون ۳ در ساختار کلی ایده‌آل ← تبدیل معتبر به ${PATTERN_LABELS_FA[suggestedAlternative].split('(')[0].trim()} (بدون جابجایی پیوت‌ها).`;
      } else if (rCb5Failed && !suggestedAlternative) {
        mislabelingStatus = 'MISLABELING';
        mislabelingReasonFa =
          'نقض قانون CB-Wave: موج ۵ نتوانسته ۱۰۰٪ موج ۴ را پوشش دهد ← شمارش اشتباه است و باید بازشمارش شود.';
        relabelingScopeFa =
          'اصلاح و بازشمارش فقط در درجه فعلی انجام می‌شود و لیبل‌های درجات بالاتر (W و V) بدون تغییر می‌مانند.';
      } else if (suggestedAlternative) {
        mislabelingStatus = 'VALID_ALTERNATIVE';
        mislabelingReasonFa = `نقض واقعی با الگوی جایگزین معتبر (${PATTERN_LABELS_FA[suggestedAlternative].split('(')[0].trim()}): ساختار بدون جابجایی پیوت با تبدیل الگو معتبر می‌شود.`;
      } else {
        mislabelingStatus = 'INVALID';
        mislabelingReasonFa = 'نقض قوانین ساختاری بدون الگوی جایگزین معتبر؛ نیاز به اصلاح لیبل‌ها و بازشمارش (Relabeling).';
        relabelingScopeFa =
          'اصلاح و پاک‌کردن لیبل‌ها محدود به درجه فعلی است و به درجات بالاتر (W و V) آسیبی نمی‌زند.';
      }
    }

    if (!nonIdealPatternFlag) {
      if (pattern === 'TERMINAL' || pattern === 'ANTI_TERMINAL' || pattern === 'ANTI_CYCLE') {
        nonIdealPatternFlag = {
          isNonIdeal: true,
          category: pattern,
          isDetected33333Diagonal: false,
          labelFa: `الگوی غیرآیده‌آل: ${PATTERN_LABELS_FA[pattern].split('(')[0].trim()}`,
          reasonFa: 'این الگو از ساختار سیکل ایده‌آل (۵-۳-۵-۳-۵ بدون هم‌پوشانی) تبعیت نمی‌کند و رفتار غیرایده‌آل دارد.'
        };
      } else if (pattern.includes('DIAGONAL')) {
        const diagCat: 'DIAGONAL' | 'ANTI_DIAGONAL' = pattern.includes('ANTI')
          ? 'ANTI_DIAGONAL'
          : 'DIAGONAL';
        nonIdealPatternFlag = {
          isNonIdeal: true,
          category: diagCat,
          isDetected33333Diagonal: false,
          labelFa:
            diagCat === 'ANTI_DIAGONAL'
              ? 'الگوی غیرآیده‌آل: آنتی‌قطر'
              : 'الگوی غیرآیده‌آل: قطر',
          reasonFa: 'الگوی قطر با ساختار سه‌موجی و ضعف روند (نسبت به سیکل ایده‌آل) شناخته می‌شود.'
        };
      }
    }

    return {
      patternType: pattern,
      direction,
      isValid: allHardPassed,
      validityScore,
      idealnessScore,
      confidenceScore,
      rules,
      suggestedAlternative,
      alternativeReason,
      targets,
      invalidationPrice,
      detectedExtension,
      mislabelingStatus,
      mislabelingReasonFa,
      relabelingScopeFa,
      wave5TerminalWarning,
      wave5TerminalDetected,
      wave5TerminalSignalStrength,
      wave1ExtensionProbable,
      wave4ComplexCorrectionProbable,
      wave5TruncationOrTerminalHint,
      nonIdealPatternFlag,
      flatPatternFlag,
      marketTerminalFlag,
      triangleReport,
      unifiedDetection
    };
  }

  /**
   * Session 2.9: Evaluates whether Wave 5 formed a Terminal and whether subsequent Wave A retraces >= 100% of Wave 5 (strong sell/buy signal).
   */
  public static evaluateWave5TerminalSignal(
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    candles?: Candle[],
    parentWaveLabel: string = ''
  ): {
    terminalInWave5: boolean;
    waveARetracementRatio: number;
    waveACovers100Pct: boolean;
    signalStrength: 'STRONG_SELL' | 'STRONG_BUY' | 'WEAK' | 'NONE';
    messageFa: string;
  } {
    const isBull = direction === 'BULLISH';
    const validation = this.validateStructure(
      parentWaveLabel.includes('5') ? 'TERMINAL' : 'IDEAL_CYCLE',
      vertices,
      direction,
      parentWaveLabel ? 'MOTIVE' : 'ROOT',
      parentWaveLabel,
      candles
    );
    const terminalInWave5 = Boolean(validation.wave5TerminalDetected);
    let waveARetracementRatio = 0;
    if (vertices.length >= 7) {
      const len5 = Math.abs(vertices[5].price - vertices[4].price);
      if (len5 > 0) {
        const retA = isBull ? vertices[5].price - vertices[6].price : vertices[6].price - vertices[5].price;
        waveARetracementRatio = cleanFloat(Math.max(0, retA / len5), 4);
      }
    } else if (candles && candles.length > 0 && vertices.length >= 6) {
      const len5 = Math.abs(vertices[5].price - vertices[4].price);
      const afterSlice = candles.slice(Math.min(candles.length, vertices[5].candleIndex + 1));
      if (len5 > 0 && afterSlice.length > 0) {
        const extremeAfter = isBull
          ? Math.min(...afterSlice.map(c => c.low))
          : Math.max(...afterSlice.map(c => c.high));
        const retA = isBull ? vertices[5].price - extremeAfter : extremeAfter - vertices[5].price;
        waveARetracementRatio = cleanFloat(Math.max(0, retA / len5), 4);
      }
    }
    const waveACovers100Pct = terminalInWave5 && waveARetracementRatio >= 0.999;
    const signalStrength: 'STRONG_SELL' | 'STRONG_BUY' | 'WEAK' | 'NONE' = !terminalInWave5
      ? 'NONE'
      : waveACovers100Pct
      ? isBull
        ? 'STRONG_SELL'
        : 'STRONG_BUY'
      : waveARetracementRatio > 0
      ? 'WEAK'
      : isBull
      ? 'STRONG_SELL'
      : 'STRONG_BUY';

    const messageFa = !terminalInWave5
      ? 'ترمینال در موج ۵ شناسایی نشد.'
      : waveACovers100Pct
      ? `${isBull ? 'سیگنال فروش قوی' : 'سیگنال خرید قوی'}: ترمینال در موج ۵ تشکیل شده و موج A برابر ${Math.round(waveARetracementRatio * 100)}٪ موج ۵ را اصلاح کرده است.`
      : waveARetracementRatio > 0
      ? `ترمینال در موج ۵ با اصلاح ${Math.round(waveARetracementRatio * 100)}٪ (<۱۰۰٪) موج A — سیگنال ضعیف‌تر.`
      : `ترمینال در موج ۵ تشکیل شده است؛ انتظار اصلاح ۱۰۰٪ موج ۵ توسط موج A بعدی (${isBull ? 'سیگنال فروش قوی' : 'سیگنال خرید قوی'}).`;

    return {
      terminalInWave5,
      waveARetracementRatio,
      waveACovers100Pct,
      signalStrength,
      messageFa
    };
  }

  /**
   * Session 4.6 (N6): Detect which motive wave (1, 3, or 5) is extended (> 161.8% of the other two waves).
   */
  public static detectWaveExtension(
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH'
  ): WaveExtensionTarget {
    if (vertices.length < 6) return null;
    const isBull = direction === 'BULLISH';
    const l1 = Math.max(0, isBull ? vertices[1].price - vertices[0].price : vertices[0].price - vertices[1].price);
    const l3 = Math.max(0, isBull ? vertices[3].price - vertices[2].price : vertices[2].price - vertices[3].price);
    const l5 = Math.max(0, isBull ? vertices[5].price - vertices[4].price : vertices[4].price - vertices[5].price);

    const k = 1.618;
    if (l3 > k * l1 && l3 > k * l5) return 'WAVE_3';
    if (l1 > k * l3 && l1 > k * l5) return 'WAVE_1';
    if (l5 > k * l1 && l5 > k * l3) return 'WAVE_5';
    return null;
  }

  /**
   * Session 4.3, 5.5 & Table 3 (Step 2): Evaluate Absolute Bottom (global low) and Valid Lows after complete cycles.
   */
  public static evaluateAbsoluteBottomAndValidLows(
    candles: Candle[],
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH'
  ): AbsoluteBottomEvaluation {
    if (candles.length < 10) {
      return {
        formed: false,
        absoluteBottomIdx: 0,
        absoluteBottomPrice: 0,
        validLowIdx: null,
        validLowInvalidated: false,
        boundaryIssuesFa: [
          candles.length === 0
            ? 'داده کندلی خالی است.'
            : `نمودار بدون کف مطلق مشخص (${candles.length} کندل < ۱۰ کندل؛ دیتای ناکافی): نمی‌توان شمارش کرد.`
        ],
        reasonFa:
          candles.length === 0
            ? 'داده کندلی برای تشخیص کف مطلق وجود ندارد.'
            : 'تعداد کندل‌ها کمتر از ۱۰ است و کف مطلق قابل اتکا برای شروع شمارش هنوز تشکیل نشده است.'
      };
    }

    const isBull = direction === 'BULLISH';
    let extremeIdx = 0;
    let extremePrice = isBull ? candles[0].low : candles[0].high;
    for (let i = 1; i < candles.length; i++) {
      const candidate = isBull ? candles[i].low : candles[i].high;
      if ((isBull && candidate < extremePrice) || (!isBull && candidate > extremePrice)) {
        extremePrice = candidate;
        extremeIdx = i;
      }
    }

    const boundaryIssuesFa: string[] = [];
    // Table 3.2: index == 0
    if (extremeIdx === 0) {
      boundaryIssuesFa.push('جدول ۳ (۲.۲): کف/سقف مطلق روی اولین کندل (index == 0) قرار دارد؛ داده مرجع قبلی وجود ندارد.');
    } else if (extremeIdx < 5) {
      // Table 3.1: index < 5
      boundaryIssuesFa.push(`جدول ۳ (۲.۱): کف/سقف مطلق در index ${extremeIdx} (< ۵) است؛ احتمال ناقص‌بودن تاریخچه پیشین وجود دارد.`);
    }

    // Table 3.3 & Guide §1.2: post_bottom[10:] break check
    const postSlice = candles.slice(extremeIdx);
    if (postSlice.length > 20) {
      const windowAfter10 = postSlice.slice(10);
      const brokePost = windowAfter10.some(c =>
        isBull ? c.low < extremePrice * 0.999 : c.high > extremePrice * 1.001
      );
      if (brokePost) {
        boundaryIssuesFa.push('جدول ۳ (۲.۳): کف مطلق در کندل‌های پس از شاخص ۱۰+ شکسته شده است؛ کف جدید مبنا قرار گیرد.');
      }
    }

    if (vertices.length >= 3) {
      const p0 = vertices[0].price;
      const p2 = vertices[2].price;
      const breached = isBull ? p2 <= p0 : p2 >= p0;
      if (vertices[0].candleIndex <= 6 && breached) {
        boundaryIssuesFa.push('جدول ۳ (۲.۵): موج ۲ پس از موج ۱ آغازین ۱۰۰٪ آن را پوشش داده و کف مطلق هنوز تشکیل نشده است.');
        return {
          formed: false,
          absoluteBottomIdx: extremeIdx,
          absoluteBottomPrice: extremePrice,
          validLowIdx: null,
          validLowInvalidated: true,
          boundaryIssuesFa,
          reasonFa: 'کف مطلق هنوز تثبیت نشده است؛ موج ۲ بیش از ۱۰۰٪ موج ۱ بازگشت داشته و باید منتظر کف جدید ماند.'
        };
      }
    }

    // Valid Low (کف معتبر): formed after a full 8-wave cycle (0..5..C => index 8) or provisionally at latest corrective low (W4 / W2)
    const hasFullEightWaves = vertices.length >= 9;
    const validLowVertexIdx = hasFullEightWaves ? 8 : vertices.length >= 5 ? 4 : vertices.length >= 3 ? 2 : null;
    const validLowIdx = validLowVertexIdx !== null ? vertices[validLowVertexIdx].candleIndex : null;

    // Check if Valid Low is invalidated by Wave 2 of the next cycle or trailing candles
    let validLowInvalidated = false;
    if (validLowVertexIdx !== null && validLowIdx !== null) {
      const vlVertPrice = vertices[validLowVertexIdx].price;
      const candleRefPrice =
        validLowIdx >= 0 && validLowIdx < candles.length
          ? isBull
            ? candles[validLowIdx].low
            : candles[validLowIdx].high
          : vlVertPrice;
      const vlPrice = Math.min(vlVertPrice, candleRefPrice);
      const nextVertsBreach = vertices
        .slice(validLowVertexIdx + 1)
        .some(v => (isBull ? v.price <= vlVertPrice * 0.999 : v.price >= vlVertPrice * 1.001));
      const futureSlice = validLowIdx < candles.length - 1 ? candles.slice(validLowIdx + 1) : [];
      const futureCandlesBreach = futureSlice.some(c =>
        isBull ? c.low < vlPrice * 0.998 : c.high > vlPrice * 1.002
      );
      if (nextVertsBreach || futureCandlesBreach) {
        validLowInvalidated = true;
        boundaryIssuesFa.push(
          'جدول ۳ (۲.۹): کف معتبر پس از سیکل توسط موج ۲/اصلاحی بعدی ۱۰۰٪ پوشش داده شده و باطل است (سیکل‌های بعدی باید از کف معتبر سالم شروع شوند).'
        );
      }
    }

    return {
      formed: extremeIdx > 0,
      absoluteBottomIdx: extremeIdx,
      absoluteBottomPrice: extremePrice,
      validLowIdx,
      validLowInvalidated,
      boundaryIssuesFa,
      reasonFa:
        validLowIdx !== null
          ? `کف مطلق (تنها یک‌بار در ابتدا) در کندل #${extremeIdx + 1} (${extremePrice.toLocaleString()}) و ${
              hasFullEightWaves ? 'کف معتبر پس از سیکل ۸موجی' : 'کف معتبر موقت'
            } در کندل #${validLowIdx + 1} ${validLowInvalidated ? '(پوشش ۱۰۰٪ و ابطال توسط موج بعدی)' : 'تثبیت شده است'}.`
          : `کف مطلق در کندل #${extremeIdx + 1} با قیمت ${extremePrice.toLocaleString()} شناسایی شد.`
    };
  }

  /**
   * 7-Tier Pattern Counting Priority per Session 16 & Step 3.4:
   * 1. Ideal -> 2. Diagonal -> 3. Terminal / Anti-Cycle -> 4. Zigzag -> 5. Flat -> 6. Triangle -> 7. Complex
   */
  public static getPatternPriorityRank(pattern: PatternFamily): number {
    switch (pattern) {
      case 'IDEAL_CYCLE':
        return 1;
      case 'LEADING_DIAGONAL':
      case 'ANTI_LEADING_DIAGONAL':
      case 'ENDING_DIAGONAL':
      case 'ANTI_DIAGONAL':
        return 2;
      case 'TERMINAL':
      case 'ANTI_TERMINAL':
      case 'ANTI_CYCLE':
        return 3;
      case 'ZIGZAG':
        return 4;
      case 'FLAT_REGULAR':
      case 'FLAT_EXPANDED':
      case 'FLAT_RUNNING':
        return 5;
      case 'TRIANGLE_CONVERGING':
      case 'TRIANGLE_EXPANDING':
        return 6;
      default:
        return 7;
    }
  }

  /**
   * Session 16 (§2.5 & §2.14): Evaluates whether the active scenario is placed
   * in the right position in the 7-tier Elliott counting priority hierarchy:
   * 1. Ideal Cycle -> 2. Diagonal -> 3. Terminal/Anti-Cycle -> 4. Zigzag -> 5. Flat -> 6. Triangle -> 7. Complex.
   * Flags a suggested warning whenever Complex Combination (rank 7) is selected while
   * a simpler valid pattern (e.g., Zigzag rank 4) is possible.
   */
  public static evaluatePriorityHierarchyStatus(
    scenario: WaveScenario,
    candles: Candle[] = [],
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = ''
  ): {
    currentPattern: PatternFamily;
    currentRank: number;
    currentLabelFa: string;
    recommendedPattern: PatternFamily;
    recommendedRank: number;
    recommendedLabelFa: string;
    status: 'OPTIMAL' | 'WARNING_SIMPLER_POSSIBLE' | 'WARNING_HIGHER_PRIORITY';
    isRightPosition: boolean;
    isComplexWithSimplerAlternative: boolean;
    simplerAlternatives: Array<{
      patternType: PatternFamily;
      rank: number;
      labelFa: string;
      status: 'VALID' | 'WARNING';
      confidenceScore: number;
    }>;
    badgeLabelFa: string;
    warningMessageFa: string | null;
    ladderSummaryFa: string;
  } {
    const PRIORITY_TIER_NAMES_FA: Record<number, string> = {
      1: 'سیکل ایده‌آل',
      2: 'الگوی قطر',
      3: 'ترمینال / آنتی‌سیکل',
      4: 'زیگزاگ',
      5: 'فلت',
      6: 'مثلث',
      7: 'ترکیبی'
    };
    const ladderSummaryFa =
      'سلسله‌مراتب اولویت الیوت پیشرفته: ۱.ایده‌آل ← ۲.قطر ← ۳.ترمینال/آنتی‌سیکل ← ۴.زیگزاگ ← ۵.فلت ← ۶.مثلث ← ۷.ترکیبی (آخرین راه‌حل)';

    const currentPattern = scenario.patternType;
    const currentRank = RulesEngine.getPatternPriorityRank(currentPattern);
    const currentLabelFa = PRIORITY_TIER_NAMES_FA[currentRank] || PATTERN_LABELS_FA[currentPattern];
    const resolvedParentLabel = parentWaveLabel || scenario.parentLegLabel || '';

    if (scenario.vertices.length < 3) {
      return {
        currentPattern,
        currentRank,
        currentLabelFa,
        recommendedPattern: currentPattern,
        recommendedRank: currentRank,
        recommendedLabelFa: currentLabelFa,
        status: 'OPTIMAL',
        isRightPosition: true,
        isComplexWithSimplerAlternative: false,
        simplerAlternatives: [],
        badgeLabelFa: `اولویت ${currentRank}/۷ · جایگاه صحیح`,
        warningMessageFa: null,
        ladderSummaryFa
      };
    }

    const evaluations = RulesEngine.evaluateAllPatterns(
      scenario.vertices,
      scenario.direction,
      parentRole,
      resolvedParentLabel,
      candles,
      currentPattern
    );

    const joinedLabels = scenario.vertices
      .map(v => normalizeLabelAscii(v.label || ''))
      .join(' ');
    const isCorrectiveShape =
      scenario.vertices.length <= 4 &&
      (parentRole === 'CORRECTIVE' || /\b[ABCWXY]\b/.test(joinedLabels));
    const isBullDir = scenario.direction === 'BULLISH';
    const p0Price = scenario.vertices[0]?.price ?? 0;
    const p2Price = scenario.vertices[2]?.price ?? 0;
    const w2BreachesOrigin =
      scenario.vertices.length >= 3 &&
      (isBullDir ? p2Price <= p0Price + 1e-6 : p2Price >= p0Price - 1e-6);
    const isMotive5Pattern = (p: PatternFamily) =>
      p === 'IDEAL_CYCLE' ||
      p === 'TERMINAL' ||
      p === 'ANTI_TERMINAL' ||
      p.includes('DIAGONAL');

    const viableCandidates = evaluations
      .filter(ev => {
        if (ev.status === 'INVALID') return false;
        if (ev.patternType === 'FLAT_RUNNING') return false;
        if (isCorrectiveShape && isMotive5Pattern(ev.patternType)) return false;
        if (ev.patternType === 'ANTI_CYCLE' && (isCorrectiveShape || parentRole === 'CORRECTIVE') && !w2BreachesOrigin) {
          return false;
        }
        if (
          (ev.patternType === 'TRIANGLE_CONVERGING' ||
            ev.patternType === 'TRIANGLE_EXPANDING') &&
          RulesEngine.isInvalidTriangle(
            { ...scenario, patternType: ev.patternType },
            candles,
            { parentRole, parentWaveLabel: resolvedParentLabel }
          )
        ) {
          return false;
        }
        return true;
      })
      .map(ev => ({
        patternType: ev.patternType,
        rank: RulesEngine.getPatternPriorityRank(ev.patternType),
        labelFa: ev.shortLabelFa,
        status: ev.status as 'VALID' | 'WARNING',
        confidenceScore: ev.confidenceScore,
        isBestFit: ev.isBestFit
      }))
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        if (a.status !== b.status) return a.status === 'VALID' ? -1 : 1;
        return b.confidenceScore - a.confidenceScore;
      });

    const currentEval = evaluations.find(e => e.patternType === currentPattern);
    const simplerAlternatives = viableCandidates.filter(c => c.rank < currentRank);

    if (currentRank === 7) {
      const bestSimpler =
        simplerAlternatives.find(c => c.status === 'VALID' && c.isBestFit) ||
        simplerAlternatives.find(c => c.status === 'VALID') ||
        simplerAlternatives.find(c => c.confidenceScore >= 58);

      if (bestSimpler) {
        const warningMessageFa = `هشدار اولویت: در حال استفاده از ترکیبی (رتبه ۷) هستید در حالی که الگوی ساده‌تر «${bestSimpler.labelFa}» (رتبه ${bestSimpler.rank}) ممکن است.`;
        return {
          currentPattern,
          currentRank,
          currentLabelFa,
          recommendedPattern: bestSimpler.patternType,
          recommendedRank: bestSimpler.rank,
          recommendedLabelFa: bestSimpler.labelFa,
          status: 'WARNING_SIMPLER_POSSIBLE',
          isRightPosition: false,
          isComplexWithSimplerAlternative: true,
          simplerAlternatives,
          badgeLabelFa: `رتبه ۷/۷ (ترکیبی) · ساده‌تر ممکن: ${bestSimpler.labelFa} (${bestSimpler.rank})`,
          warningMessageFa,
          ladderSummaryFa
        };
      }
    }

    const strictHigherValid = simplerAlternatives.find(
      c =>
        c.status === 'VALID' &&
        (c.isBestFit ||
          currentEval?.status === 'INVALID' ||
          (currentEval?.status === 'WARNING' && c.confidenceScore >= (currentEval.confidenceScore || 0)) ||
          (c.rank === 1 && currentRank > 1))
    );

    if (strictHigherValid) {
      const warningMessageFa = `اولویت بالاتر موجود است: «${strictHigherValid.labelFa}» (رتبه ${strictHigherValid.rank}) بر «${currentLabelFa}» (رتبه ${currentRank}) مقدم است.`;
      return {
        currentPattern,
        currentRank,
        currentLabelFa,
        recommendedPattern: strictHigherValid.patternType,
        recommendedRank: strictHigherValid.rank,
        recommendedLabelFa: strictHigherValid.labelFa,
        status: 'WARNING_HIGHER_PRIORITY',
        isRightPosition: false,
        isComplexWithSimplerAlternative: false,
        simplerAlternatives,
        badgeLabelFa: `اولویت ${currentRank}/۷ · پیشنهاد بالاتر: ${strictHigherValid.labelFa} (${strictHigherValid.rank})`,
        warningMessageFa,
        ladderSummaryFa
      };
    }

    return {
      currentPattern,
      currentRank,
      currentLabelFa,
      recommendedPattern: currentPattern,
      recommendedRank: currentRank,
      recommendedLabelFa: currentLabelFa,
      status: 'OPTIMAL',
      isRightPosition: true,
      isComplexWithSimplerAlternative: false,
      simplerAlternatives,
      badgeLabelFa: `اولویت ${currentRank}/۷ (${currentLabelFa}) · جایگاه صحیح`,
      warningMessageFa: null,
      ladderSummaryFa
    };
  }

  /**
   * Session 16 (§2.6): Computes analysis credibility score (1..100) based on
   * Complex pattern usage. Higher count or chained complexity strictly lowers
   * the credibility score because only ~1% of traders (~1,000 of 100,000 total /
   * 20,000 Elliotticians) recognize complex patterns.
   */
  public static evaluateAnalysisConfidence(
    activeScenario: WaveScenario,
    scenarios: WaveScenario[] = []
  ): {
    score: number; // 1..100
    complexScenarioCount: number;
    effectiveComplexUnits: number;
    credibilityTier: 'HIGH' | 'MEDIUM' | 'LOW';
    tierLabelFa: string;
    publicVisibilityPct: number;
    summaryFa: string;
    statsTooltipFa: string;
    analystFunnel: Array<{ labelFa: string; countFa: string; shareFa: string }>;
  } {
    const activeList = (scenarios.length > 0 ? scenarios : [activeScenario]).filter(
      sc => !sc.isDiscarded
    );
    const uniqueById = new Map<string, WaveScenario>();
    uniqueById.set(activeScenario.id, activeScenario);
    for (const sc of activeList) {
      uniqueById.set(sc.id, sc);
    }
    const allConsidered = Array.from(uniqueById.values());

    const isComplexScenario = (sc: WaveScenario): boolean => {
      if (sc.patternType === 'COMPLEX_COMBINATION') return true;
      const sig = sc.metadata?.complexSignature;
      if (sig && sig.includes('-X-')) return true;
      const labels = sc.vertices.map(v => normalizeLabelAscii(v.label || ''));
      return labels.includes('W') && labels.includes('X') && labels.includes('Y');
    };

    const complexScenarios = allConsidered.filter(isComplexScenario);
    const complexScenarioCount = complexScenarios.length;

    let extraChainPenaltyUnits = 0;
    for (const sc of complexScenarios) {
      const sig = sc.metadata?.complexSignature;
      if (sig) {
        const evalSig = PatternEngines.evaluateComplexCombinationSignature(sig);
        if (evalSig.parts.length >= 3) {
          extraChainPenaltyUnits += evalSig.parts.length - 2;
        }
      } else if (sc.vertices.length >= 6) {
        const labels = sc.vertices.map(v => normalizeLabelAscii(v.label || ''));
        if (labels.some(l => l === 'X2' || l === 'XX' || l === 'Z')) {
          extraChainPenaltyUnits += 1;
        }
      }
    }

    const effectiveComplexUnits = complexScenarioCount + extraChainPenaltyUnits;
    const activeIsComplex = isComplexScenario(activeScenario);
    const hasSimpleValidCounterpart = allConsidered.some(
      sc => !isComplexScenario(sc) && !sc.rulesResults?.some(r => r.type === 'HARD' && !r.passed)
    );

    const baseScore =
      activeScenario.patternType === 'IDEAL_CYCLE'
        ? 96
        : activeScenario.patternType.includes('DIAGONAL') ||
          activeScenario.patternType === 'ZIGZAG'
        ? 92
        : 88;

    let rawScore = baseScore;
    if (effectiveComplexUnits > 0) {
      // First complex usage cuts ~38 points; each extra complex scenario/chain cuts 18 points
      const firstPenalty = activeIsComplex ? 40 : 28;
      const additionalPenalty = Math.max(0, effectiveComplexUnits - 1) * 18;
      const confirmationBonus = activeIsComplex && hasSimpleValidCounterpart ? 6 : 0;
      rawScore = baseScore - firstPenalty - additionalPenalty + confirmationBonus;
    }

    const score = Math.max(1, Math.min(100, Math.round(rawScore)));
    const credibilityTier: 'HIGH' | 'MEDIUM' | 'LOW' =
      score >= 75 ? 'HIGH' : score >= 45 ? 'MEDIUM' : 'LOW';

    const tierLabelFa =
      credibilityTier === 'HIGH'
        ? 'اعتبار بالا (شمارش ساده و عمومی)'
        : credibilityTier === 'MEDIUM'
        ? 'اعتبار متوسط (ترکیبی با تأیید ساده)'
        : 'اعتبار پایین (استفاده زیاد از ترکیبی)';

    const publicVisibilityPct =
      complexScenarioCount === 0 ? 80 : hasSimpleValidCounterpart && complexScenarioCount === 1 ? 25 : 1;

    const summaryFa =
      complexScenarioCount === 0
        ? 'شمارش بدون الگوی ترکیبی است و بیشترین هم‌راستایی با دید عمومی معامله‌گران را دارد.'
        : `تعداد ${complexScenarioCount} الگوی ترکیبی شناسایی شد؛ افزایش الگوهای ترکیبی باعث کاهش هم‌گرایی با محدوده‌های عمومی بازار می‌شود.`;

    const statsTooltipFa =
      'آمار مستند جلسه ۱۶: از ۱۰۰,۰۰۰ معامله‌گر بازار، ۲۰,۰۰۰ نفر الیوت‌کار هستند، ۱۰,۰۰۰ نفر تحلیل کامل انجام می‌دهند و تنها ۱,۰۰۰ نفر (۱٪ کل معامله‌گران) به الگوهای ترکیبی می‌رسند؛ بنابراین شمارش‌های ساده‌تر اعتبار عمومی بسیار بالاتری دارند.';

    const analystFunnel = [
      { labelFa: 'کل معامله‌گران', countFa: '۱۰۰,۰۰۰ نفر', shareFa: '۱۰۰٪' },
      { labelFa: 'تحلیلگران الیوت‌کار', countFa: '۲۰,۰۰۰ نفر', shareFa: '۲۰٪' },
      { labelFa: 'تحلیلگران کامل', countFa: '۱۰,۰۰۰ نفر', shareFa: '۱۰٪' },
      { labelFa: 'ترکیبی‌کاران', countFa: '۱,۰۰۰ نفر', shareFa: '۱٪' }
    ];

    return {
      score,
      complexScenarioCount,
      effectiveComplexUnits,
      credibilityTier,
      tierLabelFa,
      publicVisibilityPct,
      summaryFa,
      statsTooltipFa,
      analystFunnel
    };
  }

  /**
   * Automatically discovers all plausible scenarios (Ideal, Partial Developing, Terminal, Diagonal, Corrective, etc.)
   * for a given candle slice, starting anchor index, degree, and optional parent role.
   */
  public static generateCandidateScenarios(
    candles: Candle[],
    timeframe: string,
    degree: WaveDegree,
    startIndex: number = 0,
    parentRole: WaveRole = 'ROOT',
    parentDirection: WaveDirection = 'BULLISH',
    parentNodeId?: string,
    parentLegLabel?: string,
    endIndex?: number
  ): WaveScenario[] {
    if (candles.length < 10) return [];

    const numericStart = typeof startIndex === 'number' && Number.isFinite(startIndex) ? startIndex : 0;
    const numericEnd = typeof endIndex === 'number' && Number.isFinite(endIndex) ? endIndex : undefined;
    const safeStart = Math.max(0, Math.min(candles.length - 8, numericStart));
    const safeEnd =
      numericEnd !== undefined
        ? Math.max(safeStart + 6, Math.min(candles.length - 1, numericEnd))
        : candles.length - 1;
    const sliced = candles.slice(safeStart, safeEnd + 1);
    const adaptiveWin = Math.min(
      getPivotWindowForTimeframe(timeframe),
      Math.max(2, Math.floor(sliced.length / 8))
    );
    const pivots = PivotDetector.detectPivots(sliced, adaptiveWin, adaptiveWin, 0.8);

    const startPrice = sliced[0].low;
    const endIdx = safeEnd;
    const endPrice = candles[endIdx].close;
    const inferredDir: WaveDirection =
      parentRole === 'ROOT' ? (endPrice >= startPrice ? 'BULLISH' : 'BEARISH') : parentDirection;
    const isBull = inferredDir === 'BULLISH';

    const pickPeak = (from: number, to: number, type: 'HIGH' | 'LOW') => {
      const f = Math.max(0, Math.min(candles.length - 1, from));
      const t = Math.max(f, Math.min(candles.length - 1, to));
      let bestIdx = f;
      let bestPrice = type === 'HIGH' ? candles[f].high : candles[f].low;
      for (let i = f; i <= t; i++) {
        if (type === 'HIGH' && candles[i].high > bestPrice) {
          bestPrice = candles[i].high;
          bestIdx = i;
        } else if (type === 'LOW' && candles[i].low < bestPrice) {
          bestPrice = candles[i].low;
          bestIdx = i;
        }
      }
      return { idx: bestIdx, price: bestPrice };
    };

    const extractAlternatingSwings = (
      fromIdx: number,
      toIdx: number,
      startType: 'HIGH' | 'LOW',
      minAmpFraction: number = 0
    ): Array<{ idx: number; price: number; type: 'HIGH' | 'LOW'; strength: number }> => {
      const f = Math.max(0, Math.min(candles.length - 1, fromIdx));
      const t = Math.max(f, Math.min(candles.length - 1, toIdx));
      const subSlice = candles.slice(f, t + 1);
      if (subSlice.length < 4) return [];

      const localWin = Math.min(
        getPivotWindowForTimeframe(timeframe),
        Math.max(1, Math.floor(subSlice.length / 10))
      );
      let rawPivs = PivotDetector.detectPivots(subSlice, localWin, localWin, 0.65);
      if (rawPivs.length < 4 && localWin > 2) {
        const midWin = Math.max(2, Math.floor(localWin / 2));
        rawPivs = PivotDetector.detectPivots(subSlice, midWin, midWin, 0.45);
      }
      if (rawPivs.length < 4) {
        rawPivs = PivotDetector.detectPivots(subSlice, 1, 1, 0.35);
      }
      if (rawPivs.length < 4) {
        rawPivs = PivotDetector.detectPivots(subSlice, 1, 1, 0.12);
      }

      let sliceHigh = -Infinity;
      let sliceLow = Infinity;
      for (let i = 0; i < subSlice.length; i++) {
        if (subSlice[i].high > sliceHigh) sliceHigh = subSlice[i].high;
        if (subSlice[i].low < sliceLow) sliceLow = subSlice[i].low;
      }
      const totalHeight = Math.max(1e-8, sliceHigh - sliceLow);
      const minAmp = totalHeight * Math.max(0, minAmpFraction);

      const stream: Array<{ idx: number; price: number; type: 'HIGH' | 'LOW'; strength: number }> = [];
      for (const p of rawPivs) {
        const gIdx = f + p.index;
        if (gIdx <= f || gIdx >= t) continue;
        if (stream.length === 0 && p.type === startType) {
          continue;
        }
        const prev = stream[stream.length - 1];
        if (!prev) {
          stream.push({ idx: gIdx, price: p.price, type: p.type, strength: p.strength });
        } else if (prev.type === p.type) {
          const better =
            (p.type === 'HIGH' && p.price > prev.price) ||
            (p.type === 'LOW' && p.price < prev.price);
          if (better) {
            stream[stream.length - 1] = { idx: gIdx, price: p.price, type: p.type, strength: p.strength };
          }
        } else {
          if (minAmp > 0 && Math.abs(p.price - prev.price) < minAmp) {
            continue;
          }
          stream.push({ idx: gIdx, price: p.price, type: p.type, strength: p.strength });
        }
      }
      return stream;
    };

    // Evaluates Bahari C11 (3-candle rule) & C13 (degree proportionality) structural harmony for a candidate vertex sequence
    const scoreBahariGeometryHarmony = (verts: WaveVertex[], windowSpan: number): number => {
      if (verts.length < 3) return 0;
      const barSpans: number[] = [];
      const priceMoves: number[] = [];
      let totalHeight = 0;
      let minP = Infinity;
      let maxP = -Infinity;
      for (let i = 0; i < verts.length; i++) {
        if (verts[i].price < minP) minP = verts[i].price;
        if (verts[i].price > maxP) maxP = verts[i].price;
        if (i > 0) {
          barSpans.push(Math.max(1, verts[i].candleIndex - verts[i - 1].candleIndex));
          priceMoves.push(Math.abs(verts[i].price - verts[i - 1].price));
        }
      }
      totalHeight = Math.max(1e-8, maxP - minP);
      let bonus = 0;

      // C11: Prefer legs with >= 3 candles when the window is wide enough to support them
      if (windowSpan >= barSpans.length * 3) {
        const qualifiedLegs = barSpans.filter(b => b >= 3).length;
        bonus += Math.round((qualifiedLegs / barSpans.length) * 6);
        const crampedLegs = barSpans.filter(b => b < 2).length;
        bonus -= crampedLegs * 3;
      }

      // C13: Penalize severe time distortion (> 6.5x ratio) or micro-noise legs (< 5% of leg height)
      const minBar = Math.min(...barSpans);
      const maxBar = Math.max(...barSpans);
      if (minBar > 0 && maxBar / minBar > 6.5) {
        bonus -= 4;
      }
      const tinyPriceLegs = priceMoves.filter(m => m / totalHeight < 0.05).length;
      bonus -= tinyPriceLegs * 4;

      return bonus;
    };

    const isBoundedChild = endIndex !== undefined;
    const span = safeEnd - safeStart;
    const v0 = isBoundedChild
      ? { idx: safeStart, price: isBull ? candles[safeStart].low : candles[safeStart].high }
      : pickPeak(safeStart, Math.min(safeEnd, safeStart + 2), isBull ? 'LOW' : 'HIGH');

    const mkScenario = (
      id: string,
      name: string,
      color: string,
      patternType: PatternFamily,
      verts: WaveVertex[],
      currentWave: string,
      isPartial: boolean,
      isPrimary: boolean,
      dir: WaveDirection = inferredDir,
      lightweight = false
    ): WaveScenario => {
      const val = this.validateStructure(
        patternType,
        verts,
        dir,
        parentRole,
        parentLegLabel || '',
        candles,
        lightweight ? { skipUnifiedDetection: true, skipSequenceValidation: true } : undefined
      );
      const baseScenario: WaveScenario = {
        id,
        name,
        color,
        isPrimary,
        isLocked: false,
        isSelectedForTree: isPrimary,
        isPartial,
        patternType,
        degree,
        direction: dir,
        vertices: verts,
        currentWave,
        completionPercentage: isPartial ? Math.round((verts.length / 6) * 100) : 95,
        validityScore: val.validityScore,
        idealnessScore: val.idealnessScore,
        confidenceScore: val.confidenceScore,
        invalidationPrice: val.invalidationPrice,
        targets: val.targets,
        rulesResults: val.rules,
        source: 'AI',
        timeframe,
        parentNodeId,
        parentLegLabel
      };
      return this.withScenarioValidationMetadata(baseScenario, val, candles);
    };

    const makeVert = (label: string, idx: number, price: number, confirmed = true): WaveVertex => ({
      label,
      candleIndex: idx,
      price,
      timestamp: candles[idx]?.timestamp ?? Date.now(),
      isConfirmed: confirmed
    });

    const prefix = degree === 'SUPER_CYCLE' ? 'V' : degree === 'CYCLE' ? 'W' : '';
    const fmt = (lbl: string) => (degree === 'INTERMEDIATE' ? `(${lbl})` : `${prefix}${lbl}`);

    // Reusable corrective builder across ZIGZAG, FLAT_REGULAR, FLAT_EXPANDED, FLAT_RUNNING,
    // TRIANGLE_CONVERGING, TRIANGLE_EXPANDING, and COMPLEX_COMBINATION (W-X-Y & W-X-Y-XX-Z)
    const buildCorrectiveSuite = (
      anchorStart: number,
      anchorEnd: number,
      corrDir: WaveDirection,
      contextTag: 'CHILD' | 'FULL_ROOT' | 'CORRECTION_PHASE',
      buildOpts?: { skipHeavyValidation?: boolean }
    ): WaveScenario[] => {
      const out: WaveScenario[] = [];
      const corrSpan = anchorEnd - anchorStart;
      if (corrSpan < 4) return out;
      const isLightweight = Boolean(buildOpts?.skipHeavyValidation);

      const isCorrBull = corrDir === 'BULLISH';
      const originType: 'HIGH' | 'LOW' = isCorrBull ? 'LOW' : 'HIGH';
      const oppType: 'HIGH' | 'LOW' = isCorrBull ? 'HIGH' : 'LOW';
      const maxInt = isBoundedChild && contextTag === 'CHILD' ? Math.max(anchorStart + 1, anchorEnd - 1) : anchorEnd;

      const c0 =
        isBoundedChild && contextTag === 'CHILD'
          ? { idx: anchorStart, price: isCorrBull ? candles[anchorStart].low : candles[anchorStart].high }
          : contextTag === 'CORRECTION_PHASE'
          ? { idx: anchorStart, price: isCorrBull ? candles[anchorStart].low : candles[anchorStart].high }
          : pickPeak(anchorStart, Math.min(anchorEnd - 3, anchorStart + 2), originType);

      const cEnd =
        isBoundedChild && contextTag === 'CHILD'
          ? { idx: anchorEnd, price: isCorrBull ? candles[anchorEnd].high : candles[anchorEnd].low }
          : pickPeak(Math.max(c0.idx + 3, anchorEnd - 3), anchorEnd, oppType);

      const segSpan = Math.max(4, cEnd.idx - c0.idx);
      const interiorEnd = Math.min(maxInt, Math.max(c0.idx + 2, cEnd.idx - 1));
      const swings = extractAlternatingSwings(c0.idx, cEnd.idx, originType, 0);
      const structuralSwingsMid = extractAlternatingSwings(c0.idx, cEnd.idx, originType, 0.08);
      const structuralSwingsMacro = extractAlternatingSwings(c0.idx, cEnd.idx, originType, 0.16);

      // Proportional baseline A-B-C across classic Bahari corrective time ratios
      const aBaseRaw = pickPeak(
        c0.idx + Math.max(1, Math.round(segSpan * 0.14)),
        Math.min(interiorEnd - 1, c0.idx + Math.max(2, Math.round(segSpan * 0.45))),
        oppType
      );
      const aBase = { ...aBaseRaw, idx: Math.max(c0.idx + 1, Math.min(interiorEnd - 1, aBaseRaw.idx)) };
      const bBaseRaw = pickPeak(
        aBase.idx + 1,
        Math.min(interiorEnd, Math.max(aBase.idx + 2, c0.idx + Math.round(segSpan * 0.72))),
        originType
      );
      const bBase = { ...bBaseRaw, idx: Math.max(aBase.idx + 1, Math.min(interiorEnd, bBaseRaw.idx)) };

      // Collect candidate (A, B, C) triples from real structural swings + proportional scans
      const abcTriples: Array<{
        a: { idx: number; price: number };
        b: { idx: number; price: number };
        c: { idx: number; price: number };
      }> = [{ a: aBase, b: bBase, c: cEnd }];

      for (const swingList of [structuralSwingsMacro, structuralSwingsMid, swings]) {
        for (let i = 0; i + 2 < swingList.length; i++) {
          const sA = swingList[i];
          const sB = swingList[i + 1];
          const sC = swingList[i + 2];
          if (sA.type === oppType && sB.type === originType && sC.type === oppType && sA.idx > c0.idx && sC.idx <= cEnd.idx) {
            abcTriples.push({
              a: sA,
              b: sB,
              c: isBoundedChild && contextTag === 'CHILD' ? cEnd : sC
            });
          }
        }
        // Also pair any real swing (A, B) with cEnd when C finishes near the tail
        for (let i = 0; i + 1 < swingList.length; i++) {
          const sA = swingList[i];
          const sB = swingList[i + 1];
          if (sA.type === oppType && sB.type === originType && sA.idx > c0.idx && sB.idx < cEnd.idx) {
            abcTriples.push({ a: sA, b: sB, c: cEnd });
          }
        }
      }

      // Additional proportional ratios for low-TF corrective windows with deep sub-swings
      if (segSpan >= 8) {
        for (const [fA, fB] of [
          [0.34, 0.64],
          [0.24, 0.56]
        ]) {
          const pA = pickPeak(
            c0.idx + Math.max(1, Math.round(segSpan * (fA - 0.12))),
            Math.min(interiorEnd - 1, c0.idx + Math.max(2, Math.round(segSpan * (fA + 0.12)))),
            oppType
          );
          if (pA.idx > c0.idx && pA.idx < interiorEnd) {
            const pB = pickPeak(
              pA.idx + 1,
              Math.min(interiorEnd, Math.max(pA.idx + 2, c0.idx + Math.round(segSpan * (fB + 0.14)))),
              originType
            );
            if (pB.idx > pA.idx && pB.idx < cEnd.idx) {
              abcTriples.push({ a: pA, b: pB, c: cEnd });
            }
          }
        }
      }

      // Scan explicitly for Expanded Flat (B breaks 0 origin >100.1% A, C breaks A) and Running Flat (B breaks 0, C fails A)
      const aFlatSearchRaw = pickPeak(
        c0.idx + Math.max(1, Math.round(segSpan * 0.12)),
        Math.min(interiorEnd - 1, c0.idx + Math.max(2, Math.round(segSpan * 0.42))),
        oppType
      );
      const aFlatSearch = { ...aFlatSearchRaw, idx: Math.max(c0.idx + 1, Math.min(interiorEnd - 1, aFlatSearchRaw.idx)) };
      const bExtremeSearch = pickPeak(aFlatSearch.idx + 1, interiorEnd, originType);
      if (bExtremeSearch.idx > aFlatSearch.idx && bExtremeSearch.idx < cEnd.idx) {
        const cAfterB = isBoundedChild && contextTag === 'CHILD'
          ? cEnd
          : pickPeak(bExtremeSearch.idx + 1, anchorEnd, oppType);
        if (cAfterB.idx > bExtremeSearch.idx) {
          abcTriples.push({ a: aFlatSearch, b: bExtremeSearch, c: cAfterB });
        }
      }

      const tagPrefix = contextTag === 'CORRECTION_PHASE' ? 'فاز اصلاحی: ' : '';
      const ts = Date.now();

      // Deduplicate candidate (A, B, C) triples before scoring to eliminate redundant validateStructure calls
      const seenTripleKeys = new Set<string>();
      const uniqueAbcTriples = abcTriples
        .filter(t => {
          if (!(c0.idx < t.a.idx && t.a.idx < t.b.idx && t.b.idx < t.c.idx)) return false;
          const k = `${t.a.idx},${t.b.idx},${t.c.idx}`;
          if (seenTripleKeys.has(k)) return false;
          seenTripleKeys.add(k);
          return true;
        })
        .slice(0, isLightweight ? 5 : 8);

      // Score and keep best (A, B, C) per corrective family (screen lightweight, hydrate winners if full)
      let bestZigzag: { cand: WaveScenario; verts: WaveVertex[]; label: string; tag: string } | null = null;
      let bestRegularFlat: { cand: WaveScenario; verts: WaveVertex[]; label: string; tag: string } | null = null;
      let bestExpandedFlat: { cand: WaveScenario; verts: WaveVertex[]; label: string; tag: string } | null = null;
      let bestRunningFlat: { cand: WaveScenario; verts: WaveVertex[]; label: string; tag: string } | null = null;

      for (let tIdx = 0; tIdx < uniqueAbcTriples.length; tIdx++) {
        const { a, b, c } = uniqueAbcTriples[tIdx];
        const lenA = Math.abs(a.price - c0.price);
        if (lenA <= 0) continue;
        const retB = isCorrBull ? (a.price - b.price) / lenA : (b.price - a.price) / lenA;
        const lenB = Math.abs(b.price - a.price);
        const lenC = isCorrBull ? c.price - b.price : b.price - c.price;
        const cPctB = lenB > 0 ? (Math.max(0, lenC) / lenB) * 100 : 0;

        const abcVerts = [
          makeVert('0', c0.idx, c0.price),
          makeVert(fmt('A'), a.idx, a.price),
          makeVert(fmt('B'), b.idx, b.price),
          makeVert(fmt('C'), c.idx, c.price, false)
        ];

        // 1) Zigzag (5-3-5): B < 100% A & C moves beyond A
        const zzTitle = `${tagPrefix}زیگزاگ اصلاحی (5-3-5)`;
        const zzWave = `موج ${fmt('C')} زیگزاگ`;
        const zzCand = mkScenario(
          `sc_zz_${contextTag}_${ts}_${tIdx}`,
          zzTitle,
          SCENARIO_COLORS[4],
          'ZIGZAG',
          abcVerts,
          zzWave,
          false,
          false,
          corrDir,
          true
        );
        if (!bestZigzag || zzCand.validityScore > bestZigzag.cand.validityScore) {
          bestZigzag = { cand: zzCand, verts: abcVerts, label: zzTitle, tag: zzWave };
        }

        // 2) Regular Flat (3-3-5): B in [61.8%..102%] A
        if (retB >= 0.55 || tIdx === 0) {
          const flRegTitle = `${tagPrefix}فلت متعارف (Regular Flat 3-3-5)`;
          const flRegWave = `موج ${fmt('C')} فلت متعارف`;
          const flRegCand = mkScenario(
            `sc_fl_reg_${contextTag}_${ts}_${tIdx}`,
            flRegTitle,
            SCENARIO_COLORS[1],
            'FLAT_REGULAR',
            abcVerts,
            flRegWave,
            false,
            false,
            corrDir,
            true
          );
          if (!bestRegularFlat || flRegCand.validityScore > bestRegularFlat.cand.validityScore) {
            bestRegularFlat = { cand: flRegCand, verts: abcVerts, label: flRegTitle, tag: flRegWave };
          }
        }

        // 3) Expanded / Irregular Flat (3-3-5): B > 100.1% A & C >= 61.8% B
        if (retB > 1.001 && cPctB >= 61.8) {
          const flExpTitle = `${tagPrefix}فلت گسترش‌یافته / نامنظم (Expanded Flat B>${Math.round(retB * 100)}%)`;
          const flExpWave = `موج ${fmt('C')} فلت گسترش‌یافته`;
          const flExpCand = mkScenario(
            `sc_fl_exp_${contextTag}_${ts}_${tIdx}`,
            flExpTitle,
            SCENARIO_COLORS[5],
            'FLAT_EXPANDED',
            abcVerts,
            flExpWave,
            false,
            false,
            corrDir,
            true
          );
          if (!bestExpandedFlat || flExpCand.validityScore > bestExpandedFlat.cand.validityScore) {
            bestExpandedFlat = { cand: flExpCand, verts: abcVerts, label: flExpTitle, tag: flExpWave };
          }
        }

        // 4) Running Flat (3-3-5): B > 100.1% A & C < 61.8% B (or C fails A)
        if (retB > 1.001 && cPctB > 15 && cPctB < 61.8) {
          const flRunTitle = `${tagPrefix}فلت رانینگ (Running Flat 3-3-5)`;
          const flRunWave = `موج ${fmt('C')} فلت رانینگ`;
          const flRunCand = mkScenario(
            `sc_fl_run_${contextTag}_${ts}_${tIdx}`,
            flRunTitle,
            SCENARIO_COLORS[7],
            'FLAT_RUNNING',
            abcVerts,
            flRunWave,
            false,
            false,
            corrDir,
            true
          );
          if (!bestRunningFlat || flRunCand.validityScore > bestRunningFlat.cand.validityScore) {
            bestRunningFlat = { cand: flRunCand, verts: abcVerts, label: flRunTitle, tag: flRunWave };
          }
        }
      }

      const hydrateWinner = (
        win: { cand: WaveScenario; verts: WaveVertex[]; label: string; tag: string } | null
      ): WaveScenario | null => {
        if (!win) return null;
        if (isLightweight) return win.cand;
        return mkScenario(
          win.cand.id,
          win.label,
          win.cand.color,
          win.cand.patternType,
          win.verts,
          win.tag,
          false,
          false,
          corrDir,
          false
        );
      };

      const finalZigzag = hydrateWinner(bestZigzag);
      const finalRegularFlat = hydrateWinner(bestRegularFlat);
      const finalExpandedFlat = hydrateWinner(bestExpandedFlat);
      const finalRunningFlat = hydrateWinner(bestRunningFlat);

      if (finalZigzag) out.push(finalZigzag);
      if (finalRegularFlat) out.push(finalRegularFlat);
      if (finalExpandedFlat) out.push(finalExpandedFlat);
      if (finalRunningFlat) out.push(finalRunningFlat);

      // Active developing 2-leg corrective (0-A-B, awaiting Wave C) when not in child/lightweight scan
      if (!isLightweight && !isBoundedChild && contextTag !== 'CHILD' && uniqueAbcTriples.length > 0) {
        const refTriple = uniqueAbcTriples[0];
        const partialAbVerts = [
          makeVert('0', c0.idx, c0.price),
          makeVert(fmt('A'), refTriple.a.idx, refTriple.a.price),
          makeVert(fmt('B'), refTriple.b.idx, refTriple.b.price, false)
        ];
        out.push(
          mkScenario(
            `sc_corr_ab_${contextTag}_${ts}`,
            `${tagPrefix}اصلاح در حال تشکیل (0-A-B در انتظار موج C)`,
            SCENARIO_COLORS[4],
            'ZIGZAG',
            partialAbVerts,
            `موج ${fmt('B')} / در انتظار ${fmt('C')}`,
            true,
            false,
            corrDir,
            isLightweight
          )
        );
      }

      // 5) Triangles (A-B-C-D-E, 3-3-3-3-3): Converging & Expanding
      const triCandidatesVerts: WaveVertex[][] = [];
      if (swings.length >= 4) {
        for (let i = 0; i + 4 < swings.length && triCandidatesVerts.length < 4; i++) {
          const sA = swings[i];
          const sB = swings[i + 1];
          const sC = swings[i + 2];
          const sD = swings[i + 3];
          const sE = swings[i + 4];
          if (sA.type === oppType && sA.idx > c0.idx && sE.idx <= anchorEnd) {
            const finalE = isBoundedChild && contextTag === 'CHILD' ? cEnd : sE;
            if (finalE.idx > sD.idx) {
              triCandidatesVerts.push([
                makeVert('0', c0.idx, c0.price),
                makeVert(fmt('A'), sA.idx, sA.price),
                makeVert(fmt('B'), sB.idx, sB.price),
                makeVert(fmt('C'), sC.idx, sC.price),
                makeVert(fmt('D'), sD.idx, sD.price),
                makeVert(fmt('E'), finalE.idx, finalE.price, false)
              ]);
            }
          }
        }
        if (swings.length >= 4 && cEnd.idx > swings[swings.length - 1].idx) {
          const tail = swings.slice(-4);
          if (tail[0].type === oppType && tail[0].idx > c0.idx) {
            triCandidatesVerts.push([
              makeVert('0', c0.idx, c0.price),
              makeVert(fmt('A'), tail[0].idx, tail[0].price),
              makeVert(fmt('B'), tail[1].idx, tail[1].price),
              makeVert(fmt('C'), tail[2].idx, tail[2].price),
              makeVert(fmt('D'), tail[3].idx, tail[3].price),
              makeVert(fmt('E'), cEnd.idx, cEnd.price, false)
            ]);
          }
        }
      }

      if (corrSpan >= 18) {
        const tARaw = pickPeak(
          c0.idx + Math.max(1, Math.round(segSpan * 0.14)),
          Math.min(interiorEnd - 3, c0.idx + Math.max(2, Math.round(segSpan * 0.28))),
          oppType
        );
        const tA = { ...tARaw, idx: Math.max(c0.idx + 1, Math.min(interiorEnd - 3, tARaw.idx)) };
        const tBRaw = pickPeak(
          tA.idx + 1,
          Math.min(interiorEnd - 2, Math.max(tA.idx + 2, c0.idx + Math.round(segSpan * 0.48))),
          originType
        );
        const tB = { ...tBRaw, idx: Math.max(tA.idx + 1, Math.min(interiorEnd - 2, tBRaw.idx)) };
        const tCRaw = pickPeak(
          tB.idx + 1,
          Math.min(interiorEnd - 1, Math.max(tB.idx + 2, c0.idx + Math.round(segSpan * 0.68))),
          oppType
        );
        const tC = { ...tCRaw, idx: Math.max(tB.idx + 1, Math.min(interiorEnd - 1, tCRaw.idx)) };
        const tDRaw = pickPeak(
          tC.idx + 1,
          Math.min(interiorEnd, Math.max(tC.idx + 2, c0.idx + Math.round(segSpan * 0.85))),
          originType
        );
        const tD = { ...tDRaw, idx: Math.max(tC.idx + 1, Math.min(interiorEnd, tDRaw.idx)) };
        const tE =
          isBoundedChild && contextTag === 'CHILD'
            ? cEnd
            : pickPeak(Math.min(anchorEnd, tD.idx + 3), anchorEnd, oppType);
        if (tE.idx > tD.idx) {
          triCandidatesVerts.push([
            makeVert('0', c0.idx, c0.price),
            makeVert(fmt('A'), tA.idx, tA.price),
            makeVert(fmt('B'), tB.idx, tB.price),
            makeVert(fmt('C'), tC.idx, tC.price),
            makeVert(fmt('D'), tD.idx, tD.price),
            makeVert(fmt('E'), tE.idx, tE.price, false)
          ]);
        }
      }

      let bestTriConv: WaveScenario | null = null;
      let bestTriExp: WaveScenario | null = null;

      for (let idx = 0; idx < triCandidatesVerts.length; idx++) {
        const triVerts = triCandidatesVerts[idx];
        const triCheck = this.TrianglePatternValidator(
          'TRIANGLE_CONVERGING',
          triVerts,
          corrDir,
          parentRole,
          parentLegLabel || '',
          candles
        );
        if (triCheck.isParallelRectangle) continue;
        const targetTriPattern: PatternFamily = triCheck.isExpanding
          ? 'TRIANGLE_EXPANDING'
          : 'TRIANGLE_CONVERGING';
        const triLabel =
          targetTriPattern === 'TRIANGLE_EXPANDING'
            ? `${tagPrefix}مثلث واگرا / گستشی (A-B-C-D-E)`
            : `${tagPrefix}مثلث همگرا / مانع (A-B-C-D-E)`;
        const triCand = mkScenario(
          `sc_tri_${targetTriPattern}_${contextTag}_${ts}_${idx}`,
          triLabel,
          targetTriPattern === 'TRIANGLE_EXPANDING' ? SCENARIO_COLORS[6] : SCENARIO_COLORS[2],
          targetTriPattern,
          triVerts,
          `موج ${fmt('E')} مثلث`,
          false,
          false,
          corrDir,
          isLightweight
        );
        if (targetTriPattern === 'TRIANGLE_EXPANDING') {
          if (!bestTriExp || triCand.validityScore > bestTriExp.validityScore) bestTriExp = triCand;
        } else {
          if (!bestTriConv || triCand.validityScore > bestTriConv.validityScore) bestTriConv = triCand;
        }
      }

      if (bestTriConv) out.push(bestTriConv);
      if (bestTriExp) out.push(bestTriExp);

      // 6) Complex Combination: Double Three (W-X-Y) & Triple Three (W-X-Y-XX-Z), gated strictly by XWaveValidator
      const bestAbcForWxy =
        finalZigzag || finalRegularFlat || finalExpandedFlat || null;
      const wxySourceVerts = bestAbcForWxy?.vertices ?? [
        makeVert('0', c0.idx, c0.price),
        makeVert(fmt('A'), aBase.idx, aBase.price),
        makeVert(fmt('B'), bBase.idx, bBase.price),
        makeVert(fmt('C'), cEnd.idx, cEnd.price, false)
      ];
      const wxyVertices = [
        makeVert('0', wxySourceVerts[0].candleIndex, wxySourceVerts[0].price),
        makeVert(fmt('W'), wxySourceVerts[1].candleIndex, wxySourceVerts[1].price),
        makeVert(fmt('X'), wxySourceVerts[2].candleIndex, wxySourceVerts[2].price),
        makeVert(fmt('Y'), wxySourceVerts[3].candleIndex, wxySourceVerts[3].price, false)
      ];
      const wxyXCheck = this.XWaveValidator({ vertices: wxyVertices, candles }, candles);
      if (wxyXCheck.isValid) {
        out.push(
          mkScenario(
            `sc_wxy_${contextTag}_${ts}`,
            `${tagPrefix}الگوی ترکیبی دوتایی با موج رابط X (W-X-Y)`,
            SCENARIO_COLORS[3],
            'COMPLEX_COMBINATION',
            wxyVertices,
            `موج ${fmt('Y')} ترکیبی`,
            false,
            false,
            corrDir,
            isLightweight
          )
        );
      }

      if (corrSpan >= 28) {
        const tripleVertsSrc = bestTriConv?.vertices || bestTriExp?.vertices || triCandidatesVerts[0];
        if (tripleVertsSrc && tripleVertsSrc.length >= 6) {
          const wxyxxzVertices = [
            makeVert('0', tripleVertsSrc[0].candleIndex, tripleVertsSrc[0].price),
            makeVert(fmt('W'), tripleVertsSrc[1].candleIndex, tripleVertsSrc[1].price),
            makeVert(fmt('X'), tripleVertsSrc[2].candleIndex, tripleVertsSrc[2].price),
            makeVert(fmt('Y'), tripleVertsSrc[3].candleIndex, tripleVertsSrc[3].price),
            makeVert(fmt('XX'), tripleVertsSrc[4].candleIndex, tripleVertsSrc[4].price),
            makeVert(fmt('Z'), tripleVertsSrc[5].candleIndex, tripleVertsSrc[5].price, false)
          ];
          const tripleXCheck = this.XWaveValidator({ vertices: wxyxxzVertices, candles }, candles);
          if (tripleXCheck.isValid) {
            out.push(
              mkScenario(
                `sc_wxyxxz_${contextTag}_${ts}`,
                `${tagPrefix}الگوی ترکیبی سه‌گانه (W-X-Y-XX-Z)`,
                SCENARIO_COLORS[6],
                'COMPLEX_COMBINATION',
                wxyxxzVertices,
                `موج ${fmt('Z')} ترکیبی`,
                false,
                false,
                corrDir,
                isLightweight
              )
            );
          }
        }
      }

      return out;
    };

    const scenarios: WaveScenario[] = [];

    // =========================================================================
    // CASE A: CORRECTIVE parentRole — strictly Corrective patterns (+ optional ANTI_CYCLE)
    // =========================================================================
    if (parentRole === 'CORRECTIVE') {
      const correctiveList = buildCorrectiveSuite(safeStart, safeEnd, inferredDir, 'CHILD');
      // Pick highest quality non-excluded, non-invalid-triangle corrective scenario as Primary
      const scored = [...correctiveList].sort((a, b) => {
        const aOk =
          a.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed) &&
          !a.isExcludedRunningFlat &&
          !a.isInvalidTriangle;
        const bOk =
          b.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed) &&
          !b.isExcludedRunningFlat &&
          !b.isInvalidTriangle;
        if (aOk !== bOk) return aOk ? -1 : 1;
        const diff = b.validityScore - a.validityScore;
        if (Math.abs(diff) >= 4) return diff;
        return this.getPatternPriorityRank(a.patternType) - this.getPatternPriorityRank(b.patternType);
      });

      const primaryId = scored[0]?.id;
      let selectedCount = 0;
      const finalized = scored.map(sc => {
        const isPrim = sc.id === primaryId;
        const hardOk =
          sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed) &&
          !sc.isExcludedRunningFlat &&
          !sc.isInvalidTriangle;
        const shouldOverlay = isPrim || (hardOk && selectedCount < 3);
        if (shouldOverlay) selectedCount++;
        return {
          ...sc,
          isPrimary: isPrim,
          isSelectedForTree: shouldOverlay
        };
      });
      return finalized;
    }

    // =========================================================================
    // CASE B: MOTIVE or ROOT — build 5-wave Motive/Diagonal + (for ROOT) full Corrective discovery
    // =========================================================================
    const maxInterior = isBoundedChild ? Math.max(safeStart + 1, safeEnd - 1) : safeEnd;
    const w1Raw = pickPeak(
      safeStart + Math.max(1, Math.round(span * 0.08)),
      Math.min(maxInterior - 4, safeStart + Math.max(2, Math.round(span * 0.28))),
      isBull ? 'HIGH' : 'LOW'
    );
    const w1 = { ...w1Raw, idx: Math.max(safeStart + 1, Math.min(maxInterior - 4, w1Raw.idx)) };
    const w2Raw = pickPeak(
      w1.idx + 1,
      Math.min(maxInterior - 3, Math.max(w1.idx + 2, safeStart + Math.round(span * 0.45))),
      isBull ? 'LOW' : 'HIGH'
    );
    const w2 = { ...w2Raw, idx: Math.max(w1.idx + 1, Math.min(maxInterior - 3, w2Raw.idx)) };
    const w3Raw = pickPeak(
      w2.idx + 1,
      Math.min(maxInterior - 2, Math.max(w2.idx + 2, safeStart + Math.round(span * 0.78))),
      isBull ? 'HIGH' : 'LOW'
    );
    const w3 = { ...w3Raw, idx: Math.max(w2.idx + 1, Math.min(maxInterior - 2, w3Raw.idx)) };
    const w4Raw = pickPeak(
      w3.idx + 1,
      Math.min(maxInterior, Math.max(w3.idx + 2, safeStart + Math.round(span * 0.90))),
      isBull ? 'LOW' : 'HIGH'
    );
    const w4 = { ...w4Raw, idx: Math.max(w3.idx + 1, Math.min(maxInterior, w4Raw.idx)) };
    const w5 = isBoundedChild
      ? { idx: safeEnd, price: isBull ? candles[safeEnd].high : candles[safeEnd].low }
      : pickPeak(Math.min(safeEnd, w4.idx + 3), safeEnd, isBull ? 'HIGH' : 'LOW');

    const isActuallyPartial =
      !isBoundedChild && (w3.idx >= safeEnd - 10 || w4.idx >= safeEnd - 4);

    if ((isBoundedChild || !isActuallyPartial) && w5.idx > w4.idx) {
      const baseFiveVerts = [
        makeVert('0', v0.idx, v0.price),
        makeVert(fmt('1'), w1.idx, w1.price),
        makeVert(fmt('2'), w2.idx, w2.price),
        makeVert(fmt('3'), w3.idx, w3.price),
        makeVert(fmt('4'), w4.idx, w4.price),
        makeVert(fmt('5'), w5.idx, w5.price, false)
      ];

      // Multi-sensitivity Bahari 19-session 5-wave discovery across real swings + prominence peaks + canonical Fibonacci ratios
      // Critical on low timeframes (4H / 1H / 15M) where Wave 3 contains deep internal subwaves and single proportional guesses violate R1/R2/R3!
      const motiveCandidateTuples: WaveVertex[][] = [baseFiveVerts];
      const useFullMotiveSearch =
        isBoundedChild || parentRole === 'MOTIVE' || ['4H', '1H', '15M'].includes(timeframe.toUpperCase());

      if (useFullMotiveSearch && w5.idx - v0.idx >= 5) {
        const impType: 'HIGH' | 'LOW' = isBull ? 'HIGH' : 'LOW';
        const corrType: 'HIGH' | 'LOW' = isBull ? 'LOW' : 'HIGH';
        const effSpan = w5.idx - v0.idx;
        const innerMax = w5.idx - 1;

        const pushFiveTuple = (
          p1: { idx: number; price: number },
          p2: { idx: number; price: number },
          p3: { idx: number; price: number },
          p4: { idx: number; price: number }
        ) => {
          if (!(v0.idx < p1.idx && p1.idx < p2.idx && p2.idx < p3.idx && p3.idx < p4.idx && p4.idx < w5.idx)) {
            return;
          }
          // Enforce basic directional polarity (W1 moves with trend, W2 retraces, W3 advances, W4 retraces, W5 advances)
          const polarityOk = isBull
            ? p1.price > v0.price && p2.price < p1.price && p3.price > p2.price && p4.price < p3.price && w5.price > p4.price
            : p1.price < v0.price && p2.price > p1.price && p3.price < p2.price && p4.price > p3.price && w5.price < p4.price;
          if (!polarityOk) return;
          motiveCandidateTuples.push([
            makeVert('0', v0.idx, v0.price),
            makeVert(fmt('1'), p1.idx, p1.price),
            makeVert(fmt('2'), p2.idx, p2.price),
            makeVert(fmt('3'), p3.idx, p3.price),
            makeVert(fmt('4'), p4.idx, p4.price),
            makeVert(fmt('5'), w5.idx, w5.price, false)
          ]);
        };

        // 1) Multi-sensitivity amplitude-filtered alternating swings
        const swingSets = [
          extractAlternatingSwings(v0.idx, w5.idx, corrType, 0.14),
          extractAlternatingSwings(v0.idx, w5.idx, corrType, 0.08),
          extractAlternatingSwings(v0.idx, w5.idx, corrType, 0.04),
          extractAlternatingSwings(v0.idx, w5.idx, corrType, 0)
        ];
        for (const swList of swingSets) {
          for (let i = 0; i + 3 < swList.length; i++) {
            const s1 = swList[i];
            const s2 = swList[i + 1];
            const s3 = swList[i + 2];
            const s4 = swList[i + 3];
            if (s1.type === impType && s2.type === corrType && s3.type === impType && s4.type === corrType) {
              pushFiveTuple(s1, s2, s3, s4);
            }
          }
        }

        // 2) Prominent non-contiguous swing combinations (skips Wave 3 internal 5-subwave ripples on 15M/1H!)
        const rawSwings = swingSets[swingSets.length - 1];
        const impPivots = rawSwings
          .filter(s => s.type === impType && s.idx > v0.idx && s.idx < w5.idx)
          .sort((a, b) => b.strength - a.strength)
          .slice(0, 6)
          .sort((a, b) => a.idx - b.idx);
        const corrPivots = rawSwings
          .filter(s => s.type === corrType && s.idx > v0.idx && s.idx < w5.idx)
          .sort((a, b) => b.strength - a.strength)
          .slice(0, 6)
          .sort((a, b) => a.idx - b.idx);

        for (let i1 = 0; i1 < impPivots.length; i1++) {
          const p1 = impPivots[i1];
          for (let i2 = 0; i2 < corrPivots.length; i2++) {
            const p2 = corrPivots[i2];
            if (p2.idx <= p1.idx) continue;
            // Quick R1 pre-filter: Wave 2 must not break Wave 0 origin
            if (isBull ? p2.price <= v0.price : p2.price >= v0.price) continue;
            for (let i3 = i1 + 1; i3 < impPivots.length; i3++) {
              const p3 = impPivots[i3];
              if (p3.idx <= p2.idx) continue;
              // Wave 3 must exceed Wave 1 peak
              if (isBull ? p3.price <= p1.price : p3.price >= p1.price) continue;
              for (let i4 = i2 + 1; i4 < corrPivots.length; i4++) {
                const p4 = corrPivots[i4];
                if (p4.idx <= p3.idx) continue;
                pushFiveTuple(p1, p2, p3, p4);
              }
            }
          }
        }

        // 3) Canonical Bahari Fibonacci-time proportional scans
        const fibSplits: Array<[number, number, number, number]> = [
          [0.18, 0.30, 0.64, 0.78],
          [0.22, 0.36, 0.72, 0.86],
          [0.14, 0.26, 0.60, 0.76],
          [0.26, 0.42, 0.76, 0.88],
          [0.16, 0.32, 0.68, 0.84]
        ];
        for (const [f1, f2, f3, f4] of fibSplits) {
          const p1 = pickPeak(
            v0.idx + Math.max(1, Math.round(effSpan * Math.max(0.05, f1 - 0.08))),
            Math.min(innerMax - 3, v0.idx + Math.max(2, Math.round(effSpan * (f1 + 0.08)))),
            impType
          );
          const p2 = pickPeak(
            p1.idx + 1,
            Math.min(innerMax - 2, Math.max(p1.idx + 2, v0.idx + Math.round(effSpan * (f2 + 0.08)))),
            corrType
          );
          const p3 = pickPeak(
            p2.idx + 1,
            Math.min(innerMax - 1, Math.max(p2.idx + 2, v0.idx + Math.round(effSpan * (f3 + 0.08)))),
            impType
          );
          const p4 = pickPeak(
            p3.idx + 1,
            Math.min(innerMax, Math.max(p3.idx + 2, v0.idx + Math.round(effSpan * (f4 + 0.08)))),
            corrType
          );
          pushFiveTuple(p1, p2, p3, p4);
        }
      }

      // Deduplicate candidate 5-wave tuples by candleIndex signature
      const seenMotiveKeys = new Set<string>();
      const uniqueMotiveTuples = motiveCandidateTuples
        .filter(verts => {
          const k = verts.map(v => v.candleIndex).join(',');
          if (seenMotiveKeys.has(k)) return false;
          seenMotiveKeys.add(k);
          return true;
        })
        .slice(0, 28);

      const motiveSpecs: Array<{
        pattern: PatternFamily;
        idSuffix: string;
        color: string;
        nameFor: (verts: WaveVertex[]) => string;
        waveLabel: string;
      }> = [
        {
          pattern: 'IDEAL_CYCLE',
          idSuffix: '1',
          color: SCENARIO_COLORS[0],
          nameFor: verts => {
            const ov = isBull ? verts[4].price <= verts[1].price : verts[4].price >= verts[1].price;
            return ov ? 'سیکل ایده‌آل ۵ موجی (نیازمند بررسی هم‌پوشانی)' : 'سیکل ایده‌آل ۵ موجی (Ideal Cycle)';
          },
          waveLabel: `موج ${fmt('5')} در حال تکمیل`
        },
        {
          pattern: 'TERMINAL',
          idSuffix: '2',
          color: SCENARIO_COLORS[1],
          nameFor: () => 'سیکل ترمینال (Terminal — تداخل ۴ و ۱ / موج ۵ کوتاه)',
          waveLabel: `موج ${fmt('5')} ترمینال`
        },
        {
          pattern: 'ANTI_TERMINAL',
          idSuffix: '3',
          color: SCENARIO_COLORS[2],
          nameFor: () => 'سیکل آنتی‌ترمینال (Anti-Terminal — موج ۵ کشیده)',
          waveLabel: `موج ${fmt('5')} کشیده`
        },
        {
          pattern: 'LEADING_DIAGONAL',
          idSuffix: '4',
          color: SCENARIO_COLORS[3],
          nameFor: () => 'قطر پیشرو (Leading Diagonal 3-3-3-3-3)',
          waveLabel: `موج ${fmt('5')} قطر پیشرو`
        },
        {
          pattern: 'ANTI_LEADING_DIAGONAL',
          idSuffix: '4a',
          color: SCENARIO_COLORS[7],
          nameFor: () => 'قطر پیشرو آنتی (Anti-Leading Diagonal)',
          waveLabel: `موج ${fmt('5')} قطر پیشرو آنتی`
        },
        {
          pattern: 'ENDING_DIAGONAL',
          idSuffix: '4b',
          color: SCENARIO_COLORS[5],
          nameFor: () => 'قطر پایانی (Ending Diagonal 3-3-3-3-3)',
          waveLabel: `موج ${fmt('5')} قطر پایانی`
        },
        {
          pattern: 'ANTI_DIAGONAL',
          idSuffix: '4c',
          color: SCENARIO_COLORS[6],
          nameFor: () => 'آنتی‌قطر پایانی (Anti-Diagonal)',
          waveLabel: `موج ${fmt('5')} آنتی‌قطر`
        }
      ];

      const tsMot = nextScenarioStamp();
      for (const spec of motiveSpecs) {
        let bestVerts = baseFiveVerts;
        let bestRankKey = -Infinity;

        if (uniqueMotiveTuples.length > 1) {
          for (const tuple of uniqueMotiveTuples) {
            const vRes = this.validateStructure(
              spec.pattern,
              tuple,
              inferredDir,
              parentRole,
              parentLegLabel || '',
              candles,
              { skipUnifiedDetection: true, skipSequenceValidation: true }
            );
            const hardPass = vRes.rules.filter(r => r.type === 'HARD').every(r => r.passed);
            const harmony = scoreBahariGeometryHarmony(tuple, w5.idx - v0.idx);
            const rankKey = (hardPass ? 1000 : 0) + vRes.validityScore + vRes.idealnessScore * 0.25 + harmony;
            if (rankKey > bestRankKey) {
              bestRankKey = rankKey;
              bestVerts = tuple;
            }
          }
        }

        const hasOv = isBull ? bestVerts[4].price <= bestVerts[1].price : bestVerts[4].price >= bestVerts[1].price;
        const w3LenEst = Math.abs(bestVerts[3].price - bestVerts[2].price);
        const w5LenEst = Math.abs(bestVerts[5].price - bestVerts[4].price);
        const defaultPrim =
          spec.pattern === 'IDEAL_CYCLE'
            ? !hasOv
            : spec.pattern === 'TERMINAL'
            ? hasOv && w5LenEst < w3LenEst
            : false;

        scenarios.push(
          mkScenario(
            `sc_${spec.pattern.toLowerCase()}_${tsMot}_${spec.idSuffix}`,
            spec.nameFor(bestVerts),
            spec.color,
            spec.pattern,
            bestVerts,
            spec.waveLabel,
            false,
            defaultPrim
          )
        );
      }
    }

    if (!isBoundedChild) {
      if (w4.idx > w3.idx) {
        const partial4Verts = [
          makeVert('0', v0.idx, v0.price),
          makeVert(fmt('1'), w1.idx, w1.price),
          makeVert(fmt('2'), w2.idx, w2.price),
          makeVert(fmt('3'), w3.idx, w3.price),
          makeVert(fmt('4'), w4.idx, w4.price, false)
        ];
        scenarios.push(
          mkScenario(
            `sc_part4_${Date.now()}_4d`,
            'سیکل در حال توسعه (تکمیل امواج ۱ تا ۴ در انتظار موج ۵)',
            SCENARIO_COLORS[2],
            'IDEAL_CYCLE',
            partial4Verts,
            `پایان موج ${fmt('4')} / شروع ${fmt('5')}`,
            true,
            false
          )
        );
      }

      const partial3Verts = [
        makeVert('0', v0.idx, v0.price),
        makeVert(fmt('1'), w1.idx, w1.price),
        makeVert(fmt('2'), w2.idx, w2.price),
        makeVert(fmt('3'), w3.idx, w3.price, false)
      ];
      scenarios.push(
        mkScenario(
          `sc_part3_${Date.now()}_5`,
          'سیکل در حال توسعه (فقط امواج ۱، ۲ و ۳ تشکیل شده)',
          SCENARIO_COLORS[4],
          'IDEAL_CYCLE',
          partial3Verts,
          `موج ${fmt('3')} در حال توسعه`,
          true,
          isActuallyPartial
        )
      );

      const p1Early = pickPeak(
        safeStart + Math.round(span * 0.15),
        safeStart + Math.round(span * 0.50),
        isBull ? 'HIGH' : 'LOW'
      );
      const p2Early = pickPeak(
        p1Early.idx + 3,
        safeStart + Math.round(span * 0.85),
        isBull ? 'LOW' : 'HIGH'
      );
      scenarios.push(
        mkScenario(
          `sc_part2_${Date.now()}_6`,
          'ابتدای سایکل کلان (فقط موج ۱ و موج ۲ شکل گرفته)',
          SCENARIO_COLORS[5],
          'IDEAL_CYCLE',
          [
            makeVert('0', v0.idx, v0.price),
            makeVert(fmt('1'), p1Early.idx, p1Early.price),
            makeVert(fmt('2'), p2Early.idx, p2Early.price, false)
          ],
          `پایان موج ${fmt('2')} / شروع ${fmt('3')}`,
          true,
          false
        )
      );
    }

    // Strict MOTIVE exclusion: only emit Corrective / Anti-Cycle alternatives on ROOT!
    if (parentRole === 'ROOT') {
      // Full-span corrective patterns across [safeStart..safeEnd] in BOTH inferred and opposite directions ("در صورت وجود")
      const fullCorrectivesPrimary = buildCorrectiveSuite(safeStart, safeEnd, inferredDir, 'FULL_ROOT');
      const oppDir: WaveDirection = isBull ? 'BEARISH' : 'BULLISH';
      const fullCorrectivesOpp = buildCorrectiveSuite(safeStart, safeEnd, oppDir, 'FULL_ROOT');
      scenarios.push(...fullCorrectivesPrimary, ...fullCorrectivesOpp);

      // Post-peak / post-trough Active & Completed Correction Phase
      if (span >= 20) {
        const majorExtreme = pickPeak(
          safeStart + Math.round(span * 0.1),
          safeEnd - Math.max(6, Math.round(span * 0.15)),
          isBull ? 'HIGH' : 'LOW'
        );
        const tailClose = candles[safeEnd].close;
        const postExtremeTarget = pickPeak(
          Math.min(safeEnd, majorExtreme.idx + 4),
          safeEnd,
          isBull ? 'LOW' : 'HIGH'
        );
        const retracedFromExtreme = isBull
          ? majorExtreme.price > Math.min(tailClose, postExtremeTarget.price) * 1.005 && safeEnd - majorExtreme.idx >= 8
          : majorExtreme.price < Math.max(tailClose, postExtremeTarget.price) * 0.995 && safeEnd - majorExtreme.idx >= 8;
        if (retracedFromExtreme) {
          const phaseCorrDir: WaveDirection = isBull ? 'BEARISH' : 'BULLISH';
          const phaseCorrectives = buildCorrectiveSuite(
            majorExtreme.idx,
            safeEnd,
            phaseCorrDir,
            'CORRECTION_PHASE'
          );
          scenarios.push(...phaseCorrectives);
          if (postExtremeTarget.idx - majorExtreme.idx >= 8 && postExtremeTarget.idx < safeEnd - 2) {
            const completedPhaseCorrectives = buildCorrectiveSuite(
              majorExtreme.idx,
              postExtremeTarget.idx,
              phaseCorrDir,
              'CORRECTION_PHASE'
            );
            scenarios.push(...completedPhaseCorrectives);
          }
        }
      }

      // Anti-Cycle (3-5)
      if (pivots.length >= 2) {
        scenarios.push(
          mkScenario(
            `sc_anticycle_${Date.now()}_8`,
            'ساختار آنتی‌سیکل (Anti-Cycle 3-5)',
            SCENARIO_COLORS[7],
            'ANTI_CYCLE',
            [
              makeVert('0', v0.idx, v0.price),
              makeVert(fmt('A'), w1.idx, w1.price),
              makeVert(fmt('B'), w2.idx, w2.price),
              makeVert(fmt('1'), w3.idx, w3.price),
              makeVert(fmt('2'), w4.idx, w4.price),
              makeVert(fmt('3'), w5.idx, w5.price, false)
            ],
            'فاز دوم آنتی‌سیکل',
            false,
            false
          )
        );
      }

      // Sequential Chained Scenarios:
      // 1) Motive (1-5) -> Corrective (A-B-C / A-B-C-D-E / A-B)
      // 2) Corrective (A-B-C / A-B-C-D-E) -> Motive (1-5 / 1-2-3)
      // 3) 3-Phase Market Rhythm (1-5 -> A-B-C -> (1)-(2)-(3)) on long windows
      if (span >= 22) {
        const buildMotivePhaseVertices = (
          mStart: number,
          mEnd: number,
          mDir: WaveDirection,
          opts?: { partial3?: boolean; labelPrefix?: string; excludeOrigin?: boolean }
        ): Array<{ verts: WaveVertex[]; pattern: PatternFamily }> => {
          const mSpan = mEnd - mStart;
          if (mSpan < (opts?.partial3 ? 4 : 6)) return [];
          const mBull = mDir === 'BULLISH';
          const originType: 'HIGH' | 'LOW' = mBull ? 'LOW' : 'HIGH';
          const impType: 'HIGH' | 'LOW' = mBull ? 'HIGH' : 'LOW';
          const lbl = (raw: string) => (opts?.labelPrefix ? `(${raw})` : raw);

          const m0 =
            mStart === safeStart && !opts?.excludeOrigin
              ? pickPeak(mStart, Math.min(mStart + 4, Math.max(mStart, mEnd - 5)), originType)
              : { idx: mStart, price: mBull ? candles[mStart].low : candles[mStart].high };
          const mEndPt = { idx: mEnd, price: mBull ? candles[mEnd].high : candles[mEnd].low };
          const mInteriorMax = Math.max(mStart + 1, mEnd - 1);
          const mSwings = extractAlternatingSwings(m0.idx, mEndPt.idx, originType);

          const candidates: Array<Array<{ idx: number; price: number }>> = [];
          if (opts?.partial3) {
            const p1 = pickPeak(mStart + 1, Math.min(mInteriorMax - 1, mStart + Math.max(2, Math.round(mSpan * 0.42))), impType);
            const p2 = pickPeak(p1.idx + 1, Math.min(mInteriorMax, Math.max(p1.idx + 2, mStart + Math.round(mSpan * 0.72))), originType);
            if (m0.idx < p1.idx && p1.idx < p2.idx && p2.idx < mEndPt.idx) {
              candidates.push([m0, p1, p2, mEndPt]);
            }
            for (let i = 0; i + 1 < mSwings.length; i++) {
              const s1 = mSwings[i];
              const s2 = mSwings[i + 1];
              if (s1.type === impType && s2.type === originType && m0.idx < s1.idx && s1.idx < s2.idx && s2.idx < mEndPt.idx) {
                candidates.push([m0, s1, s2, mEndPt]);
              }
            }
          } else {
            // If this split matches the primary macro W5 peak, include the canonical Case-B 5-wave count directly
            if (!opts?.excludeOrigin && mStart === safeStart && mEnd === w5.idx && v0.idx < w1.idx && w4.idx < mEndPt.idx) {
              candidates.push([v0, w1, w2, w3, w4, mEndPt]);
            }
            for (const [f1, f2, f3, f4] of [
              [0.28, 0.44, 0.78, 0.90],
              [0.28, 0.44, 0.87, 0.94],
              [0.20, 0.34, 0.72, 0.88]
            ]) {
              const p1Raw = pickPeak(m0.idx + 1, Math.min(mInteriorMax - 3, m0.idx + Math.max(2, Math.round((mEnd - m0.idx) * f1))), impType);
              const p1 = { ...p1Raw, idx: Math.max(m0.idx + 1, Math.min(mInteriorMax - 3, p1Raw.idx)) };
              const p2Raw = pickPeak(p1.idx + 1, Math.min(mInteriorMax - 2, Math.max(p1.idx + 2, m0.idx + Math.round((mEnd - m0.idx) * f2))), originType);
              const p2 = { ...p2Raw, idx: Math.max(p1.idx + 1, Math.min(mInteriorMax - 2, p2Raw.idx)) };
              const p3Raw = pickPeak(p2.idx + 1, Math.min(mInteriorMax - 1, Math.max(p2.idx + 2, m0.idx + Math.round((mEnd - m0.idx) * f3))), impType);
              const p3 = { ...p3Raw, idx: Math.max(p2.idx + 1, Math.min(mInteriorMax - 1, p3Raw.idx)) };
              const p4Raw = pickPeak(p3.idx + 1, Math.min(mInteriorMax, Math.max(p3.idx + 2, m0.idx + Math.round((mEnd - m0.idx) * f4))), originType);
              const p4 = { ...p4Raw, idx: Math.max(p3.idx + 1, Math.min(mInteriorMax, p4Raw.idx)) };
              if (m0.idx < p1.idx && p1.idx < p2.idx && p2.idx < p3.idx && p3.idx < p4.idx && p4.idx < mEndPt.idx) {
                candidates.push([m0, p1, p2, p3, p4, mEndPt]);
              }
            }
            for (let i = 0; i + 3 < mSwings.length && candidates.length < 18; i++) {
              const s1 = mSwings[i];
              const s2 = mSwings[i + 1];
              const s3 = mSwings[i + 2];
              const s4 = mSwings[i + 3];
              if (s1.type === impType && s1.idx > m0.idx && s4.idx < mEndPt.idx) {
                candidates.push([m0, s1, s2, s3, s4, mEndPt]);
              }
            }
            // Also build compressed macro swings ignoring minor <2% counter-moves
            const macroSwings: Array<{ idx: number; price: number; type: 'HIGH' | 'LOW' }> = [];
            const minSwingAmp = Math.max(1e-6, Math.abs(mEndPt.price - m0.price) * 0.04);
            for (const sw of mSwings) {
              const prev = macroSwings[macroSwings.length - 1];
              if (!prev) {
                if (sw.type === impType && Math.abs(sw.price - m0.price) >= minSwingAmp) macroSwings.push(sw);
              } else if (sw.type === prev.type) {
                const better = (sw.type === 'HIGH' && sw.price > prev.price) || (sw.type === 'LOW' && sw.price < prev.price);
                if (better) macroSwings[macroSwings.length - 1] = sw;
              } else if (Math.abs(sw.price - prev.price) >= minSwingAmp) {
                macroSwings.push(sw);
              }
            }
            for (let i = 0; i + 3 < macroSwings.length && candidates.length < 24; i++) {
              const s1 = macroSwings[i];
              const s2 = macroSwings[i + 1];
              const s3 = macroSwings[i + 2];
              const s4 = macroSwings[i + 3];
              if (s1.type === impType && s1.idx > m0.idx && s4.idx < mEndPt.idx) {
                candidates.push([m0, s1, s2, s3, s4, mEndPt]);
              }
            }
          }

          // Deduplicate candidate tuples BEFORE running validateStructure to keep generation sub-50ms
          const seenCandKeys = new Set<string>();
          const uniqueCandidates = candidates
            .filter(pts => {
              const k = pts.map(p => p.idx).join(',');
              if (seenCandKeys.has(k)) return false;
              seenCandKeys.add(k);
              return true;
            })
            .slice(0, 8);

          const outList: Array<{ verts: WaveVertex[]; pattern: PatternFamily; score: number }> = [];
          const tryPatterns: PatternFamily[] = opts?.partial3 ? ['IDEAL_CYCLE'] : ['IDEAL_CYCLE', 'TERMINAL', 'LEADING_DIAGONAL'];
          for (const pts of uniqueCandidates) {
            const verts: WaveVertex[] = pts.map((pt, idx) =>
              makeVert(idx === 0 ? '0' : lbl(String(idx)), pt.idx, pt.price, idx < pts.length - 1)
            );
            for (const pType of tryPatterns) {
              const v = this.validateStructure(pType, verts, mDir, 'ROOT', '', candles, {
                skipUnifiedDetection: true,
                skipSequenceValidation: true
              });
              const hardPass = v.rules.filter(r => r.type === 'HARD').every(r => r.passed);
              if (hardPass) {
                outList.push({ verts, pattern: pType, score: v.validityScore });
              }
            }
          }
          outList.sort((a, b) => {
            const diff = b.score - a.score;
            if (Math.abs(diff) >= 6) return diff;
            return this.getPatternPriorityRank(a.pattern) - this.getPatternPriorityRank(b.pattern);
          });
          const bestByPat = new Map<PatternFamily, { verts: WaveVertex[]; pattern: PatternFamily }>();
          for (const item of outList) {
            if (!bestByPat.has(item.pattern)) {
              const finalVerts = opts?.excludeOrigin ? item.verts.slice(1) : item.verts;
              bestByPat.set(item.pattern, { verts: finalVerts, pattern: item.pattern });
            }
          }
          return Array.from(bestByPat.values());
        };

        const allSwings = extractAlternatingSwings(safeStart, safeEnd, isBull ? 'LOW' : 'HIGH');
        const tsSeq = Date.now();

        // --- Chain Family 1: Motive (1-5) -> Corrective (A-B-C / A-B-C-D-E / active A / A-B) ---
        const mToCSplits = new Set<number>();
        const splitTargetType: 'HIGH' | 'LOW' = isBull ? 'HIGH' : 'LOW';
        if (!isBoundedChild && w5.idx - safeStart >= 6 && safeEnd - w5.idx >= 2) {
          mToCSplits.add(w5.idx);
        }
        const macroPeakSplit = pickPeak(
          safeStart + Math.max(6, Math.round(span * 0.25)),
          safeEnd - 2,
          splitTargetType
        );
        if (macroPeakSplit.idx - safeStart >= 6 && safeEnd - macroPeakSplit.idx >= 2) {
          mToCSplits.add(macroPeakSplit.idx);
        }
        for (const sw of allSwings) {
          const frac = (sw.idx - safeStart) / Math.max(1, span);
          if (sw.type === splitTargetType && frac >= 0.35 && frac <= 0.92 && safeEnd - sw.idx >= 2) {
            mToCSplits.add(sw.idx);
          }
        }
        [0.48, 0.58, 0.68, 0.80, 0.88].forEach(frac => {
          const approx = safeStart + Math.round(span * frac);
          const pk = pickPeak(Math.max(safeStart + 6, approx - 4), Math.min(safeEnd - 2, approx + 4), splitTargetType);
          if (pk.idx - safeStart >= 6 && safeEnd - pk.idx >= 2) mToCSplits.add(pk.idx);
        });

        const bestMotiveThenCorrByPair = new Map<string, WaveScenario>();
        let bestThreePhaseCycle: WaveScenario | null = null;

        for (const splitIdx of Array.from(mToCSplits).slice(0, 5)) {
          const motiveBuilt = buildMotivePhaseVertices(safeStart, splitIdx, inferredDir);
          if (motiveBuilt.length === 0) continue;
          const corrDir: WaveDirection = isBull ? 'BEARISH' : 'BULLISH';
          const corrOriginType: 'HIGH' | 'LOW' = isBull ? 'HIGH' : 'LOW';
          const corrOppType: 'HIGH' | 'LOW' = isBull ? 'LOW' : 'HIGH';
          const splitOriginPrice = isBull ? candles[splitIdx].high : candles[splitIdx].low;
          const tailPriceBreachedSplit = isBull
            ? candles[safeEnd].close > splitOriginPrice
            : candles[safeEnd].close < splitOriginPrice;
          const postSpan = safeEnd - splitIdx;

          const postSliceHigh = Math.max(...candles.slice(splitIdx + 1, safeEnd + 1).map(c => c.high));
          const postSliceLow = Math.min(...candles.slice(splitIdx + 1, safeEnd + 1).map(c => c.low));
          const maxExceedsSplit = isBull ? postSliceHigh > splitOriginPrice * 1.001 : postSliceLow < splitOriginPrice * 0.999;

          // Build complete corrective continuations (A-B-C / A-B-C-D-E) when >= 4 bars remain
          const corrSuite =
            !tailPriceBreachedSplit && postSpan >= 4
              ? buildCorrectiveSuite(splitIdx, safeEnd, corrDir, 'CORRECTION_PHASE', {
                  skipHeavyValidation: true
                }).filter(cs => {
                  if (
                    cs.isExcludedRunningFlat ||
                    cs.isInvalidTriangle ||
                    !cs.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed)
                  ) {
                    return false;
                  }
                  const firstCorrV = cs.vertices[1];
                  if (!firstCorrV) return false;
                  const aValidDir = isBull ? firstCorrV.price < splitOriginPrice : firstCorrV.price > splitOriginPrice;
                  if (!aValidDir) return false;
                  if (cs.patternType === 'ZIGZAG' && maxExceedsSplit) {
                    const anyExceed = cs.vertices.slice(1).some(v => (isBull ? v.price > splitOriginPrice * 1.001 : v.price < splitOriginPrice * 0.999));
                    if (anyExceed) return false;
                  }
                  return true;
                })
              : [];

          // Build partial active corrective continuations (5->A and 5->A->B) when post-5 correction is unfolding
          const postPartialCandidates: Array<{
            verts: WaveVertex[];
            corrPattern: PatternFamily;
            legKind: 'PARTIAL_A' | 'PARTIAL_AB';
            tagFa: string;
          }> = [];

          if (!tailPriceBreachedSplit && postSpan >= 2) {
            const motIdeal = motiveBuilt.find(m => m.pattern === 'IDEAL_CYCLE') || motiveBuilt[0];
            const motStartP = motIdeal.verts[0]?.price ?? splitOriginPrice;
            const motW4P = motIdeal.verts[motIdeal.verts.length - 2]?.price ?? splitOriginPrice;
            const motHeight = Math.max(1e-6, Math.abs(splitOriginPrice - motStartP));
            const w5Height = Math.max(1e-6, Math.abs(splitOriginPrice - motW4P));
            const minLegAThresh = Math.max(motHeight * 0.04, w5Height * 0.10);

            // 1-Leg Active Correction (5 -> A) when post-split peak wasn't exceeded before A
            if (!maxExceedsSplit) {
              const aExtreme = pickPeak(splitIdx + 1, safeEnd, corrOppType);
              const legAHeight = isBull ? splitOriginPrice - aExtreme.price : aExtreme.price - splitOriginPrice;
              if (aExtreme.idx > splitIdx && legAHeight >= minLegAThresh) {
                postPartialCandidates.push({
                  verts: [makeVert(fmt('A'), aExtreme.idx, aExtreme.price, false)],
                  corrPattern: 'ZIGZAG',
                  legKind: 'PARTIAL_A',
                  tagFa: 'گام اصلاحی A (آغاز اصلاح)'
                });
              }
            }

            // 2-Leg Active Correction (5 -> A -> B)
            if (postSpan >= 3) {
              const postSwings = extractAlternatingSwings(splitIdx, safeEnd, corrOriginType);
              const abPairs: Array<{ a: { idx: number; price: number }; b: { idx: number; price: number } }> = [];
              for (let si = 0; si + 1 < postSwings.length; si++) {
                const sA = postSwings[si];
                const sB = postSwings[si + 1];
                if (sA.type === corrOppType && sB.type === corrOriginType && sA.idx > splitIdx && sB.idx <= safeEnd) {
                  abPairs.push({ a: sA, b: sB });
                }
              }
              const aEarly = pickPeak(splitIdx + 1, Math.max(splitIdx + 1, safeEnd - 1), corrOppType);
              if (aEarly.idx > splitIdx && aEarly.idx < safeEnd) {
                const bTail = pickPeak(aEarly.idx + 1, safeEnd, corrOriginType);
                if (bTail.idx > aEarly.idx) abPairs.push({ a: aEarly, b: bTail });
              }
              for (const { a: sA, b: sB } of abPairs) {
                const aLen = isBull ? splitOriginPrice - sA.price : sA.price - splitOriginPrice;
                if (aLen < minLegAThresh) continue;
                const bLen = isBull ? sB.price - sA.price : sA.price - sB.price;
                if (bLen <= 0) continue;
                const retB = bLen / aLen;
                if (retB >= 0.22 && retB <= 1.38) {
                  const abPat: PatternFamily = retB > 1.001 ? 'FLAT_EXPANDED' : retB >= 0.618 ? 'FLAT_REGULAR' : 'ZIGZAG';
                  postPartialCandidates.push({
                    verts: [makeVert(fmt('A'), sA.idx, sA.price, true), makeVert(fmt('B'), sB.idx, sB.price, false)],
                    corrPattern: abPat,
                    legKind: 'PARTIAL_AB',
                    tagFa: 'گام‌های اصلاحی A-B (در انتظار C)'
                  });
                }
              }
            }
          }

          for (const mot of motiveBuilt) {
            const motEndVert = mot.verts[mot.verts.length - 1];
            const motFirstVert = mot.verts[0];
            for (const corr of corrSuite) {
              if (corr.vertices.length < 4) continue;
              const corrAnchoredTail = corr.vertices.slice(1).map((cv, ci) => ({
                ...cv,
                label: cv.label.replace(/[()VW\s]/g, ''),
                isConfirmed: ci < corr.vertices.length - 2
              }));
              // Ensure vertex 5 connects seamlessly to first corrective leg
              const chainedVerts: WaveVertex[] = [
                ...mot.verts.map(v => ({ ...v, isConfirmed: true })),
                ...corrAnchoredTail
              ];
              // Guarantee monotonic candleIndex
              let monotonicOk = true;
              for (let k = 1; k < chainedVerts.length; k++) {
                if (chainedVerts[k].candleIndex <= chainedVerts[k - 1].candleIndex) {
                  monotonicOk = false;
                  break;
                }
              }
              if (!monotonicOk || !motEndVert || !motFirstVert) continue;

              const phases: SequentialWavePhaseDescriptor[] = [
                {
                  phaseIndex: 1,
                  role: 'MOTIVE',
                  patternType: mot.pattern,
                  direction: inferredDir,
                  startVertexIndex: 0,
                  endVertexIndex: mot.verts.length - 1,
                  labelFa: PATTERN_LABELS_FA[mot.pattern].split('(')[0].trim(),
                  subwaveSignature: '1-2-3-4-5'
                },
                {
                  phaseIndex: 2,
                  role: 'CORRECTIVE',
                  patternType: corr.patternType,
                  direction: corrDir,
                  startVertexIndex: mot.verts.length - 1,
                  endVertexIndex: chainedVerts.length - 1,
                  labelFa: PATTERN_LABELS_FA[corr.patternType].split('(')[0].trim(),
                  subwaveSignature: corrAnchoredTail.map(v => v.label).join('-')
                }
              ];

              const valSeq = this.validateStructure(
                mot.pattern,
                chainedVerts,
                inferredDir,
                'ROOT',
                '',
                candles,
                { sequencePhases: phases, skipUnifiedDetection: true }
              );
              if (!valSeq.isValid) continue;

              const corrShort = PATTERN_LABELS_FA[corr.patternType].split('(')[0].trim();
              const motShort = mot.pattern === 'TERMINAL' ? 'ترمینال ۵موجی' : mot.pattern === 'LEADING_DIAGONAL' ? 'قطر پیشرو ۵موجی' : 'سیکل ۵موجی';
              const seqName = `توالی موجی: ${motShort} ← ${corrShort} (${phases[1].subwaveSignature})`;
              const seqSc: WaveScenario = this.withScenarioValidationMetadata(
                {
                  id: `sc_seq_mc_${mot.pattern}_${corr.patternType}_${tsSeq}_${splitIdx}`,
                  name: seqName,
                  color:
                    corr.patternType === 'ZIGZAG'
                      ? SCENARIO_COLORS[3]
                      : corr.patternType.startsWith('TRIANGLE')
                      ? SCENARIO_COLORS[2]
                      : SCENARIO_COLORS[5],
                  isPrimary: false,
                  isLocked: false,
                  isSelectedForTree: false,
                  isPartial: false,
                  patternType: mot.pattern,
                  degree,
                  direction: inferredDir,
                  vertices: chainedVerts,
                  currentWave: `توالی ${motShort} ← ${corrShort}`,
                  completionPercentage: 100,
                  validityScore: valSeq.validityScore,
                  idealnessScore: valSeq.idealnessScore,
                  confidenceScore: valSeq.confidenceScore,
                  invalidationPrice: valSeq.invalidationPrice,
                  targets: valSeq.targets,
                  rulesResults: valSeq.rules,
                  source: 'AI',
                  timeframe,
                  parentNodeId,
                  parentLegLabel,
                  metadata: {
                    scenarioCategory: 'SEQUENTIAL',
                    sequenceKind: 'MOTIVE_THEN_CORRECTIVE',
                    sequencePhases: phases
                  }
                },
                valSeq,
                candles
              );

              const pairKey = `${mot.pattern}::${corr.patternType}::${corrAnchoredTail.length}`;
              const prevPair = bestMotiveThenCorrByPair.get(pairKey);
              if (!prevPair || seqSc.validityScore > prevPair.validityScore) {
                bestMotiveThenCorrByPair.set(pairKey, seqSc);
              }
            }

            // Emit partial 1-leg (5->A) & 2-leg (5->A->B) Motive+Corrective candidates for primary IDEAL_CYCLE / TERMINAL
            if (mot.pattern === 'IDEAL_CYCLE' || mot.pattern === 'TERMINAL') {
              for (const pCorr of postPartialCandidates) {
                const corrTail = pCorr.verts.map(v => ({
                  ...v,
                  label: v.label.replace(/[()VW\s]/g, '')
                }));
                const chainedVerts: WaveVertex[] = [
                  ...mot.verts.map(v => ({ ...v, isConfirmed: true })),
                  ...corrTail
                ];
                let monotonicOk = true;
                for (let k = 1; k < chainedVerts.length; k++) {
                  if (chainedVerts[k].candleIndex <= chainedVerts[k - 1].candleIndex) {
                    monotonicOk = false;
                    break;
                  }
                }
                if (!monotonicOk) continue;

                const phases: SequentialWavePhaseDescriptor[] = [
                  {
                    phaseIndex: 1,
                    role: 'MOTIVE',
                    patternType: mot.pattern,
                    direction: inferredDir,
                    startVertexIndex: 0,
                    endVertexIndex: mot.verts.length - 1,
                    labelFa: PATTERN_LABELS_FA[mot.pattern].split('(')[0].trim(),
                    subwaveSignature: '1-2-3-4-5'
                  },
                  {
                    phaseIndex: 2,
                    role: 'CORRECTIVE',
                    patternType: pCorr.corrPattern,
                    direction: corrDir,
                    startVertexIndex: mot.verts.length - 1,
                    endVertexIndex: chainedVerts.length - 1,
                    labelFa: PATTERN_LABELS_FA[pCorr.corrPattern].split('(')[0].trim(),
                    subwaveSignature: corrTail.map(v => v.label).join('-')
                  }
                ];

                const valPartialSeq = this.validateStructure(
                  mot.pattern,
                  chainedVerts,
                  inferredDir,
                  'ROOT',
                  '',
                  candles,
                  { sequencePhases: phases, skipUnifiedDetection: true }
                );
                if (!valPartialSeq.isValid) continue;

                const motShort = mot.pattern === 'TERMINAL' ? 'ترمینال ۵موجی' : 'سیکل ۵موجی';
                const partSc: WaveScenario = this.withScenarioValidationMetadata(
                  {
                    id: `sc_seq_mc_${pCorr.legKind}_${mot.pattern}_${tsSeq}_${splitIdx}_${corrTail.length}`,
                    name: `توالی موجی: ${motShort} ← ${pCorr.tagFa}`,
                    color: pCorr.legKind === 'PARTIAL_AB' ? SCENARIO_COLORS[4] : SCENARIO_COLORS[2],
                    isPrimary: false,
                    isLocked: false,
                    isSelectedForTree: false,
                    isPartial: false,
                    patternType: mot.pattern,
                    degree,
                    direction: inferredDir,
                    vertices: chainedVerts,
                    currentWave: pCorr.tagFa,
                    completionPercentage: pCorr.legKind === 'PARTIAL_AB' ? 92 : 88,
                    validityScore: valPartialSeq.validityScore,
                    idealnessScore: valPartialSeq.idealnessScore,
                    confidenceScore: valPartialSeq.confidenceScore,
                    invalidationPrice: valPartialSeq.invalidationPrice,
                    targets: valPartialSeq.targets,
                    rulesResults: valPartialSeq.rules,
                    source: 'AI',
                    timeframe,
                    parentNodeId,
                    parentLegLabel,
                    metadata: {
                      scenarioCategory: 'SEQUENTIAL',
                      sequenceKind: 'MOTIVE_THEN_CORRECTIVE',
                      sequencePhases: phases
                    }
                  },
                  valPartialSeq,
                  candles
                );

                const partialRankScore = (sc: WaveScenario) => {
                  const tr = Math.max(0, safeEnd - (sc.vertices[sc.vertices.length - 1]?.candleIndex ?? safeEnd));
                  return sc.validityScore - (tr >= 5 ? Math.min(20, Math.round((tr / Math.max(1, span)) * 40)) : 0);
                };

                const pKey = `${mot.pattern}::${pCorr.legKind}`;
                const prevP = bestMotiveThenCorrByPair.get(pKey);
                if (!prevP || partialRankScore(partSc) > partialRankScore(prevP)) {
                  bestMotiveThenCorrByPair.set(pKey, partSc);
                }
              }
            }
          }

          // Optional 3-Phase Sequence: 1-5 -> A-B-C -> (1)-(2)-(3) when span >= 46
          if (span >= 46 && splitIdx - safeStart >= 14 && safeEnd - splitIdx >= 18) {
            const secondSplitApprox = splitIdx + Math.round((safeEnd - splitIdx) * 0.45);
            const secondOriginType: 'HIGH' | 'LOW' = isBull ? 'LOW' : 'HIGH';
            const cTurn = pickPeak(
              Math.max(splitIdx + 5, secondSplitApprox - 4),
              Math.min(safeEnd - 6, secondSplitApprox + 4),
              secondOriginType
            );
            const motPhase1 = motiveBuilt.find(m => m.pattern === 'IDEAL_CYCLE') || motiveBuilt[0];
            const midCorr = buildCorrectiveSuite(splitIdx, cTurn.idx, isBull ? 'BEARISH' : 'BULLISH', 'CORRECTION_PHASE', {
              skipHeavyValidation: true
            }).find(
              cs =>
                !cs.isExcludedRunningFlat &&
                !cs.isInvalidTriangle &&
                cs.vertices.length === 4 &&
                cs.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed)
            );
            const nextMot = buildMotivePhaseVertices(cTurn.idx, safeEnd, inferredDir, {
              partial3: true,
              labelPrefix: 'PAREN',
              excludeOrigin: true
            })[0];

            if (motPhase1 && midCorr && nextMot) {
              const midVerts = midCorr.vertices.slice(1).map(v => ({
                ...v,
                label: v.label.replace(/[()VW\s]/g, ''),
                isConfirmed: true
              }));
              const verts3Phase = [
                ...motPhase1.verts.map(v => ({ ...v, isConfirmed: true })),
                ...midVerts,
                ...nextMot.verts
              ];
              let mono3 = true;
              for (let k = 1; k < verts3Phase.length; k++) {
                if (verts3Phase[k].candleIndex <= verts3Phase[k - 1].candleIndex) {
                  mono3 = false;
                  break;
                }
              }
              if (mono3) {
                const phases3: SequentialWavePhaseDescriptor[] = [
                  {
                    phaseIndex: 1,
                    role: 'MOTIVE',
                    patternType: motPhase1.pattern,
                    direction: inferredDir,
                    startVertexIndex: 0,
                    endVertexIndex: motPhase1.verts.length - 1,
                    labelFa: 'موج اصلی اول',
                    subwaveSignature: '1-2-3-4-5'
                  },
                  {
                    phaseIndex: 2,
                    role: 'CORRECTIVE',
                    patternType: midCorr.patternType,
                    direction: isBull ? 'BEARISH' : 'BULLISH',
                    startVertexIndex: motPhase1.verts.length - 1,
                    endVertexIndex: motPhase1.verts.length - 1 + midVerts.length,
                    labelFa: PATTERN_LABELS_FA[midCorr.patternType].split('(')[0].trim(),
                    subwaveSignature: 'A-B-C'
                  },
                  {
                    phaseIndex: 3,
                    role: 'MOTIVE',
                    patternType: nextMot.pattern,
                    direction: inferredDir,
                    startVertexIndex: motPhase1.verts.length - 1 + midVerts.length,
                    endVertexIndex: verts3Phase.length - 1,
                    labelFa: 'موج اصلی جدید',
                    subwaveSignature: '(1)-(2)-(3)'
                  }
                ];
                const val3 = this.validateStructure(
                  motPhase1.pattern,
                  verts3Phase,
                  inferredDir,
                  'ROOT',
                  '',
                  candles,
                  { sequencePhases: phases3, skipUnifiedDetection: true }
                );
                if (val3.isValid) {
                  const sc3 = this.withScenarioValidationMetadata(
                    {
                      id: `sc_seq_3p_${tsSeq}_${splitIdx}`,
                      name: 'چرخه سه‌فازی متوالی: ۵موجی ← اصلاح ABC ← موج اصلی جدید (1-2-3)',
                      color: SCENARIO_COLORS[6],
                      isPrimary: false,
                      isLocked: false,
                      isSelectedForTree: false,
                      isPartial: true,
                      patternType: motPhase1.pattern,
                      degree,
                      direction: inferredDir,
                      vertices: verts3Phase,
                      currentWave: 'فاز ۳: شروع سیکل جدید (1)-(2)-(3)',
                      completionPercentage: 82,
                      validityScore: val3.validityScore,
                      idealnessScore: val3.idealnessScore,
                      confidenceScore: val3.confidenceScore,
                      invalidationPrice: val3.invalidationPrice,
                      targets: val3.targets,
                      rulesResults: val3.rules,
                      source: 'AI',
                      timeframe,
                      parentNodeId,
                      parentLegLabel,
                      metadata: {
                        sequenceKind: 'MULTI_PHASE_CYCLE',
                        sequencePhases: phases3
                      }
                    },
                    val3,
                    candles
                  );
                  if (!bestThreePhaseCycle || sc3.validityScore > bestThreePhaseCycle.validityScore) {
                    bestThreePhaseCycle = sc3;
                  }
                }
              }
            }
          }
        }

        // --- Chain Family 2: Corrective (A-B-C / A-E) -> Motive (1-5 / (1)-(2)-(3)) ---
        const cToMSplits = new Set<number>();
        const cmTurnType: 'HIGH' | 'LOW' = isBull ? 'LOW' : 'HIGH';
        for (const sw of allSwings) {
          const frac = (sw.idx - safeStart) / Math.max(1, span);
          if (sw.type === cmTurnType && frac >= 0.16 && frac <= 0.65 && safeEnd - sw.idx >= 5) {
            cToMSplits.add(sw.idx);
          }
        }
        [0.24, 0.34, 0.44, 0.54].forEach(frac => {
          const approx = safeStart + Math.round(span * frac);
          const pk = pickPeak(Math.max(safeStart + 5, approx - 5), Math.min(safeEnd - 6, approx + 5), cmTurnType);
          if (pk.idx - safeStart >= 4 && safeEnd - pk.idx >= 5) cToMSplits.add(pk.idx);
        });

        const bestCorrThenMotiveByPair = new Map<string, WaveScenario>();

        for (const splitIdx of Array.from(cToMSplits).slice(0, 6)) {
          const headCorrDir: WaveDirection = isBull ? 'BEARISH' : 'BULLISH';
          const headCorrOriginType: 'HIGH' | 'LOW' = isBull ? 'HIGH' : 'LOW';
          const localCorrPeak = pickPeak(safeStart, Math.max(safeStart, splitIdx - 4), headCorrOriginType);
          const headAnchors =
            localCorrPeak.idx !== safeStart && splitIdx - localCorrPeak.idx >= 4
              ? [localCorrPeak.idx, safeStart]
              : [safeStart];

          const headCorrectives: WaveScenario[] = [];
          for (const hStart of headAnchors) {
            const list = buildCorrectiveSuite(hStart, splitIdx, headCorrDir, 'CORRECTION_PHASE', {
              skipHeavyValidation: true
            }).filter(cs => {
              if (
                cs.isExcludedRunningFlat ||
                cs.isInvalidTriangle ||
                !cs.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed)
              ) {
                return false;
              }
              const v0c = cs.vertices[0];
              const v1c = cs.vertices[1];
              if (!v0c || !v1c) return false;
              return isBull ? v1c.price < v0c.price : v1c.price > v0c.price;
            });
            headCorrectives.push(...list);
            if (list.length > 0) break;
          }
          if (headCorrectives.length === 0) continue;

          const tailPeakEnd = pickPeak(
            Math.min(safeEnd, splitIdx + 5),
            safeEnd,
            isBull ? 'HIGH' : 'LOW'
          ).idx;
          const tailEnds = tailPeakEnd !== safeEnd && tailPeakEnd - splitIdx >= 6 ? [safeEnd, tailPeakEnd] : [safeEnd];
          let tailMotives: Array<{ verts: WaveVertex[]; pattern: PatternFamily }> = [];
          for (const mEndCand of tailEnds) {
            tailMotives = buildMotivePhaseVertices(splitIdx, mEndCand, inferredDir, {
              excludeOrigin: true
            });
            if (tailMotives.length > 0) break;
          }
          if (tailMotives.length === 0) {
            tailMotives = buildMotivePhaseVertices(splitIdx, tailEnds[0], inferredDir, {
              partial3: true,
              excludeOrigin: true
            });
          }
          if (tailMotives.length === 0) continue;

          for (const hCorr of headCorrectives) {
            const cleanHead = hCorr.vertices.map((v, vi) => ({
              ...v,
              label: vi === 0 ? '0' : v.label.replace(/[()VW\s]/g, ''),
              isConfirmed: true
            }));
            for (const tMot of tailMotives) {
              const chainedVerts = [...cleanHead, ...tMot.verts];
              let monotonicOk = true;
              for (let k = 1; k < chainedVerts.length; k++) {
                if (chainedVerts[k].candleIndex <= chainedVerts[k - 1].candleIndex) {
                  monotonicOk = false;
                  break;
                }
              }
              if (!monotonicOk) continue;

              const phases: SequentialWavePhaseDescriptor[] = [
                {
                  phaseIndex: 1,
                  role: 'CORRECTIVE',
                  patternType: hCorr.patternType,
                  direction: headCorrDir,
                  startVertexIndex: 0,
                  endVertexIndex: cleanHead.length - 1,
                  labelFa: PATTERN_LABELS_FA[hCorr.patternType].split('(')[0].trim(),
                  subwaveSignature: cleanHead.slice(1).map(v => v.label).join('-')
                },
                {
                  phaseIndex: 2,
                  role: 'MOTIVE',
                  patternType: tMot.pattern,
                  direction: inferredDir,
                  startVertexIndex: cleanHead.length - 1,
                  endVertexIndex: chainedVerts.length - 1,
                  labelFa: PATTERN_LABELS_FA[tMot.pattern].split('(')[0].trim(),
                  subwaveSignature: tMot.verts.map(v => v.label).join('-')
                }
              ];

              const valCm = this.validateStructure(
                hCorr.patternType,
                chainedVerts,
                headCorrDir,
                'ROOT',
                '',
                candles,
                { sequencePhases: phases, skipUnifiedDetection: true }
              );
              if (!valCm.isValid) continue;

              const hShort = PATTERN_LABELS_FA[hCorr.patternType].split('(')[0].trim();
              const tShort = tMot.pattern === 'TERMINAL' ? 'ترمینال ۵موجی' : tMot.pattern === 'LEADING_DIAGONAL' ? 'قطر پیشرو ۵موجی' : 'سیکل ۵موجی';
              const isTailPartial = tMot.verts.length < 5;
              const cmSc: WaveScenario = this.withScenarioValidationMetadata(
                {
                  id: `sc_seq_cm_${hCorr.patternType}_${tMot.pattern}_${tsSeq}_${splitIdx}`,
                  name: `توالی موجی: ${hShort} ← ${tShort} (${phases[0].subwaveSignature} ← ${phases[1].subwaveSignature})`,
                  color: hCorr.patternType === 'ZIGZAG' ? SCENARIO_COLORS[4] : SCENARIO_COLORS[7],
                  isPrimary: false,
                  isLocked: false,
                  isSelectedForTree: false,
                  isPartial: isTailPartial,
                  patternType: hCorr.patternType,
                  degree,
                  direction: headCorrDir,
                  vertices: chainedVerts,
                  currentWave: `پایان اصلاح ${hShort} ← ${tMot.verts[tMot.verts.length - 1]?.label || '۵'} از ${tShort}`,
                  completionPercentage: isTailPartial ? 85 : 100,
                  validityScore: valCm.validityScore,
                  idealnessScore: valCm.idealnessScore,
                  confidenceScore: valCm.confidenceScore,
                  invalidationPrice: valCm.invalidationPrice,
                  targets: valCm.targets,
                  rulesResults: valCm.rules,
                  source: 'AI',
                  timeframe,
                  parentNodeId,
                  parentLegLabel,
                  metadata: {
                    scenarioCategory: 'SEQUENTIAL',
                    sequenceKind: 'CORRECTIVE_THEN_MOTIVE',
                    sequencePhases: phases
                  }
                },
                valCm,
                candles
              );

              const pairKey = `${hCorr.patternType}::${tMot.pattern}::${phases[1].subwaveSignature}`;
              const prevPair = bestCorrThenMotiveByPair.get(pairKey);
              if (!prevPair || cmSc.validityScore > prevPair.validityScore) {
                bestCorrThenMotiveByPair.set(pairKey, cmSc);
              }
            }
          }
        }

        scenarios.push(...bestMotiveThenCorrByPair.values());
        scenarios.push(...bestCorrThenMotiveByPair.values());
        if (bestThreePhaseCycle) scenarios.push(bestThreePhaseCycle);
      }

      // Deduplicate keeping the best scenario per (patternType + direction + vertexSignature + phaseTag + sequenceSignature)
      const dedupMap = new Map<string, WaveScenario>();
      for (const sc of scenarios) {
        const isPhase = sc.name.startsWith('فاز اصلاحی:');
        const vertSig = sc.vertices.map(v => v.label.replace(/[()VW\s]/g, '')).join('-');
        const seqSig = sc.metadata?.sequencePhases
          ? `${sc.metadata.sequenceKind}::${sc.metadata.sequencePhases
              .map(p => `${p.patternType}[${p.subwaveSignature}]`)
              .join('>')}`
          : '';
        const key = `${sc.patternType}::${sc.direction}::${Boolean(sc.isPartial)}::${isPhase}::${
          sc.isPartial || sc.patternType === 'COMPLEX_COMBINATION' ? vertSig : sc.vertices.length
        }::${seqSig}`;
        const existing = dedupMap.get(key);
        if (!existing || sc.validityScore > existing.validityScore) {
          dedupMap.set(key, sc);
        }
      }
      const uniqueScenarios = Array.from(dedupMap.values()).map(sc => {
        const cat = getScenarioCategory(sc);
        return sc.metadata?.scenarioCategory === cat
          ? sc
          : {
              ...sc,
              metadata: {
                ...sc.metadata,
                scenarioCategory: cat
              }
            };
      });

      // Evaluate Trend Regime + Chart Coverage + Uncovered Post-Wave-5 Corrective Legs
      const regime = this.classifyMarketTrend(candles.slice(safeStart, safeEnd + 1));
      const isHardOk = (sc: WaveScenario) =>
        sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed) &&
        !sc.isExcludedRunningFlat &&
        !sc.isInvalidTriangle;
      const isCorrectiveType = (p: PatternFamily) =>
        [
          'ZIGZAG',
          'FLAT_REGULAR',
          'FLAT_EXPANDED',
          'FLAT_RUNNING',
          'TRIANGLE_CONVERGING',
          'TRIANGLE_EXPANDING',
          'COMPLEX_COMBINATION'
        ].includes(p);

      const hasUncoveredPostMotiveCorrection = (sc: WaveScenario): number => {
        if (
          sc.metadata?.sequenceKind ||
          sc.isPartial ||
          isCorrectiveType(sc.patternType) ||
          sc.vertices.length < 6
        ) {
          return 0;
        }
        const firstV = sc.vertices[0];
        const prevV = sc.vertices[sc.vertices.length - 2];
        const lastV = sc.vertices[sc.vertices.length - 1];
        const trailing = Math.max(0, safeEnd - lastV.candleIndex);
        if (trailing < 2) return 0;

        const isScBull = sc.direction === 'BULLISH';
        const tailSlice = candles.slice(lastV.candleIndex + 1, safeEnd + 1);
        if (tailSlice.length === 0) return 0;
        const postExt = isScBull
          ? Math.min(...tailSlice.map(c => c.low))
          : Math.max(...tailSlice.map(c => c.high));
        const postExtDiff = isScBull ? lastV.price - postExt : postExt - lastV.price;
        const postCloseDiff = isScBull ? lastV.price - candles[safeEnd].close : candles[safeEnd].close - lastV.price;
        const w5Span = Math.max(1e-6, Math.abs(lastV.price - prevV.price));
        const impSpan = Math.max(1e-6, Math.abs(lastV.price - firstV.price));

        if (postCloseDiff > 0 && postExtDiff >= Math.max(w5Span * 0.14, impSpan * 0.04)) {
          return trailing >= 10 || postExtDiff / w5Span >= 0.32 ? 10 : 7;
        }
        return 0;
      };

      const getChartFitScore = (sc: WaveScenario): number => {
        const lastVert = sc.vertices[sc.vertices.length - 1];
        const firstVert = sc.vertices[0];
        if (!lastVert || !firstVert) return sc.validityScore;
        const timeCov = span > 0 ? Math.max(0, lastVert.candleIndex - firstVert.candleIndex) / span : 1;
        const trailing = Math.max(0, safeEnd - lastVert.candleIndex);
        let penalty = 0;

        if (sc.isPartial && trailing >= 4 && timeCov < 0.78) {
          penalty += Math.min(28, Math.round((0.82 - timeCov) * 45));
        }

        // Check whether price already completed a contradictory reversal after a partial stub's last vertex
        if (sc.isPartial && trailing >= 3) {
          const isScBull = sc.direction === 'BULLISH';
          const tailSlice = candles.slice(lastVert.candleIndex, safeEnd + 1);
          const extremeAfter = isScBull
            ? Math.min(...tailSlice.map(c => c.low))
            : Math.max(...tailSlice.map(c => c.high));
          const moveSpan = Math.max(1e-6, Math.abs(lastVert.price - firstVert.price));
          const postReversalRatio = Math.abs(lastVert.price - extremeAfter) / moveSpan;
          if (postReversalRatio > 0.45) {
            penalty += 14;
          }
        }

        // Penalize pure 0-5 Motive counts when meaningful corrective leg(s) are clearly present after Wave 5
        penalty += hasUncoveredPostMotiveCorrection(sc);

        // Penalize incomplete post-5 partial legs (5->A / 5->A->B) when many bars remain unmodeled after their tip
        const p2 = sc.metadata?.sequencePhases?.[1];
        const isPost5Partial =
          sc.metadata?.sequenceKind === 'MOTIVE_THEN_CORRECTIVE' &&
          p2?.role === 'CORRECTIVE' &&
          p2.subwaveSignature.split('-').length < 3;
        if (isPost5Partial && trailing >= 6) {
          penalty += Math.min(20, Math.round((trailing / Math.max(1, span)) * 38));
        }

        // Reward sequential Motive+Corrective scenarios that capture both waves 1-5 and complete post-5 corrective leg(s) cleanly
        const seqBonus =
          sc.metadata?.sequenceKind === 'MOTIVE_THEN_CORRECTIVE' &&
          !sc.isPartial &&
          trailing <= 4 &&
          timeCov >= 0.85
            ? sc.vertices.length >= 9
              ? 8
              : isPost5Partial
              ? 2
              : 6
            : 0;

        // Slight coverage bonus when a complete structure spans nearly the whole analysis window
        const covBonus = !sc.isPartial && timeCov >= 0.72 ? 4 : 0;

        // Master Bahari Sessions 12 & 13 ranking preference: reward genuine >= 1.618 W3/W1 & valid channeling on Motive impulses (without artificially boosting exempt Diagonals over Corrective patterns)
        const isCoreImpulse =
          sc.patternType === 'IDEAL_CYCLE' ||
          sc.patternType === 'TERMINAL' ||
          sc.patternType === 'ANTI_TERMINAL';
        const w3Rule1618 = sc.rulesResults.find(r => r.ruleId === 'BAHARI_W3_MIN_1618');
        const chRule1213 = sc.rulesResults.find(r => r.ruleId === 'BAHARI_CHANNELING_S12_13');
        let bahariStrictAdj = 0;
        if (isCoreImpulse && w3Rule1618) {
          if (w3Rule1618.passed && w3Rule1618.details !== 'EXEMPT_PATTERN') {
            bahariStrictAdj += 3;
          } else if (!w3Rule1618.passed) {
            bahariStrictAdj += sc.patternType === 'IDEAL_CYCLE' ? -4 : -2;
          }
        }
        if (isCoreImpulse && chRule1213) {
          bahariStrictAdj += chRule1213.passed ? 2 : -3;
        }

        return sc.validityScore - penalty + covBonus + seqBonus + bahariStrictAdj;
      };

      const hasFullValidMotive = uniqueScenarios.some(
        s => !s.isPartial && !isCorrectiveType(s.patternType) && s.vertices.length >= 6 && isHardOk(s)
      );

      const sorted = uniqueScenarios.sort((a, b) => {
        const aHard = isHardOk(a);
        const bHard = isHardOk(b);
        if (aHard !== bHard) return aHard ? -1 : 1;

        const aCorr = isCorrectiveType(a.patternType);
        const bCorr = isCorrectiveType(b.patternType);
        const aFit = getChartFitScore(a);
        const bFit = getChartFitScore(b);

        // Do not let an incomplete 2-3 wave impulse stub defeat a valid complete Corrective pattern when no full 5-wave impulse fits
        if (aHard && bHard && aCorr !== bCorr) {
          const aIsPartialStub = Boolean(a.isPartial);
          const bIsPartialStub = Boolean(b.isPartial);
          if (aCorr && !aIsPartialStub && bIsPartialStub && (!hasFullValidMotive || regime.regime !== 'IMPULSE')) {
            if (aFit >= bFit - 6) return -1;
          }
          if (bCorr && !bIsPartialStub && aIsPartialStub && (!hasFullValidMotive || regime.regime !== 'IMPULSE')) {
            if (bFit >= aFit - 6) return 1;
          }
        }

        // If market regime is corrective/sideways and both are valid, compare fit directly
        if (regime.regime !== 'IMPULSE' && aCorr !== bCorr && aHard && bHard) {
          if (Math.abs(bFit - aFit) >= 4) return bFit - aFit;
        }

        // If one scenario stops early leaving post-5 corrective leg(s) undrawn and the other covers it via MOTIVE_THEN_CORRECTIVE, prefer higher fit directly
        if (
          aHard &&
          bHard &&
          (a.metadata?.sequenceKind === 'MOTIVE_THEN_CORRECTIVE') !==
            (b.metadata?.sequenceKind === 'MOTIVE_THEN_CORRECTIVE')
        ) {
          if (Math.abs(bFit - aFit) >= 4) return bFit - aFit;
        }

        const fitDiff = bFit - aFit;
        if (Math.abs(fitDiff) >= 8) return fitDiff;
        if (Boolean(a.isPartial) !== Boolean(b.isPartial)) {
          return a.isPartial ? 1 : -1;
        }
        const priDiff = this.getPatternPriorityRank(a.patternType) - this.getPatternPriorityRank(b.patternType);
        if (priDiff !== 0) return priDiff;
        return bFit - aFit;
      });

      const bestValid = sorted.find(s => isHardOk(s)) || sorted[0];
      const validCorrectives = sorted.filter(
        s =>
          s.id !== bestValid?.id &&
          isHardOk(s) &&
          getScenarioCategory(s) === 'CORRECTIVE' &&
          !s.isExcludedRunningFlat
      );
      const bestCorrectivePrimary = validCorrectives[0];
      const bestCorrectiveSecondary = validCorrectives.find(
        s => s.patternType !== bestCorrectivePrimary?.patternType
      );
      const bestMotiveAlt = sorted.find(
        s =>
          s.id !== bestValid?.id &&
          isHardOk(s) &&
          getScenarioCategory(s) === 'MOTIVE'
      );
      const bestSeqMotiveThenCorr = sorted.find(
        s => s.id !== bestValid?.id && isHardOk(s) && s.metadata?.sequenceKind === 'MOTIVE_THEN_CORRECTIVE'
      );
      const bestSeqCorrThenMotive = sorted.find(
        s => s.id !== bestValid?.id && isHardOk(s) && s.metadata?.sequenceKind === 'CORRECTIVE_THEN_MOTIVE'
      );
      const bestSeqMultiPhase = sorted.find(
        s => s.id !== bestValid?.id && isHardOk(s) && s.metadata?.sequenceKind === 'MULTI_PHASE_CYCLE'
      );

      return sorted.map(sc => ({
        ...sc,
        isPrimary: sc.id === bestValid?.id,
        isSelectedForTree:
          sc.id === bestValid?.id ||
          sc.id === bestCorrectivePrimary?.id ||
          sc.id === bestCorrectiveSecondary?.id ||
          sc.id === bestMotiveAlt?.id ||
          sc.id === bestSeqMotiveThenCorr?.id ||
          sc.id === bestSeqCorrThenMotive?.id ||
          sc.id === bestSeqMultiPhase?.id
      }));
    }

    // MOTIVE child role sort — strictly hard-rule-first + Bahari Session 9 §2.10 parent-slot awareness + C11/C13 harmony
    const parentSlotNorm = (parentLegLabel || '').replace(/[()VW\s]/g, '').toUpperCase();
    const isParentWave3 = /→3$|3$/.test(parentSlotNorm) && !/13|23/.test(parentSlotNorm);
    const isParentWave1OrA = /→1$|→A$|1$|A$/.test(parentSlotNorm);
    const isParentWave5OrC = /→5$|→C$|5$|C$/.test(parentSlotNorm);

    const getMotiveChildScore = (sc: WaveScenario): number => {
      const harmony = scoreBahariGeometryHarmony(sc.vertices, span);
      let slotBonus = 0;
      if (isParentWave3) {
        if (sc.patternType === 'IDEAL_CYCLE') slotBonus += 8;
        if (sc.patternType === 'ENDING_DIAGONAL' || sc.patternType === 'ANTI_DIAGONAL') slotBonus -= 10;
        if (sc.patternType === 'LEADING_DIAGONAL' || sc.patternType === 'ANTI_LEADING_DIAGONAL') slotBonus -= 6;
      } else if (isParentWave1OrA) {
        if (sc.patternType === 'IDEAL_CYCLE' || sc.patternType === 'LEADING_DIAGONAL') slotBonus += 5;
        if (sc.patternType === 'ENDING_DIAGONAL') slotBonus -= 8;
      } else if (isParentWave5OrC) {
        if (
          sc.patternType === 'IDEAL_CYCLE' ||
          sc.patternType === 'TERMINAL' ||
          sc.patternType === 'ANTI_TERMINAL' ||
          sc.patternType === 'ENDING_DIAGONAL'
        ) {
          slotBonus += 4;
        }
        if (sc.patternType === 'LEADING_DIAGONAL') slotBonus -= 6;
      }
      return sc.validityScore + sc.idealnessScore * 0.2 + harmony + slotBonus;
    };

    const isMotiveHardOk = (sc: WaveScenario) =>
      sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);

    const sortedMotiveChildren = [...scenarios].sort((a, b) => {
      const aHard = isMotiveHardOk(a);
      const bHard = isMotiveHardOk(b);
      if (aHard !== bHard) return aHard ? -1 : 1;
      const aScore = getMotiveChildScore(a);
      const bScore = getMotiveChildScore(b);
      const diff = bScore - aScore;
      if (Math.abs(diff) >= 6) return diff;
      const priDiff = this.getPatternPriorityRank(a.patternType) - this.getPatternPriorityRank(b.patternType);
      if (priDiff !== 0) return priDiff;
      return diff;
    });

    const primaryMotiveId = sortedMotiveChildren[0]?.id;
    let selectedMotiveCount = 0;
    return sortedMotiveChildren.map(sc => {
      const isPrim = sc.id === primaryMotiveId;
      const shouldOverlay = isPrim || (isMotiveHardOk(sc) && selectedMotiveCount < 3);
      if (shouldOverlay) selectedMotiveCount++;
      return {
        ...sc,
        isPrimary: isPrim,
        isSelectedForTree: shouldOverlay
      };
    });
  }

  /**
   * Generate actionable 1-click pattern morphs and candle-snapped geometric vertex fixes
   * for any rule violations or warnings in the current wave count.
   */
  public static generateFixSuggestions(
    pattern: PatternFamily,
    vertices: WaveVertex[],
    direction: WaveDirection,
    candles: Candle[],
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = ''
  ): WaveFixSuggestion[] {
    const summary = this.validateStructure(pattern, vertices, direction, parentRole, parentWaveLabel, candles);
    const suggestions: WaveFixSuggestion[] = [];
    const failedIds = new Set(summary.rules.filter(r => !r.passed).map(r => r.ruleId));

    if (vertices.length < 2 || candles.length === 0) {
      return suggestions;
    }

    // 0. Non-ideal 3-3-3-3-3 Diagonal pattern detected inside IDEAL_CYCLE / non-diagonal
    if (failedIds.has('DIAGONAL_33333_PATTERN_FLAG') && !pattern.includes('DIAGONAL')) {
      const diagRule = summary.rules.find(r => r.ruleId === 'DIAGONAL_33333_PATTERN_FLAG');
      const targetDiag =
        summary.nonIdealPatternFlag?.suggestedPattern || diagRule?.canBeSolvedByAlternate || 'ENDING_DIAGONAL';
      suggestions.push({
        id: 'fix_diagonal_33333_morph',
        ruleId: 'DIAGONAL_33333_PATTERN_FLAG',
        kind: 'MORPH_PATTERN',
        titleFa: `تبدیل الگوی غیرآیده‌آل ۳-۳-۳-۳-۳ به ${PATTERN_LABELS_FA[targetDiag].split('(')[0].trim()}`,
        descriptionFa:
          'ساختار ۵ موج دارای ریزموج‌های سه‌موجی (۳-۳-۳-۳-۳) است که نشانگر الگوی متمایز غیرایده‌آل قطر/آنتی‌قطر (جلسه ۹) است، نه سیکل ایده‌آل.',
        previewDiffFa: `الگو: ${PATTERN_LABELS_FA[pattern].split('(')[0].trim()} ← ${PATTERN_LABELS_FA[targetDiag].split('(')[0].trim()}`,
        impactBadgeFa: 'تشخیص قطر ۳-۳-۳-۳-۳',
        targetPattern: targetDiag
      });
    }

    const isBull = direction === 'BULLISH';

    const clampIdx = (idx: number) => Math.max(0, Math.min(candles.length - 1, idx));
    const snapPrice = (idx: number, extreme: 'HIGH' | 'LOW') => {
      const c = candles[clampIdx(idx)];
      return extreme === 'HIGH' ? c.high : c.low;
    };

    // 1. Fractal Consistency Mismatch (C04)
    if (failedIds.has('FRACTAL_CONSISTENCY') && parentRole !== 'ROOT') {
      const recommendedPattern: PatternFamily = parentRole === 'MOTIVE' ? 'IDEAL_CYCLE' : 'ZIGZAG';
      suggestions.push({
        id: 'fix_fractal_consistency',
        ruleId: 'FRACTAL_CONSISTENCY',
        kind: 'MORPH_PATTERN',
        titleFa: `تطبیق با نقش فرکتالی موج مادر (${parentWaveLabel})`,
        descriptionFa:
          parentRole === 'MOTIVE'
            ? 'موج مادر نقش پیشرو (اصلی) دارد و ساختار درونی آن باید ۵ موجی یا قطر باشد.'
            : 'موج مادر نقش اصلاحی دارد و ساختار درونی آن باید ۳ موجی (زیگزاگ/فلت) یا مثلث باشد.',
        previewDiffFa: `تغییر الگو: ${PATTERN_LABELS_FA[pattern].split('(')[0].trim()} ← ${PATTERN_LABELS_FA[recommendedPattern].split('(')[0].trim()}`,
        impactBadgeFa: 'رفع خطای فرکتالی C04',
        targetPattern: recommendedPattern
      });
    }

    // Helper: find best candle extreme in [minIdx, maxIdx] satisfying predicate & closest to targetPrice
    const findBestCandleVertex = (
      minIdx: number,
      maxIdx: number,
      extreme: 'HIGH' | 'LOW',
      targetPrice: number,
      predicate: (price: number, idx: number) => boolean
    ): { candleIndex: number; price: number; timestamp: number } | null => {
      const start = Math.max(0, minIdx);
      const end = Math.min(candles.length - 1, maxIdx);
      if (start > end) return null;

      let best: { candleIndex: number; price: number; timestamp: number; dist: number } | null = null;
      for (let i = start; i <= end; i++) {
        const price = snapPrice(i, extreme);
        if (!predicate(price, i)) continue;
        const dist = Math.abs(price - targetPrice);
        if (!best || dist < best.dist) {
          best = { candleIndex: i, price, timestamp: candles[i].timestamp, dist };
        }
      }
      return best ? { candleIndex: best.candleIndex, price: best.price, timestamp: best.timestamp } : null;
    };

    // 2. Cardinal Rule 1 Failure (Wave 2 breaks Wave 1 origin p0)
    if (failedIds.has('CARDINAL_RULE_1') && vertices.length >= 3) {
      const v0 = vertices[0];
      const v1 = vertices[1];
      const v2 = vertices[2];
      const v3 = vertices[3];

      // Option A: Pattern morph to Anti-Cycle (3-5) — only when not inside a strict MOTIVE leg
      if (parentRole !== 'MOTIVE') {
        suggestions.push({
          id: 'fix_r1_morph_anticycle',
          ruleId: 'CARDINAL_RULE_1',
          kind: 'MORPH_PATTERN',
          titleFa: 'تبدیل به ساختار آنتی‌سیکل (Anti-Cycle 3-5)',
          descriptionFa: 'در اصول الیوت پیشرفته وقتی اصلاح از مبدأ موج ۱ عبور کند، ساختار می‌تواند یک الگوی آنتی‌سیکل باشد.',
          previewDiffFa: `الگو: ${PATTERN_LABELS_FA[pattern].split('(')[0].trim()} ← آنتی‌سیکل ۳-۵`,
          impactBadgeFa: 'جایگزین ساختاری C21',
          targetPattern: 'ANTI_CYCLE'
        });
      }

      // Option B: Snap Wave 2 to nearest valid candle extreme above p0 (~50% retrace)
      const idealW2 = (v0.price + v1.price) / 2;
      const maxSearch = v3 ? v3.candleIndex - 1 : candles.length - 1;
      const candidate = findBestCandleVertex(
        v1.candleIndex + 1,
        maxSearch,
        isBull ? 'LOW' : 'HIGH',
        idealW2,
        price => (isBull ? price > v0.price && price < v1.price : price < v0.price && price > v1.price)
      );
      if (candidate) {
        const updated = vertices.map((v, i) => (i === 2 ? { ...v, ...candidate } : v));
        suggestions.push({
          id: 'fix_r1_snap_w2',
          ruleId: 'CARDINAL_RULE_1',
          kind: 'ADJUST_VERTICES',
          titleFa: `انتقال پیوت ${v2.label} به معتبرترین کندل مجاز`,
          descriptionFa: `نقطه ${v2.label} را بدون شکستن مبدأ (${v0.price.toLocaleString()}) روی اکسترمم کندل #${candidate.candleIndex + 1} تثبیت می‌کند.`,
          previewDiffFa: `موج ${v2.label}: ${v2.price.toLocaleString()} ← ${candidate.price.toLocaleString()} (کندل #${candidate.candleIndex + 1})`,
          impactBadgeFa: 'اصلاح هندسی قانون ۱',
          updatedVertices: updated
        });
      }
      // Option C (2.11 Relabeling): Relabel W1/W2 as A/B of corrective Zigzag preserving higher degrees W/V
      const abRelabeled = vertices.slice(0, 3).map((v, i) => ({
        ...v,
        label: i === 0 ? '0' : i === 1 ? 'A' : 'B'
      }));
      suggestions.push({
        id: 'fix_r1_relabel_ab',
        ruleId: 'CARDINAL_RULE_1',
        kind: 'ADJUST_VERTICES',
        titleFa: 'بازشمارش درجه فعلی: تبدیل موج ۱ و ۲ به A و B (حفظ درجات بالاتر W/V)',
        descriptionFa:
          'در نقض موج ۲ ممکن است موج ۱ در واقع A و موج ۲ موج B بوده باشد؛ کل سیکل درجه فعلی بدون آسیب به لیبل‌های بالاتر W و V بازشمارش می‌شود.',
        previewDiffFa: 'لیبل درجه فعلی: ۱ و ۲ ← A و B (بازشمارش از نقطه شروع معتبر)',
        impactBadgeFa: 'اصلاح شمارش ۲-۱۱ (حفظ W/V)',
        targetPattern: 'ZIGZAG',
        updatedVertices: abRelabeled
      });
    }

    // 3. Cardinal Rule 3 Failure (Wave 4 overlaps Wave 1 in IDEAL_CYCLE)
    if (failedIds.has('CARDINAL_RULE_3') && vertices.length >= 5) {
      const v0 = vertices[0];
      const v1 = vertices[1];
      const v2 = vertices[2];
      const v3 = vertices[3];
      const v4 = vertices[4];
      const v5 = vertices[5];
      const len1 = Math.abs(v1.price - v0.price);
      const len3 = Math.abs(v3.price - v2.price);
      const len5 = v5 ? Math.abs(v5.price - v4.price) : 0;
      const altPattern: PatternFamily = v5 && len5 > len3 ? 'ANTI_TERMINAL' : 'TERMINAL';

      // Option A: Morph to Terminal / Anti-Terminal ONLY when Cardinal Rules 1 & 2 are valid
      if (!failedIds.has('CARDINAL_RULE_1') && !failedIds.has('CARDINAL_RULE_2')) {
        suggestions.push({
          id: 'fix_r3_morph_terminal',
          ruleId: 'CARDINAL_RULE_3',
          kind: 'MORPH_PATTERN',
          titleFa: `تبدیل الگو به ${PATTERN_LABELS_FA[altPattern].split('(')[0].trim()}`,
          descriptionFa: 'هم‌پوشانی موج ۴ و ۱ در سیکل‌های ترمینال و قطر مجاز است و بدون تغییر نقاط پیوت شمارش را معتبر می‌کند.',
          previewDiffFa: `الگو: سیکل ایده‌آل ← ${PATTERN_LABELS_FA[altPattern].split('(')[0].trim()}`,
          impactBadgeFa: 'رفع نقض قانون ۳ (C19)',
          targetPattern: altPattern
        });
      }

      // Option B (2.12 — T-4.31): Upgrade Wave 3 from short/impulsive to Extended Wave 3 so Wave 4 remains above Wave 1
      const extMinLen3 = Math.max(len1 * 1.65, len5 * 1.15);
      const targetExtW3 = isBull ? v2.price + extMinLen3 : v2.price - extMinLen3;
      const extMaxSearch = v5 ? Math.max(v2.candleIndex + 3, v5.candleIndex - 3) : candles.length - 3;
      const candExtW3 = findBestCandleVertex(
        v2.candleIndex + 2,
        extMaxSearch,
        isBull ? 'HIGH' : 'LOW',
        targetExtW3,
        price => Math.abs(price - v2.price) >= Math.max(len1 * 1.618, 0.0001) && (isBull ? price > v1.price : price < v1.price)
      );
      if (candExtW3) {
        const candW4Post = findBestCandleVertex(
          candExtW3.candleIndex + 1,
          v5 ? Math.max(candExtW3.candleIndex + 1, v5.candleIndex - 1) : candles.length - 1,
          isBull ? 'LOW' : 'HIGH',
          isBull ? candExtW3.price - Math.abs(candExtW3.price - v2.price) * 0.382 : candExtW3.price + Math.abs(candExtW3.price - v2.price) * 0.382,
          price => (isBull ? price > v1.price && price < candExtW3.price : price < v1.price && price > candExtW3.price)
        );
        if (candW4Post) {
          const updatedExt = vertices.map((v, i) =>
            i === 3 ? { ...v, ...candExtW3 } : i === 4 ? { ...v, ...candW4Post } : v
          );
          suggestions.push({
            id: 'fix_r3_extend_w3',
            ruleId: 'CARDINAL_RULE_3',
            kind: 'ADJUST_VERTICES',
            titleFa: 'انتخاب موج ۳ به عنوان موج ممتد (رفع خودکار نقض قانون ۳ و ۲)',
            descriptionFa:
              'با تغییر موج ۳ از حالت کوتاه به موج ممتد (> ۱۶۱.۸٪ موج ۱)، قانون ۲ خودکار رعایت شده و موج ۴ بالاتر از حریم موج ۱ قرار می‌گیرد.',
            previewDiffFa: `موج ۳ ممتد ← ${candExtW3.price.toLocaleString()} (کندل #${candExtW3.candleIndex + 1}) · موج ۴ ← ${candW4Post.price.toLocaleString()}`,
            impactBadgeFa: 'راه‌حل موج ۳ ممتد (۲-۱۲)',
            updatedVertices: updatedExt
          });
        }
      }

      // Option C: Move Wave 4 to valid non-overlapping candle extreme (~38.2% of Wave 3)
      const targetW4 = isBull ? v3.price - len3 * 0.382 : v3.price + len3 * 0.382;
      const maxIdx = v5 ? v5.candleIndex - 1 : candles.length - 1;
      const candidate = findBestCandleVertex(
        v3.candleIndex + 1,
        maxIdx,
        isBull ? 'LOW' : 'HIGH',
        targetW4,
        price => (isBull ? price > v1.price && price < v3.price : price < v1.price && price > v3.price)
      );
      if (candidate) {
        const updated = vertices.map((v, i) => (i === 4 ? { ...v, ...candidate } : v));
        suggestions.push({
          id: 'fix_r3_snap_w4',
          ruleId: 'CARDINAL_RULE_3',
          kind: 'ADJUST_VERTICES',
          titleFa: `خروج پیوت ${v4.label} از حریم موج ۱`,
          descriptionFa: `نقطه ${v4.label} را به کندل #${candidate.candleIndex + 1} خارج از محدوده موج ۱ (${v1.price.toLocaleString()}) منتقل می‌کند.`,
          previewDiffFa: `موج ${v4.label}: ${v4.price.toLocaleString()} ← ${candidate.price.toLocaleString()} (کندل #${candidate.candleIndex + 1})`,
          impactBadgeFa: 'اصلاح هندسی قانون ۳',
          updatedVertices: updated
        });
      }

      // Option D (2.11 Relabeling): If Wave 3 + Wave 4 violate overlap inside IDEAL_CYCLE, recount sub-sequence as 3-wave Zigzag (0-A-B-C) from origin
      if (parentRole !== 'MOTIVE' && vertices.length >= 4) {
        const zzVerts = vertices.slice(0, 4).map((v, i) => ({
          ...v,
          label: i === 0 ? '0' : i === 1 ? 'A' : i === 2 ? 'B' : 'C'
        }));
        suggestions.push({
          id: 'fix_r3_relabel_w4_as_w2',
          ruleId: 'CARDINAL_RULE_3',
          kind: 'MORPH_PATTERN',
          titleFa: 'بازشمارش ساختار به‌عنوان زیگزاگ ۳موجی (0-A-B-C)',
          descriptionFa:
            'در هم‌پوشانی شدید موج ۴ با ۱، ممکن است حرکت قبلی یک ساختار ۳موجی (A-B-C) بوده و موج بعدی شروع سیکل جدید باشد.',
          previewDiffFa: `الگو ← زیگزاگ ۳موجی (${zzVerts.map(v => v.label).join('-')})`,
          impactBadgeFa: 'بازشمارش اصلاحی ۲-۱۱',
          targetPattern: 'ZIGZAG',
          updatedVertices: zzVerts
        });
      }
    }

    // 4. Cardinal Rule 2 Failure (Wave 3 is the shortest among Waves 1, 3, 5)
    if (failedIds.has('CARDINAL_RULE_2') && vertices.length >= 6) {
      const v0 = vertices[0];
      const v1 = vertices[1];
      const v2 = vertices[2];
      const v3 = vertices[3];
      const v4 = vertices[4];
      const v5 = vertices[5];
      const len1 = Math.abs(v1.price - v0.price);
      const len3 = Math.abs(v3.price - v2.price);
      const len5 = Math.abs(v5.price - v4.price);

      // Try extending Wave 3 on candle extremes within [v2+2, v4-1]
      const minNeededLen3 = Math.min(len1, len5) * 1.05;
      const targetW3 = isBull ? v2.price + Math.max(len1 * 1.382, minNeededLen3) : v2.price - Math.max(len1 * 1.382, minNeededLen3);
      const candW3 = findBestCandleVertex(
        v2.candleIndex + 2,
        Math.max(v2.candleIndex + 2, v4.candleIndex - 1),
        isBull ? 'HIGH' : 'LOW',
        targetW3,
        price => Math.abs(price - v2.price) >= minNeededLen3
      );

      if (candW3) {
        const updated = vertices.map((v, i) => (i === 3 ? { ...v, ...candW3 } : v));
        suggestions.push({
          id: 'fix_r2_extend_w3',
          ruleId: 'CARDINAL_RULE_2',
          kind: 'ADJUST_VERTICES',
          titleFa: `تنظیم پیوت ${v3.label} روی کندل بلندتر`,
          descriptionFa: `موج ۳ نباید کوتاه‌ترین موج باشد. با انتقال ${v3.label} به کندل #${candW3.candleIndex + 1}، طول موج ۳ معتبر می‌شود.`,
          previewDiffFa: `موج ${v3.label}: ${v3.price.toLocaleString()} ← ${candW3.price.toLocaleString()} (کندل #${candW3.candleIndex + 1})`,
          impactBadgeFa: 'رفع نقض قانون ۲',
          updatedVertices: updated
        });
      }

      // Also offer capping Wave 5 shorter than Wave 3 if a valid peak/trough exists
      const targetW5 = isBull ? v4.price + len3 * 0.786 : v4.price - len3 * 0.786;
      const candW5 = findBestCandleVertex(
        v4.candleIndex + 1,
        candles.length - 1,
        isBull ? 'HIGH' : 'LOW',
        targetW5,
        price => Math.abs(price - v4.price) < len3 && (isBull ? price > v4.price : price < v4.price)
      );
      if (candW5) {
        const updated = vertices.map((v, i) => (i === 5 ? { ...v, ...candW5 } : v));
        suggestions.push({
          id: 'fix_r2_cap_w5',
          ruleId: 'CARDINAL_RULE_2',
          kind: 'ADJUST_VERTICES',
          titleFa: `تنظیم پیوت ${v5.label} کوتاه‌تر از موج ۳`,
          descriptionFa: `انتقال ${v5.label} به کندل #${candW5.candleIndex + 1} باعث می‌شود موج ۳ کوتاه‌ترین موج نباشد.`,
          previewDiffFa: `موج ${v5.label}: ${v5.price.toLocaleString()} ← ${candW5.price.toLocaleString()} (کندل #${candW5.candleIndex + 1})`,
          impactBadgeFa: 'رفع نقض قانون ۲',
          updatedVertices: updated
        });
      }

      // Bahari Cardinal Rule 2 strictly applies to Ideal, Terminal, Anti-Terminal, and Diagonals.
      // Never suggest morphing to ANTI_TERMINAL to "bypass" a shortest Wave 3 violation!
      if (len5 > len3 && len3 < len1) {
        const minLen = Math.min(len1, len5);
        suggestions.push({
          id: 'fix_r2_recount_required',
          ruleId: 'CARDINAL_RULE_2',
          kind: 'ADJUST_VERTICES',
          titleFa: 'بازشماری الزامی: حتی در آنتی‌ترمینال هم موج ۳ نباید کوتاه‌ترین باشد',
          descriptionFa: `موج ۳ (${Math.round(len3).toLocaleString()}) از هر دو موج ۱ (${Math.round(len1).toLocaleString()}) و ۵ (${Math.round(len5).toLocaleString()}) کوتاه‌تر است. طبق اصول الیوت پیشرفته، تغییر الگو به آنتی‌ترمینال یا دیاگونال این نقض را برطرف نمی‌کند؛ حداقل طول لازم برای موج ۳ برابر ${Math.round(minLen).toLocaleString()} است.`,
          previewDiffFa: `موج ۳ باید ≥ ${Math.round(minLen).toLocaleString()} باشد یا شمارش به‌عنوان بخشی از موج ۱/اصلاحی بازبینی شود`,
          impactBadgeFa: 'قانون مطلق C07',
          updatedVertices: vertices.map(v => ({ ...v }))
        });
      }
    }

    // 4.5 Minimum 3-Candle Density per Wave Leg Fix (C11)
    if (failedIds.has('MIN_3_CANDLES') && vertices.length >= 2 && candles.length >= vertices.length * 2) {
      const spaced = vertices.map(v => ({ ...v }));
      let changed = false;
      for (let i = 1; i < spaced.length; i++) {
        const minC = spaced[i - 1].candleIndex + 2;
        if (spaced[i].candleIndex < minC && minC < candles.length) {
          const maxRemaining = Math.max(0, candles.length - 1 - (spaced.length - 1 - i) * 2);
          const nextIdx = Math.min(maxRemaining, minC);
          if (nextIdx > spaced[i].candleIndex) {
            const expectUp = isBull ? i % 2 === 1 : i % 2 === 0;
            const c = candles[nextIdx];
            spaced[i] = {
              ...spaced[i],
              candleIndex: nextIdx,
              price: expectUp ? c.high : c.low,
              timestamp: c.timestamp
            };
            changed = true;
          }
        }
      }
      if (changed) {
        suggestions.push({
          id: 'fix_min_3_candles',
          ruleId: 'MIN_3_CANDLES',
          kind: 'ADJUST_VERTICES',
          titleFa: 'تنظیم فاصله حداقل ۳ کندل بین نقاط پیوت (C11)',
          descriptionFa: 'فاصله کندلی امواج فشرده را به حداقل ۳ کندل گسترش داده و قیمت را روی اکسترمم کندل تنظیم می‌کند.',
          previewDiffFa: `اصلاح فاصله کندلی ${spaced.length} نقطه موج`,
          impactBadgeFa: 'رفع نقض چگالی C11',
          updatedVertices: spaced
        });
      }
    }

    // 5. Terminal / Anti-Terminal mismatch
    if (failedIds.has('TERMINAL_W5_TRUNCATION')) {
      suggestions.push({
        id: 'fix_terminal_to_anti',
        ruleId: 'TERMINAL_W5_TRUNCATION',
        kind: 'MORPH_PATTERN',
        titleFa: 'تغییر الگو به آنتی‌ترمینال (موج ۵ کشیده)',
        descriptionFa: 'موج ۵ بلندتر از موج ۳ است؛ این ویژگی با الگوی آنتی‌ترمینال مطابقت کامل دارد.',
        previewDiffFa: 'الگو: ترمینال ← آنتی‌ترمینال',
        impactBadgeFa: 'تطبیق ساختار C19',
        targetPattern: 'ANTI_TERMINAL'
      });
    }
    if (failedIds.has('ANTI_TERMINAL_W5_EXT')) {
      suggestions.push({
        id: 'fix_anti_to_terminal',
        ruleId: 'ANTI_TERMINAL_W5_EXT',
        kind: 'MORPH_PATTERN',
        titleFa: 'تغییر الگو به ترمینال (موج ۵ کوتاه)',
        descriptionFa: 'موج ۵ کوتاه‌تر از موج ۳ است؛ تبدیل به ترمینال شمارش را استاندارد می‌کند.',
        previewDiffFa: 'الگو: آنتی‌ترمینال ← ترمینال',
        impactBadgeFa: 'تطبیق ساختار C19',
        targetPattern: 'TERMINAL'
      });
    }

    // 6. Corrective Pattern Fixes (Zigzag / Flat)
    if (failedIds.has('ZIGZAG_B_RETRACE')) {
      suggestions.push({
        id: 'fix_zz_to_flat',
        ruleId: 'ZIGZAG_B_RETRACE',
        kind: 'MORPH_PATTERN',
        titleFa: 'تبدیل زیگزاگ به فلت گسترش‌یافته (Expanded Flat)',
        descriptionFa: 'اصلاح موج B از ۱۰۰٪ موج A فراتر رفته که مشخصه کلاسیک فلت گسترش‌یافته است.',
        previewDiffFa: 'الگو: زیگزاگ ← فلت گسترش‌یافته',
        impactBadgeFa: 'تطبیق اصلاحی C23',
        targetPattern: 'FLAT_EXPANDED'
      });
    }
    if (failedIds.has('ZIGZAG_C_COVERS_B') && vertices.length >= 4) {
      const v1 = vertices[1];
      const v2 = vertices[2];
      const v3 = vertices[3];
      const targetC = isBull ? v1.price * 1.03 : v1.price * 0.97;
      const candC = findBestCandleVertex(
        v2.candleIndex + 2,
        candles.length - 1,
        isBull ? 'HIGH' : 'LOW',
        targetC,
        price => (isBull ? price > v1.price : price < v1.price)
      );
      if (candC) {
        const updated = vertices.map((v, i) => (i === 3 ? { ...v, ...candC } : v));
        suggestions.push({
          id: 'fix_zz_c_cover',
          ruleId: 'ZIGZAG_C_COVERS_B',
          kind: 'ADJUST_VERTICES',
          titleFa: `امتداد پیوت ${v3.label} برای پوشش ۱۰۰٪ موج ${v2.label}`,
          descriptionFa: `نقطه ${v3.label} را به کندل #${candC.candleIndex + 1} فراتر از انتهای موج ${v1.label} منتقل می‌کند.`,
          previewDiffFa: `موج ${v3.label}: ${v3.price.toLocaleString()} ← ${candC.price.toLocaleString()}`,
          impactBadgeFa: 'تکمیل شرط زیگزاگ C22',
          updatedVertices: updated
        });
      }
    }
    if (failedIds.has('FLAT_B_MIN')) {
      suggestions.push({
        id: 'fix_flat_to_zz',
        ruleId: 'FLAT_B_MIN',
        kind: 'MORPH_PATTERN',
        titleFa: 'تبدیل فلت به زیگزاگ اصلاحی (Zigzag)',
        descriptionFa: 'موج B کمتر از ۶۱.۸٪ موج A اصلاح کرده که با ساختار زیگزاگ منطبق است.',
        previewDiffFa: 'الگو: فلت ← زیگزاگ',
        impactBadgeFa: 'تطبیق اصلاحی C22',
        targetPattern: 'ZIGZAG'
      });
    }

    // 7. Generic Fallback Suggestion if a HARD error remains without a specific proposal
    const fallbackAllowed =
      summary.suggestedAlternative &&
      (parentRole === 'ROOT' ||
        (parentRole === 'MOTIVE' && !['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING', 'TRIANGLE_CONVERGING', 'TRIANGLE_EXPANDING', 'COMPLEX_COMBINATION', 'ANTI_CYCLE'].includes(summary.suggestedAlternative)) ||
        (parentRole === 'CORRECTIVE' && ['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING', 'TRIANGLE_CONVERGING', 'TRIANGLE_EXPANDING', 'COMPLEX_COMBINATION', 'ANTI_CYCLE'].includes(summary.suggestedAlternative)));

    if (!summary.isValid && suggestions.length === 0 && summary.suggestedAlternative && fallbackAllowed) {
      suggestions.push({
        id: 'fix_generic_alt',
        ruleId: 'GENERAL',
        kind: 'MORPH_PATTERN',
        titleFa: `تبدیل الگو به ${PATTERN_LABELS_FA[summary.suggestedAlternative].split('(')[0].trim()}`,
        descriptionFa: summary.alternativeReason || 'الگوی جایگزین پیشنهادی موتور قوانین الیوت پیشرفته.',
        previewDiffFa: `الگو ← ${PATTERN_LABELS_FA[summary.suggestedAlternative].split('(')[0].trim()}`,
        impactBadgeFa: 'پیشنهاد جایگزین',
        targetPattern: summary.suggestedAlternative
      });
    }

    return suggestions.filter(s => {
      // Never return an unactionable no-op suggestion without targetPattern or updatedVertices
      if (!s.targetPattern && (!s.updatedVertices || s.updatedVertices.length === 0)) return false;
      if (s.id === 'fix_r1_relabel_ab') return true;
      if (!s.targetPattern || parentRole === 'ROOT') return true;
      const corr: PatternFamily[] = [
        'ZIGZAG',
        'FLAT_REGULAR',
        'FLAT_EXPANDED',
        'FLAT_RUNNING',
        'TRIANGLE_CONVERGING',
        'TRIANGLE_EXPANDING',
        'COMPLEX_COMBINATION'
      ];
      if (parentRole === 'MOTIVE') {
        return !corr.includes(s.targetPattern) && s.targetPattern !== 'ANTI_CYCLE';
      }
      return corr.includes(s.targetPattern) || s.targetPattern === 'ANTI_CYCLE';
    });
  }

  /**
   * Classifies the active candle range or recent wave window into the Three Market Trends
   * defined in Session 2.1: IMPULSE (هدفمند و جهت‌دار), CORRECTION (اصلاحی/استراحت), or SIDE (خنثی و افقی).
   */
  public static classifyMarketTrend(
    candles: Candle[],
    vertices?: WaveVertex[]
  ): MarketTrendClassification {
    if (candles.length < 6) {
      return {
        regime: 'SIDE',
        labelFa: 'روند خنثی (Side)',
        shortLabelFa: 'خنثی (Side)',
        confidence: 50,
        efficiencyRatio: 0,
        rangeAtrRatio: 0,
        descriptionFa: 'تعداد کندل‌ها برای تشخیص جهت غالب کافی نیست.'
      };
    }

    const atrSeries = PivotDetector.calculateATR(candles, 14);
    const startIdx = vertices && vertices.length >= 2
      ? Math.max(0, Math.min(candles.length - 6, vertices[vertices.length - 2].candleIndex))
      : Math.max(0, candles.length - 24);
    const endIdx = candles.length - 1;

    let pathSum = 0;
    let maxHigh = -Infinity;
    let minLow = Infinity;
    let atrSum = 0;
    const count = Math.max(1, endIdx - startIdx + 1);

    for (let i = startIdx; i <= endIdx; i++) {
      const c = candles[i];
      if (c.high > maxHigh) maxHigh = c.high;
      if (c.low < minLow) minLow = c.low;
      atrSum += atrSeries[i] || Math.max(0.01, c.high - c.low);
      if (i > startIdx) {
        pathSum += Math.abs(c.close - candles[i - 1].close);
      }
    }

    const netMove = Math.abs(candles[endIdx].close - candles[startIdx].close);
    const efficiencyRatio = Math.round((netMove / Math.max(0.0001, pathSum)) * 100) / 100;
    const avgAtr = atrSum / count;
    const rangeAtrRatio = Math.round(((maxHigh - minLow) / Math.max(0.0001, avgAtr)) * 10) / 10;

    // Check relative counter-move vs prior wave if vertices exist
    const isLastLegCounter =
      vertices && vertices.length >= 3
        ? (() => {
            const p0 = vertices[0].price;
            const p1 = vertices[1].price;
            const prev = vertices[vertices.length - 2].price;
            const last = vertices[vertices.length - 1].price;
            return Math.sign(last - prev) !== Math.sign(p1 - p0);
          })()
        : false;

    if (efficiencyRatio < 0.22 && rangeAtrRatio < 5.5) {
      return {
        regime: 'SIDE',
        labelFa: 'روند خنثی / تراکم (Side)',
        shortLabelFa: 'خنثی (Side)',
        confidence: Math.min(94, Math.round(72 + (0.25 - efficiencyRatio) * 80)),
        efficiencyRatio,
        rangeAtrRatio,
        descriptionFa: 'حرکت افقی و بی‌هدف با نوسان محدود کندل‌ها (فاز تراکم یا استراحت خنثی).'
      };
    }

    if (efficiencyRatio >= 0.42 || (!isLastLegCounter && rangeAtrRatio >= 6.5 && efficiencyRatio >= 0.28)) {
      return {
        regime: 'IMPULSE',
        labelFa: 'روند حرکتی (Impulse)',
        shortLabelFa: 'حرکتی (Impulse)',
        confidence: Math.min(96, Math.round(68 + efficiencyRatio * 45)),
        efficiencyRatio,
        rangeAtrRatio,
        descriptionFa: 'حرکت هدفمند و شتابدار به سمت تارگت با بازدهی جهتی بالا.'
      };
    }

    return {
      regime: 'CORRECTION',
      labelFa: 'روند اصلاحی (Correction)',
      shortLabelFa: 'اصلاحی (Correction)',
      confidence: Math.min(92, Math.round(70 + (1 - efficiencyRatio) * 20)),
      efficiencyRatio,
      rangeAtrRatio,
      descriptionFa: 'حرکت اصلاحی / استراحت قیمت با ساختار سه‌موجی نسبت به موج شتابدار قبلی.'
    };
  }

  /**
   * Predicts PRZ (Potential Reversal Zones), TMV (Target Movement Zones), completed-structure Fibonacci extension layers,
   * and probable last-leg price targets via TargetProjectionEngine.
   */
  public static predictScenarioProjections(
    scenario: WaveScenario,
    candles: Candle[],
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = ''
  ): ScenarioProjectionReport {
    return TargetProjectionEngine.projectScenario(scenario, candles, parentRole, parentWaveLabel);
  }

  /**
   * Evaluates a wave structure simultaneously across ALL 15 Bahari Elliott PatternFamilies:
   * Ideal Cycle, Terminal, Anti-Terminal, Leading Diagonal, Anti-Leading Diagonal,
   * Ending Diagonal, Anti-Diagonal, Anti-Cycle, Zigzag, Flats (Regular/Expanded/Running),
   * Triangles (Converging/Expanding), and Complex Combination.
   */
  public static evaluateAllPatterns(
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = '',
    candles?: Candle[],
    currentPattern?: PatternFamily
  ): PatternHypothesisEvaluation[] {
    const ALL_PATTERNS_META: Array<{
      patternType: PatternFamily;
      category: PatternMatrixCategory;
      categoryLabelFa: string;
      shortLabelFa: string;
      keyFeatureFa: string;
      priorityOrder: number;
    }> = [
      {
        patternType: 'IDEAL_CYCLE',
        category: 'IMPULSE_TERMINAL',
        categoryLabelFa: 'ایده‌آل و ترمینال',
        shortLabelFa: 'سیکل ایده‌آل',
        keyFeatureFa: '۵ موج شتابدار بدون هم‌پوشانی موج ۴ و ۱ + پوشش موج ۴ توسط ۵',
        priorityOrder: 1
      },
      {
        patternType: 'TERMINAL',
        category: 'IMPULSE_TERMINAL',
        categoryLabelFa: 'ایده‌آل و ترمینال',
        shortLabelFa: 'ترمینال',
        keyFeatureFa: 'هم‌پوشانی موج ۴ با ۱ + موج ۵ کوتاه‌تر از ۳ (گوه‌ای کاهشی)',
        priorityOrder: 6
      },
      {
        patternType: 'ANTI_TERMINAL',
        category: 'IMPULSE_TERMINAL',
        categoryLabelFa: 'ایده‌آل و ترمینال',
        shortLabelFa: 'آنتی‌ترمینال',
        keyFeatureFa: 'هم‌پوشانی موج ۴ با ۱ + موج ۵ کشیده‌تر از ۳ (قیف بازشونده)',
        priorityOrder: 7
      },
      {
        patternType: 'LEADING_DIAGONAL',
        category: 'DIAGONAL_ANTI',
        categoryLabelFa: 'قطر و آنتی‌قطر',
        shortLabelFa: 'قطر پیشرو',
        keyFeatureFa: 'شروع موج ۱/A با هم‌پوشانی ۴ و ۱ و ساختار ۳-۳-۳-۳-۳ / ۵-۳-۵-۳-۵',
        priorityOrder: 2
      },
      {
        patternType: 'ANTI_LEADING_DIAGONAL',
        category: 'DIAGONAL_ANTI',
        categoryLabelFa: 'قطر و آنتی‌قطر',
        shortLabelFa: 'قطر پیشرو آنتی',
        keyFeatureFa: 'موج ۱–۲ به‌صورت ۳–۵ در ابتدای روند با هم‌پوشانی ۴ و ۱',
        priorityOrder: 4
      },
      {
        patternType: 'ENDING_DIAGONAL',
        category: 'DIAGONAL_ANTI',
        categoryLabelFa: 'قطر و آنتی‌قطر',
        shortLabelFa: 'قطر پایانی',
        keyFeatureFa: 'انتهای موج ۵/C به شکل گوه همگرا با ساختار ۳-۳-۳-۳-۳',
        priorityOrder: 3
      },
      {
        patternType: 'ANTI_DIAGONAL',
        category: 'DIAGONAL_ANTI',
        categoryLabelFa: 'قطر و آنتی‌قطر',
        shortLabelFa: 'آنتی‌قطر',
        keyFeatureFa: 'قطر بازشونده با قدرت افزایشی (موج ۵ > ۳) و هم‌پوشانی ۴ و ۱',
        priorityOrder: 5
      },
      {
        patternType: 'ANTI_CYCLE',
        category: 'DIAGONAL_ANTI',
        categoryLabelFa: 'قطر و آنتی‌قطر',
        shortLabelFa: 'آنتی‌سیکل',
        keyFeatureFa: 'ساختار ۳-۵ (هارمونیک یا گسترده با شکست مبدأ موج ۱)',
        priorityOrder: 8
      },
      {
        patternType: 'ZIGZAG',
        category: 'CORRECTIVE_FLAT',
        categoryLabelFa: 'اصلاحی و فلت',
        shortLabelFa: 'زیگزاگ',
        keyFeatureFa: 'اصلاح ۵-۳-۵ با موج B < ۱۰۰٪ A و پوشش کامل B توسط C',
        priorityOrder: 9
      },
      {
        patternType: 'FLAT_REGULAR',
        category: 'CORRECTIVE_FLAT',
        categoryLabelFa: 'اصلاحی و فلت',
        shortLabelFa: 'فلت متعارف',
        keyFeatureFa: 'ساختار ۳-۳-۵ با B و C در بازه ۸۱ تا ۱۰۰٪ موج قبلی',
        priorityOrder: 10
      },
      {
        patternType: 'FLAT_EXPANDED',
        category: 'CORRECTIVE_FLAT',
        categoryLabelFa: 'اصلاحی و فلت',
        shortLabelFa: 'فلت گسترش‌یافته',
        keyFeatureFa: 'فلت نامنظم با عبور موج B از سقف A (> ۱۰۰٪) و C ≥ ۶۱.۸٪',
        priorityOrder: 11
      },
      {
        patternType: 'FLAT_RUNNING',
        category: 'CORRECTIVE_FLAT',
        categoryLabelFa: 'اصلاحی و فلت',
        shortLabelFa: 'فلت رانینگ',
        keyFeatureFa: 'فلت جاری با B > ۱۰۰٪ و C < ۶۱.۸٪ (منسوخ و پرریسک)',
        priorityOrder: 12
      },
      {
        patternType: 'TRIANGLE_CONVERGING',
        category: 'TRIANGLE_COMPLEX',
        categoryLabelFa: 'مثلث و ترکیبی',
        shortLabelFa: 'مثلث همگرا',
        keyFeatureFa: 'پنج ضلع A-B-C-D-E همگرا، صعودی یا نزولی در موج ۲/۴/B',
        priorityOrder: 13
      },
      {
        patternType: 'TRIANGLE_EXPANDING',
        category: 'TRIANGLE_COMPLEX',
        categoryLabelFa: 'مثلث و ترکیبی',
        shortLabelFa: 'مثلث واگرا',
        keyFeatureFa: 'پنج ضلع A-B-C-D-E گسترشی با خطوط روند واگرا',
        priorityOrder: 14
      },
      {
        patternType: 'COMPLEX_COMBINATION',
        category: 'TRIANGLE_COMPLEX',
        categoryLabelFa: 'مثلث و ترکیبی',
        shortLabelFa: 'ساختار ترکیبی',
        keyFeatureFa: 'پیوند دو الگو با موج رابط X (حداقل ۳ کندل) — آخرین انتخاب',
        priorityOrder: 15
      }
    ];

    const evaluations = ALL_PATTERNS_META.map(meta => {
      const summary = this.validateStructure(
        meta.patternType,
        vertices,
        direction,
        parentRole,
        parentWaveLabel,
        candles,
        { skipUnifiedDetection: true }
      );
      const hardRules = summary.rules.filter(r => r.type === 'HARD');
      const hardPassCount = hardRules.filter(r => r.passed).length;
      const softAndStructFails = summary.rules.filter(
        r => r.type !== 'HARD' && r.ruleId !== 'WAVE_C_MIN_92_OF_W5' && !r.passed
      );
      const passedRuleCount = summary.rules.filter(r => r.passed).length;

      let status: PatternHypothesisEvaluation['status'] = 'VALID';
      let statusLabelFa = 'تطبیق کامل';
      if (!summary.isValid) {
        status = 'INVALID';
        statusLabelFa = 'نامعتبر';
      } else if (softAndStructFails.length > 0 || summary.validityScore < 85) {
        status = 'WARNING';
        statusLabelFa = 'معتبر با هشدار';
      }

      const firstHardFail = hardRules.find(r => !r.passed);
      const firstSoftFail = softAndStructFails[0];
      const firstPass = summary.rules.find(r => r.passed);
      const primaryReasonFa =
        firstHardFail?.messageFa ||
        firstSoftFail?.messageFa ||
        firstPass?.messageFa ||
        meta.keyFeatureFa;

      return {
        patternType: meta.patternType,
        category: meta.category,
        categoryLabelFa: meta.categoryLabelFa,
        labelFa: PATTERN_LABELS_FA[meta.patternType],
        shortLabelFa: meta.shortLabelFa,
        status,
        statusLabelFa,
        validityScore: summary.validityScore,
        idealnessScore: summary.idealnessScore,
        confidenceScore: summary.confidenceScore,
        hardPassCount,
        hardTotalCount: hardRules.length,
        passedRuleCount,
        totalRuleCount: summary.rules.length,
        keyFeatureFa: meta.keyFeatureFa,
        primaryReasonFa,
        rules: summary.rules,
        isCurrent: meta.patternType === currentPattern,
        isBestFit: false,
        _priority: meta.priorityOrder,
        _nonIdealFlag: summary.nonIdealPatternFlag
      };
    });

    // Context-aware ranking across 3-leg corrective, 5-leg triangle, 5-wave 3-3-3-3-3 diagonal, and 5-wave ideal/terminal
    const joinedLabels = vertices
      .map(v => normalizeLabelAscii(v.label || ''))
      .join(' ');
    const hasCorrectiveLabels = /\b[ABCDEWXYZ]\b/.test(joinedLabels);
    const hasTriangleLabels = /\b[DE]\b/.test(joinedLabels);
    const hasComplexLabels = /\b[WXY]\b/.test(joinedLabels);
    const is3WaveCount = vertices.length === 4;
    const isBullDir = direction === 'BULLISH';
    const p0v = vertices[0]?.price ?? 0;
    const p1v = vertices[1]?.price ?? 0;
    const p2v = vertices[2]?.price ?? 0;
    const p3v = vertices[3]?.price ?? 0;
    const p4v = vertices[4]?.price ?? 0;
    const p5v = vertices[5]?.price ?? 0;
    const len1Abs = Math.abs(p1v - p0v);
    const len3Abs = Math.abs(p3v - p2v);
    const len5Abs = Math.abs(p5v - p4v);
    const hasRule3OverlapShape =
      vertices.length >= 5 && len1Abs > 0 && evaluateWave4Overlap(p1v, p4v, len1Abs, isBullDir).hasOverlap;
    const isExpandingFunnel = vertices.length >= 6 && len5Abs > len3Abs * 1.05 && len3Abs >= len1Abs * 0.98;
    const isConvergingWedge = vertices.length >= 6 && len5Abs < len3Abs * 0.98;
    const detectedDiag33333 = evaluations.some(
      e => e._nonIdealFlag?.isDetected33333Diagonal && e.rules.some(r => r.ruleId === 'DIAGONAL_33333_PATTERN_FLAG')
    );
    const hasValid5WaveMotive = evaluations.some(
      e =>
        ['IDEAL_CYCLE', 'TERMINAL', 'ANTI_TERMINAL', 'LEADING_DIAGONAL', 'ANTI_LEADING_DIAGONAL', 'ENDING_DIAGONAL', 'ANTI_DIAGONAL'].includes(
          e.patternType
        ) && e.status !== 'INVALID'
    );
    const hasValidSimpler3Wave = evaluations.some(
      e => ['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING'].includes(e.patternType) && e.status !== 'INVALID'
    );

    const fitnessAdjustment = (item: (typeof evaluations)[number]): number => {
      let bonus = 0;
      const p = item.patternType;
      const is3WaveCorr = ['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING'].includes(p);
      const isTri = p === 'TRIANGLE_CONVERGING' || p === 'TRIANGLE_EXPANDING';
      const isDiag = p.includes('DIAGONAL');
      const isMotive5 = ['IDEAL_CYCLE', 'TERMINAL', 'ANTI_TERMINAL'].includes(p);
      const w2ExceedsW1 =
        vertices.length >= 3 &&
        len1Abs > 0 &&
        (isBullDir ? p2v <= p0v + 1e-6 : p2v >= p0v - 1e-6);

      if (is3WaveCount) {
        if (is3WaveCorr || p === 'ANTI_CYCLE') {
          bonus += hasCorrectiveLabels || parentRole === 'CORRECTIVE' ? 18 : 10;
        }
        if (p.startsWith('FLAT_') && item.rules.find(r => r.ruleId === 'FLAT_VARIANT_FIT')?.passed) {
          if (hasCorrectiveLabels || parentRole === 'CORRECTIVE' || !w2ExceedsW1) {
            bonus += 12;
          }
        }
        if (p === 'ANTI_CYCLE' && !hasCorrectiveLabels && parentRole !== 'CORRECTIVE' && w2ExceedsW1) {
          bonus += 16;
        }
        if (p === 'COMPLEX_COMBINATION') {
          if (hasComplexLabels) bonus += 28;
          else if (hasValidSimpler3Wave) bonus -= 28;
        }
        if (['TERMINAL', 'ANTI_TERMINAL', 'ENDING_DIAGONAL', 'ANTI_DIAGONAL'].includes(p)) {
          bonus -= 18;
        }
        if (p === 'IDEAL_CYCLE' && (hasCorrectiveLabels || parentRole === 'CORRECTIVE')) {
          bonus -= 20;
        }
      } else {
        if (hasComplexLabels && p === 'COMPLEX_COMBINATION') {
          bonus += 24;
        } else if (p === 'COMPLEX_COMBINATION' && (hasValid5WaveMotive || hasValidSimpler3Wave)) {
          bonus -= 26;
        }
      }

      // When >= 6 vertices represent a 5-wave (or 8-wave) cycle, 3-wave patterns must not hijack the 5-wave count
      if (vertices.length >= 6 && !hasTriangleLabels && !hasComplexLabels && hasValid5WaveMotive) {
        if (is3WaveCorr) bonus -= 30;
        if (isMotive5 || isDiag) bonus += 10;
      }

      if (vertices.length >= 5 && isTri) {
        const geoPassed = item.rules.find(r => r.ruleId === 'TRIANGLE_GEOMETRY')?.passed;
        if (geoPassed && (hasTriangleLabels || parentRole === 'CORRECTIVE' || !hasValid5WaveMotive)) {
          bonus += 16;
        } else if (!geoPassed) {
          bonus -= 24;
        }
      }

      if (vertices.length >= 6 && detectedDiag33333) {
        if (isDiag) bonus += 24;
        else if (isMotive5) bonus -= 16;

        if (isExpandingFunnel && hasRule3OverlapShape) {
          if (p === 'ANTI_DIAGONAL') bonus += 14;
          if (p === 'ANTI_LEADING_DIAGONAL') bonus -= 8;
        } else if (isConvergingWedge && hasRule3OverlapShape) {
          if (p === 'ENDING_DIAGONAL') bonus += 8;
        }
      } else if (vertices.length >= 6 && !detectedDiag33333 && hasRule3OverlapShape) {
        if (p === 'TERMINAL' && len5Abs < len3Abs) bonus += 14;
        if (p === 'ANTI_TERMINAL' && len5Abs > len3Abs) bonus += 14;
      }

      if (p === 'IDEAL_CYCLE' && item.status === 'VALID' && !detectedDiag33333 && vertices.length >= 6 && !hasTriangleLabels) {
        bonus += 12;
      }

      return bonus;
    };

    const ranked = [...evaluations].sort((a, b) => {
      const aValid = a.status !== 'INVALID' ? 1 : 0;
      const bValid = b.status !== 'INVALID' ? 1 : 0;
      if (aValid !== bValid) return bValid - aValid;

      const aFit = a.confidenceScore + fitnessAdjustment(a);
      const bFit = b.confidenceScore + fitnessAdjustment(b);
      if (Math.abs(bFit - aFit) >= 3) return bFit - aFit;

      if (a.status !== b.status) {
        const rank = { VALID: 2, WARNING: 1, INVALID: 0 };
        return rank[b.status] - rank[a.status];
      }
      if (b.confidenceScore !== a.confidenceScore) return b.confidenceScore - a.confidenceScore;
      return a._priority - b._priority;
    });

    const bestPattern = ranked[0]?.patternType;

    return evaluations.map(({ _priority, _nonIdealFlag, ...item }) => {
      void _priority;
      void _nonIdealFlag;
      return {
        ...item,
        isBestFit: item.patternType === bestPattern
      };
    });
  }

  /**
   * Inspects BOTH the overall drawn wave structure (when corrective / multi-leg)
   * AND individual internal corrective waves (Wave 2, Wave 4, and post-cycle A-B-C)
   * to classify exact Bahari corrective pattern types (Zigzag Ideal/Simple/Anti, 8 Flat subtypes,
   * Triangles, Anti-Cycle, or Complex Combination).
   */
  public static inspectCorrectiveAndDrawnWaves(
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = '',
    candles?: Candle[],
    selectedPattern?: PatternFamily
  ): {
    correctiveWaves: CorrectiveWaveLegInspection[];
    drawnCorrectiveTypeLabelFa: string | null;
  } {
    const correctiveWaves: CorrectiveWaveLegInspection[] = [];
    if (vertices.length < 3) {
      return { correctiveWaves, drawnCorrectiveTypeLabelFa: null };
    }

    const round1 = (n: number) => Math.round(n * 10) / 10;
    const isBull = direction === 'BULLISH';

    const resolveLegSubwave = (vStart: WaveVertex, vEnd: WaveVertex, fallback: 3 | 5): 3 | 5 => {
      const ext = vEnd as WaveVertex & { subwaveCount?: number; subwaves?: unknown[] | number };
      const raw =
        typeof ext.subwaveCount === 'number'
          ? ext.subwaveCount
          : typeof ext.subwaves === 'number'
          ? ext.subwaves
          : Array.isArray(ext.subwaves)
          ? ext.subwaves.length
          : null;
      if (raw === 3 || raw === 5) return raw;
      if (candles && candles.length >= 12) {
        const s = Math.max(0, Math.min(candles.length - 1, Math.min(vStart.candleIndex, vEnd.candleIndex)));
        const e = Math.max(s, Math.min(candles.length - 1, Math.max(vStart.candleIndex, vEnd.candleIndex)));
        const slice = candles.slice(s, e + 1);
        if (slice.length >= 7) {
          const pivCount = PivotDetector.detectPivots(slice, 1, 1, 0.45).length;
          if (pivCount >= 4) return 5;
          if (pivCount >= 2) return 3;
        }
      }
      return fallback;
    };

    const inspectThreeWaveLeg = (
      v0: WaveVertex,
      v1: WaveVertex,
      v2: WaveVertex,
      v3: WaveVertex,
      legId: CorrectiveWaveLegInspection['legId'],
      labelFa: string,
      retracementVsPriorPct: number | null
    ): CorrectiveWaveLegInspection => {
      const lenA = Math.abs(v1.price - v0.price);
      const lenB = Math.abs(v2.price - v1.price);
      const lenC = Math.abs(v3.price - v2.price);
      const segBull = v1.price >= v0.price;
      const bPctOfA = lenA > 0 ? round1((lenB / lenA) * 100) : 0;
      const cPctOfA = lenA > 0 ? round1((lenC / lenA) * 100) : 0;
      const cPctOfB = lenB > 0 ? round1((lenC / lenB) * 100) : 0;
      const cCoversB = segBull ? v3.price >= v1.price - 1e-6 : v3.price <= v1.price + 1e-6;
      const span = Math.max(1, Math.abs(v3.candleIndex - v0.candleIndex));

      const defaultSub: [3 | 5, 3 | 5, 3 | 5] = bPctOfA > 61.8 ? [3, 3, 5] : [5, 3, 5];
      const subA = resolveLegSubwave(v0, v1, defaultSub[0]);
      const subB = resolveLegSubwave(v1, v2, defaultSub[1]);
      const subC = resolveLegSubwave(v2, v3, defaultSub[2]);
      const sig = `${subA}-${subB}-${subC}`;

      const zzEval = identifyZigzag(
        { length: lenA, startPrice: v0.price, endPrice: v1.price, subwaveCount: subA },
        { length: lenB, startPrice: v1.price, endPrice: v2.price, subwaveCount: subB },
        { length: lenC, startPrice: v2.price, endPrice: v3.price, subwaveCount: subC }
      );
      const zzTargets = calculateZigzagTargets(zzEval);

      const tempFlatScenario: WaveScenario = {
        id: `inspect_flat_${legId}`,
        name: labelFa,
        color: '#38bdf8',
        isPrimary: false,
        isLocked: false,
        isSelectedForTree: false,
        patternType: bPctOfA > 100.1 ? (cPctOfB < 61.8 ? 'FLAT_RUNNING' : 'FLAT_EXPANDED') : 'FLAT_REGULAR',
        degree: 'INTERMEDIATE',
        direction: segBull ? 'BULLISH' : 'BEARISH',
        vertices: [v0, v1, v2, v3],
        currentWave: 'C',
        completionPercentage: 100,
        validityScore: 85,
        idealnessScore: 85,
        confidenceScore: 85,
        invalidationPrice: v0.price,
        targets: [],
        rulesResults: [],
        source: 'AI',
        timeframe: '1D'
      };
      const flatReport = PatternEngines.analyzeFlat(tempFlatScenario, candles || []);

      // Check Anti-Cycle 3-5 with B > 100% A
      if (bPctOfA > 100.1 && subA === 3 && subB === 5) {
        return {
          legId,
          labelFa,
          detectedType: 'ANTI_CYCLE',
          typeLabelFa: 'آنتی‌سیکل ۳-۵ گسترده (پوشش >۱۰۰٪ موج اول)',
          idealness: 'NON_IDEAL',
          subwaveSignature: `${subA}-${subB}-${subC}`,
          retracementPct: retracementVsPriorPct ?? bPctOfA,
          candleSpan: span,
          detailsFa: `موج B برابر ${bPctOfA}٪ موج A (>۱۰۰٪) با ساختار درونی ۳-۵؛ رفتار آنتی‌سیکل غیرایده‌آل تشخیص داده شد.`,
          warningsFa: ['آنتی‌سیکل غیرایده‌آل است؛ برای ورود یا ادامه حرکت، تکمیل فاز ۵موجی را تایید کنید.'],
          suggestedPattern: 'ANTI_CYCLE'
        };
      }

      // Check 3-3-3 with large B (>61.8%) -> Complex combination
      if (sig === '3-3-3' && bPctOfA > 61.8 + 1e-4) {
        return {
          legId,
          labelFa,
          detectedType: 'COMPLEX_COMBINATION',
          typeLabelFa: 'ساختار ترکیبی ۳-۳-۳ با موج B بزرگ (احتمال W-X-Y)',
          idealness: 'NON_IDEAL',
          subwaveSignature: sig,
          retracementPct: retracementVsPriorPct ?? bPctOfA,
          candleSpan: span,
          detailsFa: `هر سه بخش سه‌موجی (۳-۳-۳) و موج B برابر ${bPctOfA}٪ (> ۶۱.۸٪ موج A) است؛ نشانه ترکیب اصلاحی (W-X-Y) به‌جای زیگزاگ خالص.`,
          warningsFa: ['ساختار ترکیبی معمولاً در انتهای روند زمان‌بر است و معامله درون موج X پرریسک می‌باشد.'],
          suggestedPattern: 'COMPLEX_COMBINATION'
        };
      }

      // Flat zone: B > 61.8% A (or explicit 3-3-5 with C < 61.8% A)
      if (bPctOfA > 61.8 + 1e-4 || (subA === 3 && subB === 3 && !cCoversB && cPctOfA < 61.8)) {
        const isIdealFlat = flatReport.subtype === 'REGULAR';
        const flatPattern: PatternFamily =
          flatReport.subtype === 'RUNNING_DEPRECATED'
            ? 'FLAT_RUNNING'
            : bPctOfA > 100.1 ||
              flatReport.subtype === 'IRREGULAR' ||
              flatReport.subtype === 'IRREGULAR_DEFICIENT' ||
              flatReport.subtype === 'IRREGULAR_EXTENDED'
            ? 'FLAT_EXPANDED'
            : 'FLAT_REGULAR';
        return {
          legId,
          labelFa,
          detectedType: flatPattern,
          typeLabelFa: `${flatReport.subtypeLabelFa} (۳-۳-۵)`,
          idealness: isIdealFlat ? 'IDEAL' : 'NON_IDEAL',
          subwaveSignature: '3-3-5',
          retracementPct: retracementVsPriorPct ?? bPctOfA,
          candleSpan: span,
          detailsFa: `اصلاح B/A برابر ${bPctOfA}٪ و نسبت C/B برابر ${cPctOfB}٪ (${cCoversB ? 'پوشش کامل موج B' : 'عدم پوشش کامل موج B'}). ${flatReport.vsSimpleZigzagFa}`,
          warningsFa: flatReport.warnings,
          suggestedPattern: flatPattern
        };
      }

      // Zigzag zone (B <= 61.8% A)
      if (zzEval.lengthClass === 'INVALID_SHORT' && !cCoversB) {
        return {
          legId,
          labelFa,
          detectedType: 'FLAT_REGULAR',
          typeLabelFa: 'اصلاح ناقص موج C (کمتر از ۶۱.۸٪ A — احتمال فلت یا زیگزاگ در حال تکمیل)',
          idealness: 'NON_IDEAL',
          subwaveSignature: sig,
          retracementPct: retracementVsPriorPct ?? bPctOfA,
          candleSpan: span,
          detailsFa: `موج B برابر ${bPctOfA}٪ موج A است اما موج C تنها ${cPctOfA}٪ موج A پیشرفت کرده و هنوز موج B را پوشش نداده است.`,
          warningsFa: ['تا عبور موج C از انتهای موج A یا تثبیت ۳-۳-۵، ساختار زیگزاگ کامل نشده است.'],
          suggestedPattern: 'FLAT_REGULAR'
        };
      }

      const lenLabelFa =
        zzEval.lengthClass === 'TRUNCATED'
          ? 'کوتاه‌شده (Truncated)'
          : zzEval.lengthClass === 'EXTENDED'
          ? 'کشیده (Extended)'
          : 'معمولی (Normal)';

      const zzType: CorrectiveWaveLegInspection['detectedType'] =
        zzEval.category === 'SIMPLE_3_3_3'
          ? 'SIMPLE_ZIGZAG'
          : zzEval.category === 'ANTI_3_5_5'
          ? 'ANTI_ZIGZAG'
          : 'ZIGZAG';

      const zzLabelFa =
        zzEval.category === 'SIMPLE_3_3_3'
          ? `زیگزاگ سیمپل (۳-۳-۳) · ${lenLabelFa}`
          : zzEval.category === 'ANTI_3_5_5'
          ? `زیگزاگ آنتی‌ای (۳-۵-۵) · ${lenLabelFa}`
          : `زیگزاگ ایده‌آل (۵-۳-۵) · ${lenLabelFa}${zzEval.isAbCd ? ' · الگوی AB=CD' : ''}`;

      const zzWarnings: string[] = [];
      if (zzEval.category === 'ANTI_3_5_5') {
        zzWarnings.push('زیگزاگ آنتی‌ای (۳-۵-۵) الگوی غیرایده‌آل با موج B ۵موجی است؛ با احتیاط معامله شود.');
      }
      if (!zzEval.cCoversB100) {
        zzWarnings.push(`موج C (${zzEval.cCoversB100Pct}٪ موج B) هنوز ۱۰۰٪ موج B را پوشش نداده است.`);
      }

      return {
        legId,
        labelFa,
        detectedType: zzType,
        typeLabelFa: zzLabelFa,
        idealness: zzEval.category === 'ANTI_3_5_5' ? 'NON_IDEAL' : 'IDEAL',
        subwaveSignature: zzEval.signature,
        retracementPct: retracementVsPriorPct ?? bPctOfA,
        candleSpan: span,
        detailsFa: `B/A: ${bPctOfA}٪ · C/A: ${cPctOfA}٪ · پوشش C/B: ${zzEval.cCoversB100Pct}٪ | ${zzTargets.summaryFa}`,
        warningsFa: zzWarnings,
        suggestedPattern: 'ZIGZAG'
      };
    };

    const labelsAscii = vertices.map(v => normalizeLabelAscii(v.label || ''));
    const hasCorrLabels = labelsAscii.some(l => ['A', 'B', 'C', 'D', 'E', 'W', 'X', 'Y', 'Z'].includes(l));
    const hasTriLabels = labelsAscii.some(l => ['D', 'E'].includes(l));
    const hasComplexLabels = labelsAscii.some(l => ['W', 'X', 'Y', 'Z'].includes(l));

    const isSelectedCorrective = Boolean(
      selectedPattern &&
        [
          'ZIGZAG',
          'FLAT_REGULAR',
          'FLAT_EXPANDED',
          'FLAT_RUNNING',
          'TRIANGLE_CONVERGING',
          'TRIANGLE_EXPANDING',
          'COMPLEX_COMBINATION',
          'ANTI_CYCLE'
        ].includes(selectedPattern)
    );

    // Check if the overall drawn structure IS a corrective pattern
    const p0 = vertices[0]?.price ?? 0;
    const p1 = vertices[1]?.price ?? 0;
    const p2 = vertices[2]?.price ?? 0;
    const p3 = vertices[3]?.price ?? 0;
    const p4 = vertices[4]?.price ?? 0;
    const p5 = vertices[5]?.price ?? 0;
    const isTrending5 =
      vertices.length >= 6 &&
      (isBull ? p3 > p1 * 1.03 && p4 > p2 * 1.03 && p5 > p3 * 1.01 : p3 < p1 * 0.97 && p4 < p2 * 0.97 && p5 < p3 * 0.99);

    const drawnIs3WaveCorrective =
      vertices.length === 4 && (hasCorrLabels || parentRole === 'CORRECTIVE' || isSelectedCorrective);
    const drawnIs5LegTriangle =
      vertices.length >= 5 &&
      vertices.length <= 6 &&
      !isTrending5 &&
      (hasTriLabels ||
        selectedPattern === 'TRIANGLE_CONVERGING' ||
        selectedPattern === 'TRIANGLE_EXPANDING' ||
        parentRole === 'CORRECTIVE');

    let drawnCorrectiveTypeLabelFa: string | null = null;

    if (hasComplexLabels || selectedPattern === 'COMPLEX_COMBINATION') {
      const tempComp: WaveScenario = {
        id: 'inspect_complex',
        name: 'ساختار ترکیبی',
        color: '#a855f7',
        isPrimary: false,
        isLocked: false,
        isSelectedForTree: false,
        patternType: 'COMPLEX_COMBINATION',
        degree: 'INTERMEDIATE',
        direction,
        vertices,
        currentWave: 'Y',
        completionPercentage: 100,
        validityScore: 80,
        idealnessScore: 75,
        confidenceScore: 80,
        invalidationPrice: p0,
        targets: [],
        rulesResults: [],
        source: 'AI',
        timeframe: '1D'
      };
      const compRep = PatternEngines.analyzeComplexPattern(tempComp, candles || []);
      const label = `${compRep.priorityLabelFa} (${compRep.patternSignature})`;
      drawnCorrectiveTypeLabelFa = label;
      correctiveWaves.push({
        legId: 'DRAWN_CORRECTIVE',
        labelFa: 'موج اصلاحی / ترکیبی رسم‌شده',
        detectedType: 'COMPLEX_COMBINATION',
        typeLabelFa: label,
        idealness: 'NON_IDEAL',
        subwaveSignature: compRep.patternSignature,
        retracementPct: null,
        candleSpan: Math.max(1, Math.abs(vertices[vertices.length - 1].candleIndex - vertices[0].candleIndex)),
        detailsFa: `${compRep.recommendFa} | طول موج رابط X: ${compRep.xWaveCandleCount} کندل (${compRep.xWaveType}).`,
        warningsFa: compRep.warnings,
        suggestedPattern: 'COMPLEX_COMBINATION'
      });
    } else if (drawnIs5LegTriangle && vertices.length >= 5) {
      const triVerts = vertices.slice(0, 6);
      const tempTri: WaveScenario = {
        id: 'inspect_tri',
        name: 'مثلث',
        color: '#10b981',
        isPrimary: false,
        isLocked: false,
        isSelectedForTree: false,
        patternType: selectedPattern === 'TRIANGLE_EXPANDING' ? 'TRIANGLE_EXPANDING' : 'TRIANGLE_CONVERGING',
        degree: 'INTERMEDIATE',
        direction,
        vertices: triVerts,
        currentWave: 'E',
        completionPercentage: 100,
        validityScore: 85,
        idealnessScore: 85,
        confidenceScore: 85,
        invalidationPrice: p0,
        targets: [],
        rulesResults: [],
        source: 'AI',
        timeframe: '1D'
      };
      const triRep = PatternEngines.analyzeTriangle(tempTri, candles || [], parentRole, parentWaveLabel);
      const triPat: PatternFamily =
        triRep.triangleType === 'EXPANDING' ? 'TRIANGLE_EXPANDING' : 'TRIANGLE_CONVERGING';
      const triIdeal: PatternIdealnessClass =
        triRep.triangleType === 'CONTRACTING' && triRep.idealRetracement50 && !triRep.isParallelRectangle
          ? 'IDEAL'
          : 'NON_IDEAL';
      drawnCorrectiveTypeLabelFa = triRep.triangleTypeLabelFa;
      correctiveWaves.push({
        legId: 'DRAWN_CORRECTIVE',
        labelFa: 'موج اصلاحی / مثلث رسم‌شده',
        detectedType: triPat,
        typeLabelFa: triRep.triangleTypeLabelFa,
        idealness: triIdeal,
        subwaveSignature: (triRep.subwaveCounts || [3, 3, 3, 3, 3]).join('-'),
        retracementPct: null,
        candleSpan: Math.max(1, Math.abs(triVerts[triVerts.length - 1].candleIndex - triVerts[0].candleIndex)),
        detailsFa: `${triRep.positionSlotLabelFa} · ${triRep.continuationLabelFa} | ${triRep.tradingApproachFa}`,
        warningsFa: triRep.warnings,
        suggestedPattern: triPat
      });
    } else if (drawnIs3WaveCorrective || (vertices.length === 4 && !hasCorrLabels && selectedPattern === 'ZIGZAG')) {
      const drawn3 = inspectThreeWaveLeg(
        vertices[0],
        vertices[1],
        vertices[2],
        vertices[3],
        'DRAWN_CORRECTIVE',
        'موج اصلاحی رسم‌شده (A-B-C)',
        null
      );
      drawnCorrectiveTypeLabelFa = drawn3.typeLabelFa;
      correctiveWaves.push(drawn3);
    } else if (vertices.length === 4 && !hasCorrLabels && parentRole === 'ROOT') {
      // Unlabeled 4-vertex count: check if geometry fits a 3-wave A-B-C better than partial 1-2-3
      const l1 = Math.abs(p1 - p0);
      const l2 = Math.abs(p2 - p1);
      const l3 = Math.abs(p3 - p2);
      const bRatio = l1 > 0 ? l2 / l1 : 0;
      const cRatio = l1 > 0 ? l3 / l1 : 0;
      if (bRatio >= 0.5 || cRatio <= 1.382) {
        const drawn3 = inspectThreeWaveLeg(
          vertices[0],
          vertices[1],
          vertices[2],
          vertices[3],
          'DRAWN_CORRECTIVE',
          'تحلیل اصلاحی احتمالی ساختار رسم‌شده (A-B-C)',
          null
        );
        drawnCorrectiveTypeLabelFa = drawn3.typeLabelFa;
        correctiveWaves.push(drawn3);
      }
    }

    // Internal corrective leg inspection helper (for Wave 2, Wave 4 inside Motive/Diagonal/8-wave counts)
    const inspectInternalMotiveCorrection = (
      legStart: WaveVertex,
      legEnd: WaveVertex,
      priorLen: number,
      legId: 'WAVE_2' | 'WAVE_4',
      labelFa: string,
      compareSpan?: number
    ) => {
      const legLen = Math.abs(legEnd.price - legStart.price);
      const retPct = priorLen > 0 ? round1((legLen / priorLen) * 100) : 0;
      const candleSpan = Math.max(1, Math.abs(legEnd.candleIndex - legStart.candleIndex));
      const corrIsDown = legEnd.price < legStart.price;

      // Try drilling into candle slice of this corrective wave for internal A-B-C or A-B-C-D-E pivots
      if (candles && candles.length >= 12) {
        const s = Math.max(0, Math.min(candles.length - 1, Math.min(legStart.candleIndex, legEnd.candleIndex)));
        const e = Math.max(s, Math.min(candles.length - 1, Math.max(legStart.candleIndex, legEnd.candleIndex)));
        const slice = candles.slice(s, e + 1);
        if (slice.length >= 9) {
          const rawPivots = PivotDetector.detectPivots(slice, 1, 1, 0.35);
          const expectedFirstType = corrIsDown ? 'LOW' : 'HIGH';
          const altPivots: typeof rawPivots = [];
          for (const pv of rawPivots) {
            if (pv.index <= 0 || pv.index >= slice.length - 1) continue;
            if (altPivots.length === 0) {
              if (pv.type === expectedFirstType) altPivots.push(pv);
            } else {
              const prev = altPivots[altPivots.length - 1];
              if (pv.type !== prev.type) {
                altPivots.push(pv);
              } else if (
                (pv.type === 'HIGH' && pv.price > prev.price) ||
                (pv.type === 'LOW' && pv.price < prev.price)
              ) {
                altPivots[altPivots.length - 1] = pv;
              }
            }
          }

          if (legId === 'WAVE_4' && altPivots.length >= 4) {
            const triVerts: WaveVertex[] = [
              { ...legStart, label: '0' },
              { label: 'A', candleIndex: s + altPivots[0].index, price: altPivots[0].price, timestamp: altPivots[0].timestamp, isConfirmed: true },
              { label: 'B', candleIndex: s + altPivots[1].index, price: altPivots[1].price, timestamp: altPivots[1].timestamp, isConfirmed: true },
              { label: 'C', candleIndex: s + altPivots[2].index, price: altPivots[2].price, timestamp: altPivots[2].timestamp, isConfirmed: true },
              { label: 'D', candleIndex: s + altPivots[3].index, price: altPivots[3].price, timestamp: altPivots[3].timestamp, isConfirmed: true },
              { ...legEnd, label: 'E' }
            ];
            const triScenario: WaveScenario = {
              id: 'inspect_w4_tri',
              name: 'مثلث موج ۴',
              color: '#10b981',
              isPrimary: false,
              isLocked: false,
              isSelectedForTree: false,
              patternType: 'TRIANGLE_CONVERGING',
              degree: 'INTERMEDIATE',
              direction: corrIsDown ? 'BEARISH' : 'BULLISH',
              vertices: triVerts,
              currentWave: 'E',
              completionPercentage: 100,
              validityScore: 85,
              idealnessScore: 85,
              confidenceScore: 85,
              invalidationPrice: legStart.price,
              targets: [],
              rulesResults: [],
              source: 'AI',
              timeframe: '1D'
            };
            const triRep = PatternEngines.analyzeTriangle(triScenario, candles, 'CORRECTIVE', 'موج 4');
            if (triRep.detected && !triRep.isMixedTrendlines) {
              correctiveWaves.push({
                legId,
                labelFa,
                detectedType: triRep.triangleType === 'EXPANDING' ? 'TRIANGLE_EXPANDING' : 'TRIANGLE_CONVERGING',
                typeLabelFa: triRep.triangleTypeLabelFa,
                idealness: triRep.triangleType === 'CONTRACTING' ? 'IDEAL' : 'NON_IDEAL',
                subwaveSignature: '3-3-3-3-3',
                retracementPct: retPct,
                candleSpan,
                detailsFa: `اصلاح ${retPct}٪ موج ۳ با ساختار درونی مثلث (${candleSpan} کندل) — ${triRep.continuationLabelFa}`,
                warningsFa: triRep.warnings
              });
              return;
            }
          }

          if (altPivots.length >= 2) {
            const pA: WaveVertex = {
              label: 'A',
              candleIndex: s + altPivots[0].index,
              price: altPivots[0].price,
              timestamp: altPivots[0].timestamp,
              isConfirmed: true
            };
            const pB: WaveVertex = {
              label: 'B',
              candleIndex: s + altPivots[1].index,
              price: altPivots[1].price,
              timestamp: altPivots[1].timestamp,
              isConfirmed: true
            };
            correctiveWaves.push(
              inspectThreeWaveLeg(legStart, pA, pB, legEnd, legId, labelFa, retPct)
            );
            return;
          }
        }
      }

      // Fallback heuristic classification when internal leg candles are too short for sub-pivots
      const w4OverlapsW1 =
        legId === 'WAVE_4' &&
        (isBull ? legEnd.price < p1 - 1e-6 : legEnd.price > p1 + 1e-6);

      if (legId === 'WAVE_2') {
        if (retPct >= 100) {
          correctiveWaves.push({
            legId,
            labelFa,
            detectedType: 'ANTI_CYCLE',
            typeLabelFa: 'اصلاح ≥۱۰۰٪ (آنتی‌سیکل یا نقض قانون ۱)',
            idealness: 'NON_IDEAL',
            subwaveSignature: '3-5 / 100%+',
            retracementPct: retPct,
            candleSpan,
            detailsFa: `موج ۲ برابر ${retPct}٪ موج ۱ اصلاح کرده و از مبدأ موج ۱ عبور کرده است.`,
            warningsFa: ['پوشش ۱۰۰٪ مبدأ در سیکل ایده‌آل مجاز نیست؛ شمارش را به آنتی‌سیکل یا A-B بازبینی کنید.'],
            suggestedPattern: 'ANTI_CYCLE'
          });
        } else if (retPct <= 24.2) {
          correctiveWaves.push({
            legId,
            labelFa,
            detectedType: 'ZIGZAG',
            typeLabelFa: 'اصلاح کم‌عمق و تیز موج ۲ (احتمال کشیدگی موج ۱)',
            idealness: 'IDEAL',
            subwaveSignature: '3 / 5-3-5',
            retracementPct: retPct,
            candleSpan,
            detailsFa: `موج ۲ تنها ${retPct}٪ موج ۱ را در ${candleSpan} کندل اصلاح کرده است (نشانه قدرت روند یا کشیدگی موج ۱).`,
            warningsFa: []
          });
        } else if (retPct <= 65) {
          correctiveWaves.push({
            legId,
            labelFa,
            detectedType: 'ZIGZAG',
            typeLabelFa: 'اصلاح تیز زیگزاگی متعارف (Zigzag)',
            idealness: 'IDEAL',
            subwaveSignature: '5-3-5',
            retracementPct: retPct,
            candleSpan,
            detailsFa: `اصلاح ${retPct}٪ در محدوده ایده‌آل الیوت (۳۸.۲٪ تا ۶۱.۸٪) طی ${candleSpan} کندل با الگوی غالب زیگزاگ.`,
            warningsFa: []
          });
        } else {
          correctiveWaves.push({
            legId,
            labelFa,
            detectedType: 'FLAT_REGULAR',
            typeLabelFa: retPct >= 76 ? 'اصلاح عمیق موج ۲ (فلت یا ۷۸.۶٪ شتاب‌دار)' : 'اصلاح عمیق فلت متعارف / زیگزاگ عمیق',
            idealness: retPct > 85 ? 'NON_IDEAL' : 'IDEAL',
            subwaveSignature: '3-3-5',
            retracementPct: retPct,
            candleSpan,
            detailsFa: `موج ۲ به میزان ${retPct}٪ موج ۱ را در ${candleSpan} کندل اصلاح کرده است (حداکثر سنگر ۷۸.۶٪ پیش از ابطال).`,
            warningsFa: retPct > 85 ? ['نزدیکی به مبدأ موج ۱ — ریسک نقض قانون ۱ در صورت ادامه اصلاح.'] : []
          });
        }
      } else {
        // WAVE_4
        const longerThanW2 = compareSpan !== undefined && candleSpan >= compareSpan * 1.15;
        const triSuspect = !w4OverlapsW1 && (retPct <= 38.2 || longerThanW2) && candleSpan >= 6;
        const warnings: string[] = [];
        if (w4OverlapsW1) {
          warnings.push('ورود موج ۴ به محدوده قیمتی موج ۱ (ترمینال / قطر / کشیدگی موج ۱).');
        }
        if (compareSpan !== undefined && candleSpan < compareSpan * 0.55) {
          warnings.push(`موج ۴ (${candleSpan} کندل) کوتاه‌تر از موج ۲ (${compareSpan} کندل) است؛ احتمال تکمیل‌نشدن موج ۴.`);
        }

        correctiveWaves.push({
          legId,
          labelFa,
          detectedType: w4OverlapsW1
            ? 'FLAT_EXPANDED'
            : retPct > 50 || longerThanW2
            ? triSuspect
              ? 'TRIANGLE_CONVERGING'
              : 'FLAT_REGULAR'
            : 'FLAT_REGULAR',
          typeLabelFa: w4OverlapsW1
            ? 'اصلاح هم‌پوشان با موج ۱ (غیرایده‌آل · ترمینال / قطر)'
            : retPct > 50
            ? 'اصلاح عمیق جانبی موج ۴ (فلت / مثلث محتمل)'
            : longerThanW2
            ? 'اصلاح جانبی زمان‌بر موج ۴ (فلت متعارف / مثلث — اصل تناوب)'
            : 'اصلاح متعارف موج ۴ (فلت ۳-۳-۵ یا مثلث)',
          idealness: w4OverlapsW1 || retPct > 50 ? 'NON_IDEAL' : 'IDEAL',
          subwaveSignature: longerThanW2 ? '3-3-5 / 3-3-3-3-3' : '3-3-5',
          retracementPct: retPct,
          candleSpan,
          detailsFa: `اصلاح ${retPct}٪ موج ۳ طی ${candleSpan} کندل${
            compareSpan ? ` (در مقایسه با ${compareSpan} کندل موج ۲)` : ''
          }.`,
          warningsFa: warnings
        });
      }
    };

    // Inspect internal corrective waves when structure is a 5-wave / 8-wave cycle (or not solely a 4-vertex corrective wave)
    if (!drawnIs3WaveCorrective && !drawnIs5LegTriangle && !hasComplexLabels) {
      const len1Abs = Math.abs(p1 - p0);
      const len3Abs = Math.abs(p3 - p2);
      const w2Span = Math.max(1, Math.abs(vertices[2].candleIndex - vertices[1].candleIndex));
      if (vertices.length >= 3 && len1Abs > 0) {
        inspectInternalMotiveCorrection(vertices[1], vertices[2], len1Abs, 'WAVE_2', 'موج اصلاحی ۲ (درون سیکل)');
      }
      if (vertices.length >= 5 && len3Abs > 0) {
        inspectInternalMotiveCorrection(vertices[3], vertices[4], len3Abs, 'WAVE_4', 'موج اصلاحی ۴ (درون سیکل)', w2Span);
      }
      // Post-Wave-5 A-B-C when 8-wave cycle vertices (6..8) exist
      if (vertices.length >= 9) {
        const postAbc = inspectThreeWaveLeg(
          vertices[5],
          vertices[6],
          vertices[7],
          vertices[8],
          'POST_CYCLE_ABC',
          'فاز اصلاحی پسا-سیکل (موج A-B-C)',
          null
        );
        correctiveWaves.push(postAbc);
      }
    }

    return { correctiveWaves, drawnCorrectiveTypeLabelFa };
  }

  /**
   * Unified Automatic Pattern Detector across ALL Ideal & Non-Ideal Bahari patterns:
   * Combines all-pattern hypothesis scoring, Session 9-18 deep analyzers (Diagonal 3-3-3-3-3,
   * Zigzag 5-3-5/3-3-3/3-5-5, 8 Flat subtypes, Triangles, Complex, Extension, Anti-Cycle),
   * and Corrective/Drawn wave inspection into a single cohesive report.
   */
  public static detectUnifiedPatternsAndCorrectiveWaves(
    vertices: WaveVertex[],
    direction: WaveDirection = 'BULLISH',
    parentRole: WaveRole = 'ROOT',
    parentWaveLabel: string = '',
    candles?: Candle[],
    selectedPattern: PatternFamily = 'IDEAL_CYCLE',
    selectedHardPassed?: boolean
  ): UnifiedPatternDetectionReport {
    const evaluations = this.evaluateAllPatterns(
      vertices,
      direction,
      parentRole,
      parentWaveLabel,
      candles,
      selectedPattern
    );

    const bestFit = evaluations.find(e => e.isBestFit) || evaluations[0];
    const primaryDetectedPattern = bestFit?.patternType || selectedPattern;
    const selectedEval = evaluations.find(e => e.patternType === selectedPattern);

    const isPatternNonIdeal = (pf: PatternFamily, status?: string, diagDetected33333?: boolean): PatternIdealnessClass => {
      if (diagDetected33333) return 'NON_IDEAL';
      if (
        [
          'TERMINAL',
          'ANTI_TERMINAL',
          'LEADING_DIAGONAL',
          'ANTI_LEADING_DIAGONAL',
          'ENDING_DIAGONAL',
          'ANTI_DIAGONAL',
          'ANTI_CYCLE',
          'FLAT_EXPANDED',
          'FLAT_RUNNING',
          'TRIANGLE_EXPANDING',
          'COMPLEX_COMBINATION'
        ].includes(pf)
      ) {
        return 'NON_IDEAL';
      }
      if (status === 'WARNING') return 'NON_IDEAL';
      return 'IDEAL';
    };

    const diagDetected33333 = evaluations.some(e =>
      e.rules.some(
        r =>
          r.ruleId === 'DIAGONAL_33333_PATTERN_FLAG' &&
          (r.nameFa.includes('۳-۳-۳-۳-۳') || r.messageFa.includes('۳-۳-۳-۳-۳'))
      )
    );

    // Inspect drawn / corrective waves
    const { correctiveWaves, drawnCorrectiveTypeLabelFa } = this.inspectCorrectiveAndDrawnWaves(
      vertices,
      direction,
      parentRole,
      parentWaveLabel,
      candles,
      primaryDetectedPattern
    );

    // Run deep specialized analyzer matching primaryDetectedPattern (or vertices shape)
    const tempScenario: WaveScenario = {
      id: 'unified_probe',
      name: PATTERN_LABELS_FA[primaryDetectedPattern],
      color: '#38bdf8',
      isPrimary: true,
      isLocked: false,
      isSelectedForTree: true,
      patternType: primaryDetectedPattern,
      degree: 'INTERMEDIATE',
      direction,
      vertices,
      currentWave: vertices[vertices.length - 1]?.label || '',
      completionPercentage: vertices.length >= 6 ? 100 : Math.round((vertices.length / 6) * 100),
      validityScore: bestFit?.validityScore ?? 75,
      idealnessScore: bestFit?.idealnessScore ?? 75,
      confidenceScore: bestFit?.confidenceScore ?? 75,
      invalidationPrice: vertices[0]?.price ?? 0,
      targets: [],
      rulesResults: bestFit?.rules ?? [],
      source: 'AI',
      timeframe: '1D'
    };

    let diagonalDetails: DiagonalAnalysisReport | null = null;
    let zigzagDetails: ZigzagAnalysisReport | null = null;
    let flatDetails: FlatAnalysisReport | null = null;
    let triangleDetails: TriangleAnalysisReport | null = null;
    let complexDetails: ComplexPatternReport | null = null;

    if (primaryDetectedPattern.includes('DIAGONAL') && vertices.length >= 3) {
      diagonalDetails = PatternEngines.analyzeDiagonal(tempScenario, candles || [], parentWaveLabel);
    } else if (primaryDetectedPattern === 'ZIGZAG' && vertices.length >= 4) {
      zigzagDetails = PatternEngines.analyzeZigzag(tempScenario, candles || []);
    } else if (primaryDetectedPattern.startsWith('FLAT_') && vertices.length >= 4) {
      flatDetails = PatternEngines.analyzeFlat(tempScenario, candles || []);
    } else if (primaryDetectedPattern.startsWith('TRIANGLE_') && vertices.length >= 5) {
      triangleDetails = PatternEngines.analyzeTriangle(tempScenario, candles || [], parentRole, parentWaveLabel);
    } else if (primaryDetectedPattern === 'COMPLEX_COMBINATION' && vertices.length >= 4) {
      complexDetails = PatternEngines.analyzeComplexPattern(tempScenario, candles || []);
    }

    const detectedExtension = this.detectWaveExtension(vertices, direction);

    // Determine drawn wave structural kind
    const joinedLabels = vertices.map(v => normalizeLabelAscii(v.label || '')).join(' ');
    const hasComplexLabels = /\b[WXY]\b/.test(joinedLabels);
    let drawnWaveKind: DrawnWaveStructureKind = 'DEVELOPING_PARTIAL';
    let drawnWaveKindLabelFa = 'ساختار در حال شکل‌گیری (ناقص)';

    if (vertices.length >= 9) {
      drawnWaveKind = 'COMPLETE_8_WAVE_CYCLE';
      drawnWaveKindLabelFa = 'سیکل کامل ۸ موجی (۵ پیشرو + ۳ اصلاحی)';
    } else if (hasComplexLabels || primaryDetectedPattern === 'COMPLEX_COMBINATION') {
      drawnWaveKind = 'COMPLEX_MULTI_LEG';
      drawnWaveKindLabelFa = 'ساختار اصلاحی ترکیبی (W-X-Y)';
    } else if (primaryDetectedPattern.startsWith('TRIANGLE_')) {
      drawnWaveKind = 'TRIANGLE_5_LEG';
      drawnWaveKindLabelFa = 'مثلث ۵ ضلعی (A-B-C-D-E)';
    } else if (diagDetected33333 || primaryDetectedPattern.includes('DIAGONAL')) {
      drawnWaveKind = 'DIAGONAL_33333';
      drawnWaveKindLabelFa = 'ساختار ۵ موجی قطری (۳-۳-۳-۳-۳)';
    } else if (
      vertices.length === 4 &&
      (['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'FLAT_RUNNING', 'ANTI_CYCLE'].includes(primaryDetectedPattern) ||
        drawnCorrectiveTypeLabelFa !== null)
    ) {
      drawnWaveKind = 'CORRECTIVE_3_WAVE';
      drawnWaveKindLabelFa = 'ساختار اصلاحی ۳ موجی (A-B-C)';
    } else if (vertices.length >= 6) {
      drawnWaveKind = 'MOTIVE_5_WAVE';
      drawnWaveKindLabelFa = 'ساختار ۵ موجی پیشرو / شتابدار';
    } else {
      drawnWaveKind = 'DEVELOPING_PARTIAL';
      drawnWaveKindLabelFa = `ساختار در حال توسعه (${vertices.length - 1} گام رسم‌شده)`;
    }

    // Build subtype label & structural subwave signature
    let primarySubtypeLabelFa = bestFit?.statusLabelFa || 'ارزیابی استاندارد';
    let subwaveSignature = '5-3-5-3-5';
    const fullDetailsFa: string[] = [];
    const warningsFa: string[] = [];

    if (diagonalDetails) {
      primarySubtypeLabelFa = diagonalDetails.variantLabelFa;
      subwaveSignature = diagDetected33333 ? '3-3-3-3-3' : '3-3-3-3-3 / ۵-۳';
      fullDetailsFa.push(
        `نوع قطر: ${diagonalDetails.variantLabelFa} در جایگاه موج ${diagonalDetails.waveLocation}`,
        `پوشش ۱۰۰٪ موج ۲ توسط ۳: ${diagonalDetails.wave2Covered100 ? 'تاییدشده ✓' : 'تکمیل‌نشده'} | هدف اصلاح پساالگو: ${diagonalDetails.correctionTargetRangeFa}`
      );
      warningsFa.push(...diagonalDetails.warnings);
    } else if (zigzagDetails) {
      primarySubtypeLabelFa = `${zigzagDetails.subTypeLabelFa} (${zigzagDetails.waveCClassFa})`;
      subwaveSignature = zigzagDetails.structureLabel || '5-3-5';
      fullDetailsFa.push(
        `نسبت‌ها: B/A=${zigzagDetails.bOverARatioPct}٪ · C/A=${zigzagDetails.cOverARatioPct}٪ · پوشش موج B: ${zigzagDetails.cCoversB100 ? 'تایید ۱۰۰٪ ✓' : 'ناقص'}`,
        `هدف پساالگویی (${zigzagDetails.postPatternBasisFa}): ${zigzagDetails.postPatternTargetPrice.toLocaleString()}${zigzagDetails.isAbCd ? ' · هم‌راستا با AB=CD' : ''}`
      );
      warningsFa.push(...zigzagDetails.warnings);
    } else if (flatDetails) {
      primarySubtypeLabelFa = flatDetails.subtypeLabelFa;
      subwaveSignature = '3-3-5';
      fullDetailsFa.push(
        `نسبت‌ها: B/A=${flatDetails.bPctOfA}٪ · C/B=${flatDetails.cPctOfB}٪ · ${flatDetails.cPctOfB >= 99.9 ? 'پوشش ۱۰۰٪ B ✓' : 'عدم پوشش ۱۰۰٪ B'}`,
        flatDetails.vsSimpleZigzagFa
      );
      warningsFa.push(...flatDetails.warnings);
    } else if (triangleDetails) {
      primarySubtypeLabelFa = triangleDetails.triangleTypeLabelFa;
      subwaveSignature = (triangleDetails.subwaveCounts || [3, 3, 3, 3, 3]).join('-');
      fullDetailsFa.push(
        `${triangleDetails.positionSlotLabelFa} (فراوانی ${triangleDetails.frequencyPct}) · دامنه ${triangleDetails.scopeVariant === 'UNLIMITED' ? 'نامحدود' : 'محدود'}`,
        triangleDetails.tradingApproachFa
      );
      warningsFa.push(...triangleDetails.warnings);
    } else if (complexDetails) {
      primarySubtypeLabelFa = complexDetails.priorityLabelFa;
      subwaveSignature = complexDetails.patternSignature;
      fullDetailsFa.push(
        `موج رابط X: ${complexDetails.xWaveCandleCount} کندل (${complexDetails.xWaveType})`,
        complexDetails.recommendFa
      );
      warningsFa.push(...complexDetails.warnings);
    } else if (primaryDetectedPattern === 'ANTI_CYCLE') {
      subwaveSignature = '3-5';
      const p0p = vertices[0]?.price ?? 0;
      const p2p = vertices[2]?.price ?? 0;
      const isExt = direction === 'BULLISH' ? p2p <= p0p + 1e-6 : p2p >= p0p - 1e-6;
      primarySubtypeLabelFa = isExt ? 'آنتی‌سیکل گسترده (Extended — پوشش >۱۰۰٪)' : 'آنتی‌سیکل هارمونیک (Harmonic)';
      fullDetailsFa.push(bestFit?.primaryReasonFa || primarySubtypeLabelFa);
    } else if (primaryDetectedPattern === 'TERMINAL') {
      subwaveSignature = '5-3-5-3-5 (هم‌پوشان)';
      primarySubtypeLabelFa = 'سیکل ترمینال گوه‌ای (موج ۴ هم‌پوشان + موج ۵ کوتاه‌تر از ۳)';
      fullDetailsFa.push(
        'هم‌پوشانی موج ۴ با محدوده ۱ و کوتاه‌شدگی موج ۵ تایید شد؛ پس از پایان موج ۵ احتمال برگشت ۱۰۰٪ موج ۵ توسط موج A بالا است.'
      );
    } else if (primaryDetectedPattern === 'ANTI_TERMINAL') {
      subwaveSignature = '5-3-5-3-5 (بازشونده)';
      primarySubtypeLabelFa = 'سیکل آنتی‌ترمینال (موج ۴ هم‌پوشان + موج ۵ کشیده)';
      fullDetailsFa.push(
        'موج ۴ وارد حریم موج ۱ شده و موج ۵ کشیده‌تر از موج ۳ است (رفتار قیف بازشونده).'
      );
    } else {
      // IDEAL_CYCLE
      subwaveSignature = '5-3-5-3-5';
      primarySubtypeLabelFa =
        detectedExtension === 'WAVE_3'
          ? 'سیکل ایده‌آل با کشیدگی موج ۳ (رایج‌ترین حالت)'
          : detectedExtension === 'WAVE_1'
          ? 'سیکل ایده‌آل با کشیدگی موج ۱'
          : detectedExtension === 'WAVE_5'
          ? 'سیکل ایده‌آل با کشیدگی موج ۵ (هشدار سیو سود)'
          : vertices.length < 6
          ? 'سیکل ایده‌آل در حال توسعه'
          : 'سیکل ایده‌آل متعادل بدون هم‌پوشانی';
      fullDetailsFa.push(bestFit?.primaryReasonFa || 'تمامی قوانین سه‌گانه الیوت پیشرفته در سیکل ایده‌آل رعایت شده‌اند.');
    }

    if (correctiveWaves.length > 0) {
      for (const cw of correctiveWaves) {
        fullDetailsFa.push(`${cw.labelFa}: ${cw.typeLabelFa} (${cw.detailsFa})`);
        warningsFa.push(...cw.warningsFa);
      }
    }

    const idealness = isPatternNonIdeal(primaryDetectedPattern, bestFit?.status, diagDetected33333);
    const idealnessReasonFa =
      idealness === 'IDEAL'
        ? 'ساختار و تناسبات فعلی منطبق بر رفتار ایده‌آل الیوت پیشرفته است.'
        : 'الگو دارای رفتار غیرایده‌آل (هم‌پوشانی، ساختار ۳-۳-۳-۳-۳، آنتی‌سیکل، فلت نامنظم/رانینگ یا ترکیبی) است و مدیریت ریسک دقیق‌تری می‌طلبد.';

    const buildCandidateSubtype = (e: PatternHypothesisEvaluation): string => {
      if (e.patternType === primaryDetectedPattern) return primarySubtypeLabelFa;
      if (e.patternType.includes('DIAGONAL')) return 'ساختار ۳-۳-۳-۳-۳';
      if (e.patternType === 'ZIGZAG') return 'ساختار ۵-۳-۵ / ۳-۳-۳';
      if (e.patternType.startsWith('FLAT_')) return 'ساختار ۳-۳-۵';
      if (e.patternType.startsWith('TRIANGLE_')) return 'ساختار ۵ ضلعی A-B-C-D-E';
      if (e.patternType === 'ANTI_CYCLE') return 'ساختار ۳-۵';
      if (e.patternType === 'TERMINAL') return 'هم‌پوشانی ۴ و ۱ + موج ۵ کوتاه';
      if (e.patternType === 'ANTI_TERMINAL') return 'هم‌پوشانی ۴ و ۱ + موج ۵ ممتد';
      if (e.patternType === 'COMPLEX_COMBINATION') return 'پیوند با موج رابط X';
      return 'ساختار ۵-۳-۵-۳-۵';
    };

    const candidatesPool = evaluations
      .filter(e => e.status !== 'INVALID')
      .map(e => ({
        patternType: e.patternType,
        shortLabelFa: e.shortLabelFa,
        idealness: isPatternNonIdeal(e.patternType, e.status, e.patternType.includes('DIAGONAL') && diagDetected33333),
        subtypeLabelFa: buildCandidateSubtype(e),
        status: e.status,
        validityScore: e.validityScore,
        confidenceScore: e.confidenceScore,
        primaryReasonFa: e.primaryReasonFa
      }));

    const idealMatches = candidatesPool.filter(c => c.idealness === 'IDEAL');
    const nonIdealMatches = candidatesPool.filter(c => c.idealness === 'NON_IDEAL');

    const selectedStatus: 'VALID' | 'WARNING' | 'INVALID' =
      selectedHardPassed === false
        ? 'INVALID'
        : selectedEval?.status || 'VALID';

    return {
      drawnWaveKind,
      drawnWaveKindLabelFa,
      primaryDetectedPattern,
      primaryPatternLabelFa: PATTERN_LABELS_FA[primaryDetectedPattern],
      primarySubtypeLabelFa,
      idealness,
      idealnessReasonFa,
      subwaveSignature,
      detectedExtension,
      matchesSelectedPattern: primaryDetectedPattern === selectedPattern,
      selectedPattern,
      selectedPatternStatus: selectedStatus,
      confidenceScore: bestFit?.confidenceScore ?? 75,
      validityScore: bestFit?.validityScore ?? 75,
      fullDetailsFa: Array.from(new Set(fullDetailsFa)).slice(0, 8),
      warningsFa: Array.from(new Set(warningsFa)).slice(0, 6),
      correctiveWaves,
      drawnCorrectiveTypeLabelFa,
      idealMatches,
      nonIdealMatches,
      diagonalDetails,
      zigzagDetails,
      flatDetails,
      triangleDetails,
      complexDetails
    };
  }

  /**
   * Serializes a user's approved wave scenarios into a structured JSON bundle
   * for sharing or backup, filtering out discarded, excluded Running Flat,
   * invalid Triangle, and HARD-rule-failing scenarios when includeOnlyApproved is true.
   */
  public static exportApprovedScenariosToJson(
    scenariosOrScenario: WaveScenario | WaveScenario[],
    options?: {
      candles?: Candle[];
      assetSymbol?: string;
      timeframe?: string;
      includeOnlyApproved?: boolean;
      pretty?: boolean;
      parentRole?: WaveRole;
      parentWaveLabel?: string;
    }
  ): {
    json: string;
    bundle: ApprovedScenarioExportBundle;
    approvedCount: number;
    excludedCount: number;
    exportedScenarioIds: string[];
    excludedScenarioIds: string[];
  } {
    const inputList: WaveScenario[] = Array.isArray(scenariosOrScenario)
      ? scenariosOrScenario
      : [scenariosOrScenario];
    const includeOnlyApproved = options?.includeOnlyApproved ?? true;
    const candles = options?.candles;

    const approved: WaveScenario[] = [];
    const excludedIds: string[] = [];

    for (const sc of inputList) {
      if (!includeOnlyApproved) {
        approved.push(sc);
        continue;
      }

      const hasFailedHardRule = Boolean(
        sc.rulesResults?.some(r => r.type === 'HARD' && !r.passed)
      );
      const isExcludedRunning =
        Boolean(sc.isExcludedRunningFlat) || RulesEngine.isExcludedFlat(sc, candles);
      const isInvalidTri =
        Boolean(sc.isInvalidTriangle) ||
        RulesEngine.isInvalidTriangle(sc, candles, {
          parentRole: options?.parentRole,
          parentWaveLabel: options?.parentWaveLabel || sc.parentLegLabel
        });
      const isUserApprovedOrSelected = Boolean(
        sc.isSelectedForTree ||
          sc.isPrimary ||
          sc.isLocked ||
          sc.source === 'USER_EDITED' ||
          sc.source === 'MANUAL_DRAW'
      );

      if (
        !sc.isDiscarded &&
        !hasFailedHardRule &&
        !isExcludedRunning &&
        !isInvalidTri &&
        isUserApprovedOrSelected
      ) {
        approved.push(sc);
      } else {
        excludedIds.push(sc.id);
      }
    }

    const clonedScenarios: WaveScenario[] = approved.map(sc => ({
      ...sc,
      vertices: sc.vertices.map(v => ({ ...v })),
      targets: sc.targets.map(t => ({ ...t })),
      rulesResults: sc.rulesResults.map(r => ({ ...r }))
    }));

    const exportedScenarioIds = clonedScenarios.map(s => s.id);
    const resolvedTimeframe =
      options?.timeframe || clonedScenarios[0]?.timeframe || inputList[0]?.timeframe;

    const bundle: ApprovedScenarioExportBundle = {
      schemaVersion: '1.0.0',
      exporter: 'FEI-RulesEngine',
      exportedAt: new Date().toISOString(),
      ...(options?.assetSymbol ? { assetSymbol: options.assetSymbol } : {}),
      ...(resolvedTimeframe ? { timeframe: resolvedTimeframe } : {}),
      approvedCount: clonedScenarios.length,
      excludedCount: excludedIds.length,
      exportedScenarioIds,
      excludedScenarioIds: excludedIds,
      scenarios: clonedScenarios
    };

    const json = JSON.stringify(bundle, null, options?.pretty === false ? 0 : 2);

    return {
      json,
      bundle,
      approvedCount: clonedScenarios.length,
      excludedCount: excludedIds.length,
      exportedScenarioIds,
      excludedScenarioIds: excludedIds
    };
  }

  /**
   * Generates a comprehensive Wave Confirmation Report for an Elliott scenario using RulesEngine,
   * TrendStrengthIndicator, and PatternEngines, listing itemized strengths, weaknesses, and per-wave confirmations.
   */
  public static generateWaveConfirmationReport(
    scenario: WaveScenario,
    options?: {
      candles?: Candle[];
      parentRole?: WaveRole;
      parentWaveLabel?: string;
      timeframe?: string;
      direction?: WaveDirection;
    }
  ): WaveConfirmationReport {
    const candles = options?.candles ?? [];
    const parentRole = options?.parentRole ?? 'ROOT';
    const parentWaveLabel = options?.parentWaveLabel ?? scenario.parentLegLabel ?? '';
    const direction = options?.direction ?? scenario.direction;
    const timeframe = options?.timeframe ?? scenario.timeframe;
    const verts = scenario.vertices ?? [];

    const validation = this.validateStructure(
      scenario.patternType,
      verts,
      direction,
      parentRole,
      parentWaveLabel,
      candles,
      {
        sequencePhases: scenario.metadata?.sequencePhases
      }
    );

    const priorityStatus = this.evaluatePriorityHierarchyStatus(
      scenario,
      candles,
      parentRole,
      parentWaveLabel
    );

    const flatCheck = this.FlatPatternValidator(scenario.patternType, verts, direction, candles);
    const terminalCheck = this.MarketTerminalValidator(
      scenario.patternType,
      verts,
      candles,
      flatCheck.flag
    );
    const invalidTri =
      Boolean(scenario.isInvalidTriangle) ||
      this.isInvalidTriangle(scenario, candles, {
        parentRole,
        parentWaveLabel
      });
    const excludedRunning =
      Boolean(scenario.isExcludedRunningFlat) || this.isExcludedFlat(scenario, candles);

    const trendAnalysis =
      candles.length >= 6 && verts.length >= 2
        ? TrendStrengthIndicator.analyzeScenario(scenario, candles)
        : null;

    const extReport =
      candles.length >= 4 && verts.length >= 2
        ? PatternEngines.analyzeExtensionAndTrailing(
            scenario,
            candles,
            undefined,
            undefined,
            undefined,
            parentWaveLabel
          )
        : null;

    const entryReport =
      candles.length >= 4 && verts.length >= 2
        ? PatternEngines.analyzeEntryStrategy(scenario, candles, {
            parentWaveLabel
          })
        : null;

    const strengths: WaveConfirmationBullet[] = [];
    const weaknesses: WaveConfirmationBullet[] = [];

    const rules = validation.rules;
    const hardRules = rules.filter(r => r.type === 'HARD');
    const softRules = rules.filter(r => r.type !== 'HARD');
    const hardPassedCount = hardRules.filter(r => r.passed).length;
    const hardTotalCount = hardRules.length;
    const softPassedCount = softRules.filter(r => r.passed).length;
    const softTotalCount = softRules.length;

    // 1. Rules validation breakdown (HARD, STRUCTURE, FIBONACCI, SOFT)
    for (const r of rules) {
      const cat: WaveConfirmationBullet['category'] =
        r.type === 'HARD'
          ? 'HARD_RULE'
          : r.ruleId.includes('SEQUENTIAL')
          ? 'SEQUENCE'
          : r.type === 'FIBONACCI'
          ? 'FIBONACCI'
          : 'STRUCTURE';

      if (r.passed) {
        strengths.push({
          id: `str_${r.ruleId}`,
          titleFa: r.nameFa,
          detailFa: r.messageFa,
          category: cat,
          ruleId: r.ruleId,
          conceptId: r.conceptId
        });
      } else {
        weaknesses.push({
          id: `wk_${r.ruleId}`,
          titleFa: r.nameFa,
          detailFa: r.messageFa,
          category: cat,
          severity: r.type === 'HARD' ? 'HIGH' : 'MEDIUM',
          ruleId: r.ruleId,
          conceptId: r.conceptId
        });
      }
    }

    // 2. Per-leg confirmations & momentum strength
    const waveConfirmations: WaveLegConfirmationItem[] = [];
    let confirmedWavesCount = 0;

    for (let i = 1; i < verts.length; i++) {
      const vStart = verts[i - 1];
      const vEnd = verts[i];
      const candleSpan = Math.max(0, Math.abs(vEnd.candleIndex - vStart.candleIndex));
      const isVertexConfirmed = Boolean(vEnd.isConfirmed);
      const isSpanQualified = candleSpan >= 3;
      if (isVertexConfirmed && isSpanQualified) confirmedWavesCount++;

      const seg = trendAnalysis?.segments?.[i - 1];
      const role = inferWaveRole(vEnd.label, scenario.patternType, i - 1, scenario);

      const summaryParts: string[] = [];
      summaryParts.push(isVertexConfirmed ? 'پیوت تثبیت‌شده' : 'پیوت در حال تشکیل');
      summaryParts.push(
        isSpanQualified
          ? `${candleSpan} کندل (معتبر)`
          : `${candleSpan} کندل (< ۳ کندل — نیاز به تایم پایین‌تر)`
      );
      if (seg) {
        summaryParts.push(seg.hasAdverseDivergence ? seg.divergenceLabelFa : seg.summaryFa);
      }

      waveConfirmations.push({
        legLabel: `موج ${vStart.label}→${vEnd.label}`,
        fromLabel: vStart.label,
        toLabel: vEnd.label,
        role,
        candleSpan,
        isVertexConfirmed,
        isSpanQualified,
        strengthSignal: seg?.signal,
        strengthScore: seg?.strengthScore,
        summaryFa: summaryParts.join(' · ')
      });
    }

    const totalWavesCount = Math.max(0, verts.length - 1);
    const unconfirmedVerts = verts.filter((v, idx) => idx > 0 && !v.isConfirmed);
    if (totalWavesCount > 0 && unconfirmedVerts.length === 0) {
      strengths.push({
        id: 'str_all_pivots_confirmed',
        titleFa: 'تثبیت کامل تمام نقاط پیوت',
        detailFa: `هر ${totalWavesCount} موج ساختار دارای نقاط پیوت تثبیت‌شده هستند.`,
        category: 'CONFIRMATION'
      });
    } else if (unconfirmedVerts.length > 0) {
      weaknesses.push({
        id: 'wk_unconfirmed_pivots',
        titleFa: 'وجود پیوت‌های در حال تشکیل (تثبیت‌نشده)',
        detailFa: `نقاط ${unconfirmedVerts.map(v => v.label).join('، ')} هنوز به‌طور قطعی در بازار تثبیت نشده‌اند و ممکن است جابه‌جا شوند.`,
        category: 'CONFIRMATION',
        severity: unconfirmedVerts.length >= 2 ? 'MEDIUM' : 'LOW'
      });
    }

    // 3. Priority hierarchy & Pattern health
    if (priorityStatus.isRightPosition) {
      strengths.push({
        id: 'str_priority_right_position',
        titleFa: 'اولویت‌بندی استاندارد ۷ رده الیوت پیشرفته (ساده‌ترین شمارش)',
        detailFa: `${priorityStatus.badgeLabelFa} — ${priorityStatus.ladderSummaryFa}`,
        category: 'PATTERN'
      });
    } else {
      weaknesses.push({
        id: 'wk_priority_complex',
        titleFa: 'پیچیدگی الگوی انتخابی نسبت به جایگزین ساده‌تر',
        detailFa: priorityStatus.warningMessageFa || priorityStatus.ladderSummaryFa,
        category: 'PATTERN',
        severity: 'MEDIUM'
      });
    }

    if (excludedRunning) {
      weaknesses.push({
        id: 'wk_excluded_running_flat',
        titleFa: 'فلت رانینگ حذف‌شده (Running Flat)',
        detailFa: 'طبق آموزش الیوت پیشرفته، فلت رانینگ (B>100% A و C<61.8% B) برای معاملات توصیه نمی‌شود و بهتر است حذف یا بازشماری شود.',
        category: 'PATTERN',
        severity: 'HIGH'
      });
    }

    if (invalidTri) {
      weaknesses.push({
        id: 'wk_invalid_triangle',
        titleFa: 'مثلث نامعتبر (جایگاه یا ساختار درونی)',
        detailFa:
          scenario.invalidTriangleReasonFa ||
          'مثلث در امواج پیشرو (۱، ۳ یا ۵) مجاز نیست یا ساختار درونی ۳-۳-۳-۳-۳ ندارد.',
        category: 'PATTERN',
        severity: 'HIGH'
      });
    }

    if (terminalCheck.isFlatAtMarketEnd && terminalCheck.flag) {
      weaknesses.push({
        id: 'wk_flat_at_market_end',
        titleFa: terminalCheck.flag.warningLabelFa,
        detailFa: terminalCheck.flag.warningReasonFa,
        category: 'RISK',
        severity: 'MEDIUM'
      });
    }

    // 4. Momentum & RSI Divergence analysis
    if (trendAnalysis && trendAnalysis.segments.length > 0) {
      const greenSegs = trendAnalysis.segments.filter(s => s.signal === 'GREEN');
      const redSegs = trendAnalysis.segments.filter(s => s.signal === 'RED' || s.hasAdverseDivergence);
      if (greenSegs.length > 0) {
        strengths.push({
          id: 'str_momentum_green',
          titleFa: `قدرت مومنتوم مطلوب در ${greenSegs.length} موج (${greenSegs.map(s => `${s.fromLabel}→${s.toLabel}`).join('، ')})`,
          detailFa: 'تأیید مومنتوم RSI و حجم هم‌راستا با جهت حرکت در امواج اصلی دیده می‌شود.',
          category: 'MOMENTUM'
        });
      }
      if (redSegs.length > 0) {
        weaknesses.push({
          id: 'wk_momentum_red',
          titleFa: `ضعف مومنتوم یا واگرایی منفی در ${redSegs.map(s => `${s.fromLabel}→${s.toLabel}`).join('، ')}`,
          detailFa: redSegs.map(s => s.divergenceLabelFa || s.summaryFa).join(' | '),
          category: 'MOMENTUM',
          severity: 'MEDIUM'
        });
      }
    }

    // 5. Extension & Entry Strategy
    if (extReport) {
      if (extReport.extendedWave) {
        strengths.push({
          id: 'str_extension_confirmed',
          titleFa: extReport.extensionLabelFa,
          detailFa: `کشیدگی ساختار در ${extReport.extendedWave} تأیید شده است و تارگت‌های اصلاح متعاقب قابل اتکا هستند.`,
          category: 'FIBONACCI'
        });
      } else if (extReport.extensionUnconfirmedReasonFa) {
        weaknesses.push({
          id: 'wk_extension_unconfirmed',
          titleFa: 'کشیدگی هنوز تأیید نشده است',
          detailFa: extReport.extensionUnconfirmedReasonFa,
          category: 'CONFIRMATION',
          severity: 'LOW'
        });
      }
    }

    if (entryReport && verts.length >= 2) {
      if (entryReport.meetsMin50 && entryReport.riskRewardRatio && entryReport.riskRewardRatio >= 1.5) {
        strengths.push({
          id: 'str_entry_rr_ok',
          titleFa: `نسبت ریسک به ریوارد مطلوب (R:R ${entryReport.riskRewardRatio.toFixed(1)})`,
          detailFa: `${entryReport.entryZoneLabelFa} — ${entryReport.riskRewardVerdictFa}`,
          category: 'RISK'
        });
      } else if (!entryReport.meetsMin50 && entryReport.isFomoBlocked) {
        weaknesses.push({
          id: 'wk_entry_shallow',
          titleFa: 'عدم تکمیل اصلاح حداقلی ۵۰٪ / محدودیت FOMO',
          detailFa: entryReport.entryActionLabelFa,
          category: 'RISK',
          severity: 'LOW'
        });
      }
    }

    // 6. Sequential multi-phase confirmation note
    const seqPhases =
      scenario.metadata?.sequencePhases ||
      this.detectSequentialPhasesFromVertices(scenario.patternType, verts, direction) ||
      undefined;
    if (seqPhases && seqPhases.length >= 2) {
      strengths.push({
        id: 'str_sequential_multi_phase',
        titleFa: `پوشش توالی چندفازی (${seqPhases.length} فاز پیوسته پیشرو و اصلاحی)`,
        detailFa: `این سناریو توالی واقعی بازار را در ${seqPhases.length} فاز پیوسته مدل‌سازی می‌کند: ${seqPhases
          .map(p => `${p.labelFa} [${p.subwaveSignature}]`)
          .join(' ← ')}.`,
        category: 'SEQUENCE'
      });
    }

    // 7. Invalidation Distance & Risk Buffer
    const lastPrice =
      candles.length > 0
        ? candles[candles.length - 1].close
        : verts[verts.length - 1]?.price ?? 0;
    const invPrice = validation.invalidationPrice || scenario.invalidationPrice || (verts[0]?.price ?? 0);
    const invDistPct =
      lastPrice > 0 && invPrice > 0
        ? Math.round((Math.abs(lastPrice - invPrice) / lastPrice) * 1000) / 10
        : 0;

    const isInvBreached =
      lastPrice > 0 &&
      invPrice > 0 &&
      ((validation.direction === 'BULLISH' && lastPrice < invPrice) ||
        (validation.direction === 'BEARISH' && lastPrice > invPrice));

    if (isInvBreached) {
      weaknesses.push({
        id: 'wk_invalidation_breached',
        titleFa: 'شکست سطح ابطال سناریو',
        detailFa: `قیمت فعلی (${lastPrice.toLocaleString()}) از سطح ابطال (${invPrice.toLocaleString()}) عبور کرده است؛ سناریو باطل محسوب می‌شود.`,
        category: 'RISK',
        severity: 'HIGH'
      });
    } else if (invDistPct >= 4.0) {
      strengths.push({
        id: 'str_invalidation_buffer',
        titleFa: `حاشیه امن مناسب تا سطح ابطال (${invDistPct}٪)`,
        detailFa: `فاصله قیمت فعلی تا سطح ابطال (${invPrice.toLocaleString()}) حاشیه ریسک معقولی فراهم می‌کند.`,
        category: 'RISK'
      });
    } else if (invDistPct > 0 && invDistPct < 2.5) {
      weaknesses.push({
        id: 'wk_invalidation_tight',
        titleFa: `نزدیکی بیش از حد به سطح ابطال (${invDistPct}٪)`,
        detailFa: `فاصله تا سطح ابطال (${invPrice.toLocaleString()}) بسیار کم است و ریسک ابطال آنی وجود دارد.`,
        category: 'RISK',
        severity: 'MEDIUM'
      });
    }

    // Compute Confirmation Score & Verdict Status
    const hardRatio = hardTotalCount > 0 ? hardPassedCount / hardTotalCount : 1;
    const confirmedRatio = totalWavesCount > 0 ? confirmedWavesCount / totalWavesCount : 0.5;
    const highWeakCount = weaknesses.filter(w => w.severity === 'HIGH').length;
    const medWeakCount = weaknesses.filter(w => w.severity === 'MEDIUM').length;

    let rawScore = Math.round(
      validation.validityScore * 0.55 +
        validation.confidenceScore * 0.25 +
        confirmedRatio * 20
    );
    if (hardRatio < 1 || isInvBreached || excludedRunning || invalidTri) {
      rawScore = Math.min(rawScore, 38);
    } else {
      rawScore = Math.max(40, rawScore - highWeakCount * 15 - medWeakCount * 3);
    }
    const confirmationScore = Math.max(0, Math.min(100, rawScore));

    let confirmationStatus: WaveConfirmationStatus = 'CONDITIONAL';
    let statusLabelFa = 'تأیید مشروط (نیازمند بررسی نکات)';
    let summaryVerdictFa = '';
    let recommendedActionFa = '';

    if (
      hardPassedCount === hardTotalCount &&
      !isInvBreached &&
      !excludedRunning &&
      !invalidTri &&
      confirmationScore >= 75 &&
      medWeakCount <= 2
    ) {
      confirmationStatus = 'CONFIRMED';
      statusLabelFa = 'تأییدشده — ساختار الیوتی معتبر';
      summaryVerdictFa =
        'تمامی قوانین سخت‌گیرانه الیوت پیشرفته برقرار است و نقاط قوت ساختاری بر نقاط ضعف غلبه دارند.';
      recommendedActionFa =
        unconfirmedVerts.length > 0
          ? 'ساختار معتبر است؛ تنها منتظر تثبیت نهایی موج در حال تشکیل بمانید و حد ابطال را رعایت کنید.'
          : 'سناریو آماده استفاده در درخت فرکتال، تحلیل تارگت و مدیریت معامله است.';
    } else if (hardPassedCount < hardTotalCount || isInvBreached || excludedRunning || invalidTri || confirmationScore < 50) {
      confirmationStatus = 'UNCONFIRMED';
      statusLabelFa = 'تأییدنشده — دارای نقض قانون یا ابطال';
      summaryVerdictFa =
        'یک یا چند قانون اجباری الیوت نقض شده یا سطح ابطال/استثنای پرریسک فعال است؛ این شمارش بدون اصلاح توصیه نمی‌شود.';
      recommendedActionFa = validation.suggestedAlternative
        ? `تغییر الگو به «${PATTERN_LABELS_FA[validation.suggestedAlternative]}» یا بازشماری پیوت‌ها توصیه می‌شود.`
        : 'نقاط پیوت را ویرایش کنید یا سناریوی جایگزین معتبرتری را انتخاب نمایید.';
    } else {
      confirmationStatus = 'CONDITIONAL';
      statusLabelFa = 'تأیید مشروط — نیازمند تثبیت یا احتیاط';
      summaryVerdictFa =
        'قوانین اجباری نقض نشده‌اند اما برخی قواعد فرعی، پیوت‌های تثبیت‌نشده یا هشدارهای مومنتوم نیازمند پایش هستند.';
      recommendedActionFa =
        'تا رفع نقاط ضعف میان‌رده یا تثبیت کندلی موج پایانی، با حجم کنترل‌شده یا تاییدیه تایم‌فریم پایین‌تر اقدام کنید.';
    }

    return {
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      patternType: scenario.patternType,
      patternLabelFa: PATTERN_LABELS_FA[scenario.patternType] || scenario.patternType,
      direction: validation.direction,
      timeframe,
      generatedAt: new Date().toISOString(),
      confirmationScore,
      confirmationStatus,
      statusLabelFa,
      summaryVerdictFa,
      recommendedActionFa,
      hardPassedCount,
      hardTotalCount,
      softPassedCount,
      softTotalCount,
      confirmedWavesCount,
      totalWavesCount,
      invalidationPrice: invPrice,
      invalidationDistancePct: invDistPct,
      suggestedPattern: validation.suggestedAlternative,
      sequencePhases: seqPhases,
      strengths,
      weaknesses,
      waveConfirmations
    };
  }
}

export type WaveConfirmationStatus = 'CONFIRMED' | 'CONDITIONAL' | 'UNCONFIRMED';

export interface WaveConfirmationBullet {
  id: string;
  titleFa: string;
  detailFa: string;
  category:
    | 'HARD_RULE'
    | 'STRUCTURE'
    | 'FIBONACCI'
    | 'CONFIRMATION'
    | 'MOMENTUM'
    | 'PATTERN'
    | 'RISK'
    | 'SEQUENCE';
  severity?: 'HIGH' | 'MEDIUM' | 'LOW';
  ruleId?: string;
  conceptId?: string;
}

export interface WaveLegConfirmationItem {
  legLabel: string;
  fromLabel: string;
  toLabel: string;
  role: WaveRole;
  candleSpan: number;
  isVertexConfirmed: boolean;
  isSpanQualified: boolean;
  strengthSignal?: 'GREEN' | 'YELLOW' | 'RED';
  strengthScore?: number;
  summaryFa: string;
}

export interface WaveConfirmationReport {
  scenarioId: string;
  scenarioName: string;
  patternType: PatternFamily;
  patternLabelFa: string;
  direction: WaveDirection;
  timeframe: string;
  generatedAt: string;
  confirmationScore: number;
  confirmationStatus: WaveConfirmationStatus;
  statusLabelFa: string;
  summaryVerdictFa: string;
  recommendedActionFa: string;
  hardPassedCount: number;
  hardTotalCount: number;
  softPassedCount: number;
  softTotalCount: number;
  confirmedWavesCount: number;
  totalWavesCount: number;
  invalidationPrice: number;
  invalidationDistancePct: number;
  suggestedPattern?: PatternFamily;
  sequencePhases?: SequentialWavePhaseDescriptor[];
  strengths: WaveConfirmationBullet[];
  weaknesses: WaveConfirmationBullet[];
  waveConfirmations: WaveLegConfirmationItem[];
}

/**
 * Top-level helper: Generates an itemized Wave Confirmation Report for any scenario.
 */
export function generateWaveConfirmationReport(
  scenario: WaveScenario,
  options?: Parameters<typeof RulesEngine.generateWaveConfirmationReport>[1]
): WaveConfirmationReport {
  return RulesEngine.generateWaveConfirmationReport(scenario, options);
}

export interface ApprovedScenarioExportBundle {
  schemaVersion: '1.0.0';
  exporter: 'FEI-RulesEngine';
  exportedAt: string;
  assetSymbol?: string;
  timeframe?: string;
  approvedCount: number;
  excludedCount: number;
  exportedScenarioIds: string[];
  excludedScenarioIds: string[];
  scenarios: WaveScenario[];
}

/**
 * Top-level helper: Serializes approved wave scenarios into a portable JSON bundle.
 */
export function exportApprovedScenariosToJson(
  scenariosOrScenario: WaveScenario | WaveScenario[],
  options?: Parameters<typeof RulesEngine.exportApprovedScenariosToJson>[1]
) {
  return RulesEngine.exportApprovedScenariosToJson(scenariosOrScenario, options);
}

/**
 * Top-level Session 13 helper: Flags 'Running' Flat scenarios (B > 100% A, C < 61.8% B)
 * for exclusion/removal from standard Elliott wave counting and trading.
 */
export function isExcludedFlat(scenario: WaveScenario, candles?: Candle[]): boolean {
  return RulesEngine.isExcludedFlat(scenario, candles);
}

/**
 * Top-level Session 14 helper: Flags invalid Triangle scenarios (detected in wave 1, 3, or 5
 * OR internal subwave structure is not 3-3-3-3-3) for potential removal from the scenario tree.
 */
export function isInvalidTriangle(
  scenario: WaveScenario,
  candles?: Candle[],
  options?: { parentRole?: WaveRole; parentWaveLabel?: string; internalSubwaves?: number[] }
): boolean {
  return RulesEngine.isInvalidTriangle(scenario, candles, options);
}

/**
 * Top-level Session 16 helper: Enforces X-Wave >= 3 candles and allowed forms
 * (Zigzag, Impulsive, or Simple 3-candle leg).
 */
export function XWaveValidator(
  scenarioOrParams: Parameters<typeof RulesEngine.XWaveValidator>[0],
  candles?: Candle[],
  options?: Parameters<typeof RulesEngine.XWaveValidator>[2]
) {
  return RulesEngine.XWaveValidator(scenarioOrParams, candles, options);
}

/**
 * Top-level Session 16 module: ComplexPatternEngine for linking two simple patterns via X-Wave,
 * detecting the 9 standard combinations, and validating the 3 core rules.
 */
export const ComplexPatternEngine = RulesEngine.ComplexPatternEngine;

export interface Wave3ShortestInspectionResult {
  passed: boolean;
  status: 'LONGEST_VALID' | 'MIDDLE_VALID' | 'EQUAL_BOUNDARY_VALID' | 'VIOLATION_SHORTEST' | 'INSUFFICIENT_WAVES';
  score: number;
  direction: 'BULLISH' | 'BEARISH';
  lengths: {
    wave1: number;
    wave3: number;
    wave5: number;
  };
  ratios: {
    w3ToW1: number;
    w3ToW5: number;
    w5ToW1: number;
  };
  isWave3Longest: boolean;
  isWave3Shortest: boolean;
  isEqualBoundary: boolean;
  shortfallPct: number;
  deviationPct: number;
  minRequiredWave3Length: number;
  minRequiredWave3EndPrice: number | null;
  recommendedTargetWave3EndPrice: number | null;
  summaryFa: string;
  remediationsFa: string[];
}

/**
 * Smart Bahari Cardinal Rule 2 Inspector (Wave 3 cannot be the shortest among Waves 1, 3, and 5).
 * Accepts either explicit wave lengths (`len1, len3, len5`) or a full `vertices` array (>= 6 vertices).
 */
export function inspectWave3ShortestRule(input: {
  len1?: number;
  len3?: number;
  len5?: number;
  vertices?: WaveVertex[];
  direction?: 'BULLISH' | 'BEARISH';
}): Wave3ShortestInspectionResult {
  const verts = input.vertices || [];
  let len1 = Number.isFinite(input.len1) ? Math.abs(input.len1!) : NaN;
  let len3 = Number.isFinite(input.len3) ? Math.abs(input.len3!) : NaN;
  let len5 = Number.isFinite(input.len5) ? Math.abs(input.len5!) : NaN;
  let p2: number | null = null;
  let direction: 'BULLISH' | 'BEARISH' = input.direction || 'BULLISH';

  if (verts.length >= 6) {
    const p0 = verts[0].price;
    const p1 = verts[1].price;
    p2 = verts[2].price;
    const p3 = verts[3].price;
    const p4 = verts[4].price;
    const p5 = verts[5].price;
    direction = input.direction || (p1 >= p0 ? 'BULLISH' : 'BEARISH');
    if (!Number.isFinite(len1)) len1 = Math.abs(p1 - p0);
    if (!Number.isFinite(len3)) len3 = Math.abs(p3 - p2);
    if (!Number.isFinite(len5)) len5 = Math.abs(p5 - p4);
  }

  if (!Number.isFinite(len1) || !Number.isFinite(len3) || !Number.isFinite(len5) || (len1 <= 0 && len3 <= 0 && len5 <= 0)) {
    return {
      passed: false,
      status: 'INSUFFICIENT_WAVES',
      score: 0,
      direction,
      lengths: {
        wave1: Number.isFinite(len1) ? cleanFloat(len1, 2) : 0,
        wave3: Number.isFinite(len3) ? cleanFloat(len3, 2) : 0,
        wave5: Number.isFinite(len5) ? cleanFloat(len5, 2) : 0
      },
      ratios: { w3ToW1: 0, w3ToW5: 0, w5ToW1: 0 },
      isWave3Longest: false,
      isWave3Shortest: false,
      isEqualBoundary: false,
      shortfallPct: 0,
      deviationPct: 0,
      minRequiredWave3Length: 0,
      minRequiredWave3EndPrice: null,
      recommendedTargetWave3EndPrice: null,
      summaryFa: 'برای بررسی هوشمند قانون عدم کوتاه‌ترین موج ۳، حداقل ۶ رأس (امواج ۰ تا ۵) یا طول امواج ۱، ۳ و ۵ لازم است.',
      remediationsFa: ['تکمیل نقاط ۰ تا ۵ چرخه محرک یا ارسال مقادیر دقیق طول موج‌های ۱، ۳ و ۵.']
    };
  }

  const c1 = cleanFloat(len1, 4);
  const c3 = cleanFloat(len3, 4);
  const c5 = cleanFloat(len5, 4);
  const w3Eval = evaluateWave3NotShortest(c1, c3, c5);
  const isWave3Longest = c3 >= c1 && c3 >= c5;
  const w3ToW1 = c1 > 0 ? cleanFloat(c3 / c1, 3) : 0;
  const w3ToW5 = c5 > 0 ? cleanFloat(c3 / c5, 3) : 0;
  const w5ToW1 = c1 > 0 ? cleanFloat(c5 / c1, 3) : 0;
  const minReqLen = cleanFloat(w3Eval.minOtherLen, 2);
  const idealLen = cleanFloat(Math.max(minReqLen, c1 * 1.618), 2);
  const sign = direction === 'BULLISH' ? 1 : -1;
  const minRequiredWave3EndPrice = p2 !== null ? cleanFloat(p2 + sign * minReqLen, 2) : null;
  const recommendedTargetWave3EndPrice = p2 !== null ? cleanFloat(p2 + sign * idealLen, 2) : null;

  let status: Wave3ShortestInspectionResult['status'];
  let score: number;
  let summaryFa: string;
  let remediationsFa: string[];

  if (!w3Eval.passed) {
    status = 'VIOLATION_SHORTEST';
    score = 0;
    summaryFa = `نقض قانون ۲ (${w3Eval.shortfallPct.toFixed(1)}٪ کسری): موج ۳ (${Math.round(c3).toLocaleString()}) کوتاه‌ترین موج بین ۱ (${Math.round(c1).toLocaleString()}) و ۵ (${Math.round(c5).toLocaleString()}) است. حداقل طول معتبر برای موج ۳ برابر ${Math.round(minReqLen).toLocaleString()} می‌باشد.`;
    remediationsFa = [
      `بازشماری چرخه محرک؛ موج ۳ فعلی ممکن است بخشی از یک الگوی دیاگونال/اصلاحی باشد یا در واقع موج ۱ شمرده شده باشد.`,
      `اگر موج ۲ پایان یافته، سقف/کف معتبر موج ۳ باید حداقل تا طول ${Math.round(minReqLen).toLocaleString()}${minRequiredWave3EndPrice !== null ? ` (سطح قیمتی ${minRequiredWave3EndPrice.toLocaleString()})` : ''} امتداد یابد.`,
      `بررسی احتمال تبدیل ساختار به سیکل ترمینال یا اصلاح پیچیده در تایم‌فریم بالاتر.`
    ];
  } else if (w3Eval.isEqualBoundary) {
    status = 'EQUAL_BOUNDARY_VALID';
    score = 88;
    summaryFa = `موج ۳ (${Math.round(c3).toLocaleString()}) در مرز برابری بحرانی با کوتاه‌ترین موج دیگر (${Math.round(minReqLen).toLocaleString()}) قرار دارد — معتبر مرزی با امتیاز ۸۸.`;
    remediationsFa = [
      'به‌دلیل قرارگیری در تلرانس ۰.۱٪، ریزامواج داخلی موج ۳ را در تایم‌فریم پایین‌تر برای تایید ایمپالس ۵موجی بازبینی کنید.',
      'اندازه‌گیری لگاریتمی و خطی را هم‌زمان مقایسه کنید تا از خطای مقیاس جلوگیری شود.'
    ];
  } else if (isWave3Longest) {
    status = 'LONGEST_VALID';
    score = 100;
    summaryFa = `ایده‌آل الیوت: موج ۳ (${Math.round(c3).toLocaleString()}) بلندترین موج محرک است (نسبت W3/W1 = ${w3ToW1.toFixed(2)}x، نسبت W3/W5 = ${w3ToW5.toFixed(2)}x).`;
    remediationsFa = ['قانون ۲ بدون هیچ انحرافی برقرار است؛ تمرکز را روی نسبت فیبوناچی موج ۴ و هدف TMV موج ۵ بگذارید.'];
  } else {
    status = 'MIDDLE_VALID';
    score = 94;
    summaryFa = `معتبر (موج میانی): موج ۳ (${Math.round(c3).toLocaleString()}) کوتاه‌ترین موج نیست (موج ۱: ${Math.round(c1).toLocaleString()}، موج ۵: ${Math.round(c5).toLocaleString()}).`;
    remediationsFa = [
      w5ToW1 > 1.618
        ? 'موج ۵ کشیده است (بیش از ۱.۶۱۸ برابر موج ۱)؛ احتمال بازگشت تند پس از پایان موج ۵ و بررسی الگوی آنتی‌ترمینال توصیه می‌شود.'
        : 'موج ۳ نقش میانی معتبر دارد؛ همپوشانی موج ۴ با موج ۱ و ساختار داخلی ۵موجی موج ۳ را کنترل کنید.'
    ];
  }

  return {
    passed: w3Eval.passed,
    status,
    score,
    direction,
    lengths: {
      wave1: cleanFloat(c1, 2),
      wave3: cleanFloat(c3, 2),
      wave5: cleanFloat(c5, 2)
    },
    ratios: { w3ToW1, w3ToW5, w5ToW1 },
    isWave3Longest,
    isWave3Shortest: w3Eval.isWave3Shortest,
    isEqualBoundary: w3Eval.isEqualBoundary,
    shortfallPct: w3Eval.shortfallPct,
    deviationPct: w3Eval.deviationPct,
    minRequiredWave3Length: minReqLen,
    minRequiredWave3EndPrice,
    recommendedTargetWave3EndPrice,
    summaryFa,
    remediationsFa
  };
}


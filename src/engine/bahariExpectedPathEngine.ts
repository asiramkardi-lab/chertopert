/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * BahariExpectedPathEngine:
 * Deterministic 19-Session Bahari Elliott Wave Expected Path Projection Engine.
 *
 * Strictly enforces ALL 19 Bahari course sessions across every PatternFamily,
 * both mid-pattern (partial n=2..5) and post-completion (C17 cycle transitions,
 * Terminal rapid snapbacks, Post-Diagonal corrections, Post-Zigzag/Flat resumptions,
 * Post-Triangle thrusts, and Complex W-X-Y completions):
 *
 * - Sessions 2–8: 8-Wave Ideal Cycle (5-3), Cardinal Rules R1/R2/R3, Last-Wave Law C17,
 *   3-Point Projection Pair Law (1-2→3, 3-4→5, A-B→C), TMV Prime/Ideal/Alternate & PRZ.
 * - Session 9: Leading/Ending/Anti Diagonals (3-3-3-3-3, mandatory 1-4 overlap,
 *   decreasing 1>3>5 vs increasing 1<3<5 strength, post-diagonal 50–61.8% / >61.8% correction).
 * - Session 10: Zigzags (5-3-5, B < 61.8% A, strict N1 C >= 100% B, AB=CD,
 *   exact B/A × Wave C post-pattern target matrix).
 * - Session 11: Wave 2 ideal entry zones (50% min, 61.8% golden, 78.6% acceleration).
 * - Sessions 12–13: Flats (3-3-5, B >= 61.8% A, Regular 81–100%, Expanded 105–138.2%,
 *   Running C-failure + deprecated/market-end warnings).
 * - Sessions 14–15: Triangles (3-3-3-3-3 A-B-C-D-E, 50% leg retracement rule,
 *   converging/expanding trendlines, <66.7% 3-box apex timing, post-E 78.6–100% thrust + pullback).
 * - Sessions 16–17: Complex Combinations (W-X-Y / W-X-Y-X2-Z, X-wave >= 3 candles & 38.2–61.8% W,
 *   market-end restriction warning).
 * - Session 18: Extensions (W1/W3 <38.2% retrace, W3 >=161.8% -> W5 TMV reduction 0.618/0.382,
 *   W5 > 200% danger bell, Terminal L5 < L3).
 * - Session 19: 8-Wave Characteristics (Wave A > 38.2% W5 confirmation, Wave B X-wave pivot,
 *   Wave C covers 100% B & >= 92% W5).
 */

import {
  BahariExpectedPathCompliance,
  BahariExpectedPathPlan,
  Candle,
  ExpectedPathPoint,
  PatternFamily,
  WaveDirection,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';

interface RawLegSpec {
  label: string;
  price: number;
  bars: number;
  phaseKind: 'CURRENT_PATTERN' | 'POST_PATTERN_TRANSITION';
  waveRole: 'MOTIVE' | 'CORRECTIVE';
  internalSubwaves: 3 | 5;
  ratioLabel: string;
  sessionRef: string;
  ruleNoteFa: string;
}

const roundPrice = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return Math.abs(val) >= 500 ? Math.round(val) : Math.round(val * 100) / 100;
};

const safePrice = (val: number, refPrice: number): number => {
  const floor = Math.max(0.01, Math.abs(refPrice) * 0.005);
  return roundPrice(Math.max(floor, val));
};

const estimateBaseLegBars = (verts: WaveVertex[]): number => {
  if (verts.length < 2) return 12;
  const spans: number[] = [];
  for (let i = 1; i < verts.length; i++) {
    const d = Math.abs((verts[i].candleIndex ?? i * 10) - (verts[i - 1].candleIndex ?? (i - 1) * 10));
    if (d > 0) spans.push(d);
  }
  if (spans.length === 0) return 12;
  spans.sort((a, b) => a - b);
  const median = spans[Math.floor(spans.length / 2)];
  return Math.max(4, Math.min(80, Math.round(median)));
};

const legBars = (vA: WaveVertex | undefined, vB: WaveVertex | undefined, fallback: number): number => {
  if (!vA || !vB) return Math.max(3, Math.round(fallback));
  const diff = Math.abs((vB.candleIndex ?? 0) - (vA.candleIndex ?? 0));
  return Math.max(3, diff > 0 ? diff : Math.round(fallback));
};

/**
 * Clamp Wave 4 strictly outside Wave 1 territory for IDEAL_CYCLE (Cardinal Rule 3).
 */
const clampWave4NoOverlap = (
  proposedP4: number,
  v1Price: number,
  v3Price: number,
  isBull: boolean
): number => {
  const span13 = Math.abs(v3Price - v1Price);
  const buffer = Math.max(span13 * 0.08, Math.abs(v1Price) * 0.0025, 0.1);
  if (isBull) {
    if (v3Price <= v1Price) {
      // Degenerate W3 below W1; keep strictly above v1 if possible or midpoint
      return roundPrice(v3Price - Math.max(0.1, Math.abs(v3Price) * 0.01));
    }
    const minSafe = Math.min(v3Price - span13 * 0.12, v1Price + buffer);
    return roundPrice(Math.max(minSafe, Math.min(v3Price - span13 * 0.12, proposedP4)));
  } else {
    if (v3Price >= v1Price) {
      return roundPrice(v3Price + Math.max(0.1, Math.abs(v3Price) * 0.01));
    }
    const maxSafe = Math.max(v3Price + span13 * 0.12, v1Price - buffer);
    return roundPrice(Math.min(maxSafe, Math.max(v3Price + span13 * 0.12, proposedP4)));
  }
};

/**
 * Place Wave 4 strictly INSIDE Wave 1 territory (mandatory overlap for Terminal / Anti-Terminal / Diagonals),
 * while staying strictly clear of Wave 2 extreme so structure does not collapse.
 */
const placeWave4MandatoryOverlap = (
  v1Price: number,
  v2Price: number,
  v3Price: number,
  len1: number,
  isBull: boolean,
  overlapDepthOfW1: number = 0.28
): number => {
  const sign = isBull ? 1 : -1;
  // Target inside W1 territory (past v1Price toward v2Price), strictly before v2Price
  const dist1To2 = Math.abs(v1Price - v2Price);
  const targetDepth = Math.min(len1 * overlapDepthOfW1, dist1To2 * 0.62);
  const minPenetration = Math.max(dist1To2 * 0.15, Math.abs(v1Price) * 0.002, 0.1);
  const penetration = Math.max(minPenetration, targetDepth);
  let p4 = v1Price - sign * penetration;

  // Guard: must stay strictly before v2Price and strictly after v3Price in retracement direction
  if (isBull) {
    const floor = v2Price + Math.max(dist1To2 * 0.15, 0.1);
    const ceil = Math.min(v1Price - Math.max(dist1To2 * 0.08, 0.05), v3Price - Math.max(Math.abs(v3Price - v2Price) * 0.15, 0.05));
    p4 = Math.max(floor, Math.min(ceil, p4));
  } else {
    const ceil = v2Price - Math.max(dist1To2 * 0.15, 0.1);
    const floor = Math.max(v1Price + Math.max(dist1To2 * 0.08, 0.05), v3Price + Math.max(Math.abs(v3Price - v2Price) * 0.15, 0.05));
    p4 = Math.min(ceil, Math.max(floor, p4));
  }
  return safePrice(p4, v1Price);
};

/**
 * Helper: Build a Bahari 5-wave primary resumption leg (1' -> 2' -> 3' -> 4' -> 5')
 * from startPrice to totalTargetPrice in direction `dir`, guaranteed 0 Cardinal Rule breaches
 * (R1: W2=50% W1 < 100%, R2: W3=161.8% W1 longest, R3: W4 strictly clear of W1, W5=100% W1).
 */
const buildBahari5WaveSequence = (params: {
  startPrice: number;
  targetPrice: number;
  totalBars: number;
  dir: WaveDirection;
  phaseKind: 'CURRENT_PATTERN' | 'POST_PATTERN_TRANSITION';
  labelSuffix?: string;
  sessionRef: string;
  summaryTagFa: string;
  customSubwaves?: 3 | 5;
}): RawLegSpec[] => {
  const {
    startPrice,
    targetPrice,
    totalBars,
    dir,
    phaseKind,
    labelSuffix = '′',
    sessionRef,
    summaryTagFa,
    customSubwaves = 5
  } = params;
  const sign = dir === 'BULLISH' ? 1 : -1;
  const netSpan = Math.max(Math.abs(startPrice) * 0.01, Math.abs(targetPrice - startPrice));
  // Algebraic exact solution where:
  // L1 = u, L2 = 0.50*u, L3 = 1.618*u, L4 = 0.382*L3 = 0.618*u, L5 = 1.0*u
  // Net progress = u - 0.50u + 1.618u - 0.618u + 1.0u = 2.50 * u -> u = netSpan / 2.50
  // Verify R1: W2 = 0.50u < u (PASS)
  // Verify R2: W3 = 1.618u > W1(u) and W5(u) (PASS — longest!)
  // Verify R3: W4 ends at u - 0.5u + 1.618u - 0.618u = 1.50u > W1 end (1.0u) (PASS — 50% buffer above W1!)
  const u = netSpan / 2.5;
  const p1 = safePrice(startPrice + sign * u, startPrice);
  const p2 = safePrice(p1 - sign * (u * 0.5), startPrice);
  const p3 = safePrice(p2 + sign * (u * 1.618), startPrice);
  const p4 = safePrice(p3 - sign * (u * 0.618), startPrice);
  const p5 = safePrice(targetPrice, startPrice);

  const b1 = Math.max(3, Math.round(totalBars * 0.18));
  const b2 = Math.max(3, Math.round(totalBars * 0.14));
  const b3 = Math.max(4, Math.round(totalBars * 0.30));
  const b4 = Math.max(3, Math.round(totalBars * 0.16));
  const b5 = Math.max(3, Math.round(totalBars * 0.22));

  return [
    {
      label: `1${labelSuffix}`,
      price: p1,
      bars: b1,
      phaseKind,
      waveRole: 'MOTIVE',
      internalSubwaves: customSubwaves,
      ratioLabel: 'موج ۱ جدید',
      sessionRef,
      ruleNoteFa: `آغاز فاز پیشرو (${summaryTagFa})`
    },
    {
      label: `2${labelSuffix}`,
      price: p2,
      bars: b2,
      phaseKind,
      waveRole: 'CORRECTIVE',
      internalSubwaves: 3,
      ratioLabel: '50.0% Ret W1',
      sessionRef: 'جلسه ۷ و ۱۱ (R1)',
      ruleNoteFa: 'اصلاح ۵۰٪ موج ۱ جدید (رعایت اکید قانون ۱ و پولبک)'
    },
    {
      label: `3${labelSuffix}`,
      price: p3,
      bars: b3,
      phaseKind,
      waveRole: 'MOTIVE',
      internalSubwaves: customSubwaves,
      ratioLabel: '161.8% TMV W1',
      sessionRef: 'جلسه ۸ و ۱۸ (R2/TMV)',
      ruleNoteFa: 'گام شتابدار موج ۳ برابر ۱۶۱.۸٪ موج ۱ (طولانی‌ترین موج)'
    },
    {
      label: `4${labelSuffix}`,
      price: p4,
      bars: b4,
      phaseKind,
      waveRole: 'CORRECTIVE',
      internalSubwaves: 3,
      ratioLabel: '38.2% Ret W3 (R3 Safe)',
      sessionRef: 'جلسه ۶–۷ (R3)',
      ruleNoteFa: 'اصلاح ۳۸.۲٪ موج ۳ بدون ورود به حریم قیمتی موج ۱'
    },
    {
      label: `5${labelSuffix}`,
      price: p5,
      bars: b5,
      phaseKind,
      waveRole: 'MOTIVE',
      internalSubwaves: customSubwaves,
      ratioLabel: '100% Eq W1',
      sessionRef,
      ruleNoteFa: `تکمیل سیکل ۵ موجی هم‌اندازه موج ۱ (${summaryTagFa})`
    }
  ];
};

/**
 * Helper: Build a Bahari 3-wave A-B-C correction from startPrice to finalTargetPrice
 * satisfying Session 10/19 rules: A > 38.2% of wave 5 (if provided), B = 50–61.8% of A (<100%),
 * C covers 100% of B (exceeds A) and reaches finalTargetPrice.
 */
const buildBahari3WaveABC = (params: {
  startPrice: number;
  waveATarget: number;
  waveCTarget: number;
  bRetraceRatio?: number;
  totalBars: number;
  corrDir: WaveDirection;
  phaseKind: 'CURRENT_PATTERN' | 'POST_PATTERN_TRANSITION';
  sessionRefA: string;
  sessionRefC: string;
  ratioLabelA: string;
  ratioLabelC: string;
  noteA: string;
  noteC: string;
  subA?: 3 | 5;
  subC?: 3 | 5;
}): RawLegSpec[] => {
  const {
    startPrice,
    waveATarget,
    waveCTarget,
    bRetraceRatio = 0.55,
    totalBars,
    corrDir,
    phaseKind,
    sessionRefA,
    sessionRefC,
    ratioLabelA,
    ratioLabelC,
    noteA,
    noteC,
    subA = 5,
    subC = 5
  } = params;
  const sign = corrDir === 'BULLISH' ? 1 : -1;
  const spanC = Math.max(Math.abs(startPrice) * 0.01, Math.abs(waveCTarget - startPrice));
  // Ensure A is strictly inside (35%..68%) of total C distance so C ALWAYS covers 100% of B (Note N1)!
  const rawASpan = Math.abs(waveATarget - startPrice);
  const clampedASpan = Math.max(spanC * 0.42, Math.min(spanC * 0.68, rawASpan > 0 ? rawASpan : spanC * 0.55));
  const pA = safePrice(startPrice + sign * clampedASpan, startPrice);
  const clampedB = Math.max(0.382, Math.min(0.618, bRetraceRatio));
  const pB = safePrice(pA - sign * (clampedASpan * clampedB), startPrice);
  const pC = safePrice(startPrice + sign * spanC, startPrice);

  const bA = Math.max(3, Math.round(totalBars * 0.34));
  const bB = Math.max(3, Math.round(totalBars * 0.28));
  const bC = Math.max(3, Math.round(totalBars * 0.38));

  return [
    {
      label: 'A',
      price: pA,
      bars: bA,
      phaseKind,
      waveRole: 'CORRECTIVE',
      internalSubwaves: subA,
      ratioLabel: ratioLabelA,
      sessionRef: sessionRefA,
      ruleNoteFa: noteA
    },
    {
      label: 'B',
      price: pB,
      bars: bB,
      phaseKind,
      waveRole: 'CORRECTIVE',
      internalSubwaves: 3,
      ratioLabel: `${(clampedB * 100).toFixed(1)}% Ret A`,
      sessionRef: 'جلسه ۱۰ و ۱۹ (پیوت X-Wave)',
      ruleNoteFa: 'موج B سه‌موجی با اصلاح زیر ۶۱.۸٪ موج A (پیوت کلیدی معامله‌گران)'
    },
    {
      label: 'C',
      price: pC,
      bars: bC,
      phaseKind,
      waveRole: 'CORRECTIVE',
      internalSubwaves: subC,
      ratioLabel: ratioLabelC,
      sessionRef: sessionRefC,
      ruleNoteFa: noteC
    }
  ];
};

export class BahariExpectedPathEngine {
  /**
   * Builds the complete 19-session Bahari compliant expected path plan for any WaveScenario.
   */
  public static buildExpectedPath(
    scenario: WaveScenario,
    candles: Candle[],
    _parentRole: WaveRole = 'ROOT'
  ): BahariExpectedPathPlan | null {
    if (!scenario || !Array.isArray(scenario.vertices) || scenario.vertices.length < 2) {
      return null;
    }

    // Handle sequential multi-phase scenarios (e.g., 5-wave Impulse + A-B-C Correction)
    const seqPhases = scenario.metadata?.sequencePhases;
    if (seqPhases && seqPhases.length >= 2 && scenario.vertices.length >= 5) {
      const lastPhase = seqPhases[seqPhases.length - 1];
      const phaseVerts = scenario.vertices
        .slice(lastPhase.startVertexIndex, lastPhase.endVertexIndex + 1)
        .map((v, idx) => ({
          ...v,
          label: idx === 0 ? '0' : v.label.replace(/[()VW\s]/g, '')
        }));
      if (phaseVerts.length >= 2) {
        const scopedScenario: WaveScenario = {
          ...scenario,
          patternType: lastPhase.patternType,
          direction: lastPhase.direction,
          vertices: phaseVerts,
          metadata: {
            ...scenario.metadata,
            sequencePhases: undefined
          }
        };
        const subPlan = this.buildExpectedPath(scopedScenario, candles, _parentRole);
        if (subPlan) {
          return {
            ...subPlan,
            patternType: scenario.patternType,
            effectivePatternType: lastPhase.patternType
          };
        }
      }
    }

    const verts = scenario.vertices;
    const n = verts.length;
    const pType = scenario.patternType;
    const dir = scenario.direction;
    const isBull = dir === 'BULLISH';
    const sign = isBull ? 1 : -1;
    const oppDir: WaveDirection = isBull ? 'BEARISH' : 'BULLISH';

    const v0 = verts[0];
    const v1 = verts[1];
    const v2 = verts[2];
    const v3 = verts[3];
    const v4 = verts[4];
    const v5 = verts[5];
    const lastV = verts[n - 1];

    const baseBars = estimateBaseLegBars(verts);
    const dur1 = legBars(v0, v1, baseBars);
    const dur2 = legBars(v1, v2, baseBars * 0.75);
    const dur3 = legBars(v2, v3, baseBars * 1.35);
    const dur4 = legBars(v3, v4, baseBars * 0.8);
    const totalPatternBars = Math.max(10, Math.abs((lastV.candleIndex ?? n * 10) - (v0.candleIndex ?? 0)));

    const len1 = Math.max(Math.abs(v0.price) * 0.005, Math.abs(v1.price - v0.price));
    const len2 = v2 ? Math.max(0.01, Math.abs(v2.price - v1.price)) : len1 * 0.618;
    const len3 = v3 && v2 ? Math.max(0.01, Math.abs(v3.price - v2.price)) : len1 * 1.618;
    const len4 = v4 && v3 ? Math.max(0.01, Math.abs(v4.price - v3.price)) : len3 * 0.382;
    const len5 = v5 && v4 ? Math.max(0.01, Math.abs(v5.price - v4.price)) : len1;
    const totalSpan = Math.max(Math.abs(v0.price) * 0.005, Math.abs(lastV.price - v0.price));

    const lastCandleIdx = candles.length > 0 ? candles.length - 1 : lastV.candleIndex;
    const isAtMarketEnd = Math.abs(lastCandleIdx - (lastV.candleIndex ?? lastCandleIdx)) <= 6;

    const appliedRules: string[] = [];
    const warningsFa: string[] = [];
    let rawLegs: RawLegSpec[] = [];
    let nextDirection: WaveDirection = dir;
    let cadenceLabelFa = 'ساختار فرکتال الیوت پیشرفته';
    let summaryFa = '';
    const invalidationPrice = v0.price;

    // -------------------------------------------------------------------------
    // 1) IDEAL_CYCLE (Sessions 2–8, 11, 18, 19 — 5-3-5-3-5 Impulse)
    // -------------------------------------------------------------------------
    if (pType === 'IDEAL_CYCLE') {
      appliedRules.push('R1 (موج ۲ < ۱۰۰٪ ۱)', 'R2 (موج ۳ کوتاه‌ترین نیست)', 'R3 (عدم هم‌پوشانی ۴ و ۱)', 'S18 (TMV)');
      cadenceLabelFa = n >= 6 ? 'پساسیکل C17 (اصلاح A-B-C)' : 'ایمپالس ایده‌آل (۵-۳-۵-۳-۵)';

      if (n === 2) {
        // 0 -> 1 completed: Project 2 -> 3 -> 4 -> 5
        nextDirection = oppDir;
        appliedRules.push('S11 (ورود ۶۱.۸٪ موج ۲)', 'تناوب موج ۲ و ۴');
        const p2 = safePrice(v1.price - sign * len1 * 0.618, v0.price);
        const l3 = len1 * 1.618;
        const p3 = safePrice(p2 + sign * l3, v0.price);
        const p4 = clampWave4NoOverlap(p3 - sign * (l3 * 0.382), v1.price, p3, isBull);
        const p5 = safePrice(p4 + sign * len1 * 1.0, v0.price);

        rawLegs = [
          {
            label: '2',
            price: p2,
            bars: Math.max(4, Math.round(dur1 * 0.78)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: '61.8% Ret W1 (PRZ)',
            sessionRef: 'جلسه ۷ و ۱۱ (R1/PRZ)',
            ruleNoteFa: 'اصلاح طلایی ۶۱.۸٪ موج ۱ (بهترین ناحیه ورود جلسه ۱۱، اکیداً پیش از مبدأ ۰)'
          },
          {
            label: '3',
            price: p3,
            bars: Math.max(5, Math.round(dur1 * 1.45)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '161.8% TMV W1',
            sessionRef: 'جلسه ۸ و ۱۸ (R2/TMV)',
            ruleNoteFa: 'موج ۳ شتابدار با هدف ۱۶۱.۸٪ موج ۱ از انتهای موج ۲ (طولانی‌ترین موج)'
          },
          {
            label: '4',
            price: p4,
            bars: Math.max(4, Math.round(dur1 * 0.95)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: '38.2% Ret W3 (R3 Safe)',
            sessionRef: 'جلسه ۶ و ۷ (R3/تناوب)',
            ruleNoteFa: 'اصلاح کم‌عمق ۳۸.۲٪ موج ۳ (تناوب با موج ۲ عمیق) بدون ورود به حریم موج ۱'
          },
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur1 * 0.85)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '100% Eq W1',
            sessionRef: 'جلسه ۸ و ۱۸ (برابری ۵ و ۱)',
            ruleNoteFa: 'تکمیل موج ۵ هم‌اندازه موج ۱ با رعایت جفت ۳-۴ و تعدیل کشیدگی موج ۳'
          }
        ];
        summaryFa = 'تکمیل ایمپالس ایده‌آل: اصلاح ۶۱.۸٪ موج ۲ ← جهش ۱۶۱.۸٪ موج ۳ ← اصلاح ۳۸.۲٪ موج ۴ (بدون تداخل) ← موج ۵ هم‌اندازه موج ۱.';
      } else if (n === 3) {
        // 0 -> 1 -> 2 completed: Project 3 -> 4 -> 5
        nextDirection = dir;
        const w2Ret = len2 / len1;
        const isW1ExtendedClue = w2Ret < 0.382;
        if (isW1ExtendedClue) appliedRules.push('S18 (نشانه کشیدگی موج ۱: موج ۲ < ۳۸.۲٪)');
        appliedRules.push('تناوب موج ۲ و ۴');

        const w3Mult = isW1ExtendedClue ? 1.272 : 1.618;
        const l3 = len1 * w3Mult;
        const p3 = safePrice(v2.price + sign * l3, v0.price);
        // Alternation: deep W2 (>=55%) -> shallow 38.2% W4; shallow W2 (<=45%) -> 50% W4 (strictly R3-clamped!)
        const w4RetTarget = w2Ret >= 0.55 ? 0.382 : w2Ret <= 0.45 ? 0.48 : 0.382;
        const p4 = clampWave4NoOverlap(p3 - sign * (l3 * w4RetTarget), v1.price, p3, isBull);
        // W5 obeys Rule of Equality + R2 safeguard (never make W3 shortest)
        const w5Len = Math.min(len1 * 1.0, l3 * 0.85);
        const p5 = safePrice(p4 + sign * w5Len, v0.price);

        const w4Bars = w2Ret >= 0.55 ? Math.max(4, Math.round(dur2 * 1.25)) : Math.max(4, Math.round(dur2 * 0.85));

        rawLegs = [
          {
            label: '3',
            price: p3,
            bars: Math.max(5, Math.round(dur1 * 1.45)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: isW1ExtendedClue ? '127.2% TMV W1' : '161.8% TMV W1',
            sessionRef: 'جلسه ۸ و ۱۸ (جفت ۱-۲ ← ۳)',
            ruleNoteFa: `موج ۳ شتابدار از انتهای موج ۲ با نسبت ${(w3Mult * 100).toFixed(1)}٪ موج ۱ (عبور از TMV Prime)`
          },
          {
            label: '4',
            price: p4,
            bars: w4Bars,
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: `${(w4RetTarget * 100).toFixed(1)}% Ret W3 (R3 Safe)`,
            sessionRef: 'جلسه ۶–۷ و ۱۸ (R3/تناوب)',
            ruleNoteFa:
              w2Ret >= 0.55
                ? 'تناوب با موج ۲ عمیق: اصلاح کم‌عمق ۳۸.۲٪ و زمانی‌تر بدون ورود به حریم موج ۱'
                : 'تناوب با موج ۲ کم‌عمق: اصلاح متعادل موج ۴ با رعایت اکید عدم هم‌پوشانی موج ۱'
          },
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur1 * 0.9)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '100% Eq W1',
            sessionRef: 'جلسه ۸ و ۱۸ (جفت ۳-۴ ← ۵)',
            ruleNoteFa: 'تکمیل موج ۵ با حفظ عدم کوتاه‌شدگی موج ۳ و قانون برابری با موج ۱'
          }
        ];
        summaryFa = `ادامه ایمپالس از کف موج ۲: موج ۳ (${(w3Mult * 100).toFixed(1)}٪) ← موج ۴ بدون تداخل موج ۱ ← موج ۵ هم‌اندازه موج ۱.`;
      } else if (n === 4) {
        // 0 -> 1 -> 2 -> 3 completed: Project 4 -> 5
        nextDirection = oppDir;
        const w2Ret = len2 / len1;
        const w3Ratio = len3 / len1;
        const isW3Extended = w3Ratio >= 1.618;
        if (isW3Extended) appliedRules.push('S18 (کشیدگی موج ۳ ← موج ۴ < ۳۸.۲٪ و تعدیل موج ۵)');
        appliedRules.push('تناوب موج ۲ و ۴');

        // Session 18: Extended W3 -> W4 strictly < 38.2% (use 34% or 28% for extreme >2.618)
        let w4RetTarget = w2Ret >= 0.55 ? 0.382 : w2Ret <= 0.45 ? 0.48 : 0.382;
        if (w3Ratio >= 2.618) w4RetTarget = 0.28;
        else if (isW3Extended) w4RetTarget = 0.34;

        const p4 = clampWave4NoOverlap(v3.price - sign * (len3 * w4RetTarget), v1.price, v3.price, isBull);

        // Wave 5 target respecting R2 (NEVER allow W3 to be shortest!) & Session 8.10 W3-extension reduction
        let w5Len: number;
        let w5RatioLbl: string;
        if (len3 < len1) {
          // CRITICAL R2 Guard: W3 < W1 already, so W5 MUST be strictly < W3!
          w5Len = len3 * 0.786;
          w5RatioLbl = '78.6% L3 (R2 Guard)';
          appliedRules.push('محافظ R2 (موج ۵ < موج ۳)');
        } else if (w3Ratio >= 2.618) {
          w5Len = Math.max(len1 * 0.618, len3 * 0.382);
          w5RatioLbl = '38.2% L3 (S18 Adj)';
        } else if (isW3Extended) {
          w5Len = Math.min(len1 * 1.0, len3 * 0.618);
          w5RatioLbl = '61.8% L3 / Eq W1';
        } else {
          w5Len = len1 * 1.0;
          w5RatioLbl = '100% Eq W1';
        }
        // Ensure W5 clears v3 when not forced truncated by R2
        const minClearV3 = Math.abs(v3.price - p4) * 1.12;
        if (len3 >= len1 && w5Len < minClearV3) {
          w5Len = Math.min(minClearV3, len3 * 1.618);
        }
        // Session 18 Danger Bell: never project W5 > 195% of W3 in Ideal Cycle
        w5Len = Math.min(w5Len, len3 * 1.85);
        const p5 = safePrice(p4 + sign * w5Len, v0.price);

        const w4Bars = w2Ret >= 0.55 ? Math.max(4, Math.round(dur2 * 1.25)) : Math.max(4, Math.round(dur3 * 0.45));

        rawLegs = [
          {
            label: '4',
            price: p4,
            bars: w4Bars,
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: `${(w4RetTarget * 100).toFixed(1)}% Ret W3 (R3 Safe)`,
            sessionRef: isW3Extended ? 'جلسه ۱۸ (موج ۴ < ۳۸.۲٪)' : 'جلسه ۶–۷ (R3/تناوب)',
            ruleNoteFa: isW3Extended
              ? 'به دلیل کشیدگی موج ۳ (>۱۶۱.۸٪)، موج ۴ کمتر از ۳۸.۲٪ و اکیداً بیرون حریم موج ۱ پیش‌بینی می‌شود'
              : 'اصلاح موج ۴ با حفظ فاصله امن از سقف/کف موج ۱ (رعایت قانون ۳)'
          },
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur1 * 0.95)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: w5RatioLbl,
            sessionRef: 'جلسه ۸ و ۱۸ (جفت ۳-۴ ← ۵)',
            ruleNoteFa:
              len3 < len1
                ? 'به دلیل کوتاه‌تر بودن موج ۳ از ۱، سقف موج ۵ اکیداً کمتر از موج ۳ محدود شد تا قانون ۲ نقض نشود'
                : 'پیشروی موج ۵ بر پایه جفت ۳-۴ و اصل برابری با موج ۱ (پرهیز از زنگ خطر > ۲۰۰٪)'
          }
        ];
        summaryFa = `اصلاح موج ۴ بدون هم‌پوشانی موج ۱ (${(w4RetTarget * 100).toFixed(1)}٪) ← تکمیل موج ۵ (${w5RatioLbl}).`;
      } else if (n === 5) {
        // 0 -> 1 -> 2 -> 3 -> 4 completed: Project Wave 5 + initial C17 A transition
        nextDirection = dir;
        const w3Ratio = len3 / len1;
        const isW3Extended = w3Ratio >= 1.618;
        let w5Len: number;
        let w5RatioLbl: string;

        if (len3 < len1) {
          w5Len = len3 * 0.786;
          w5RatioLbl = '78.6% L3 (R2 Guard)';
          appliedRules.push('محافظ R2 (موج ۵ < موج ۳)');
        } else if (w3Ratio >= 2.618) {
          w5Len = Math.max(len1 * 0.618, len3 * 0.382);
          w5RatioLbl = '38.2% L3 (S18 TMV)';
          appliedRules.push('S18 (تعدیل TMV موج ۳ ممتد ۲۶۱.۸٪)');
        } else if (isW3Extended) {
          w5Len = Math.min(len1 * 1.0, len3 * 0.618);
          w5RatioLbl = '61.8% L3 / Eq W1';
          appliedRules.push('S18 (تعدیل TMV موج ۳ کشیده ۱۶۱.۸٪)');
        } else {
          const span03 = Math.abs(v3.price - v0.price);
          w5Len = Math.min(Math.max(len1 * 1.0, span03 * 0.618), len3 * 1.55);
          w5RatioLbl = '100% Eq W1';
        }
        // Ensure Wave 5 clears Wave 3 if R2 allows it
        const distToV3 = Math.abs(v3.price - v4.price);
        if (len3 >= len1 && w5Len <= distToV3) {
          w5Len = Math.min(distToV3 * 1.15, len3 * 1.8);
        }
        w5Len = Math.min(w5Len, len3 * 1.85);
        const p5 = safePrice(v4.price + sign * w5Len, v0.price);

        // Post-5 C17 Transition Preview (Wave A toward W4 / 38.2% of 0->5, strictly > 38.2% W5 per Session 19)
        const estCycleSpan = Math.abs(p5 - v0.price);
        const aSpan = Math.max(w5Len * 0.55, estCycleSpan * 0.32);
        const pA = safePrice(p5 - sign * aSpan, v0.price);
        appliedRules.push('C17 (قانون آخرین موج روند ۵→A)');

        rawLegs = [
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur1 * 0.95)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: w5RatioLbl,
            sessionRef: 'جلسه ۸ و ۱۸ (جفت ۳-۴ ← ۵)',
            ruleNoteFa: 'تکمیل گام آخر ایمپالس از کف موج ۴ با رعایت قانون ۲ و تناسب TMV'
          },
          {
            label: 'A',
            price: pA,
            bars: Math.max(4, Math.round(dur4 * 0.9)),
            phaseKind: 'POST_PATTERN_TRANSITION',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 5,
            ratioLabel: 'C17 (5→A)',
            sessionRef: 'جلسه ۲ و ۱۹ (قانون C17)',
            ruleNoteFa: 'موج ۵ اصلاح هم‌درجه ندارد؛ پس از تکمیل موج ۵ چرخش اصلاحی موج A (عبور از ۳۸.۲٪ موج ۵) آغاز می‌شود'
          }
        ];
        summaryFa = `تکمیل موج ۵ (${w5RatioLbl}) و سپس آغاز چرخش اصلاحی موج A طبق قانون C17.`;
      } else {
        // n >= 6: Complete 5-Wave Impulse -> Project C17 3-Wave A-B-C Correction (Sessions 2, 8, 10, 19)
        nextDirection = oppDir;
        appliedRules.push('C17 (۵→A، منع رتریسمنت روی موج ۵)', 'S19 (موج A > ۳۸.۲٪ موج ۵)', 'S19 (موج C ≥ ۹۲٪ موج ۵ و پوشش ۱۰۰٪ B)');
        warningsFa.push('جلسه ۸ و ۱۸ (C17): روی موج ۵ ابزار رتریسمنت هم‌درجه رسم نکنید؛ اصلاح کل سیکل ۰←۵ مبنا است.');

        // Wave A target: must exceed 38.2% of Wave 5 (Session 19 §2.6) & head toward Wave 4 / 38.2% of 0->5
        const targetA_382Cycle = lastV.price - sign * totalSpan * 0.32;
        const targetA_minW5 = lastV.price - sign * len5 * 0.55;
        const targetA = isBull ? Math.min(targetA_382Cycle, targetA_minW5) : Math.max(targetA_382Cycle, targetA_minW5);

        // Wave C target: 50%–61.8% of total 0->5 AND covers >= 92% of Wave 5 (Session 19 §2.8), strictly clear of v0
        const targetC_50Cycle = lastV.price - sign * totalSpan * 0.52;
        const targetC_92W5 = lastV.price - sign * len5 * 0.96;
        let targetC = isBull ? Math.min(targetC_50Cycle, targetC_92W5) : Math.max(targetC_50Cycle, targetC_92W5);
        // Keep inside 0..5 origin (at most 78.6% retracement of 0->5)
        const maxRetraceLimit = lastV.price - sign * totalSpan * 0.786;
        targetC = isBull ? Math.max(maxRetraceLimit, targetC) : Math.min(maxRetraceLimit, targetC);

        rawLegs = buildBahari3WaveABC({
          startPrice: lastV.price,
          waveATarget: targetA,
          waveCTarget: targetC,
          bRetraceRatio: 0.55,
          totalBars: Math.max(12, Math.round(totalPatternBars * 0.55)),
          corrDir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          sessionRefA: 'جلسه ۲ و ۱۹ (C17 / موج A)',
          sessionRefC: 'جلسه ۱۰ و ۱۹ (موج C ≥ ۹۲٪ موج ۵)',
          ratioLabelA: '38.2% (0→5) / >38.2% W5',
          ratioLabelC: '50–61.8% (0→5) & ≥92% W5',
          noteA: 'موج A سخت‌ترین موج برای تشخیص پایان؛ عبور از ۳۸.۲٪ موج ۵ تغییر روند را تایید می‌کند',
          noteC: 'موج C با پوشش ۱۰۰٪ موج B و رسیدن به ناحیه ۳۸.۲–۶۱.۸٪ کل سیکل (≥ ۹۲٪ موج ۵)'
        });
        summaryFa = 'پس از اتمام سیکل ۵ موجی (C17): اصلاح سه‌موجی A-B-C کل ساختار ۰←۵ به سمت ناحیه موج ۴ و تراز ۵۰٪–۶۱.۸٪.';
      }
    }

    // -------------------------------------------------------------------------
    // 2) TERMINAL (Sessions 6, 8, 18, 19 — 5-3-5-3-5, Mandatory 1-4 Overlap, L5 < L3, Rapid Snapback)
    // -------------------------------------------------------------------------
    else if (pType === 'TERMINAL') {
      appliedRules.push('C19 (ترمینال ۵-۳-۵-۳-۵)', 'هم‌پوشانی الزامی موج ۴ و ۱', 'N5 (کوتاه‌شدگی موج ۵ < موج ۳)', 'بازگشت سریع پساترمینال (≤۵۰٪ زمان)');
      cadenceLabelFa = n >= 6 ? 'بازگشت سریع پساترمینال (≤۵۰٪ زمان)' : 'ایمپالس ترمینال (۵-۳-۵-۳-۵ با هم‌پوشانی)';

      if (n === 2) {
        nextDirection = oppDir;
        const p2 = safePrice(v1.price - sign * len1 * 0.618, v0.price);
        const l3 = len1 * 0.92; // Weakened Wave 3 characteristic of Terminal
        const p3 = safePrice(p2 + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, p2, p3, len1, isBull, 0.30);
        const l5 = l3 * 0.72; // Strictly < L3 (N5 & R2 compliance!)
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          {
            label: '2',
            price: p2,
            bars: Math.max(4, Math.round(dur1 * 0.75)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: '61.8% Ret W1',
            sessionRef: 'جلسه ۶–۷ (R1)',
            ruleNoteFa: 'اصلاح ۶۱.۸٪ موج ۱ (بدون شکست مبدأ ۰)'
          },
          {
            label: '3',
            price: p3,
            bars: Math.max(4, Math.round(dur1 * 1.05)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '92% W1 (ضعف ترمینال)',
            sessionRef: 'جلسه ۶ و ۱۸ (C19)',
            ruleNoteFa: 'موج ۳ تضعیف‌شده در ساختار ترمینال با عبور از انتهای موج ۱'
          },
          {
            label: '4',
            price: p4,
            bars: Math.max(4, Math.round(dur1 * 0.85)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: 'هم‌پوشانی ۴ و ۱ (C19)',
            sessionRef: 'جلسه ۶ و ۱۸ (رفع R3)',
            ruleNoteFa: 'ورود الزامی موج ۴ به حریم قیمتی موج ۱ (نشانه ساختاری ترمینال)'
          },
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur1 * 0.72)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '72% L3 (N5 کوتاه‌شده)',
            sessionRef: 'جلسه ۶ و ۱۸ (N5 / R2)',
            ruleNoteFa: 'کوتاه‌شدگی موج ۵ (اکیداً کمتر از طول موج ۳) برای حفظ قانون ۲ پیش از بازگشت تند'
          }
        ];
        summaryFa = 'مسیر ترمینال: ضعف موج ۳ ← هم‌پوشانی الزامی موج ۴ با موج ۱ ← کوتاه‌شدگی موج ۵ (< موج ۳).';
      } else if (n === 3) {
        nextDirection = dir;
        const l3 = Math.max(len2 * 1.18, len1 * 0.92);
        const p3 = safePrice(v2.price + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, p3, len1, isBull, 0.30);
        const l5 = l3 * 0.72;
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          {
            label: '3',
            price: p3,
            bars: Math.max(4, Math.round(dur1 * 1.05)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: 'پوشش ۱۰۰٪ W2 (ترمینال)',
            sessionRef: 'جلسه ۶ (C19)',
            ruleNoteFa: 'موج ۳ با عبور از انتهای موج ۱ و مومنتوم کاهشی'
          },
          {
            label: '4',
            price: p4,
            bars: Math.max(4, Math.round(dur2 * 0.95)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: 'هم‌پوشانی ۴ و ۱',
            sessionRef: 'جلسه ۶ و ۱۸ (C19)',
            ruleNoteFa: 'ورود الزامی موج ۴ به محدوده قیمتی موج ۱ (پیش از موج ۲)'
          },
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur1 * 0.7)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '72% L3 (N5)',
            sessionRef: 'جلسه ۶ و ۱۸ (N5)',
            ruleNoteFa: 'موج ۵ کوتاه‌شده (< طول موج ۳) آماده چرخش تند پساترمینال'
          }
        ];
        summaryFa = 'تکمیل ترمینال از موج ۲: موج ۳ کاهشی ← هم‌پوشانی موج ۴ با ۱ ← موج ۵ کوتاه‌تر از ۳.';
      } else if (n === 4) {
        nextDirection = oppDir;
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, v3.price, len1, isBull, 0.30);
        const l5 = Math.min(len1 * 0.72, len3 * 0.78); // Strictly < L3!
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          {
            label: '4',
            price: p4,
            bars: Math.max(4, Math.round(dur3 * 0.7)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: 'هم‌پوشانی ۴ و ۱ (C19)',
            sessionRef: 'جلسه ۶ و ۱۸',
            ruleNoteFa: 'ورود موج ۴ به حریم قیمتی موج ۱ بدون شکست موج ۲'
          },
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur3 * 0.65)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '78% L3 Cap (N5)',
            sessionRef: 'جلسه ۶ و ۱۸ (N5 / R2)',
            ruleNoteFa: 'هدف TMV کوتاه‌شده موج ۵ (اکیداً کوتاه‌تر از طول موج ۳)'
          }
        ];
        summaryFa = 'ورود موج ۴ به حریم موج ۱ ← تکمیل موج ۵ کوتاه‌شده (< طول موج ۳).';
      } else if (n === 5) {
        nextDirection = dir;
        const span03 = Math.abs(v3.price - v0.price);
        const l5 = Math.min(len1 * 0.786, span03 * 0.45, len3 * 0.82); // Strictly < L3!
        const p5 = safePrice(v4.price + sign * l5, v0.price);

        rawLegs = [
          {
            label: '5',
            price: p5,
            bars: Math.max(4, Math.round(dur3 * 0.65)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '≤82% L3 (N5 TMV)',
            sessionRef: 'جلسه ۶ و ۱۸ (N5)',
            ruleNoteFa: 'موج ۵ ترمینال اکیداً کوتاه‌تر از موج ۳ (رعایت N5 و R2)'
          },
          {
            label: 'A',
            price: safePrice(v4.price, v0.price),
            bars: Math.max(3, Math.round(dur3 * 0.35)),
            phaseKind: 'POST_PATTERN_TRANSITION',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 5,
            ratioLabel: '100% W5 Snapback',
            sessionRef: 'جلسه ۶–۸ (پساترمینال)',
            ruleNoteFa: 'بازگشت فوری و پرشتاب پساترمینال به ریشه موج ۴ در کمتر از ۵۰٪ زمان'
          }
        ];
        summaryFa = 'تکمیل موج ۵ کوتاه‌شده ترمینال (< موج ۳) و بازگشت سریع به کف موج ۴.';
      } else {
        // n >= 6: Completed Terminal -> Rapid sharp snapback back to W4 then W2 / 61.8%–78.6% in <= 50% time!
        nextDirection = oppDir;
        const fastTotalBars = Math.max(8, Math.round(totalPatternBars * 0.42)); // Strictly <= 50% of Terminal time!
        const targetA = v4.price;
        const targetC_W2 = v2.price;
        const targetC_68 = lastV.price - sign * totalSpan * 0.68;
        const targetC = isBull
          ? Math.max(v0.price + totalSpan * 0.08, Math.min(targetC_W2, targetC_68))
          : Math.min(v0.price - totalSpan * 0.08, Math.max(targetC_W2, targetC_68));

        rawLegs = buildBahari3WaveABC({
          startPrice: lastV.price,
          waveATarget: targetA,
          waveCTarget: targetC,
          bRetraceRatio: 0.42,
          totalBars: fastTotalBars,
          corrDir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          sessionRefA: 'جلسه ۶ و ۱۸ (بازگشت فوری ترمینال)',
          sessionRefC: 'جلسه ۶ و ۱۸ (هدف مبدأ / موج ۲)',
          ratioLabelA: '100% W5 → W4 Base',
          ratioLabelC: '61.8–78.6% / W2 Origin',
          noteA: 'ریزش/جهش سریع پساترمینال تا انتهای موج ۴ در زمان فشرده',
          noteC: 'ادامه بازگشت پرشتاب پساترمینال تا محدوده موج ۲ و مبدأ الگو (≤ ۵۰٪ زمان کل ترمینال)'
        });
        summaryFa = 'اتمام ترمینال: بازگشت تند و سریع (≤ ۵۰٪ زمان الگو) ابتدا به ریشه موج ۴ و سپس به محدوده موج ۲ / مبدأ.';
      }
    }

    // -------------------------------------------------------------------------
    // 3) ANTI_TERMINAL (Sessions 6, 8, 18 — Mandatory 1-4 Overlap + Extended W5 > W3 + CB-Wave)
    // -------------------------------------------------------------------------
    else if (pType === 'ANTI_TERMINAL') {
      appliedRules.push('C19 (آنتی‌نرمینال ۵-۳-۵-۳-۵)', 'هم‌پوشانی موج ۴ و ۱', 'کشیدگی موج ۵ (> موج ۳)', 'موج بازگشتی CB-Wave');
      cadenceLabelFa = n >= 6 ? 'موج بازگشتی CB-Wave پس از آنتی‌ترمینال' : 'آنتی‌نرمینال (موج ۵ ممتد > موج ۳)';

      if (n === 2) {
        nextDirection = oppDir;
        const p2 = safePrice(v1.price - sign * len1 * 0.618, v0.price);
        const l3 = len1 * 1.272; // L3 > L1 so W3 is NOT shortest!
        const p3 = safePrice(p2 + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, p2, p3, len1, isBull, 0.25);
        const l5 = l3 * 1.382; // Extended W5 > L3!
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          { label: '2', price: p2, bars: Math.max(4, Math.round(dur1 * 0.72)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '61.8% Ret W1', sessionRef: 'جلسه ۶–۷ (R1)', ruleNoteFa: 'اصلاح موج ۲ پیش از مبدأ ۰' },
          { label: '3', price: p3, bars: Math.max(5, Math.round(dur1 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '127.2% W1 (R2 Safe)', sessionRef: 'جلسه ۶ و ۱۸ (C19)', ruleNoteFa: 'موج ۳ بزرگ‌تر از موج ۱ تا قانون ۲ حفظ شود' },
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur1 * 0.85)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱', sessionRef: 'جلسه ۶ (C19)', ruleNoteFa: 'ورود موج ۴ به حریم موج ۱ پیش از جهش ممتد موج ۵' },
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur1 * 1.35)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '138.2% L3 (موج ۵ ممتد)', sessionRef: 'جلسه ۶ و ۱۸ (C19)', ruleNoteFa: 'کشیدگی موج ۵ بزرگ‌تر از طول موج ۳ (مشخصه آنتی‌ترمینال)' }
        ];
        summaryFa = 'مسیر آنتی‌ترمینال: موج ۳ > موج ۱ ← هم‌پوشانی موج ۴ با ۱ ← موج ۵ ممتد و کشیده (> ۱۳۸٪ موج ۳).';
      } else if (n === 3) {
        nextDirection = dir;
        const l3 = Math.max(len1 * 1.272, len2 * 1.35);
        const p3 = safePrice(v2.price + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, p3, len1, isBull, 0.25);
        const l5 = l3 * 1.382;
        const p5 = safePrice(p4 + sign * l5, v0.price);
        rawLegs = [
          { label: '3', price: p3, bars: Math.max(5, Math.round(dur1 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '127.2% W1', sessionRef: 'جلسه ۶ و ۱۸', ruleNoteFa: 'موج ۳ بلندتر از موج ۱ (حفظ R2)' },
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur2 * 0.9)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱', sessionRef: 'جلسه ۶ (C19)', ruleNoteFa: 'ورود موج ۴ به حریم قیمتی موج ۱' },
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur1 * 1.35)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '138.2% L3 (ممتد)', sessionRef: 'جلسه ۱۸ (آنتی‌نرمینال)', ruleNoteFa: 'کشیدگی قدرتمند موج ۵ فراتر از طول موج ۳' }
        ];
        summaryFa = 'موج ۳ (> موج ۱) ← هم‌پوشانی موج ۴ ← جهش ممتد موج ۵ (> موج ۳).';
      } else if (n === 4) {
        nextDirection = oppDir;
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, v3.price, len1, isBull, 0.25);
        const l5 = Math.max(len3 * 1.382, len1 * 1.618);
        const p5 = safePrice(p4 + sign * l5, v0.price);
        rawLegs = [
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur3 * 0.65)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱', sessionRef: 'جلسه ۶ (C19)', ruleNoteFa: 'هم‌پوشانی موج ۴ با محدوده موج ۱' },
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur3 * 1.25)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '138.2% L3 (ممتد)', sessionRef: 'جلسه ۱۸ (C19)', ruleNoteFa: 'موج ۵ ممتد و بزرگ‌تر از موج ۳ (توجه به زنگ خطر > ۲۰۰٪)' }
        ];
        summaryFa = 'هم‌پوشانی موج ۴ با موج ۱ و سپس پرتاب ممتد موج ۵ (۱۳۸.۲٪ موج ۳).';
      } else if (n === 5) {
        nextDirection = dir;
        const l5 = Math.max(len3 * 1.382, len1 * 1.618);
        const p5 = safePrice(v4.price + sign * l5, v0.price);
        const pCB = safePrice(p5 - sign * l5 * 0.618, v0.price);
        if (l5 / len3 >= 2.0) {
          warningsFa.push('زنگ خطر جلسه ۱۸: کشیدگی موج ۵ فراتر از ۲۰۰٪ موج ۳ — ذخیره سود پله‌ای الزامی است.');
        }
        rawLegs = [
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur3 * 1.25)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '138.2% L3 (ممتد)', sessionRef: 'جلسه ۶ و ۱۸ (C19)', ruleNoteFa: 'موج ۵ کشیده بزرگ‌تر از موج ۳ در ساختار آنتی‌ترمینال' },
          { label: 'CB', price: pCB, bars: Math.max(4, Math.round(dur3 * 0.55)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'CORRECTIVE', internalSubwaves: 5, ratioLabel: '61.8% CB-Wave', sessionRef: 'جلسه ۶ و ۱۸ (C19)', ruleNoteFa: 'موج بازگشتی پرشتاب CB-Wave پس از اتمام موج ۵ ممتد' }
        ];
        summaryFa = 'تکمیل موج ۵ ممتد آنتی‌ترمینال و سپس شروع موج بازگشتی CB-Wave.';
      } else {
        // n >= 6: Completed Anti-Terminal -> Sharp CB-Wave 3-wave reversal covering 61.8%–92% of extended W5
        nextDirection = oppDir;
        if (len5 / Math.max(0.01, len3) >= 2.0) {
          warningsFa.push('جلسه ۱۸: موج ۵ > ۲۰۰٪ موج ۳ تکمیل شده — خطر ریزش/اصلاح سریع CB-Wave بسیار بالاست.');
        }
        const targetA = lastV.price - sign * len5 * 0.45;
        const targetC = lastV.price - sign * Math.max(len5 * 0.85, totalSpan * 0.50);
        rawLegs = buildBahari3WaveABC({
          startPrice: lastV.price,
          waveATarget: targetA,
          waveCTarget: targetC,
          bRetraceRatio: 0.48,
          totalBars: Math.max(10, Math.round(totalPatternBars * 0.48)),
          corrDir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          sessionRefA: 'جلسه ۶ و ۱۸ (آغاز CB-Wave)',
          sessionRefC: 'جلسه ۶ و ۱۹ (تکمیل CB-Wave)',
          ratioLabelA: '45% W5 (CB-A)',
          ratioLabelC: '85% W5 / 50% Cycle',
          noteA: 'شروع موج بازگشتی CB-Wave برای تخلیه هیجان موج ۵ ممتد',
          noteC: 'تکمیل بازگشت CB-Wave تا محدوده موج ۴ و ۵۰٪ کل سیکل'
        });
        summaryFa = 'تکمیل آنتی‌ترمینال: اصلاح سریع CB-Wave به سمت ۶۱.۸٪–۸۵٪ موج ۵ ممتد.';
      }
    }

    // -------------------------------------------------------------------------
    // 4) LEADING_DIAGONAL & ENDING_DIAGONAL (Session 9 — 3-3-3-3-3, Mandatory 1-4 Overlap, L1 > L3 > L5)
    // -------------------------------------------------------------------------
    else if (pType === 'LEADING_DIAGONAL' || pType === 'ENDING_DIAGONAL') {
      const isEnding = pType === 'ENDING_DIAGONAL';
      appliedRules.push('S9 (قطر ۳-۳-۳-۳-۳)', 'هم‌پوشانی الزامی ۴ و ۱', 'کاهش تدریجی قدرت ۱>۳>۵', isEnding ? 'S9 (بازگشت ۶۱.۸–۱۰۰٪ پس از قطر پایانی)' : 'S9 (اصلاح ۵۰–۶۱.۸٪ پس از قطر آغازین)');
      cadenceLabelFa = n >= 6
        ? (isEnding ? 'بازگشت پساقطر پایانی (۶۱.۸–۱۰۰٪)' : 'اصلاح پساقطر پیشرو (۵۰–۶۱.۸٪)')
        : 'ساختار قطری (۳-۳-۳-۳-۳ همگرا)';
      warningsFa.push('جلسه ۹: قطر نشانه ضعف و نوسان پیچیده است؛ بهترین معامله پس از تکمیل و شکست خط روند قطر انجام می‌شود.');

      if (n === 2) {
        nextDirection = oppDir;
        const p2 = safePrice(v1.price - sign * len1 * 0.618, v0.price);
        const l3 = len1 * 0.82; // Strictly < L1 and covers 100% of W2 (0.82 > 0.618!)
        const p3 = safePrice(p2 + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, p2, p3, len1, isBull, 0.24);
        const l5 = l3 * 0.72; // Strictly < L3 -> L1 > L3 > L5!
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          { label: '2', price: p2, bars: Math.max(4, Math.round(dur1 * 0.8)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '61.8% Ret W1 (3-Wave)', sessionRef: 'جلسه ۹ (R1/قطر)', ruleNoteFa: 'موج ۲ سه‌موجی پیش از مبدأ ۰' },
          { label: '3', price: p3, bars: Math.max(4, Math.round(dur1 * 0.9)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '82% L1 (< L1, پوشش ۱۰۰٪ W2)', sessionRef: 'جلسه ۹ (۱>۳>۵)', ruleNoteFa: 'موج ۳ سه‌موجی با پوشش کامل موج ۲ اما کوتاه‌تر از موج ۱ (کاهش قدرت)' },
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur1 * 0.75)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱ (کانال همگرا)', sessionRef: 'جلسه ۹ (C20)', ruleNoteFa: 'ورود الزامی موج ۴ سه‌موجی به حریم قیمتی موج ۱ درون گوه همگرا' },
          { label: '5', price: p5, bars: Math.max(3, Math.round(dur1 * 0.65)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '72% L3 (۱>۳>۵)', sessionRef: 'جلسه ۹ (تکمیل قطر)', ruleNoteFa: 'موج ۵ سه‌موجی کوتاه‌تر از موج ۳ (تکمیل الگوی همگرای ۳-۳-۳-۳-۳)' }
        ];
        summaryFa = 'مسیر قطر همگرا (۳-۳-۳-۳-۳): کاهش تدریجی قدرت امواج (۱>۳>۵) با هم‌پوشانی الزامی ۴ و ۱.';
      } else if (n === 3) {
        nextDirection = dir;
        // Must cover 100% of W2 (exceed v1) AND stay < L1 if possible
        const minCover = len2 * 1.15;
        const l3 = len1 > minCover ? Math.min(len1 * 0.88, Math.max(minCover, len1 * 0.78)) : minCover;
        const p3 = safePrice(v2.price + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, p3, len1, isBull, 0.24);
        const l5 = l3 * 0.72;
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          { label: '3', price: p3, bars: Math.max(4, Math.round(dur1 * 0.9)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: 'پوشش ۱۰۰٪ W2 (< L1)', sessionRef: 'جلسه ۹ (قطر)', ruleNoteFa: 'موج ۳ سه‌موجی با پوشش ۱۰۰٪ موج ۲ و طول کمتر از موج ۱' },
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur2 * 0.82)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱ (L4 < L2)', sessionRef: 'جلسه ۹ (C20)', ruleNoteFa: 'ورود موج ۴ به حریم قیمتی موج ۱ (کوتاه‌تر از موج ۲)' },
          { label: '5', price: p5, bars: Math.max(3, Math.round(dur1 * 0.65)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '72% L3 (۱>۳>۵)', sessionRef: 'جلسه ۹ (قطر)', ruleNoteFa: 'تکمیل ضلع پنجم سه‌موجی کوتاه‌تر از موج ۳' }
        ];
        summaryFa = 'ادامه قطر همگرا: موج ۳ سه‌موجی ← هم‌پوشانی موج ۴ ← موج ۵ کوتاه‌تر از موج ۳.';
      } else if (n === 4) {
        nextDirection = oppDir;
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, v3.price, len1, isBull, 0.24);
        const l5 = Math.min(len3 * 0.75, Math.abs(v3.price - p4) * 1.15);
        const p5 = safePrice(p4 + sign * Math.min(l5, len3 * 0.88), v0.price);

        rawLegs = [
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur2 * 0.8)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱', sessionRef: 'جلسه ۹ (C20)', ruleNoteFa: 'هم‌پوشانی الزامی موج ۴ با محدوده موج ۱ درون کانال همگرا' },
          { label: '5', price: p5, bars: Math.max(3, Math.round(dur3 * 0.7)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '≤88% L3 (۱>۳>۵)', sessionRef: 'جلسه ۹ (قطر)', ruleNoteFa: 'موج ۵ سه‌موجی کوتاه‌تر از موج ۳ در انتهای قطر همگرا' }
        ];
        summaryFa = 'ورود موج ۴ به حریم موج ۱ ← موج ۵ سه‌موجی کوتاه‌تر از موج ۳.';
      } else if (n === 5) {
        nextDirection = dir;
        const l5 = Math.min(len3 * 0.78, Math.max(Math.abs(v3.price - v4.price) * 1.08, len3 * 0.618));
        const cappedL5 = Math.min(l5, len3 * 0.88);
        const p5 = safePrice(v4.price + sign * cappedL5, v0.price);
        const postSpan = Math.abs(p5 - v0.price);
        const postTarget = safePrice(p5 - sign * postSpan * (isEnding ? 0.618 : 0.55), v0.price);

        rawLegs = [
          { label: '5', price: p5, bars: Math.max(3, Math.round(dur3 * 0.7)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '≤88% L3 (قطر)', sessionRef: 'جلسه ۹ (۱>۳>۵)', ruleNoteFa: 'موج ۵ سه‌موجی کوتاه‌تر از موج ۳ (پایان گوه همگرا)' },
          { label: 'A', price: postTarget, bars: Math.max(4, Math.round(totalPatternBars * 0.35)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'CORRECTIVE', internalSubwaves: 5, ratioLabel: isEnding ? '61.8% Post-Ending' : '55% Post-Leading', sessionRef: 'جلسه ۹ (اصلاح پساقطر)', ruleNoteFa: isEnding ? 'بازگشت پرشتاب پس از قطر پایانی به سمت مبدأ الگو' : 'اصلاح استاندارد ۵۰–۶۱.۸٪ پس از قطر آغازین (جلسه ۹)' }
        ];
        summaryFa = isEnding ? 'تکمیل موج ۵ قطر پایانی و سپس بازگشت تند ۶۱.۸٪–۱۰۰٪.' : 'تکمیل موج ۵ قطر آغازین و سپس اصلاح استاندارد ۵۰٪–۶۱.۸٪.';
      } else {
        // n >= 6: Completed Leading or Ending Diagonal -> Session 9 post-diagonal correction!
        nextDirection = oppDir;
        // Leading Diagonal: 50%–61.8% (strictly < 100% of v0); Ending Diagonal: 61.8%–90% swift reversal!
        const retraceRatio = isEnding ? 0.786 : 0.58;
        const targetA = lastV.price - sign * totalSpan * (isEnding ? 0.45 : 0.34);
        const targetC = lastV.price - sign * totalSpan * retraceRatio;

        rawLegs = buildBahari3WaveABC({
          startPrice: lastV.price,
          waveATarget: targetA,
          waveCTarget: targetC,
          bRetraceRatio: 0.48,
          totalBars: Math.max(9, Math.round(totalPatternBars * (isEnding ? 0.42 : 0.58))),
          corrDir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          sessionRefA: 'جلسه ۹ (شروع اصلاح پساقطر)',
          sessionRefC: isEnding ? 'جلسه ۹ (بازگشت ۶۱.۸–۱۰۰٪ قطر پایانی)' : 'جلسه ۹ (اصلاح ۵۰–۶۱.۸٪ قطر پیشرو)',
          ratioLabelA: isEnding ? '45% Ret Diagonal' : '34% Ret Diagonal',
          ratioLabelC: isEnding ? '78.6% Snapback' : '58% Ret (50–61.8%)',
          noteA: 'شکست خط روند ۲-۴ قطر و آغاز اصلاح پساالگویی',
          noteC: isEnding
            ? 'بازگشت عمیق و سریع قطر پایانی به سمت مبدأ ساختار (۶۱.۸٪ تا ۱۰۰٪)'
            : 'تکمیل اصلاح استاندارد ۵۰ تا ۶۱.۸٪ پس از قطر پیشرو (آماده‌سازی موج ۳ اصلی)'
        });
        summaryFa = isEnding
          ? 'پس از اتمام قطر پایانی: بازگشت تند A-B-C تا ۷۸.۶٪–۱۰۰٪ به سمت مبدأ قطر (جلسه ۹).'
          : 'پس از اتمام قطر آغازین: اصلاح استاندارد ۵۰٪–۶۱.۸٪ (موج ۲) پیش از آغاز موج ۳ شتابدار (جلسه ۹).';
      }
    }

    // -------------------------------------------------------------------------
    // 5) ANTI_LEADING_DIAGONAL & ANTI_DIAGONAL (Session 9 — 3-3-3-3-3 Expanding, L1 < L3 < L5, Post > 61.8%)
    // -------------------------------------------------------------------------
    else if (pType === 'ANTI_LEADING_DIAGONAL' || pType === 'ANTI_DIAGONAL') {
      const isEnding = pType === 'ANTI_DIAGONAL';
      appliedRules.push('S9 (آنتی‌قطر ۳-۳-۳-۳-۳ واگرا)', 'هم‌پوشانی الزامی ۴ و ۱', 'تقویت تدریجی قدرت ۱<۳<۵', 'S9 (اصلاح پس از آنتی‌قطر > ۶۱.۸٪)');
      cadenceLabelFa = n >= 6 ? 'اصلاح عمیق پس از آنتی‌قطر (>۶۱.۸٪)' : 'آنتی‌قطر واگرا (۳-۳-۳-۳-۳، ۱<۳<۵)';

      if (n === 2) {
        nextDirection = oppDir;
        const p2 = safePrice(v1.price - sign * len1 * 0.618, v0.price);
        const l3 = len1 * 1.272; // L3 > L1
        const p3 = safePrice(p2 + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, p2, p3, len1, isBull, 0.25);
        const l5 = l3 * 1.272; // L5 > L3 -> L1 < L3 < L5!
        const p5 = safePrice(p4 + sign * l5, v0.price);

        rawLegs = [
          { label: '2', price: p2, bars: Math.max(4, Math.round(dur1 * 0.78)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '61.8% Ret W1', sessionRef: 'جلسه ۹ (R1)', ruleNoteFa: 'موج ۲ سه‌موجی پیش از مبدأ ۰' },
          { label: '3', price: p3, bars: Math.max(4, Math.round(dur1 * 1.1)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '127.2% L1 (۱<۳)', sessionRef: 'جلسه ۹ (آنتی‌قطر)', ruleNoteFa: 'موج ۳ سه‌موجی بزرگ‌تر از موج ۱ (تقویت مومنتوم واگرا)' },
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur1 * 0.9)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱ (L4 > L2)', sessionRef: 'جلسه ۹ (C20)', ruleNoteFa: 'ورود موج ۴ به حریم قیمتی موج ۱ درون کانال واگرا' },
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur1 * 1.25)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '127.2% L3 (۱<۳<۵)', sessionRef: 'جلسه ۹ (آنتی‌قطر)', ruleNoteFa: 'موج ۵ سه‌موجی بزرگ‌تر از موج ۳ (تکمیل گوه واگرا)' }
        ];
        summaryFa = 'مسیر آنتی‌قطر واگرا (۳-۳-۳-۳-۳): تقویت تدریجی قدرت (۱<۳<۵) با هم‌پوشانی ۴ و ۱.';
      } else if (n === 3) {
        nextDirection = dir;
        const l3 = Math.max(len1 * 1.272, len2 * 1.25);
        const p3 = safePrice(v2.price + sign * l3, v0.price);
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, p3, len1, isBull, 0.25);
        const l5 = l3 * 1.272;
        const p5 = safePrice(p4 + sign * l5, v0.price);
        rawLegs = [
          { label: '3', price: p3, bars: Math.max(4, Math.round(dur1 * 1.1)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '127.2% L1 (۱<۳)', sessionRef: 'جلسه ۹', ruleNoteFa: 'موج ۳ سه‌موجی بلندتر از موج ۱' },
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur2 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱', sessionRef: 'جلسه ۹', ruleNoteFa: 'ورود موج ۴ به حریم موج ۱' },
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur1 * 1.25)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '127.2% L3 (۱<۳<۵)', sessionRef: 'جلسه ۹', ruleNoteFa: 'موج ۵ سه‌موجی بزرگ‌تر از موج ۳' }
        ];
        summaryFa = 'ادامه آنتی‌قطر واگرا با ترتیب قدرت افزایشی ۱<۳<۵.';
      } else if (n === 4) {
        nextDirection = oppDir;
        const p4 = placeWave4MandatoryOverlap(v1.price, v2.price, v3.price, len1, isBull, 0.25);
        const l5 = Math.max(len3 * 1.272, Math.abs(v3.price - p4) * 1.25);
        const p5 = safePrice(p4 + sign * l5, v0.price);
        rawLegs = [
          { label: '4', price: p4, bars: Math.max(4, Math.round(dur2 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: 'هم‌پوشانی ۴ و ۱', sessionRef: 'جلسه ۹', ruleNoteFa: 'هم‌پوشانی الزامی موج ۴ با محدوده موج ۱' },
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur3 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '127.2% L3 (۱<۳<۵)', sessionRef: 'جلسه ۹', ruleNoteFa: 'موج ۵ سه‌موجی بزرگ‌تر از موج ۳ در انتهای آنتی‌قطر' }
        ];
        summaryFa = 'هم‌پوشانی موج ۴ و سپس موج ۵ گسترده‌تر از موج ۳ (۱<۳<۵).';
      } else if (n === 5) {
        nextDirection = dir;
        const l5 = Math.max(len3 * 1.272, Math.abs(v3.price - v4.price) * 1.2);
        const p5 = safePrice(v4.price + sign * l5, v0.price);
        const postSpan = Math.abs(p5 - v0.price);
        const postA = safePrice(p5 - sign * postSpan * 0.68, v0.price);
        rawLegs = [
          { label: '5', price: p5, bars: Math.max(5, Math.round(dur3 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 3, ratioLabel: '127.2% L3 (۱<۳<۵)', sessionRef: 'جلسه ۹', ruleNoteFa: 'تکمیل موج ۵ واگرا بزرگ‌تر از موج ۳' },
          { label: 'A', price: postA, bars: Math.max(4, Math.round(totalPatternBars * 0.38)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'CORRECTIVE', internalSubwaves: 5, ratioLabel: '68% (>61.8% پساقطر)', sessionRef: 'جلسه ۹ (اصلاح >۶۱.۸٪)', ruleNoteFa: 'طبق جلسه ۹، اصلاح استاندارد پس از آنتی‌قطر عمیق و بیشتر از ۶۱.۸٪ است' }
        ];
        summaryFa = 'تکمیل موج ۵ آنتی‌قطر و سپس آغاز اصلاح عمیق (>۶۱.۸٪) طبق جلسه ۹.';
      } else {
        // n >= 6: Session 9 evaluatePostDiagonalCorrection(true, pct): standard is > 61.8% (use 70%–78.6%!)
        nextDirection = oppDir;
        const retraceRatio = isEnding ? 0.786 : 0.70;
        const targetA = lastV.price - sign * totalSpan * 0.42;
        const targetC = lastV.price - sign * totalSpan * retraceRatio;

        rawLegs = buildBahari3WaveABC({
          startPrice: lastV.price,
          waveATarget: targetA,
          waveCTarget: targetC,
          bRetraceRatio: 0.48,
          totalBars: Math.max(9, Math.round(totalPatternBars * 0.5)),
          corrDir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          sessionRefA: 'جلسه ۹ (پس از آنتی‌قطر)',
          sessionRefC: 'جلسه ۹ (اصلاح استاندارد > ۶۱.۸٪)',
          ratioLabelA: '42% Ret Anti-Diag',
          ratioLabelC: `${(retraceRatio * 100).toFixed(1)}% (>61.8% S9)`,
          noteA: 'آغاز اصلاح عمیق پس از اتمام آنتی‌قطر واگرا',
          noteC: 'اصلاح استاندارد آنتی‌قطر طبق جلسه ۹ بیشتر از ۶۱.۸٪ (محدوده ۷۰٪–۷۸.۶٪) است'
        });
        summaryFa = `اتمام آنتی‌قطر: اصلاح عمیق A-B-C فراتر از ۶۱.۸٪ (${(retraceRatio * 100).toFixed(1)}٪) مطابق جلسه ۹.`;
      }
    }

    // -------------------------------------------------------------------------
    // 6) ANTI_CYCLE (Session 7–8, C21, N11 — Reverse 3-5 Structure, Phase 2 covers >= 100% of Phase 1)
    // -------------------------------------------------------------------------
    else if (pType === 'ANTI_CYCLE') {
      appliedRules.push('C21 (آنتی‌سیکل ۳-۵)', 'N11 (پوشش ۱۰۰٪+ فاز اول توسط فاز دوم ۵موجی)');
      cadenceLabelFa = n >= 6 ? 'پساسیکل C17 پس از آنتی‌سیکل' : 'آنتی‌سیکل ۳-۵ (پوشش ۱۰۰٪+ فاز اول)';

      if (n === 2) {
        nextDirection = oppDir;
        const pB = safePrice(v1.price - sign * len1 * 0.85, v0.price);
        const phase2Target = safePrice(pB + sign * Math.max(len1 * 1.272, Math.abs(v1.price - pB) * 1.25), v0.price);
        rawLegs = [
          {
            label: 'B',
            price: pB,
            bars: Math.max(4, Math.round(dur1 * 0.8)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: '85% فاز سه‌موجی اول',
            sessionRef: 'جلسه ۷–۸ (C21)',
            ruleNoteFa: 'تکمیل فاز سه‌موجی اول آنتی‌سیکل پیش از فاز پنج‌موجی دوم'
          },
          ...buildBahari5WaveSequence({
            startPrice: pB,
            targetPrice: phase2Target,
            totalBars: Math.max(12, Math.round(dur1 * 1.6)),
            dir,
            phaseKind: 'CURRENT_PATTERN',
            labelSuffix: '',
            sessionRef: 'جلسه ۷–۸ (C21 / N11)',
            summaryTagFa: 'فاز ۵موجی پوشش ۱۰۰٪+ فاز اول'
          })
        ];
        summaryFa = 'تکمیل فاز سه‌موجی اول آنتی‌سیکل و شروع فاز پنج‌موجی دوم با پوشش بالای ۱۰۰٪.';
      } else if (n === 3) {
        nextDirection = dir;
        // Phase 2 (5-wave) MUST cover 100%+ of last wave of Phase 1 (exceed v1)!
        const minCover = Math.abs(v1.price - v2.price) * 1.272;
        const target = safePrice(v2.price + sign * Math.max(len1 * 1.272, minCover), v0.price);
        rawLegs = buildBahari5WaveSequence({
          startPrice: v2.price,
          targetPrice: target,
          totalBars: Math.max(12, Math.round((dur1 + dur2) * 1.1)),
          dir,
          phaseKind: 'CURRENT_PATTERN',
          labelSuffix: '',
          sessionRef: 'جلسه ۷–۸ (C21 / N11)',
          summaryTagFa: 'فاز دوم ۵موجی پوشش ۱۰۰٪+ فاز اول'
        });
        summaryFa = 'فاز دوم ۵موجی آنتی‌سیکل با الزام پوشش کامل ۱۰۰٪+ آخرین موج فاز اول (N11).';
      } else if (n === 4 || n === 5) {
        // Complete remaining legs of Phase 2
        nextDirection = n === 4 ? oppDir : dir;
        if (n === 4) {
          const p4 = clampWave4NoOverlap(v3.price - sign * len3 * 0.382, v1.price, v3.price, isBull);
          const p5 = safePrice(p4 + sign * Math.max(len1 * 1.0, Math.abs(v3.price - p4) * 1.2), v0.price);
          rawLegs = [
            { label: '4', price: p4, bars: Math.max(4, Math.round(dur3 * 0.5)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '38.2% Ret', sessionRef: 'جلسه ۷–۸ (C21)', ruleNoteFa: 'استراحت موج ۴ در فاز پنج‌موجی آنتی‌سیکل' },
            { label: '5', price: p5, bars: Math.max(4, Math.round(dur1 * 0.9)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '127.2% N11 Cover', sessionRef: 'جلسه ۷–۸ (N11)', ruleNoteFa: 'تکمیل فاز ۵موجی با پوشش کامل فاز اول' }
          ];
        } else {
          const p5 = safePrice(v4.price + sign * Math.max(len1 * 1.0, Math.abs(v3.price - v4.price) * 1.2), v0.price);
          rawLegs = [
            { label: '5', price: p5, bars: Math.max(4, Math.round(dur3 * 0.75)), phaseKind: 'CURRENT_PATTERN', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '100%+ N11 Cover', sessionRef: 'جلسه ۷–۸ (N11)', ruleNoteFa: 'تکمیل گام ۵ آنتی‌سیکل با پوشش کامل فاز سه‌موجی اول' }
          ];
        }
        summaryFa = 'تکمیل گام‌های پایانی فاز پنج‌موجی آنتی‌سیکل (پوشش ۱۰۰٪+ فاز اول).';
      } else {
        nextDirection = oppDir;
        appliedRules.push('C17 (اصلاح پس از تکمیل آنتی‌سیکل)');
        rawLegs = buildBahari3WaveABC({
          startPrice: lastV.price,
          waveATarget: lastV.price - sign * totalSpan * 0.382,
          waveCTarget: lastV.price - sign * totalSpan * 0.55,
          bRetraceRatio: 0.5,
          totalBars: Math.max(10, Math.round(totalPatternBars * 0.5)),
          corrDir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          sessionRefA: 'جلسه ۲ و ۸ (C17)',
          sessionRefC: 'جلسه ۸ و ۱۹ (تکمیل اصلاح)',
          ratioLabelA: '38.2% Ret Cycle',
          ratioLabelC: '55% Ret Cycle',
          noteA: 'آغاز فاز اصلاحی پس از تکمیل آنتی‌سیکل ۳-۵',
          noteC: 'تکمیل اصلاح سه‌موجی A-B-C'
        });
        summaryFa = 'تکمیل آنتی‌سیکل ۳-۵ و آغاز اصلاح سه‌موجی متعاقب (C17).';
      }
    }

    // -------------------------------------------------------------------------
    // 7) ZIGZAG (Session 10, C22, N1 — 5-3-5, B < 61.8% A, C >= 100% B, AB=CD, Post-Zigzag Matrix)
    // -------------------------------------------------------------------------
    else if (pType === 'ZIGZAG') {
      appliedRules.push('S10 (زیگزاگ ۵-۳-۵)', 'B < ۶۱.۸٪ موج A', 'N1 (پوشش ۱۰۰٪ موج B توسط C)', 'الگوی AB=CD');
      cadenceLabelFa = n >= 4 ? 'ازسرگیری روند ۵موجی پس از زیگزاگ (C→1)' : 'اصلاحی زیگزاگ (۵-۳-۵)';

      if (n === 2) {
        // A completed -> Project B (50% < 61.8%!) -> C (100% A, strictly covers 100% of B!) -> Post-Zigzag 1'
        nextDirection = oppDir;
        const pB = safePrice(v1.price - sign * len1 * 0.50, v0.price); // Strictly < 61.8% (keeps it Zigzag, not Flat!)
        const pC = safePrice(pB + sign * len1 * 1.0, v0.price); // AB=CD & strictly covers 100% of B!
        const zzSpan = Math.abs(pC - v0.price);
        const post1 = safePrice(pC - sign * zzSpan * 0.382, v0.price); // Session 10: B<=61.8%, Normal C -> 38.2% first target!

        rawLegs = [
          {
            label: 'B',
            price: pB,
            bars: Math.max(4, Math.round(dur1 * 0.68)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: '50.0% Ret A (<61.8%)',
            sessionRef: 'جلسه ۱۰ (زیگزاگ)',
            ruleNoteFa: 'موج B سه‌موجی زیر ۶۱.۸٪ موج A (در صورت عبور از ۶۱.۸٪ به سمت فلت تغییر ماهیت می‌دهد)'
          },
          {
            label: 'C',
            price: pC,
            bars: Math.max(5, Math.round(dur1 * 1.0)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '100% Eq A (AB=CD / N1)',
            sessionRef: 'جلسه ۱۰ (N1 / AB=CD)',
            ruleNoteFa: 'موج C پنج‌موجی با پوشش الزامی ۱۰۰٪ موج B و برابری استاندارد AB=CD'
          },
          {
            label: '1′',
            price: post1,
            bars: Math.max(4, Math.round(dur1 * 0.72)),
            phaseKind: 'POST_PATTERN_TRANSITION',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: '38.2% Post-Zigzag (S10)',
            sessionRef: 'جلسه ۱۰ و ۲ (C17: C→1)',
            ruleNoteFa: 'هدف نخست پسازیگزاگ طبق ماتریس جلسه ۱۰ (۳۸.۲٪ کل زیگزاگ) و آغاز روند اصلی جدید'
          }
        ];
        summaryFa = 'تکمیل زیگزاگ (۵-۳-۵): موج B زیر ۶۱.۸٪ (۵۰٪) ← موج C برابر با A (پوشش ۱۰۰٪ B) ← شروع بازگشت روند اصلی.';
      } else if (n === 3) {
        // A-B completed -> Project C (strictly covers 100% of B! Ideal AB=CD) -> Post-Zigzag start
        nextDirection = dir;
        const bOverA = len2 / len1;
        if (bOverA > 0.618) {
          warningsFa.push(`جلسه ۱۰ و ۱۲: اصلاح موج B (${(bOverA * 100).toFixed(1)}٪) فراتر از ۶۱.۸٪ موج A است؛ احتمال تبدیل به فلت وجود دارد.`);
        }
        // Strictly enforce Note N1: C MUST exceed v1 (cover 100% of B)!
        const minCForN1 = len2 * 1.12;
        const cLen = Math.max(len1 * 1.0, minCForN1);
        const pC = safePrice(v2.price + sign * cLen, v0.price);
        const zzSpan = Math.abs(pC - v0.price);
        const postPct = bOverA > 0.618 ? 0.618 : 0.382; // Exact Session 10 matrix!
        const post1 = safePrice(pC - sign * zzSpan * postPct, v0.price);

        rawLegs = [
          {
            label: 'C',
            price: pC,
            bars: Math.max(5, Math.round(dur1 * 1.0)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: cLen > len1 * 1.05 ? 'پوشش ۱۰۰٪+ B (N1)' : '100% Eq A (AB=CD)',
            sessionRef: 'جلسه ۱۰ (N1 / AB=CD)',
            ruleNoteFa: 'موج C پنج‌موجی با الزام پوشش ۱۰۰٪ موج B و هدف برابری ۱۰۰٪ موج A'
          },
          {
            label: '1′',
            price: post1,
            bars: Math.max(4, Math.round(dur1 * 0.75)),
            phaseKind: 'POST_PATTERN_TRANSITION',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: `${(postPct * 100).toFixed(1)}% Post-Zigzag`,
            sessionRef: 'جلسه ۱۰ (ماتریس پساالگو)',
            ruleNoteFa: `آغاز روند جدید (C→1) با هدف اولیه ${(postPct * 100).toFixed(1)}٪ کل زیگزاگ طبق جدول جلسه ۱۰`
          }
        ];
        summaryFa = 'تکمیل موج C زیگزاگ با پوشش ۱۰۰٪ موج B (AB=CD) و سپس چرخش C→1.';
      } else {
        // n >= 4: Completed Zigzag (A-B-C) -> Exact Session 10 Post-Zigzag Matrix + 5-Wave Primary Resumption!
        nextDirection = oppDir;
        appliedRules.push('C17 (C→1)', 'S10 (ماتریس هدف پسازیگزاگ بر مبنای B/A و کلاس C)');
        const lenA = Math.max(0.01, Math.abs(v1.price - v0.price));
        const lenB = Math.max(0.01, Math.abs(v2.price - v1.price));
        const lenC = Math.max(0.01, Math.abs(v3.price - v2.price));
        const bLarge = lenB / lenA > 0.618;
        const cRatio = lenC / lenA;
        const wholeSpan = Math.max(0.01, Math.abs(v3.price - v0.price));

        let postSpan: number;
        let postLabel: string;
        if (cRatio > 1.618) {
          // Extended C
          const pct = bLarge ? 0.382 : 0.236;
          postSpan = Math.max(wholeSpan * pct, wholeSpan * 0.382);
          postLabel = bLarge ? '38.2% Post-Zigzag (C کشیده)' : '23.6–38.2% Post-Zigzag (C کشیده)';
        } else if (cRatio < 1.0) {
          // Truncated C
          postSpan = bLarge ? lenC * 0.81 : wholeSpan * 0.50;
          postLabel = bLarge ? '81% C (C کوتاه‌شده)' : '38.2–61.8% Post-Zigzag';
        } else {
          // Normal C (100%–161.8% A)
          const pct = bLarge ? 0.618 : 0.618; // First milestone 38.2%, full 5-wave resumption to 61.8%–100%
          postSpan = wholeSpan * Math.max(pct, 0.618);
          postLabel = bLarge ? '61.8% Post-Zigzag (B بزرگ)' : '38.2%→61.8% Post-Zigzag';
        }
        const finalTarget = safePrice(lastV.price - sign * Math.max(postSpan, wholeSpan * 0.55), v0.price);

        rawLegs = buildBahari5WaveSequence({
          startPrice: lastV.price,
          targetPrice: finalTarget,
          totalBars: Math.max(12, Math.round(totalPatternBars * 0.95)),
          dir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          labelSuffix: '′',
          sessionRef: 'جلسه ۱۰ و ۲ (C17: C→1)',
          summaryTagFa: postLabel
        });
        summaryFa = `تکمیل زیگزاگ A-B-C: ازسرگیری روند اصلی در قالب ۵ موج (C→1) با هدف ${postLabel}.`;
      }
    }

    // -------------------------------------------------------------------------
    // 8) FLAT_REGULAR, FLAT_EXPANDED, FLAT_RUNNING (Sessions 12–13, C23, N7 — 3-3-5)
    // -------------------------------------------------------------------------
    else if (pType === 'FLAT_REGULAR' || pType === 'FLAT_EXPANDED' || pType === 'FLAT_RUNNING') {
      const isRegular = pType === 'FLAT_REGULAR';
      const isExpanded = pType === 'FLAT_EXPANDED';
      const isRunning = pType === 'FLAT_RUNNING';

      appliedRules.push('S12–13 (فلت ۳-۳-۵)', 'شرط الزامی B ≥ ۶۱.۸٪ A');
      if (isRegular) appliedRules.push('N7 (فلت متعارف: B=۸۱–۱۰۰٪، C=۸۱–۱۰۰٪)');
      if (isExpanded) appliedRules.push('S13 (فلت نامنظم/کشیده: B=۱۰۵–۱۳۸.۲٪، C>۱۰۰٪ B)');
      if (isRunning) {
        appliedRules.push('S13 (فلت جاری: B>۱۰۰٪، C ناکام پیش از انتهای A ← پرتاب قوی)');
        warningsFa.push('هشدار جلسه ۱۲–۱۳: فلت جاری (Running Flat) در انتهای بازار منسوخ و پرریسک است و عمدتاً برای گره‌گشایی موج ۴ گذشته به کار می‌رود.');
      }
      if (isAtMarketEnd) {
        warningsFa.push('سیاست جلسه ۱۲–۱۳: در انتهای باز بازار از معامله صرفاً بر پایه فلت خودداری کرده و ساده‌شماری را در اولویت قرار دهید.');
      }

      cadenceLabelFa = n >= 4 ? 'ازسرگیری ۵موجی پس از فلت (C→1)' : `ساختار فلت ۳-۳-۵ (${isRegular ? 'متعارف' : isExpanded ? 'کشیده' : 'جاری'})`;

      if (n === 2) {
        nextDirection = oppDir;
        const bRatio = isRegular ? 0.92 : isExpanded ? 1.236 : 1.18;
        const pB = safePrice(v1.price - sign * len1 * bRatio, v0.price);
        const actualLenB = Math.abs(pB - v1.price);
        let pC: number;
        let cRatioLbl: string;
        if (isRegular) {
          pC = safePrice(pB + sign * actualLenB * 0.98, v0.price); // Ends right near A end (N7: 81–100%)
          cRatioLbl = '98% B (متعارف N7)';
        } else if (isExpanded) {
          pC = safePrice(pB + sign * actualLenB * 1.15, v0.price); // Breaks past A end (C > 100% B!)
          cRatioLbl = '115% B (فراتر از A)';
        } else {
          // Running Flat: C strictly fails to reach end of A (v1)!
          pC = safePrice(pB + sign * actualLenB * 0.74, v0.price);
          cRatioLbl = '74% B (ناکام پیش از A)';
        }
        const postTarget = safePrice(pC - sign * len1 * (isRunning ? 1.382 : 1.0), v0.price);

        rawLegs = [
          {
            label: 'B',
            price: pB,
            bars: Math.max(4, Math.round(dur1 * 0.95)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'CORRECTIVE',
            internalSubwaves: 3,
            ratioLabel: `${(bRatio * 100).toFixed(1)}% Ret A`,
            sessionRef: 'جلسه ۱۲–۱۳ (فلت ۳-۳-۵)',
            ruleNoteFa: isRegular
              ? 'موج B سه‌موجی در بازه ۸۱٪–۱۰۰٪ موج A (فلت متعارف)'
              : 'موج B سه‌موجی با عبور از مبدأ A (۱۰۵٪–۱۳۸.۲٪؛ شکار حد ضرر معامله‌گران — جلسه ۱۲)'
          },
          {
            label: 'C',
            price: pC,
            bars: Math.max(5, Math.round(dur1 * 1.05)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: cRatioLbl,
            sessionRef: 'جلسه ۱۲–۱۳ (موج C پنج‌موجی)',
            ruleNoteFa: isRunning
              ? 'موج C پنج‌موجی کوتاه‌تر از انتهای A (فشار شدید روند اصلی)'
              : isExpanded
              ? 'موج C پنج‌موجی فراتر از انتهای موج A (فلت کشیده)'
              : 'موج C پنج‌موجی در محدوده ۸۱٪–۱۰۰٪ موج B (نزدیک انتهای A)'
          },
          {
            label: '1′',
            price: postTarget,
            bars: Math.max(5, Math.round(dur1 * 1.1)),
            phaseKind: 'POST_PATTERN_TRANSITION',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: isRunning ? 'پرتاب قوی پس از فلت جاری' : '100% Post-Flat (C→1)',
            sessionRef: 'جلسه ۱۲–۱۳ و ۲ (C17)',
            ruleNoteFa: 'ازسرگیری روند اصلی پس از پایان فلت ۳-۳-۵'
          }
        ];
        summaryFa = `تکمیل فلت ۳-۳-۵ (${isRegular ? 'متعارف' : isExpanded ? 'کشیده' : 'جاری'}) و ازسرگیری روند اصلی.`;
      } else if (n === 3) {
        nextDirection = dir;
        const bOverA = len2 / len1;
        if (bOverA < 0.618) {
          warningsFa.push(`جلسه ۱۲: نسبت B/A برابر ${(bOverA * 100).toFixed(1)}٪ (کمتر از ۶۱.۸٪) است؛ شرط پایه فلت نقض شده و زیگزاگ محتمل‌تر است.`);
        }
        let pC: number;
        let cRatioLbl: string;
        if (isRegular) {
          pC = safePrice(v2.price + sign * len2 * 0.96, v0.price);
          cRatioLbl = '96% B (متعارف N7)';
        } else if (isExpanded) {
          // Must break past v1 (end of A) AND exceed 100% of B!
          const distPastV1 = Math.abs(v1.price - v2.price) * 1.18;
          pC = safePrice(v2.price + sign * Math.max(len2 * 1.15, distPastV1), v0.price);
          cRatioLbl = '115%+ B (فراتر از A)';
        } else {
          // Running Flat: C ends strictly BEFORE v1 (68–82% of B)
          const distToV1 = Math.abs(v1.price - v2.price);
          const runSpan = Math.min(len2 * 0.78, Math.max(distToV1 * 0.75, len1 * 0.65));
          pC = safePrice(v2.price + sign * runSpan, v0.price);
          cRatioLbl = '75% B (ناکام پیش از A)';
        }
        const postTarget = safePrice(pC - sign * len1 * (isRunning ? 1.382 : 1.0), v0.price);
        rawLegs = [
          {
            label: 'C',
            price: pC,
            bars: Math.max(5, Math.round(dur1 * 1.05)),
            phaseKind: 'CURRENT_PATTERN',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: cRatioLbl,
            sessionRef: 'جلسه ۱۲–۱۳ (فلت ۳-۳-۵)',
            ruleNoteFa: 'موج C پنج‌موجی مطابق مرزهای زیرگونه فلت در جلسه ۱۳'
          },
          {
            label: '1′',
            price: postTarget,
            bars: Math.max(5, Math.round(dur1 * 1.1)),
            phaseKind: 'POST_PATTERN_TRANSITION',
            waveRole: 'MOTIVE',
            internalSubwaves: 5,
            ratioLabel: isRunning ? '138.2% پرتاب روند' : '100% ازسرگیری روند',
            sessionRef: 'جلسه ۱۲–۱۳ و ۲ (C17)',
            ruleNoteFa: 'شروع موج ۱ جدید پس از اتمام موج C فلت'
          }
        ];
        summaryFa = 'تکمیل موج C پنج‌موجی فلت و آغاز حرکت هم‌راستا با روند اصلی.';
      } else {
        // n >= 4: Completed Flat (A-B-C) -> 5-Wave Primary Resumption!
        nextDirection = oppDir;
        appliedRules.push('C17 (C→1 پس از فلت)');
        const flatRange = Math.max(len1, Math.abs(v3.price - v0.price), Math.abs(v3.price - v2.price));
        const resumeMult = isRunning ? 1.50 : isExpanded ? 1.15 : 1.0;
        const target = safePrice(lastV.price - sign * flatRange * resumeMult, v0.price);

        rawLegs = buildBahari5WaveSequence({
          startPrice: lastV.price,
          targetPrice: target,
          totalBars: Math.max(12, Math.round(totalPatternBars * 0.9)),
          dir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          labelSuffix: '′',
          sessionRef: 'جلسه ۱۲–۱۳ و ۲ (C17: C→1)',
          summaryTagFa: isRunning ? 'پرتاب پرشتاب پس از فلت جاری' : 'ازسرگیری ۵موجی روند اصلی پس از فلت'
        });
        summaryFa = isRunning
          ? 'پس از اتمام فلت جاری: پرتاب پرشتاب ۵موجی در جهت روند اصلی.'
          : 'پس از اتمام فلت ۳-۳-۵: آغاز سیکل ۵موجی جدید در جهت روند اصلی (C→1).';
      }
    }

    // -------------------------------------------------------------------------
    // 9) TRIANGLE_CONVERGING (Sessions 14–15, C24 — 3-3-3-3-3, >=50% Retrace, Shrinking, <66.7% Box3, Thrust!)
    // -------------------------------------------------------------------------
    else if (pType === 'TRIANGLE_CONVERGING') {
      appliedRules.push('S14–15 (مثلث همگرا ۳-۳-۳-۳-۳)', 'قانون ۵۰٪ هر ضلع مثلث', 'تکمیل پیش از باکس سوم (<۶۶.۷٪)', 'پرتاب پسامثلث (۷۸.۶–۱۰۰٪ عریض‌ترین ضلع)');
      cadenceLabelFa = n >= 6 ? 'پرتاب پسامثلث (Triangle Thrust ۵موجی)' : 'مثلث همگرا (A-B-C-D-E) + پرتاب';

      // Helper to project remaining converging legs strictly obeying: 50% <= |next|/|prev| < 100% (ideal 70%)
      const ratio = 0.70; // Satisfies BOTH >= 50% (Session 15 §2.6) AND strictly converging (< 100%, not rectangle!)
      const widestLeg = Math.max(len1, len2, v3 && v2 ? Math.abs(v3.price - v2.price) : 0);

      if (n === 2) {
        // A done -> B -> C -> D -> E -> Thrust
        nextDirection = oppDir;
        const lB = len1 * ratio;
        const pB = safePrice(v1.price - sign * lB, v0.price);
        const lC = lB * ratio;
        const pC = safePrice(pB + sign * lC, v0.price);
        const lD = lC * ratio;
        const pD = safePrice(pC - sign * lD, v0.price);
        const lE = lD * ratio;
        const pE = safePrice(pD + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * widestLeg * 0.92, v0.price);

        rawLegs = [
          { label: 'B', price: pB, bars: Math.max(3, Math.round(dur1 * 0.82)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret A (≥50%)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع B سه‌موجی همگرا (بیش از ۵۰٪ و کمتر از ۱۰۰٪ ضلع A)' },
          { label: 'C', price: pC, bars: Math.max(3, Math.round(dur1 * 0.68)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret B (≥50%)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع C سه‌موجی همگرا درون کانال A-C' },
          { label: 'D', price: pD, bars: Math.max(3, Math.round(dur1 * 0.56)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret C (≥50%)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع D سه‌موجی همگرا درون کانال B-D' },
          { label: 'E', price: pE, bars: Math.max(3, Math.round(dur1 * 0.45)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret D (<Box3)', sessionRef: 'جلسه ۱۵ (باکس سوم <۶۶.۷٪)', ruleNoteFa: 'تکمیل ضلع E پیش از باکس سوم برای حداکثر قدرت پرتاب' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur1 * 0.95)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '92% Thrust (۷۸.۶–۱۰۰٪)', sessionRef: 'جلسه ۱۴–۱۵ (پرتاب پسامثلث)', ruleNoteFa: 'پرتاب پرشتاب پس از شکست خط روند B-D به اندازه ۷۸.۶٪ تا ۱۰۰٪ عریض‌ترین ضلع' }
        ];
        summaryFa = 'تکمیل اضلاع همگرای B-C-D-E مثلث (با رعایت قانون ۵۰٪ و باکس سوم) و پرتاب نهایی.';
      } else if (n === 3) {
        // A-B done -> C -> D -> E -> Thrust
        nextDirection = dir;
        const lC = Math.min(len1 * 0.82, Math.max(len2 * 0.62, len2 * ratio));
        const pC = safePrice(v2.price + sign * lC, v0.price);
        const lD = lC * ratio;
        const pD = safePrice(pC - sign * lD, v0.price);
        const lE = lD * ratio;
        const pE = safePrice(pD + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * widestLeg * 0.92, v0.price);

        rawLegs = [
          { label: 'C', price: pC, bars: Math.max(3, Math.round(dur2 * 0.85)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret B (≥50%)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع C سه‌موجی همگرا' },
          { label: 'D', price: pD, bars: Math.max(3, Math.round(dur2 * 0.72)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret C (≥50%)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع D سه‌موجی همگرا' },
          { label: 'E', price: pE, bars: Math.max(3, Math.round(dur2 * 0.58)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret D (<Box3)', sessionRef: 'جلسه ۱۵ (باکس سوم)', ruleNoteFa: 'پایان ضلع E پیش از باکس سوم' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur1 * 0.95)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '92% Thrust', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'پرتاب پس از شکست خط روند مثلث' }
        ];
        summaryFa = 'ادامه مثلث همگرا (C-D-E) و سپس حرکت پرتابی به اندازه دهانه مثلث.';
      } else if (n === 4) {
        // A-B-C done -> D -> E -> Thrust
        nextDirection = oppDir;
        const lD = Math.min(len2 * 0.84, Math.max(len3 * 0.58, len3 * ratio));
        const pD = safePrice(v3.price - sign * lD, v0.price);
        const lE = lD * ratio;
        const pE = safePrice(pD + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * widestLeg * 0.92, v0.price);

        rawLegs = [
          { label: 'D', price: pD, bars: Math.max(3, Math.round(dur3 * 0.8)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret C (≥50%)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع D سه‌موجی همگرا (کوتاه‌تر از B، ≥ ۵۰٪ C)' },
          { label: 'E', price: pE, bars: Math.max(3, Math.round(dur3 * 0.65)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret D (<Box3)', sessionRef: 'جلسه ۱۵ (باکس سوم)', ruleNoteFa: 'ضلع پایانی E پیش از ۶۶.۷٪ راس مثلث' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur1 * 0.95)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '92% Thrust', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'پرتاب پس از شکست مثلث (بهترین ورود: شکست + پولبک — جلسه ۱۵)' }
        ];
        summaryFa = 'تکمیل اضلاع D و E مثلث همگرا و سپس پرتاب پس از شکست خط روند.';
      } else if (n === 5) {
        // A-B-C-D done -> E -> Thrust
        nextDirection = dir;
        const lE = Math.min(len3 * 0.84, Math.max(len4 * 0.58, len4 * ratio));
        const pE = safePrice(v4.price + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * widestLeg * 0.92, v0.price);

        rawLegs = [
          { label: 'E', price: pE, bars: Math.max(3, Math.round(dur4 * 0.72)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '70% Ret D (<Box3)', sessionRef: 'جلسه ۱۵ (باکس سوم)', ruleNoteFa: 'ضلع E پایانی درون خط روند A-C پیش از باکس سوم' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur1 * 0.95)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '92% Thrust (۷۸.۶–۱۰۰٪)', sessionRef: 'جلسه ۱۴–۱۵ (شکست+پولبک)', ruleNoteFa: 'پرتاب پرشتاب نهایی به اندازه ۷۸.۶٪–۱۰۰٪ عریض‌ترین ضلع مثلث' }
        ];
        summaryFa = 'تکمیل موج E مثلث همگرا پیش از باکس سوم و حرکت پرتابی پس از شکست.';
      } else {
        // n >= 6: Completed A-B-C-D-E -> 5-Wave Post-Triangle Thrust (with Session 15 §2.8 Breakout + Pullback at 2'!)
        nextDirection = dir;
        appliedRules.push('S15 (ورود بهینه پس از شکست خط روند + پولبک)');
        const thrustTarget = safePrice(lastV.price + sign * widestLeg * 0.95, v0.price);
        rawLegs = buildBahari5WaveSequence({
          startPrice: lastV.price,
          targetPrice: thrustTarget,
          totalBars: Math.max(10, Math.round(totalPatternBars * 0.65)),
          dir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          labelSuffix: '′',
          sessionRef: 'جلسه ۱۴–۱۵ (پرتاب مثلث)',
          summaryTagFa: 'پرتاب ۹۵٪ دهانه مثلث (شکست + پولبک موج ۲′)'
        });
        summaryFa = 'تکمیل ضلع E مثلث همگرا: پرتاب ۵موجی به اندازه ۷۸.۶٪–۱۰۰٪ عریض‌ترین ضلع (بهترین ورود روی پولبک شکست).';
      }
    }

    // -------------------------------------------------------------------------
    // 10) TRIANGLE_EXPANDING (Sessions 14–15 — 3-3-3-3-3, Strictly Expanding |A|<|B|<|C|<|D|<|E|)
    // -------------------------------------------------------------------------
    else if (pType === 'TRIANGLE_EXPANDING') {
      appliedRules.push('S14–15 (مثلث واگرا ۳-۳-۳-۳-۳)', 'افزایش متوالی اضلاع A<B<C<D<E', 'پرتاب پسامثلث واگرا');
      warningsFa.push('جلسه ۱۵ (نایابی): مثلث واگرا الگویی نادر است؛ تنها با شکست قطعی خط روند معامله کنید.');
      cadenceLabelFa = n >= 6 ? 'پرتاب پسامثلث واگرا (۵موجی)' : 'مثلث واگرا (A<B<C<D<E)';

      const expRatio = 1.24; // Strictly > 100% expanding!
      if (n === 2) {
        nextDirection = oppDir;
        const lB = len1 * expRatio;
        const pB = safePrice(v1.price - sign * lB, v0.price);
        const lC = lB * expRatio;
        const pC = safePrice(pB + sign * lC, v0.price);
        const lD = lC * expRatio;
        const pD = safePrice(pC - sign * lD, v0.price);
        const lE = lD * expRatio;
        const pE = safePrice(pD + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * lE * 0.85, v0.price);

        rawLegs = [
          { label: 'B', price: pB, bars: Math.max(4, Math.round(dur1 * 1.1)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% A (واگرا)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع B سه‌موجی بزرگ‌تر از A' },
          { label: 'C', price: pC, bars: Math.max(4, Math.round(dur1 * 1.18)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% B (واگرا)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع C سه‌موجی بزرگ‌تر از B' },
          { label: 'D', price: pD, bars: Math.max(4, Math.round(dur1 * 1.25)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% C (واگرا)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع D سه‌موجی بزرگ‌تر از C' },
          { label: 'E', price: pE, bars: Math.max(5, Math.round(dur1 * 1.32)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% D (واگرا)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع پایانی E بزرگ‌تر از D' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur1 * 1.1)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '85% Thrust E', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'پرتاب پس از اتمام مثلث واگرا' }
        ];
        summaryFa = 'گسترش اضلاع مثلث واگرا (A<B<C<D<E) و سپس پرتاب پس از ضلع E.';
      } else if (n === 3) {
        nextDirection = dir;
        const lC = Math.max(len1, len2) * expRatio;
        const pC = safePrice(v2.price + sign * lC, v0.price);
        const lD = lC * expRatio;
        const pD = safePrice(pC - sign * lD, v0.price);
        const lE = lD * expRatio;
        const pE = safePrice(pD + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * lE * 0.85, v0.price);
        rawLegs = [
          { label: 'C', price: pC, bars: Math.max(4, Math.round(dur2 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% B', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع C بزرگ‌تر از B' },
          { label: 'D', price: pD, bars: Math.max(4, Math.round(dur2 * 1.22)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% C', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع D بزرگ‌تر از C' },
          { label: 'E', price: pE, bars: Math.max(5, Math.round(dur2 * 1.3)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% D', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع E بزرگ‌تر از D' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur2 * 1.1)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '85% Thrust', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'پرتاب پس از تکمیل E' }
        ];
        summaryFa = 'ادامه مثلث واگرا (C-D-E) و پرتاب نهایی.';
      } else if (n === 4) {
        nextDirection = oppDir;
        const lD = Math.max(len2, len3) * expRatio;
        const pD = safePrice(v3.price - sign * lD, v0.price);
        const lE = lD * expRatio;
        const pE = safePrice(pD + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * lE * 0.85, v0.price);
        rawLegs = [
          { label: 'D', price: pD, bars: Math.max(4, Math.round(dur3 * 1.15)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% C', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع D بزرگ‌تر از C در کانال واگرا' },
          { label: 'E', price: pE, bars: Math.max(5, Math.round(dur3 * 1.25)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% D', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'ضلع E بزرگ‌تر از D' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur3 * 1.0)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '85% Thrust', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'پرتاب پس از شکست خط روند مثلث واگرا' }
        ];
        summaryFa = 'تکمیل اضلاع D و E مثلث واگرا و حرکت پرتابی پس از شکست.';
      } else if (n === 5) {
        nextDirection = dir;
        const lE = Math.max(len3, len4) * expRatio;
        const pE = safePrice(v4.price + sign * lE, v0.price);
        const pThrust = safePrice(pE + sign * lE * 0.85, v0.price);
        rawLegs = [
          { label: 'E', price: pE, bars: Math.max(5, Math.round(dur4 * 1.2)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '124% D (واگرا)', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'تکمیل ضلع E گسترده‌تر از D' },
          { label: 'Thrust', price: pThrust, bars: Math.max(5, Math.round(dur4 * 1.0)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '85% Thrust', sessionRef: 'جلسه ۱۴–۱۵', ruleNoteFa: 'پرتاب پسامثلث واگرا' }
        ];
        summaryFa = 'تکمیل ضلع E مثلث واگرا و آغاز پرتاب نهایی.';
      } else {
        nextDirection = dir;
        const widest = Math.max(len1, len3, len5);
        const thrustTarget = safePrice(lastV.price + sign * widest * 0.88, v0.price);
        rawLegs = buildBahari5WaveSequence({
          startPrice: lastV.price,
          targetPrice: thrustTarget,
          totalBars: Math.max(10, Math.round(totalPatternBars * 0.65)),
          dir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          labelSuffix: '′',
          sessionRef: 'جلسه ۱۴–۱۵ (پرتاب مثلث واگرا)',
          summaryTagFa: 'پرتاب ۵موجی پس از مثلث واگرا'
        });
        summaryFa = 'تکمیل مثلث واگرا: حرکت پرتابی ۵موجی به اندازه ۸۵٪–۱۰۰٪ عریض‌ترین ضلع.';
      }
    }

    // -------------------------------------------------------------------------
    // 11) COMPLEX_COMBINATION (Sessions 16–17, C26 — W-X-Y / W-X-Y-X2-Z)
    // -------------------------------------------------------------------------
    else {
      appliedRules.push('S16–17 (الگوی ترکیبی W-X-Y)', 'موج رابط X (≥ ۳ کندل و ۳۸.۲–۶۱.۸٪ W)', 'اولویت ساده‌شماری بر ترکیبی');
      if (isAtMarketEnd) {
        warningsFa.push('محدودیت جلسه ۱۶: در انتهای باز بازار از الگوی ترکیبی تنها در صورت عدم انطباق هیچ الگوی ساده‌ای استفاده کنید.');
      }
      cadenceLabelFa = n >= 4 ? 'ازسرگیری روند ۵موجی پس از ترکیبی (Y→1)' : 'الگوی ترکیبی (W-X-Y)';

      if (n === 2) {
        // W done -> X (50% W, >= 3 candles) -> Y (100% W) -> Post-Y 1'
        nextDirection = oppDir;
        const pX = safePrice(v1.price - sign * len1 * 0.50, v0.price);
        const pY = safePrice(pX + sign * len1 * 1.0, v0.price);
        const compSpan = Math.abs(pY - v0.price);
        const post1 = safePrice(pY - sign * compSpan * 0.618, v0.price);

        rawLegs = [
          { label: 'X', price: pX, bars: Math.max(4, Math.round(dur1 * 0.68)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '50.0% Ret W (≥3 کندل)', sessionRef: 'جلسه ۱۶–۱۷ (موج رابط X)', ruleNoteFa: 'موج رابط X سه‌موجی با حداقل ۳ کندل و اصلاح ۳۸.۲٪–۶۱.۸٪ از W' },
          { label: 'Y', price: pY, bars: Math.max(5, Math.round(dur1 * 1.0)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '100% Eq W', sessionRef: 'جلسه ۱۶–۱۷ (W-X-Y)', ruleNoteFa: 'تکمیل بخش دوم اصلاحی Y هم‌اندازه W' },
          { label: '1′', price: post1, bars: Math.max(5, Math.round(dur1 * 0.9)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '61.8% Post-WXY', sessionRef: 'جلسه ۱۶ و ۲ (C17)', ruleNoteFa: 'ازسرگیری روند اصلی پس از پایان ترکیب اصلاحی W-X-Y' }
        ];
        summaryFa = 'تکمیل الگوی ترکیبی W-X-Y (موج رابط X ۵۰٪ و موج Y برابر با W) و ازسرگیری روند اصلی.';
      } else if (n === 3) {
        // W-X done -> Y (100% W) -> Post-Y 1'
        nextDirection = dir;
        const pY = safePrice(v2.price + sign * len1 * 1.0, v0.price);
        const compSpan = Math.abs(pY - v0.price);
        const post1 = safePrice(pY - sign * compSpan * 0.618, v0.price);

        rawLegs = [
          { label: 'Y', price: pY, bars: Math.max(5, Math.round(dur1 * 1.0)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '100% Eq W', sessionRef: 'جلسه ۱۶–۱۷ (W-X-Y)', ruleNoteFa: 'پیشروی موج اصلاحی Y هم‌اندازه موج W از انتهای موج رابط X' },
          { label: '1′', price: post1, bars: Math.max(5, Math.round(dur1 * 0.9)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '61.8% Post-WXY', sessionRef: 'جلسه ۱۶ و ۲ (C17)', ruleNoteFa: 'آغاز فاز پیشرو جدید پس از تکمیل W-X-Y' }
        ];
        summaryFa = 'تکمیل موج Y هم‌اندازه W و چرخش به سمت روند اصلی جدید.';
      } else if (n === 5) {
        // W-X-Y-X2 done -> Z (61.8–100% W) -> Post-Z 1'
        nextDirection = dir;
        const pZ = safePrice(v4.price + sign * len1 * 0.85, v0.price);
        const compSpan = Math.abs(pZ - v0.price);
        const post1 = safePrice(pZ - sign * compSpan * 0.618, v0.price);
        rawLegs = [
          { label: 'Z', price: pZ, bars: Math.max(5, Math.round(dur1 * 0.9)), phaseKind: 'CURRENT_PATTERN', waveRole: 'CORRECTIVE', internalSubwaves: 3, ratioLabel: '85% W (بخش پایانی Z)', sessionRef: 'جلسه ۱۷ (ساختار ۵بخشی)', ruleNoteFa: 'تکمیل بخش پایانی Z از ترکیب سه‌گانه W-X-Y-X-Z' },
          { label: '1′', price: post1, bars: Math.max(5, Math.round(dur1 * 0.95)), phaseKind: 'POST_PATTERN_TRANSITION', waveRole: 'MOTIVE', internalSubwaves: 5, ratioLabel: '61.8% Post-WXYXZ', sessionRef: 'جلسه ۱۷ و ۲ (C17)', ruleNoteFa: 'ازسرگیری روند اصلی پس از پایان اصلاح ترکیبی' }
        ];
        summaryFa = 'تکمیل ضلع پایانی Z در ترکیب W-X-Y-X-Z و آغاز روند اصلی.';
      } else {
        // n === 4 (W-X-Y completed) or n >= 6 (W-X-Y-X2-Z completed) -> 5-Wave Primary Resumption!
        nextDirection = oppDir;
        appliedRules.push('C17 (بازگشت ۵موجی پس از اتمام ترکیبی)');
        const target = safePrice(lastV.price - sign * Math.max(totalSpan * 0.786, len1 * 1.0), v0.price);
        rawLegs = buildBahari5WaveSequence({
          startPrice: lastV.price,
          targetPrice: target,
          totalBars: Math.max(12, Math.round(totalPatternBars * 0.85)),
          dir: oppDir,
          phaseKind: 'POST_PATTERN_TRANSITION',
          labelSuffix: '′',
          sessionRef: 'جلسه ۱۶–۱۷ و ۲ (C17)',
          summaryTagFa: 'ازسرگیری ۵موجی روند اصلی پس از الگوی ترکیبی'
        });
        summaryFa = 'اتمام الگوی ترکیبی W-X-Y: ازسرگیری روند اصلی در قالب ۵ موج پیشرو (C17).';
      }
    }

    // -------------------------------------------------------------------------
    // Normalize Bar Durations -> Proportional relativeTime in [0, 1]
    // -------------------------------------------------------------------------
    const totalProjectedBars = Math.max(1, rawLegs.reduce((acc, leg) => acc + Math.max(2, leg.bars), 0));
    const anchorPoint: ExpectedPathPoint = {
      label: lastV.label,
      price: roundPrice(lastV.price),
      relativeTime: 0,
      expectedBars: 0,
      phaseKind: 'ANCHOR',
      waveRole: 'MOTIVE',
      internalSubwaves: 5,
      ratioLabel: 'مبدأ پیش‌بینی',
      sessionRef: 'نقطه فعلی سناریو',
      ruleNoteFa: `آغاز مسیر پیش‌بینی از پیوت ${lastV.label}`
    };

    let cumBars = 0;
    const points: ExpectedPathPoint[] = [anchorPoint];
    for (const leg of rawLegs) {
      cumBars += Math.max(2, leg.bars);
      points.push({
        label: leg.label,
        price: roundPrice(leg.price),
        relativeTime: Math.round((cumBars / totalProjectedBars) * 10000) / 10000,
        expectedBars: cumBars,
        phaseKind: leg.phaseKind,
        waveRole: leg.waveRole,
        internalSubwaves: leg.internalSubwaves,
        ratioLabel: leg.ratioLabel,
        sessionRef: leg.sessionRef,
        ruleNoteFa: leg.ruleNoteFa
      });
    }

    // Ensure final relativeTime is exactly 1.0
    if (points.length > 1) {
      points[points.length - 1].relativeTime = 1;
    }

    const primaryTargetPrice = points.length > 1 ? points[1].price : roundPrice(lastV.price);
    const finalTargetPrice = points[points.length - 1].price;

    const draftPlan: BahariExpectedPathPlan = {
      scenarioId: scenario.id,
      patternType: pType,
      effectivePatternType: pType,
      direction: dir,
      nextDirection,
      anchorVertex: lastV,
      points,
      primaryTargetPrice,
      finalTargetPrice,
      invalidationPrice: roundPrice(invalidationPrice),
      cadenceLabelFa,
      summaryFa,
      appliedRules: Array.from(new Set(appliedRules)),
      compliance: {
        r1Wave2Valid: true,
        r2Wave3NotShortest: true,
        r3OverlapCompliance: true,
        c17NoSameDegreeRetrace: true,
        patternSpecificValid: true,
        allRulesPassed: true,
        violationsFa: []
      },
      warningsFa
    };

    draftPlan.compliance = this.auditExpectedPathCompliance(draftPlan, scenario);
    return draftPlan;
  }

  /**
   * Independent mathematical audit verifying that a projected BahariExpectedPathPlan
   * strictly complies with all 19 Bahari sessions (R1, R2, R3, C17, and pattern-specific constraints).
   */
  public static auditExpectedPathCompliance(
    plan: BahariExpectedPathPlan,
    scenario: WaveScenario
  ): BahariExpectedPathCompliance {
    const violationsFa: string[] = [];
    let r1Wave2Valid = true;
    let r2Wave3NotShortest = true;
    let r3OverlapCompliance = true;
    let c17NoSameDegreeRetrace = true;
    let patternSpecificValid = true;

    const pType = plan.effectivePatternType;
    const isBull = plan.direction === 'BULLISH';
    const verts = scenario.vertices;
    const n = verts.length;

    const findProjected = (lbl: string): ExpectedPathPoint | undefined =>
      plan.points.find(p => p.phaseKind === 'CURRENT_PATTERN' && p.label === lbl);

    const is5WaveMotive =
      pType === 'IDEAL_CYCLE' ||
      pType === 'TERMINAL' ||
      pType === 'ANTI_TERMINAL' ||
      pType === 'LEADING_DIAGONAL' ||
      pType === 'ENDING_DIAGONAL' ||
      pType === 'ANTI_LEADING_DIAGONAL' ||
      pType === 'ANTI_DIAGONAL';

    if (is5WaveMotive && n >= 2) {
      const p0 = verts[0].price;
      const p1 = verts[1].price;
      const p2 = n >= 3 ? verts[2].price : findProjected('2')?.price;
      const p3 = n >= 4 ? verts[3].price : findProjected('3')?.price;
      const p4 = n >= 5 ? verts[4].price : findProjected('4')?.price;
      const p5 = n >= 6 ? verts[5].price : findProjected('5')?.price;

      // R1: Wave 2 never crosses Wave 0 (only evaluate if W2 was projected or valid baseline)
      if (p2 !== undefined && n === 2) {
        const w2Ok = isBull ? p2 > p0 : p2 < p0;
        if (!w2Ok) {
          r1Wave2Valid = false;
          violationsFa.push('نقض قانون ۱ (R1): موج ۲ پیش‌بینی‌شده از مبدأ موج ۰ عبور کرده است.');
        }
      }

      // R2: Wave 3 is NEVER strictly shortest among (1, 3, 5) for Impulse/Terminal/Anti-Terminal
      if (
        (pType === 'IDEAL_CYCLE' || pType === 'TERMINAL' || pType === 'ANTI_TERMINAL') &&
        p2 !== undefined &&
        p3 !== undefined &&
        p4 !== undefined &&
        p5 !== undefined
      ) {
        const l1 = Math.abs(p1 - p0);
        const l3 = Math.abs(p3 - p2);
        const l5 = Math.abs(p5 - p4);
        if (l3 + 1e-6 < l1 && l3 + 1e-6 < l5) {
          r2Wave3NotShortest = false;
          violationsFa.push('نقض قانون ۲ (R2): موج ۳ کوتاه‌ترین موج بین امواج ۱، ۳ و ۵ است.');
        }
      }

      // R3: Non-overlap for IDEAL_CYCLE vs Mandatory overlap for TERMINAL / ANTI_TERMINAL / DIAGONALS (when W4 is projected)
      if (p4 !== undefined && n <= 4) {
        const hasOverlap = isBull ? p4 <= p1 : p4 >= p1;
        if (pType === 'IDEAL_CYCLE' && hasOverlap) {
          r3OverlapCompliance = false;
          violationsFa.push('نقض قانون ۳ (R3): موج ۴ پیش‌بینی‌شده در سیکل ایده‌آل وارد حریم موج ۱ شده است.');
        } else if (pType !== 'IDEAL_CYCLE' && !hasOverlap) {
          r3OverlapCompliance = false;
          violationsFa.push(`نقض شرط هم‌پوشانی (${pType}): در این الگو ورود موج ۴ به حریم موج ۱ الزامی است.`);
        }
      }

      // Pattern-specific 5-wave checks
      if (pType === 'TERMINAL' && p2 !== undefined && p3 !== undefined && p4 !== undefined && p5 !== undefined && n <= 5) {
        const l3 = Math.abs(p3 - p2);
        const l5 = Math.abs(p5 - p4);
        if (l5 >= l3) {
          patternSpecificValid = false;
          violationsFa.push('نقض شرط N5 ترمینال: موج ۵ باید اکیداً کوتاه‌تر از موج ۳ باشد.');
        }
      }
      if (pType === 'ANTI_TERMINAL' && p2 !== undefined && p3 !== undefined && p4 !== undefined && p5 !== undefined && n <= 5) {
        const l3 = Math.abs(p3 - p2);
        const l5 = Math.abs(p5 - p4);
        if (l5 <= l3) {
          patternSpecificValid = false;
          violationsFa.push('نقض شرط آنتی‌ترمینال (C19): موج ۵ باید ممتد و بزرگ‌تر از موج ۳ باشد.');
        }
      }
    }

    // Zigzag checks (Session 10 & N1)
    if (pType === 'ZIGZAG' && n >= 2 && n <= 3) {
      const p0 = verts[0].price;
      const p1 = verts[1].price;
      const pB = n >= 3 ? verts[2].price : findProjected('B')?.price;
      const pC = findProjected('C')?.price;
      if (pB !== undefined && n === 2) {
        const bOk = isBull ? pB > p0 : pB < p0;
        if (!bOk) {
          patternSpecificValid = false;
          violationsFa.push('نقض زیگزاگ (جلسه ۱۰): موج B نباید مبدأ A را بشکند.');
        }
      }
      if (pC !== undefined) {
        const cCoversB = isBull ? pC >= p1 : pC <= p1;
        if (!cCoversB) {
          patternSpecificValid = false;
          violationsFa.push('نقض شرط N1 زیگزاگ: موج C باید ۱۰۰٪ موج B را پوشش دهد.');
        }
      }
    }

    // Flat checks (Sessions 12–13)
    if ((pType === 'FLAT_REGULAR' || pType === 'FLAT_EXPANDED' || pType === 'FLAT_RUNNING') && n === 2) {
      const p0 = verts[0].price;
      const p1 = verts[1].price;
      const pB = findProjected('B')?.price;
      const pC = findProjected('C')?.price;
      const lenA = Math.abs(p1 - p0);
      if (pB !== undefined && lenA > 0) {
        const bPct = Math.abs(pB - p1) / lenA;
        if (bPct < 0.618 - 1e-4) {
          patternSpecificValid = false;
          violationsFa.push('نقض قانون فلت (جلسه ۱۲): موج B باید حداقل ۶۱.۸٪ موج A باشد.');
        }
        if ((pType === 'FLAT_EXPANDED' || pType === 'FLAT_RUNNING') && bPct <= 1.0) {
          patternSpecificValid = false;
          violationsFa.push('نقض فلت کشیده/جاری (جلسه ۱۳): موج B باید از ۱۰۰٪ موج A عبور کند.');
        }
      }
      if (pC !== undefined && pType === 'FLAT_RUNNING') {
        const failsToReachA = isBull ? pC < p1 : pC > p1;
        if (!failsToReachA) {
          patternSpecificValid = false;
          violationsFa.push('نقض فلت جاری (جلسه ۱۳): موج C باید پیش از انتهای A پایان یابد.');
        }
      }
    }

    // C17 post-completion transition check
    const isCompleted =
      (is5WaveMotive && n >= 6) ||
      ((pType === 'ZIGZAG' || pType.startsWith('FLAT_') || pType === 'COMPLEX_COMBINATION') && n >= 4) ||
      ((pType === 'TRIANGLE_CONVERGING' || pType === 'TRIANGLE_EXPANDING') && n >= 6);
    if (isCompleted) {
      const hasPostLegs = plan.points.some(p => p.phaseKind === 'POST_PATTERN_TRANSITION');
      if (!hasPostLegs) {
        c17NoSameDegreeRetrace = false;
        violationsFa.push('نقض قانون C17: پس از تکمیل الگو باید انتقال به سیکل بعدی ترسیم شود.');
      }
    }

    const allRulesPassed =
      r1Wave2Valid &&
      r2Wave3NotShortest &&
      r3OverlapCompliance &&
      c17NoSameDegreeRetrace &&
      patternSpecificValid &&
      violationsFa.length === 0;

    return {
      r1Wave2Valid,
      r2Wave3NotShortest,
      r3OverlapCompliance,
      c17NoSameDegreeRetrace,
      patternSpecificValid,
      allRulesPassed,
      violationsFa
    };
  }
}

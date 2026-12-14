/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TopDownPipelineEngine:
 * Unified 11-Step Top-Down Wave-Counting Pipeline & 15 Edge-Case Boundary Tables Auditor.
 * Executes Steps 0..11 deterministically within the <500ms performance budget (Table 15).
 */

import {
  Candle,
  PatternFamily,
  PipelinePriorityCandidate,
  PipelineStepResult,
  PipelineStepStatus,
  TopDownPipelineReport,
  TriggeredEdgeCase,
  WaveDegree,
  WaveDirection,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import { PatternEngines } from './patternEngines';
import { FractalEngine, DEGREE_CONFIGS, getDegreeForTimeframe } from './fractalEngine';
import { RulesEngine, PATTERN_LABELS_FA } from './rulesEngine';
import { TargetProjectionEngine } from './targetProjectionEngine';
import { PivotDetector, PivotPoint, getPivotWindowForTimeframe } from './pivotDetector';

const PRIORITY_TIER_NAMES_FA: Record<number, string> = {
  1: 'اولویت ۱ — سیکل ایده‌آل (Ideal)',
  2: 'اولویت ۲ — الگوی قطر (Diagonal)',
  3: 'اولویت ۳ — ترمینال / آنتی‌سیکل',
  4: 'اولویت ۴ — زیگزاگ ساده (Zigzag)',
  5: 'اولویت ۵ — فلت اصلاحی (Flat)',
  6: 'اولویت ۶ — مثلث (Triangle)',
  7: 'اولویت ۷ — الگوی ترکیبی (آخرین انتخاب)'
};

export interface CoarseCycleCandidate {
  id: string;
  vertices: WaveVertex[];
  candidateHint: 'ideal' | 'terminal' | 'anti_terminal' | 'anti_cycle' | 'diagonal' | 'zigzag' | 'flat' | 'triangle' | 'complex';
  direction: WaveDirection;
  isAlternating: boolean;
  violatesRule1: boolean;
  violatesRule3: boolean;
}

export interface CycleValidationOutput {
  valid: boolean;
  alternative: boolean;
  patternType: PatternFamily | null;
  priorityTier: number;
  confidence: number;
  reasonFa: string;
}

export interface CoarseWaveCountResult {
  bestScenario: WaveScenario | null;
  scenarios: WaveScenario[];
  bestCycle: CoarseCycleCandidate | null;
  windowUsed: number;
  pivots: PivotPoint[];
  nonAlternatingSkipped: number;
  candidateCount: number;
  selectedPattern: PatternFamily | null;
  selectedPriorityRank: number | null;
  confidence: number;
  boundaryFlags: string[];
  error?: string;
}

/**
 * Step 0.2 (Guide): Select start timeframe from historical span.
 * < 6 months => 1D, 6m..5y (or >10y compressed monthly) => 1W, 5y..10y => 1M.
 */
export function selectStartTimeframe(
  candles: Candle[],
  availableTimeframes: string[] = ['1M', '1W', '1D', '4H', '1H', '15M']
): '1M' | '1W' | '1D' {
  if (!candles || candles.length < 2) {
    return availableTimeframes.includes('1D') ? '1D' : '1W';
  }
  const days = Math.max(1, (candles[candles.length - 1].timestamp - candles[0].timestamp) / 86400_000);
  let target: '1M' | '1W' | '1D' = '1W';
  if (days < 180) {
    target = '1D';
  } else if (days <= 365 * 5) {
    target = '1W';
  } else if (days <= 365 * 10) {
    target = '1M';
  } else {
    target = '1W';
  }
  if (availableTimeframes.includes(target)) return target;
  if (availableTimeframes.includes('1W')) return '1W';
  if (availableTimeframes.includes('1D')) return '1D';
  return '1M';
}

/**
 * Step 0.3 (Guide): Maximum degree depth per timeframe & market.
 */
export function getMaxDegree(
  timeframe: string,
  marketType: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX' = 'CRYPTO'
): number {
  return FractalEngine.getSpecMaxDegrees(timeframe, marketType);
}

/**
 * Step 1.1 (Guide): Locate global low (or global high in bearish) index.
 */
export function findAbsoluteBottom(
  candles: Candle[],
  direction: WaveDirection = 'BULLISH'
): number | null {
  if (!candles || candles.length === 0) return null;
  let extremeIdx = 0;
  let extremePrice = direction === 'BULLISH' ? candles[0].low : candles[0].high;
  for (let i = 1; i < candles.length; i++) {
    const val = direction === 'BULLISH' ? candles[i].low : candles[i].high;
    if ((direction === 'BULLISH' && val < extremePrice) || (direction === 'BEARISH' && val > extremePrice)) {
      extremePrice = val;
      extremeIdx = i;
    }
  }
  return extremeIdx;
}

/**
 * Step 1.2 & 1.3 (Guide): Validate that absolute bottom is truly formed (>=5 bars buffer, not broken post[10..]).
 */
export function validateAbsoluteBottom(
  candles: Candle[],
  bottomIdx: number | null,
  direction: WaveDirection = 'BULLISH'
): { valid: boolean; reason: string; boundaryCode?: '1.1' | '1.2' | 'NO_DATA' } {
  if (bottomIdx === null || !candles[bottomIdx] || bottomIdx === 0) {
    return { valid: false, reason: 'No data before bottom; cannot validate', boundaryCode: 'NO_DATA' };
  }
  if (bottomIdx < 5) {
    return { valid: false, reason: 'Bottom too close to start; possible incomplete data', boundaryCode: '1.1' };
  }
  const postBottom = candles.slice(bottomIdx);
  if (postBottom.length > 20) {
    const baseExtreme = direction === 'BULLISH' ? candles[bottomIdx].low : candles[bottomIdx].high;
    const broken = postBottom.slice(10).some(c =>
      direction === 'BULLISH' ? c.low < baseExtreme * 0.9999 : c.high > baseExtreme * 1.0001
    );
    if (broken) {
      return { valid: false, reason: 'Bottom broken; new bottom formed', boundaryCode: '1.2' };
    }
  }
  const refPrice = direction === 'BULLISH' ? candles[bottomIdx].low : candles[bottomIdx].high;
  return {
    valid: true,
    reason: `Absolute bottom at index ${bottomIdx} (price=${refPrice})`
  };
}

/**
 * Step 2.2 (Guide): Optimal window pivot detection (1M=3, 1W=4, 1D=5, 4H=6, 1H=8) with compact-slice fallback.
 */
export function findOptimalPivots(
  candles: Candle[],
  timeframe: string = '1D'
): { pivots: PivotPoint[]; windowUsed: number } {
  const optimalWin = getPivotWindowForTimeframe(timeframe);
  if (candles.length < 5) return { pivots: [], windowUsed: optimalWin };
  const effectiveWin = Math.max(1, Math.min(optimalWin, Math.floor((candles.length - 1) / 4)));
  let pivots = PivotDetector.detectPivots(candles, effectiveWin, effectiveWin, 0.75);
  if (pivots.length < 4 && effectiveWin > 2) {
    pivots = PivotDetector.detectPivots(candles, 2, 2, 0.45);
  }
  if (pivots.length < 4) {
    pivots = PivotDetector.detectPivots(candles, 1, 1, 0.25);
  }
  return { pivots, windowUsed: optimalWin };
}

function arePivotsAlternating(points: PivotPoint[]): boolean {
  for (let i = 1; i < points.length; i++) {
    if (points[i].type === points[i - 1].type) return false;
  }
  return true;
}

/**
 * Step 2.3 (Guide): Build alternating cycle candidates from pivots, detecting Rule 1 & Rule 3 violations.
 */
export function buildCycleCandidates(
  pivots: PivotPoint[],
  candles: Candle[],
  direction: WaveDirection = 'BULLISH'
): { candidates: CoarseCycleCandidate[]; nonAlternatingSkipped: number } {
  const candidates: CoarseCycleCandidate[] = [];
  let nonAlternatingSkipped = 0;

  if (pivots.length < 4) {
    return { candidates, nonAlternatingSkipped };
  }

  // Deduplicate consecutive identical-type pivots into alternating peaks when checking candidate slices
  const alternatingStream: PivotPoint[] = [];
  for (const p of pivots) {
    const prev = alternatingStream[alternatingStream.length - 1];
    if (!prev) {
      alternatingStream.push(p);
    } else if (prev.type === p.type) {
      nonAlternatingSkipped++;
      const better =
        (p.type === 'HIGH' && p.price > prev.price) || (p.type === 'LOW' && p.price < prev.price);
      if (better) {
        alternatingStream[alternatingStream.length - 1] = p;
      }
    } else {
      alternatingStream.push(p);
    }
  }

  // Also check raw pivot windows for non-alternation audit count
  for (let i = 0; i <= pivots.length - 6; i++) {
    if (!arePivotsAlternating(pivots.slice(i, i + 6))) {
      nonAlternatingSkipped++;
    }
  }

  const windowSizes = [8, 6, 4].filter(sz => alternatingStream.length >= sz);
  const labelSets: Record<number, string[]> = {
    8: ['0', '1', '2', '3', '4', '5', 'A', 'B'],
    6: ['0', '1', '2', '3', '4', '5'],
    4: ['0', 'A', 'B', 'C']
  };

  for (const sz of windowSizes) {
    const step = alternatingStream.length > sz + 8 ? 2 : 1;
    for (let i = 0; i <= alternatingStream.length - sz; i += step) {
      const slice = alternatingStream.slice(i, i + sz);
      if (!arePivotsAlternating(slice)) continue;
      const expectedFirst = direction === 'BULLISH' ? 'LOW' : 'HIGH';
      if (slice[0].type !== expectedFirst && sz >= 6) continue;

      const labels = labelSets[sz];
      const vertices: WaveVertex[] = slice.map((p, idx) => ({
        label: labels[idx] || String(idx),
        price: p.price,
        timestamp: p.timestamp ?? candles[p.index]?.timestamp ?? 0,
        candleIndex: p.index,
        isConfirmed: idx < sz - 1
      }));

      const isBull = direction === 'BULLISH';
      const p0 = vertices[0].price;
      const p1 = vertices[1].price;
      const p2 = vertices[2].price;
      const violatesRule1 = isBull ? p2 <= p0 : p2 >= p0;
      const violatesRule3 =
        vertices.length >= 5 && (isBull ? vertices[4].price <= p1 : vertices[4].price >= p1);

      let candidateHint: CoarseCycleCandidate['candidateHint'] = sz === 4 ? 'zigzag' : 'ideal';
      if (sz >= 6) {
        if (violatesRule1) {
          candidateHint = 'anti_cycle';
        } else if (violatesRule3) {
          const w3Len = Math.abs(vertices[3].price - p2);
          const w5Len = Math.abs(vertices[5].price - vertices[4].price);
          candidateHint = w5Len < w3Len ? 'terminal' : 'anti_terminal';
        }
      }

      candidates.push({
        id: `coarse_${sz}_${i}`,
        vertices,
        candidateHint,
        direction,
        isAlternating: true,
        violatesRule1,
        violatesRule3
      });

      if (sz === 6 && !violatesRule1) {
        const triLabels = ['0', 'A', 'B', 'C', 'D', 'E'];
        const triVertices: WaveVertex[] = slice.map((p, idx) => ({
          label: triLabels[idx] || String(idx),
          price: p.price,
          timestamp: p.timestamp ?? candles[p.index]?.timestamp ?? 0,
          candleIndex: p.index,
          isConfirmed: idx < sz - 1
        }));
        const spanA = Math.abs(triVertices[1].price - triVertices[0].price);
        const spanC = Math.abs(triVertices[3].price - triVertices[2].price);
        const spanE = Math.abs(triVertices[5].price - triVertices[4].price);
        const looksTriangle = (spanA >= spanC && spanC >= spanE) || (spanA <= spanC && spanC <= spanE);
        if (looksTriangle) {
          candidates.push({
            id: `coarse_tri6_${i}`,
            vertices: triVertices,
            candidateHint: 'triangle',
            direction,
            isAlternating: true,
            violatesRule1: false,
            violatesRule3: false
          });
        }
      }

      if (candidates.length >= 24) break;
    }
    if (candidates.length >= 24) break;
  }

  return { candidates, nonAlternatingSkipped };
}

/**
 * Step 2.4 (Guide): Validate a cycle candidate using the strict 7-tier Bahari priority hierarchy:
 * 1. Ideal (0.9) -> 2. Diagonal (0.8) -> 3. Terminal (0.8) / Anti-Terminal (0.78) / Anti-Cycle (0.75)
 * -> 4. Zigzag (0.7) -> 5. Flat (0.65) -> 6. Triangle (0.7) -> 7. Complex (0.5)
 */
export function validateCycleCandidate(
  candidate: CoarseCycleCandidate,
  candles: Candle[] = []
): CycleValidationOutput {
  if (!candidate.isAlternating) {
    return {
      valid: false,
      alternative: false,
      patternType: null,
      priorityTier: 99,
      confidence: 0,
      reasonFa: 'Non-alternating pivots'
    };
  }

  const orderedPatterns: Array<{ pattern: PatternFamily; tier: number; baseConf: number }> =
    candidate.vertices.length >= 6
      ? candidate.candidateHint === 'triangle'
        ? [
            { pattern: 'TRIANGLE_CONVERGING', tier: 6, baseConf: 0.7 },
            { pattern: 'TRIANGLE_EXPANDING', tier: 6, baseConf: 0.68 }
          ]
        : [
            { pattern: 'IDEAL_CYCLE', tier: 1, baseConf: 0.95 },
            { pattern: 'LEADING_DIAGONAL', tier: 2, baseConf: 0.85 },
            { pattern: 'ENDING_DIAGONAL', tier: 2, baseConf: 0.85 },
            { pattern: 'TERMINAL', tier: 3, baseConf: 0.8 },
            { pattern: 'ANTI_TERMINAL', tier: 3, baseConf: 0.78 },
            { pattern: 'ANTI_CYCLE', tier: 3, baseConf: 0.75 },
            { pattern: 'ZIGZAG', tier: 4, baseConf: 0.7 },
            { pattern: 'FLAT_REGULAR', tier: 5, baseConf: 0.65 },
            { pattern: 'TRIANGLE_CONVERGING', tier: 6, baseConf: 0.7 },
            { pattern: 'TRIANGLE_EXPANDING', tier: 6, baseConf: 0.68 },
            { pattern: 'COMPLEX_COMBINATION', tier: 7, baseConf: 0.5 }
          ]
      : [
          { pattern: 'ZIGZAG', tier: 4, baseConf: 0.7 },
          { pattern: 'FLAT_REGULAR', tier: 5, baseConf: 0.65 },
          { pattern: 'FLAT_EXPANDED', tier: 5, baseConf: 0.63 },
          { pattern: 'TRIANGLE_CONVERGING', tier: 6, baseConf: 0.7 },
          { pattern: 'TRIANGLE_EXPANDING', tier: 6, baseConf: 0.68 },
          { pattern: 'COMPLEX_COMBINATION', tier: 7, baseConf: 0.5 }
        ];

  const passing: Array<{
    item: { pattern: PatternFamily; tier: number; baseConf: number };
    validityScore: number;
  }> = [];

  for (const item of orderedPatterns) {
    const val = RulesEngine.validateStructure(
      item.pattern,
      candidate.vertices,
      candidate.direction,
      'ROOT',
      '',
      candles,
      { skipUnifiedDetection: true, skipSequenceValidation: true }
    );
    const hardPass = val.rules.filter(r => r.type === 'HARD').every(r => r.passed);
    if (hardPass && val.validityScore >= 60) {
      passing.push({ item, validityScore: val.validityScore });
    }
  }

  if (passing.length > 0) {
    passing.sort((a, b) => {
      const scoreDiff = b.validityScore - a.validityScore;
      if (Math.abs(scoreDiff) >= 12) return scoreDiff;
      if (a.item.tier !== b.item.tier) return a.item.tier - b.item.tier;
      return scoreDiff;
    });
    const best = passing[0];
    return {
      valid: true,
      alternative: best.item.tier > 1,
      patternType: best.item.pattern,
      priorityTier: best.item.tier,
      confidence: best.item.baseConf,
      reasonFa: `تطابق با ${PATTERN_LABELS_FA[best.item.pattern]} در رده اولویت ${best.item.tier}`
    };
  }

  return {
    valid: false,
    alternative: false,
    patternType: null,
    priorityTier: 99,
    confidence: 0,
    reasonFa: 'No valid pattern matched candidate pivots'
  };
}

/**
 * Step 2.1 (Guide): Coarse Wave Counting starting from Absolute Bottom using TF-optimal pivot window & 7-tier priority.
 */
export function coarseWaveCount(
  candles: Candle[],
  bottomIdx: number = 0,
  maxDegree: number = 4,
  timeframe: string = '1D',
  direction: WaveDirection = 'BULLISH',
  existingScenarios?: WaveScenario[]
): CoarseWaveCountResult {
  const safeStart = Math.max(0, Math.min(Math.max(0, candles.length - 1), bottomIdx));
  const slice = candles.slice(safeStart);
  const boundaryFlags: string[] = [];

  if (slice.length < 10) {
    boundaryFlags.push('2.1:Insufficient pivots');
    return {
      bestScenario: null,
      scenarios: [],
      bestCycle: null,
      windowUsed: getPivotWindowForTimeframe(timeframe),
      pivots: [],
      nonAlternatingSkipped: 0,
      candidateCount: 0,
      selectedPattern: null,
      selectedPriorityRank: null,
      confidence: 0,
      boundaryFlags,
      error: 'Insufficient data for coarse wave counting'
    };
  }

  const { pivots: localPivots, windowUsed } = findOptimalPivots(slice, timeframe);
  const pivots: PivotPoint[] = localPivots.map(p => ({ ...p, index: p.index + safeStart }));

  if (pivots.length < 8) {
    boundaryFlags.push('2.1:Insufficient pivots (< 8)');
  }

  const { candidates, nonAlternatingSkipped } = buildCycleCandidates(pivots, candles, direction);
  if (nonAlternatingSkipped > 0) {
    boundaryFlags.push('2.2:Non-alternating pivots skipped');
  }

  const degree: WaveDegree =
    maxDegree <= 2 ? 'SUPER_CYCLE' : maxDegree === 3 ? 'CYCLE' : getDegreeForTimeframe(timeframe);

  const scored: Array<{ cand: CoarseCycleCandidate; val: CycleValidationOutput }> = [];
  for (const cand of candidates) {
    const val = validateCycleCandidate(cand, candles);
    if (val.valid || val.alternative) {
      scored.push({ cand, val });
    }
  }

  scored.sort((a, b) => {
    if (a.val.priorityTier !== b.val.priorityTier) return a.val.priorityTier - b.val.priorityTier;
    return b.val.confidence - a.val.confidence;
  });

  const bestEntry = scored[0] || null;
  if (bestEntry?.val.patternType === 'TERMINAL') boundaryFlags.push('2.6:Terminal (Rule 3 + short W5)');
  if (bestEntry?.val.patternType === 'ANTI_TERMINAL') boundaryFlags.push('2.7:Anti-Terminal (Rule 3 + long W5)');
  if (bestEntry?.val.patternType === 'ANTI_CYCLE') boundaryFlags.push('2.8:Anti-Cycle (Rule 1 + 3-5)');
  if (bestEntry?.val.patternType?.includes('DIAGONAL')) boundaryFlags.push('2.3:Diagonal priority 2');
  if (bestEntry?.val.patternType === 'COMPLEX_COMBINATION') boundaryFlags.push('2.5:Complex priority 7 fallback');

  // Build full WaveScenario list (always fallback cleanly to RulesEngine.generateCandidateScenarios if sparse)
  const scenarioMap = new Map<string, WaveScenario>();
  scored.slice(0, 3).forEach((entry, idx) => {
    const pType = entry.val.patternType!;
    const structVal = RulesEngine.validateStructure(pType, entry.cand.vertices, direction, 'ROOT', '', candles);
    const sc: WaveScenario = {
      id: `coarse_${pType}_${idx}`,
      name: `${PATTERN_LABELS_FA[pType]} (درشت‌شمارش گام ۲)`,
      color: idx === 0 ? '#06b6d4' : idx === 1 ? '#10b981' : '#f59e0b',
      isPrimary: idx === 0,
      isLocked: false,
      isSelectedForTree: idx === 0,
      isPartial: entry.cand.vertices.length < 6,
      patternType: pType,
      degree,
      direction,
      vertices: entry.cand.vertices,
      currentWave: entry.cand.vertices[entry.cand.vertices.length - 1]?.label || '5',
      completionPercentage: entry.cand.vertices.length >= 8 ? 100 : entry.cand.vertices.length >= 6 ? 85 : 60,
      validityScore: structVal.validityScore,
      idealnessScore: structVal.idealnessScore,
      confidenceScore: Math.round(entry.val.confidence * 100),
      invalidationPrice: structVal.invalidationPrice,
      targets: structVal.targets,
      rulesResults: structVal.rules,
      source: 'AI',
      timeframe
    };
    scenarioMap.set(sc.id, sc);
  });

  if (scenarioMap.size === 0) {
    const fallbackScenarios =
      existingScenarios && existingScenarios.length > 0
        ? existingScenarios
        : RulesEngine.generateCandidateScenarios(
            candles,
            timeframe,
            degree,
            safeStart,
            'ROOT',
            direction
          );
    fallbackScenarios.forEach((sc, idx) => {
      scenarioMap.set(sc.id || `fallback_${idx}`, { ...sc, isPrimary: idx === 0 });
    });
  }

  const scenarios = Array.from(scenarioMap.values());
  const bestScenario = scenarios.find(s => s.isPrimary) || scenarios[0] || null;

  return {
    bestScenario,
    scenarios,
    bestCycle: bestEntry?.cand || null,
    windowUsed,
    pivots,
    nonAlternatingSkipped,
    candidateCount: candidates.length,
    selectedPattern: bestEntry?.val.patternType || bestScenario?.patternType || null,
    selectedPriorityRank: bestEntry?.val.priorityTier || (bestScenario ? RulesEngine.getPatternPriorityRank(bestScenario.patternType) : null),
    confidence: bestEntry?.val.confidence ?? (bestScenario ? bestScenario.confidenceScore / 100 : 0),
    boundaryFlags
  };
}

export interface TopDownPipelineParams {
  candles: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  scenario: WaveScenario;
  scenarios?: WaveScenario[];
  marketType?: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  timeframe?: string;
  availableTimeframes?: string[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
}

export class TopDownPipelineEngine {
  /**
   * Complete Top-Down Wave-Counting Pipeline starting purely from raw multi-TF candles
   * (Guide full_wave_counting_pipeline):
   * Step 0 Validation & start TF -> Step 1 Absolute Bottom -> Step 2 Coarse Wave Count
   * -> Steps 3-5 Iterative Lower-TF Refinement & Degree Stop/Promotion -> Steps 6-11 Validation, Scenarios, PRZ/TMV, Entry & Trailing Stop.
   */
  public static executeFullPipeline(params: {
    candlesByTf: Record<string, Candle[]>;
    marketType?: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
    timeframe?: string;
    direction?: WaveDirection;
  }): TopDownPipelineReport {
    const {
      candlesByTf,
      marketType = 'CRYPTO',
      timeframe,
      direction = 'BULLISH'
    } = params;
    const availableTimeframes = Object.keys(candlesByTf).filter(k => (candlesByTf[k]?.length ?? 0) > 0);
    const refDaily = candlesByTf['1D'] || candlesByTf[timeframe || ''] || candlesByTf[availableTimeframes[0]] || [];
    const inputCheck = PatternEngines.validateInputData(refDaily, timeframe || '1D');
    const startTf = timeframe && availableTimeframes.includes(timeframe)
      ? timeframe
      : selectStartTimeframe(refDaily, availableTimeframes.length ? availableTimeframes : ['1D']);
    const startCandles = candlesByTf[startTf] || refDaily;
    const maxDeg = getMaxDegree(startTf, marketType);

    const bottomIdx = findAbsoluteBottom(startCandles, direction) ?? 0;
    const coarse = coarseWaveCount(startCandles, bottomIdx, maxDeg, startTf, direction);

    const fallbackVerts: WaveVertex[] =
      startCandles.length >= 2
        ? [
            {
              label: '0',
              price: startCandles[bottomIdx]?.low ?? startCandles[0].low,
              timestamp: startCandles[bottomIdx]?.timestamp ?? startCandles[0].timestamp,
              candleIndex: bottomIdx,
              isConfirmed: true
            },
            {
              label: '1',
              price: startCandles[startCandles.length - 1].high,
              timestamp: startCandles[startCandles.length - 1].timestamp,
              candleIndex: startCandles.length - 1,
              isConfirmed: false
            }
          ]
        : [];

    const primaryScenario: WaveScenario = coarse.bestScenario || {
      id: 'coarse_empty',
      name: 'سناریوی پایه درشت‌موج‌شماری',
      color: '#06b6d4',
      isPrimary: true,
      isLocked: false,
      isSelectedForTree: true,
      isPartial: true,
      patternType: 'IDEAL_CYCLE',
      degree: getDegreeForTimeframe(startTf),
      direction,
      vertices: fallbackVerts,
      currentWave: '1',
      completionPercentage: 20,
      validityScore: inputCheck.valid ? 65 : 0,
      idealnessScore: 60,
      confidenceScore: 55,
      invalidationPrice: fallbackVerts[0]?.price ?? 0,
      targets: [],
      rulesResults: [],
      source: 'AI',
      timeframe: startTf
    };

    const scenarioList = coarse.scenarios.length > 0 ? coarse.scenarios : [primaryScenario];
    const report = this.run({
      candles: startCandles,
      candlesByTf,
      scenario: primaryScenario,
      scenarios: scenarioList,
      marketType,
      timeframe: startTf,
      availableTimeframes: availableTimeframes.length ? availableTimeframes : ['1M', '1W', '1D', '4H', '1H', '15M']
    });

    const proj = TargetProjectionEngine.projectScenario(primaryScenario, startCandles, 'ROOT', '');
    return {
      ...report,
      fullPipelineOutput: {
        primaryScenario: coarse.bestScenario || primaryScenario,
        scenarios: scenarioList,
        przZones: proj.przZones,
        tmvSummary: proj.tmvSummary,
        error: !inputCheck.valid ? inputCheck.errors[0] : coarse.error
      }
    };
  }

  public static run(params: TopDownPipelineParams): TopDownPipelineReport {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const {
      candles,
      candlesByTf,
      scenario,
      scenarios = [scenario],
      marketType = 'CRYPTO',
      timeframe = scenario.timeframe || '1D',
      availableTimeframes = ['1M', '1W', '1D', '4H', '1H', '15M'],
      parentRole = 'ROOT',
      parentWaveLabel = ''
    } = params;

    const steps: PipelineStepResult[] = [];
    const allEdges: TriggeredEdgeCase[] = [];

    const pushEdge = (stepEdges: TriggeredEdgeCase[], edge: TriggeredEdgeCase) => {
      stepEdges.push(edge);
      allEdges.push(edge);
    };

    // ═══════════════════════════════════════════════════════
    // گام ۰: اعتبارسنجی داده ورودی (جدول ۱)
    // ═══════════════════════════════════════════════════════
    const step0Edges: TriggeredEdgeCase[] = [];
    const inputReport = PatternEngines.validateInputData(candles, timeframe);

    if (candles.length === 0) {
      pushEdge(step0Edges, {
        id: 'T1_0_2',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.2',
        sessionRef: 'جلسه ۵',
        conditionFa: 'تعداد کندل‌ها برابر صفر است',
        actionFa: 'توقف و درخواست دیتای معتبر',
        severity: 'ERROR'
      });
    } else if (candles.length < 10) {
      pushEdge(step0Edges, {
        id: 'T1_0_1',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.1',
        sessionRef: 'جلسه ۵',
        conditionFa: `تعداد کندل‌ها (${candles.length}) کمتر از ۱۰ است`,
        actionFa: 'خطا: حداقل ۱۰ کندل برای شمارش لازم است',
        severity: 'ERROR'
      });
    }
    if (inputReport.nanCount > 0) {
      pushEdge(step0Edges, {
        id: inputReport.nanPct > 10 ? 'T1_0_3' : 'T1_0_4',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: inputReport.nanPct > 10 ? '0.3' : '0.4',
        sessionRef: 'جلسه ۵',
        conditionFa: `مقادیر NaN برابر ${inputReport.nanPct}٪ (${inputReport.nanCount} مورد)`,
        actionFa: inputReport.nanPct > 10 ? 'خطای داده: بیش از ۱۰٪ NaN' : 'Forward-fill + هشدار',
        severity: inputReport.nanPct > 10 ? 'ERROR' : 'WARNING'
      });
    }
    if (inputReport.hasDuplicateTimestamps) {
      pushEdge(step0Edges, {
        id: 'T1_0_5',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '1.8',
        sessionRef: 'جلسه ۵',
        conditionFa: 'کندل با timestamp تکراری در دیتای ورودی مشاهده شد',
        actionFa: 'خطای داده: حذف یا اصلاح timestampهای تکراری الزامی است',
        severity: 'ERROR'
      });
    }
    if (inputReport.sortedOutOfOrder) {
      pushEdge(step0Edges, {
        id: 'T1_0_6',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '1.9',
        sessionRef: 'جلسه ۵',
        conditionFa: 'کندل‌ها خارج از ترتیب زمانی بودند',
        actionFa: 'مرتب‌سازی صعودی خودکار + هشدار',
        severity: 'WARNING'
      });
    }
    if (inputReport.hasZeroVolumeCandles) {
      pushEdge(step0Edges, {
        id: 'T1_0_7',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '1.7',
        sessionRef: 'جلسه ۵',
        conditionFa: `${inputReport.zeroVolumeCount ?? 1} کندل با حجم صفر شناسایی شد`,
        actionFa: 'داده معتبر است ولی کندل‌های حجم صفر از میانگین حجم حذف شدند',
        severity: 'INFO'
      });
    }
    if (inputReport.dojiPct > 50) {
      pushEdge(step0Edges, {
        id: 'T1_0_8',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.8',
        sessionRef: 'جلسه ۵',
        conditionFa: `نرخ کندل‌های دوجی (${inputReport.dojiPct}٪) > ۵۰٪`,
        actionFa: 'هشدار نویز حرکتی بالا',
        severity: 'WARNING'
      });
    }
    if (candles.length >= 10 && inputReport.errors.some(e => e.includes('No price movement') || e.includes('دوجی مطلق'))) {
      pushEdge(step0Edges, {
        id: 'T1_0_5_NO_MOVEMENT',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.5',
        sessionRef: 'جلسه ۵',
        conditionFa: 'نوسان قیمتی صفر (open == high == low == close در تمام کندل‌ها)',
        actionFa: 'خطا: بازار فاقد حرکت قیمتی قابل شمارش است',
        severity: 'ERROR'
      });
    }
    if (inputReport.errors.some(e => e.includes('۱.۹') || e.includes('منفی یا صفر'))) {
      pushEdge(step0Edges, {
        id: 'T1_0_9',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.9',
        sessionRef: 'جلسه ۵',
        conditionFa: 'قیمت منفی یا صفر در تاریخچه کندل‌ها مشاهده شد',
        actionFa: 'خطای داده: قیمت‌های منفی/صفر نامعتبر هستند',
        severity: 'ERROR'
      });
    }
    if (inputReport.errors.some(e => e.includes('۱.۱۰') || e.includes('High < Low'))) {
      pushEdge(step0Edges, {
        id: 'T1_0_10',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.10',
        sessionRef: 'جلسه ۵',
        conditionFa: 'تناقض سقف و کف کندل (high < low) مشاهده شد',
        actionFa: 'خطای داده: اصلاح ساختار OHLC کندل الزامی است',
        severity: 'ERROR'
      });
    }
    if (inputReport.historySpanDays < 30 && candles.length >= 10) {
      pushEdge(step0Edges, {
        id: 'T1_0_12',
        tableNumber: 1,
        tableNameFa: 'جدول ۱: داده ورودی',
        ruleRef: '0.12',
        sessionRef: 'جلسه ۵',
        conditionFa: `طول تاریخچه (${inputReport.historySpanDays} روز) کمتر از ۱ ماه است`,
        actionFa: 'هشدار: شمارش ممکن است ناقص باشد',
        severity: 'WARNING'
      });
    }

    const workingCandles =
      inputReport.sanitizedCandles && inputReport.sanitizedCandles.length > 0
        ? inputReport.sanitizedCandles
        : candles;

    const step0Status: PipelineStepStatus = !inputReport.valid
      ? 'BLOCKED'
      : inputReport.warnings.length > 0
      ? 'WARNING'
      : 'PASSED';

    steps.push({
      stepNumber: 0,
      titleFa: 'گام ۰: اعتبارسنجی داده ورودی (Pre-flight)',
      status: step0Status,
      summaryFa: inputReport.valid
        ? `${inputReport.candleCount} کندل معتبر (${inputReport.historySpanDays} روز) · دوجی ${inputReport.dojiPct}٪`
        : inputReport.errors[0] || 'خطا در کیفیت داده‌های ورودی',
      detailsFa: [...inputReport.errors, ...inputReport.warnings],
      sessions: ['جلسه ۵'],
      edgeCases: step0Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۱: انتخاب تایم‌فریم و حداکثر درجه (جدول ۲)
    // ═══════════════════════════════════════════════════════
    const step1Edges: TriggeredEdgeCase[] = [];
    const startTf =
      availableTimeframes.includes(inputReport.recommendedStartTf)
        ? inputReport.recommendedStartTf
        : availableTimeframes.includes('1W')
        ? '1W'
        : '1D';
    const specMaxDegree = FractalEngine.getSpecMaxDegrees(timeframe, marketType);
    const maxAllowedVisualDegree = FractalEngine.getMaxDegreesForTimeframe(timeframe, marketType);
    const isForbiddenTseTf = marketType === 'TSE_IRAN' && (timeframe === '15M' || timeframe === '1H');
    const scenarioDegreeLevel = DEGREE_CONFIGS[scenario.degree]?.level ?? 4;
    const isTseDegreeExceeded = marketType === 'TSE_IRAN' && scenarioDegreeLevel > 4;

    if (!availableTimeframes.includes('1D')) {
      pushEdge(step1Edges, {
        id: 'T2_1_4',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: تایم‌فریم',
        ruleRef: '1.4',
        sessionRef: 'جلسه ۵',
        conditionFa: 'داده تایم‌فریم روزانه (1D) در مجموعه موجود نیست',
        actionFa: 'تایم روزانه حداقل مرجع مورد نیاز خط لوله است',
        severity: 'ERROR'
      });
    }
    if (isForbiddenTseTf) {
      pushEdge(step1Edges, {
        id: 'T2_2_4',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: تایم‌فریم',
        ruleRef: '1.7',
        sessionRef: 'جلسه ۳، ۵',
        conditionFa: `بورس ایران + تایم‌فریم ${timeframe}`,
        actionFa: 'تایم زیر ۴ ساعته در بورس ایران مجاز نیست',
        severity: 'ERROR'
      });
    }
    if (isTseDegreeExceeded) {
      pushEdge(step1Edges, {
        id: 'T2_2_5',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: تایم‌فریم',
        ruleRef: '1.8',
        sessionRef: 'جلسه ۳، ۵',
        conditionFa: `درجه فعلی (${scenarioDegreeLevel}) از سقف بورس ایران (۴ درجه) فراتر رفته است`,
        actionFa: 'توقف در درجه ۴ و پرهیز از زیرموج‌های بیش‌ازحد ریز',
        severity: 'ERROR'
      });
    }
    if (inputReport.historySpanDays > 365 * 10 && inputReport.historySpanDays <= 365 * 20) {
      pushEdge(step1Edges, {
        id: 'T2_1_11',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: تایم‌فریم',
        ruleRef: '1.11',
        sessionRef: 'جلسه ۵',
        conditionFa: `داده بیش از ۱۰ سال (${Math.round(inputReport.historySpanDays / 365)} سال)`,
        actionFa: 'تایم ماهانه ممکن است فشرده باشد ← شروع از هفتگی (1W)',
        severity: 'WARNING'
      });
    } else if (inputReport.historySpanDays > 0 && inputReport.historySpanDays < 365 && workingCandles.length >= 10) {
      pushEdge(step1Edges, {
        id: 'T2_1_12',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: تایم‌فریم',
        ruleRef: '1.12',
        sessionRef: 'جلسه ۵',
        conditionFa: `داده کمتر از ۱ سال (${inputReport.historySpanDays} روز)`,
        actionFa: 'کف مطلق ماهانه قابل تشخیص نیست ← شروع از هفتگی/روزانه',
        severity: 'INFO'
      });
    }
    if (inputReport.historySpanDays > 365 * 20) {
      pushEdge(step1Edges, {
        id: 'T2_2_6',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: تایم‌فریم',
        ruleRef: '1.10',
        sessionRef: 'جلسه ۵',
        conditionFa: `داده بیش از ۲۰ سال (${Math.round(inputReport.historySpanDays / 365)} سال)`,
        actionFa: 'هشدار فشردگی بیش‌ازحد کندل‌های ماهانه',
        severity: 'WARNING'
      });
    }

    const dailyBarsCount = (candlesByTf?.['1D'] || (timeframe === '1D' ? workingCandles : [])).length;
    if (dailyBarsCount > 0 && dailyBarsCount < 15) {
      pushEdge(step1Edges, {
        id: 'T2_DAILY_UP_ESC',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: دیده‌شدن نوسانات',
        ruleRef: '2.2',
        sessionRef: 'جلسه ۱، ۵',
        conditionFa: 'در تایم‌فریم روزانه همه نوسانات/کف مرجع به وضوح قابل مشاهده نیست',
        actionFa: 'ارتقاء موقت به هفتگی (1W) و در صورت نیاز ماهانه (1M)',
        severity: 'INFO'
      });
    } else if (timeframe === '1D' && workingCandles.length >= 60 && inputReport.historySpanDays <= 365 * 4) {
      pushEdge(step1Edges, {
        id: 'T2_DAILY_SUFFICIENT',
        tableNumber: 2,
        tableNameFa: 'جدول ۲: کفایت دید تایم روزانه',
        ruleRef: '2.6',
        sessionRef: 'جلسه ۳، ۵',
        conditionFa: 'کل نمودار و کف مطلق در تایم روزانه (1D) به‌طور کامل قابل مشاهده است',
        actionFa: 'نیازی به تایم‌فریم بالاتر نیست؛ شمارش از 1D به تایم پایین‌تر ادامه می‌یابد',
        severity: 'INFO'
      });
    }

    steps.push({
      stepNumber: 1,
      titleFa: 'گام ۱: انتخاب تایم‌فریم شروع و سقف درجه',
      status:
        isForbiddenTseTf || isTseDegreeExceeded || !availableTimeframes.includes('1D')
          ? 'BLOCKED'
          : inputReport.historyWarnings.length > 0 || step1Edges.some(e => e.severity === 'WARNING')
          ? 'WARNING'
          : 'PASSED',
      summaryFa: `شروع پیشنهادی: ${startTf} · تایم فعلی: ${timeframe} · حداکثر درجه مجاز: ${specMaxDegree}`,
      detailsFa: [
        inputReport.recommendedStartReasonFa ||
          `پیشنهاد بر اساس تاریخچه (${inputReport.historySpanDays} روز): < ۶ ماه = 1D، ۶ ماه تا ۱۰ سال = 1W، > ۱۰ سال = 1W (فشردگی 1M).`,
        marketType === 'TSE_IRAN'
          ? 'محدودیت بورس ایران: توقف قطعی در درجه ۴ (بدون زیر ۴ ساعته).'
          : `بازار جهانی/کریپتو: عمق مشخصات تا درجه ${specMaxDegree} (نمایش ۴ درجه فعال).`,
        ...inputReport.historyWarnings
      ],
      sessions: ['جلسه ۳', 'جلسه ۵'],
      edgeCases: step1Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۲: پیدا کردن و اعتبارسنجی کف مطلق (جدول ۳)
    // ═══════════════════════════════════════════════════════
    const step2Edges: TriggeredEdgeCase[] = [];
    const bottomEval = RulesEngine.evaluateAbsoluteBottomAndValidLows(
      workingCandles,
      scenario.vertices,
      scenario.direction
    );
    if (bottomEval.absoluteBottomIdx === 0 && workingCandles.length > 0) {
      pushEdge(step2Edges, {
        id: 'T3_2_2',
        tableNumber: 3,
        tableNameFa: 'جدول ۳: کف مطلق',
        ruleRef: '2.2',
        sessionRef: 'جلسه ۴',
        conditionFa: 'کف مطلق در index == 0 قرار گرفته است',
        actionFa: 'داده مرجع پیش از کف وجود ندارد؛ با احتیاط آغاز کنید',
        severity: 'WARNING'
      });
    } else if (bottomEval.absoluteBottomIdx < 5 && workingCandles.length > 0) {
      pushEdge(step2Edges, {
        id: 'T3_2_1',
        tableNumber: 3,
        tableNameFa: 'جدول ۳: کف مطلق',
        ruleRef: '2.1',
        sessionRef: 'جلسه ۴، ۵',
        conditionFa: `کف مطلق در کندل #${bottomEval.absoluteBottomIdx + 1} (< ۵)`,
        actionFa: 'احتمال ناقص بودن ابتدای نمودار',
        severity: 'WARNING'
      });
    }
    if (bottomEval.boundaryIssuesFa?.some(msg => msg.includes('جدول ۳ (۲.۳)'))) {
      pushEdge(step2Edges, {
        id: 'T3_2_3',
        tableNumber: 3,
        tableNameFa: 'جدول ۳: کف مطلق',
        ruleRef: '1.2 / 2.3',
        sessionRef: 'جلسه ۴، ۵',
        conditionFa: 'کف مطلق توسط کندل‌های بعدی شکسته شده است',
        actionFa: 'ثبت کف مطلق جدید به‌عنوان مبدأ شمارش',
        severity: 'WARNING'
      });
    }
    if (bottomEval.boundaryIssuesFa?.some(msg => msg.includes('جدول ۳ (۲.۵)') || msg.includes('۱۰۰٪ آن را پوشش'))) {
      pushEdge(step2Edges, {
        id: 'T3_2_6',
        tableNumber: 3,
        tableNameFa: 'جدول ۳: کف مطلق',
        ruleRef: '2.6',
        sessionRef: 'جلسه ۴، ۵',
        conditionFa: 'موج ۲ بیش از ۱۰۰٪ موج ۱ آغازین را پوشش داده است',
        actionFa: 'کف مطلق هنوز تشکیل نشده است — انتظار برای تثبیت کف جدید',
        severity: 'WARNING'
      });
    }
    if (bottomEval.validLowInvalidated) {
      pushEdge(step2Edges, {
        id: 'T3_2_9',
        tableNumber: 3,
        tableNameFa: 'جدول ۳: کف مطلق',
        ruleRef: '2.9',
        sessionRef: 'جلسه ۵',
        conditionFa: 'کف معتبر توسط موج اصلاحی بعدی ۱۰۰٪ پوشش داده شد',
        actionFa: 'ابطال کف معتبر و بازشماری موج مبنا',
        severity: 'WARNING'
      });
    }

    steps.push({
      stepNumber: 2,
      titleFa: 'گام ۲: تشخیص و اعتبارسنجی کف مطلق و کف معتبر',
      status: !bottomEval.formed
        ? 'WARNING'
        : (bottomEval.boundaryIssuesFa?.length ?? 0) > 0
        ? 'WARNING'
        : 'PASSED',
      summaryFa: bottomEval.reasonFa,
      detailsFa: bottomEval.boundaryIssuesFa?.length
        ? bottomEval.boundaryIssuesFa
        : [`کف مطلق در تراز ${bottomEval.absoluteBottomPrice.toLocaleString()} بدون نقض تثبیت شده است.`],
      sessions: ['جلسه ۴', 'جلسه ۵'],
      edgeCases: step2Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۳: درشت‌موج‌شماری و ترتیب اولویت ۷گانه (جدول ۴ و ۱۶)
    // ═══════════════════════════════════════════════════════
    const step3Edges: TriggeredEdgeCase[] = [];
    const { pivots: optimalPivots, windowUsed } = findOptimalPivots(workingCandles, timeframe);
    const coarseEval = coarseWaveCount(
      workingCandles,
      bottomEval.absoluteBottomIdx,
      specMaxDegree,
      timeframe,
      scenario.direction,
      scenarios
    );
    const pivotWin = windowUsed;
    const detectedPivots = optimalPivots;
    const validation = RulesEngine.validateStructure(
      scenario.patternType,
      scenario.vertices,
      scenario.direction,
      parentRole,
      parentWaveLabel,
      workingCandles
    );

    const priorityRankedCandidates: PipelinePriorityCandidate[] = [...scenarios]
      .filter(s => !s.isDiscarded)
      .map(s => {
        const rank = RulesEngine.getPatternPriorityRank(s.patternType);
        return {
          scenarioId: s.id,
          name: s.name,
          patternType: s.patternType,
          priorityTier: rank,
          priorityTierLabelFa: PRIORITY_TIER_NAMES_FA[rank] || PRIORITY_TIER_NAMES_FA[7],
          validityScore: s.validityScore,
          confidenceScore: s.confidenceScore,
          isValid: s.validityScore >= 70,
          isPrimary: s.isPrimary
        };
      })
      .sort((a, b) => {
        if (a.isPrimary && !b.isPrimary) return -1;
        if (!a.isPrimary && b.isPrimary) return 1;
        if (Math.abs(b.validityScore - a.validityScore) >= 8) return b.validityScore - a.validityScore;
        return a.priorityTier - b.priorityTier;
      });

    if (detectedPivots.length < 8) {
      pushEdge(step3Edges, {
        id: 'T3_3_1',
        tableNumber: 3,
        tableNameFa: 'جدول درشت‌موج‌شماری',
        ruleRef: '2.1',
        sessionRef: 'جلسه ۲',
        conditionFa: `تعداد پیوت‌های استخراجی با پنجره ${pivotWin} برابر ${detectedPivots.length} (< ۸ پیوت کامل)`,
        actionFa: 'شمارش در قالب سیکل در حال توسعه (Partial) انجام می‌شود',
        severity: 'INFO'
      });
    }
    if (coarseEval.nonAlternatingSkipped > 0) {
      pushEdge(step3Edges, {
        id: 'T3_2_2_NON_ALT',
        tableNumber: 3,
        tableNameFa: 'جدول درشت‌موج‌شماری',
        ruleRef: '2.2',
        sessionRef: 'جلسه ۲',
        conditionFa: `${coarseEval.nonAlternatingSkipped} دنباله پیوت غیرمتناوب (High-High / Low-Low) فیلتر شد`,
        actionFa: 'انتخاب اکسترمم غالب در هر چرخش متناوب',
        severity: 'INFO'
      });
    }

    if (scenario.vertices.length >= 6 && !scenario.patternType.startsWith('TRIANGLE')) {
      const sv = scenario.vertices;
      const isBullSc = scenario.direction === 'BULLISH';
      const w4Len = Math.abs(sv[4].price - sv[3].price);
      const w5Len = Math.abs(sv[5].price - sv[4].price);
      const w5ShortOfW3 = isBullSc ? sv[5].price < sv[3].price : sv[5].price > sv[3].price;
      if (w4Len > 0 && w5Len < w4Len && w5ShortOfW3) {
        pushEdge(step3Edges, {
          id: 'T4_3_12_CB_WAVE',
          tableNumber: 4,
          tableNameFa: 'جدول ۴: قوانین بنیادین و CB-Wave',
          ruleRef: '3.12',
          sessionRef: 'جلسه ۶',
          conditionFa: 'نقض CB-Wave: موج ۵ کمتر از ۱۰۰٪ موج ۴ بوده و از سقف موج ۳ عبور نکرده است',
          actionFa: 'بررسی کوتاه‌شدگی موج ۵ (Truncation) یا تغییر به الگوی ترمینال',
          severity: 'WARNING'
        });
      }
    }

    const r1Violated = validation.rules.some(r => r.ruleId.includes('RULE_1') && !r.passed);
    if (r1Violated && scenario.patternType !== 'ANTI_CYCLE') {
      pushEdge(step3Edges, {
        id: 'T4_4_11_MISCOUNT',
        tableNumber: 4,
        tableNameFa: 'جدول ۴: قوانین بنیادین',
        ruleRef: '4.11',
        sessionRef: 'جلسه ۶',
        conditionFa: 'نقض قانون ۱ بدون ساختار معتبر ۳-۵ (مشکوک به ۳-۳)',
        actionFa: 'شمارش اشتباه است — از کف جدید یا ساختار اصلاحی بازشماری کنید',
        severity: 'ERROR'
      });
    }

    validation.rules
      .filter(r => !r.passed && r.type === 'HARD')
      .forEach(r => {
        let refinedRuleRef = r.ruleId;
        let refinedAction = r.canBeSolvedByAlternate
          ? `تبدیل پیشنهادی به ${PATTERN_LABELS_FA[r.canBeSolvedByAlternate]}`
          : 'بازشمارش ساختار موج';
        if (r.ruleId.includes('RULE_3') && scenario.vertices.length >= 6) {
          const w3Len = Math.abs(scenario.vertices[3].price - scenario.vertices[2].price);
          const w5Len = Math.abs(scenario.vertices[5].price - scenario.vertices[4].price);
          if (scenario.patternType.includes('DIAGONAL')) {
            refinedRuleRef = '4.9';
            refinedAction = 'نقض قانون ۳ با ساختار ۳-۳-۳-۳-۳ ← الگوی قطر (Diagonal)';
          } else if (w5Len < w3Len) {
            refinedRuleRef = '2.6 / 4.7';
            refinedAction = 'نقض قانون ۳ + موج ۵ کوتاه ← الگوی ترمینال (Terminal)';
          } else {
            refinedRuleRef = '2.7 / 4.8';
            refinedAction = 'نقض قانون ۳ + موج ۵ بلند ← آنتی‌ترمینال (Anti-Terminal)';
          }
        }
        pushEdge(step3Edges, {
          id: `T4_${r.ruleId}`,
          tableNumber: 4,
          tableNameFa: 'جدول ۴: قوانین بنیادین',
          ruleRef: refinedRuleRef,
          sessionRef: 'جلسه ۴، ۶',
          conditionFa: r.nameFa,
          actionFa: refinedAction,
          severity: 'ERROR'
        });
      });

    steps.push({
      stepNumber: 3,
      titleFa: 'گام ۳: درشت‌موج‌شماری و رتبه‌بندی اولویت ۷گانه',
      status: validation.isValid ? 'PASSED' : 'BLOCKED',
      summaryFa: `پنجره پیوت: ${pivotWin} کندل (${detectedPivots.length} پیوت) · ${coarseEval.candidateCount} کاندید درشت‌شمارش · ${priorityRankedCandidates.length} سناریوی رتبه‌بندی‌شده`,
      detailsFa: [
        'ترتیب اولویت الیوت پیشرفته: ۱.ایده‌آل ← ۲.قطر ← ۳.ترمینال/آنتی‌سیکل ← ۴.زیگزاگ ← ۵.فلت ← ۶.مثلث ← ۷.ترکیبی.',
        ...(coarseEval.selectedPattern
          ? [
              `نتیجه درشت‌شمارش از کف مطلق: ${PATTERN_LABELS_FA[coarseEval.selectedPattern]} (اولویت ${coarseEval.selectedPriorityRank ?? '-'} · اطمینان ${Math.round(coarseEval.confidence * 100)}٪)`
            ]
          : []),
        ...priorityRankedCandidates
          .slice(0, 3)
          .map((c, idx) => `#${idx + 1}: ${c.name} — ${c.priorityTierLabelFa} (${c.validityScore}٪)`)
      ],
      sessions: ['جلسه ۲', 'جلسه ۴', 'جلسه ۶', 'جلسه ۱۶'],
      edgeCases: step3Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۴ و ۵: پالایش به تایم میانی و پایین (جدول ۵: شتابدار vs فرکتالی)
    // ═══════════════════════════════════════════════════════
    const step4Edges: TriggeredEdgeCase[] = [];
    const legNatures = FractalEngine.classifyScenarioWaveNatures(scenario, workingCandles);
    const impulsiveLegs = legNatures.filter(l => l.nature === 'IMPULSIVE_MOMENTUM');
    const fractalLegs = legNatures.filter(l => l.nature === 'FRACTAL_EXTENDED');

    const effectiveCandlesByTf: Record<string, Candle[]> = {
      ...(candlesByTf || {}),
      [timeframe]: workingCandles
    };
    const multiTfResult = FractalEngine.refineCyclesAcrossTimeframes(
      effectiveCandlesByTf,
      scenarios,
      startTf,
      marketType
    );
    const multiTfSummary = multiTfResult.summary;

    if (impulsiveLegs.length > 0) {
      pushEdge(step4Edges, {
        id: 'T5_4_2',
        tableNumber: 5,
        tableNameFa: 'جدول ۵: فرکتال و درجه',
        ruleRef: '4.2 / 5.3',
        sessionRef: 'جلسه ۳، ۵',
        conditionFa: `${impulsiveLegs.length} موج شتابدار بدون زیرموج واضح شناسایی شد`,
        actionFa: 'فرض ساختار درونی استاندارد بر اساس نقش (اصلی=۵، اصلاحی=۳) و بررسی تایم پایین‌تر',
        severity: 'INFO'
      });
    }
    if (multiTfSummary.dailyNeedsLowerTf && multiTfSummary.dailyLowerTfReasonFa) {
      pushEdge(step4Edges, {
        id: 'T5_DAILY_TO_LOWER_TF',
        tableNumber: 5,
        tableNameFa: 'جدول ۵: شکست روزانه به تایم پایین‌تر',
        ruleRef: '2.2 / 2.3',
        sessionRef: 'جلسه ۱، ۵',
        conditionFa: 'ساختار ۵موجی کامل در نمودار روزانه (1D) دیده نشد',
        actionFa: `بررسی تایم‌فریم‌های ${(multiTfSummary.recommendedLowerTimeframes || ['4H']).join(' / ')}`,
        severity: 'WARNING'
      });
    }
    if (multiTfSummary.impulsiveLegsMayBe5Wave && multiTfSummary.impulsiveLegsMayBe5Wave.length > 0) {
      pushEdge(step4Edges, {
        id: 'T5_IMPULSIVE_5W',
        tableNumber: 5,
        tableNameFa: 'جدول ۵: موج شتابدار در تایم بالاتر',
        ruleRef: '2.3 / 2.5',
        sessionRef: 'جلسه ۴، ۱۸',
        conditionFa: `${multiTfSummary.impulsiveLegsMayBe5Wave.length} موج شتابدار نیازمند بررسی ۵موجی در تایم پایین‌تر`,
        actionFa: multiTfSummary.impulsiveLegsMayBe5Wave[0].messageFa,
        severity: 'INFO'
      });
    }
    if (multiTfSummary.traversedTimeframes.length > 1 || multiTfSummary.fallbackToHigherTf || multiTfSummary.relabelingSuggestions.length > 0) {
      pushEdge(step4Edges, {
        id: 'T5_MULTI_TF',
        tableNumber: 5,
        tableNameFa: 'جدول ۵: پالایش چندتایم‌فریمی',
        ruleRef: '4 / 5',
        sessionRef: 'جلسه ۳، ۵',
        conditionFa: multiTfSummary.fallbackToHigherTf
          ? multiTfSummary.fallbackReasonFa || 'بازگشت به تایم‌فریم بالاتر'
          : `پیمایش تایم‌فریم: ${multiTfSummary.traversedTimeframes.join(' ← ')}`,
        actionFa:
          multiTfSummary.relabelingSuggestions[0] ||
          `توقف در تایم ${multiTfSummary.finalTf} (درجه ${multiTfSummary.reachedDegreeLevel} از ${multiTfSummary.maxAllowedDegree})`,
        severity: multiTfSummary.fallbackToHigherTf || multiTfSummary.relabelingSuggestions.length > 0 ? 'WARNING' : 'INFO'
      });
    }

    steps.push({
      stepNumber: 4,
      titleFa: 'گام ۴ و ۵: پالایش میان‌تایم و تفکیک شتابدار از فرکتالی',
      status: multiTfSummary.fallbackToHigherTf || multiTfSummary.dailyNeedsLowerTf
        ? 'WARNING'
        : legNatures.length > 0
        ? 'PASSED'
        : 'SKIPPED',
      summaryFa: `${fractalLegs.length} موج فرکتالی قابل شکست · ${impulsiveLegs.length} موج شتابدار · مسیر: ${multiTfSummary.traversedTimeframes.join(' ← ') || timeframe}`,
      detailsFa: [
        ...legNatures.slice(0, 4).map(l => `${l.legLabel}: ${l.summaryFa}`),
        ...(multiTfSummary.dailyLowerTfReasonFa ? [multiTfSummary.dailyLowerTfReasonFa] : []),
        ...(multiTfSummary.impulsiveLegsMayBe5Wave?.slice(0, 3).map(m => m.messageFa) || []),
        ...(multiTfSummary.fallbackReasonFa ? [multiTfSummary.fallbackReasonFa] : []),
        ...multiTfSummary.relabelingSuggestions
      ],
      sessions: ['جلسه ۳', 'جلسه ۵'],
      edgeCases: step4Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۶: توقف در درجه مجاز و ارتقاء لیبل‌ها (جدول ۶-۳)
    // ═══════════════════════════════════════════════════════
    const step6Edges: TriggeredEdgeCase[] = [];
    const promo = FractalEngine.detectDegreePromotionOpportunity(scenario, workingCandles);
    const currentDegreeLevel = DEGREE_CONFIGS[scenario.degree].level;

    if (promo.shouldPromote) {
      pushEdge(step6Edges, {
        id: 'T6_6_3',
        tableNumber: 5,
        tableNameFa: 'جدول ۶.۳: توقف و ارتقاء درجه',
        ruleRef: '6.3',
        sessionRef: 'جلسه ۳، ۵',
        conditionFa: `قیمت ${promo.breakoutPct}٪ از سقف درجه فعلی عبور کرده است`,
        actionFa: `ارتقاء لیبل به ${DEGREE_CONFIGS[promo.toDegree].nameFa}`,
        severity: 'INFO'
      });
    }

    steps.push({
      stepNumber: 6,
      titleFa: 'گام ۶: توقف در درجه مجاز و ارتقاء خودکار لیبل‌ها',
      status: currentDegreeLevel > maxAllowedVisualDegree ? 'WARNING' : 'PASSED',
      summaryFa: `درجه فعلی: ${DEGREE_CONFIGS[scenario.degree].nameFa} (سطح ${currentDegreeLevel} از ${maxAllowedVisualDegree})`,
      detailsFa: [promo.reasonFa],
      sessions: ['جلسه ۳', 'جلسه ۵'],
      edgeCases: step6Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۷: اعتبارسنجی نهایی و ممیزی الگوی تخصصی (جداول ۶–۱۲)
    // ═══════════════════════════════════════════════════════
    const step7Edges: TriggeredEdgeCase[] = [];
    const complexRep = PatternEngines.analyzeComplexPattern(scenario, workingCandles);
    const zzRep = scenario.patternType === 'ZIGZAG' ? PatternEngines.analyzeZigzag(scenario, workingCandles) : null;
    const flatRep = scenario.patternType.startsWith('FLAT') ? PatternEngines.analyzeFlat(scenario, workingCandles) : null;
    const triRep = scenario.patternType.startsWith('TRIANGLE')
      ? PatternEngines.analyzeTriangle(scenario, workingCandles, parentRole, parentWaveLabel)
      : null;
    const diagRep = scenario.patternType.includes('DIAGONAL')
      ? PatternEngines.analyzeDiagonal(scenario, workingCandles)
      : null;

    if (complexRep.complexity === 'TOO_COMPLEX') {
      pushEdge(step7Edges, {
        id: 'T12_18',
        tableNumber: 12,
        tableNameFa: 'جدول ۱۲: الگوهای ترکیبی',
        ruleRef: '12.18',
        sessionRef: 'جلسه ۱۷',
        conditionFa: 'تعداد الگوهای ترکیب‌شده به ۴+ رسیده است (Too Complex)',
        actionFa: 'شمارش را متوقف و از ساده‌ترین الگو بازشماری کنید',
        severity: 'WARNING'
      });
    }
    if (triRep?.isParallelRectangle) {
      pushEdge(step7Edges, {
        id: 'T8_8_9',
        tableNumber: 8,
        tableNameFa: 'جدول ۸: مثلث',
        ruleRef: '8.9',
        sessionRef: 'جلسه ۱۴',
        conditionFa: 'خطوط روند موازی (مستطیل) به‌جای همگرا/واگرا',
        actionFa: 'تفکیک از مثلث استاندارد',
        severity: 'WARNING'
      });
    }
    if (triRep?.isMixedTrendlines) {
      pushEdge(step7Edges, {
        id: 'T8_8_10',
        tableNumber: 8,
        tableNameFa: 'جدول ۸: مثلث',
        ruleRef: '8.10',
        sessionRef: 'جلسه ۱۵',
        conditionFa: 'خطوط روند مختلط در اضلاع مثلث',
        actionFa: 'مثلث نامعتبر است',
        severity: 'ERROR'
      });
    }
    if (triRep?.subwaveMismatchWarningFa) {
      pushEdge(step7Edges, {
        id: 'T8_DIAG_SUBWAVE',
        tableNumber: 8,
        tableNameFa: 'جدول ۸: مثلث',
        ruleRef: '8.4',
        sessionRef: 'جلسه ۱۴',
        conditionFa: 'در یک یا چند ضلع مثلث ساختار ۵ زیرموجی مشاهده شد',
        actionFa: 'احتمال الگوی قطر (Diagonal) یا شمارش نادرست مثلث',
        severity: 'WARNING'
      });
    }
    if (diagRep?.diagonalSubwaveErrors && diagRep.diagonalSubwaveErrors.length > 0) {
      pushEdge(step7Edges, {
        id: 'T9_SUBWAVES',
        tableNumber: 9,
        tableNameFa: 'جدول ۹: الگوی قطر',
        ruleRef: '9.4',
        sessionRef: 'جلسه ۶',
        conditionFa: diagRep.diagonalSubwaveErrors[0],
        actionFa: 'اصلاح ساختار زیرموج‌های قطر (۳-۳-۳-۳-۳ / ۵-۳-۵-۳-۵)',
        severity: 'WARNING'
      });
    }

    // Final Validation Rules 7.6 (Degree Consistency: W2 & W4 ratio < 10) & 7.10 (X-Wave >= 3 candles)
    const verts = scenario.vertices;
    let degreeConsistencyOk = true;
    let w2VsW4Ratio = 1;
    if (verts.length >= 5) {
      const w2Amp = Math.max(1e-6, Math.abs(verts[2].price - verts[1].price));
      const w4Amp = Math.max(1e-6, Math.abs(verts[4].price - verts[3].price));
      const ampRatio = Math.max(w2Amp / w4Amp, w4Amp / w2Amp);
      const w2Bars = Math.max(1, Math.abs(verts[2].candleIndex - verts[1].candleIndex));
      const w4Bars = Math.max(1, Math.abs(verts[4].candleIndex - verts[3].candleIndex));
      const barRatio = Math.max(w2Bars / w4Bars, w4Bars / w2Bars);
      w2VsW4Ratio = Math.round(Math.max(ampRatio, barRatio) * 10) / 10;
      if (w2VsW4Ratio >= 10) {
        degreeConsistencyOk = false;
        pushEdge(step7Edges, {
          id: 'T6_6_6_DEGREE_RATIO',
          tableNumber: 7,
          tableNameFa: 'جدول ۷.۲: اعتبارسنجی نهایی ۲۰گانه',
          ruleRef: '7.6',
          sessionRef: 'جلسه ۵',
          conditionFa: `عدم هم‌خوانی درجه موج ۲ و ۴ (نسبت اندازه/زمان ${w2VsW4Ratio}x ≥ ۱۰)`,
          actionFa: 'بازبینی درجه موج ۲ یا ۴ برای هم‌ترازی اصلاح‌ها',
          severity: 'WARNING'
        });
      }
    }

    const xWaveMin3Passed = !complexRep.detected || complexRep.xWaveCandleCount >= 3;
    if (!xWaveMin3Passed) {
      pushEdge(step7Edges, {
        id: 'T6_6_10_XWAVE',
        tableNumber: 12,
        tableNameFa: 'جدول ۷.۲: اعتبارسنجی نهایی ۲۰گانه',
        ruleRef: '7.10',
        sessionRef: 'جلسه ۱۶',
        conditionFa: `موج X دارای ${complexRep.xWaveCandleCount} کندل است (< ۳ کندل حداقل)`,
        actionFa: 'موج X نامعتبر — بازشماری الگوی ترکیبی',
        severity: 'WARNING'
      });
    }

    const rule1Passed = validation.rules.find(r => r.ruleId.includes('RULE_1'))?.passed ?? true;
    const rule2Passed = validation.rules.find(r => r.ruleId.includes('RULE_2'))?.passed ?? true;
    const rule3Passed = validation.rules.find(r => r.ruleId.includes('RULE_3'))?.passed ?? true;
    const motiveFractalOk = !legNatures.some(
      l => l.role === 'MOTIVE' && l.nature === 'FRACTAL_EXTENDED' && l.internalPivotCount === 2 && !scenario.patternType.includes('DIAGONAL')
    );
    const correctiveFractalOk = !legNatures.some(
      l => l.role === 'CORRECTIVE' && l.nature === 'FRACTAL_EXTENDED' && l.internalPivotCount >= 4 && scenario.patternType !== 'ANTI_CYCLE'
    );
    const lastWaveNoCorrOk = !relabelingNoteHasLastWaveViolation(scenario);

    const w1LenCheck = verts.length >= 2 ? Math.max(1e-6, Math.abs(verts[1].price - verts[0].price)) : 0;
    const w3LenCheck = verts.length >= 4 ? Math.max(1e-6, Math.abs(verts[3].price - verts[2].price)) : 0;
    const w4LenCheck = verts.length >= 5 ? Math.max(1e-6, Math.abs(verts[4].price - verts[3].price)) : 0;
    const w5LenCheck = verts.length >= 6 ? Math.abs(verts[5].price - verts[4].price) : 0;
    const isTruncatedW5Check =
      verts.length >= 6 &&
      !scenario.patternType.startsWith('TRIANGLE') &&
      (scenario.direction === 'BULLISH' ? verts[5].price < verts[3].price : verts[5].price > verts[3].price);
    const cbWaveOk = !(verts.length >= 6 && w4LenCheck > 0 && w5LenCheck < w4LenCheck && isTruncatedW5Check);
    const ratio31Check = w1LenCheck > 0 ? w3LenCheck / w1LenCheck : 1;
    const ratio53Check = w3LenCheck > 0 ? w5LenCheck / w3LenCheck : 1;
    const isW3ExtendedCheck = verts.length >= 4 && ratio31Check > 1.618;
    const isW5DangerCheck = verts.length >= 6 && ratio53Check > 1.618;

    const cleanParentWave = parentWaveLabel.replace(/[()VW\s]/g, '').toUpperCase();
    const flatBExceeds618 =
      !scenario.patternType.startsWith('FLAT') ||
      (verts.length >= 3 &&
        Math.abs(verts[1].price - verts[0].price) > 0 &&
        Math.abs(verts[2].price - verts[1].price) / Math.abs(verts[1].price - verts[0].price) > 0.618);
    const zigzagCExceedsB =
      scenario.patternType !== 'ZIGZAG' ||
      (verts.length >= 4 &&
        Math.abs(verts[3].price - verts[2].price) >= Math.abs(verts[2].price - verts[1].price));
    const trianglePosOk = !scenario.patternType.startsWith('TRIANGLE') || (triRep?.positionValid ?? true);
    const diagonalLocOk =
      !scenario.patternType.includes('DIAGONAL') ||
      cleanParentWave === '' ||
      ['1', '3', '5', 'A', 'C'].some(l => cleanParentWave.endsWith(l));
    const terminalLocOk =
      scenario.patternType !== 'TERMINAL' ||
      (parentRole !== 'CORRECTIVE' && (!cleanParentWave || cleanParentWave.endsWith('5')));
    const complexLocOk = scenario.patternType !== 'COMPLEX_COMBINATION' || parentRole !== 'MOTIVE';

    const finalValidationChecklist: NonNullable<TopDownPipelineReport['finalValidationChecklist']> = [
      { id: 'FV_7_1', ruleRef: '7.1', titleFa: 'قانون ۱: موج ۲ < ۱۰۰٪ موج ۱', passed: rule1Passed, sessionRef: 'جلسه ۴', noteFa: rule1Passed ? 'تایید' : 'نقض قانون ۱' },
      { id: 'FV_7_2', ruleRef: '7.2', titleFa: 'قانون ۲: موج ۳ کوتاه‌ترین نباشد', passed: rule2Passed, sessionRef: 'جلسه ۴', noteFa: rule2Passed ? 'تایید' : 'نقض قانون ۲' },
      { id: 'FV_7_3', ruleRef: '7.3', titleFa: 'قانون ۳: موج ۴ وارد ۱ نشود', passed: rule3Passed, sessionRef: 'جلسه ۴', noteFa: rule3Passed ? 'تایید' : 'تداخل ۴ و ۱' },
      { id: 'FV_7_4', ruleRef: '7.4', titleFa: 'فرکتال موج اصلی ۵موجی', passed: motiveFractalOk, sessionRef: 'جلسه ۳', noteFa: motiveFractalOk ? 'تایید' : 'بررسی ساختار' },
      { id: 'FV_7_5', ruleRef: '7.5', titleFa: 'فرکتال موج اصلاحی ۳موجی', passed: correctiveFractalOk, sessionRef: 'جلسه ۳', noteFa: correctiveFractalOk ? 'تایید' : 'بررسی ساختار' },
      { id: 'FV_7_6', ruleRef: '7.6', titleFa: 'هم‌خوانی درجات (نسبت ۲ و ۴ < ۱۰)', passed: degreeConsistencyOk, sessionRef: 'جلسه ۵', noteFa: `نسبت ${w2VsW4Ratio}x` },
      { id: 'FV_7_7', ruleRef: '7.7', titleFa: 'آخرین موج روند اصلاح ندارد', passed: lastWaveNoCorrOk, sessionRef: 'جلسه ۳', noteFa: lastWaveNoCorrOk ? 'تایید' : 'بررسی اصلاح' },
      { id: 'FV_7_8', ruleRef: '7.8', titleFa: 'کف مطلق تشکیل شده', passed: bottomEval.formed && !bottomEval.validLowInvalidated, sessionRef: 'جلسه ۴، ۵', noteFa: bottomEval.formed ? 'تثبیت‌شده' : 'ناقص' },
      { id: 'FV_7_9', ruleRef: '7.9', titleFa: 'محدودیت درجه (توقف در درجه ۴ بورس)', passed: !(marketType === 'TSE_IRAN' && currentDegreeLevel > 4), sessionRef: 'جلسه ۳، ۵', noteFa: `درجه ${currentDegreeLevel}` },
      { id: 'FV_7_10', ruleRef: '7.10', titleFa: 'X-Wave ≥ ۳ کندل در ترکیبی', passed: xWaveMin3Passed, sessionRef: 'جلسه ۱۶', noteFa: xWaveMin3Passed ? 'تایید' : '< ۳ کندل' },
      { id: 'FV_7_11', ruleRef: '7.11', titleFa: 'موج ۵ ≥ ۱۰۰٪ موج ۴ (CB-Wave)', passed: cbWaveOk, sessionRef: 'جلسه ۶', noteFa: cbWaveOk ? 'تایید' : 'کوتاه‌تر از ۴' },
      { id: 'FV_7_12', ruleRef: '7.12', titleFa: 'کوتاه‌شدگی موج ۵ (< ۱۰۰٪ موج ۳)', passed: !isTruncatedW5Check, sessionRef: 'جلسه ۶', noteFa: isTruncatedW5Check ? 'کوتاه‌شدگی فعال' : 'عبور کامل' },
      { id: 'FV_7_13', ruleRef: '7.13', titleFa: 'کشیدگی موج ۳ (> ۱۶۱.۸٪ موج ۱)', passed: true, sessionRef: 'جلسه ۱۸', noteFa: isW3ExtendedCheck ? `${Math.round(ratio31Check * 100)}٪ کشیده` : `${Math.round(ratio31Check * 100)}٪ عادی` },
      { id: 'FV_7_14', ruleRef: '7.14', titleFa: 'زنگ خطر موج ۵ (> ۱۶۱.۸٪ موج ۳)', passed: !isW5DangerCheck, sessionRef: 'جلسه ۱۸', noteFa: isW5DangerCheck ? `${Math.round(ratio53Check * 100)}٪ زنگ خطر` : 'ایمن' },
      { id: 'FV_7_15', ruleRef: '7.15', titleFa: 'شرط فلت: موج B > ۶۱.۸٪ موج A', passed: flatBExceeds618, sessionRef: 'جلسه ۱۲', noteFa: flatBExceeds618 ? 'تایید' : 'B ≤ ۶۱.۸٪' },
      { id: 'FV_7_16', ruleRef: '7.16', titleFa: 'شرط زیگزاگ: موج C ≥ ۱۰۰٪ موج B', passed: zigzagCExceedsB, sessionRef: 'جلسه ۱۰', noteFa: zigzagCExceedsB ? 'تایید' : 'C < ۱۰۰٪ B' },
      { id: 'FV_7_17', ruleRef: '7.17', titleFa: 'جایگاه مثلث فقط در ۲، ۴ یا B', passed: trianglePosOk, sessionRef: 'جلسه ۱۴', noteFa: trianglePosOk ? 'معتبر' : 'جایگاه نامعتبر' },
      { id: 'FV_7_18', ruleRef: '7.18', titleFa: 'جایگاه قطر فقط در ۱، ۳، ۵، A، C', passed: diagonalLocOk, sessionRef: 'جلسه ۹', noteFa: diagonalLocOk ? 'معتبر' : 'جایگاه نادر' },
      { id: 'FV_7_19', ruleRef: '7.19', titleFa: 'ترمینال فقط در موج ۵', passed: terminalLocOk, sessionRef: 'جلسه ۶', noteFa: terminalLocOk ? 'معتبر' : 'خارج از موج ۵' },
      { id: 'FV_7_20', ruleRef: '7.20', titleFa: 'الگوی ترکیبی فقط در اصلاحی', passed: complexLocOk, sessionRef: 'جلسه ۱۶', noteFa: complexLocOk ? 'معتبر' : 'درون اصلی غیرمجاز' }
    ];

    const step7Warnings = [
      ...(zzRep?.warnings || []),
      ...(flatRep?.warnings || []),
      ...(flatRep?.borderlineNotesFa || []),
      ...(triRep?.warnings || []),
      ...(diagRep?.warnings || []),
      ...complexRep.warnings,
      ...(degreeConsistencyOk ? [] : [`نسبت درجه موج ۲ به ۴ (${w2VsW4Ratio}x) از آستانه ۱۰ فراتر رفته است.`])
    ];

    steps.push({
      stepNumber: 7,
      titleFa: 'گام ۷: اعتبارسنجی نهایی ۲۰گانه و الگوهای تخصصی',
      status: !validation.isValid
        ? 'BLOCKED'
        : step7Warnings.length > 0 || !degreeConsistencyOk || !xWaveMin3Passed
        ? 'WARNING'
        : 'PASSED',
      summaryFa: `${validation.rules.filter(r => r.passed).length} از ${validation.rules.length} قانون (${finalValidationChecklist.filter(f => f.passed).length}/۲۰ چک‌لیست ۷.۲ · اعتبار ${validation.validityScore}٪)`,
      detailsFa: [
        validation.mislabelingReasonFa || '',
        ...step7Warnings.slice(0, 5)
      ].filter(Boolean),
      sessions: ['جلسه ۴', 'جلسه ۶', 'جلسه ۹', 'جلسه ۱۰', 'جلسه ۱۲–۱۸'],
      edgeCases: step7Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۸: سناریو بندی آینده (جدول ۸.۲ و ۸.۳)
    // ═══════════════════════════════════════════════════════
    const entryPlan = PatternEngines.analyzeEntryStrategy(scenario, workingCandles);
    const extTrailing = PatternEngines.analyzeExtensionAndTrailing(
      scenario,
      workingCandles,
      undefined,
      undefined,
      undefined,
      parentWaveLabel
    );
    const futureScenarios: TopDownPipelineReport['futureScenarios'] = [];

    if (scenario.patternType === 'TERMINAL') {
      futureScenarios.push(
        {
          id: 'SC_TERMINAL',
          labelFa: 'ترمینال و بازگشت سریع تا کف موج ۴',
          probabilityPct: 90,
          conditionFa: 'هم‌پوشانی موج ۴ با ۱ و کوتاه‌شدگی موج ۵',
          actionFa: 'سیو سود سریع و پرهیز از ماندن در اصلاح'
        },
        {
          id: 'SC_TERMINAL_ALT',
          labelFa: 'سناریوی جایگزین کشیدگی اصلاح ABC',
          probabilityPct: 35,
          conditionFa: 'تداوم نوسان پس از لمس کف موج ۴',
          actionFa: 'انتظار برای تکمیل ساختار ۳موجی اصلاحی'
        }
      );
    } else if (scenario.patternType.includes('DIAGONAL')) {
      futureScenarios.push(
        {
          id: 'SC_DIAGONAL_REV',
          labelFa:
            scenario.patternType === 'ENDING_DIAGONAL'
              ? 'بازگشت تند ۸۵٪–۱۰۰٪ پس از قطر پایانی'
              : 'اصلاح موج ۲ پس از قطر پیشرو',
          probabilityPct: 85,
          conditionFa: diagRep?.postDiagonalDropConfirmed
            ? `ریزش ${diagRep.postDiagonalDropPct}٪ تایید شد`
            : 'تکمیل ساختار همگرا/واگرای قطر',
          actionFa:
            scenario.patternType === 'ENDING_DIAGONAL'
              ? 'خروج/سیو سود سریع پیش از بازگشت کامل'
              : 'انتظار برای پول‌بک ۶۱.۸٪ جهت شروع موج ۳'
        },
        {
          id: 'SC_DIAGONAL_ALT',
          labelFa: 'سناریوی جایگزین رنج پیش از شکست قطر',
          probabilityPct: 35,
          conditionFa: 'عدم شکست فوری ضلع روند قطر',
          actionFa: 'پرهیز از ورود زودهنگام تا تایید شکست'
        }
      );
    } else if (scenario.patternType.startsWith('TRIANGLE')) {
      futureScenarios.push(
        {
          id: 'SC_TRIANGLE_THRUST',
          labelFa:
            extTrailing.endingTriangleTriggered
              ? 'مثلث پایانی (موج ۵) ← بازگشت ۷۰٪ تا مبدأ'
              : 'پرتاب پس از اتمام مثلث (E)',
          probabilityPct: extTrailing.endingTriangleTriggered ? 70 : 65,
          conditionFa: triRep?.timingZone === 'INSIDE_BOX_3'
            ? 'شکست داخل باکس ۳ مثلث (بهینه)'
            : 'نزدیک شدن به راس مثلث',
          actionFa: extTrailing.endingTriangleTriggered
            ? 'سیو سود فوری (جدول ۱۴.۱۲)'
            : 'ورود در جهت شکست ضلع E'
        },
        {
          id: 'SC_TRIANGLE_RANGE',
          labelFa: 'سناریوی جایگزین ادامه نوسان رنج در مثلث',
          probabilityPct: 40,
          conditionFa: 'تاخیر شکست ضلع A-C یا B-D در باکس ۳',
          actionFa: 'تبدیل احتمالی به الگوی ترکیبی (Complex)'
        }
      );
    } else if (scenario.patternType.startsWith('FLAT')) {
      futureScenarios.push(
        {
          id: 'SC_RANGE_FLAT',
          labelFa: 'بازار رنج و نوسان فلت (۳-۳-۵)',
          probabilityPct: 60,
          conditionFa: 'نوسان رنج در محدوده ۳۰٪ تا ۵۰٪',
          actionFa: 'پرهیز از تعقیب روند تا شکست کامل تراز B/A'
        },
        {
          id: 'SC_FLAT_BREAK',
          labelFa: 'سناریوی شکست پس از تکمیل موج C فلت',
          probabilityPct: 45,
          conditionFa: 'اتمام موج ۵موجی C در نزدیکی سقف/کف A',
          actionFa: 'آماده‌باش برای شروع روند اصلی بعدی'
        }
      );
    } else if (extTrailing.extendedWave === 'WAVE_5') {
      futureScenarios.push(
        {
          id: 'SC_W5_DROP',
          labelFa: 'ریزش پرقدرت پس از کشیدگی موج ۵',
          probabilityPct: 75,
          conditionFa: extTrailing.extensionLabelFa,
          actionFa: 'سیو سود فوری (جدول ۱۰.۸ / ۱۱.۴)'
        },
        {
          id: 'SC_W5_ALT',
          labelFa: 'سناریوی ادامه اصلاح پیچیده در محدوده سقف',
          probabilityPct: 35,
          conditionFa: 'حمایت موقت در کف موج ۴',
          actionFa: 'حفظ استاپ متحرک در تراز خروج'
        }
      );
    } else if (entryPlan.w2VsAScenario === 'W2') {
      futureScenarios.push(
        {
          id: 'SC_W2_CONT',
          labelFa: 'سناریوی غالب ادامه صعود (W2 ← موج ۳)',
          probabilityPct: Math.max(60, Math.round(entryPlan.scenarioConfidence * 100)),
          conditionFa: 'ساختار ۵ موجی اولیه + اصلاح طلایی',
          actionFa: 'خرید متمرکز در ۶۱.۸٪ یا شکست موج ۱'
        },
        {
          id: 'SC_DOWN_START',
          labelFa: 'سناریوی جایگزین شروع اصلاح/نزول',
          probabilityPct: Math.min(40, 100 - Math.max(60, Math.round(entryPlan.scenarioConfidence * 100))),
          conditionFa: 'در صورت شکست حمایت ۶۱.۸٪ و ضعف مومنتوم',
          actionFa: 'کاهش حجم و فعال‌سازی حد ابطال'
        }
      );
    } else if (entryPlan.w2VsAScenario === 'A') {
      futureScenarios.push(
        {
          id: 'SC_WAVE_A',
          labelFa: 'سناریوی غالب موج A اصلاحی (شروع نزول)',
          probabilityPct: Math.round(entryPlan.scenarioConfidence * 100),
          conditionFa: 'ساختار ۳ موجی / اصلاح کم‌عمق ۳۸.۲٪',
          actionFa: 'ورود نکن — انتظار برای تکمیل موج C'
        },
        {
          id: 'SC_UP_ALT',
          labelFa: 'سناریوی بازگشت صعودی با تایید کندلی',
          probabilityPct: Math.max(25, 100 - Math.round(entryPlan.scenarioConfidence * 100)),
          conditionFa: 'عبور از سقف موج A با کندل قدرتمند',
          actionFa: 'بازشماری به موج ۱–۲'
        }
      );
    } else {
      futureScenarios.push(
        {
          id: 'SC_UNCERTAIN_W2',
          labelFa: 'سناریوی موج ۲ (ادامه صعود با احتمال ۶۰٪)',
          probabilityPct: 60,
          conditionFa: 'در تراز ۶۱.۸٪ با حمایت معتبر',
          actionFa: '۵۰٪ حجم در ۶۱.۸٪ + ۵۰٪ در ۷۸.۶٪'
        },
        {
          id: 'SC_UNCERTAIN_A',
          labelFa: 'سناریوی موج A (شروع نزول ۴۰٪)',
          probabilityPct: 40,
          conditionFa: 'در صورت شکست ۶۱.۸٪ به سمت ۷۸.۶٪',
          actionFa: 'صبر در ۷۸.۶٪ تا تأیید کندل چکش'
        },
        {
          id: 'SC_UNCERTAIN_RANGE',
          labelFa: 'سناریوی رنج موقت تا شکست تراز تایید',
          probabilityPct: 30,
          conditionFa: 'نوسان بین ترازهای ۵۰٪ و ۶۱.۸٪',
          actionFa: 'انتظار برای کندل تایید و پرهیز از شتاب‌زدگی'
        }
      );
    }

    futureScenarios.sort((a, b) => b.probabilityPct - a.probabilityPct);
    if (futureScenarios.length > 3) {
      futureScenarios.splice(3);
    }

    const isAtMarketEnd =
      verts.length > 0 && workingCandles.length - 1 - verts[verts.length - 1].candleIndex <= 5;
    const marketLocationNoteFa = isAtMarketEnd
      ? 'جدول ۸.۸ (انتهای بازار): عدم قطعیت بالا — در نظر گرفتن هم‌زمان ۲ تا ۳ سناریوی فعال الزامی است.'
      : 'جدول ۸.۹ (میانه تاریخچه): ساختار گذشته با اعتبار بالا تثبیت شده و برای کالیبراسیون ادامه مسیر استفاده می‌شود.';

    steps.push({
      stepNumber: 8,
      titleFa: 'گام ۸: سناریو بندی آینده و تفکیک W2 در برابر A',
      status: 'PASSED',
      summaryFa: futureScenarios[0]
        ? `${futureScenarios[0].labelFa} (احتمال ${futureScenarios[0].probabilityPct}٪)`
        : 'تولید سناریوهای فعال',
      detailsFa: [
        ...futureScenarios.map(s => `${s.labelFa} (${s.probabilityPct}٪) ← ${s.actionFa}`),
        marketLocationNoteFa
      ],
      sessions: ['جلسه ۶', 'جلسه ۱۱', 'جلسه ۱۸'],
      edgeCases: []
    });

    // ═══════════════════════════════════════════════════════
    // گام ۹: محاسبه PRZ و TMV (جدول ۱۰)
    // ═══════════════════════════════════════════════════════
    const step9Edges: TriggeredEdgeCase[] = [];
    const proj = TargetProjectionEngine.projectScenario(scenario, workingCandles, parentRole, parentWaveLabel);
    const fibWarnings = proj.fibValidationWarnings || [];

    if (proj.fibValidation && !proj.fibValidation.isValid) {
      pushEdge(step9Edges, {
        id: 'T10_PAIR_RULE',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی PRZ/TMV',
        ruleRef: '10.1–10.5',
        sessionRef: 'جلسه ۷، ۸',
        conditionFa: proj.fibValidation.errors[0] || 'خطا در نقاط لنگر ابزار فیبوناچی',
        actionFa: 'اصلاح جفت‌نقطه مبنای فیبوناچی (۱-۲ برای موج ۳ / ۳-۴ برای موج ۵)',
        severity: 'ERROR'
      });
    }
    if (proj.isWave5RetracementInvalid) {
      pushEdge(step9Edges, {
        id: 'T10_W5_RET_FORBIDDEN',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی PRZ/TMV',
        ruleRef: '10.8',
        sessionRef: 'جلسه ۸',
        conditionFa: 'استفاده از رتریسمنت برای تارگت موج ۵ ممنوع است',
        actionFa: 'فقط از پروجکشن ۳–۴ و سطوح TMV استفاده شود',
        severity: 'WARNING'
      });
    }
    if (fibWarnings.some(w => w.includes('جهت'))) {
      pushEdge(step9Edges, {
        id: 'T10_ORIENTATION',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی PRZ/TMV',
        ruleRef: '10.3',
        sessionRef: 'جلسه ۷',
        conditionFa: 'خطای جهت رسم ابزار فیبوناچی',
        actionFa: 'در صعودی از کف به سقف و در نزولی از سقف به کف رسم کنید',
        severity: 'WARNING'
      });
    }
    if (proj.tmvPrimeApproxIdealWarningFa) {
      pushEdge(step9Edges, {
        id: 'T10_15',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی PRZ/TMV',
        ruleRef: '10.15',
        sessionRef: 'جلسه ۱۸',
        conditionFa: 'تراز TMV Prime و TMV Ideal تقریباً یکسان هستند',
        actionFa: 'حالت نادر — اصلاح موج ۲ بسیار کم‌عمق بوده است',
        severity: 'WARNING'
      });
    }
    if (scenario.patternType === 'ENDING_DIAGONAL') {
      pushEdge(step9Edges, {
        id: 'T10_9_4_ENDING_DIAG',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی و قطر پایانی',
        ruleRef: '9.4',
        sessionRef: 'جلسه ۹',
        conditionFa: 'الگوی قطر پایانی (Ending Diagonal) در انتهای روند قرار دارد',
        actionFa: 'تارگت TMV صعودی حذف شد — آماده‌باش برای سیگنال فروش/خروج تا مبدأ قطر',
        severity: 'WARNING'
      });
    }
    if (proj.overlapReport?.type === 'FULL') {
      pushEdge(step9Edges, {
        id: 'T10_16',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی PRZ/TMV',
        ruleRef: '10.16',
        sessionRef: 'جلسه ۸',
        conditionFa: 'همپوشانی کامل TMV Ideal درون ناحیه PRZ',
        actionFa: 'اعتبار بالا (۹۰٪)',
        severity: 'INFO'
      });
    } else if (proj.overlapReport?.type === 'NONE') {
      pushEdge(step9Edges, {
        id: 'T10_NO_OVERLAP',
        tableNumber: 10,
        tableNameFa: 'جدول ۱۰: فیبوناچی PRZ/TMV',
        ruleRef: '10.17',
        sessionRef: 'جلسه ۸',
        conditionFa: `عدم همپوشانی PRZ و TMV Ideal (فاصله ${proj.overlapReport.gapPct}٪)`,
        actionFa: 'PRZ برای چرخش اصلاحی و TMV برای مقصد حرکت بررسی شود',
        severity: 'INFO'
      });
    }

    steps.push({
      stepNumber: 9,
      titleFa: 'گام ۹: محاسبه PRZ و سطوح سه‌گانه TMV',
      status:
        proj.fibValidation && !proj.fibValidation.isValid
          ? 'BLOCKED'
          : fibWarnings.length > 0 || Boolean(proj.tmvPrimeApproxIdealWarningFa)
          ? 'WARNING'
          : proj.przZones.length > 0 || proj.tmvSummary
          ? 'PASSED'
          : 'SKIPPED',
      summaryFa: proj.tmvSummary
        ? `Prime ${proj.tmvSummary.prime.toLocaleString()} · Ideal ${proj.tmvSummary.ideal100.toLocaleString()} · Alt ${proj.tmvSummary.alternate1618.toLocaleString()}`
        : 'منتظر تکمیل ۲ پیوت برای TMV',
      detailsFa: [
        proj.projectionPairNoteFa || '',
        proj.overlapReport?.noteFa || '',
        proj.forbidWave5RetracementFa || '',
        ...fibWarnings
      ].filter(Boolean),
      sessions: ['جلسه ۷', 'جلسه ۸', 'جلسه ۱۸'],
      edgeCases: step9Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۱۰: توصیه ورود و فیلتر FOMO/کندل (جدول ۱۳)
    // ═══════════════════════════════════════════════════════
    const step10Edges: TriggeredEdgeCase[] = [];
    const finalEntry = entryPlan;
    if (!finalEntry.meetsMin50) {
      pushEdge(step10Edges, {
        id: 'T13_1',
        tableNumber: 13,
        tableNameFa: 'جدول ۱۳: ورود و سیگنال',
        ruleRef: '13.1 / 10.13',
        sessionRef: 'جلسه ۱۱',
        conditionFa: `رتریسمنت (${finalEntry.retracementPct}٪) < ۵۰٪`,
        actionFa: 'ورود نکن (جلوگیری از FOMO)',
        severity: 'WARNING'
      });
    } else if (finalEntry.retracementPct >= 48 && finalEntry.retracementPct < 58) {
      pushEdge(step10Edges, {
        id: 'T13_FALLBACK_50',
        tableNumber: 13,
        tableNameFa: 'جدول ۱۳: ورود و سیگنال',
        ruleRef: '13.4 / 10.6',
        sessionRef: 'جلسه ۱۱',
        conditionFa: `پول‌بک به تراز ۵۰٪ (${finalEntry.retracementPct}٪)`,
        actionFa: 'ورود جایگزین (Fallback ۵۰٪) با نصف حجم و تایید پول‌بک',
        severity: 'INFO'
      });
    }
    if (finalEntry.w2VsAScenario === 'A' && finalEntry.retracementPct >= 35 && finalEntry.retracementPct <= 50) {
      pushEdge(step10Edges, {
        id: 'T13_535_SHALLOW',
        tableNumber: 13,
        tableNameFa: 'جدول ۱۳: تفکیک W2 و A',
        ruleRef: '13.3',
        sessionRef: 'جلسه ۱۱',
        conditionFa: `اصلاح کم‌عمق (${finalEntry.retracementPct}٪) با ریسک سناریوی موج A`,
        actionFa: 'فقط با تایید ۵-۳-۵ و پول‌بک معتبر وارد شوید؛ در غیر این صورت صبر کنید',
        severity: 'WARNING'
      });
    }
    if (finalEntry.retracementPct > 65 && finalEntry.retracementPct < 74) {
      pushEdge(step10Edges, {
        id: 'T13_CROSS_618',
        tableNumber: 13,
        tableNameFa: 'جدول ۱۳: ورود و سیگنال',
        ruleRef: '13.5',
        sessionRef: 'جلسه ۱۱',
        conditionFa: `قیمت (${finalEntry.retracementPct}٪) از ۶۱.۸٪ عبور کرده و به سمت ۷۸.۶٪ می‌رود`,
        actionFa: 'صبر تا رسیدن به ۷۸.۶٪ و تأیید کندل',
        severity: 'WARNING'
      });
    }
    if (finalEntry.candleSignal === 'DOJI_WEAK') {
      pushEdge(step10Edges, {
        id: 'T13_14',
        tableNumber: 13,
        tableNameFa: 'جدول ۱۳: ورود و سیگنال',
        ruleRef: '10.14',
        sessionRef: 'جلسه ۱۱',
        conditionFa: 'کندل آخر از نوع دوجی (سیگنال ضعیف)',
        actionFa: 'صبر تا بسته شدن کندل تأیید',
        severity: 'WARNING'
      });
    } else if (finalEntry.candleSignal === 'HAMMER_OR_ENGULFING') {
      pushEdge(step10Edges, {
        id: 'T13_15',
        tableNumber: 13,
        tableNameFa: 'جدول ۱۳: ورود و سیگنال',
        ruleRef: '10.15',
        sessionRef: 'جلسه ۱۱',
        conditionFa: 'کندل چکش یا مومنتوم هم‌جهت در آخرین کندل',
        actionFa: 'تایید سیگنال ورود',
        severity: 'INFO'
      });
    }

    steps.push({
      stepNumber: 10,
      titleFa: 'گام ۱۰: توصیه ورود، فیلتر FOMO و کندل تأیید',
      status: finalEntry.isFomoBlocked ? 'WARNING' : 'PASSED',
      summaryFa: `${finalEntry.entryZoneLabelFa} · ${finalEntry.candleSignalLabelFa}`,
      detailsFa: [
        ...finalEntry.warnings,
        ...finalEntry.notes
      ],
      sessions: ['جلسه ۱۱'],
      edgeCases: step10Edges
    });

    // ═══════════════════════════════════════════════════════
    // گام ۱۱: مدیریت ریسک، R/R، Trailing Stop و سیو سود ۵۰/۵۰ (جدول ۱۴ و ۱۵)
    // ═══════════════════════════════════════════════════════
    const step11Edges: TriggeredEdgeCase[] = [];
    const finalTrailing = PatternEngines.analyzeExtensionAndTrailing(
      scenario,
      workingCandles,
      proj.tmvSummary?.prime,
      proj.tmvSummary?.ideal100,
      proj.tmvSummary?.alternate1618,
      parentWaveLabel
    );

    if (finalTrailing.trailingStopStatus === 'INACTIVE_WARNING') {
      pushEdge(step11Edges, {
        id: 'T14_NO_TRAILING_STOP',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: '14.1',
        sessionRef: 'جلسه ۱۱',
        conditionFa: 'حد ضرر متحرک فعال نیست (داده موج مبنا ناکافی)',
        actionFa: 'NO_TRAILING_STOP — پیش از ورود، حد ابطال را مشخص کنید',
        severity: 'WARNING'
      });
    }
    if (finalTrailing.isTerminalFromW3ExtOverlap) {
      pushEdge(step11Edges, {
        id: 'T14_W3_EXT_OVERLAP',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: '11.13',
        sessionRef: 'جلسه ۶، ۱۸',
        conditionFa: 'موج ۳ کشیده شده و موج ۴ با موج ۱ تداخل کرده است',
        actionFa: 'ساختار به ترمینال / قطر تغییر وضعیت داد؛ ریسک را کاهش دهید',
        severity: 'WARNING'
      });
    }
    if (finalEntry.riskRewardRatio !== null && finalEntry.riskRewardRatio < 1) {
      pushEdge(step11Edges, {
        id: 'T14_8',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: '14.8 / 11.12',
        sessionRef: 'جلسه ۱۱',
        conditionFa: `نسبت R/R (${finalEntry.riskRewardRatio}) کمتر از ۱`,
        actionFa: 'ورود ممنوع — ریسک بیش از پاداش است',
        severity: 'WARNING'
      });
    } else if (finalEntry.riskRewardRatio !== null && finalEntry.riskRewardRatio >= 2) {
      pushEdge(step11Edges, {
        id: 'T14_RR_GOOD',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: '14.9 / 11.13',
        sessionRef: 'جلسه ۱۱',
        conditionFa: `نسبت R/R (${finalEntry.riskRewardRatio}) ≥ ۲`,
        actionFa: 'ستاپ با نسبت ریسک به ریوارد مطلوب (تایید شده)',
        severity: 'INFO'
      });
    }
    if (scenario.patternType === 'ENDING_DIAGONAL') {
      pushEdge(step11Edges, {
        id: 'T14_ENDING_DIAG_STOP',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: '14.5',
        sessionRef: 'جلسه ۹، ۱۹',
        conditionFa: 'قطر پایانی تشخیص داده شد (احتمال ریزش تند ۸۵٪–۱۰۰٪)',
        actionFa: 'فعال‌سازی استاپ فشرده ۰.۹۷ و آماده‌باش برای خروج کامل',
        severity: 'WARNING'
      });
    } else if (scenario.patternType === 'TERMINAL') {
      pushEdge(step11Edges, {
        id: 'T14_TERMINAL_STOP',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: '14.6',
        sessionRef: 'جلسه ۶، ۱۹',
        conditionFa: 'الگوی ترمینال فعال است',
        actionFa: 'تنظیم استاپ حفاظتی ۰.۹۸ و سیو سود مرحله‌ای تا کف موج ۴',
        severity: 'WARNING'
      });
    }
    if (finalTrailing.trailingStopStage === 'IMMEDIATE_PROFIT_TAKING') {
      pushEdge(step11Edges, {
        id: 'T14_EXT',
        tableNumber: 14,
        tableNameFa: 'جدول ۱۴: مدیریت ریسک',
        ruleRef: finalTrailing.endingTriangleTriggered ? '14.12' : '14.4 / 14.10–11',
        sessionRef: 'جلسه ۶، ۹، ۱۵، ۱۸',
        conditionFa: finalTrailing.trailingStopLabelFa,
        actionFa: 'سیو سود فوری و بستن بخش عمده پوزیشن',
        severity: 'WARNING'
      });
    }

    steps.push({
      stepNumber: 11,
      titleFa: 'گام ۱۱: مدیریت ریسک، نسبت R/R و استاپ متحرک TMV',
      status:
        finalTrailing.trailingStopStage === 'IMMEDIATE_PROFIT_TAKING' ||
        finalTrailing.trailingStopStatus === 'INACTIVE_WARNING'
          ? 'WARNING'
          : 'PASSED',
      summaryFa: `${finalTrailing.trailingStopLabelFa}${finalTrailing.trailingStopPrice !== null && finalTrailing.trailingStopPrice !== undefined ? ` (${finalTrailing.trailingStopPrice.toLocaleString()})` : ''} · ${finalEntry.riskRewardVerdictFa}`,
      detailsFa: [
        finalTrailing.trailingStopDescFa,
        ...(finalTrailing.extensionUnconfirmedReasonFa ? [finalTrailing.extensionUnconfirmedReasonFa] : []),
        ...finalTrailing.partialProfitPlanFa
      ],
      sessions: ['جلسه ۶', 'جلسه ۹', 'جلسه ۱۱', 'جلسه ۱۵', 'جلسه ۱۸', 'جلسه ۱۹'],
      edgeCases: step11Edges
    });

    const elapsedMs = Math.max(
      1,
      Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10
    );
    const hasBlocked = steps.some(s => s.status === 'BLOCKED');
    const hasWarn = steps.some(s => s.status === 'WARNING');

    return {
      marketType,
      startTf,
      finalTf: multiTfSummary.finalTf || timeframe,
      maxAllowedDegree: specMaxDegree,
      reachedDegree: Math.min(currentDegreeLevel, maxAllowedVisualDegree),
      absoluteBottomIndex: bottomEval.absoluteBottomIdx,
      absoluteBottomPrice: bottomEval.absoluteBottomPrice,
      absoluteBottomValid: bottomEval.formed && !bottomEval.validLowInvalidated,
      executionMs: elapsedMs,
      budgetOk: elapsedMs < 500,
      overallStatus: hasBlocked ? 'BLOCKED' : hasWarn ? 'WARNING' : 'PASSED',
      steps,
      edgeCasesTriggered: allEdges,
      priorityRankedCandidates,
      futureScenarios,
      entryActionFa: finalEntry.entryZoneLabelFa,
      riskActionFa: `${finalTrailing.trailingStopLabelFa} | ${finalEntry.riskRewardVerdictFa}`,
      trailingStopPrice: finalTrailing.trailingStopPrice ?? null,
      trailingStopStatus: finalTrailing.trailingStopStatus,
      multiTfRefinementSummary: multiTfSummary,
      dailyNeedsLowerTf: multiTfSummary.dailyNeedsLowerTf,
      recommendedLowerTimeframes: multiTfSummary.recommendedLowerTimeframes,
      dailyLowerTfReasonFa: multiTfSummary.dailyLowerTfReasonFa,
      impulsiveLegsMayBe5Wave: multiTfSummary.impulsiveLegsMayBe5Wave,
      fibValidationWarnings: fibWarnings,
      relabelingSuggestions: multiTfSummary.relabelingSuggestions,
      promotionOpportunity: {
        shouldPromote: promo.shouldPromote,
        canPromoteDegree: promo.canPromoteDegree,
        fromDegree: promo.fromDegree,
        toDegree: promo.toDegree,
        reasonFa: promo.reasonFa
      },
      coarseCycleAudit: {
        windowUsed: coarseEval.windowUsed,
        pivotCount: coarseEval.pivots.length,
        nonAlternatingSkipped: coarseEval.nonAlternatingSkipped,
        candidateCount: coarseEval.candidateCount,
        selectedPattern: coarseEval.selectedPattern,
        selectedPriorityRank: coarseEval.selectedPriorityRank,
        confidence: coarseEval.confidence,
        boundaryFlags: coarseEval.boundaryFlags
      },
      finalValidationChecklist
    };
  }
}

function relabelingNoteHasLastWaveViolation(scenario: WaveScenario): boolean {
  if (!scenario.vertices || scenario.vertices.length < 6) return false;
  const lastLabel = (scenario.vertices[scenario.vertices.length - 1]?.label || '')
    .replace(/[()VW\s]/g, '')
    .toUpperCase();
  if (lastLabel !== '5' && lastLabel !== 'C') return false;
  const lastIdx = scenario.vertices[scenario.vertices.length - 1].candleIndex;
  const prevIdx = scenario.vertices[scenario.vertices.length - 2].candleIndex;
  return lastIdx <= prevIdx;
}


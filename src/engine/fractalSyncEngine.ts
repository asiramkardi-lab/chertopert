/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Fractal Synchronization & Strict Parent-Interval Alignment Engine
 * Ensures:
 * 1. Subwaves always span the exact candle interval [startIdx, endIdx] of their parent leg (neither less nor more).
 * 2. Lower-TF edits propagate cleanly bottom-up through every parent level, root macro scenario, drillStack, and Fractal Tree.
 * 3. Higher-TF leg edits propagate top-down to align cached child subwaves.
 * 4. Strict mutual exclusion between MOTIVE and CORRECTIVE pattern families across all timeframes.
 */

import {
  Candle,
  DrillDownContext,
  FractalNode,
  PatternFamily,
  WaveDegree,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import { getRealOrFallbackCandles } from '../data/marketDataService';
import { RulesEngine, inferWaveRole } from './rulesEngine';

export const MOTIVE_PATTERN_FAMILIES: PatternFamily[] = [
  'IDEAL_CYCLE',
  'TERMINAL',
  'ANTI_TERMINAL',
  'LEADING_DIAGONAL',
  'ANTI_LEADING_DIAGONAL',
  'ENDING_DIAGONAL',
  'ANTI_DIAGONAL'
];

export const CORRECTIVE_PATTERN_FAMILIES: PatternFamily[] = [
  'ZIGZAG',
  'FLAT_REGULAR',
  'FLAT_EXPANDED',
  'FLAT_RUNNING',
  'TRIANGLE_CONVERGING',
  'TRIANGLE_EXPANDING',
  'COMPLEX_COMBINATION'
];

export function filterPatternsForRole(parentRole: WaveRole, includeAntiCycleInCorrective = true): PatternFamily[] {
  if (parentRole === 'MOTIVE') {
    return [...MOTIVE_PATTERN_FAMILIES];
  }
  if (parentRole === 'CORRECTIVE') {
    return includeAntiCycleInCorrective
      ? [...CORRECTIVE_PATTERN_FAMILIES, 'ANTI_CYCLE']
      : [...CORRECTIVE_PATTERN_FAMILIES];
  }
  return [
    ...MOTIVE_PATTERN_FAMILIES,
    'ANTI_CYCLE',
    ...CORRECTIVE_PATTERN_FAMILIES
  ];
}

export function isPatternAllowedForRole(pattern: PatternFamily, parentRole: WaveRole): boolean {
  if (parentRole === 'ROOT') return true;
  if (parentRole === 'MOTIVE') return MOTIVE_PATTERN_FAMILIES.includes(pattern);
  return CORRECTIVE_PATTERN_FAMILIES.includes(pattern) || pattern === 'ANTI_CYCLE';
}

/**
 * Extracts normalized destination wave label (e.g. "موج 1→2" -> "2", "موج W→X" -> "X").
 */
function extractTargetWaveToken(waveLabel?: string): string {
  if (!waveLabel) return '';
  const tail = waveLabel.split(/[←→>-]/).pop() || waveLabel;
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return tail
    .replace(/[۰-۹]/g, ch => String(fa.indexOf(ch)))
    .replace(/[٠-٩]/g, ch => String(ar.indexOf(ch)))
    .replace(/موج/g, '')
    .replace(/[()\[\]\s]/g, '')
    .toUpperCase();
}

/**
 * Enforces strict parent/child pattern & wave-slot isolation per Bahari rules:
 * - Hard mutual exclusion between MOTIVE and CORRECTIVE families.
 * - Triangles (Converging/Expanding) are strictly forbidden in Wave 1, 2, 3, 5, A, C.
 * - Ending Diagonals are forbidden in Wave 1 or A; Leading Diagonals are forbidden in Wave 5 or C.
 */
export function isPatternAllowedForParentSlot(
  pattern: PatternFamily,
  parentRole: WaveRole,
  waveLabel?: string
): boolean {
  if (!isPatternAllowedForRole(pattern, parentRole)) return false;
  if (parentRole === 'ROOT') return true;

  const token = extractTargetWaveToken(waveLabel);
  if (!token) return true;

  if (pattern === 'TRIANGLE_CONVERGING' || pattern === 'TRIANGLE_EXPANDING') {
    if (['1', '2', '3', '5', 'A', 'C'].includes(token)) {
      return false;
    }
  }
  if ((pattern === 'ENDING_DIAGONAL' || pattern === 'ANTI_DIAGONAL') && ['1', 'A'].includes(token)) {
    return false;
  }
  if ((pattern === 'LEADING_DIAGONAL' || pattern === 'ANTI_LEADING_DIAGONAL') && ['5', 'C'].includes(token)) {
    return false;
  }
  return true;
}

/**
 * Deep-clones a scenario so child and parent branches never share mutable vertex/rule/metadata references.
 */
export function cloneIsolatedScenario(
  sc: WaveScenario,
  scope?: { parentNodeId?: string; parentLegLabel?: string }
): WaveScenario {
  return {
    ...sc,
    ...(scope?.parentNodeId !== undefined ? { parentNodeId: scope.parentNodeId } : {}),
    ...(scope?.parentLegLabel !== undefined ? { parentLegLabel: scope.parentLegLabel } : {}),
    vertices: sc.vertices.map(v => ({ ...v })),
    targets: sc.targets ? sc.targets.map(t => ({ ...t })) : [],
    rulesResults: sc.rulesResults ? sc.rulesResults.map(r => ({ ...r })) : [],
    metadata: sc.metadata
      ? {
          ...sc.metadata,
          ...(sc.metadata.sequencePhases
            ? { sequencePhases: sc.metadata.sequencePhases.map(p => ({ ...p })) }
            : {})
        }
      : undefined
  };
}

/**
 * Strictly checks whether a sub-scenario map key belongs directly to a given (parentNodeKeyOrId, parentScenarioId)
 * pair, preventing cross-branch leaks when sibling branches share scenario IDs or nested drill paths.
 */
export function doesSubKeyBelongToParent(
  key: string,
  parentScenarioId: string,
  parentNodeKeyOrId?: string
): { matches: boolean; legIndex: number | null } {
  const marker = `__${parentScenarioId}__`;
  const markerIdx = key.lastIndexOf(marker);
  if (markerIdx === -1) return { matches: false, legIndex: null };

  const prefix = key.slice(0, markerIdx);
  const suffix = key.slice(markerIdx + marker.length);
  const legMatch = suffix.match(/^(?:leg)?(\d+)__[^_]+$/);
  if (!legMatch) return { matches: false, legIndex: null };

  if (parentNodeKeyOrId && parentNodeKeyOrId.trim().length > 0) {
    const normPrefix = prefix.trim();
    const normParent = parentNodeKeyOrId.trim();
    const rootEquiv = normPrefix.toUpperCase() === 'ROOT' && normParent.toUpperCase() === 'ROOT';
    const exactMatch = normPrefix === normParent;
    if (!rootEquiv && !exactMatch) {
      return { matches: false, legIndex: null };
    }
  }

  return { matches: true, legIndex: parseInt(legMatch[1], 10) };
}

/**
 * Resolves the exact [startIdx, endIdx] in a candle array corresponding to a parent leg's [startTimestamp, endTimestamp].
 */
export function resolveWindowCandleBounds(
  candles: Candle[],
  startTimestamp: number,
  endTimestamp: number
): { startIdx: number; endIdx: number } {
  if (candles.length === 0) return { startIdx: 0, endIdx: 0 };
  if (candles.length === 1) return { startIdx: 0, endIdx: 0 };

  const minTs = Math.min(startTimestamp, endTimestamp);
  const maxTs = Math.max(startTimestamp, endTimestamp);

  let startIdx = 0;
  let bestStartDiff = Infinity;
  for (let i = 0; i < candles.length; i++) {
    const diff = Math.abs(candles[i].timestamp - minTs);
    if (diff < bestStartDiff) {
      bestStartDiff = diff;
      startIdx = i;
    }
  }

  let endIdx = candles.length - 1;
  let bestEndDiff = Infinity;
  for (let i = startIdx; i < candles.length; i++) {
    const diff = Math.abs(candles[i].timestamp - maxTs);
    if (diff <= bestEndDiff) {
      bestEndDiff = diff;
      endIdx = i;
    }
  }

  if (endIdx <= startIdx && candles.length > 1) {
    if (startIdx < candles.length - 1) {
      endIdx = Math.min(candles.length - 1, startIdx + 1);
    } else {
      startIdx = Math.max(0, endIdx - 1);
    }
  }

  return { startIdx, endIdx };
}

/**
 * Resolves candle-safe anchor prices for a lower-timeframe drill-down window.
 * Keeps the parent's exact vertex price when it lies within the lower-TF boundary candle's OHLC range
 * (plus a small tolerance), and snaps cleanly to the lower-TF boundary candle's directional extreme
 * when live lower-TF data diverges from the higher-TF candle wick (preventing vertical spikes off candles).
 */
export function resolveCandleSafeAnchorPrices(
  candles: Candle[],
  startIdx: number,
  endIdx: number,
  direction: 'BULLISH' | 'BEARISH',
  parentStartPrice?: number,
  parentEndPrice?: number
): { startPrice?: number; endPrice?: number } {
  if (candles.length === 0) {
    return { startPrice: parentStartPrice, endPrice: parentEndPrice };
  }
  const safeStart = Math.max(0, Math.min(candles.length - 1, startIdx));
  const safeEnd = Math.max(safeStart, Math.min(candles.length - 1, endIdx));
  const cStart = candles[safeStart];
  const cEnd = candles[safeEnd];
  const isBull = direction === 'BULLISH';

  const snapOne = (candle: Candle, parentPrice: number | undefined, preferLow: boolean): number | undefined => {
    const fallbackExtreme = preferLow ? candle.low : candle.high;
    if (typeof parentPrice !== 'number' || !Number.isFinite(parentPrice)) {
      return fallbackExtreme;
    }
    const barRange = Math.max(candle.high - candle.low, Math.abs(candle.close) * 0.004);
    const tol = barRange * 0.35;
    if (parentPrice >= candle.low - tol && parentPrice <= candle.high + tol) {
      return parentPrice;
    }
    return fallbackExtreme;
  };

  return {
    startPrice: snapOne(cStart, parentStartPrice, isBull),
    endPrice: snapOne(cEnd, parentEndPrice, !isBull)
  };
}

/**
 * Selects the strongest local candlestick pivot (highest high or lowest low) inside [winStart, winEnd]
 * near a target index when a complex/corrective internal vertex must be relocated inside a parent window.
 */
function pickBestCandleExtremeInRange(
  candles: Candle[],
  winStart: number,
  winEnd: number,
  targetIdx: number,
  wantsHigh: boolean,
  preferredPriceBand?: { min?: number; max?: number }
): { idx: number; price: number } {
  const s = Math.max(0, Math.min(candles.length - 1, winStart));
  const e = Math.max(s, Math.min(candles.length - 1, winEnd));
  const clampedTarget = Math.max(s, Math.min(e, targetIdx));
  const searchRadius = Math.max(1, Math.min(4, Math.floor((e - s) / 3)));
  const rStart = Math.max(s, clampedTarget - searchRadius);
  const rEnd = Math.min(e, clampedTarget + searchRadius);

  let bestIdx = clampedTarget;
  let bestPrice = wantsHigh ? candles[clampedTarget].high : candles[clampedTarget].low;
  let bestScore = -Infinity;

  for (let i = rStart; i <= rEnd; i++) {
    const p = wantsHigh ? candles[i].high : candles[i].low;
    const distPenalty = Math.abs(i - clampedTarget) * 0.015;
    let bandBonus = 0;
    if (preferredPriceBand) {
      const aboveMin = preferredPriceBand.min === undefined || p >= preferredPriceBand.min;
      const belowMax = preferredPriceBand.max === undefined || p <= preferredPriceBand.max;
      if (aboveMin && belowMax) {
        bandBonus = 1000;
      }
    }
    const extScore = (wantsHigh ? p : -p) + bandBonus - distPenalty * Math.max(1, Math.abs(p) * 0.005);
    if (extScore > bestScore) {
      bestScore = extScore;
      bestIdx = i;
      bestPrice = p;
    }
  }

  return { idx: bestIdx, price: bestPrice };
}

/**
 * Enforces that a subwave scenario's vertices span EXACTLY [startIdx, endIdx]
 * (first vertex pinned at startIdx, last vertex pinned at endIdx, internal vertices strictly ordered inside).
 * Pattern-aware for Complex Corrective (W-X-Y / W-X-Y-XX-Z), Expanded/Regular Flats, and Triangles so
 * X-wave connector polarity, expanded-B extremes, and alternating triangle swings remain geometrically faithful.
 */
export function alignSubwaveToParentInterval(
  vertices: WaveVertex[],
  startIdx: number,
  endIdx: number,
  candles: Candle[],
  anchorStartPrice?: number,
  anchorEndPrice?: number,
  options?: {
    patternType?: PatternFamily;
    direction?: 'BULLISH' | 'BEARISH';
  }
): WaveVertex[] {
  if (vertices.length === 0 || candles.length === 0) return vertices.map(v => ({ ...v }));

  const safeStart = Math.max(0, Math.min(candles.length - 1, startIdx));
  const safeEnd = Math.max(safeStart, Math.min(candles.length - 1, endIdx));

  if (vertices.length === 1) {
    return [
      {
        ...vertices[0],
        candleIndex: safeStart,
        timestamp: candles[safeStart].timestamp,
        price: anchorStartPrice ?? vertices[0].price
      }
    ];
  }

  const n = vertices.length;
  const span = Math.max(n - 1, safeEnd - safeStart);
  const cloned = vertices.map(v => ({ ...v }));
  const patternType = options?.patternType;

  // Infer overall bullish/bearish polarity so moved internal vertices snap to the true peak (high) or trough (low)
  const inferredStartPrice =
    typeof anchorStartPrice === 'number' && Number.isFinite(anchorStartPrice)
      ? anchorStartPrice
      : vertices[0].price;
  const inferredEndPrice =
    typeof anchorEndPrice === 'number' && Number.isFinite(anchorEndPrice)
      ? anchorEndPrice
      : vertices[n - 1].price;
  const isOverallBull =
    options?.direction !== undefined
      ? options.direction === 'BULLISH'
      : inferredEndPrice >= inferredStartPrice;

  const isComplexCombination = patternType === 'COMPLEX_COMBINATION';
  const isExpandedOrRunningFlat = patternType === 'FLAT_EXPANDED' || patternType === 'FLAT_RUNNING';
  const isRegularFlat = patternType === 'FLAT_REGULAR';
  const isTriangle = patternType === 'TRIANGLE_CONVERGING' || patternType === 'TRIANGLE_EXPANDING';

  // For triangles, Leg A polarity determines alternating A/B/C/D/E peaks & troughs
  const firstLegUp = vertices.length >= 2 ? vertices[1].price >= vertices[0].price : isOverallBull;

  const inferVertexWantsHigh = (i: number): boolean => {
    // Explicit pattern-aware polarity for complex corrective & flats so B-exceeds-0 or X-connectors never invert
    if (isComplexCombination) {
      // 0 -> W (1) -> X (2) -> Y (3) -> XX (4) -> Z (5): odd = actionary extreme, even = X-connector extreme
      return isOverallBull ? i % 2 === 1 : i % 2 === 0;
    }
    if (isExpandedOrRunningFlat || isRegularFlat) {
      // 0 -> A (1) -> B (2) -> C (3): A moves with overall corrective direction, B retraces against A
      return isOverallBull ? i % 2 === 1 : i % 2 === 0;
    }
    if (isTriangle) {
      return firstLegUp ? i % 2 === 1 : i % 2 === 0;
    }
    const prevP = vertices[i - 1]?.price;
    const currP = vertices[i]?.price;
    const nextP = vertices[i + 1]?.price;
    if (Number.isFinite(prevP) && Number.isFinite(currP) && Number.isFinite(nextP)) {
      if (currP >= prevP && currP >= nextP) return true;
      if (currP <= prevP && currP <= nextP) return false;
    }
    // Fallback to alternating Elliott parity (odd vertices = peaks in bullish, troughs in bearish)
    return isOverallBull ? i % 2 === 1 : i % 2 === 0;
  };

  // Pin first vertex strictly to parent start candle
  cloned[0].candleIndex = safeStart;
  cloned[0].timestamp = candles[safeStart].timestamp;
  if (typeof anchorStartPrice === 'number' && Number.isFinite(anchorStartPrice)) {
    cloned[0].price = anchorStartPrice;
  } else if (vertices[0].candleIndex !== safeStart && candles[safeStart]) {
    cloned[0].price = isOverallBull ? candles[safeStart].low : candles[safeStart].high;
  }

  // Pin last vertex strictly to parent end candle
  cloned[n - 1].candleIndex = safeEnd;
  cloned[n - 1].timestamp = candles[safeEnd].timestamp;
  if (typeof anchorEndPrice === 'number' && Number.isFinite(anchorEndPrice)) {
    cloned[n - 1].price = anchorEndPrice;
  } else if (vertices[n - 1].candleIndex !== safeEnd && candles[safeEnd]) {
    cloned[n - 1].price = isOverallBull ? candles[safeEnd].high : candles[safeEnd].low;
  }

  // Distribute/clamp internal vertices strictly inside (safeStart, safeEnd) with monotone increasing indices
  if (safeEnd - safeStart >= n - 1) {
    const oldStart = vertices[0].candleIndex;
    const oldSpan = Math.max(1, vertices[n - 1].candleIndex - oldStart);
    // Preserve clean minimum bar separation between W-X-Y / W-X-Y-XX-Z legs when candle window allows
    const minComplexStep =
      isComplexCombination && safeEnd - safeStart >= (n - 1) * 3
        ? 2
        : 1;

    for (let i = 1; i < n - 1; i++) {
      const origIdx = cloned[i].candleIndex;
      const remainingSteps = n - 1 - i;
      const minAllowed = Math.min(
        safeEnd - remainingSteps,
        cloned[i - 1].candleIndex + minComplexStep
      );
      const maxAllowed = Math.max(
        minAllowed,
        safeEnd - remainingSteps * minComplexStep
      );
      let candidate = origIdx;
      const wasOutOfBounds = candidate <= safeStart || candidate >= safeEnd || candidate < minAllowed || candidate > maxAllowed;
      if (candidate <= safeStart || candidate >= safeEnd) {
        const ratio = (vertices[i].candleIndex - oldStart) / oldSpan;
        candidate = safeStart + Math.round(ratio * span);
      }
      const clampedIdx = Math.max(minAllowed, Math.min(maxAllowed, candidate));

      if (!wasOutOfBounds && clampedIdx === origIdx && candles[clampedIdx]) {
        cloned[i].candleIndex = clampedIdx;
        cloned[i].timestamp = candles[clampedIdx].timestamp;
        continue;
      }

      const wantsHigh = inferVertexWantsHigh(i);
      if ((isComplexCombination || isExpandedOrRunningFlat || isRegularFlat || isTriangle) && candles[clampedIdx]) {
        // Compute preferred price band so relocated complex/flat vertices preserve Elliott geometry on real candles
        let preferredBand: { min?: number; max?: number } | undefined;
        const p0 = cloned[0].price;
        const pPrev = cloned[i - 1].price;
        if (isComplexCombination && i % 2 === 0 && i >= 2) {
          // X or XX connector should stay inside the prior leg [origin, W/Y] rather than breaking beyond origin
          const lo = Math.min(p0, pPrev);
          const hi = Math.max(p0, pPrev);
          preferredBand = { min: lo, max: hi };
        } else if (isExpandedOrRunningFlat && i === 2) {
          // Expanded/Running Flat B ideally exceeds Wave 0 extreme
          preferredBand = isOverallBull ? { max: p0 } : { min: p0 };
        } else if (isRegularFlat && i === 2) {
          // Regular Flat B retraces 61.8% - 100% of Wave A
          const lenA = Math.abs(pPrev - p0);
          if (lenA > 1e-6) {
            preferredBand = isOverallBull
              ? { min: p0, max: pPrev - lenA * 0.618 }
              : { min: pPrev + lenA * 0.618, max: p0 };
          }
        }

        const picked = pickBestCandleExtremeInRange(
          candles,
          minAllowed,
          maxAllowed,
          clampedIdx,
          wantsHigh,
          preferredBand
        );
        cloned[i].candleIndex = picked.idx;
        cloned[i].timestamp = candles[picked.idx].timestamp;
        cloned[i].price = picked.price;
      } else {
        cloned[i].candleIndex = clampedIdx;
        if (candles[clampedIdx]) {
          cloned[i].timestamp = candles[clampedIdx].timestamp;
          if (clampedIdx !== origIdx) {
            cloned[i].price = wantsHigh ? candles[clampedIdx].high : candles[clampedIdx].low;
          }
        }
      }
    }
  } else {
    const availableSpan = Math.max(0, safeEnd - safeStart);
    for (let i = 1; i < n - 1; i++) {
      const origIdx = cloned[i].candleIndex;
      const proportionalIdx = safeStart + Math.round((i / (n - 1)) * availableSpan);
      const clampedIdx = Math.max(safeStart, Math.min(safeEnd, proportionalIdx));
      cloned[i].candleIndex = clampedIdx;
      if (candles[clampedIdx]) {
        cloned[i].timestamp = candles[clampedIdx].timestamp;
        if (clampedIdx !== origIdx) {
          cloned[i].price = inferVertexWantsHigh(i) ? candles[clampedIdx].high : candles[clampedIdx].low;
        }
      }
    }
  }

  return cloned;
}

/**
 * Aligns, isolates, re-validates, hydrates Bahari 19-session metadata, and re-ranks subwave scenarios
 * strictly hard-rule-first so low-timeframe drill-downs never surface a broken or cross-role wave count as primary.
 */
export function alignAndRevalidateSubwaveScenarios(params: {
  rawScenarios: WaveScenario[];
  startIdx: number;
  endIdx: number;
  candles: Candle[];
  role: WaveRole;
  direction: 'BULLISH' | 'BEARISH';
  waveLabel: string;
  parentStartPrice?: number;
  parentEndPrice?: number;
  parentNodeId?: string;
  strictRoleIsolation?: boolean;
}): WaveScenario[] {
  const {
    rawScenarios,
    startIdx,
    endIdx,
    candles,
    role,
    direction,
    waveLabel,
    parentStartPrice,
    parentEndPrice,
    parentNodeId,
    strictRoleIsolation = true
  } = params;

  const { startPrice, endPrice } = resolveCandleSafeAnchorPrices(
    candles,
    startIdx,
    endIdx,
    direction,
    parentStartPrice,
    parentEndPrice
  );

  // Enforce strict parent/child role & wave-slot isolation before alignment
  const roleScopedScenarios = strictRoleIsolation
    ? rawScenarios.filter(sc => isPatternAllowedForParentSlot(sc.patternType, role, waveLabel))
    : rawScenarios;

  const revalidated = roleScopedScenarios.map(rawSc => {
    const isolated = cloneIsolatedScenario(rawSc, {
      ...(parentNodeId !== undefined ? { parentNodeId } : {}),
      parentLegLabel: waveLabel
    });
    const aligned = alignSubwaveToParentInterval(
      isolated.vertices,
      startIdx,
      endIdx,
      candles,
      startPrice,
      endPrice,
      {
        patternType: isolated.patternType,
        direction: isolated.direction
      }
    );
    const val = RulesEngine.validateStructure(
      isolated.patternType,
      aligned,
      isolated.direction,
      role,
      waveLabel,
      candles
    );
    return RulesEngine.withScenarioValidationMetadata(
      {
        ...isolated,
        vertices: aligned,
        validityScore: val.validityScore,
        idealnessScore: val.idealnessScore,
        confidenceScore: val.confidenceScore,
        invalidationPrice: val.invalidationPrice,
        targets: val.targets,
        rulesResults: val.rules
      },
      val,
      candles
    );
  });

  const isHardOk = (sc: WaveScenario) =>
    sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed) &&
    !sc.isExcludedRunningFlat &&
    !sc.isInvalidTriangle;

  const sorted = [...revalidated].sort((a, b) => {
    const aOk = isHardOk(a);
    const bOk = isHardOk(b);
    if (aOk !== bOk) return aOk ? -1 : 1;

    // Bahari C26 / Session 13 priority: prefer valid simple Zigzag/Flat over Complex Combination
    // unless Complex Combination beats it decisively in validity (>= 10 pts)
    const aIsComplex = a.patternType === 'COMPLEX_COMBINATION';
    const bIsComplex = b.patternType === 'COMPLEX_COMBINATION';
    const scoreDiff = b.validityScore - a.validityScore;
    if (aOk && bOk && aIsComplex !== bIsComplex && Math.abs(scoreDiff) < 10) {
      return aIsComplex ? 1 : -1;
    }

    if (Math.abs(scoreDiff) >= 6) return scoreDiff;
    const priDiff =
      RulesEngine.getPatternPriorityRank(a.patternType) -
      RulesEngine.getPatternPriorityRank(b.patternType);
    if (priDiff !== 0) return priDiff;
    return scoreDiff;
  });

  const primaryId = sorted[0]?.id;
  let selectedCount = 0;
  return sorted.map(sc => {
    const isPrim = sc.id === primaryId;
    const shouldOverlay = isPrim || (isHardOk(sc) && selectedCount < 3);
    if (shouldOverlay) selectedCount++;
    return {
      ...sc,
      isPrimary: isPrim,
      isSelectedForTree: shouldOverlay
    };
  });
}

/**
 * Automatic Sub-Wave Generator for a specific parent scenario leg.
 * Encapsulates parent-leg role inference (including Complex Combination W/X/Y/XX/Z & sequential phases),
 * candle interval binding, candidate generation, complex corrective alignment, and strict parent/child isolation.
 */
export function generateAlignedSubwavesForParentLeg(params: {
  parentScenario: WaveScenario;
  legIndex: number;
  candles: Candle[];
  targetTimeframe: string;
  targetDegree: WaveDegree;
  parentNodeId?: string;
}): {
  role: WaveRole;
  direction: 'BULLISH' | 'BEARISH';
  waveLabel: string;
  startIdx: number;
  endIdx: number;
  scenarios: WaveScenario[];
} {
  const { parentScenario, legIndex, candles, targetTimeframe, targetDegree, parentNodeId } = params;
  const vStart = parentScenario.vertices[legIndex];
  const vEnd = parentScenario.vertices[legIndex + 1];

  if (!vStart || !vEnd || candles.length === 0) {
    return {
      role: 'MOTIVE',
      direction: parentScenario.direction,
      waveLabel: '',
      startIdx: 0,
      endIdx: 0,
      scenarios: []
    };
  }

  const startTs = Math.min(vStart.timestamp, vEnd.timestamp);
  const endTs = Math.max(vStart.timestamp, vEnd.timestamp);
  const { startIdx, endIdx } = resolveWindowCandleBounds(candles, startTs, endTs);
  const role = inferWaveRole(vEnd.label, parentScenario.patternType, legIndex, parentScenario);
  const direction: 'BULLISH' | 'BEARISH' = vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH';
  const waveLabel = `موج ${vStart.label}→${vEnd.label}`;
  const effectiveParentId = parentNodeId || parentScenario.id;

  const rawGenerated = RulesEngine.generateCandidateScenarios(
    candles,
    targetTimeframe,
    targetDegree,
    startIdx,
    role,
    direction,
    effectiveParentId,
    waveLabel,
    endIdx
  );

  // Scope IDs uniquely to parentNodeId + legIndex so sibling branches never collide on scenario IDs
  const scopePrefix = `${effectiveParentId}_L${legIndex}`;
  const scopedRaw = rawGenerated.map(sc => ({
    ...sc,
    id: sc.id.startsWith(scopePrefix) ? sc.id : `${scopePrefix}_${sc.id}`,
    parentNodeId: effectiveParentId,
    parentLegLabel: waveLabel
  }));

  const scenarios = alignAndRevalidateSubwaveScenarios({
    rawScenarios: scopedRaw,
    startIdx,
    endIdx,
    candles,
    role,
    direction,
    waveLabel,
    parentStartPrice: vStart.price,
    parentEndPrice: vEnd.price,
    parentNodeId: effectiveParentId,
    strictRoleIsolation: true
  });

  return {
    role,
    direction,
    waveLabel,
    startIdx,
    endIdx,
    scenarios
  };
}

/**
 * Finds closest candle index by timestamp on a target timeframe candle array.
 */
function findClosestCandleIndex(candles: Candle[], timestamp: number, fallbackIdx: number): number {
  if (candles.length === 0) return fallbackIdx;
  let bestIdx = Math.max(0, Math.min(candles.length - 1, fallbackIdx));
  let bestDiff = Infinity;
  for (let i = 0; i < candles.length; i++) {
    const diff = Math.abs(candles[i].timestamp - timestamp);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export interface BottomUpSyncInput {
  assetId: string;
  highestTimeframe: string;
  highestCandles: Candle[];
  drillStack: DrillDownContext[];
  editedScenario: WaveScenario;
  subScenariosByKey: Record<string, WaveScenario[]>;
  macroScenarios: WaveScenario[];
  fractalTreeNodes?: FractalNode[];
}

export interface BottomUpSyncResult {
  macroScenarios: WaveScenario[];
  subScenariosByKey: Record<string, WaveScenario[]>;
  drillStack: DrillDownContext[];
  fractalTreeNodes?: FractalNode[];
}

/**
 * Propagates edits made in a lower-timeframe sub-scenario UPWARD through every ancestor drill level,
 * the root macro scenario, the drill stack boundaries, and the entire fractal tree.
 */
export function syncFractalHierarchyBottomUp(input: BottomUpSyncInput): BottomUpSyncResult {
  const {
    assetId,
    highestCandles,
    drillStack,
    editedScenario
  } = input;

  const nextSubMap: Record<string, WaveScenario[]> = { ...input.subScenariosByKey };
  let nextMacro = [...input.macroScenarios];
  const nextDrillStack = drillStack.map(d => ({ ...d }));

  if (drillStack.length === 0 || editedScenario.vertices.length < 2) {
    return {
      macroScenarios: nextMacro,
      subScenariosByKey: nextSubMap,
      drillStack: nextDrillStack,
      fractalTreeNodes: input.fractalTreeNodes
    };
  }

  // Track child start/end endpoint updates as we walk from deepest level -> root
  const firstV = editedScenario.vertices[0];
  const lastV = editedScenario.vertices[editedScenario.vertices.length - 1];
  let childStartPrice = firstV.price;
  let childEndPrice = lastV.price;
  let childStartTs = firstV.timestamp;
  let childEndTs = lastV.timestamp;
  let childValidity = editedScenario.validityScore;
  let childHardValid = editedScenario.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);

  // Store per-node-id updates so FractalTree nodes reflect every synchronized ancestor
  const treeUpdatesByScenarioId: Record<
    string,
    {
      vertices: WaveVertex[];
      patternType: PatternFamily;
      validityScore: number;
      isValid: boolean;
      startPrice: number;
      endPrice: number;
      startTimestamp: number;
      endTimestamp: number;
    }
  > = {
    [editedScenario.id]: {
      vertices: editedScenario.vertices,
      patternType: editedScenario.patternType,
      validityScore: editedScenario.validityScore,
      isValid: childHardValid,
      startPrice: childStartPrice,
      endPrice: childEndPrice,
      startTimestamp: childStartTs,
      endTimestamp: childEndTs
    }
  };

  for (let level = drillStack.length - 1; level >= 0; level--) {
    const drill = nextDrillStack[level];
    // Sync drill entry boundaries with child's actual start/end endpoints
    drill.startPrice = childStartPrice;
    drill.endPrice = childEndPrice;
    drill.startTimestamp = Math.min(childStartTs, childEndTs);
    drill.endTimestamp = Math.max(childStartTs, childEndTs);

    const legIdx = drill.legIndex;
    if (legIdx === undefined) break;

    if (level > 0) {
      // Parent is another intermediate sub-scenario list at level - 1
      const parentDrill = nextDrillStack[level - 1];
      const parentKey = parentDrill.nodeId;
      const parentList = nextSubMap[parentKey] || [];
      const parentCandles = getRealOrFallbackCandles(assetId, parentDrill.targetTimeframe, 120, {
        startTs: parentDrill.startTimestamp,
        endTs: parentDrill.endTimestamp
      });

      const updatedParentList = parentList.map(parentSc => {
        if (parentSc.id !== drill.parentScenarioId) return parentSc;
        if (!parentSc.vertices[legIdx] || !parentSc.vertices[legIdx + 1]) return parentSc;

        const updatedVerts = parentSc.vertices.map((v, idx) => {
          if (idx === legIdx) {
            const cIdx = findClosestCandleIndex(parentCandles, childStartTs, v.candleIndex);
            return {
              ...v,
              price: childStartPrice,
              timestamp: childStartTs,
              candleIndex: cIdx
            };
          }
          if (idx === legIdx + 1) {
            const cIdx = findClosestCandleIndex(parentCandles, childEndTs, v.candleIndex);
            return {
              ...v,
              price: childEndPrice,
              timestamp: childEndTs,
              candleIndex: cIdx
            };
          }
          return v;
        });

        const val = RulesEngine.validateStructure(
          parentSc.patternType,
          updatedVerts,
          parentSc.direction,
          parentDrill.role,
          parentDrill.waveLabel,
          parentCandles
        );
        const hardValid = val.rules.filter(r => r.type === 'HARD').every(r => r.passed);
        const firstPv = updatedVerts[0];
        const lastPv = updatedVerts[updatedVerts.length - 1];

        treeUpdatesByScenarioId[parentSc.id] = {
          vertices: updatedVerts,
          patternType: parentSc.patternType,
          validityScore: val.validityScore,
          isValid: hardValid,
          startPrice: firstPv?.price ?? parentSc.vertices[0].price,
          endPrice: lastPv?.price ?? parentSc.vertices[updatedVerts.length - 1].price,
          startTimestamp: firstPv?.timestamp ?? parentDrill.startTimestamp,
          endTimestamp: lastPv?.timestamp ?? parentDrill.endTimestamp
        };

        // Propagate parent's outer bounds upward if legIdx touched parent's start or end
        childStartPrice = firstPv?.price ?? childStartPrice;
        childEndPrice = lastPv?.price ?? childEndPrice;
        childStartTs = firstPv?.timestamp ?? childStartTs;
        childEndTs = lastPv?.timestamp ?? childEndTs;
        childValidity = val.validityScore;
        childHardValid = hardValid;

        return RulesEngine.withScenarioValidationMetadata(
          {
            ...cloneIsolatedScenario(parentSc),
            vertices: updatedVerts.map(v => ({ ...v })),
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: (parentSc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED') as WaveScenario['source']
          },
          val,
          parentCandles
        );
      });

      nextSubMap[parentKey] = updatedParentList;
    } else {
      // level === 0 -> Parent is a root macro scenario
      nextMacro = nextMacro.map(macroSc => {
        if (macroSc.id !== drill.parentScenarioId) return macroSc;
        if (!macroSc.vertices[legIdx] || !macroSc.vertices[legIdx + 1]) return macroSc;

        const updatedVerts = macroSc.vertices.map((v, idx) => {
          if (idx === legIdx) {
            const cIdx = findClosestCandleIndex(highestCandles, childStartTs, v.candleIndex);
            return {
              ...v,
              price: childStartPrice,
              timestamp: childStartTs,
              candleIndex: cIdx
            };
          }
          if (idx === legIdx + 1) {
            const cIdx = findClosestCandleIndex(highestCandles, childEndTs, v.candleIndex);
            return {
              ...v,
              price: childEndPrice,
              timestamp: childEndTs,
              candleIndex: cIdx
            };
          }
          return { ...v };
        });

        const val = RulesEngine.validateStructure(
          macroSc.patternType,
          updatedVerts,
          macroSc.direction,
          'ROOT',
          '',
          highestCandles
        );
        const hardValid = val.rules.filter(r => r.type === 'HARD').every(r => r.passed);
        const firstMv = updatedVerts[0];
        const lastMv = updatedVerts[updatedVerts.length - 1];

        treeUpdatesByScenarioId[macroSc.id] = {
          vertices: updatedVerts.map(v => ({ ...v })),
          patternType: macroSc.patternType,
          validityScore: val.validityScore,
          isValid: hardValid,
          startPrice: firstMv?.price ?? 0,
          endPrice: lastMv?.price ?? 0,
          startTimestamp: firstMv?.timestamp ?? highestCandles[0]?.timestamp ?? 0,
          endTimestamp: lastMv?.timestamp ?? highestCandles[highestCandles.length - 1]?.timestamp ?? 0
        };

        return RulesEngine.withScenarioValidationMetadata(
          {
            ...cloneIsolatedScenario(macroSc),
            vertices: updatedVerts.map(v => ({ ...v })),
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules,
            source: macroSc.source === 'MANUAL_DRAW' ? 'MANUAL_DRAW' : 'USER_EDITED'
          },
          val,
          highestCandles
        );
      });
    }
  }

  let nextTreeNodes = input.fractalTreeNodes;
  if (nextTreeNodes) {
    const syncTreeNode = (nodes: FractalNode[]): FractalNode[] =>
      nodes.map(node => {
        const upd = treeUpdatesByScenarioId[node.scenarioId];
        const nextChildren = node.children.length > 0 ? syncTreeNode(node.children) : node.children;
        // Also ensure child leaf start/end prices stay synced with parent's updated leg if applicable
        if (!upd) {
          return nextChildren !== node.children ? { ...node, children: nextChildren } : node;
        }
        return {
          ...node,
          vertices: upd.vertices.map(v => ({ ...v })),
          patternType: upd.patternType,
          validityScore: upd.validityScore,
          isValid: upd.isValid,
          startPrice: upd.startPrice,
          endPrice: upd.endPrice,
          startTimestamp: upd.startTimestamp,
          endTimestamp: upd.endTimestamp,
          children: nextChildren
        };
      });
    nextTreeNodes = syncTreeNode(nextTreeNodes);
  }

  // Silence unused var warning for childValidity while keeping debug clarity
  void childValidity;

  return {
    macroScenarios: nextMacro,
    subScenariosByKey: nextSubMap,
    drillStack: nextDrillStack,
    fractalTreeNodes: nextTreeNodes
  };
}

/**
 * Propagates edits on a parent scenario's vertices top-down into ONLY the directly scoped child branches
 * of (parentNodeKeyOrId, parentScenario.id) in subScenariosByKey & fractalTreeNodes, ensuring:
 * 1. Strict parent/child isolation (sibling branches sharing a scenarioId or legIndex are NEVER touched).
 * 2. Pattern-aware Complex Corrective / Flat / Triangle alignment inside [startIdx, endIdx].
 * 3. Exact parent-role & leg-role inference (including Complex Combination W/X/Y/XX/Z & sequential phases).
 * 4. Deep-cloned isolated vertices and freshly hydrated Bahari 19-session validation metadata.
 */
export function syncFractalHierarchyTopDown(params: {
  assetId: string;
  parentScenario: WaveScenario;
  parentNodeKeyOrId: string;
  subScenariosByKey: Record<string, WaveScenario[]>;
  fractalTreeNodes?: FractalNode[];
}): {
  subScenariosByKey: Record<string, WaveScenario[]>;
  fractalTreeNodes?: FractalNode[];
} {
  const { assetId, parentScenario, parentNodeKeyOrId, subScenariosByKey, fractalTreeNodes } = params;
  const nextSubMap: Record<string, WaveScenario[]> = { ...subScenariosByKey };
  const keys = Object.keys(nextSubMap);
  const nodeUpdates: Record<
    string,
    {
      vertices: WaveVertex[];
      startTs: number;
      endTs: number;
      startPrice: number;
      endPrice: number;
      validityScore: number;
      isValid: boolean;
    }
  > = {};

  for (const key of keys) {
    // Strictly match direct children scoped to (parentNodeKeyOrId, parentScenario.id)
    const { matches, legIndex } = doesSubKeyBelongToParent(key, parentScenario.id, parentNodeKeyOrId);
    if (!matches || legIndex === null) continue;

    const vStart = parentScenario.vertices[legIndex];
    const vEnd = parentScenario.vertices[legIndex + 1];
    if (!vStart || !vEnd) continue;

    const list = nextSubMap[key] || [];
    if (list.length === 0) continue;

    const startTs = Math.min(vStart.timestamp, vEnd.timestamp);
    const endTs = Math.max(vStart.timestamp, vEnd.timestamp);
    const role = inferWaveRole(vEnd.label, parentScenario.patternType, legIndex, parentScenario);
    const legLabel = `موج ${vStart.label}→${vEnd.label}`;
    const legDirection: 'BULLISH' | 'BEARISH' = vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH';

    nextSubMap[key] = list
      .filter(childSc => isPatternAllowedForParentSlot(childSc.patternType, role, legLabel))
      .map(rawChildSc => {
        const isolatedChild = cloneIsolatedScenario(rawChildSc, {
          parentNodeId: parentNodeKeyOrId || parentScenario.id,
          parentLegLabel: legLabel
        });
        const childCandles = getRealOrFallbackCandles(assetId, isolatedChild.timeframe, 120, { startTs, endTs });
        const bounds = resolveWindowCandleBounds(childCandles, startTs, endTs);
        const alignedVerts = alignSubwaveToParentInterval(
          isolatedChild.vertices,
          bounds.startIdx,
          bounds.endIdx,
          childCandles,
          vStart.price,
          vEnd.price,
          {
            patternType: isolatedChild.patternType,
            direction: legDirection
          }
        );
        const val = RulesEngine.validateStructure(
          isolatedChild.patternType,
          alignedVerts,
          legDirection,
          role,
          legLabel,
          childCandles
        );
        const hardValid = val.rules.filter(r => r.type === 'HARD').every(r => r.passed);
        nodeUpdates[isolatedChild.id] = {
          vertices: alignedVerts.map(v => ({ ...v })),
          startTs,
          endTs,
          startPrice: vStart.price,
          endPrice: vEnd.price,
          validityScore: val.validityScore,
          isValid: hardValid
        };
        return RulesEngine.withScenarioValidationMetadata(
          {
            ...isolatedChild,
            direction: legDirection,
            vertices: alignedVerts,
            validityScore: val.validityScore,
            idealnessScore: val.idealnessScore,
            confidenceScore: val.confidenceScore,
            invalidationPrice: val.invalidationPrice,
            targets: val.targets,
            rulesResults: val.rules
          },
          val,
          childCandles
        );
      });
  }

  let nextTreeNodes = fractalTreeNodes;
  if (nextTreeNodes && Object.keys(nodeUpdates).length > 0) {
    const normalizedParentScope = (parentNodeKeyOrId || '').trim();
    const isRootScope =
      !normalizedParentScope || normalizedParentScope.toUpperCase() === 'ROOT';

    const walk = (nodes: FractalNode[], insideParentSubtree: boolean): FractalNode[] =>
      nodes.map(node => {
        const isMatchingParentNode =
          node.scenarioId === parentScenario.id &&
          (isRootScope || node.id === normalizedParentScope || node.id === `node_${parentScenario.id}`);
        const childSubtreeActive = insideParentSubtree || isMatchingParentNode;
        const upd = insideParentSubtree ? nodeUpdates[node.scenarioId] : undefined;
        const nextChildren =
          node.children.length > 0 ? walk(node.children, childSubtreeActive) : node.children;
        if (!upd) {
          return nextChildren !== node.children ? { ...node, children: nextChildren } : node;
        }
        return {
          ...node,
          vertices: upd.vertices.map(v => ({ ...v })),
          startTimestamp: upd.startTs,
          endTimestamp: upd.endTs,
          startPrice: upd.startPrice,
          endPrice: upd.endPrice,
          validityScore: upd.validityScore,
          isValid: upd.isValid,
          children: nextChildren
        };
      });
    nextTreeNodes = walk(nextTreeNodes, false);
  }

  return { subScenariosByKey: nextSubMap, fractalTreeNodes: nextTreeNodes };
}

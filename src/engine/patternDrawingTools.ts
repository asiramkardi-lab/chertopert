/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView Patterns & Elliott Waves Drawing Engine
 * Defines pattern metadata, harmonic/Elliott Fibonacci calculations,
 * scratch scenario wave templates, and drawing-to-scenario converters.
 */

import { Candle, PatternFamily, WaveDirection, WaveRole, WaveVertex } from '../types/elliott';
import { DrawingPoint, DrawingToolKind, PatternDrawingToolKind, getPriceFormatForCandles, roundByPrecision } from './chartToolsEngine';
import { PATTERN_LABELS_FA } from './rulesEngine';

export interface PatternToolMeta {
  id: PatternDrawingToolKind;
  group: 'PATTERNS' | 'ELLIOTT';
  nameEn: string;
  nameFa: string;
  shortTag: string;
  pointLabels: string[];
  displayLabels?: string[];
  pointCount: number;
  defaultColor: string;
  fillColor: string;
  scenarioPattern?: PatternFamily;
}

export const TRADINGVIEW_PATTERN_TOOLS: PatternToolMeta[] = [
  // PATTERNS
  {
    id: 'XABCD',
    group: 'PATTERNS',
    nameEn: 'XABCD Pattern',
    nameFa: 'الگوی هارمونیک XABCD',
    shortTag: 'XABCD',
    pointLabels: ['X', 'A', 'B', 'C', 'D'],
    pointCount: 5,
    defaultColor: '#38bdf8',
    fillColor: '#0ea5e9'
  },
  {
    id: 'CYPHER',
    group: 'PATTERNS',
    nameEn: 'Cypher Pattern',
    nameFa: 'الگوی سایفر (Cypher)',
    shortTag: 'Cypher',
    pointLabels: ['X', 'A', 'B', 'C', 'D'],
    pointCount: 5,
    defaultColor: '#a855f7',
    fillColor: '#9333ea'
  },
  {
    id: 'HEAD_AND_SHOULDERS',
    group: 'PATTERNS',
    nameEn: 'Head and Shoulders',
    nameFa: 'سر و شانه (کلاسیک)',
    shortTag: 'H&S',
    pointLabels: ['0', 'LS', 'NL1', 'H', 'NL2', 'RS', 'BRK'],
    displayLabels: ['', 'LS', 'NL', 'H', 'NL', 'RS', ''],
    pointCount: 7,
    defaultColor: '#22d3ee',
    fillColor: '#06b6d4'
  },
  {
    id: 'ABCD',
    group: 'PATTERNS',
    nameEn: 'ABCD Pattern',
    nameFa: 'الگوی هارمونیک ABCD',
    shortTag: 'ABCD',
    pointLabels: ['A', 'B', 'C', 'D'],
    pointCount: 4,
    defaultColor: '#10b981',
    fillColor: '#059669'
  },
  {
    id: 'TRIANGLE_PATTERN',
    group: 'PATTERNS',
    nameEn: 'Triangle Pattern',
    nameFa: 'الگوی مثلث کلاسیک',
    shortTag: 'Triangle',
    pointLabels: ['A', 'B', 'C', 'D'],
    pointCount: 4,
    defaultColor: '#f59e0b',
    fillColor: '#d97706'
  },
  {
    id: 'THREE_DRIVES',
    group: 'PATTERNS',
    nameEn: 'Three Drives Pattern',
    nameFa: 'الگوی سه درایو (Three Drives)',
    shortTag: '3-Drives',
    pointLabels: ['0', '1', 'A', '2', 'B', '3'],
    pointCount: 6,
    defaultColor: '#ec4899',
    fillColor: '#db2777'
  },
  // ELLIOTT WAVES
  {
    id: 'ELLIOTT_IMPULSE',
    group: 'ELLIOTT',
    nameEn: 'Elliott Impulse Wave (1.2.3.4.5)',
    nameFa: 'موج پیشرو الیوت (1.2.3.4.5)',
    shortTag: '12345',
    pointLabels: ['0', '1', '2', '3', '4', '5'],
    pointCount: 6,
    defaultColor: '#38bdf8',
    fillColor: '#0284c7',
    scenarioPattern: 'IDEAL_CYCLE'
  },
  {
    id: 'ELLIOTT_CORRECTION',
    group: 'ELLIOTT',
    nameEn: 'Elliott Correction Wave (A.B.C)',
    nameFa: 'موج اصلاحی الیوت (A.B.C)',
    shortTag: 'ABC',
    pointLabels: ['0', 'A', 'B', 'C'],
    pointCount: 4,
    defaultColor: '#f59e0b',
    fillColor: '#d97706',
    scenarioPattern: 'ZIGZAG'
  },
  {
    id: 'ELLIOTT_TRIANGLE',
    group: 'ELLIOTT',
    nameEn: 'Elliott Triangle Wave (A.B.C.D.E)',
    nameFa: 'مثلث الیوتی (A.B.C.D.E)',
    shortTag: 'ABCDE',
    pointLabels: ['0', 'A', 'B', 'C', 'D', 'E'],
    pointCount: 6,
    defaultColor: '#c084fc',
    fillColor: '#9333ea',
    scenarioPattern: 'TRIANGLE_CONVERGING'
  },
  {
    id: 'ELLIOTT_DOUBLE_COMBO',
    group: 'ELLIOTT',
    nameEn: 'Elliott Double Combo Wave (W.X.Y)',
    nameFa: 'ترکیبی دوتایی الیوت (W.X.Y)',
    shortTag: 'WXY',
    pointLabels: ['0', 'W', 'X', 'Y'],
    pointCount: 4,
    defaultColor: '#2dd4bf',
    fillColor: '#0d9488',
    scenarioPattern: 'COMPLEX_COMBINATION'
  },
  {
    id: 'ELLIOTT_TRIPLE_COMBO',
    group: 'ELLIOTT',
    nameEn: 'Elliott Triple Combo Wave (W.X.Y.X.Z)',
    nameFa: 'ترکیبی سه‌تایی الیوت (W.X.Y.X.Z)',
    shortTag: 'WXYXZ',
    pointLabels: ['0', 'W', 'X', 'Y', 'XX', 'Z'],
    displayLabels: ['0', 'W', 'X', 'Y', 'X', 'Z'],
    pointCount: 6,
    defaultColor: '#fb7185',
    fillColor: '#e11d48',
    scenarioPattern: 'COMPLEX_COMBINATION'
  }
];

export const PATTERN_TOOL_BY_ID: Record<PatternDrawingToolKind, PatternToolMeta> =
  TRADINGVIEW_PATTERN_TOOLS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<PatternDrawingToolKind, PatternToolMeta>);

export function isPatternDrawingTool(kind: DrawingToolKind): kind is PatternDrawingToolKind {
  return Object.prototype.hasOwnProperty.call(PATTERN_TOOL_BY_ID, kind);
}

export function getPatternToolMeta(kind: DrawingToolKind): PatternToolMeta | null {
  if (!isPatternDrawingTool(kind)) return null;
  return PATTERN_TOOL_BY_ID[kind];
}

export function isElliottPatternTool(kind: DrawingToolKind): boolean {
  const meta = getPatternToolMeta(kind);
  return meta?.group === 'ELLIOTT';
}

export type ScratchScenarioTemplateId =
  | 'ELLIOTT_IMPULSE'
  | 'ELLIOTT_CORRECTION'
  | 'ELLIOTT_TRIANGLE'
  | 'ELLIOTT_DOUBLE_COMBO'
  | 'ELLIOTT_TRIPLE_COMBO'
  | 'FREE';

export interface ScratchScenarioTemplate {
  id: ScratchScenarioTemplateId;
  labelEn: string;
  labelFa: string;
  shortCode: string;
  labels: string[];
  displayLabels?: string[];
  targetCount: number | null;
  patternType: PatternFamily;
}

export const SCRATCH_SCENARIO_TEMPLATES: ScratchScenarioTemplate[] = [
  {
    id: 'ELLIOTT_IMPULSE',
    labelEn: 'Impulse (1.2.3.4.5)',
    labelFa: 'موج پیشرو ۱ تا ۵',
    shortCode: '12345',
    labels: ['0', '1', '2', '3', '4', '5'],
    targetCount: 6,
    patternType: 'IDEAL_CYCLE'
  },
  {
    id: 'ELLIOTT_CORRECTION',
    labelEn: 'Correction (A.B.C)',
    labelFa: 'اصلاحی A-B-C',
    shortCode: 'ABC',
    labels: ['0', 'A', 'B', 'C'],
    targetCount: 4,
    patternType: 'ZIGZAG'
  },
  {
    id: 'ELLIOTT_TRIANGLE',
    labelEn: 'Triangle (A.B.C.D.E)',
    labelFa: 'مثلث A-E',
    shortCode: 'ABCDE',
    labels: ['0', 'A', 'B', 'C', 'D', 'E'],
    targetCount: 6,
    patternType: 'TRIANGLE_CONVERGING'
  },
  {
    id: 'ELLIOTT_DOUBLE_COMBO',
    labelEn: 'Double Combo (W.X.Y)',
    labelFa: 'ترکیبی W-X-Y',
    shortCode: 'WXY',
    labels: ['0', 'W', 'X', 'Y'],
    targetCount: 4,
    patternType: 'COMPLEX_COMBINATION'
  },
  {
    id: 'ELLIOTT_TRIPLE_COMBO',
    labelEn: 'Triple Combo (W.X.Y.X.Z)',
    labelFa: 'ترکیبی W-X-Y-X-Z',
    shortCode: 'WXYXZ',
    labels: ['0', 'W', 'X', 'Y', 'XX', 'Z'],
    displayLabels: ['0', 'W', 'X', 'Y', 'X', 'Z'],
    targetCount: 6,
    patternType: 'COMPLEX_COMBINATION'
  },
  {
    id: 'FREE',
    labelEn: 'Free Count',
    labelFa: 'ترسیم آزاد نامحدود',
    shortCode: 'آزاد',
    labels: ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C', 'D', 'E'],
    targetCount: null,
    patternType: 'IDEAL_CYCLE'
  }
];

export function getScratchTemplateForPattern(
  patternType: PatternFamily,
  labels?: string[]
): ScratchScenarioTemplateId {
  if (labels && labels.some(l => l.toUpperCase() === 'Z')) return 'ELLIOTT_TRIPLE_COMBO';
  if (patternType === 'COMPLEX_COMBINATION') return 'ELLIOTT_DOUBLE_COMBO';
  if (patternType === 'TRIANGLE_CONVERGING' || patternType === 'TRIANGLE_EXPANDING') {
    return 'ELLIOTT_TRIANGLE';
  }
  if (
    patternType === 'ZIGZAG' ||
    patternType === 'FLAT_REGULAR' ||
    patternType === 'FLAT_EXPANDED' ||
    patternType === 'FLAT_RUNNING'
  ) {
    return 'ELLIOTT_CORRECTION';
  }
  return 'ELLIOTT_IMPULSE';
}

export interface PatternRatioAnnotation {
  id: string;
  fromIndex: number;
  toIndex: number;
  ratioText: string;
  ratioValue: number;
  kind: 'HARMONIC' | 'ELLIOTT' | 'DRIVE' | 'TARGET';
}

function safeRatio(num: number, den: number): number | null {
  if (!Number.isFinite(num) || !Number.isFinite(den) || Math.abs(den) < 1e-9) return null;
  return Math.abs(num) / Math.abs(den);
}

export function formatFibRatio(val: number): string {
  if (!Number.isFinite(val)) return '';
  if (val >= 10) return val.toFixed(1);
  return val.toFixed(3).replace(/0$/, '');
}

/**
 * Computes live Fibonacci / harmonic / Elliott ratios for either a completed drawing
 * or a partial drawing in progress (including cursor preview point!).
 */
export function computePatternRatioAnnotations(
  points: DrawingPoint[],
  kind: PatternDrawingToolKind | 'ELLIOTT_LIVE'
): PatternRatioAnnotation[] {
  const out: PatternRatioAnnotation[] = [];
  if (points.length < 3) return out;

  if (kind === 'XABCD' || kind === 'CYPHER') {
    const xa = points[1].price - points[0].price;
    const ab = points[2].price - points[1].price;
    const abXa = safeRatio(ab, xa);
    if (abXa !== null) {
      out.push({
        id: 'xb',
        fromIndex: 0,
        toIndex: 2,
        ratioValue: abXa,
        ratioText: formatFibRatio(abXa),
        kind: 'HARMONIC'
      });
    }
    if (points.length >= 4) {
      const bc = points[3].price - points[2].price;
      const bcAb = safeRatio(bc, ab);
      if (bcAb !== null) {
        out.push({
          id: 'ac',
          fromIndex: 1,
          toIndex: 3,
          ratioValue: bcAb,
          ratioText: kind === 'CYPHER' ? `C/XA ${formatFibRatio(safeRatio(points[3].price - points[0].price, xa) ?? bcAb)}` : formatFibRatio(bcAb),
          kind: 'HARMONIC'
        });
      }
    }
    if (points.length >= 5) {
      const cd = points[4].price - points[3].price;
      const bc = points[3].price - points[2].price;
      const ad = points[4].price - points[1].price;
      const xc = points[3].price - points[0].price;
      const xdRatio = kind === 'CYPHER' ? safeRatio(cd, xc) : safeRatio(ad, xa);
      const bdRatio = safeRatio(cd, bc);
      if (bdRatio !== null) {
        out.push({
          id: 'bd',
          fromIndex: 2,
          toIndex: 4,
          ratioValue: bdRatio,
          ratioText: formatFibRatio(bdRatio),
          kind: 'HARMONIC'
        });
      }
      if (xdRatio !== null) {
        out.push({
          id: 'xd',
          fromIndex: 0,
          toIndex: 4,
          ratioValue: xdRatio,
          ratioText: kind === 'CYPHER' ? `CD/XC ${formatFibRatio(xdRatio)}` : formatFibRatio(xdRatio),
          kind: 'HARMONIC'
        });
      }
    }
    return out;
  }

  if (kind === 'ABCD') {
    const ab = points[1].price - points[0].price;
    const bc = points[2].price - points[1].price;
    const bcAb = safeRatio(bc, ab);
    if (bcAb !== null) {
      out.push({
        id: 'ac',
        fromIndex: 0,
        toIndex: 2,
        ratioValue: bcAb,
        ratioText: formatFibRatio(bcAb),
        kind: 'HARMONIC'
      });
    }
    if (points.length >= 4) {
      const cd = points[3].price - points[2].price;
      const cdBc = safeRatio(cd, bc);
      const cdAb = safeRatio(cd, ab);
      if (cdBc !== null) {
        out.push({
          id: 'bd',
          fromIndex: 1,
          toIndex: 3,
          ratioValue: cdBc,
          ratioText:
            cdAb !== null
              ? `${formatFibRatio(cdBc)} (${Math.round(cdAb * 100)}% AB)`
              : formatFibRatio(cdBc),
          kind: 'HARMONIC'
        });
      }
    }
    return out;
  }

  if (kind === 'THREE_DRIVES') {
    // Points: 0(0), 1(Drive1), 2(A), 3(Drive2), 4(B), 5(Drive3)
    const d1 = points[1].price - points[0].price;
    const r1 = points[2].price - points[1].price;
    const r1D1 = safeRatio(r1, d1);
    if (r1D1 !== null) {
      out.push({
        id: 'r1',
        fromIndex: 0,
        toIndex: 2,
        ratioValue: r1D1,
        ratioText: formatFibRatio(r1D1),
        kind: 'DRIVE'
      });
    }
    if (points.length >= 4) {
      const d2 = points[3].price - points[2].price;
      const d2R1 = safeRatio(d2, r1);
      if (d2R1 !== null) {
        out.push({
          id: 'd2',
          fromIndex: 1,
          toIndex: 3,
          ratioValue: d2R1,
          ratioText: formatFibRatio(d2R1),
          kind: 'DRIVE'
        });
      }
    }
    if (points.length >= 5) {
      const d2 = points[3].price - points[2].price;
      const r2 = points[4].price - points[3].price;
      const r2D2 = safeRatio(r2, d2);
      if (r2D2 !== null) {
        out.push({
          id: 'r2',
          fromIndex: 2,
          toIndex: 4,
          ratioValue: r2D2,
          ratioText: formatFibRatio(r2D2),
          kind: 'DRIVE'
        });
      }
    }
    if (points.length >= 6) {
      const r2 = points[4].price - points[3].price;
      const d3 = points[5].price - points[4].price;
      const d3R2 = safeRatio(d3, r2);
      if (d3R2 !== null) {
        out.push({
          id: 'd3',
          fromIndex: 3,
          toIndex: 5,
          ratioValue: d3R2,
          ratioText: formatFibRatio(d3R2),
          kind: 'DRIVE'
        });
      }
    }
    return out;
  }

  if (kind === 'ELLIOTT_IMPULSE' || kind === 'ELLIOTT_LIVE') {
    const w1 = points[1].price - points[0].price;
    const w2 = points[2].price - points[1].price;
    const r2 = safeRatio(w2, w1);
    if (r2 !== null) {
      out.push({
        id: 'w2',
        fromIndex: 1,
        toIndex: 2,
        ratioValue: r2,
        ratioText: `${(r2 * 100).toFixed(1)}%`,
        kind: 'ELLIOTT'
      });
    }
    if (points.length >= 4) {
      const w3 = points[3].price - points[2].price;
      const r3 = safeRatio(w3, w1);
      if (r3 !== null) {
        out.push({
          id: 'w3',
          fromIndex: 2,
          toIndex: 3,
          ratioValue: r3,
          ratioText: `${formatFibRatio(r3)}x W1`,
          kind: 'ELLIOTT'
        });
      }
    }
    if (points.length >= 5) {
      const w3 = points[3].price - points[2].price;
      const w4 = points[4].price - points[3].price;
      const r4 = safeRatio(w4, w3);
      if (r4 !== null) {
        out.push({
          id: 'w4',
          fromIndex: 3,
          toIndex: 4,
          ratioValue: r4,
          ratioText: `${(r4 * 100).toFixed(1)}%`,
          kind: 'ELLIOTT'
        });
      }
    }
    if (points.length >= 6) {
      const w5 = points[5].price - points[4].price;
      const r5 = safeRatio(w5, w1);
      if (r5 !== null) {
        out.push({
          id: 'w5',
          fromIndex: 4,
          toIndex: 5,
          ratioValue: r5,
          ratioText: `${formatFibRatio(r5)}x W1`,
          kind: 'ELLIOTT'
        });
      }
    }
    return out;
  }

  // Generic Elliott Correction / Triangle / Double & Triple Combo leg-to-leg ratio
  for (let i = 2; i < points.length; i++) {
    const prevLeg = points[i - 1].price - points[i - 2].price;
    const curLeg = points[i].price - points[i - 1].price;
    const r = safeRatio(curLeg, prevLeg);
    if (r !== null) {
      out.push({
        id: `leg-${i}`,
        fromIndex: i - 1,
        toIndex: i,
        ratioValue: r,
        ratioText: `${(r * 100).toFixed(1)}%`,
        kind: 'ELLIOTT'
      });
    }
  }

  return out;
}

/**
 * Computes live cursor-leg feedback string while placing the next point.
 */
export function computeActiveLegCursorFeedback(
  placedPoints: DrawingPoint[],
  cursorPoint: DrawingPoint
): {
  pctChangeStr: string;
  barsDelta: number;
  fibVsPrevStr: string | null;
} {
  if (placedPoints.length === 0) {
    return { pctChangeStr: '', barsDelta: 0, fibVsPrevStr: null };
  }
  const last = placedPoints[placedPoints.length - 1];
  const diff = cursorPoint.price - last.price;
  const pct = last.price !== 0 ? (diff / Math.abs(last.price)) * 100 : 0;
  const pctChangeStr = `${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
  const barsDelta = Math.abs(cursorPoint.candleIndex - last.candleIndex);

  let fibVsPrevStr: string | null = null;
  if (placedPoints.length >= 2) {
    const prev = placedPoints[placedPoints.length - 2];
    const prevLen = Math.abs(last.price - prev.price);
    if (prevLen > 1e-9) {
      const ratio = Math.abs(diff) / prevLen;
      fibVsPrevStr = `${(ratio * 100).toFixed(1)}%`;
    }
  }
  return { pctChangeStr, barsDelta, fibVsPrevStr };
}

/**
 * Converts a completed Elliott Wave DrawingPoint[] list into valid chronological WaveVertex[]
 * ready to be loaded into a WaveScenario.
 */
export function convertDrawingToScenarioVertices(
  points: DrawingPoint[],
  labels: string[],
  candles: Candle[]
): WaveVertex[] {
  const maxIdx = Math.max(0, candles.length - 1);
  return points
    .map((pt, idx) => {
      const clampedIdx = Math.max(0, Math.min(maxIdx, Math.round(pt.candleIndex)));
      const candle = candles[clampedIdx];
      return {
        label: labels[idx] || `W${idx}`,
        price: pt.price,
        candleIndex: clampedIdx,
        timestamp: pt.timestamp ?? candle?.timestamp ?? Date.now(),
        isConfirmed: true
      };
    })
    .sort((a, b) => a.candleIndex - b.candleIndex);
}

/**
 * Returns the canonical Elliott vertex label sequence for a given pattern family & parent role.
 */
export function getLabelSequenceForPattern(
  patternType: PatternFamily,
  parentRole: WaveRole = 'ROOT',
  existingLabels: string[] = []
): string[] {
  const upperExisting = (Array.isArray(existingLabels) ? existingLabels : []).map(l =>
    String(l ?? '').trim().toUpperCase()
  );
  if (patternType === 'COMPLEX_COMBINATION') {
    if (upperExisting.includes('Z') || upperExisting.includes('XX') || upperExisting.length > 4) {
      return ['0', 'W', 'X', 'Y', 'XX', 'Z'];
    }
    return ['0', 'W', 'X', 'Y', 'XX', 'Z'];
  }
  if (patternType === 'TRIANGLE_CONVERGING' || patternType === 'TRIANGLE_EXPANDING') {
    return ['0', 'A', 'B', 'C', 'D', 'E'];
  }
  if (
    patternType === 'ZIGZAG' ||
    patternType === 'FLAT_REGULAR' ||
    patternType === 'FLAT_EXPANDED' ||
    patternType === 'FLAT_RUNNING'
  ) {
    return ['0', 'A', 'B', 'C', 'D', 'E'];
  }
  if (parentRole === 'CORRECTIVE' && patternType !== 'ANTI_CYCLE') {
    return ['0', 'A', 'B', 'C', 'D', 'E', 'W', 'X', 'Y'];
  }
  return ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C', 'D', 'E'];
}

/**
 * Picks the next non-colliding Elliott label when appending or inserting a vertex.
 */
export function getNextVertexLabel(
  patternType: PatternFamily,
  vertices: WaveVertex[],
  parentRole: WaveRole = 'ROOT'
): string {
  const seq = getLabelSequenceForPattern(
    patternType,
    parentRole,
    vertices.map(v => v.label)
  );
  const used = new Set(vertices.map(v => v.label.trim().toUpperCase()));
  for (const cand of seq) {
    if (!used.has(cand.toUpperCase())) return cand;
  }
  return seq[vertices.length] || `W${vertices.length}`;
}

/**
 * Sorts vertices chronologically by candleIndex and sequentially assigns clean wave labels.
 */
export function relabelVerticesChronologically(
  vertices: WaveVertex[],
  labels: string[]
): WaveVertex[] {
  const sorted = [...vertices].sort((a, b) => a.candleIndex - b.candleIndex);
  return sorted.map((v, idx) => ({
    ...v,
    label: labels[idx] || `W${idx}`
  }));
}

/**
 * Finds the nearest candle index not already occupied by an existing vertex,
 * preventing accidental same-candle collisions when clicking to add/draw points.
 */
export function resolveFreeCandleIndex(
  desiredIndex: number,
  existingVertices: WaveVertex[],
  candlesLength: number
): number {
  const maxIdx = Math.max(0, candlesLength - 1);
  const clamped = Math.max(0, Math.min(maxIdx, Math.round(desiredIndex)));
  if (candlesLength <= existingVertices.length) return clamped;

  const occupied = new Set(existingVertices.map(v => v.candleIndex));
  if (!occupied.has(clamped)) return clamped;

  for (let offset = 1; offset <= maxIdx + 1; offset++) {
    const right = clamped + offset;
    if (right <= maxIdx && !occupied.has(right)) return right;
    const left = clamped - offset;
    if (left >= 0 && !occupied.has(left)) return left;
  }
  return clamped;
}

/**
 * Builds a sensible, candle-bounded, decimal-precision-safe WaveVertex when appending a point
 * from sidebar/table editors or quick actions.
 */
export function buildNextAppendVertex(params: {
  vertices: WaveVertex[];
  candles: Candle[];
  patternType: PatternFamily;
  direction: WaveDirection;
  parentRole?: WaveRole;
}): WaveVertex {
  const { vertices, candles, patternType, direction, parentRole = 'ROOT' } = params;
  const maxIdx = Math.max(0, candles.length - 1);
  const nextLabel = getNextVertexLabel(patternType, vertices, parentRole);
  const precision = candles.length > 0 ? getPriceFormatForCandles(candles).precision : 2;
  const sorted = [...vertices].sort((a, b) => a.candleIndex - b.candleIndex);
  const last = sorted[sorted.length - 1];

  // Determine candle index safely inside [0, maxIdx] without colliding with existing points
  let targetIdx = 0;
  if (candles.length === 0) {
    targetIdx = last ? last.candleIndex + 4 : 5;
  } else if (!last) {
    targetIdx = Math.min(maxIdx, Math.max(0, Math.floor(candles.length * 0.12)));
  } else {
    const step = Math.max(2, Math.min(12, Math.round(candles.length * 0.08)));
    if (last.candleIndex < maxIdx) {
      targetIdx = resolveFreeCandleIndex(Math.min(maxIdx, last.candleIndex + step), sorted, candles.length);
    } else {
      // Find the widest internal gap if the last vertex is already at the right edge
      let bestGapStart = 0;
      let bestGapSpan = -1;
      for (let i = 0; i < sorted.length - 1; i++) {
        const span = sorted[i + 1].candleIndex - sorted[i].candleIndex;
        if (span > bestGapSpan) {
          bestGapSpan = span;
          bestGapStart = sorted[i].candleIndex;
        }
      }
      if (bestGapSpan >= 2) {
        targetIdx = Math.floor(bestGapStart + bestGapSpan / 2);
      } else {
        targetIdx = resolveFreeCandleIndex(Math.max(0, maxIdx - 1), sorted, candles.length);
      }
    }
  }

  const candle = candles[targetIdx];
  const isOddWaveEnd = vertices.length % 2 === 1;
  const wantPeak = direction === 'BULLISH' ? isOddWaveEnd : !isOddWaveEnd;

  let price: number;
  if (candle) {
    price = roundByPrecision(wantPeak ? candle.high : candle.low, precision);
  } else if (last) {
    const delta = Math.max(1e-4, Math.abs(last.price) * 0.03);
    price = roundByPrecision(wantPeak ? last.price + delta : Math.max(1e-4, last.price - delta), precision);
  } else {
    price = 100;
  }

  return {
    label: nextLabel,
    candleIndex: targetIdx,
    price,
    timestamp: candle?.timestamp ?? (last ? last.timestamp + 86400000 : Date.now()),
    isConfirmed: true
  };
}

/**
 * Snaps a vertex price to the candle's exact high or low (or closest extreme).
 */
export function snapVertexToCandleExtreme(
  vertex: WaveVertex,
  candles: Candle[],
  mode: 'AUTO' | 'HIGH' | 'LOW' = 'AUTO'
): WaveVertex {
  const candle = candles[vertex.candleIndex];
  if (!candle) return vertex;
  const precision = getPriceFormatForCandles(candles).precision;
  let targetPrice = candle.high;
  if (mode === 'LOW') {
    targetPrice = candle.low;
  } else if (mode === 'AUTO') {
    targetPrice =
      Math.abs(vertex.price - candle.high) <= Math.abs(vertex.price - candle.low)
        ? candle.high
        : candle.low;
  }
  return {
    ...vertex,
    price: roundByPrecision(targetPrice, precision),
    timestamp: candle.timestamp
  };
}

/**
 * Safely returns the short Persian display name for any PatternFamily key without
 * throwing TypeError on unknown or legacy pattern identifiers.
 */
export function getPatternLabelShort(pattern: PatternFamily | string | undefined | null): string {
  if (!pattern) return 'الگو';
  const raw = PATTERN_LABELS_FA[pattern as PatternFamily] || String(pattern);
  const short = raw.split('(')[0]?.trim();
  return short || raw;
}

type PatternNamingGroup = 'IMPULSE_5' | 'CORRECTIVE_ABC' | 'TRIANGLE_ABCDE' | 'COMPLEX_WXY' | 'ANTI_CYCLE';

function getPatternNamingGroup(pattern: PatternFamily): PatternNamingGroup {
  switch (pattern) {
    case 'IDEAL_CYCLE':
    case 'TERMINAL':
    case 'ANTI_TERMINAL':
    case 'LEADING_DIAGONAL':
    case 'ANTI_LEADING_DIAGONAL':
    case 'ENDING_DIAGONAL':
    case 'ANTI_DIAGONAL':
      return 'IMPULSE_5';
    case 'TRIANGLE_CONVERGING':
    case 'TRIANGLE_EXPANDING':
      return 'TRIANGLE_ABCDE';
    case 'COMPLEX_COMBINATION':
      return 'COMPLEX_WXY';
    case 'ANTI_CYCLE':
      return 'ANTI_CYCLE';
    case 'ZIGZAG':
    case 'FLAT_REGULAR':
    case 'FLAT_EXPANDED':
    case 'FLAT_RUNNING':
    default:
      return 'CORRECTIVE_ABC';
  }
}

/**
 * Preserves chronological candle positions & prices while cleanly adapting vertex labels
 * when transitioning across incompatible Elliott wave pattern families (e.g. 1-5 <-> A-B-C <-> A-E <-> W-X-Y).
 */
export function adaptVerticesForPatternTransition(
  vertices: WaveVertex[],
  prevPattern: PatternFamily,
  newPattern: PatternFamily,
  parentRole: WaveRole = 'ROOT'
): WaveVertex[] {
  if (!Array.isArray(vertices) || vertices.length === 0) return [];
  const prevGroup = getPatternNamingGroup(prevPattern);
  const nextGroup = getPatternNamingGroup(newPattern);
  const sorted = [...vertices].sort((a, b) => a.candleIndex - b.candleIndex);
  const targetSeq = getLabelSequenceForPattern(
    newPattern,
    parentRole,
    sorted.map(v => v.label)
  );

  if (prevGroup === nextGroup) {
    // Same family: preserve existing labels unless they look mismatched or missing
    const cleanExpected = new Set(targetSeq.map(l => l.replace(/[()]/g, '').toUpperCase()));
    const allMatchFamily = sorted.every(v => {
      const clean = (v.label || '').replace(/[()]/g, '').toUpperCase();
      return cleanExpected.has(clean);
    });
    if (allMatchFamily) {
      return sorted.map(v => ({ ...v }));
    }
  }

  return sorted.map((v, idx) => ({
    ...v,
    label: targetSeq[idx] || v.label
  }));
}



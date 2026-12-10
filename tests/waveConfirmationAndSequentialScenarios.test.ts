import { describe, it, expect } from 'vitest';
import { RulesEngine, generateWaveConfirmationReport, getScenarioCategory } from '../src/engine/rulesEngine';
import { buildCompleteElliottTree } from '../src/engine/fractalTreeBuilder';
import { generateRealisticCandles } from '../src/data/sampleMarketData';
import { Candle, DEFAULT_SCENARIO_OVERLAY_FLAGS, PatternFamily, WaveScenario, WaveVertex } from '../src/types/elliott';

function buildWaveformCandles(
  waypoints: Array<{ idx: number; price: number }>,
  totalCandles?: number
): Candle[] {
  const sorted = [...waypoints].sort((a, b) => a.idx - b.idx);
  const lastIdx = Math.max(sorted[sorted.length - 1].idx, (totalCandles ?? sorted[sorted.length - 1].idx + 1) - 1);
  const prices: number[] = new Array(lastIdx + 1).fill(sorted[0].price);

  for (let w = 0; w < sorted.length - 1; w++) {
    const start = sorted[w];
    const end = sorted[w + 1];
    const span = Math.max(1, end.idx - start.idx);
    for (let i = start.idx; i <= end.idx; i++) {
      const t = (i - start.idx) / span;
      prices[i] = start.price + (end.price - start.price) * t;
    }
  }
  for (let i = sorted[sorted.length - 1].idx + 1; i <= lastIdx; i++) {
    prices[i] = sorted[sorted.length - 1].price;
  }

  const baseTs = 1735689600;
  return prices.map((close, idx) => {
    const prev = idx > 0 ? prices[idx - 1] : close;
    const bodySpread = Math.max(0.4, Math.abs(close - prev) * 0.45);
    const isWaypoint = sorted.some(w => w.idx === idx);
    const high = isWaypoint ? Math.max(close, prev) + 0.15 : Math.max(close, prev) + bodySpread * 0.35;
    const low = isWaypoint ? Math.min(close, prev) - 0.15 : Math.min(close, prev) - bodySpread * 0.35;
    return {
      time: `2025-01-${String((idx % 28) + 1).padStart(2, '0')}T00:00:00Z`,
      timestamp: baseTs + idx * 86400,
      open: prev,
      high,
      low,
      close,
      volume: 1200 + (idx % 7) * 150
    };
  });
}

function makeScenario(
  id: string,
  patternType: PatternFamily,
  verts: Array<{ label: string; idx: number; price: number; isConfirmed?: boolean }>,
  candles: Candle[],
  overrides?: Partial<WaveScenario>
): WaveScenario {
  const vertices: WaveVertex[] = verts.map(v => ({
    label: v.label,
    candleIndex: v.idx,
    price: v.price,
    timestamp: candles[v.idx]?.timestamp ?? 1735689600 + v.idx * 86400,
    isConfirmed: v.isConfirmed ?? true
  }));
  const direction = vertices[vertices.length - 1].price >= vertices[0].price ? 'BULLISH' : 'BEARISH';
  const validation = RulesEngine.validateStructure(patternType, vertices, direction, candles);
  return {
    id,
    name: `Scenario ${id}`,
    color: '#38bdf8',
    isPrimary: true,
    isLocked: false,
    isSelectedForTree: true,
    isDiscarded: false,
    patternType,
    degree: 'PRIMARY',
    direction,
    vertices,
    currentWave: vertices[vertices.length - 1].label,
    completionPercentage: 100,
    validityScore: validation.validityScore,
    idealnessScore: validation.idealnessScore,
    confidenceScore: validation.confidenceScore,
    invalidationPrice: validation.invalidationPrice,
    targets: validation.targets,
    rulesResults: validation.rules,
    source: 'AI',
    timeframe: '1D',
    ...overrides
  };
}

describe('WaveConfirmationReport & Sequential Multi-Phase Scenarios', () => {
  it('produces CONFIRMED report with itemized strengths and per-wave breakdown for an ideal 5-wave impulse', () => {
    const waypoints = [
      { idx: 0, price: 100 },
      { idx: 8, price: 140 },
      { idx: 14, price: 116 },
      { idx: 28, price: 210 },
      { idx: 38, price: 174 },
      { idx: 48, price: 235 }
    ];
    const candles = buildWaveformCandles(waypoints, 50);
    const sc = makeScenario(
      'ideal_5w',
      'IDEAL_CYCLE',
      [
        { label: '0', idx: 0, price: 100 },
        { label: '1', idx: 8, price: 140 },
        { label: '2', idx: 14, price: 116 },
        { label: '3', idx: 28, price: 210 },
        { label: '4', idx: 38, price: 174 },
        { label: '5', idx: 48, price: 235 }
      ],
      candles
    );

    const report = generateWaveConfirmationReport(sc, { candles, timeframe: '1D' });
    expect(report.confirmationStatus).toBe('CONFIRMED');
    expect(report.confirmationScore).toBeGreaterThanOrEqual(75);
    expect(report.hardPassedCount).toBe(report.hardTotalCount);
    expect(report.strengths.length).toBeGreaterThan(0);
    expect(report.waveConfirmations).toHaveLength(5);
    expect(report.waveConfirmations.every(w => w.isVertexConfirmed && w.isSpanQualified)).toBe(true);
  });

  it('produces UNCONFIRMED report with HIGH severity weakness when Wave 2 breaks Wave 0 origin (Rule 1)', () => {
    const waypoints = [
      { idx: 0, price: 120 },
      { idx: 8, price: 150 },
      { idx: 14, price: 110 },
      { idx: 26, price: 185 },
      { idx: 34, price: 162 },
      { idx: 42, price: 205 }
    ];
    const candles = buildWaveformCandles(waypoints, 44);
    const sc = makeScenario(
      'broken_rule1',
      'IDEAL_CYCLE',
      [
        { label: '0', idx: 0, price: 120 },
        { label: '1', idx: 8, price: 150 },
        { label: '2', idx: 14, price: 110 },
        { label: '3', idx: 26, price: 185 },
        { label: '4', idx: 34, price: 162 },
        { label: '5', idx: 42, price: 205 }
      ],
      candles
    );

    const report = RulesEngine.generateWaveConfirmationReport(sc, { candles, timeframe: '1D' });
    expect(report.confirmationStatus).toBe('UNCONFIRMED');
    expect(report.hardPassedCount).toBeLessThan(report.hardTotalCount);
    expect(report.weaknesses.some(w => w.severity === 'HIGH')).toBe(true);
    expect(report.weaknesses.some(w => w.ruleId === 'CARDINAL_RULE_1')).toBe(true);
  });

  it('flags unconfirmed pivot vertices in weaknesses as wk_unconfirmed_pivots', () => {
    const waypoints = [
      { idx: 0, price: 100 },
      { idx: 8, price: 140 },
      { idx: 14, price: 118 },
      { idx: 28, price: 208 },
      { idx: 38, price: 172 },
      { idx: 48, price: 230 }
    ];
    const candles = buildWaveformCandles(waypoints, 50);
    const sc = makeScenario(
      'unconfirmed_end',
      'IDEAL_CYCLE',
      [
        { label: '0', idx: 0, price: 100, isConfirmed: true },
        { label: '1', idx: 8, price: 140, isConfirmed: true },
        { label: '2', idx: 14, price: 118, isConfirmed: true },
        { label: '3', idx: 28, price: 208, isConfirmed: true },
        { label: '4', idx: 38, price: 172, isConfirmed: true },
        { label: '5', idx: 48, price: 230, isConfirmed: false }
      ],
      candles
    );

    const report = RulesEngine.generateWaveConfirmationReport(sc, { candles, timeframe: '1D' });
    expect(report.weaknesses.some(w => w.id === 'wk_unconfirmed_pivots')).toBe(true);
    expect(report.confirmedWavesCount).toBe(4);
    expect(report.totalWavesCount).toBe(5);
  });

  it('generates and validates sequential Motive+Corrective chained scenarios across market datasets', () => {
    const candles = generateRealisticCandles('BTCUSDT', '1D', 90);
    const candidates = RulesEngine.generateCandidateScenarios(candles, '1D', 'PRIMARY', 0, 'ROOT');

    const mToC = candidates.filter(c => c.metadata?.sequenceKind === 'MOTIVE_THEN_CORRECTIVE');
    const cToM = candidates.filter(c => c.metadata?.sequenceKind === 'CORRECTIVE_THEN_MOTIVE');

    expect(mToC.length).toBeGreaterThan(0);
    expect(cToM.length).toBeGreaterThan(0);

    const sampleChain = mToC[0];
    expect(sampleChain.metadata?.sequencePhases?.length).toBeGreaterThanOrEqual(2);

    const validation = RulesEngine.validateStructure(
      sampleChain.patternType,
      sampleChain.vertices,
      sampleChain.direction,
      candles,
      'ROOT'
    );
    expect(validation.rules.some(r => r.ruleId === 'SEQUENTIAL_PHASE_TRANSITION')).toBe(true);

    const report = RulesEngine.generateWaveConfirmationReport(sampleChain, { candles, timeframe: '1D' });
    expect(report.sequencePhases?.length).toBeGreaterThanOrEqual(2);
    expect(report.strengths.some(s => s.id === 'str_sequential_multi_phase')).toBe(true);

    const forest = buildCompleteElliottTree({ rootScenarios: [sampleChain], candles });
    expect(forest.roots.length).toBe(1);
    const phase1Leg = forest.roots[0].legs[0]; // 0 -> 1 (MOTIVE)
    const phase2 = sampleChain.metadata!.sequencePhases![1];
    const phase2WaveALeg = forest.roots[0].legs[5]; // 5 -> A (MOTIVE in Zigzag, CORRECTIVE in Flat/Triangle)
    const phase2WaveBLeg = forest.roots[0].legs[6]; // A -> B (always CORRECTIVE)
    expect(phase1Leg.role).toBe('MOTIVE');
    expect(phase2WaveALeg.role).toBe(phase2.patternType === 'ZIGZAG' ? 'MOTIVE' : 'CORRECTIVE');
    expect(phase2WaveBLeg.role).toBe('CORRECTIVE');
  });

  it('uses formal Elliott terminology without colloquial wording and classifies all 3 scenario categories', () => {
    const candles = generateRealisticCandles('BTCUSDT', '1D', 90);
    const candidates = RulesEngine.generateCandidateScenarios(candles, '1D', 'PRIMARY', 0, 'ROOT');

    const colloquialRegex = /پشت[‌\s]*سر[‌\s]*هم/;
    for (const candidate of candidates) {
      expect(colloquialRegex.test(candidate.name)).toBe(false);
      const report = RulesEngine.generateWaveConfirmationReport(candidate, { candles, timeframe: '1D' });
      expect(colloquialRegex.test(report.summary)).toBe(false);
      expect(report.strengths.some(s => colloquialRegex.test(s.title) || colloquialRegex.test(s.description))).toBe(false);
      expect(report.weaknesses.some(w => colloquialRegex.test(w.title) || colloquialRegex.test(w.description))).toBe(false);
    }

    const categories = new Set(candidates.map(c => getScenarioCategory(c)));
    expect(categories.has('MOTIVE')).toBe(true);
    expect(categories.has('CORRECTIVE')).toBe(true);
    expect(categories.has('SEQUENTIAL')).toBe(true);
  });

  it('initializes all per-scenario chart overlay flags to false by default', () => {
    expect(DEFAULT_SCENARIO_OVERLAY_FLAGS).toEqual({
      prz: false,
      tmv: false,
      fibLayers: false,
      fibTimeZones: false,
      targets: false,
      expectedPath: false,
      patternGuides: false,
      subwaves: false
    });
  });
});

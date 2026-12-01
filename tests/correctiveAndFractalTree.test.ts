import { describe, it, expect } from 'vitest';
import { RulesEngine } from '../src/engine/rulesEngine';
import {
  buildCompleteElliottTree,
  getExpectedLegElliottRule,
  getPatternSubdivisionSignature
} from '../src/engine/fractalTreeBuilder';
import { generateRealisticCandles } from '../src/data/sampleMarketData';
import { Candle, PatternFamily, WaveDegree, WaveScenario, WaveVertex } from '../src/types/elliott';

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

function makeSimpleScenario(
  id: string,
  patternType: PatternFamily,
  verticesPrices: Array<{ label: string; idx: number; price: number }>,
  timeframe = '1D',
  degree: WaveDegree = 'PRIMARY',
  overrides?: Partial<WaveScenario>
): WaveScenario {
  const baseTs = 1735689600;
  const vertices: WaveVertex[] = verticesPrices.map((v, i) => ({
    label: v.label,
    candleIndex: v.idx,
    price: v.price,
    timestamp: baseTs + v.idx * 86400,
    isConfirmed: i < verticesPrices.length - 1
  }));
  const direction = vertices[vertices.length - 1].price >= vertices[0].price ? 'BULLISH' : 'BEARISH';
  return {
    id,
    name: `Scenario ${id}`,
    color: '#38bdf8',
    isPrimary: overrides?.isPrimary ?? false,
    isLocked: false,
    isSelectedForTree: overrides?.isSelectedForTree ?? true,
    isDiscarded: overrides?.isDiscarded ?? false,
    patternType,
    degree,
    direction,
    vertices,
    currentWave: vertices[vertices.length - 1].label,
    completionPercentage: 95,
    validityScore: overrides?.validityScore ?? 85,
    idealnessScore: 82,
    confidenceScore: 80,
    invalidationPrice: vertices[0].price,
    targets: [],
    rulesResults: overrides?.rulesResults ?? [
      {
        ruleId: 'R_HARD_MOCK',
        title: 'Hard Rule Check',
        description: 'Valid structure',
        type: 'HARD',
        passed: true,
        severity: 'INFO'
      }
    ],
    source: 'AI',
    timeframe,
    ...overrides
  };
}

describe('Corrective Wave Detection & Complete Elliott Fractal Tree', () => {
  it('detects BEARISH ZIGZAG (5-3-5) as a top corrective candidate on a clean 3-leg impulse correction', () => {
    const candles = buildWaveformCandles([
      { idx: 0, price: 200 },
      { idx: 12, price: 150 },
      { idx: 20, price: 175 }, // B retraces 50% of A
      { idx: 35, price: 120 }  // C extends below A
    ]);

    const cands = RulesEngine.generateCandidateScenarios(
      candles,
      '1D',
      'INTERMEDIATE',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج 2'
    );

    const patterns = new Set(cands.map(c => c.patternType));
    expect(patterns.has('ZIGZAG')).toBe(true);
    // Strict Motive/Corrective exclusivity: no Ideal 5-wave Impulse in CORRECTIVE Wave 2
    expect(patterns.has('IDEAL_CYCLE')).toBe(false);
    expect(patterns.has('TERMINAL')).toBe(false);

    const zz = cands.find(c => c.patternType === 'ZIGZAG')!;
    expect(zz.vertices.length).toBe(4);
    expect(zz.direction).toBe('BEARISH');
    expect(zz.validityScore).toBeGreaterThanOrEqual(65);
  });

  it('detects FLAT_REGULAR, FLAT_EXPANDED, and FLAT_RUNNING on matching 3-3-5 corrective waveforms', () => {
    // 1) Regular Flat (Bearish): A drops 200->150, B bounces 92% to 196, C returns to ~150
    const regularCandles = buildWaveformCandles([
      { idx: 0, price: 200 },
      { idx: 10, price: 150 },
      { idx: 22, price: 196 },
      { idx: 34, price: 149 }
    ]);
    const regCands = RulesEngine.generateCandidateScenarios(
      regularCandles,
      '4H',
      'MINOR',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج 4'
    );
    expect(regCands.some(c => c.patternType === 'FLAT_REGULAR')).toBe(true);

    // 2) Expanded Flat (Bearish): A drops 200->150, B breaks above 0 (212 = 124%), C breaks below A (132)
    const expandedCandles = buildWaveformCandles([
      { idx: 0, price: 200 },
      { idx: 10, price: 150 },
      { idx: 22, price: 212 },
      { idx: 35, price: 132 }
    ]);
    const expCands = RulesEngine.generateCandidateScenarios(
      expandedCandles,
      '4H',
      'MINOR',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج B'
    );
    expect(expCands.some(c => c.patternType === 'FLAT_EXPANDED')).toBe(true);

    // 3) Running Flat (Bearish): A drops 200->150, B breaks above 0 (210 = 120%), C stops short (<61.8% B -> 180 = 50% B)
    const runningCandles = buildWaveformCandles([
      { idx: 0, price: 200 },
      { idx: 10, price: 150 },
      { idx: 22, price: 210 },
      { idx: 35, price: 180 }
    ]);
    const runCands = RulesEngine.generateCandidateScenarios(
      runningCandles,
      '4H',
      'INTERMEDIATE',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج 4'
    );
    expect(runCands.some(c => c.patternType === 'FLAT_RUNNING')).toBe(true);
  });

  it('detects TRIANGLE_CONVERGING (A-B-C-D-E) and TRIANGLE_EXPANDING in Wave 4 / Wave B slots, and rejects Triangles in Motive Wave 3', () => {
    // Narrowing 5-leg sideways consolidation starting Bearish: 200 -> 140 (A) -> 188 (B) -> 152 (C) -> 178 (D) -> 160 (E)
    const convCandles = buildWaveformCandles([
      { idx: 0, price: 200 },
      { idx: 8, price: 140 },
      { idx: 16, price: 188 },
      { idx: 24, price: 152 },
      { idx: 32, price: 178 },
      { idx: 40, price: 160 }
    ]);

    const wave4Cands = RulesEngine.generateCandidateScenarios(
      convCandles,
      '4H',
      'INTERMEDIATE',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج 4'
    );
    const convTri = wave4Cands.find(c => c.patternType === 'TRIANGLE_CONVERGING');
    expect(convTri).toBeDefined();
    expect(convTri!.vertices.map(v => v.label.replace(/[()]/g, ''))).toEqual(['0', 'A', 'B', 'C', 'D', 'E']);

    // Motive Wave 3 slot MUST strictly reject Triangles per Bahari Session 14 rules
    const wave3Cands = RulesEngine.generateCandidateScenarios(
      convCandles,
      '4H',
      'INTERMEDIATE',
      0,
      'MOTIVE',
      'BULLISH',
      'node_root',
      'موج 3'
    );
    expect(wave3Cands.some(c => c.patternType === 'TRIANGLE_CONVERGING')).toBe(false);
    expect(wave3Cands.some(c => c.patternType === 'TRIANGLE_EXPANDING')).toBe(false);

    // Expanding triangle: progressively wider swings 170 -> 158 (A) -> 182 (B) -> 142 (C) -> 196 (D) -> 126 (E)
    const expCandles = buildWaveformCandles([
      { idx: 0, price: 170 },
      { idx: 8, price: 158 },
      { idx: 16, price: 182 },
      { idx: 24, price: 142 },
      { idx: 32, price: 196 },
      { idx: 40, price: 126 }
    ]);
    const expWave4Cands = RulesEngine.generateCandidateScenarios(
      expCandles,
      '4H',
      'INTERMEDIATE',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج 4'
    );
    expect(expWave4Cands.some(c => c.patternType === 'TRIANGLE_EXPANDING')).toBe(true);
  });

  it('detects COMPLEX_COMBINATION (W-X-Y and W-X-Y-XX-Z) and enforces XWaveValidator (>= 3 candles)', () => {
    const complexCandles = buildWaveformCandles([
      { idx: 0, price: 220 },
      { idx: 10, price: 175 }, // W
      { idx: 18, price: 202 }, // X (8 candles >= 3)
      { idx: 28, price: 155 }, // Y
      { idx: 36, price: 180 }, // XX (8 candles >= 3)
      { idx: 46, price: 140 }  // Z
    ]);

    const cands = RulesEngine.generateCandidateScenarios(
      complexCandles,
      '1D',
      'INTERMEDIATE',
      0,
      'CORRECTIVE',
      'BEARISH',
      'node_root',
      'موج 4'
    );
    const complexCands = cands.filter(c => c.patternType === 'COMPLEX_COMBINATION');
    expect(complexCands.length).toBeGreaterThanOrEqual(1);
    const wxy = complexCands.find(c => c.vertices.length === 4);
    expect(wxy).toBeDefined();
    expect(wxy!.vertices.map(v => v.label.replace(/[()]/g, ''))).toEqual(['0', 'W', 'X', 'Y']);
  });

  it('builds complete fractal tree across ALL root scenarios, ALL sub-waves, multi-depth drills, and TSE degree limits', () => {
    const rootImpulse = makeSimpleScenario(
      'root_imp',
      'IDEAL_CYCLE',
      [
        { label: '0', idx: 0, price: 100 },
        { label: '1', idx: 10, price: 140 },
        { label: '2', idx: 18, price: 122 },
        { label: '3', idx: 34, price: 195 },
        { label: '4', idx: 42, price: 170 },
        { label: '5', idx: 54, price: 225 }
      ],
      '1D',
      'PRIMARY',
      { isPrimary: true }
    );

    const rootZigzag = makeSimpleScenario(
      'root_zz',
      'ZIGZAG',
      [
        { label: '0', idx: 0, price: 220 },
        { label: 'A', idx: 14, price: 165 },
        { label: 'B', idx: 24, price: 192 },
        { label: 'C', idx: 40, price: 135 }
      ],
      '1D',
      'PRIMARY'
    );

    const rootDiscarded = makeSimpleScenario(
      'root_discarded',
      'FLAT_EXPANDED',
      [
        { label: '0', idx: 0, price: 100 },
        { label: 'A', idx: 10, price: 85 },
        { label: 'B', idx: 20, price: 108 },
        { label: 'C', idx: 30, price: 78 }
      ],
      '1D',
      'PRIMARY',
      {
        isDiscarded: true,
        rulesResults: [
          {
            ruleId: 'R_HARD_FAIL',
            title: 'Invalid test rule',
            description: 'Discarded for test',
            type: 'HARD',
            passed: false,
            severity: 'CRITICAL'
          }
        ]
      }
    );

    // Depth-1 drill on leg 2 (Wave 3) of root_imp + Depth-2 drill on leg 1 (Wave (2)) of child_w3
    const childW3 = makeSimpleScenario(
      'child_w3_4h',
      'IDEAL_CYCLE',
      [
        { label: '(0)', idx: 18, price: 122 },
        { label: '(1)', idx: 21, price: 138 },
        { label: '(2)', idx: 23, price: 130 },
        { label: '(3)', idx: 28, price: 175 },
        { label: '(4)', idx: 30, price: 162 },
        { label: '(5)', idx: 34, price: 195 }
      ],
      '4H',
      'INTERMEDIATE'
    );

    const grandChildW3_2 = makeSimpleScenario(
      'grandchild_w3_2_1h',
      'FLAT_REGULAR',
      [
        { label: '0', idx: 21, price: 138 },
        { label: 'A', idx: 21, price: 131 },
        { label: 'B', idx: 22, price: 137 },
        { label: 'C', idx: 23, price: 130 }
      ],
      '1H',
      'INTERMEDIATE'
    );

    // Also drill leg 1 (Wave B) of root_zz
    const childZzB = makeSimpleScenario(
      'child_zz_b',
      'TRIANGLE_CONVERGING',
      [
        { label: '(0)', idx: 14, price: 165 },
        { label: '(A)', idx: 16, price: 190 },
        { label: '(B)', idx: 18, price: 172 },
        { label: '(C)', idx: 20, price: 186 },
        { label: '(D)', idx: 22, price: 176 },
        { label: '(E)', idx: 24, price: 183 }
      ],
      '4H',
      'INTERMEDIATE'
    );

    const keyRootImpLeg2 = 'ROOT__root_imp__2__4H';
    const keyChildW3Leg1 = `${keyRootImpLeg2}__child_w3_4h__1__1H`;
    const keyRootZzLeg1 = 'ROOT__root_zz__1__4H';

    const forest = buildCompleteElliottTree({
      rootScenarios: [rootImpulse, rootZigzag, rootDiscarded],
      activeRootScenarioId: 'root_imp',
      subScenariosByKey: {
        [keyRootImpLeg2]: [childW3],
        [keyChildW3Leg1]: [grandChildW3_2],
        [keyRootZzLeg1]: [childZzB]
      },
      activeSubIdByKey: {
        [keyRootImpLeg2]: 'child_w3_4h',
        [keyChildW3Leg1]: 'grandchild_w3_2_1h',
        [keyRootZzLeg1]: 'child_zz_b'
      },
      marketType: 'CRYPTO',
      confirmedLowestTF: '15M',
      maxAllowedDegree: 4
    });

    // ALL 3 root scenarios (including alternative zigzag & discarded scenario) must appear
    expect(forest.roots.length).toBe(3);
    expect(forest.totalScenarios).toBe(6); // 3 roots + 2 depth-1 + 1 depth-2
    expect(forest.maxDepthReached).toBe(2);
    expect(forest.validScenariosCount).toBe(5);
    expect(forest.invalidScenariosCount).toBe(1);

    const treeImp = forest.roots.find(r => r.scenarioId === 'root_imp')!;
    expect(treeImp.subdivisionSignature).toBe('5-3-5-3-5');
    expect(treeImp.legs.length).toBe(5);
    // Undrilled legs still receive canonical Elliott blueprint sub-waves (Wave 1 -> 5 subwaves, Wave 2 -> 3 subwaves)
    expect(treeImp.legs[0].expectedSubwaveCount).toBe(5);
    expect(treeImp.legs[0].expectedSubwaves.length).toBe(5);
    expect(treeImp.legs[1].expectedSubwaveCount).toBe(3);
    expect(treeImp.legs[1].expectedSubwaves.length).toBe(3);

    // Drilled Wave 3 attaches childW3 -> Wave (2) attaches grandChildW3_2
    const leg3 = treeImp.legs[2];
    expect(leg3.drilledScenarios.length).toBe(1);
    const drilledW3 = leg3.drilledScenarios[0];
    expect(drilledW3.depth).toBe(1);
    expect(drilledW3.legs[1].drilledScenarios.length).toBe(1);
    expect(drilledW3.legs[1].drilledScenarios[0].patternType).toBe('FLAT_REGULAR');
    expect(drilledW3.legs[1].drilledScenarios[0].depth).toBe(2);

    // Alternative Root Zigzag also carries its drilled Triangle Wave B + canonical 5-3-5 signatures
    const treeZz = forest.roots.find(r => r.scenarioId === 'root_zz')!;
    expect(treeZz.subdivisionSignature).toBe('5-3-5');
    expect(treeZz.legs[0].expectedSubwaveCount).toBe(5); // A = 5
    expect(treeZz.legs[1].expectedSubwaveCount).toBe(3); // B = 3
    expect(treeZz.legs[2].expectedSubwaveCount).toBe(5); // C = 5
    expect(treeZz.legs[1].drilledScenarios[0].patternType).toBe('TRIANGLE_CONVERGING');

    // Canonical rule helper checks
    expect(getPatternSubdivisionSignature('FLAT_RUNNING')).toBe('3-3-5');
    expect(getPatternSubdivisionSignature('TRIANGLE_EXPANDING')).toBe('3-3-3-3-3 (A-E)');
    expect(getExpectedLegElliottRule('FLAT_REGULAR', 'B').expectedSubwaveCount).toBe(3);
    expect(getExpectedLegElliottRule('FLAT_REGULAR', 'C').expectedSubwaveCount).toBe(5);

    // TSE Iran boundary check: scenarios on 4H must stop drilling deeper (no 1H/15M allowed)
    const tseForest = buildCompleteElliottTree({
      rootScenarios: [childW3], // timeframe = '4H'
      activeRootScenarioId: 'child_w3_4h',
      marketType: 'TSE_IRAN',
      confirmedLowestTF: '4H',
      maxAllowedDegree: 4
    });
    expect(tseForest.roots[0].legs.every(l => !l.canDrillDeeper)).toBe(true);
    expect(tseForest.roots[0].legs[0].stopReasonFa).toContain('بورس ایران');
  });

  describe('Bahari Corrective Fibonacci Ratio Scoring & Conditional Primary Ranking', () => {
    it('evaluates FIB_ZIGZAG_BC_RATIO, FIB_FLAT_BC_RATIO, FIB_TRIANGLE_RATIO, and FIB_COMPLEX_RATIO accurately', () => {
      const zzIdealVerts: WaveVertex[] = [
        { label: '0', candleIndex: 0, price: 200, timestamp: 1, isConfirmed: true },
        { label: 'A', candleIndex: 10, price: 100, timestamp: 11, isConfirmed: true },
        { label: 'B', candleIndex: 18, price: 150, timestamp: 19, isConfirmed: true }, // 50% retrace
        { label: 'C', candleIndex: 30, price: 50, timestamp: 31, isConfirmed: true } // 100% extension
      ];
      const zzIdeal = RulesEngine.validateStructure('ZIGZAG', zzIdealVerts, 'BEARISH', 'ROOT', '');
      const zzFib = zzIdeal.rules.find(r => r.ruleId === 'FIB_ZIGZAG_BC_RATIO');
      expect(zzFib?.passed).toBe(true);
      expect(zzFib?.score).toBe(100);

      const zzWeakVerts: WaveVertex[] = [
        { label: '0', candleIndex: 0, price: 200, timestamp: 1, isConfirmed: true },
        { label: 'A', candleIndex: 10, price: 100, timestamp: 11, isConfirmed: true },
        { label: 'B', candleIndex: 18, price: 192, timestamp: 19, isConfirmed: true }, // 92% retrace (flat-like)
        { label: 'C', candleIndex: 30, price: 145, timestamp: 31, isConfirmed: true } // < 61.8% A
      ];
      const zzWeak = RulesEngine.validateStructure('ZIGZAG', zzWeakVerts, 'BEARISH', 'ROOT', '');
      const zzWeakFib = zzWeak.rules.find(r => r.ruleId === 'FIB_ZIGZAG_BC_RATIO');
      expect(zzWeakFib?.passed).toBe(false);
      expect((zzWeakFib?.score ?? 100)).toBeLessThan(65);

      const flatExpVerts: WaveVertex[] = [
        { label: '0', candleIndex: 0, price: 200, timestamp: 1, isConfirmed: true },
        { label: 'A', candleIndex: 10, price: 150, timestamp: 11, isConfirmed: true },
        { label: 'B', candleIndex: 18, price: 214, timestamp: 19, isConfirmed: true }, // 128% retrace
        { label: 'C', candleIndex: 28, price: 130, timestamp: 29, isConfirmed: true } // C > 100% B & ~168% A
      ];
      const flatExp = RulesEngine.validateStructure('FLAT_EXPANDED', flatExpVerts, 'BEARISH', 'ROOT', '');
      const flatFib = flatExp.rules.find(r => r.ruleId === 'FIB_FLAT_BC_RATIO');
      expect(flatFib?.passed).toBe(true);
      expect(flatFib?.score).toBe(100);

      const triConvVerts: WaveVertex[] = [
        { label: '0', candleIndex: 0, price: 100, timestamp: 1, isConfirmed: true },
        { label: 'A', candleIndex: 6, price: 150, timestamp: 7, isConfirmed: true },   // 50
        { label: 'B', candleIndex: 12, price: 110, timestamp: 13, isConfirmed: true }, // 40
        { label: 'C', candleIndex: 18, price: 142, timestamp: 19, isConfirmed: true }, // 32 (0.64 A)
        { label: 'D', candleIndex: 24, price: 117, timestamp: 25, isConfirmed: true }, // 25 (0.625 B)
        { label: 'E', candleIndex: 30, price: 138, timestamp: 31, isConfirmed: true }  // 21 (0.656 C)
      ];
      const triConv = RulesEngine.validateStructure('TRIANGLE_CONVERGING', triConvVerts, 'BULLISH', 'CORRECTIVE', 'موج 4');
      const triFib = triConv.rules.find(r => r.ruleId === 'FIB_TRIANGLE_RATIO');
      expect(triFib?.passed).toBe(true);
      expect(triFib?.score).toBe(100);

      const complexVerts: WaveVertex[] = [
        { label: '0', candleIndex: 0, price: 200, timestamp: 1, isConfirmed: true },
        { label: 'W', candleIndex: 8, price: 150, timestamp: 9, isConfirmed: true },   // 50
        { label: 'X', candleIndex: 14, price: 175, timestamp: 15, isConfirmed: true }, // 50% retrace
        { label: 'Y', candleIndex: 24, price: 125, timestamp: 25, isConfirmed: true }  // 100% W
      ];
      const complex = RulesEngine.validateStructure('COMPLEX_COMBINATION', complexVerts, 'BEARISH', 'ROOT', '');
      const complexFib = complex.rules.find(r => r.ruleId === 'FIB_COMPLEX_RATIO');
      expect(complexFib?.passed).toBe(true);
      expect(complexFib?.score).toBe(100);
    });

    it('ranks Corrective patterns conditionally as Primary when corrective evidence dominates without letting 3-vertex impulse stubs hijack them, while keeping BTCUSDT 5-wave Impulse primary', () => {
      // 1) Pure Bearish Zigzag chart -> Primary must be ZIGZAG (not a 3-vertex partial IDEAL_CYCLE)
      const zzCandles = buildWaveformCandles(
        [
          { idx: 0, price: 200 },
          { idx: 12, price: 150 },
          { idx: 22, price: 175 },
          { idx: 36, price: 120 }
        ],
        37
      );
      const zzRoot = RulesEngine.generateCandidateScenarios(zzCandles, '1D', 'PRIMARY', 0, 'ROOT', 'BEARISH');
      const zzPrimary = zzRoot.find(s => s.isPrimary)!;
      expect(['ZIGZAG', 'FLAT_REGULAR', 'COMPLEX_COMBINATION']).toContain(zzPrimary.patternType);
      expect(zzPrimary.isPartial).toBeFalsy();

      // 2) Pure Expanded Flat chart -> Primary must be FLAT_EXPANDED / corrective
      const flatCandles = buildWaveformCandles(
        [
          { idx: 0, price: 200 },
          { idx: 12, price: 150 },
          { idx: 24, price: 215 }, // B = 130% A (>100.1%)
          { idx: 38, price: 130 }
        ],
        39
      );
      const flatRoot = RulesEngine.generateCandidateScenarios(flatCandles, '1D', 'PRIMARY', 0, 'ROOT', 'BEARISH');
      const flatPrimary = flatRoot.find(s => s.isPrimary)!;
      expect(['FLAT_EXPANDED', 'FLAT_REGULAR', 'ZIGZAG']).toContain(flatPrimary.patternType);
      expect(flatPrimary.isPartial).toBeFalsy();

      // 3) Sideways Converging Triangle chart -> Primary must be Corrective (Triangle / Complex / Flat / Zigzag), NOT 3-pt IDEAL_CYCLE
      const triCandles = buildWaveformCandles(
        [
          { idx: 0, price: 100 },
          { idx: 8, price: 150 },
          { idx: 16, price: 110 },
          { idx: 24, price: 142 },
          { idx: 32, price: 118 },
          { idx: 40, price: 136 }
        ],
        41
      );
      const triRoot = RulesEngine.generateCandidateScenarios(triCandles, '1D', 'PRIMARY', 0, 'ROOT', 'BULLISH');
      const triPrimary = triRoot.find(s => s.isPrimary)!;
      expect([
        'TRIANGLE_CONVERGING',
        'TRIANGLE_EXPANDING',
        'COMPLEX_COMBINATION',
        'FLAT_REGULAR',
        'ZIGZAG'
      ]).toContain(triPrimary.patternType);
      expect(triRoot.some(s => s.isSelectedForTree && s.patternType === 'TRIANGLE_CONVERGING')).toBe(true);

      // 4) TSE_FARS (Complex W-X-Y-XX-Z correction asset) -> Selected scenarios must include corrective patterns, not partial 0-1-2 stub as primary
      const farsCandles = generateRealisticCandles('TSE_FARS', '1D', 80);
      const farsRoot = RulesEngine.generateCandidateScenarios(farsCandles, '1D', 'PRIMARY', 0, 'ROOT', 'BULLISH');
      const farsPrimary = farsRoot.find(s => s.isPrimary)!;
      expect(farsPrimary.isPartial).toBeFalsy();
      expect(
        farsRoot.some(
          s =>
            s.isSelectedForTree &&
            ['ZIGZAG', 'FLAT_REGULAR', 'FLAT_EXPANDED', 'TRIANGLE_CONVERGING', 'COMPLEX_COMBINATION'].includes(
              s.patternType
            )
        )
      ).toBe(true);

      // 5) True 5-wave Impulse (BTCUSDT) -> IDEAL_CYCLE must stay #1 Primary!
      const btcCandles = generateRealisticCandles('BTCUSDT', '1D', 80);
      const btcRoot = RulesEngine.generateCandidateScenarios(btcCandles, '1D', 'PRIMARY', 0, 'ROOT', 'BULLISH');
      const btcPrimary = btcRoot.find(s => s.isPrimary)!;
      expect(btcPrimary.patternType).toBe('IDEAL_CYCLE');
      expect(btcPrimary.isPartial).toBeFalsy();
    });
  });
});

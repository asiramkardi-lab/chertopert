import { describe, it, expect } from 'vitest';
import { RulesEngine } from '../src/engine/rulesEngine';
import {
  isPatternAllowedForParentSlot,
  doesSubKeyBelongToParent,
  alignSubwaveToParentInterval,
  alignAndRevalidateSubwaveScenarios,
  generateAlignedSubwavesForParentLeg,
  syncFractalHierarchyTopDown,
  syncFractalHierarchyBottomUp
} from '../src/engine/fractalSyncEngine';
import { Candle, PatternFamily, WaveScenario, WaveVertex } from '../src/types/elliott';

function buildPiecewiseCandles(
  waypoints: Array<{ idx: number; price: number }>,
  totalCandles?: number
): Candle[] {
  const sorted = [...waypoints].sort((a, b) => a.idx - b.idx);
  const lastIdx = Math.max(sorted[sorted.length - 1].idx, (totalCandles ?? sorted[sorted.length - 1].idx + 1) - 1);
  const prices: number[] = new Array(lastIdx + 1).fill(sorted[0].price);

  for (let w = 0; w < sorted.length - 1; w++) {
    const a = sorted[w];
    const b = sorted[w + 1];
    const span = Math.max(1, b.idx - a.idx);
    for (let i = a.idx; i <= b.idx; i++) {
      const t = (i - a.idx) / span;
      prices[i] = a.price + (b.price - a.price) * t;
    }
  }
  const tail = sorted[sorted.length - 1];
  for (let i = tail.idx + 1; i <= lastIdx; i++) {
    prices[i] = tail.price;
  }

  return prices.map((p, i) => {
    const prev = i > 0 ? prices[i - 1] : p;
    const high = Math.max(p, prev) + 1.5;
    const low = Math.min(p, prev) - 1.5;
    return {
      timestamp: 1700000000 + i * 86400,
      open: Number(prev.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(p.toFixed(2)),
      volume: 1000 + (i % 5) * 150
    };
  });
}

function makeVertices(points: Array<{ label: string; price: number; idx: number }>): WaveVertex[] {
  return points.map((pt, i) => ({
    id: `v_${i}_${pt.label}`,
    label: pt.label,
    price: pt.price,
    candleIndex: pt.idx,
    timestamp: 1700000000 + pt.idx * 86400,
    isConfirmed: true,
    isAuto: false
  }));
}

function makeScenario(
  id: string,
  patternType: PatternFamily,
  direction: 'BULLISH' | 'BEARISH',
  vertices: WaveVertex[],
  validityScore = 90
): WaveScenario {
  return {
    id,
    name: `${patternType}_${id}`,
    color: '#38bdf8',
    isPrimary: true,
    isLocked: false,
    isSelectedForTree: true,
    patternType,
    degree: 'INTERMEDIATE',
    direction,
    vertices,
    currentWave: vertices[vertices.length - 1]?.label || '',
    completionPercentage: 100,
    validityScore,
    idealnessScore: validityScore,
    confidenceScore: validityScore,
    invalidationPrice: vertices[0]?.price ?? 0,
    targets: [],
    rulesResults: [],
    source: 'AI',
    timeframe: '1D'
  };
}

describe('fractalSyncEngine: Complex Corrective Alignment & Strict Parent/Child Isolation', () => {
  it('enforces hard MOTIVE vs CORRECTIVE mutual exclusion and Bahari wave-slot constraints', () => {
    // Hard mutual exclusion
    expect(isPatternAllowedForParentSlot('IDEAL_CYCLE', 'MOTIVE', '3')).toBe(true);
    expect(isPatternAllowedForParentSlot('ZIGZAG', 'MOTIVE', '3')).toBe(false);
    expect(isPatternAllowedForParentSlot('FLAT_REGULAR', 'MOTIVE', '1')).toBe(false);
    expect(isPatternAllowedForParentSlot('COMPLEX_COMBINATION', 'MOTIVE', '5')).toBe(false);

    expect(isPatternAllowedForParentSlot('ZIGZAG', 'CORRECTIVE', '2')).toBe(true);
    expect(isPatternAllowedForParentSlot('FLAT_EXPANDED', 'CORRECTIVE', '4')).toBe(true);
    expect(isPatternAllowedForParentSlot('IDEAL_CYCLE', 'CORRECTIVE', '2')).toBe(false);
    expect(isPatternAllowedForParentSlot('TERMINAL', 'CORRECTIVE', '4')).toBe(false);

    // Bahari slot isolation: Triangles only in 4 / B (forbidden in 1, 2, 3, 5, A, C)
    expect(isPatternAllowedForParentSlot('TRIANGLE_CONVERGING', 'CORRECTIVE', '4')).toBe(true);
    expect(isPatternAllowedForParentSlot('TRIANGLE_CONVERGING', 'CORRECTIVE', 'B')).toBe(true);
    expect(isPatternAllowedForParentSlot('TRIANGLE_CONVERGING', 'CORRECTIVE', '2')).toBe(false);
    expect(isPatternAllowedForParentSlot('TRIANGLE_EXPANDING', 'CORRECTIVE', '2')).toBe(false);
    expect(isPatternAllowedForParentSlot('TRIANGLE_CONVERGING', 'MOTIVE', '3')).toBe(false);

    // Leading Diagonal only in 1 / A; Ending Diagonal only in 5 / C
    expect(isPatternAllowedForParentSlot('LEADING_DIAGONAL', 'MOTIVE', '1')).toBe(true);
    expect(isPatternAllowedForParentSlot('LEADING_DIAGONAL', 'MOTIVE', '5')).toBe(false);
    expect(isPatternAllowedForParentSlot('ENDING_DIAGONAL', 'MOTIVE', '5')).toBe(true);
    expect(isPatternAllowedForParentSlot('ENDING_DIAGONAL', 'MOTIVE', '1')).toBe(false);
  });

  it('preserves COMPLEX_COMBINATION (W-X-Y & W-X-Y-XX-Z) and FLAT_EXPANDED alignment inside parent interval', () => {
    // Bearish Complex W-X-Y corrective leg from idx 10 (price 200) to idx 50 (price 110)
    const candles = buildPiecewiseCandles(
      [
        { idx: 0, price: 150 },
        { idx: 10, price: 200 }, // 0
        { idx: 22, price: 145 }, // W
        { idx: 32, price: 178 }, // X (10 bars >= 3, retraces ~60% of W)
        { idx: 50, price: 110 }  // Y
      ],
      55
    );

    const rawComplexVerts = makeVertices([
      { label: '0', price: 195, idx: 12 },
      { label: 'W', price: 148, idx: 21 },
      { label: 'X', price: 175, idx: 31 },
      { label: 'Y', price: 115, idx: 48 }
    ]);

    const alignedComplex = alignSubwaveToParentInterval(
      rawComplexVerts,
      10,
      50,
      candles,
      200,
      110,
      { patternType: 'COMPLEX_COMBINATION', direction: 'BEARISH' }
    );

    // Exact anchor lock to parent leg endpoints
    expect(alignedComplex[0].candleIndex).toBe(10);
    expect(alignedComplex[0].price).toBe(200);
    expect(alignedComplex[alignedComplex.length - 1].candleIndex).toBe(50);
    expect(alignedComplex[alignedComplex.length - 1].price).toBe(110);
    // Monotonic indices with X-wave >= 3 bars
    expect(alignedComplex[2].candleIndex - alignedComplex[1].candleIndex).toBeGreaterThanOrEqual(3);
    // Bearish W-X-Y polarity preserved: 0 > W < X > Y and X strictly below 0
    expect(alignedComplex[1].price).toBeLessThan(alignedComplex[0].price);
    expect(alignedComplex[2].price).toBeGreaterThan(alignedComplex[1].price);
    expect(alignedComplex[2].price).toBeLessThan(alignedComplex[0].price);
    expect(alignedComplex[3].price).toBeLessThan(alignedComplex[2].price);

    // Expanded Flat (Irregular): B overshoots 0 (price 214 > 200) and MUST be preserved by alignment
    const expFlatCandles = buildPiecewiseCandles(
      [
        { idx: 0, price: 160 },
        { idx: 10, price: 200 }, // 0
        { idx: 22, price: 150 }, // A (-50)
        { idx: 34, price: 214 }, // B (+64 -> 128% A, exceeds 0=200!)
        { idx: 50, price: 135 }  // C (-79 -> 123% B)
      ],
      55
    );
    const rawExpFlat = makeVertices([
      { label: '0', price: 200, idx: 10 },
      { label: 'A', price: 152, idx: 22 },
      { label: 'B', price: 214, idx: 34 },
      { label: 'C', price: 135, idx: 50 }
    ]);
    const alignedExpFlat = alignSubwaveToParentInterval(
      rawExpFlat,
      10,
      50,
      expFlatCandles,
      200,
      135,
      { patternType: 'FLAT_EXPANDED', direction: 'BEARISH' }
    );
    expect(alignedExpFlat[2].price).toBeGreaterThan(200); // B overshoot preserved!
    expect(alignedExpFlat[0].price).toBe(200);
    expect(alignedExpFlat[3].price).toBe(135);
  });

  it('isolates sibling branches in syncFractalHierarchyTopDown and prevents cross-parent mutation or role leaks', () => {
    const branchAKey = 'node_branch_A__shared_parent_id__leg1__4H';
    const branchBKey = 'node_branch_B__shared_parent_id__leg1__4H';

    // Strict key matching verifies Branch A matches only Branch A, NEVER Branch B even with identical scenarioId!
    expect(doesSubKeyBelongToParent(branchAKey, 'shared_parent_id', 'node_branch_A')).toEqual({
      matches: true,
      legIndex: 1
    });
    expect(doesSubKeyBelongToParent(branchBKey, 'shared_parent_id', 'node_branch_A')).toEqual({
      matches: false,
      legIndex: null
    });

    const parentScenario = makeScenario(
      'shared_parent_id',
      'IDEAL_CYCLE',
      'BULLISH',
      makeVertices([
        { label: '0', price: 100, idx: 0 },
        { label: '1', price: 180, idx: 20 },
        { label: '2', price: 130, idx: 35 },
        { label: '3', price: 280, idx: 65 },
        { label: '4', price: 220, idx: 80 },
        { label: '5', price: 320, idx: 100 }
      ])
    );

    const branchASub = makeScenario(
      'sub_a_zz',
      'ZIGZAG',
      'BEARISH',
      makeVertices([
        { label: '0', price: 175, idx: 21 },
        { label: 'A', price: 152, idx: 25 },
        { label: 'B', price: 165, idx: 29 },
        { label: 'C', price: 132, idx: 34 }
      ])
    );
    // Forbidden MOTIVE pattern inside CORRECTIVE Wave 2 slot -> must be filtered out by strict role isolation!
    const forbiddenMotiveInW2 = makeScenario(
      'sub_a_illegal_impulse',
      'IDEAL_CYCLE',
      'BEARISH',
      makeVertices([
        { label: '0', price: 180, idx: 20 },
        { label: '1', price: 165, idx: 23 },
        { label: '2', price: 172, idx: 26 },
        { label: '3', price: 145, idx: 29 },
        { label: '4', price: 155, idx: 32 },
        { label: '5', price: 130, idx: 35 }
      ])
    );

    const branchBOriginalPrice = 199;
    const branchBSub = makeScenario(
      'sub_b_zz',
      'ZIGZAG',
      'BEARISH',
      makeVertices([
        { label: '0', price: branchBOriginalPrice, idx: 20 },
        { label: 'A', price: 160, idx: 25 },
        { label: 'B', price: 170, idx: 30 },
        { label: 'C', price: 140, idx: 35 }
      ])
    );

    const synced = syncFractalHierarchyTopDown({
      assetId: 'BTCUSDT',
      parentScenario,
      parentNodeKeyOrId: 'node_branch_A',
      subScenariosByKey: {
        [branchAKey]: [branchASub, forbiddenMotiveInW2],
        [branchBKey]: [branchBSub]
      }
    });

    // Branch A updated & strictly filtered (only CORRECTIVE allowed in Wave 2)
    const updatedA = synced.subScenariosByKey[branchAKey];
    expect(updatedA.length).toBe(1);
    expect(updatedA[0].patternType).toBe('ZIGZAG');
    // Deep-cloned: mutating updatedA does not mutate original branchASub
    expect(updatedA[0].vertices).not.toBe(branchASub.vertices);

    // Branch B MUST remain completely untouched!
    const untouchedB = synced.subScenariosByKey[branchBKey];
    expect(untouchedB[0].vertices[0].price).toBe(branchBOriginalPrice);
  });

  it('generates aligned, isolated sub-waves automatically via generateAlignedSubwavesForParentLeg and supports deep-cloned bottom-up sync', () => {
    const candles = buildPiecewiseCandles(
      [
        { idx: 0, price: 100 },
        { idx: 12, price: 135 },
        { idx: 20, price: 115 },
        { idx: 38, price: 185 },
        { idx: 48, price: 160 },
        { idx: 62, price: 215 },
        { idx: 74, price: 175 },
        { idx: 84, price: 195 },
        { idx: 98, price: 150 }
      ],
      102
    );

    const parentScenario = makeScenario(
      'root_cycle',
      'IDEAL_CYCLE',
      'BULLISH',
      makeVertices([
        { label: '0', price: 100, idx: 0 },
        { label: '1', price: 215, idx: 62 },
        { label: '2', price: 150, idx: 98 }
      ])
    );

    const genResult = generateAlignedSubwavesForParentLeg({
      parentScenario,
      parentNodeId: 'root_node',
      legIndex: 1, // Wave 2 (CORRECTIVE, idx 62 -> 98)
      candles,
      targetTimeframe: '4H',
      targetDegree: 'MINOR'
    });

    expect(genResult.role).toBe('CORRECTIVE');
    expect(genResult.scenarios.length).toBeGreaterThan(0);
    for (const child of genResult.scenarios) {
      expect(child.id).toContain('root_node_L1_');
      expect(isPatternAllowedForParentSlot(child.patternType, 'CORRECTIVE', '2')).toBe(true);
      expect(child.vertices[0].candleIndex).toBe(62);
      expect(child.vertices[0].price).toBe(215);
      expect(child.vertices[child.vertices.length - 1].candleIndex).toBe(98);
      expect(child.vertices[child.vertices.length - 1].price).toBe(150);
    }

    // Bottom-up sync must deep-clone vertices and never mutate input parentScenario
    const editedChild: WaveScenario = {
      ...genResult.scenarios[0],
      vertices: genResult.scenarios[0].vertices.map((v, i, arr) =>
        i === arr.length - 1 ? { ...v, price: 142, candleIndex: 96, timestamp: candles[96].timestamp } : { ...v }
      )
    };
    const origW2Price = parentScenario.vertices[2].price;
    const subKey = 'ROOT__root_cycle__leg1__4H';
    const bottomUp = syncFractalHierarchyBottomUp({
      assetId: 'BTCUSDT',
      highestTimeframe: '1D',
      highestCandles: candles,
      drillStack: [
        {
          parentKey: 'ROOT',
          parentScenarioId: 'root_cycle',
          parentWaveLabel: 'موج 1→2',
          parentRole: 'CORRECTIVE',
          parentTimeframe: '1D',
          targetTimeframe: '4H',
          targetDegree: 'MINOR',
          legIndex: 1,
          startTimestamp: candles[62].timestamp,
          endTimestamp: candles[98].timestamp,
          startPrice: 215,
          endPrice: 150,
          direction: 'BEARISH',
          subKey
        }
      ],
      editedScenario: editedChild,
      subScenariosByKey: { [subKey]: genResult.scenarios },
      macroScenarios: [parentScenario]
    });
    expect(bottomUp.macroScenarios[0].vertices[2].price).toBe(142);
    expect(bottomUp.macroScenarios[0].vertices[2].candleIndex).toBe(96);
    expect(parentScenario.vertices[2].price).toBe(origW2Price); // original parent untouched!

    // alignAndRevalidateSubwaveScenarios C26 preference: simple Zigzag beats Complex Combination unless Complex wins by >= 10 pts
    const zz = makeScenario('zz', 'ZIGZAG', 'BEARISH', makeVertices([
      { label: '0', price: 215, idx: 62 },
      { label: 'A', price: 175, idx: 74 },
      { label: 'B', price: 195, idx: 84 },
      { label: 'C', price: 150, idx: 98 }
    ]));
    const cm = makeScenario('cm', 'COMPLEX_COMBINATION', 'BEARISH', makeVertices([
      { label: '0', price: 215, idx: 62 },
      { label: 'W', price: 175, idx: 74 },
      { label: 'X', price: 195, idx: 84 },
      { label: 'Y', price: 150, idx: 98 }
    ]));
    const ranked = alignAndRevalidateSubwaveScenarios({
      rawScenarios: [cm, zz],
      startIdx: 62,
      endIdx: 98,
      candles,
      role: 'CORRECTIVE',
      direction: 'BEARISH',
      waveLabel: '2',
      parentStartPrice: 215,
      parentEndPrice: 150,
      parentNodeId: 'root_node',
      strictRoleIsolation: true
    });
    expect(ranked[0].patternType).toBe('ZIGZAG');
  });
});

describe('RulesEngine: Master Bahari 19-Session Strict Audit, Channeling (S12/S13) & Minimum 1.618 W3/W1', () => {
  it('enforces strict minimum 1.618 Wave 3 / Wave 1 ratio with Diagonal & Wave 1/5 extension exemptions', () => {
    // 1) Textbook >= 1.618 Wave 3 (W1=100, W3=180 -> 1.80x)
    const strongImpulse = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 },
      { label: '2', price: 140, idx: 20 },
      { label: '3', price: 320, idx: 35 }, // len3 = 180 (1.80x len1)
      { label: '4', price: 260, idx: 48 }, // 33.3% W3, above W1=200
      { label: '5', price: 370, idx: 60 }
    ]);
    const resStrong = RulesEngine.validateStructure('IDEAL_CYCLE', strongImpulse, 'BULLISH');
    const rStrong = resStrong.rules.find(r => r.ruleId === 'BAHARI_W3_MIN_1618');
    expect(rStrong?.passed).toBe(true);
    expect(rStrong?.score).toBe(100);
    expect(rStrong?.details).toBe('BAHARI_IDEAL_1618');

    // 2) Weak Wave 3 (< 1.618: W1=100, W3=120 -> 1.20x)
    const weakW3Impulse = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 },
      { label: '2', price: 150, idx: 20 },
      { label: '3', price: 270, idx: 35 }, // len3 = 120 (1.20x < 1.618)
      { label: '4', price: 225, idx: 48 },
      { label: '5', price: 315, idx: 60 }
    ]);
    const resWeakSoft = RulesEngine.validateStructure('IDEAL_CYCLE', weakW3Impulse, 'BULLISH');
    const rWeakSoft = resWeakSoft.rules.find(r => r.ruleId === 'BAHARI_W3_MIN_1618');
    expect(rWeakSoft?.passed).toBe(false);
    expect(rWeakSoft?.score).toBe(40);
    expect(resWeakSoft.isValid).toBe(true); // backward-compatible default (STRUCTURE)

    // Strict mode makes BAHARI_W3_MIN_1618 HARD -> fails validation
    const resWeakHard = RulesEngine.validateStructure('IDEAL_CYCLE', weakW3Impulse, 'BULLISH', 'ROOT', '', undefined, {
      strictBahari1618: true
    });
    expect(resWeakHard.isValid).toBe(false);
    expect(resWeakHard.rules.find(r => r.ruleId === 'BAHARI_W3_MIN_1618')?.type).toBe('HARD');

    // 3) Exemptions: Diagonal & Wave 1 Extension (W1 >= 1.618 * W3)
    const diagExempt = RulesEngine.evaluateWave3MinRatio1618(100, 80, 60, 'ENDING_DIAGONAL');
    expect(diagExempt.passed).toBe(true);
    expect(diagExempt.isExempt).toBe(true);

    const w1ExtExempt = RulesEngine.evaluateWave3MinRatio1618(200, 110, 80, 'IDEAL_CYCLE');
    expect(w1ExtExempt.passed).toBe(true);
    expect(w1ExtExempt.isExempt).toBe(true);
  });

  it('enforces Session 12 & 13 Channeling across Impulse, Diagonals, Flats, Zigzag & Complex patterns', () => {
    // 1) Textbook channeled Bullish Impulse (0-2 || 1 & 2-4 || 1/3)
    const goodChannelImpulse = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 180, idx: 10 },
      { label: '2', price: 135, idx: 20 },
      { label: '3', price: 285, idx: 35 },
      { label: '4', price: 235, idx: 50 },
      { label: '5', price: 335, idx: 65 }
    ]);
    const chImp = RulesEngine.evaluateBahariChanneling('IDEAL_CYCLE', goodChannelImpulse, 'BULLISH');
    expect(chImp.passed).toBe(true);
    expect(chImp.score).toBeGreaterThanOrEqual(90);

    // 2) Breached Impulse Channel (W4 breaks deep below 0-2 trendline & W5 stalls under 2-4 line)
    const badChannelImpulse = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 },
      { label: '2', price: 180, idx: 20 }, // steep 0->2 slope = +4/bar
      { label: '3', price: 290, idx: 35 }, // weak W3 = 110 (<1.618)
      { label: '4', price: 205, idx: 50 }, // 0->2 at idx 50 is 300! Deep break below 0->2!
      { label: '5', price: 295, idx: 65 }
    ]);
    const chBadImp = RulesEngine.evaluateBahariChanneling('IDEAL_CYCLE', badChannelImpulse, 'BULLISH');
    expect(chBadImp.passed).toBe(false);

    // 3) Converging Ending Diagonal vs Broadening Anti-Diagonal
    const wedgeVerts = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 180, idx: 10 },
      { label: '2', price: 130, idx: 20 },
      { label: '3', price: 195, idx: 30 },
      { label: '4', price: 162, idx: 40 },
      { label: '5', price: 205, idx: 50 }
    ]);
    expect(RulesEngine.evaluateBahariChanneling('ENDING_DIAGONAL', wedgeVerts, 'BULLISH').passed).toBe(true);
    expect(RulesEngine.evaluateBahariChanneling('ANTI_DIAGONAL', wedgeVerts, 'BULLISH').passed).toBe(false);

    const funnelVerts = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 140, idx: 10 },
      { label: '2', price: 120, idx: 20 },
      { label: '3', price: 180, idx: 30 },
      { label: '4', price: 125, idx: 40 },
      { label: '5', price: 230, idx: 50 }
    ]);
    expect(RulesEngine.evaluateBahariChanneling('ANTI_DIAGONAL', funnelVerts, 'BULLISH').passed).toBe(true);
    expect(RulesEngine.evaluateBahariChanneling('ENDING_DIAGONAL', funnelVerts, 'BULLISH').passed).toBe(false);

    // 4) Flats: Regular horizontal parallel vs Irregular expanding vs Running excluded
    const regFlat = makeVertices([
      { label: '0', price: 200, idx: 0 },
      { label: 'A', price: 100, idx: 10 },
      { label: 'B', price: 195, idx: 20 },
      { label: 'C', price: 102, idx: 30 }
    ]);
    expect(RulesEngine.evaluateBahariChanneling('FLAT_REGULAR', regFlat, 'BEARISH').passed).toBe(true);
    expect(RulesEngine.evaluateBahariChanneling('FLAT_REGULAR', regFlat, 'BEARISH').score).toBe(100);

    const expFlat = makeVertices([
      { label: '0', price: 200, idx: 0 },
      { label: 'A', price: 100, idx: 10 },
      { label: 'B', price: 225, idx: 20 }, // 125% A
      { label: 'C', price: 90, idx: 30 }   // 108% B
    ]);
    expect(RulesEngine.evaluateBahariChanneling('FLAT_EXPANDED', expFlat, 'BEARISH').passed).toBe(true);

    const runFlat = makeVertices([
      { label: '0', price: 200, idx: 0 },
      { label: 'A', price: 100, idx: 10 },
      { label: 'B', price: 220, idx: 20 }, // 120% A
      { label: 'C', price: 160, idx: 30 }  // 50% B < 61.8%
    ]);
    const chRun = RulesEngine.evaluateBahariChanneling('FLAT_RUNNING', runFlat, 'BEARISH');
    expect(chRun.passed).toBe(false);
    expect(chRun.channelType).toBe('FLAT_RUNNING_EXCLUDED');
  });

  it('enforces CARDINAL_RULE_1_W4_W3 (W4 < 100% W3) even in Terminal, Diagonal & Complex patterns', () => {
    // W4 drops below W2 (retraces > 100% of W3!)
    const brokenW4Verts = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 },
      { label: '2', price: 140, idx: 20 },
      { label: '3', price: 240, idx: 30 }, // len3 = 100
      { label: '4', price: 135, idx: 40 }, // retrace4 = 105 > len3 = 100!
      { label: '5', price: 260, idx: 50 }
    ]);

    for (const pat of ['IDEAL_CYCLE', 'TERMINAL', 'ENDING_DIAGONAL', 'COMPLEX_COMBINATION'] as PatternFamily[]) {
      const res = RulesEngine.validateStructure(pat, brokenW4Verts, 'BULLISH');
      const rW4W3 = res.rules.find(r => r.ruleId === 'CARDINAL_RULE_1_W4_W3');
      expect(rW4W3?.type).toBe('HARD');
      expect(rW4W3?.passed).toBe(false);
      expect(res.isValid).toBe(false);
    }
  });

  it('enforces Session 9 Diagonal W3 covers 100% W2 (T-9.10/T-9.11) and Wave 3/A rarity caution (T-9.29)', () => {
    // T-9.11: W3 = 99% of W2 (fails to pass W1=200) -> HARD fail
    const shortW3Diag = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 },
      { label: '2', price: 140, idx: 20 },
      { label: '3', price: 195, idx: 30 }, // p3=195 < p1=200!
      { label: '4', price: 155, idx: 40 },
      { label: '5', price: 210, idx: 50 }
    ]);
    const resFail = RulesEngine.validateStructure('LEADING_DIAGONAL', shortW3Diag, 'BULLISH', 'MOTIVE', '1');
    expect(resFail.rules.find(r => r.ruleId === 'DIAGONAL_W3_COVERS_W2')?.passed).toBe(false);
    expect(resFail.isValid).toBe(false);

    // T-9.10 + T-9.29: W3 covers 100% W2, placed in Wave 3 -> passes with rare Wave 3 caution (score 78)
    const validDiagInW3 = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 },
      { label: '2', price: 140, idx: 20 },
      { label: '3', price: 220, idx: 30 }, // p3=220 > p1=200
      { label: '4', price: 170, idx: 40 },
      { label: '5', price: 235, idx: 50 }
    ]);
    const resW3 = RulesEngine.validateStructure('LEADING_DIAGONAL', validDiagInW3, 'BULLISH', 'MOTIVE', 'موج 3');
    expect(resW3.rules.find(r => r.ruleId === 'DIAGONAL_W3_COVERS_W2')?.passed).toBe(true);
    const locRule = resW3.rules.find(r => r.ruleId === 'DIAGONAL_LOCATION');
    expect(locRule?.passed).toBe(true);
    expect(locRule?.score).toBe(78);
    expect(locRule?.details).toBe('RARE_WAVE_3_OR_A');
  });

  it('classifies all 8 Session 12 & 13 Flat subtypes accurately and Session 10 AB=CD Zigzags', () => {
    // Bearish Flat cases (0=200, A=100 -> lenA=100)
    const testFlat = (pat: PatternFamily, bPrice: number, cPrice: number, expectedCode: string) => {
      const verts = makeVertices([
        { label: '0', price: 200, idx: 0 },
        { label: 'A', price: 100, idx: 10 },
        { label: 'B', price: bPrice, idx: 20 },
        { label: 'C', price: cPrice, idx: 30 }
      ]);
      const res = RulesEngine.validateStructure(pat, verts, 'BEARISH', 'CORRECTIVE');
      const r = res.rules.find(item => item.ruleId === 'FLAT_VARIANT_FIT');
      expect(r?.passed).toBe(true);
      expect(r?.details).toBe(expectedCode);
      return r!;
    };

    expect(testFlat('FLAT_REGULAR', 190, 109, 'REGULAR').score).toBe(100);           // B=90%, C=90%
    expect(testFlat('FLAT_REGULAR', 170, 107, 'B_DEFICIENT').score).toBe(88);        // B=70%, C=90%
    expect(testFlat('FLAT_REGULAR', 190, 127, 'C_DEFICIENT').score).toBe(88);        // B=90%, C=70%
    expect(testFlat('FLAT_REGULAR', 170, 121, 'DOUBLE_DEFICIENT').score).toBe(74);   // B=70%, C=70%
    expect(testFlat('FLAT_EXPANDED', 215, 100, 'IRREGULAR').score).toBe(100);        // B=115%, C=100%
    expect(testFlat('FLAT_EXPANDED', 215, 134, 'IRREGULAR_DEFICIENT').score).toBe(84); // B=115%, C=70.4%
    expect(testFlat('FLAT_EXPANDED', 250, 70, 'IRREGULAR_EXTENDED').score).toBe(90); // B=150%, C=120%
    expect(testFlat('FLAT_RUNNING', 215, 160, 'RUNNING').details).toBe('RUNNING');   // B=115%, C=47.8%

    // Session 10 AB=CD (T-10.33 exact, T-10.34 approx 5%, T-10.35 non-ABCD)
    const zzExact = RulesEngine.validateStructure('ZIGZAG', makeVertices([
      { label: '0', price: 200, idx: 0 },
      { label: 'A', price: 100, idx: 10 },
      { label: 'B', price: 150, idx: 20 },
      { label: 'C', price: 50, idx: 30 } // lenC=100 == lenA=100
    ]), 'BEARISH', 'CORRECTIVE');
    expect(zzExact.rules.find(r => r.ruleId === 'ZIGZAG_ABCD_SYMMETRY')?.details).toBe('EXACT_ABCD');

    const zzApprox = RulesEngine.validateStructure('ZIGZAG', makeVertices([
      { label: '0', price: 200, idx: 0 },
      { label: 'A', price: 100, idx: 10 },
      { label: 'B', price: 150, idx: 20 },
      { label: 'C', price: 46, idx: 30 } // lenC=104 (4% diff <= 5%)
    ]), 'BEARISH', 'CORRECTIVE');
    expect(zzApprox.rules.find(r => r.ruleId === 'ZIGZAG_ABCD_SYMMETRY')?.details).toBe('APPROX_ABCD');

    const zzNon = RulesEngine.validateStructure('ZIGZAG', makeVertices([
      { label: '0', price: 200, idx: 0 },
      { label: 'A', price: 100, idx: 10 },
      { label: 'B', price: 150, idx: 20 },
      { label: 'C', price: 0, idx: 30 } // lenC=150 (50% diff)
    ]), 'BEARISH', 'CORRECTIVE');
    expect(zzNon.rules.find(r => r.ruleId === 'ZIGZAG_ABCD_SYMMETRY')?.details).toBe('NON_ABCD');
  });

  it('enforces Session 18 extension confirmations & W5 > 200% alarm, Session 8/18 Fib placement, Session 3/5 degree cap & Session 19 W-C >= 92% W5', () => {
    // Session 18 Wave 5 > 200% danger alarm (T-18.12)
    const w5DangerVerts = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 200, idx: 10 }, // 100
      { label: '2', price: 150, idx: 20 },
      { label: '3', price: 260, idx: 30 }, // 110
      { label: '4', price: 220, idx: 40 },
      { label: '5', price: 470, idx: 55 }  // 250 -> 227% of W3 (> 200%!)
    ]);
    const resW5Danger = RulesEngine.validateStructure('IDEAL_CYCLE', w5DangerVerts, 'BULLISH');
    const extRule5 = resW5Danger.rules.find(r => r.ruleId === 'WAVE_EXTENSION_CHECK');
    expect(extRule5?.details).toBe('WAVE_5_DANGER_ALARM_GT_200');
    expect(extRule5?.messageFa).toContain('زنگ خطر');

    // Session 8 §2.5 & Session 18 §2.14: No Retracement on Wave 5 or C
    expect(RulesEngine.validateFibonacciPlacement('RETRACEMENT', 'موج 5').valid).toBe(false);
    expect(RulesEngine.validateFibonacciPlacement('RETRACEMENT', 'C').valid).toBe(false);
    expect(RulesEngine.validateFibonacciPlacement('RETRACEMENT', 'موج 3').valid).toBe(true);
    expect(RulesEngine.validateFibonacciPlacement('RETRACEMENT', '1').valid).toBe(true);
    expect(RulesEngine.validateFibonacciPlacement('PROJECTION', '3', '1-2').valid).toBe(true);

    // Session 3 §2.8 & Session 5 §2.12: Max Degrees by Timeframe & Market
    expect(RulesEngine.getMaxAllowedDegreesForTimeframe('1D', 'BOURSE')).toBe(4);
    expect(RulesEngine.getMaxAllowedDegreesForTimeframe('1W', 'BOURSE')).toBe(3);
    expect(RulesEngine.getMaxAllowedDegreesForTimeframe('1M', 'BOURSE')).toBe(2);
    expect(RulesEngine.getMaxAllowedDegreesForTimeframe('1H', 'FOREX')).toBe(15);

    // Session 19 §2.8: Full 8-wave cycle Wave C >= 92% of Wave 5
    const cycleMeets92 = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 180, idx: 10 },
      { label: '2', price: 135, idx: 20 },
      { label: '3', price: 290, idx: 35 },
      { label: '4', price: 240, idx: 48 },
      { label: '5', price: 340, idx: 60 }, // W5 = 100
      { label: 'A', price: 270, idx: 70 },
      { label: 'B', price: 305, idx: 78 },
      { label: 'C', price: 205, idx: 90 }  // WC = 100 = 100% W5 (>= 92%) & covers B
    ]);
    const res92Pass = RulesEngine.validateStructure('IDEAL_CYCLE', cycleMeets92, 'BULLISH');
    expect(res92Pass.rules.find(r => r.ruleId === 'WAVE_C_MIN_92_OF_W5')?.passed).toBe(true);

    const cycleBelow92 = makeVertices([
      { label: '0', price: 100, idx: 0 },
      { label: '1', price: 180, idx: 10 },
      { label: '2', price: 135, idx: 20 },
      { label: '3', price: 290, idx: 35 },
      { label: '4', price: 240, idx: 48 },
      { label: '5', price: 340, idx: 60 }, // W5 = 100
      { label: 'A', price: 290, idx: 70 },
      { label: 'B', price: 315, idx: 78 },
      { label: 'C', price: 255, idx: 90 }  // WC = 60 = 60% W5 (< 92%)
    ]);
    const res92Fail = RulesEngine.validateStructure('IDEAL_CYCLE', cycleBelow92, 'BULLISH');
    expect(res92Fail.rules.find(r => r.ruleId === 'WAVE_C_MIN_92_OF_W5')?.passed).toBe(false);
    expect(res92Fail.isValid).toBe(true);
  });
});

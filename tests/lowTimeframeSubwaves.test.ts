import { describe, it, expect } from 'vitest';
import { Candle, WaveVertex } from '../src/types/elliott';
import { PivotDetector } from '../src/engine/pivotDetector';
import { RulesEngine } from '../src/engine/rulesEngine';
import { FractalEngine } from '../src/engine/fractalEngine';
import {
  alignSubwaveToParentInterval,
  alignAndRevalidateSubwaveScenarios,
  resolveCandleSafeAnchorPrices,
  resolveWindowCandleBounds
} from '../src/engine/fractalSyncEngine';
import { BahariExpectedPathEngine } from '../src/engine/bahariExpectedPathEngine';
import { generateRealisticCandles } from '../src/data/sampleMarketData';

/**
 * Builds deterministic 15M/1H OHLC candles following exact waypoints (index, price)
 * with realistic bodies & small wicks so every pivot is verifiable against OHLC bounds.
 */
function buildCandlesFromWaypoints(
  waypoints: Array<{ idx: number; price: number }>,
  stepMs: number = 15 * 60 * 1000,
  wickRatio: number = 0.0015
): Candle[] {
  const totalBars = waypoints[waypoints.length - 1].idx + 1;
  const startTs = 1_750_000_000_000;
  const closes: number[] = new Array(totalBars).fill(waypoints[0].price);

  for (let w = 0; w < waypoints.length - 1; w++) {
    const a = waypoints[w];
    const b = waypoints[w + 1];
    const span = Math.max(1, b.idx - a.idx);
    for (let i = a.idx; i <= b.idx; i++) {
      const frac = (i - a.idx) / span;
      closes[i] = a.price + (b.price - a.price) * frac;
    }
  }

  return closes.map((c, i) => {
    const open = i === 0 ? c : closes[i - 1];
    const hiBase = Math.max(open, c);
    const loBase = Math.min(open, c);
    const wick = Math.max(0.05, Math.abs(c) * wickRatio);
    return {
      time: `bar-${i}`,
      timestamp: startTs + i * stepMs,
      open,
      high: hiBase + wick,
      low: loBase - wick,
      close: c,
      volume: 1000 + (i % 7) * 150
    };
  });
}

describe('Low-Timeframe Sub-Waves & Bahari 19-Session Strict Compliance', () => {
  it('detects equal-high/equal-low plateaus on 15M/1H and filters ATR micro-noise wicks', () => {
    // Double-bar flat top at indices 6 & 7, double-bar flat bottom at indices 14 & 15
    const prices = [100, 103, 107, 111, 115, 118, 120, 120, 116, 112, 108, 105, 103, 102, 101, 101, 105, 110, 116, 122];
    const startTs = 1_750_000_000_000;
    const candles: Candle[] = prices.map((p, i) => ({
      time: `m15-${i}`,
      timestamp: startTs + i * 15 * 60_000,
      open: i === 0 ? p : prices[i - 1],
      high: p + 0.5,
      low: p - 0.5,
      close: p,
      volume: 500
    }));

    const pivots = PivotDetector.detectPivots(candles, 3, 3, 0.8);
    const highs = pivots.filter(p => p.type === 'HIGH');
    const lows = pivots.filter(p => p.type === 'LOW');

    expect(highs.length).toBe(1);
    expect(highs[0].index).toBe(6);
    expect(lows.length).toBe(1);
    expect(lows[0].index).toBe(14);
  });

  it('discovers a 100% Bahari-valid IDEAL_CYCLE on 15M MOTIVE Wave 3 even with nested sub-ripples inside Wave 3', () => {
    // Bullish 15M Wave 3 (indices 4..76) with internal 5-wave ripples inside its own sub-wave 3!
    const candles = buildCandlesFromWaypoints([
      { idx: 0, price: 104 },
      { idx: 4, price: 100 },  // 0
      { idx: 14, price: 118 }, // 1 (+18)
      { idx: 22, price: 109 }, // 2 (50% retrace of 1, respects R1)
      { idx: 30, price: 124 }, // 3.1
      { idx: 34, price: 119 }, // 3.2
      { idx: 44, price: 138 }, // 3.3
      { idx: 48, price: 133 }, // 3.4
      { idx: 56, price: 150 }, // 3 (+41 -> 227% of W1, respects R2!)
      { idx: 64, price: 134 }, // 4 (39% retrace of W3, NO overlap with W1=118 -> respects R3!)
      { idx: 76, price: 168 }, // 5 (+34)
      { idx: 80, price: 164 }
    ]);

    const raw = RulesEngine.generateCandidateScenarios(
      candles,
      '15M',
      'SUBMINUETTE',
      4,
      'MOTIVE',
      'BULLISH',
      'parent-node-w3',
      'موج 2→3',
      76
    );

    expect(raw.length).toBeGreaterThan(0);
    const primary = raw[0];
    expect(primary.isPrimary).toBe(true);
    expect(primary.patternType).toBe('IDEAL_CYCLE');

    // Every HARD Bahari rule (R1, R2, R3, role consistency) MUST pass
    const hardFails = primary.rulesResults.filter(r => r.type === 'HARD' && !r.passed);
    expect(hardFails).toEqual([]);

    // Strict monotonicity & candle-bound snapping
    expect(primary.vertices.length).toBe(6);
    expect(primary.vertices[0].candleIndex).toBe(4);
    expect(primary.vertices[5].candleIndex).toBe(76);
    for (let i = 0; i < primary.vertices.length; i++) {
      const v = primary.vertices[i];
      const c = candles[v.candleIndex];
      expect(v.price).toBeGreaterThanOrEqual(c.low - 1e-6);
      expect(v.price).toBeLessThanOrEqual(c.high + 1e-6);
      if (i > 0) {
        expect(v.candleIndex).toBeGreaterThan(primary.vertices[i - 1].candleIndex);
      }
    }

    // Cardinal geometric verification: R1 (W2 > W0), R3 (W4 > W1), R2 (W3 not shortest)
    const [v0, v1, v2, v3, v4, v5] = primary.vertices;
    expect(v2.price).toBeGreaterThan(v0.price);
    expect(v4.price).toBeGreaterThan(v1.price);
    const l1 = Math.abs(v1.price - v0.price);
    const l3 = Math.abs(v3.price - v2.price);
    const l5 = Math.abs(v5.price - v4.price);
    expect(l3).toBeGreaterThan(Math.min(l1, l5));

    // Expected Path on this 15M subwave MUST also pass 19-session Bahari compliance
    const plan = BahariExpectedPathEngine.buildExpectedPath(primary, candles);
    expect(plan.compliance.allRulesPassed).toBe(true);
    expect(plan.compliance.violationsFa).toEqual([]);
  });

  it('discovers a valid TERMINAL (not invalid IDEAL_CYCLE) on 1H Wave 5 when Wave 4 overlaps Wave 1 and W5 < W3', () => {
    const candles = buildCandlesFromWaypoints(
      [
        { idx: 0, price: 205 },
        { idx: 3, price: 200 },  // 0
        { idx: 15, price: 230 }, // 1 (+30)
        { idx: 24, price: 214 }, // 2 (53% retrace)
        { idx: 42, price: 256 }, // 3 (+42)
        { idx: 54, price: 224 }, // 4 (overlaps W1=230! Still above W2=214)
        { idx: 68, price: 262 }, // 5 (+38 < W3=42 -> Terminal N5!)
        { idx: 72, price: 255 }
      ],
      60 * 60 * 1000
    );

    const raw = RulesEngine.generateCandidateScenarios(
      candles,
      '1H',
      'MINUETTE',
      3,
      'MOTIVE',
      'BULLISH',
      'parent-node-w5',
      'موج 4→5',
      68
    );

    const primary = raw[0];
    expect(primary).toBeDefined();
    expect(primary.isPrimary).toBe(true);
    // Must NEVER promote a hard-rule-failing IDEAL_CYCLE over a hard-valid overlapping motive structure
    const hardFails = primary.rulesResults.filter(r => r.type === 'HARD' && !r.passed);
    expect(hardFails).toEqual([]);
    expect(['TERMINAL', 'LEADING_DIAGONAL', 'ENDING_DIAGONAL']).toContain(primary.patternType);
  });

  it('strictly obeys Bahari CORRECTIVE rules on 15M Wave 2 (Zigzag N1: C >= B, no Motive, no Triangle in Wave 2)', () => {
    const candles = buildCandlesFromWaypoints([
      { idx: 0, price: 490 },
      { idx: 3, price: 500 },  // 0 (top of Wave 1)
      { idx: 18, price: 460 }, // A (-40)
      { idx: 30, price: 478 }, // B (+18 -> 45% retrace of A, ideal Zigzag < 61.8%)
      { idx: 48, price: 432 }, // C (-46 -> 255% of B, strictly satisfies N1 C >= 100% B!)
      { idx: 52, price: 440 }
    ]);

    const raw = RulesEngine.generateCandidateScenarios(
      candles,
      '15M',
      'SUBMINUETTE',
      3,
      'CORRECTIVE',
      'BEARISH',
      'parent-node-w2',
      'موج 1→2',
      48
    );

    expect(raw.length).toBeGreaterThan(0);
    // Role mutual exclusion (C04): zero motive patterns allowed inside CORRECTIVE Wave 2
    for (const sc of raw) {
      expect(['IDEAL_CYCLE', 'TERMINAL', 'ANTI_TERMINAL', 'LEADING_DIAGONAL', 'ENDING_DIAGONAL']).not.toContain(
        sc.patternType
      );
    }

    const primary = raw[0];
    expect(primary.isPrimary).toBe(true);
    expect(primary.patternType).toBe('ZIGZAG');
    const hardFails = primary.rulesResults.filter(r => r.type === 'HARD' && !r.passed);
    expect(hardFails).toEqual([]);

    // Triangles in Wave 2 must be flagged invalid (Bahari Session 14)
    const triInW2 = raw.find(s => s.patternType.startsWith('TRIANGLE'));
    if (triInW2) {
      expect(triInW2.isPrimary).toBe(false);
    }
  });

  it('snaps moved internal vertices to candle OHLC and shields against divergent higher-TF anchor spikes', () => {
    const candles = buildCandlesFromWaypoints([
      { idx: 0, price: 100 },
      { idx: 10, price: 120 },
      { idx: 20, price: 110 },
      { idx: 30, price: 145 },
      { idx: 40, price: 130 },
      { idx: 50, price: 160 }
    ]);

    // Out-of-bounds internal vertices that must be clamped inside [10, 40]
    const outOfBounds: WaveVertex[] = [
      { label: '0', candleIndex: 2, price: 102, timestamp: candles[2].timestamp, isConfirmed: true },
      { label: '1', candleIndex: 8, price: 116, timestamp: candles[8].timestamp, isConfirmed: true },
      { label: '2', candleIndex: 15, price: 115, timestamp: candles[15].timestamp, isConfirmed: true },
      { label: '3', candleIndex: 45, price: 145, timestamp: candles[45].timestamp, isConfirmed: true },
      { label: '4', candleIndex: 47, price: 151, timestamp: candles[47].timestamp, isConfirmed: true },
      { label: '5', candleIndex: 50, price: 160, timestamp: candles[50].timestamp, isConfirmed: false }
    ];

    const aligned = alignSubwaveToParentInterval(outOfBounds, 10, 40, candles);
    for (let i = 0; i < aligned.length; i++) {
      const v = aligned[i];
      const c = candles[v.candleIndex];
      expect(v.candleIndex).toBeGreaterThanOrEqual(10);
      expect(v.candleIndex).toBeLessThanOrEqual(40);
      if (i > 0) expect(v.candleIndex).toBeGreaterThan(aligned[i - 1].candleIndex);
      // Every moved vertex must hug its actual candlestick [low, high] instead of keeping stale detached prices
      if (v.candleIndex !== outOfBounds[i].candleIndex) {
        expect(v.price).toBeGreaterThanOrEqual(c.low - 1e-6);
        expect(v.price).toBeLessThanOrEqual(c.high + 1e-6);
      }
    }

    // Divergent parent anchor prices (e.g. live 1H candle differs from cached Weekly wick) must snap cleanly
    const safeAnchors = resolveCandleSafeAnchorPrices(candles, 10, 40, 'BULLISH', 50, 999);
    expect(safeAnchors.startPrice).toBe(candles[10].low);
    expect(safeAnchors.endPrice).toBe(candles[40].high);

    // Matching parent anchor prices within candle tolerance are preserved seamlessly
    const matchingAnchors = resolveCandleSafeAnchorPrices(
      candles,
      10,
      40,
      'BULLISH',
      candles[10].low,
      candles[40].high
    );
    expect(matchingAnchors.startPrice).toBe(candles[10].low);
    expect(matchingAnchors.endPrice).toBe(candles[40].high);
  });

  it('multi-level drill-down down to 1H and 15M on BTCUSDT keeps all subwaves Bahari-valid and candle-snapped', () => {
    const dailyCandles = generateRealisticCandles('BTCUSDT', '1D', 90);
    const dailyScenarios = RulesEngine.generateCandidateScenarios(dailyCandles, '1D', 'PRIMARY', 0, 'ROOT', 'BULLISH');
    const dailyPrimary = dailyScenarios[0];
    expect(dailyPrimary).toBeDefined();

    // Drill into Wave 1 (0 -> 1) down to 4H -> 1H -> 15M
    let parentStart = dailyPrimary.vertices[0];
    let parentEnd = dailyPrimary.vertices[1];

    for (const [tf, deg] of [
      ['4H', 'INTERMEDIATE'],
      ['1H', 'MINOR'],
      ['15M', 'MINUTE']
    ] as const) {
      const subCandles = generateRealisticCandles('BTCUSDT', tf, 120, {
        startTs: Math.min(parentStart.timestamp, parentEnd.timestamp),
        endTs: Math.max(parentStart.timestamp, parentEnd.timestamp)
      });
      const { startIdx, endIdx } = resolveWindowCandleBounds(
        subCandles,
        Math.min(parentStart.timestamp, parentEnd.timestamp),
        Math.max(parentStart.timestamp, parentEnd.timestamp)
      );
      const dir = parentEnd.price >= parentStart.price ? 'BULLISH' : 'BEARISH';
      const raw = RulesEngine.generateCandidateScenarios(
        subCandles,
        tf,
        deg,
        startIdx,
        'MOTIVE',
        dir,
        `node-${tf}`,
        'موج 0→1',
        endIdx
      );
      const alignedList = alignAndRevalidateSubwaveScenarios({
        rawScenarios: raw,
        startIdx,
        endIdx,
        candles: subCandles,
        role: 'MOTIVE',
        direction: dir,
        waveLabel: 'موج 0→1',
        parentStartPrice: parentStart.price,
        parentEndPrice: parentEnd.price
      });

      expect(alignedList.length).toBeGreaterThan(0);
      const top = alignedList[0];
      expect(top.isPrimary).toBe(true);
      const hardFails = top.rulesResults.filter(r => r.type === 'HARD' && !r.passed);
      expect(hardFails).toEqual([]);

      // All vertices strictly ordered and inside candle OHLC bounds
      for (let i = 0; i < top.vertices.length; i++) {
        const v = top.vertices[i];
        const c = subCandles[v.candleIndex];
        const barTol = Math.max(c.high - c.low, Math.abs(c.close) * 0.004) * 0.4;
        expect(v.price).toBeGreaterThanOrEqual(c.low - barTol);
        expect(v.price).toBeLessThanOrEqual(c.high + barTol);
        if (i > 0) expect(v.candleIndex).toBeGreaterThan(top.vertices[i - 1].candleIndex);
      }

      // Drill deeper into Wave 3 (2 -> 3) of this subwave
      parentStart = top.vertices[2];
      parentEnd = top.vertices[3];
    }
  });

  it('enforces Bahari C02/N4 floor for TSE_IRAN (1H & 15M strictly disallowed)', () => {
    expect(FractalEngine.getMaxDegreesForTimeframe('1H', 'TSE_IRAN')).toBe(0);
    expect(FractalEngine.getMaxDegreesForTimeframe('15M', 'TSE_IRAN')).toBe(0);
    expect(FractalEngine.getMaxDegreesForTimeframe('4H', 'TSE_IRAN')).toBeGreaterThan(0);

    const dataByTf: Record<string, Candle[]> = {
      '1W': generateRealisticCandles('TSE_SHAPNA', '1W', 68),
      '1D': generateRealisticCandles('TSE_SHAPNA', '1D', 90),
      '4H': generateRealisticCandles('TSE_SHAPNA', '4H', 80),
      '1H': generateRealisticCandles('TSE_SHAPNA', '1H', 75),
      '15M': generateRealisticCandles('TSE_SHAPNA', '15M', 70)
    };
    const report = FractalEngine.evaluateTimeframeBoundaries('TSE_IRAN', ['1W', '1D', '4H', '1H', '15M'], dataByTf);
    expect(report.evaluations['1H'].isEligibleForCounting).toBe(false);
    expect(report.evaluations['15M'].isEligibleForCounting).toBe(false);
    expect(report.recommendedTFs).not.toContain('1H');
    expect(report.recommendedTFs).not.toContain('15M');
  });
});

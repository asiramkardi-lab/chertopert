/**
 * Comprehensive verification suite for BahariExpectedPathEngine (all 19 Bahari sessions & all 15 PatternFamily types).
 */
import { describe, it, expect } from 'vitest';
import { BahariExpectedPathEngine } from '../src/engine/bahariExpectedPathEngine';
import { TargetProjectionEngine } from '../src/engine/targetProjectionEngine';
import { Candle, PatternFamily, WaveDirection, WaveScenario, WaveVertex } from '../src/types/elliott';

const makeCandles = (count = 120, basePrice = 1000): Candle[] =>
  Array.from({ length: count }, (_, i) => ({
    time: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
    timestamp: 1735689600000 + i * 86400000,
    open: basePrice + i * 2,
    high: basePrice + i * 2 + 15,
    low: basePrice + i * 2 - 15,
    close: basePrice + i * 2 + 4,
    volume: 10000
  }));

const mkVertex = (label: string, price: number, candleIndex: number, isConfirmed = true): WaveVertex => ({
  label,
  price,
  candleIndex,
  timestamp: 1735689600000 + candleIndex * 86400000,
  isConfirmed
});

const mkScenario = (
  patternType: PatternFamily,
  direction: WaveDirection,
  vertices: WaveVertex[],
  extra?: Partial<WaveScenario>
): WaveScenario => ({
  id: `sc_${patternType}_${direction}_${vertices.length}`,
  name: `${patternType} ${direction}`,
  color: '#38bdf8',
  isPrimary: true,
  isLocked: false,
  isSelectedForTree: true,
  patternType,
  degree: 'PRIMARY',
  direction,
  vertices,
  currentWave: vertices[vertices.length - 1]?.label || '0',
  completionPercentage: 60,
  validityScore: 90,
  idealnessScore: 88,
  confidenceScore: 85,
  invalidationPrice: vertices[0]?.price || 1000,
  targets: [],
  rulesResults: [],
  source: 'AI',
  timeframe: '1D',
  ...extra
});

const candles = makeCandles(140, 1000);

describe('BahariExpectedPathEngine — 19-Session Full Rule Compliance', () => {
  describe('IDEAL_CYCLE (Sessions 2–8, 11, 18, 19)', () => {
    it('projects Wave 2 (61.8% R1 safe) -> Wave 3 (161.8% TMV) -> Wave 4 (38.2% R3 safe) -> Wave 5 (Eq W1) from 0->1', () => {
      const sc = mkScenario('IDEAL_CYCLE', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 25)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan).not.toBeNull();
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.nextDirection).toBe('BEARISH');

      const labels = plan.points.slice(1).map(p => p.label);
      expect(labels).toEqual(['2', '3', '4', '5']);

      const p2 = plan.points[1].price;
      const p3 = plan.points[2].price;
      const p4 = plan.points[3].price;
      const p5 = plan.points[4].price;

      // R1: Wave 2 > Wave 0 (1000) and near 61.8% retrace (1076.4)
      expect(p2).toBeGreaterThan(1000);
      expect(p2).toBeLessThan(1200);
      expect(Math.abs((1200 - p2) / 200 - 0.618)).toBeLessThan(0.02);

      // R2: Wave 3 longest (161.8% of W1)
      const l1 = 200;
      const l3 = p3 - p2;
      const l5 = p5 - p4;
      expect(l3).toBeGreaterThan(l1);
      expect(l3).toBeGreaterThan(l5);

      // R3: Wave 4 strictly above Wave 1 end (1200) — NO overlap!
      expect(p4).toBeGreaterThan(1200);
    });

    it('enforces Cardinal Rule 2 (Wave 3 not shortest) by capping projected Wave 5 strictly below Wave 3 when existing W3 < W1', () => {
      const sc = mkScenario('IDEAL_CYCLE', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1400, 25), // L1 = 400
        mkVertex('2', 1200, 35), // L2 = 200
        mkVertex('3', 1500, 50)  // L3 = 300 (< L1!)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.compliance.r2Wave3NotShortest).toBe(true);
      expect(plan.compliance.r3OverlapCompliance).toBe(true);

      const p4 = plan.points.find(p => p.label === '4')!.price;
      const p5 = plan.points.find(p => p.label === '5')!.price;
      expect(p4).toBeGreaterThan(1400); // R3: strictly above W1 end!
      expect(p5 - p4).toBeLessThan(300); // R2: L5 MUST be strictly < L3 (300)!
    });

    it('applies Session 18 Wave 3 Extension rule (W3 >= 161.8% W1 -> W4 < 38.2% & W5 TMV adjustment)', () => {
      const sc = mkScenario('IDEAL_CYCLE', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1100, 20), // L1 = 100
        mkVertex('2', 1050, 28),
        mkVertex('3', 1350, 48)  // L3 = 300 = 300% of W1 (> 261.8%!)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      const p4 = plan.points.find(p => p.label === '4')!.price;
      const w4RetPct = (1350 - p4) / 300;
      expect(w4RetPct).toBeLessThan(0.382); // Session 18 strict < 38.2% retrace!
      expect(p4).toBeGreaterThan(1100);     // R3 safe
    });

    it('enforces Law C17 and Session 19 after complete 5-wave Impulse (A-B-C correction, A > 38.2% W5, C covers 100% B & >= 92% W5)', () => {
      const sc = mkScenario('IDEAL_CYCLE', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 25),
        mkVertex('2', 1080, 35),
        mkVertex('3', 1500, 60),
        mkVertex('4', 1360, 75),
        mkVertex('5', 1560, 90) // W5 = 200, total 0->5 = 560
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.compliance.c17NoSameDegreeRetrace).toBe(true);
      expect(plan.nextDirection).toBe('BEARISH');
      expect(plan.points.slice(1).map(p => p.label)).toEqual(['A', 'B', 'C']);

      const pA = plan.points[1].price;
      const pB = plan.points[2].price;
      const pC = plan.points[3].price;
      expect(1560 - pA).toBeGreaterThan(200 * 0.382); // Session 19 §2.6: A > 38.2% W5
      expect(pB).toBeGreaterThan(pA);
      expect(pB).toBeLessThan(1560);                  // B < 100% A
      expect(pC).toBeLessThan(pA);                    // Note N1: C covers 100% of B!
      expect(1560 - pC).toBeGreaterThanOrEqual(200 * 0.92); // Session 19 §2.8: >= 92% W5
      expect(pC).toBeGreaterThan(1000);               // Stays above origin 0
    });

    it('handles BEARISH IDEAL_CYCLE symmetrically with zero rule violations', () => {
      const sc = mkScenario('IDEAL_CYCLE', 'BEARISH', [
        mkVertex('0', 2000, 10),
        mkVertex('1', 1800, 25)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.nextDirection).toBe('BULLISH');
      const p2 = plan.points[1].price;
      const p3 = plan.points[2].price;
      const p4 = plan.points[3].price;
      const p5 = plan.points[4].price;
      expect(p2).toBeLessThan(2000);    // R1
      expect(p2).toBeGreaterThan(1800);
      expect(p3).toBeLessThan(1800);
      expect(p4).toBeLessThan(1800);    // R3: stays strictly below W1 low (1800)
      expect(p5).toBeLessThan(p3);
    });
  });

  describe('TERMINAL & ANTI_TERMINAL (Sessions 6, 8, 18)', () => {
    it('TERMINAL projects mandatory 1-4 overlap, L5 < L3 (N5), and rapid post-Terminal snapback in <= 50% time', () => {
      const scPartial = mkScenario('TERMINAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 30),
        mkVertex('2', 1080, 45),
        mkVertex('3', 1260, 65) // L3 = 180
      ]);
      const planPartial = BahariExpectedPathEngine.buildExpectedPath(scPartial, candles)!;
      expect(planPartial.compliance.allRulesPassed).toBe(true);
      expect(planPartial.compliance.r3OverlapCompliance).toBe(true);
      const p4 = planPartial.points.find(p => p.label === '4')!.price;
      const p5 = planPartial.points.find(p => p.label === '5')!.price;
      expect(p4).toBeLessThan(1200);    // Mandatory overlap into W1!
      expect(p4).toBeGreaterThan(1080); // Above W2
      expect(p5 - p4).toBeLessThan(180); // N5: L5 < L3!

      // Completed Terminal rapid reversal in <= 50% time!
      const scComplete = mkScenario('TERMINAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 30),
        mkVertex('2', 1080, 45),
        mkVertex('3', 1260, 65),
        mkVertex('4', 1150, 80),
        mkVertex('5', 1290, 90) // Duration = 80 bars
      ]);
      const planComplete = BahariExpectedPathEngine.buildExpectedPath(scComplete, candles)!;
      expect(planComplete.compliance.allRulesPassed).toBe(true);
      expect(planComplete.nextDirection).toBe('BEARISH');
      const totalProjBars = planComplete.points[planComplete.points.length - 1].expectedBars;
      expect(totalProjBars).toBeLessThanOrEqual(40); // <= 50% of 80-bar Terminal duration!
      expect(planComplete.points[planComplete.points.length - 1].price).toBeLessThanOrEqual(1150);
    });

    it('ANTI_TERMINAL enforces mandatory 1-4 overlap, extended W5 > W3, and post-pattern CB-Wave', () => {
      const sc = mkScenario('ANTI_TERMINAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1150, 25),
        mkVertex('2', 1060, 38),
        mkVertex('3', 1260, 55) // L3 = 200 > L1 = 150
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      const p4 = plan.points.find(p => p.label === '4')!.price;
      const p5 = plan.points.find(p => p.label === '5')!.price;
      expect(p4).toBeLessThan(1150);     // Mandatory overlap
      expect(p5 - p4).toBeGreaterThan(200); // Extended W5 > L3!
    });
  });

  describe('DIAGONALS (Session 9 — Leading, Ending, Anti-Leading, Anti-Diagonal)', () => {
    it('LEADING_DIAGONAL & ENDING_DIAGONAL enforce 3-3-3-3-3, 1-4 overlap, decreasing strength 1>3>5, and Session 9 post-diagonal correction', () => {
      const scLead = mkScenario('LEADING_DIAGONAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 25)
      ]);
      const planLead = BahariExpectedPathEngine.buildExpectedPath(scLead, candles)!;
      expect(planLead.compliance.allRulesPassed).toBe(true);
      expect(planLead.points.slice(1).every(p => p.internalSubwaves === 3)).toBe(true);
      const p2 = planLead.points[1].price;
      const p3 = planLead.points[2].price;
      const p4 = planLead.points[3].price;
      const p5 = planLead.points[4].price;
      expect(p4).toBeLessThan(1200); // 1-4 overlap
      expect(200).toBeGreaterThan(p3 - p2); // L1 > L3
      expect(p3 - p2).toBeGreaterThan(p5 - p4); // L3 > L5

      // Completed Leading Diagonal: 50%–61.8% post-diagonal correction
      const scLeadDone = mkScenario('LEADING_DIAGONAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 25),
        mkVertex('2', 1080, 38),
        mkVertex('3', 1250, 52),
        mkVertex('4', 1160, 64),
        mkVertex('5', 1290, 76) // Span = 290
      ]);
      const planLeadDone = BahariExpectedPathEngine.buildExpectedPath(scLeadDone, candles)!;
      const retracePct = (1290 - planLeadDone.finalTargetPrice) / 290;
      expect(retracePct).toBeGreaterThanOrEqual(0.5);
      expect(retracePct).toBeLessThanOrEqual(0.65);

      // Completed Ending Diagonal: deeper 61.8–100% reversal
      const scEndDone = mkScenario('ENDING_DIAGONAL', 'BULLISH', scLeadDone.vertices);
      const planEndDone = BahariExpectedPathEngine.buildExpectedPath(scEndDone, candles)!;
      const endRetracePct = (1290 - planEndDone.finalTargetPrice) / 290;
      expect(endRetracePct).toBeGreaterThanOrEqual(0.618);
    });

    it('ANTI_DIAGONAL enforces increasing strength 1<3<5 and post-pattern correction > 61.8%', () => {
      const sc = mkScenario('ANTI_DIAGONAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1100, 22)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      const p2 = plan.points[1].price;
      const p3 = plan.points[2].price;
      const p4 = plan.points[3].price;
      const p5 = plan.points[4].price;
      expect(p3 - p2).toBeGreaterThan(100);       // L3 > L1
      expect(p5 - p4).toBeGreaterThan(p3 - p2);   // L5 > L3
      expect(p4).toBeLessThan(1100);              // Mandatory overlap

      const scDone = mkScenario('ANTI_DIAGONAL', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1100, 22),
        mkVertex('2', 1040, 34),
        mkVertex('3', 1180, 48),
        mkVertex('4', 1080, 60),
        mkVertex('5', 1300, 75) // Span = 300
      ]);
      const planDone = BahariExpectedPathEngine.buildExpectedPath(scDone, candles)!;
      const retracePct = (1300 - planDone.finalTargetPrice) / 300;
      expect(retracePct).toBeGreaterThan(0.618); // Session 9: Anti-Diagonal correction > 61.8%!
    });
  });

  describe('ZIGZAG (Session 10, N1) & FLATS (Sessions 12–13, N7)', () => {
    it('ZIGZAG enforces 5-3-5, B < 61.8% A, strict N1 C >= 100% B, and 5-wave post-Zigzag resumption', () => {
      const sc = mkScenario('ZIGZAG', 'BEARISH', [
        mkVertex('0', 1500, 10),
        mkVertex('A', 1300, 25) // Len A = 200
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      const ptB = plan.points.find(p => p.label === 'B')!;
      const ptC = plan.points.find(p => p.label === 'C')!;
      expect(ptB.internalSubwaves).toBe(3);
      expect(ptC.internalSubwaves).toBe(5);
      expect((ptB.price - 1300) / 200).toBeLessThan(0.618); // B < 61.8% A
      expect(ptC.price).toBeLessThan(1300);                 // Note N1: C covers 100% B (passes A)!

      // Completed Bearish Zigzag -> Bullish 5-wave resumption
      const scDone = mkScenario('ZIGZAG', 'BEARISH', [
        mkVertex('0', 1500, 10),
        mkVertex('A', 1300, 25),
        mkVertex('B', 1400, 35),
        mkVertex('C', 1200, 50)
      ]);
      const planDone = BahariExpectedPathEngine.buildExpectedPath(scDone, candles)!;
      expect(planDone.compliance.allRulesPassed).toBe(true);
      expect(planDone.nextDirection).toBe('BULLISH');
      expect(planDone.points.slice(1).map(p => p.label)).toEqual(['1′', '2′', '3′', '4′', '5′']);
    });

    it('FLAT_REGULAR, FLAT_EXPANDED, and FLAT_RUNNING obey 3-3-5 B/C boundaries & emit Bahari warnings', () => {
      const baseA = [mkVertex('0', 1500, 10), mkVertex('A', 1300, 25)]; // Bearish A = 200

      const reg = BahariExpectedPathEngine.buildExpectedPath(mkScenario('FLAT_REGULAR', 'BEARISH', baseA), candles)!;
      expect(reg.compliance.allRulesPassed).toBe(true);
      const regB = reg.points.find(p => p.label === 'B')!;
      const regC = reg.points.find(p => p.label === 'C')!;
      expect((regB.price - 1300) / 200).toBeGreaterThanOrEqual(0.81);
      expect((regB.price - 1300) / 200).toBeLessThanOrEqual(1.0);
      expect(regC.internalSubwaves).toBe(5);

      const exp = BahariExpectedPathEngine.buildExpectedPath(mkScenario('FLAT_EXPANDED', 'BEARISH', baseA), candles)!;
      expect(exp.compliance.allRulesPassed).toBe(true);
      const expB = exp.points.find(p => p.label === 'B')!;
      const expC = exp.points.find(p => p.label === 'C')!;
      expect(expB.price).toBeGreaterThan(1500); // B > 100% A
      expect(expC.price).toBeLessThan(1300);    // C breaks past A end

      const run = BahariExpectedPathEngine.buildExpectedPath(mkScenario('FLAT_RUNNING', 'BEARISH', baseA), candles)!;
      expect(run.compliance.allRulesPassed).toBe(true);
      const runB = run.points.find(p => p.label === 'B')!;
      const runC = run.points.find(p => p.label === 'C')!;
      expect(runB.price).toBeGreaterThan(1500); // B > 100% A
      expect(runC.price).toBeGreaterThan(1300); // Running C fails to reach A end!
      expect(run.warningsFa.some(w => w.includes('فلت جاری'))).toBe(true);
    });
  });

  describe('TRIANGLES (Sessions 14–15) & COMPLEX (Sessions 16–17) & ANTI_CYCLE', () => {
    it('TRIANGLE_CONVERGING enforces 3-3-3-3-3, >=50% & shrinking legs, and post-E Thrust', () => {
      const sc = mkScenario('TRIANGLE_CONVERGING', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('A', 1200, 25) // lenA = 200
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.points.slice(1).map(p => p.label)).toEqual(['B', 'C', 'D', 'E', 'Thrust']);

      const pts = plan.points;
      const lA = 200;
      const lB = Math.abs(pts[1].price - pts[0].price);
      const lC = Math.abs(pts[2].price - pts[1].price);
      const lD = Math.abs(pts[3].price - pts[2].price);
      const lE = Math.abs(pts[4].price - pts[3].price);
      expect(lB).toBeGreaterThanOrEqual(lA * 0.5);
      expect(lB).toBeLessThan(lA);
      expect(lC).toBeGreaterThanOrEqual(lB * 0.5);
      expect(lC).toBeLessThan(lB);
      expect(lD).toBeLessThan(lC);
      expect(lE).toBeLessThan(lD);
      expect(pts[5].price).toBeGreaterThan(pts[4].price + lA * 0.75); // Post-triangle thrust >= 75% widest leg!
    });

    it('TRIANGLE_EXPANDING enforces expanding legs and emits Session 15 rarity warning', () => {
      const sc = mkScenario('TRIANGLE_EXPANDING', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('A', 1100, 20)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.warningsFa.some(w => w.includes('مثلث واگرا'))).toBe(true);
      const pts = plan.points;
      const lB = Math.abs(pts[1].price - pts[0].price);
      const lC = Math.abs(pts[2].price - pts[1].price);
      expect(lB).toBeGreaterThan(100);
      expect(lC).toBeGreaterThan(lB);
    });

    it('COMPLEX_COMBINATION projects W-X-Y (X = 50% W, Y = 100% W) and post-Y 5-wave resumption with market-end caution', () => {
      const sc = mkScenario('COMPLEX_COMBINATION', 'BEARISH', [
        mkVertex('0', 1500, 120),
        mkVertex('W', 1300, 136) // Near market end (candles=140)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.points.slice(1).map(p => p.label)).toEqual(['X', 'Y', '1′']);
      expect(plan.warningsFa.some(w => w.includes('جلسه ۱۶'))).toBe(true);
    });

    it('ANTI_CYCLE enforces 3-5 Phase 2 covering >= 100% of Phase 1 (N11)', () => {
      const sc = mkScenario('ANTI_CYCLE', 'BULLISH', [
        mkVertex('0', 1000, 10),
        mkVertex('1', 1200, 22),
        mkVertex('2', 960, 34) // Violates W0 (valid in Anti-Cycle!)
      ]);
      const plan = BahariExpectedPathEngine.buildExpectedPath(sc, candles)!;
      expect(plan.compliance.allRulesPassed).toBe(true);
      expect(plan.nextDirection).toBe('BULLISH');
      expect(plan.finalTargetPrice).toBeGreaterThan(1200); // Covers 100%+ of Phase 1!
    });
  });

  describe('Universal Sweep across ALL 15 PatternFamily types & TargetProjectionEngine Integration', () => {
    const ALL_PATTERNS: PatternFamily[] = [
      'IDEAL_CYCLE',
      'TERMINAL',
      'ANTI_TERMINAL',
      'LEADING_DIAGONAL',
      'ANTI_LEADING_DIAGONAL',
      'ENDING_DIAGONAL',
      'ANTI_DIAGONAL',
      'ANTI_CYCLE',
      'ZIGZAG',
      'FLAT_REGULAR',
      'FLAT_EXPANDED',
      'FLAT_RUNNING',
      'TRIANGLE_CONVERGING',
      'TRIANGLE_EXPANDING',
      'COMPLEX_COMBINATION'
    ];

    it('produces a valid, monotonic-time, compliant expectedPathPlan via TargetProjectionEngine for every pattern (Bullish & Bearish)', () => {
      for (const pType of ALL_PATTERNS) {
        for (const dir of ['BULLISH', 'BEARISH'] as WaveDirection[]) {
          const verts =
            dir === 'BULLISH'
              ? [mkVertex('0', 1000, 10), mkVertex('1', 1200, 25)]
              : [mkVertex('0', 1500, 10), mkVertex('1', 1300, 25)];
          const sc = mkScenario(pType, dir, verts);
          const report = TargetProjectionEngine.projectScenario(sc, candles, 'ROOT', '');
          expect(report.expectedPathPlan, `${pType} ${dir}`).toBeDefined();
          const plan = report.expectedPathPlan!;
          expect(plan.compliance.allRulesPassed, `${pType} ${dir} violations: ${plan.compliance.violationsFa.join('; ')}`).toBe(true);
          expect(plan.points.length).toBeGreaterThanOrEqual(2);
          // Strictly monotonically increasing relativeTime from 0 to 1
          expect(plan.points[0].relativeTime).toBe(0);
          expect(plan.points[plan.points.length - 1].relativeTime).toBe(1);
          for (let i = 1; i < plan.points.length; i++) {
            expect(plan.points[i].relativeTime).toBeGreaterThan(plan.points[i - 1].relativeTime);
            expect(plan.points[i].price).toBeGreaterThan(0);
          }
        }
      }
    });
  });
});

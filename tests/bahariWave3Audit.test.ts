import { describe, expect, it } from 'vitest';
import { RulesEngine, inspectWave3ShortestRule } from '../src/engine/rulesEngine';
import type { WaveVertex } from '../src/types/elliott';

function makeImpulseVertices(prices: [number, number, number, number, number, number]): WaveVertex[] {
  return prices.map((price, idx) => ({
    label: String(idx),
    price,
    timestamp: 1_700_000_000_000 + idx * 86_400_000 * 5,
    candleIndex: idx * 5,
    isConfirmed: true
  }));
}

describe('Bahari Rule Audit: Wave 3 Not-Shortest Inspector & Anti-Terminal Guard', () => {
  it('classifies W3 longest (score 100), middle (score 94), and equal boundary within 0.1% (score 88)', () => {
    const longest = inspectWave3ShortestRule({ len1: 100, len3: 180, len5: 120, direction: 'BULLISH' });
    expect(longest.passed).toBe(true);
    expect(longest.status).toBe('LONGEST_VALID');
    expect(longest.score).toBe(100);
    expect(longest.isWave3Longest).toBe(true);

    const middle = inspectWave3ShortestRule({ len1: 100, len3: 140, len5: 180, direction: 'BULLISH' });
    expect(middle.passed).toBe(true);
    expect(middle.status).toBe('MIDDLE_VALID');
    expect(middle.score).toBe(94);
    expect(middle.isWave3Longest).toBe(false);

    const equal = inspectWave3ShortestRule({ len1: 100, len3: 99.95, len5: 100, direction: 'BULLISH' });
    expect(equal.passed).toBe(true);
    expect(equal.status).toBe('EQUAL_BOUNDARY_VALID');
    expect(equal.score).toBe(88);
    expect(equal.isEqualBoundary).toBe(true);
  });

  it('detects W3 shortest violation with exact shortfall % and minimum required price target', () => {
    const verts = makeImpulseVertices([100, 200, 150, 210, 180, 270]); // W1=100, W3=60, W5=90
    const res = inspectWave3ShortestRule({ vertices: verts, direction: 'BULLISH' });
    expect(res.passed).toBe(false);
    expect(res.status).toBe('VIOLATION_SHORTEST');
    expect(res.score).toBe(0);
    expect(res.minRequiredWave3Length).toBe(90);
    expect(res.minRequiredWave3EndPrice).toBe(240);
    expect(res.shortfallPct).toBeCloseTo(33.33, 1);
    expect(res.remediationsFa.length).toBeGreaterThanOrEqual(2);
  });

  it('never suggests morphing to ANTI_TERMINAL to bypass a Wave 3 shortest violation', () => {
    const verts = makeImpulseVertices([100, 200, 150, 210, 160, 280]); // W1=100, W3=60, W5=120
    const candles = Array.from({ length: 30 }, (_, i) => ({
      timestamp: 1_700_000_000_000 + i * 86_400_000,
      open: 150,
      high: 290,
      low: 95,
      close: 180,
      volume: 1000
    }));
    const fixes = RulesEngine.generateFixSuggestions('IDEAL_CYCLE', verts, 'BULLISH', candles, 'ROOT', '');
    expect(fixes.some(f => f.targetPattern === 'ANTI_TERMINAL')).toBe(false);
    expect(fixes.some(f => f.id === 'fix_r2_recount_required')).toBe(true);
  });
});

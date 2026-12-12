/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Automated tests for alternative scenario validation, 15-pattern hypothesis ranking,
 * wave-counting point alignment/adaptation, and free-workspace subwave clamping.
 */

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Candle, PatternFamily, WaveScenario, WaveVertex } from '../src/types/elliott';
import { RulesEngine } from '../src/engine/rulesEngine';
import {
  adaptVerticesForPatternTransition,
  getPatternLabelShort
} from '../src/engine/patternDrawingTools';
import { alignSubwaveToParentInterval } from '../src/engine/fractalSyncEngine';
import { AllPatternsEvaluationMatrix } from '../src/components/AllPatternsEvaluationMatrix';
import { UnifiedPatternDetectionSummary } from '../src/components/UnifiedPatternDetectionSummary';

function makeCandles(count = 120, basePrice = 100): Candle[] {
  const startTs = Date.UTC(2025, 0, 1);
  return Array.from({ length: count }, (_, idx) => {
    const wave = Math.sin(idx * 0.18) * 12 + idx * 1.4;
    const open = basePrice + wave;
    const close = open + (idx % 2 === 0 ? 3.5 : -2.2);
    const high = Math.max(open, close) + 4;
    const low = Math.min(open, close) - 4;
    return {
      timestamp: startTs + idx * 86_400_000,
      open,
      high,
      low,
      close,
      volume: 1000 + idx * 15
    };
  });
}

function makeVertices(
  candles: Candle[],
  points: Array<{ idx: number; price: number; label: string }>
): WaveVertex[] {
  return points.map(p => ({
    id: `v-${p.label}-${p.idx}`,
    label: p.label,
    candleIndex: p.idx,
    timestamp: candles[Math.max(0, Math.min(candles.length - 1, p.idx))].timestamp,
    price: p.price
  }));
}

function makeScenario(
  candles: Candle[],
  patternType: PatternFamily,
  vertices: WaveVertex[],
  direction: 'BULLISH' | 'BEARISH' = 'BULLISH',
  isLocked = false
): WaveScenario {
  const summary = RulesEngine.validateStructure(
    patternType,
    vertices,
    direction,
    'ROOT',
    '',
    candles
  );
  return RulesEngine.withScenarioValidationMetadata(
    {
      id: `sc-${patternType}-${direction}`,
      name: `سناریوی ${getPatternLabelShort(patternType)}`,
      color: '#06b6d4',
      timeframe: '1D',
      patternType,
      direction,
      vertices,
      validityScore: summary.validityScore,
      idealnessScore: summary.idealnessScore,
      confidenceScore: summary.confidenceScore,
      invalidationPrice: summary.invalidationPrice,
      targets: summary.targets,
      rulesResults: summary.rules,
      isLocked,
      source: 'USER_EDITED'
    },
    summary,
    candles
  );
}

describe('Alternative Scenario Validation (15-Pattern Matrix)', () => {
  const candles = makeCandles(120, 100);

  it('evaluates all 15 pattern hypotheses with consistent rule counts and active flag', () => {
    const idealVerts = makeVertices(candles, [
      { idx: 5, price: 100, label: '0' },
      { idx: 20, price: 150, label: '1' },
      { idx: 35, price: 120, label: '2' },
      { idx: 60, price: 220, label: '3' },
      { idx: 78, price: 185, label: '4' },
      { idx: 100, price: 260, label: '5' }
    ]);

    const evals = RulesEngine.evaluateAllPatterns(
      idealVerts,
      'BULLISH',
      'ROOT',
      '',
      candles,
      'IDEAL_CYCLE'
    );

    expect(evals.length).toBe(15);
    const activeEntries = evals.filter(e => e.isCurrent);
    expect(activeEntries.length).toBe(1);
    expect(activeEntries[0].patternType).toBe('IDEAL_CYCLE');

    for (const ev of evals) {
      expect(ev.passedRuleCount).toBeLessThanOrEqual(ev.totalRuleCount);
      expect(ev.hardPassCount).toBeLessThanOrEqual(ev.hardTotalCount);
      expect(ev.validityScore).toBeGreaterThanOrEqual(0);
      expect(ev.validityScore).toBeLessThanOrEqual(100);
      expect(ev.shortLabelFa.length).toBeGreaterThan(0);
    }

    const bestFit = evals.find(e => e.isBestFit);
    expect(bestFit).toBeDefined();
    expect(bestFit!.status).not.toBe('INVALID');
  });

  it('flags IDEAL_CYCLE wave-4 overlap and surfaces valid alternative patterns', () => {
    const overlappingVerts = makeVertices(candles, [
      { idx: 5, price: 100, label: '0' },
      { idx: 20, price: 160, label: '1' },
      { idx: 35, price: 125, label: '2' },
      { idx: 60, price: 215, label: '3' },
      { idx: 78, price: 145, label: '4' }, // overlaps wave 1 peak (160)
      { idx: 100, price: 250, label: '5' }
    ]);

    const evals = RulesEngine.evaluateAllPatterns(
      overlappingVerts,
      'BULLISH',
      'ROOT',
      '',
      candles,
      'IDEAL_CYCLE'
    );

    const idealEval = evals.find(e => e.patternType === 'IDEAL_CYCLE');
    expect(idealEval).toBeDefined();
    expect(idealEval!.status).toBe('INVALID');

    const validAlternatives = evals.filter(e => !e.isCurrent && e.status !== 'INVALID');
    expect(validAlternatives.length).toBeGreaterThan(0);
    expect(
      validAlternatives.some(
        a =>
          a.patternType === 'TERMINAL' ||
          a.patternType === 'LEADING_DIAGONAL' ||
          a.patternType === 'ENDING_DIAGONAL' ||
          a.patternType === 'ANTI_TERMINAL'
      )
    ).toBe(true);
  });

  it('evaluates BEARISH wave scenarios accurately across all 15 patterns', () => {
    const bearVerts = makeVertices(candles, [
      { idx: 5, price: 260, label: '0' },
      { idx: 22, price: 200, label: '1' },
      { idx: 38, price: 235, label: '2' },
      { idx: 62, price: 130, label: '3' },
      { idx: 80, price: 170, label: '4' },
      { idx: 102, price: 90, label: '5' }
    ]);

    const evals = RulesEngine.evaluateAllPatterns(
      bearVerts,
      'BEARISH',
      'ROOT',
      '',
      candles,
      'IDEAL_CYCLE'
    );

    expect(evals.length).toBe(15);
    const idealBear = evals.find(e => e.patternType === 'IDEAL_CYCLE');
    expect(idealBear).toBeDefined();
    expect(idealBear!.status).not.toBe('INVALID');
  });
});

describe('Wave-Counting Point Adaptation & Alignment (Free Workspace)', () => {
  const candles = makeCandles(120, 100);

  it('preserves prices, timestamps, and chronological order across pattern family transitions', () => {
    const impulseVerts = makeVertices(candles, [
      { idx: 5, price: 100, label: '0' },
      { idx: 20, price: 150, label: '1' },
      { idx: 35, price: 120, label: '2' },
      { idx: 60, price: 210, label: '3' },
      { idx: 78, price: 175, label: '4' },
      { idx: 100, price: 245, label: '5' }
    ]);

    const transitions: PatternFamily[] = [
      'TERMINAL',
      'ZIGZAG',
      'FLAT_REGULAR',
      'FLAT_EXPANDED',
      'TRIANGLE_CONVERGING',
      'COMPLEX_COMBINATION',
      'IDEAL_CYCLE'
    ];

    let currentPattern: PatternFamily = 'IDEAL_CYCLE';
    let currentVerts = impulseVerts;

    for (const nextPattern of transitions) {
      const adapted = adaptVerticesForPatternTransition(
        currentVerts,
        currentPattern,
        nextPattern,
        nextPattern === 'TRIANGLE_CONVERGING' ? 'CORRECTIVE' : 'ROOT'
      );

      expect(adapted.length).toBe(impulseVerts.length);
      for (let i = 0; i < adapted.length; i++) {
        expect(adapted[i].candleIndex).toBe(impulseVerts[i].candleIndex);
        expect(adapted[i].price).toBe(impulseVerts[i].price);
        expect(adapted[i].timestamp).toBe(impulseVerts[i].timestamp);
        if (i > 0) {
          expect(adapted[i].candleIndex).toBeGreaterThan(adapted[i - 1].candleIndex);
        }
      }

      currentPattern = nextPattern;
      currentVerts = adapted;
    }
  });

  it('sorts unsorted vertices chronologically and safely handles empty input', () => {
    expect(adaptVerticesForPatternTransition([], 'IDEAL_CYCLE', 'ZIGZAG', 'ROOT')).toEqual([]);

    const unsorted = makeVertices(candles, [
      { idx: 60, price: 200, label: '3' },
      { idx: 5, price: 100, label: '0' },
      { idx: 35, price: 120, label: '2' },
      { idx: 20, price: 155, label: '1' }
    ]);

    const adapted = adaptVerticesForPatternTransition(unsorted, 'IDEAL_CYCLE', 'ZIGZAG', 'ROOT');
    expect(adapted.map(v => v.candleIndex)).toEqual([5, 20, 35, 60]);
    expect(adapted[0].label).toBe('0');
    expect(adapted[1].label.toUpperCase()).toContain('A');
    expect(adapted[2].label.toUpperCase()).toContain('B');
    expect(adapted[3].label.toUpperCase()).toContain('C');
  });

  it('clamps free-workspace subwave vertices strictly inside parent candle interval and anchors endpoints', () => {
    const outOfBounds = makeVertices(candles, [
      { idx: 2, price: 105, label: '0' },
      { idx: 18, price: 145, label: '1' },
      { idx: 32, price: 122, label: '2' },
      { idx: 55, price: 195, label: '3' },
      { idx: 70, price: 168, label: '4' },
      { idx: 115, price: 230, label: '5' }
    ]);

    const startIdx = 15;
    const endIdx = 90;
    const aligned = alignSubwaveToParentInterval(
      outOfBounds,
      startIdx,
      endIdx,
      candles,
      110,
      225
    );

    expect(aligned.length).toBe(outOfBounds.length);
    for (let i = 0; i < aligned.length; i++) {
      expect(aligned[i].candleIndex).toBeGreaterThanOrEqual(startIdx);
      expect(aligned[i].candleIndex).toBeLessThanOrEqual(endIdx);
      if (i > 0) {
        expect(aligned[i].candleIndex).toBeGreaterThanOrEqual(aligned[i - 1].candleIndex);
      }
    }
    expect(aligned[0].price).toBe(110);
    expect(aligned[aligned.length - 1].price).toBe(225);
  });

  it('validates converting an overlapping impulse into a valid alternative pattern resolves hard failures', () => {
    const overlappingVerts = makeVertices(candles, [
      { idx: 5, price: 100, label: '0' },
      { idx: 20, price: 160, label: '1' },
      { idx: 35, price: 125, label: '2' },
      { idx: 60, price: 215, label: '3' },
      { idx: 78, price: 145, label: '4' },
      { idx: 100, price: 250, label: '5' }
    ]);

    const beforeScenario = makeScenario(candles, 'IDEAL_CYCLE', overlappingVerts, 'BULLISH');
    const beforeHardFails = beforeScenario.rulesResults.filter(
      r => r.type === 'HARD' && !r.passed
    ).length;
    expect(beforeHardFails).toBeGreaterThan(0);

    const evals = RulesEngine.evaluateAllPatterns(
      overlappingVerts,
      'BULLISH',
      'ROOT',
      '',
      candles,
      'IDEAL_CYCLE'
    );
    const bestAlternative = evals
      .filter(e => !e.isCurrent && e.status !== 'INVALID')
      .sort((a, b) => b.validityScore - a.validityScore)[0];

    expect(bestAlternative).toBeDefined();

    const convertedVerts = adaptVerticesForPatternTransition(
      overlappingVerts,
      'IDEAL_CYCLE',
      bestAlternative.patternType,
      'ROOT'
    );
    const afterScenario = makeScenario(candles, bestAlternative.patternType, convertedVerts, 'BULLISH');
    const afterHardFails = afterScenario.rulesResults.filter(
      r => r.type === 'HARD' && !r.passed
    ).length;

    const afterSummary = RulesEngine.validateStructure(
      bestAlternative.patternType,
      convertedVerts,
      'BULLISH',
      'ROOT',
      '',
      candles
    );
    expect(afterHardFails).toBeLessThan(beforeHardFails);
    expect(afterScenario.validityScore).toBeGreaterThanOrEqual(beforeScenario.validityScore);
    expect(afterScenario.rulesResults.length).toBeGreaterThan(0);
    expect(afterSummary.unifiedDetection).toBeDefined();
  });
});

describe('Audit Panel UI Rendering for Alternative Patterns & Full Details', () => {
  const candles = makeCandles(120, 100);
  const verts = makeVertices(candles, [
    { idx: 5, price: 100, label: '0' },
    { idx: 20, price: 155, label: '1' },
    { idx: 35, price: 125, label: '2' },
    { idx: 60, price: 210, label: '3' },
    { idx: 78, price: 175, label: '4' },
    { idx: 100, price: 245, label: '5' }
  ]);

  it('renders AllPatternsEvaluationMatrix with lock tooltips and apply buttons cleanly', () => {
    const evals = RulesEngine.evaluateAllPatterns(verts, 'BULLISH', 'ROOT', '', candles, 'IDEAL_CYCLE');
    const unlockedHtml = renderToStaticMarkup(
      React.createElement(AllPatternsEvaluationMatrix, {
        evaluations: evals,
        currentPattern: 'IDEAL_CYCLE',
        isLocked: false,
        onApplyPattern: () => {}
      })
    );
    expect(unlockedHtml).toContain('اعمال');
    expect(unlockedHtml).toContain('الگوی فعال');

    const lockedHtml = renderToStaticMarkup(
      React.createElement(AllPatternsEvaluationMatrix, {
        evaluations: evals,
        currentPattern: 'IDEAL_CYCLE',
        isLocked: true,
        onApplyPattern: () => {}
      })
    );
    expect(lockedHtml).toContain('ابتدا قفل سناریو را باز کنید');
  });

  it('renders UnifiedPatternDetectionSummary with expanded full details directly beneath header', () => {
    const summary = RulesEngine.validateStructure('IDEAL_CYCLE', verts, 'BULLISH', 'ROOT', '', candles);
    expect(summary.unifiedDetection).toBeDefined();

    const html = renderToStaticMarkup(
      React.createElement(UnifiedPatternDetectionSummary, {
        report: summary.unifiedDetection!,
        variant: 'full',
        onApplyPattern: () => {}
      })
    );

    expect(html).toContain('unified-detection-full-details');
    expect(html).toContain('جزئیات کامل ساختار');
    expect(html.indexOf('unified-detection-full-details')).toBeLessThan(
      html.indexOf('corrective-wave-inspection')
    );
  });
});

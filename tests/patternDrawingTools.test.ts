import { describe, it, expect } from 'vitest';
import {
  TRADINGVIEW_PATTERN_TOOLS,
  SCRATCH_SCENARIO_TEMPLATES,
  isPatternDrawingTool,
  isElliottPatternTool,
  getPatternToolMeta,
  getScratchTemplateForPattern,
  computePatternRatioAnnotations,
  computeActiveLegCursorFeedback,
  convertDrawingToScenarioVertices
} from '../src/engine/patternDrawingTools';
import { Candle } from '../src/types/elliott';
import { DrawingPoint } from '../src/engine/chartToolsEngine';

describe('TradingView Pattern & Elliott Drawing Tools', () => {
  it('registers all 6 Patterns and all 5 Elliott Wave tools with exact TradingView names and point counts', () => {
    expect(TRADINGVIEW_PATTERN_TOOLS).toHaveLength(11);

    const patterns = TRADINGVIEW_PATTERN_TOOLS.filter(t => t.group === 'PATTERNS');
    const elliott = TRADINGVIEW_PATTERN_TOOLS.filter(t => t.group === 'ELLIOTT');

    expect(patterns.map(p => p.id)).toEqual([
      'XABCD',
      'CYPHER',
      'HEAD_AND_SHOULDERS',
      'ABCD',
      'TRIANGLE_PATTERN',
      'THREE_DRIVES'
    ]);
    expect(elliott.map(e => e.id)).toEqual([
      'ELLIOTT_IMPULSE',
      'ELLIOTT_CORRECTION',
      'ELLIOTT_TRIANGLE',
      'ELLIOTT_DOUBLE_COMBO',
      'ELLIOTT_TRIPLE_COMBO'
    ]);

    expect(getPatternToolMeta('XABCD')?.pointCount).toBe(5);
    expect(getPatternToolMeta('CYPHER')?.pointCount).toBe(5);
    expect(getPatternToolMeta('HEAD_AND_SHOULDERS')?.pointCount).toBe(7);
    expect(getPatternToolMeta('ABCD')?.pointCount).toBe(4);
    expect(getPatternToolMeta('TRIANGLE_PATTERN')?.pointCount).toBe(4);
    expect(getPatternToolMeta('THREE_DRIVES')?.pointCount).toBe(6);

    expect(getPatternToolMeta('ELLIOTT_IMPULSE')?.pointCount).toBe(6);
    expect(getPatternToolMeta('ELLIOTT_CORRECTION')?.pointCount).toBe(4);
    expect(getPatternToolMeta('ELLIOTT_TRIANGLE')?.pointCount).toBe(6);
    expect(getPatternToolMeta('ELLIOTT_DOUBLE_COMBO')?.pointCount).toBe(4);
    expect(getPatternToolMeta('ELLIOTT_TRIPLE_COMBO')?.pointCount).toBe(6);

    expect(isPatternDrawingTool('XABCD')).toBe(true);
    expect(isPatternDrawingTool('TRENDLINE')).toBe(false);
    expect(isElliottPatternTool('ELLIOTT_IMPULSE')).toBe(true);
    expect(isElliottPatternTool('HEAD_AND_SHOULDERS')).toBe(false);
  });

  it('computes accurate Fibonacci harmonic ratios for XABCD and Cypher patterns', () => {
    const xabcdPts: DrawingPoint[] = [
      { candleIndex: 0, price: 100, timestamp: 1000 },
      { candleIndex: 10, price: 200, timestamp: 2000 }, // XA = +100
      { candleIndex: 20, price: 138.2, timestamp: 3000 }, // AB = -61.8 -> 0.618 XA
      { candleIndex: 30, price: 186.6, timestamp: 4000 }, // BC = +48.4
      { candleIndex: 40, price: 121.4, timestamp: 5000 } // D near 0.786 XA
    ];

    const xabcdAnn = computePatternRatioAnnotations(xabcdPts, 'XABCD');
    expect(xabcdAnn.find(a => a.id === 'xb')?.ratioValue).toBeCloseTo(0.618, 3);
    expect(xabcdAnn.find(a => a.id === 'xd')?.ratioValue).toBeCloseTo(0.786, 3);

    const cypherPts: DrawingPoint[] = [
      { candleIndex: 0, price: 100, timestamp: 1000 },
      { candleIndex: 10, price: 200, timestamp: 2000 }, // XA = +100
      { candleIndex: 20, price: 150, timestamp: 3000 }, // AB = 0.50 XA
      { candleIndex: 30, price: 227.2, timestamp: 4000 }, // C = 1.272 XA above X
      { candleIndex: 40, price: 127.2, timestamp: 5000 } // CD = -100, XC = +127.2 -> CD/XC = 0.786
    ];
    const cypherAnn = computePatternRatioAnnotations(cypherPts, 'CYPHER');
    expect(cypherAnn.find(a => a.id === 'ac')?.ratioText).toContain('C/XA 1.27');
    expect(cypherAnn.find(a => a.id === 'xd')?.ratioValue).toBeCloseTo(0.786, 3);
    expect(cypherAnn.find(a => a.id === 'xd')?.ratioText).toContain('CD/XC 0.786');
  });

  it('computes ABCD, Three Drives, and Elliott Impulse ratio annotations', () => {
    const abcdPts: DrawingPoint[] = [
      { candleIndex: 0, price: 100, timestamp: 1 },
      { candleIndex: 10, price: 150, timestamp: 2 }, // AB = 50
      { candleIndex: 18, price: 120, timestamp: 3 }, // BC = -30 -> 0.60 AB
      { candleIndex: 28, price: 170, timestamp: 4 } // CD = +50 -> 1.667 BC, 100% AB
    ];
    const abcdAnn = computePatternRatioAnnotations(abcdPts, 'ABCD');
    expect(abcdAnn.find(a => a.id === 'ac')?.ratioValue).toBeCloseTo(0.6, 2);
    expect(abcdAnn.find(a => a.id === 'bd')?.ratioText).toContain('100% AB');

    const drivesPts: DrawingPoint[] = [
      { candleIndex: 0, price: 100, timestamp: 1 },
      { candleIndex: 5, price: 140, timestamp: 2 },
      { candleIndex: 8, price: 115, timestamp: 3 },
      { candleIndex: 14, price: 155, timestamp: 4 },
      { candleIndex: 18, price: 130, timestamp: 5 },
      { candleIndex: 25, price: 170, timestamp: 6 }
    ];
    const drivesAnn = computePatternRatioAnnotations(drivesPts, 'THREE_DRIVES');
    expect(drivesAnn).toHaveLength(4);
    expect(drivesAnn[1].ratioValue).toBeCloseTo(1.6, 2);

    const impulsePts: DrawingPoint[] = [
      { candleIndex: 0, price: 100, timestamp: 1 },
      { candleIndex: 8, price: 150, timestamp: 2 }, // W1 = 50
      { candleIndex: 14, price: 125, timestamp: 3 }, // W2 = 50%
      { candleIndex: 28, price: 230, timestamp: 4 }, // W3 = 105 = 2.1x W1
      { candleIndex: 35, price: 190, timestamp: 5 },
      { candleIndex: 45, price: 250, timestamp: 6 }
    ];
    const impAnn = computePatternRatioAnnotations(impulsePts, 'ELLIOTT_IMPULSE');
    expect(impAnn.find(a => a.id === 'w2')?.ratioText).toBe('50.0%');
    expect(impAnn.find(a => a.id === 'w3')?.ratioText).toBe('2.10x W1');
  });

  it('provides live cursor feedback and scratch templates + converts Elliott drawings to chronological WaveVertex[]', () => {
    expect(SCRATCH_SCENARIO_TEMPLATES.map(t => t.id)).toContain('ELLIOTT_TRIPLE_COMBO');
    expect(getScratchTemplateForPattern('ZIGZAG')).toBe('ELLIOTT_CORRECTION');
    expect(getScratchTemplateForPattern('TRIANGLE_CONVERGING')).toBe('ELLIOTT_TRIANGLE');
    expect(getScratchTemplateForPattern('COMPLEX_COMBINATION', ['0', 'W', 'X', 'Y', 'XX', 'Z'])).toBe(
      'ELLIOTT_TRIPLE_COMBO'
    );

    const fb = computeActiveLegCursorFeedback(
      [
        { candleIndex: 10, price: 100, timestamp: 10 },
        { candleIndex: 20, price: 150, timestamp: 20 }
      ],
      { candleIndex: 28, price: 125, timestamp: 28 }
    );
    expect(fb.barsDelta).toBe(8);
    expect(fb.fibVsPrevStr).toBe('50.0%');
    expect(fb.pctChangeStr).toBe('-16.67%');

    const candles: Candle[] = Array.from({ length: 30 }, (_, i) => ({
      timestamp: 1000 + i * 60000,
      open: 100 + i,
      high: 105 + i,
      low: 95 + i,
      close: 102 + i,
      volume: 1000
    }));

    const verts = convertDrawingToScenarioVertices(
      [
        { candleIndex: 25, price: 130, timestamp: 2600 },
        { candleIndex: 2, price: 100, timestamp: 1120 },
        { candleIndex: 12, price: 118, timestamp: 1720 }
      ],
      ['0', '1', '2'],
      candles
    );
    expect(verts.map(v => v.candleIndex)).toEqual([2, 12, 25]);
    expect(verts.every(v => v.isConfirmed)).toBe(true);
  });
});

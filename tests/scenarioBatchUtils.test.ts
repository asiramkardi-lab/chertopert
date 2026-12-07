import { describe, it, expect } from 'vitest';
import { WaveScenario } from '../src/types/elliott';
import {
  auditScenariosForInvalidity,
  deleteScenariosByIds,
  getCategoryFilterLabelFa,
  mergeRegeneratedCategoryScenarios
} from '../src/engine/scenarioBatchUtils';

function makeScenario(overrides: Partial<WaveScenario> & { id: string }): WaveScenario {
  return {
    name: overrides.id,
    color: '#38bdf8',
    isPrimary: false,
    isLocked: false,
    isSelectedForTree: true,
    patternType: 'IDEAL_CYCLE',
    degree: 'PRIMARY',
    direction: 'BULLISH',
    vertices: [
      { label: '0', price: 100, timestamp: 1000, candleIndex: 0, isConfirmed: true },
      { label: '1', price: 120, timestamp: 2000, candleIndex: 5, isConfirmed: true },
      { label: '2', price: 110, timestamp: 3000, candleIndex: 10, isConfirmed: true }
    ],
    currentWave: 'Wave 2',
    completionPercentage: 50,
    validityScore: 90,
    idealnessScore: 85,
    confidenceScore: 80,
    invalidationPrice: 100,
    targets: [],
    rulesResults: [],
    source: 'AI',
    timeframe: '1D',
    ...overrides
  };
}

describe('scenarioBatchUtils', () => {
  it('returns clear Persian labels for every category filter', () => {
    expect(getCategoryFilterLabelFa('ALL')).toBe('همه');
    expect(getCategoryFilterLabelFa('MOTIVE')).toBe('اصلی');
    expect(getCategoryFilterLabelFa('CORRECTIVE')).toBe('اصلاحی');
    expect(getCategoryFilterLabelFa('SEQUENTIAL')).toBe('توالی');
  });

  it('deletes only the selected category scenario IDs and supports emptying cleanly', () => {
    const motive = makeScenario({ id: 'm1', patternType: 'IDEAL_CYCLE' });
    const corrective1 = makeScenario({ id: 'c1', patternType: 'ZIGZAG' });
    const corrective2 = makeScenario({ id: 'c2', patternType: 'FLAT_REGULAR' });

    const afterDeleteCorrectives = deleteScenariosByIds(
      [motive, corrective1, corrective2],
      ['c1', 'c2']
    );
    expect(afterDeleteCorrectives.map(s => s.id)).toEqual(['m1']);

    const afterDeleteAll = deleteScenariosByIds(afterDeleteCorrectives, ['m1']);
    expect(afterDeleteAll).toEqual([]);
  });

  it('regenerates only the active category while keeping other categories, pinned, and manual scenarios', () => {
    const existingMotiveAI = makeScenario({ id: 'm_ai', patternType: 'IDEAL_CYCLE', source: 'AI' });
    const existingCorrectivePinned = makeScenario({
      id: 'c_pin',
      patternType: 'ZIGZAG',
      source: 'AI',
      isPinned: true
    });
    const existingCorrectiveAI = makeScenario({
      id: 'c_ai_old',
      patternType: 'FLAT_REGULAR',
      source: 'AI',
      isPinned: false
    });
    const existingSequentialManual = makeScenario({
      id: 'seq_manual',
      patternType: 'IDEAL_CYCLE',
      source: 'MANUAL_DRAW',
      metadata: { sequenceKind: 'TWO_PHASE_A_ONLY' }
    });

    const freshCandidates = [
      makeScenario({ id: 'm_ai', patternType: 'TERMINAL', source: 'AI' }),
      makeScenario({
        id: 'c_pin', // collides with existing pinned ID -> must be uniquely suffixed
        patternType: 'TRIANGLE_CONVERGING',
        source: 'AI'
      }),
      makeScenario({
        id: 'c_ai_new',
        patternType: 'FLAT_EXPANDED',
        source: 'AI'
      })
    ];

    const res = mergeRegeneratedCategoryScenarios({
      existingScenarios: [
        existingMotiveAI,
        existingCorrectivePinned,
        existingCorrectiveAI,
        existingSequentialManual
      ],
      freshCandidates,
      category: 'CORRECTIVE',
      uniqueSeed: 42
    });

    const ids = res.scenarios.map(s => s.id);
    // Pinned corrective kept first
    expect(ids[0]).toBe('c_pin');
    // Unpinned corrective replaced by fresh corrective candidates (with non-colliding ID)
    expect(ids).not.toContain('c_ai_old');
    expect(ids).toContain('c_pin__regen_42_1');
    expect(ids).toContain('c_ai_new');
    // Other categories (MOTIVE + SEQUENTIAL) preserved untouched
    expect(ids).toContain('m_ai');
    expect(ids).toContain('seq_manual');
    // Motive candidate was NOT added because category === 'CORRECTIVE'
    expect(res.scenarios.filter(s => s.patternType === 'TERMINAL')).toHaveLength(0);
  });

  it('regenerates ALL categories while preserving pinned & manual scenarios and deduplicating identical footprints', () => {
    const pinnedSameFootprint = makeScenario({
      id: 'pin_1',
      patternType: 'IDEAL_CYCLE',
      isPinned: true
    });
    const manualScenario = makeScenario({
      id: 'man_1',
      patternType: 'ZIGZAG',
      source: 'MANUAL_DRAW',
      vertices: [{ label: '0', price: 90, timestamp: 500, candleIndex: 1, isConfirmed: true }]
    });

    const freshCandidates = [
      makeScenario({ id: 'fresh_dup', patternType: 'IDEAL_CYCLE' }), // exact same vertices/pattern as pin_1
      makeScenario({ id: 'fresh_new', patternType: 'FLAT_REGULAR' })
    ];

    const res = mergeRegeneratedCategoryScenarios({
      existingScenarios: [pinnedSameFootprint, manualScenario],
      freshCandidates,
      category: 'ALL',
      uniqueSeed: 7
    });

    expect(res.scenarios.map(s => s.id)).toEqual(['pin_1', 'man_1', 'fresh_new']);
    expect(res.addedCount).toBe(1);
  });

  it('audits invalid scenarios per category using Elliott RulesEngine checks', () => {
    const validMotive = makeScenario({
      id: 'valid_motive',
      patternType: 'IMPULSIVE',
      vertices: [
        { label: '0', price: 100, timestamp: 1000, candleIndex: 0, isConfirmed: true },
        { label: '1', price: 120, timestamp: 2000, candleIndex: 5, isConfirmed: true },
        { label: '2', price: 110, timestamp: 3000, candleIndex: 10, isConfirmed: true },
        { label: '3', price: 150, timestamp: 4000, candleIndex: 18, isConfirmed: true },
        { label: '4', price: 135, timestamp: 5000, candleIndex: 24, isConfirmed: true },
        { label: '5', price: 165, timestamp: 6000, candleIndex: 30, isConfirmed: true }
      ]
    });

    // Wave 2 retraces below Wave 0 -> hard rule violation
    const invalidMotive = makeScenario({
      id: 'invalid_motive_w2',
      patternType: 'IMPULSIVE',
      vertices: [
        { label: '0', price: 100, timestamp: 1000, candleIndex: 0, isConfirmed: true },
        { label: '1', price: 120, timestamp: 2000, candleIndex: 5, isConfirmed: true },
        { label: '2', price: 90, timestamp: 3000, candleIndex: 10, isConfirmed: true }
      ]
    });

    // Running flat explicitly excluded
    const excludedFlat = makeScenario({
      id: 'invalid_running_flat',
      patternType: 'FLAT_RUNNING',
      vertices: [
        { label: '0', price: 150, timestamp: 1000, candleIndex: 0, isConfirmed: true },
        { label: 'A', price: 120, timestamp: 2000, candleIndex: 5, isConfirmed: true },
        { label: 'B', price: 160, timestamp: 3000, candleIndex: 10, isConfirmed: true },
        { label: 'C', price: 145, timestamp: 4000, candleIndex: 15, isConfirmed: true }
      ]
    });

    const report = auditScenariosForInvalidity([validMotive, invalidMotive, excludedFlat]);
    expect(report.countsByCategory.ALL).toEqual({ total: 3, valid: 1, invalid: 2 });
    expect(report.countsByCategory.MOTIVE).toEqual({ total: 2, valid: 1, invalid: 1 });
    expect(report.countsByCategory.CORRECTIVE).toEqual({ total: 1, valid: 0, invalid: 1 });
    expect(report.invalidIdsByCategory.ALL).toEqual(['invalid_motive_w2', 'invalid_running_flat']);
    expect(report.invalidIdsByCategory.MOTIVE).toEqual(['invalid_motive_w2']);
    expect(report.invalidIdsByCategory.CORRECTIVE).toEqual(['invalid_running_flat']);
    expect(report.invalidItems.every(item => item.primaryReasonFa.length > 0)).toBe(true);
  });

  it('replaces ONLY targeted invalid IDs in a category while keeping valid unpinned scenarios intact', () => {
    const validMotive = makeScenario({ id: 'm_valid', patternType: 'IMPULSIVE', isPinned: false });
    const invalidMotive = makeScenario({ id: 'm_invalid', patternType: 'TERMINAL', isPinned: false });
    const invalidCorrective = makeScenario({ id: 'c_invalid', patternType: 'FLAT_RUNNING', isPinned: false });

    const freshCandidates = [
      makeScenario({
        id: 'm_fresh_valid',
        patternType: 'IMPULSIVE',
        vertices: [{ label: '0', price: 200, timestamp: 1000, candleIndex: 1, isConfirmed: true }],
        rulesResults: [{ ruleId: 'W2_RETRACE', name: 'W2', nameFa: 'اصلاح موج ۲', type: 'HARD', passed: true, score: 100, conceptId: 'C01', messageFa: 'ok' }]
      }),
      makeScenario({
        id: 'm_fresh_broken',
        patternType: 'IMPULSIVE',
        rulesResults: [{ ruleId: 'W2_RETRACE', name: 'W2', nameFa: 'اصلاح موج ۲', type: 'HARD', passed: false, score: 0, conceptId: 'C01', messageFa: 'bad' }]
      }),
      makeScenario({
        id: 'c_fresh_valid',
        patternType: 'ZIGZAG',
        rulesResults: []
      })
    ];

    const res = mergeRegeneratedCategoryScenarios({
      existingScenarios: [validMotive, invalidMotive, invalidCorrective],
      freshCandidates,
      category: 'MOTIVE',
      replaceOnlyIds: ['m_invalid'],
      preferValidCandidates: true,
      uniqueSeed: 99
    });

    const ids = res.scenarios.map(s => s.id);
    expect(ids).toContain('m_valid'); // valid unpinned motive preserved!
    expect(ids).not.toContain('m_invalid'); // targeted invalid motive removed!
    expect(ids).toContain('m_fresh_valid'); // fresh valid motive added!
    expect(ids).not.toContain('m_fresh_broken'); // broken fresh candidate skipped!
    expect(ids).toContain('c_invalid'); // other category untouched!
  });
});


import { describe, expect, it } from 'vitest';
import { matchTreeHighlightToSubwave } from '../src/engine/fractalTreeBuilder';
import type { TreeHoverHighlight } from '../src/types/elliott';

describe('Fractal Tree Hover/Selection Exact Matching', () => {
  const sub1 = { id: 'sub1', parentScenarioId: 'root', parentLegIndex: 0 };
  const sub3 = { id: 'sub3', parentScenarioId: 'root', parentLegIndex: 2 };

  it('hovering subwave 1 of Wave 3 highlights ONLY leg 0 of sub3 and NEVER Wave 1 subwave', () => {
    const hl: TreeHoverHighlight = {
      kind: 'LEG',
      nodeId: 'sub3__leg0',
      scenarioId: 'sub3',
      parentScenarioId: 'sub3',
      legIndex: 0,
      timeframe: '4H',
      label: '(1)',
      color: '#34d399',
      startTimestamp: 100,
      endTimestamp: 200
    };

    expect(matchTreeHighlightToSubwave(hl, sub1)).toEqual({
      isSubMatched: false,
      matchedSubLegIndex: null
    });
    expect(matchTreeHighlightToSubwave(hl, sub3)).toEqual({
      isSubMatched: true,
      matchedSubLegIndex: 0
    });
  });

  it('hovering root Wave 3 highlights sub3 as a whole and never sub1', () => {
    const hl: TreeHoverHighlight = {
      kind: 'LEG',
      nodeId: 'root__leg2',
      scenarioId: 'root',
      parentScenarioId: 'root',
      legIndex: 2,
      timeframe: '1D',
      label: '3',
      color: '#34d399',
      startTimestamp: 100,
      endTimestamp: 500
    };

    expect(matchTreeHighlightToSubwave(hl, sub1)).toEqual({
      isSubMatched: false,
      matchedSubLegIndex: null
    });
    expect(matchTreeHighlightToSubwave(hl, sub3)).toEqual({
      isSubMatched: true,
      matchedSubLegIndex: null
    });
  });

  it('hovering a drilled SCENARIO node highlights only that owning subwave', () => {
    const hl: TreeHoverHighlight = {
      kind: 'SCENARIO',
      nodeId: 'node_sub3',
      scenarioId: 'sub3',
      parentScenarioId: 'root',
      legIndex: 2,
      timeframe: '4H',
      label: 'زیرساختار موج ۳',
      color: '#22d3ee',
      startTimestamp: 100,
      endTimestamp: 500
    };

    expect(matchTreeHighlightToSubwave(hl, sub1)).toEqual({
      isSubMatched: false,
      matchedSubLegIndex: null
    });
    expect(matchTreeHighlightToSubwave(hl, sub3)).toEqual({
      isSubMatched: true,
      matchedSubLegIndex: null
    });
  });
});

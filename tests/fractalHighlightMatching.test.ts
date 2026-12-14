import { describe, expect, it } from 'vitest';
import {
  matchTreeHighlightToSubwave,
  resolveChartHighlightedLegIndex
} from '../src/engine/fractalTreeBuilder';
import type { TreeHoverHighlight } from '../src/types/elliott';

describe('Fractal Tree Hover/Selection Exact Matching & Scoped Isolation', () => {
  const sub1 = { id: 'sub1', parentScenarioId: 'root', parentLegIndex: 0 };
  const sub3 = { id: 'sub3', parentScenarioId: 'root', parentLegIndex: 2 };

  it('hovering subwave 1 of Wave 3 highlights ONLY leg 0 of sub3 and NEVER Wave 1 subwave or root Wave 1', () => {
    const hl: TreeHoverHighlight = {
      kind: 'LEG',
      nodeId: 'tree_ROOT__root__leg2__4H__sub3__leg0',
      ownerNodeId: 'tree_ROOT__root__leg2__4H__sub3',
      parentNodeId: 'tree_ROOT__root__leg2__4H__sub3',
      depth: 1,
      scenarioId: 'sub3',
      parentScenarioId: 'root',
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
    // Even if a stale legIndex=0 was passed from anywhere, active root scenario must NOT highlight Wave 1!
    expect(resolveChartHighlightedLegIndex(0, hl, 'root')).toBeNull();
    // When zoomed/drilled directly into sub3, leg 0 IS active on chart:
    expect(resolveChartHighlightedLegIndex(0, hl, 'sub3')).toBe(0);
  });

  it('hovering blueprint leaf 1 inside Wave 3 targets ONLY leg 0 of sub3 and clears root Wave 1 & Wave 3 leg highlight', () => {
    const hl: TreeHoverHighlight = {
      kind: 'BLUEPRINT',
      nodeId: 'tree_root__root__leg2__bp_0',
      ownerNodeId: 'tree_root__root',
      parentNodeId: 'tree_root__root__leg2',
      depth: 1,
      scenarioId: 'root',
      legIndex: 2,
      subWaveIndex: 0,
      timeframe: '4H',
      label: 'ریزموج (1) از موج 2→3',
      color: '#2dd4bf',
      startTimestamp: 100,
      endTimestamp: 140
    };

    expect(matchTreeHighlightToSubwave(hl, sub1)).toEqual({
      isSubMatched: false,
      matchedSubLegIndex: null
    });
    expect(matchTreeHighlightToSubwave(hl, sub3)).toEqual({
      isSubMatched: true,
      matchedSubLegIndex: 0
    });
    expect(resolveChartHighlightedLegIndex(2, hl, 'root')).toBeNull();
    expect(resolveChartHighlightedLegIndex(0, hl, 'root')).toBeNull();
  });

  it('hovering root Wave 3 highlights sub3 as a whole, allows root Wave 3 on chart, and never touches sub1', () => {
    const hl: TreeHoverHighlight = {
      kind: 'LEG',
      nodeId: 'tree_root__root__leg2',
      ownerNodeId: 'tree_root__root',
      parentNodeId: 'tree_root__root',
      depth: 0,
      scenarioId: 'root',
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
    expect(resolveChartHighlightedLegIndex(2, hl, 'root')).toBe(2);
  });

  it('hovering a drilled SCENARIO node highlights only that owning subwave and clears root chart leg highlights', () => {
    const hl: TreeHoverHighlight = {
      kind: 'SCENARIO',
      nodeId: 'tree_ROOT__root__leg2__4H__sub3',
      ownerNodeId: 'tree_ROOT__root__leg2__4H__sub3',
      depth: 1,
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
    expect(resolveChartHighlightedLegIndex(2, hl, 'root')).toBeNull();
  });
});

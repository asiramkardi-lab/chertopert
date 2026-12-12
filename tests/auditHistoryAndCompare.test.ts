/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Automated tests for localStorage auto-save audit report history & side-by-side comparison.
 */

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildAuditSnapshot,
  clearAuditSnapshots,
  compareAuditSnapshots,
  deleteAuditSnapshot,
  loadAuditSnapshots,
  saveAuditSnapshot
} from '../src/engine/auditReportHistory';
import { RulesEngine } from '../src/engine/rulesEngine';
import { Candle, WaveVertex } from '../src/types/elliott';
import { AuditHistoryComparePanel } from '../src/components/AuditHistoryComparePanel';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    }
  };
}

function makeCandles(count = 100): Candle[] {
  const baseTs = Date.UTC(2025, 0, 1);
  return Array.from({ length: count }, (_, i) => {
    const base = 100 + i * 1.2 + Math.sin(i * 0.2) * 8;
    return {
      timestamp: baseTs + i * 86_400_000,
      open: base,
      high: base + 5,
      low: base - 4,
      close: base + 2,
      volume: 1500
    };
  });
}

function makeVerts(candles: Candle[], pts: Array<[number, number, string]>): WaveVertex[] {
  return pts.map(([idx, price, label]) => ({
    id: `v-${label}-${idx}`,
    label,
    candleIndex: idx,
    timestamp: candles[idx].timestamp,
    price
  }));
}

describe('Audit Report LocalStorage History & Comparison', () => {
  const candles = makeCandles(110);

  it('auto-saves, deduplicates identical fingerprints, deletes, and clears snapshots', () => {
    const storage = createMemoryStorage();
    const validVerts = makeVerts(candles, [
      [5, 100, '0'],
      [20, 150, '1'],
      [35, 120, '2'],
      [60, 220, '3'],
      [78, 185, '4'],
      [100, 260, '5']
    ]);
    const summary = RulesEngine.validateStructure('IDEAL_CYCLE', validVerts, 'BULLISH', 'ROOT', '', candles);

    const snap1 = buildAuditSnapshot({
      scenarioId: 'sc-1',
      scenarioName: 'سناریوی اصلی',
      scenarioColor: '#06b6d4',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      timeframe: '1D',
      summary,
      savedAtIso: '2026-12-12T05:00:00.000Z'
    });

    const snap1Duplicate = buildAuditSnapshot({
      scenarioId: 'sc-1',
      scenarioName: 'سناریوی اصلی (بروز)',
      scenarioColor: '#06b6d4',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      timeframe: '1D',
      summary,
      savedAtIso: '2026-12-12T05:05:00.000Z'
    });

    saveAuditSnapshot(snap1, storage);
    expect(loadAuditSnapshots(storage)).toHaveLength(1);

    // Same fingerprint should deduplicate instead of adding a duplicate row
    saveAuditSnapshot(snap1Duplicate, storage);
    const afterDup = loadAuditSnapshots(storage);
    expect(afterDup).toHaveLength(1);
    expect(afterDup[0].scenarioName).toBe('سناریوی اصلی (بروز)');

    const snap2 = buildAuditSnapshot({
      scenarioId: 'sc-2',
      scenarioName: 'سناریوی جایگزین',
      scenarioColor: '#8b5cf6',
      patternType: 'TERMINAL',
      direction: 'BULLISH',
      timeframe: '4H',
      summary
    });
    saveAuditSnapshot(snap2, storage);
    expect(loadAuditSnapshots(storage)).toHaveLength(2);

    const afterDelete = deleteAuditSnapshot(snap2.id, storage);
    expect(afterDelete).toHaveLength(1);

    clearAuditSnapshots(storage);
    expect(loadAuditSnapshots(storage)).toHaveLength(0);
  });

  it('compares two different scenarios accurately and picks the stronger audit result', () => {
    const cleanVerts = makeVerts(candles, [
      [5, 100, '0'],
      [20, 150, '1'],
      [35, 120, '2'],
      [60, 220, '3'],
      [78, 185, '4'],
      [100, 260, '5']
    ]);
    const brokenVerts = makeVerts(candles, [
      [5, 100, '0'],
      [20, 160, '1'],
      [35, 125, '2'],
      [60, 215, '3'],
      [78, 145, '4'], // overlaps wave 1
      [100, 250, '5']
    ]);

    const cleanSummary = RulesEngine.validateStructure('IDEAL_CYCLE', cleanVerts, 'BULLISH', 'ROOT', '', candles);
    const brokenSummary = RulesEngine.validateStructure('IDEAL_CYCLE', brokenVerts, 'BULLISH', 'ROOT', '', candles);

    const snapClean = buildAuditSnapshot({
      scenarioId: 'sc-clean',
      scenarioName: 'سناریوی سالم',
      scenarioColor: '#10b981',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      timeframe: '1D',
      summary: cleanSummary
    });
    const snapBroken = buildAuditSnapshot({
      scenarioId: 'sc-broken',
      scenarioName: 'سناریوی دارای تداخل',
      scenarioColor: '#ef4444',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      timeframe: '1D',
      summary: brokenSummary
    });

    const result = compareAuditSnapshots(snapBroken, snapClean);
    expect(result.betterSnapshotId).toBe(snapClean.id);
    expect(result.hardFailsDelta).toBeLessThan(0);
    expect(result.validityDelta).toBeGreaterThan(0);
    expect(result.ruleDiffs.some(r => r.isDifferent)).toBe(true);
  });

  it('renders AuditHistoryComparePanel cleanly with live and saved snapshots', () => {
    const verts = makeVerts(candles, [
      [5, 100, '0'],
      [20, 150, '1'],
      [35, 120, '2'],
      [60, 220, '3'],
      [78, 185, '4'],
      [100, 260, '5']
    ]);
    const summary = RulesEngine.validateStructure('IDEAL_CYCLE', verts, 'BULLISH', 'ROOT', '', candles);
    const snapA = buildAuditSnapshot({
      scenarioId: 'sc-a',
      scenarioName: 'سناریو الف',
      scenarioColor: '#06b6d4',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      timeframe: '1D',
      summary
    });
    const snapB = buildAuditSnapshot({
      scenarioId: 'sc-b',
      scenarioName: 'سناریو ب',
      scenarioColor: '#8b5cf6',
      patternType: 'TERMINAL',
      direction: 'BULLISH',
      timeframe: '4H',
      summary
    });

    const html = renderToStaticMarkup(
      React.createElement(AuditHistoryComparePanel, {
        snapshots: [snapA, snapB],
        liveSnapshots: [snapA, snapB],
        activeScenarioId: 'sc-a',
        onDeleteSnapshot: () => {},
        onClearHistory: () => {}
      })
    );

    expect(html).toContain('audit-history-compare-panel');
    expect(html).toContain('audit-comparative-table');
    expect(html).toContain('جدول مقایسه تطبیقی اعتبار و پیشرفت');
    expect(html).toContain('تاریخچه و مقایسه وضعیت سناریوی جاری');
    expect(html).toContain('سناریو الف');
    expect(html).toContain('سناریو ب');
  });
});

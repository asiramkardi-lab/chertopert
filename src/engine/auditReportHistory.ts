/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Local-storage persistence & comparison engine for Elliott Wave Audit Report Snapshots.
 */

import { PatternFamily, WaveDirection } from '../types/elliott';
import { ValidationSummary } from './rulesEngine';

type AuditRuleType = ValidationSummary['rules'][number]['type'];

export const AUDIT_HISTORY_STORAGE_KEY = 'fei_audit_report_history_v1';
const MAX_AUDIT_SNAPSHOTS = 40;

export interface AuditRuleSummaryItem {
  ruleId: string;
  nameFa: string;
  type: AuditRuleType;
  passed: boolean;
  score: number;
  messageFa: string;
}

export interface AuditReportSnapshot {
  id: string;
  scenarioId: string;
  scenarioName: string;
  scenarioColor: string;
  patternType: PatternFamily;
  direction: WaveDirection;
  timeframe: string;
  validityScore: number;
  idealnessScore: number;
  confidenceScore: number;
  hardFailsCount: number;
  warningsCount: number;
  passedRulesCount: number;
  totalRulesCount: number;
  invalidationPrice: number | null;
  savedAtIso: string;
  fingerprint: string;
  rules: AuditRuleSummaryItem[];
}

export interface AuditRuleDiffRow {
  ruleId: string;
  nameFa: string;
  type: AuditRuleType;
  statusA: 'PASS' | 'FAIL' | 'MISSING';
  statusB: 'PASS' | 'FAIL' | 'MISSING';
  scoreA: number | null;
  scoreB: number | null;
  isDifferent: boolean;
}

export interface AuditComparisonResult {
  snapshotA: AuditReportSnapshot;
  snapshotB: AuditReportSnapshot;
  validityDelta: number; // B - A
  idealnessDelta: number; // B - A
  confidenceDelta: number; // B - A
  hardFailsDelta: number; // B - A (negative is better)
  warningsDelta: number; // B - A (negative is better)
  passedRulesDelta: number; // B - A
  betterSnapshotId: string | null; // null if tied
  ruleDiffs: AuditRuleDiffRow[];
}

export function buildAuditSnapshot(params: {
  scenarioId: string;
  scenarioName: string;
  scenarioColor: string;
  patternType: PatternFamily;
  direction: WaveDirection;
  timeframe: string;
  summary: ValidationSummary;
  savedAtIso?: string;
}): AuditReportSnapshot {
  const {
    scenarioId,
    scenarioName,
    scenarioColor,
    patternType,
    direction,
    timeframe,
    summary
  } = params;

  const hardFailsCount = summary.rules.filter(r => r.type === 'HARD' && !r.passed).length;
  const warningsCount = summary.rules.filter(r => r.type !== 'HARD' && !r.passed).length;
  const passedRulesCount = summary.rules.filter(r => r.passed).length;
  const totalRulesCount = summary.rules.length;
  const rules: AuditRuleSummaryItem[] = summary.rules.map(r => ({
    ruleId: r.ruleId,
    nameFa: r.nameFa,
    type: r.type,
    passed: r.passed,
    score: r.score,
    messageFa: r.messageFa
  }));

  const invPrice =
    typeof summary.invalidationPrice === 'number' && Number.isFinite(summary.invalidationPrice)
      ? summary.invalidationPrice
      : null;

  const fingerprint = [
    scenarioId,
    patternType,
    direction,
    timeframe,
    summary.validityScore,
    summary.idealnessScore,
    summary.confidenceScore,
    hardFailsCount,
    warningsCount,
    passedRulesCount,
    invPrice ?? 'null'
  ].join('|');

  const nowIso = params.savedAtIso || new Date().toISOString();
  const id = `audit-${scenarioId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    scenarioId,
    scenarioName,
    scenarioColor,
    patternType,
    direction,
    timeframe,
    validityScore: summary.validityScore,
    idealnessScore: summary.idealnessScore,
    confidenceScore: summary.confidenceScore,
    hardFailsCount,
    warningsCount,
    passedRulesCount,
    totalRulesCount,
    invalidationPrice: invPrice,
    savedAtIso: nowIso,
    fingerprint,
    rules
  };
}

function getSafeStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadAuditSnapshots(storage?: Storage): AuditReportSnapshot[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(AUDIT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AuditReportSnapshot =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.scenarioId === 'string' &&
        typeof item.validityScore === 'number' &&
        Array.isArray(item.rules)
    );
  } catch {
    return [];
  }
}

export function saveAuditSnapshot(
  snapshot: AuditReportSnapshot,
  storage?: Storage
): AuditReportSnapshot[] {
  const store = getSafeStorage(storage);
  const existing = loadAuditSnapshots(storage);

  // Deduplicate if the latest snapshot for this scenario has the exact same fingerprint
  const sameIndex = existing.findIndex(
    item => item.scenarioId === snapshot.scenarioId && item.fingerprint === snapshot.fingerprint
  );

  let next: AuditReportSnapshot[];
  if (sameIndex !== -1) {
    const updated: AuditReportSnapshot = {
      ...existing[sameIndex],
      scenarioName: snapshot.scenarioName,
      scenarioColor: snapshot.scenarioColor,
      savedAtIso: snapshot.savedAtIso
    };
    next = [updated, ...existing.filter((_, idx) => idx !== sameIndex)];
  } else {
    next = [snapshot, ...existing];
  }

  next = next.slice(0, MAX_AUDIT_SNAPSHOTS);

  if (store) {
    try {
      store.setItem(AUDIT_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota exceeded errors safely
    }
  }

  return next;
}

export function deleteAuditSnapshot(snapshotId: string, storage?: Storage): AuditReportSnapshot[] {
  const store = getSafeStorage(storage);
  const next = loadAuditSnapshots(storage).filter(item => item.id !== snapshotId);
  if (store) {
    try {
      store.setItem(AUDIT_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function clearAuditSnapshots(storage?: Storage): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.removeItem(AUDIT_HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function compareAuditSnapshots(
  snapshotA: AuditReportSnapshot,
  snapshotB: AuditReportSnapshot
): AuditComparisonResult {
  const rulesAMap = new Map<string, AuditRuleSummaryItem>();
  const rulesBMap = new Map<string, AuditRuleSummaryItem>();
  const orderedIds: string[] = [];

  for (const r of snapshotA.rules) {
    rulesAMap.set(r.ruleId, r);
    if (!orderedIds.includes(r.ruleId)) orderedIds.push(r.ruleId);
  }
  for (const r of snapshotB.rules) {
    rulesBMap.set(r.ruleId, r);
    if (!orderedIds.includes(r.ruleId)) orderedIds.push(r.ruleId);
  }

  const ruleDiffs: AuditRuleDiffRow[] = orderedIds.map(ruleId => {
    const a = rulesAMap.get(ruleId);
    const b = rulesBMap.get(ruleId);
    const statusA: AuditRuleDiffRow['statusA'] = a ? (a.passed ? 'PASS' : 'FAIL') : 'MISSING';
    const statusB: AuditRuleDiffRow['statusB'] = b ? (b.passed ? 'PASS' : 'FAIL') : 'MISSING';
    const scoreA = a ? a.score : null;
    const scoreB = b ? b.score : null;
    return {
      ruleId,
      nameFa: a?.nameFa || b?.nameFa || ruleId,
      type: a?.type || b?.type || 'STRUCTURE',
      statusA,
      statusB,
      scoreA,
      scoreB,
      isDifferent: statusA !== statusB || scoreA !== scoreB
    };
  });

  // Sort: differences first, then HARD rules first
  ruleDiffs.sort((x, y) => {
    if (x.isDifferent !== y.isDifferent) return x.isDifferent ? -1 : 1;
    if (x.type === 'HARD' && y.type !== 'HARD') return -1;
    if (y.type === 'HARD' && x.type !== 'HARD') return 1;
    return 0;
  });

  let betterSnapshotId: string | null = null;
  if (snapshotA.hardFailsCount !== snapshotB.hardFailsCount) {
    betterSnapshotId =
      snapshotA.hardFailsCount < snapshotB.hardFailsCount ? snapshotA.id : snapshotB.id;
  } else if (snapshotA.validityScore !== snapshotB.validityScore) {
    betterSnapshotId =
      snapshotA.validityScore > snapshotB.validityScore ? snapshotA.id : snapshotB.id;
  } else if (snapshotA.confidenceScore !== snapshotB.confidenceScore) {
    betterSnapshotId =
      snapshotA.confidenceScore > snapshotB.confidenceScore ? snapshotA.id : snapshotB.id;
  }

  return {
    snapshotA,
    snapshotB,
    validityDelta: snapshotB.validityScore - snapshotA.validityScore,
    idealnessDelta: snapshotB.idealnessScore - snapshotA.idealnessScore,
    confidenceDelta: snapshotB.confidenceScore - snapshotA.confidenceScore,
    hardFailsDelta: snapshotB.hardFailsCount - snapshotA.hardFailsCount,
    warningsDelta: snapshotB.warningsCount - snapshotA.warningsCount,
    passedRulesDelta: snapshotB.passedRulesCount - snapshotA.passedRulesCount,
    betterSnapshotId,
    ruleDiffs
  };
}

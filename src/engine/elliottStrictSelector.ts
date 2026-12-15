/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Strict 19-Session Advanced Elliott Wave Scenario Auditor, Ranker & Pruner.
 * Shared by both the Multi-Timeframe Forecaster (server) and the Bi-Directional AI <-> Wizard Engine (client)
 * so both workspaces always enforce the exact same 19-session rules, current-price coverage, and anti-stub discipline.
 */

import type { Candle, WaveScenario } from '../types/elliott';
import { SmartRuleAlertEngine } from './smartRuleAlertEngine';
import type { PrunedScenarioRecord } from '../types/aiForecast';

export interface StrictScenarioAuditItem {
  scenario: WaveScenario;
  hardPassed: boolean;
  failedHardRuleNames: string[];
  criticalSmartAlerts: number;
  coverageRatio: number; // 0..1 fraction of candle span reached by final vertex
  isStub: boolean;
  compositeScore: number;
  shouldPrune: boolean;
  pruneReasonFa: string;
}

export interface StrictAuditAndPruneResult {
  kept: WaveScenario[];
  pruned: PrunedScenarioRecord[];
  primaryAudit: StrictScenarioAuditItem | null;
}

function computeCoverageRatio(sc: WaveScenario, candles: Candle[]): number {
  if (!candles.length || sc.vertices.length === 0) return 0;
  const maxIdx = Math.max(1, candles.length - 1);
  const lastV = sc.vertices[sc.vertices.length - 1];
  if (typeof lastV.candleIndex === 'number' && Number.isFinite(lastV.candleIndex)) {
    return Math.max(0, Math.min(1, lastV.candleIndex / maxIdx));
  }
  const firstTs = candles[0].timestamp;
  const lastTs = candles[candles.length - 1].timestamp;
  if (lastTs <= firstTs) return 1;
  return Math.max(0, Math.min(1, (lastV.timestamp - firstTs) / (lastTs - firstTs)));
}

function hasWave3ShortfallViolation(sc: WaveScenario): boolean {
  return sc.rulesResults.some(
    r =>
      !r.passed &&
      ((r.ruleId || '').includes('W3') ||
        (r.ruleId || '').includes('1618') ||
        r.ruleId === 'R2')
  );
}

/**
 * Evaluates a single candidate scenario against all 19-session Advanced Elliott principles:
 * - Hard rules R1, R2, R3, Wave 3 >= 1.618, Flat B >= 90%, Zigzag B <= 61.8%, Triangle converging legs
 * - SmartRuleAlertEngine edge-case audit (Sessions 12-19)
 * - Live chart coverage up to current price (prevents stale historical patterns from hijacking live forecasts)
 * - Anti-stub discipline (prevents 3-vertex partial stubs from beating complete 5-wave / sequential counts)
 */
export function evaluateScenarioStrict19Sessions(
  sc: WaveScenario,
  candles: Candle[],
  opts?: { requireCurrentCoverage?: boolean }
): StrictScenarioAuditItem {
  const requireCurrentCoverage = opts?.requireCurrentCoverage ?? true;
  const failedHardRules = sc.rulesResults.filter(r => r.type === 'HARD' && !r.passed);
  const hardPassed = failedHardRules.length === 0;
  const failedHardRuleNames = failedHardRules.map(r => r.nameFa || r.ruleId);

  const coverageRatio = computeCoverageRatio(sc, candles);
  const isStub = sc.vertices.length < 4 || (Boolean(sc.isPartial) && sc.vertices.length < 5);
  const isStale = requireCurrentCoverage && candles.length >= 20 && coverageRatio < 0.72;
  const isVeryStale = requireCurrentCoverage && candles.length >= 20 && coverageRatio < 0.52;
  const wave3Violation = hasWave3ShortfallViolation(sc);
  const lowQuality = sc.validityScore < 60 || sc.confidenceScore < 48;

  let criticalSmartAlerts = 0;
  let warningSmartAlerts = 0;
  if (hardPassed && !isStub && !isVeryStale && !lowQuality && candles.length >= 4 && sc.vertices.length >= 2) {
    try {
      const smart = SmartRuleAlertEngine.evaluateScenario(sc, candles);
      if (smart.alertSeverity === 'CRITICAL') {
        criticalSmartAlerts = Math.max(1, smart.triggeredEdgeCaseCount);
      } else if (smart.alertSeverity === 'WARNING') {
        warningSmartAlerts = smart.triggeredEdgeCaseCount;
      }
    } catch {
      // ignore non-fatal audit errors
    }
  }

  // Compute strict 19-session composite ranking score
  let score =
    sc.validityScore * 0.42 +
    sc.confidenceScore * 0.33 +
    (sc.idealnessScore ?? sc.validityScore) * 0.25;

  // Strong bonus for full live coverage reaching the present market state (Sessions 1-2)
  if (coverageRatio >= 0.92) score += 24;
  else if (coverageRatio >= 0.8) score += 15;
  else if (coverageRatio >= 0.72) score += 6;
  else if (isVeryStale) score -= 42;
  else if (isStale) score -= 26;

  // Structural completeness & anti-stub calibration (Sessions 3-17)
  if (isStub) {
    score -= 28;
  } else if (sc.vertices.length >= 6 && !sc.isPartial) {
    score += 10;
  } else if (sc.vertices.length >= 4 && !sc.isPartial) {
    score += 5;
  }

  // Sequential full-cycle counts covering entire chart (e.g. 1-2-3-4-5 -> A-B-C)
  if (sc.metadata?.sequenceKind && coverageRatio >= 0.85) {
    score += 8;
  }

  // Soft-rule & channeling / alternation compliance bonus (Sessions 12-13)
  const softRules = sc.rulesResults.filter(r => r.type === 'SOFT');
  if (softRules.length > 0) {
    const softPassRate = softRules.filter(r => r.passed).length / softRules.length;
    score += softPassRate * 8;
  }

  // Severe penalties for 19-session hard violations
  if (!hardPassed) score -= 45 + failedHardRules.length * 12;
  if (wave3Violation) score -= 18;
  if (criticalSmartAlerts > 0) score -= 24;
  if (warningSmartAlerts > 0) score -= Math.min(8, warningSmartAlerts * 3);

  const reasons: string[] = [];
  if (!hardPassed) {
    reasons.push(`نقض قانون قطعی الیوت (${failedHardRuleNames.slice(0, 2).join('، ')})`);
  }
  if (criticalSmartAlerts > 0) {
    reasons.push('هشدار بحرانی ممیزی قواعد ۱۹ جلسه (کانال‌بندی/نسبت موج‌ها)');
  }
  if (isStale) {
    reasons.push(`پوشش ناقص تاریخچه بازار (${Math.round(coverageRatio * 100)}٪ چارت؛ سناریوی منقضی‌شده)`);
  }
  if (isStub) {
    reasons.push('ساختار ناقص با تعداد پیوت ناکافی');
  }
  if (sc.validityScore < 60) {
    reasons.push(`اعتبار ساختاری پایین (${Math.round(sc.validityScore)}٪)`);
  }
  if (sc.confidenceScore < 48) {
    reasons.push(`اطمینان تحلیلی ضعیف (${Math.round(sc.confidenceScore)}٪)`);
  }

  const shouldPrune = !hardPassed || criticalSmartAlerts > 0 || isVeryStale || isStub || lowQuality;

  return {
    scenario: sc,
    hardPassed,
    failedHardRuleNames,
    criticalSmartAlerts,
    coverageRatio,
    isStub,
    compositeScore: Math.round(score * 100) / 100,
    shouldPrune,
    pruneReasonFa: reasons.join(' · ') || 'اولویت پایین‌تر در رتبه‌بندی ۱۹ جلسه الیوت پیشرفته'
  };
}

/**
 * Selects and prunes scenarios strictly according to the 19-session Advanced Elliott curriculum.
 * Guarantees at least 1 best valid survivor, never allows stale or 3-vertex stub counts to hijack
 * live full-coverage counts, and retains up to `maxKept` clean distinct structures.
 */
export function auditAndSelectStrict19SessionScenarios(
  scenarios: WaveScenario[],
  candles: Candle[],
  opts?: { maxKept?: number; requireCurrentCoverage?: boolean }
): StrictAuditAndPruneResult {
  const maxKept = opts?.maxKept ?? 4;
  const requireCurrentCoverage = opts?.requireCurrentCoverage ?? true;

  if (scenarios.length === 0) {
    return { kept: [], pruned: [], primaryAudit: null };
  }

  const evaluated = scenarios.map(sc =>
    evaluateScenarioStrict19Sessions(sc, candles, { requireCurrentCoverage })
  );

  // Separate clean 19-session compliant scenarios from pruned ones
  const compliant = evaluated.filter(item => !item.shouldPrune);

  // If current-coverage compliant scenarios exist, prefer them strictly over stale ones
  const liveCompliant = compliant.filter(item => item.coverageRatio >= 0.72);
  const primaryPool =
    liveCompliant.length > 0
      ? liveCompliant
      : compliant.length > 0
      ? compliant
      : evaluated.filter(item => item.hardPassed);

  const rankedPool = (primaryPool.length > 0 ? primaryPool : evaluated).sort(
    (a, b) => b.compositeScore - a.compositeScore
  );

  // Pick up to `maxKept` distinct structures (avoiding duplicate pattern+direction+vertex-count clones)
  const keptItems: StrictScenarioAuditItem[] = [];
  const seenSignatures = new Set<string>();

  for (const item of rankedPool) {
    if (keptItems.length >= maxKept) break;
    const sig = `${item.scenario.patternType}::${item.scenario.direction}::${item.scenario.vertices.length}::${item.scenario.metadata?.sequenceKind || 'SINGLE'}`;
    if (seenSignatures.has(sig) && rankedPool.length > maxKept) continue;
    seenSignatures.add(sig);
    keptItems.push(item);
  }

  // Fallback: ensure we always keep at least 1 survivor
  if (keptItems.length === 0 && rankedPool[0]) {
    keptItems.push(rankedPool[0]);
  }

  const keptIds = new Set(keptItems.map(i => i.scenario.id));
  const kept: WaveScenario[] = keptItems.map((item, idx) => ({
    ...item.scenario,
    isPrimary: idx === 0,
    isSelectedForTree: true,
    isDiscarded: false
  }));

  const pruned: PrunedScenarioRecord[] = evaluated
    .filter(item => !keptIds.has(item.scenario.id))
    .map(item => ({
      id: item.scenario.id,
      name: item.scenario.name,
      patternType: item.scenario.patternType,
      validityScore: item.scenario.validityScore,
      reasonFa: item.pruneReasonFa
    }));

  return {
    kept,
    pruned,
    primaryAudit: keptItems[0] || null
  };
}

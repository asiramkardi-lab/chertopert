/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Pure batch helpers for category-scoped delete, smart invalid audit, and regeneration of WaveScenarios.
 */

import {
  Candle,
  PatternFamily,
  ScenarioCategory,
  WaveRole,
  WaveScenario
} from '../types/elliott';
import {
  RulesEngine,
  ValidationSummary,
  getScenarioCategory,
  inferWaveRole,
  isExcludedFlat,
  isInvalidTriangle
} from './rulesEngine';

const CATEGORY_FILTER_LABELS_FA: Record<'ALL' | ScenarioCategory, string> = {
  ALL: 'همه',
  MOTIVE: 'اصلی',
  CORRECTIVE: 'اصلاحی',
  SEQUENTIAL: 'توالی'
};

export function getCategoryFilterLabelFa(category: 'ALL' | ScenarioCategory): string {
  return CATEGORY_FILTER_LABELS_FA[category] || 'همه';
}

export function deleteScenariosByIds(
  scenarios: WaveScenario[],
  idsToDelete: ReadonlyArray<string>
): WaveScenario[] {
  if (idsToDelete.length === 0) return scenarios;
  const idSet = new Set(idsToDelete);
  return scenarios.filter(sc => !idSet.has(sc.id));
}

export interface AuditInvalidScenarioItem {
  scenario: WaveScenario;
  category: ScenarioCategory;
  summary: ValidationSummary;
  isInvalid: boolean;
  isExcludedRunningFlat: boolean;
  isInvalidTriangle: boolean;
  hardFailureCount: number;
  primaryReasonFa: string;
  suggestedAlternative?: PatternFamily;
}

export interface SmartInvalidAuditReport {
  items: AuditInvalidScenarioItem[];
  invalidItems: AuditInvalidScenarioItem[];
  invalidIdsByCategory: Record<'ALL' | ScenarioCategory, string[]>;
  countsByCategory: Record<'ALL' | ScenarioCategory, { total: number; valid: number; invalid: number }>;
  validationSummariesById: Record<string, ValidationSummary>;
}

/**
 * Audits scenarios using the core Elliott RulesEngine (`validateStructure`, `isExcludedFlat`,
 * and `isInvalidTriangle`) and groups invalid detections across ALL / MOTIVE / CORRECTIVE / SEQUENTIAL.
 */
export function auditScenariosForInvalidity(
  scenarios: WaveScenario[],
  candles: Candle[] = [],
  options?: {
    parentRole?: WaveRole;
    parentWaveLabel?: string;
  }
): SmartInvalidAuditReport {
  const items: AuditInvalidScenarioItem[] = [];
  const invalidItems: AuditInvalidScenarioItem[] = [];
  const invalidIdsByCategory: Record<'ALL' | ScenarioCategory, string[]> = {
    ALL: [],
    MOTIVE: [],
    CORRECTIVE: [],
    SEQUENTIAL: []
  };
  const countsByCategory: Record<
    'ALL' | ScenarioCategory,
    { total: number; valid: number; invalid: number }
  > = {
    ALL: { total: 0, valid: 0, invalid: 0 },
    MOTIVE: { total: 0, valid: 0, invalid: 0 },
    CORRECTIVE: { total: 0, valid: 0, invalid: 0 },
    SEQUENTIAL: { total: 0, valid: 0, invalid: 0 }
  };
  const validationSummariesById: Record<string, ValidationSummary> = {};

  const optRole = options?.parentRole || 'ROOT';
  const optLabel = options?.parentWaveLabel || '';

  for (const sc of scenarios) {
    const category = getScenarioCategory(sc);
    const resolvedLabel = optLabel || sc.parentLegLabel || '';
    const resolvedRole: WaveRole =
      optRole !== 'ROOT'
        ? optRole
        : sc.parentLegLabel
        ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel)
        : 'ROOT';

    const summary = RulesEngine.validateStructure(
      sc.patternType,
      sc.vertices,
      sc.direction,
      sc.parentNodeId || resolvedRole !== 'ROOT' ? resolvedRole : 'ROOT',
      resolvedLabel,
      candles
    );
    validationSummariesById[sc.id] = summary;

    const hardFailures = summary.rules.filter(r => r.type === 'HARD' && !r.passed);
    const excludedRunningFlat = Boolean(sc.isExcludedRunningFlat) || isExcludedFlat(sc, candles);
    const invalidTriangle = isInvalidTriangle(sc, candles, {
      parentRole: resolvedRole,
      parentWaveLabel: resolvedLabel
    });

    const isInvalid =
      !summary.isValid ||
      hardFailures.length > 0 ||
      excludedRunningFlat ||
      invalidTriangle;

    let primaryReasonFa = '';
    if (hardFailures.length > 0) {
      primaryReasonFa = hardFailures[0].messageFa || hardFailures[0].nameFa || 'نقض قانون الزامی';
    } else if (invalidTriangle) {
      primaryReasonFa = 'مثلث نامعتبر (موقعیت موج یا ساختار غیر ۳-۳-۳-۳-۳)';
    } else if (excludedRunningFlat) {
      primaryReasonFa = 'فلت رانینگ خارج از استاندارد موج‌شماری';
    } else if (!summary.isValid) {
      primaryReasonFa = 'ساختار سناریو از نظر قوانین الیوت معتبر نیست';
    }

    const suggestedAlternative =
      hardFailures.find(r => r.canBeSolvedByAlternate)?.canBeSolvedByAlternate ||
      summary.suggestedAlternative;

    const item: AuditInvalidScenarioItem = {
      scenario: sc,
      category,
      summary,
      isInvalid,
      isExcludedRunningFlat: excludedRunningFlat,
      isInvalidTriangle: invalidTriangle,
      hardFailureCount: hardFailures.length,
      primaryReasonFa,
      suggestedAlternative
    };

    items.push(item);
    countsByCategory.ALL.total += 1;
    countsByCategory[category].total += 1;

    if (isInvalid) {
      invalidItems.push(item);
      invalidIdsByCategory.ALL.push(sc.id);
      invalidIdsByCategory[category].push(sc.id);
      countsByCategory.ALL.invalid += 1;
      countsByCategory[category].invalid += 1;
    } else {
      countsByCategory.ALL.valid += 1;
      countsByCategory[category].valid += 1;
    }
  }

  return {
    items,
    invalidItems,
    invalidIdsByCategory,
    countsByCategory,
    validationSummariesById
  };
}

export interface MergeRegeneratedOptions {
  existingScenarios: WaveScenario[];
  freshCandidates: WaveScenario[];
  category: 'ALL' | ScenarioCategory;
  preservePinned?: boolean;
  preserveManual?: boolean;
  replaceOnlyIds?: ReadonlyArray<string>;
  preferValidCandidates?: boolean;
  uniqueSeed?: number;
}

export interface MergeRegeneratedResult {
  scenarios: WaveScenario[];
  addedCount: number;
  keptCount: number;
}

/**
 * Regenerates scenarios strictly within the chosen category (or all categories when 'ALL'),
 * preserving scenarios from other categories as well as user-pinned / manual scenarios.
 * When `replaceOnlyIds` is supplied, ALL non-targeted scenarios in the category (such as valid ones)
 * are preserved while targeted invalid IDs are swapped out for fresh candidates.
 */
export function mergeRegeneratedCategoryScenarios({
  existingScenarios,
  freshCandidates,
  category,
  preservePinned = true,
  preserveManual = true,
  replaceOnlyIds,
  preferValidCandidates = false,
  uniqueSeed = Date.now()
}: MergeRegeneratedOptions): MergeRegeneratedResult {
  const replaceSet = replaceOnlyIds ? new Set(replaceOnlyIds) : null;
  const otherCategoryScenarios: WaveScenario[] = [];
  const keptInTargetCategory: WaveScenario[] = [];

  for (const sc of existingScenarios) {
    const scCat = getScenarioCategory(sc);
    if (category !== 'ALL' && scCat !== category) {
      otherCategoryScenarios.push(sc);
      continue;
    }
    const shouldKeep = replaceSet
      ? !replaceSet.has(sc.id)
      : (preservePinned && Boolean(sc.isPinned)) ||
        (preserveManual && sc.source === 'MANUAL_DRAW');
    if (shouldKeep) {
      keptInTargetCategory.push(sc);
    }
  }

  let candidatesForTarget =
    category === 'ALL'
      ? freshCandidates
      : freshCandidates.filter(sc => getScenarioCategory(sc) === category);

  if (preferValidCandidates) {
    candidatesForTarget = candidatesForTarget.filter(sc => {
      const hardFails = (sc.rulesResults || []).filter(r => r.type === 'HARD' && !r.passed).length;
      return hardFails === 0 && !sc.isExcludedRunningFlat;
    });
  }

  const usedIds = new Set<string>([
    ...otherCategoryScenarios.map(s => s.id),
    ...keptInTargetCategory.map(s => s.id)
  ]);

  const normalizedCandidates: WaveScenario[] = [];
  let suffixIdx = 0;

  for (const cand of candidatesForTarget) {
    // Skip exact duplicate if already preserved with identical pattern & vertex footprint
    const sameSignatureKept = keptInTargetCategory.some(
      kept =>
        kept.patternType === cand.patternType &&
        kept.direction === cand.direction &&
        kept.vertices.length === cand.vertices.length &&
        kept.vertices.every(
          (v, i) =>
            Math.abs(v.price - (cand.vertices[i]?.price ?? NaN)) < 1e-6 &&
            v.candleIndex === cand.vertices[i]?.candleIndex
        )
    );
    if (sameSignatureKept) continue;

    let finalId = cand.id;
    while (usedIds.has(finalId)) {
      suffixIdx += 1;
      finalId = `${cand.id}__regen_${uniqueSeed}_${suffixIdx}`;
    }
    usedIds.add(finalId);
    normalizedCandidates.push(
      finalId === cand.id ? cand : { ...cand, id: finalId }
    );
  }

  const merged =
    category === 'ALL'
      ? [...keptInTargetCategory, ...normalizedCandidates]
      : [...keptInTargetCategory, ...normalizedCandidates, ...otherCategoryScenarios];

  // Put pinned scenarios first cleanly
  const pinnedFirst = [...merged].sort(
    (a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0)
  );

  return {
    scenarios: pinnedFirst,
    addedCount: normalizedCandidates.length,
    keptCount: keptInTargetCategory.length + otherCategoryScenarios.length
  };
}

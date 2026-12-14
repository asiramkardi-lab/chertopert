/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Complete Elliott Wave Fractal Tree Builder Engine
 * Builds the full multi-scenario, multi-depth recursive tree across ALL scenarios
 * and ALL wave legs (both drilled sub-scenarios and canonical Elliott sub-wave expectations),
 * enforcing Cardinal Rules, Motive/Corrective exclusivity, Pattern subdivision signatures
 * (5-3-5-3-5, 3-3-3-3-3, 5-3-5, 3-3-5, 3-3-3), and Market/Timeframe Degree Caps.
 */

import {
  Candle,
  DegreeConfig,
  DrillDownContext,
  FractalNode,
  PatternFamily,
  TreeHoverHighlight,
  WaveDegree,
  WaveNature,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import {
  DEGREE_CONFIGS,
  DegreeAssignmentResult,
  FractalEngine,
  formatVertexLabelForDegree,
  getLowerDegree
} from './fractalEngine';
import {
  FlatPatternFlag,
  MarketTerminalFlag,
  PATTERN_LABELS_FA,
  RulesEngine,
  inferWaveRole
} from './rulesEngine';

const TF_ORDER = ['1M', '1W', '1D', '4H', '1H', '15M'];

export interface ElliottTreeBlueprintSubwave {
  index: number;
  rawLabel: string;
  formattedLabel: string;
  role: WaveRole;
  expectedSubCount: 3 | 5;
}

export interface ElliottTreeLegBranch {
  id: string;
  legIndex: number;
  legLabel: string;
  shortLabel: string;
  vStart: WaveVertex;
  vEnd: WaveVertex;
  role: WaveRole;
  expectedSubwaveCount: 3 | 5;
  expectedRuleTagFa: string;
  expectedPatternNoteFa: string;
  nature: WaveNature;
  natureSummaryFa: string;
  pctChange: number;
  retracementOfPrevPct: number | null;
  candleSpan: number;
  targetTimeframe: string | null;
  targetDegree: WaveDegree;
  canDrillDeeper: boolean;
  stopReasonFa: string | null;
  drillKeyMatched: string | null;
  isOnActiveDrillPath: boolean;
  drilledScenarios: ElliottTreeScenarioNode[];
  expectedSubwaves: ElliottTreeBlueprintSubwave[];
}

export interface ElliottTreeScenarioNode {
  id: string;
  scenarioId: string;
  scenario: WaveScenario;
  depth: number;
  parentScenarioId?: string;
  parentLegIndex?: number;
  parentRole: WaveRole;
  parentWaveLabel: string;
  drillKey?: string;
  drillStackPath?: DrillDownContext[];
  studioPathKeys?: Array<{
    key: string;
    parentScenarioId: string;
    parentScenarioName: string;
    parentTimeframe: string;
    targetTimeframe: string;
    waveLabel: string;
    role: WaveRole;
    direction: 'BULLISH' | 'BEARISH';
    degree: WaveDegree;
    startTimestamp: number;
    endTimestamp: number;
    legIndex: number;
  }>;
  fractalNodeRef?: FractalNode;
  degree: WaveDegree;
  degreeConfig: DegreeConfig;
  timeframe: string;
  patternType: PatternFamily;
  patternShortFa: string;
  subdivisionSignature: string;
  isActive: boolean;
  isOnActivePath: boolean;
  isSelectedForTree: boolean;
  isDiscarded: boolean;
  isValid: boolean;
  hardPassCount: number;
  hardTotalCount: number;
  softPassCount: number;
  softTotalCount: number;
  consistency: { isConsistent: boolean; warningFa?: string };
  endpointAligned: boolean;
  flatFlag?: FlatPatternFlag;
  terminalFlag?: MarketTerminalFlag;
  legs: ElliottTreeLegBranch[];
  totalDescendantsCount: number;
  drilledBranchCount: number;
}

export interface ElliottFractalForest {
  roots: ElliottTreeScenarioNode[];
  totalScenarios: number;
  validScenariosCount: number;
  invalidScenariosCount: number;
  totalLegsCount: number;
  totalDrilledBranchesCount: number;
  maxDepthReached: number;
  maxAllowedDegree: number;
  degreeAssignment: DegreeAssignmentResult;
}

export interface TreeDrillEntryLike {
  key?: string;
  nodeId?: string;
  parentScenarioId: string;
  parentScenarioName?: string;
  parentTimeframe?: string;
  targetTimeframe: string;
  waveLabel: string;
  role: string;
  direction?: 'BULLISH' | 'BEARISH';
  degree?: WaveDegree;
  startTimestamp?: number;
  endTimestamp?: number;
  legIndex?: number;
}

export interface BuildElliottTreeInput {
  rootScenarios: WaveScenario[];
  activeRootScenarioId: string;
  subScenariosByKey?: Record<string, WaveScenario[]>;
  activeSubIdByKey?: Record<string, string>;
  fractalTreeNodes?: FractalNode[];
  drillStack?: TreeDrillEntryLike[];
  activeSubScenarioId?: string;
  marketType?: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  confirmedLowestTF?: string;
  maxAllowedDegree?: number;
  candles?: Candle[];
  candlesByTf?: Record<string, Candle[]>;
}

export function getPatternSubdivisionSignature(pattern: PatternFamily): string {
  switch (pattern) {
    case 'IDEAL_CYCLE':
      return '5-3-5-3-5';
    case 'TERMINAL':
    case 'ANTI_TERMINAL':
      return '5-3-5-3-5 · همپوشانی';
    case 'LEADING_DIAGONAL':
    case 'ANTI_LEADING_DIAGONAL':
    case 'ENDING_DIAGONAL':
    case 'ANTI_DIAGONAL':
      return '3-3-3-3-3';
    case 'ZIGZAG':
      return '5-3-5';
    case 'FLAT_REGULAR':
    case 'FLAT_EXPANDED':
    case 'FLAT_RUNNING':
      return '3-3-5';
    case 'TRIANGLE_CONVERGING':
    case 'TRIANGLE_EXPANDING':
      return '3-3-3-3-3 (A-E)';
    case 'COMPLEX_COMBINATION':
      return '3-3-3 (W-X-Y)';
    case 'ANTI_CYCLE':
      return '3-5';
    default:
      return '5-3-5';
  }
}

export interface LegElliottRuleMeta {
  role: WaveRole;
  expectedSubwaveCount: 3 | 5;
  expectedRuleTagFa: string;
  expectedPatternNoteFa: string;
  blueprintRawLabels: string[];
}

export function getExpectedLegElliottRule(
  parentPattern: PatternFamily,
  vEndLabel: string,
  legIndex?: number,
  parentScenario?: WaveScenario
): LegElliottRuleMeta {
  const clean = vEndLabel.replace(/[()VW\[\]\s]/g, '').toUpperCase();
  let effectivePattern = parentPattern;
  if (legIndex !== undefined && parentScenario?.vertices) {
    const seqPhases =
      parentScenario.metadata?.sequencePhases ||
      RulesEngine.detectSequentialPhasesFromVertices(
        parentPattern,
        parentScenario.vertices,
        parentScenario.direction
      );
    if (seqPhases && seqPhases.length >= 2) {
      const endVertexIndex = legIndex + 1;
      const owningPhase = seqPhases.find(
        p => endVertexIndex > p.startVertexIndex && endVertexIndex <= p.endVertexIndex
      );
      if (owningPhase) {
        effectivePattern = owningPhase.patternType;
      }
    }
  }
  const role = inferWaveRole(vEndLabel, effectivePattern, legIndex, parentScenario);

  const isDiagonal =
    effectivePattern === 'LEADING_DIAGONAL' ||
    effectivePattern === 'ANTI_LEADING_DIAGONAL' ||
    effectivePattern === 'ENDING_DIAGONAL' ||
    effectivePattern === 'ANTI_DIAGONAL';
  const isTriangle =
    effectivePattern === 'TRIANGLE_CONVERGING' || effectivePattern === 'TRIANGLE_EXPANDING';
  const isFlat =
    effectivePattern === 'FLAT_REGULAR' ||
    effectivePattern === 'FLAT_EXPANDED' ||
    effectivePattern === 'FLAT_RUNNING';
  const isComplex = effectivePattern === 'COMPLEX_COMBINATION';

  if (isDiagonal) {
    const isLeading =
      parentPattern === 'LEADING_DIAGONAL' || parentPattern === 'ANTI_LEADING_DIAGONAL';
    return {
      role,
      expectedSubwaveCount: 3,
      expectedRuleTagFa: isLeading ? 'قطر پیشرو (۳ یا ۵)' : 'قطر ۳ موجی (۳-۳-۳-۳-۳)',
      expectedPatternNoteFa:
        clean === '4'
          ? 'موج ۴ قطر با موج ۱ همپوشانی دارد و باید ۳ موجی باشد.'
          : isLeading && ['1', '3', '5'].includes(clean)
          ? 'در قطر پیشرو ساختار زیرموج ۳-۳-۳-۳-۳ (یا ۵-۳-۵-۳-۵) مجاز است.'
          : 'در قطر پایانی تمام ۵ موج به صورت ۳ موجی (زیگزاگ) تشکیل می‌شوند.',
      blueprintRawLabels: ['A', 'B', 'C']
    };
  }

  if (isTriangle) {
    return {
      role: 'CORRECTIVE',
      expectedSubwaveCount: 3,
      expectedRuleTagFa: '۳ موجی مثلث (۳-۳-۳-۳-۳)',
      expectedPatternNoteFa: `موج ${clean} در مثلث همگرا/واگرا ساختار ۳ موجی (زیگزاگ/دوبل زیگزاگ) دارد.`,
      blueprintRawLabels: ['A', 'B', 'C']
    };
  }

  if (isComplex) {
    return {
      role: 'CORRECTIVE',
      expectedSubwaveCount: 3,
      expectedRuleTagFa: '۳ موجی ترکیبی (W-X-Y)',
      expectedPatternNoteFa:
        clean === 'X' || clean === 'XX'
          ? 'موج رابط X ساختار ۳ موجی دارد و نباید بیش از ۹۵٪ بازگردد.'
          : `موج ${clean} ساختار اصلاحی ۳ موجی (زیگزاگ/فلت/مثلث) است.`,
      blueprintRawLabels: ['a', 'b', 'c']
    };
  }

  if (isFlat) {
    if (clean === 'A') {
      return {
        role: 'CORRECTIVE',
        expectedSubwaveCount: 3,
        expectedRuleTagFa: '۳ موجی (A فلت)',
        expectedPatternNoteFa: 'در فلت ۳-۳-۵ موج A باید ۳ موجی غیرمثلثی باشد.',
        blueprintRawLabels: ['a', 'b', 'c']
      };
    }
    if (clean === 'B') {
      return {
        role: 'CORRECTIVE',
        expectedSubwaveCount: 3,
        expectedRuleTagFa: '۳ موجی (B فلت ≥۶۱.۸٪)',
        expectedPatternNoteFa: 'موج B باید حداقل ۶۱.۸٪ (یا بالای ۱۰۰٪ در گسترش‌یافته) موج A را بازگردد.',
        blueprintRawLabels: ['a', 'b', 'c']
      };
    }
    return {
      role: 'MOTIVE',
      expectedSubwaveCount: 5,
      expectedRuleTagFa: '۵ موجی پیشرو (C فلت)',
      expectedPatternNoteFa:
        parentPattern === 'FLAT_RUNNING'
          ? 'موج C ساختار ۵ موجی است اما در فلت جاری از انتهای A فراتر نمی‌رود.'
          : 'موج C فلت ساختار ۵ موجی شتابدار یا قطر پایانی دارد.',
      blueprintRawLabels: ['1', '2', '3', '4', '5']
    };
  }

  if (effectivePattern === 'ZIGZAG') {
    if (clean === 'B') {
      return {
        role: 'CORRECTIVE',
        expectedSubwaveCount: 3,
        expectedRuleTagFa: '۳ موجی (B زیگزاگ)',
        expectedPatternNoteFa: 'موج B ساختار ۳ موجی است و هرگز نباید ۱۰۰٪ موج A را نقض کند.',
        blueprintRawLabels: ['A', 'B', 'C']
      };
    }
    return {
      role: 'MOTIVE',
      expectedSubwaveCount: 5,
      expectedRuleTagFa: `۵ موجی شتابدار (${clean} زیگزاگ)`,
      expectedPatternNoteFa:
        clean === 'A'
          ? 'موج A زیگزاگ باید ۵ موج شتابدار یا قطر پیشرو باشد (هرگز مثلث نیست).'
          : 'موج C زیگزاگ باید ۵ موج شتابدار هم‌جهت موج A باشد.',
      blueprintRawLabels: ['1', '2', '3', '4', '5']
    };
  }

  // Impulse / Terminal / Anti-Terminal / Anti-Cycle
  if (role === 'MOTIVE') {
    const noteByWave: Record<string, string> = {
      '1': 'آغاز سیکل؛ ۵ موج پیشرو (قوانین ۱ تا ۳ در ریزساختار آن برقرار است).',
      '3': 'قلب روند؛ ۵ موج شتابدار که در کل سیکل هرگز کوتاه‌ترین موج نیست.',
      '5':
        effectivePattern === 'TERMINAL'
          ? 'موج ۵ ترمینال (کوتاه‌شده / همپوشانی موج ۴ با ۱ مجاز است).'
          : 'موج پایانی سیکل؛ ۵ موج شتابدار یا قطر پایانی ۳-۳-۳-۳-۳.',
      A: 'موج A اصلاحی ۵ موجی (شروع فاز اصلاح).',
      C: 'موج C پایانی ۵ موجی هم‌جهت A.'
    };
    return {
      role: 'MOTIVE',
      expectedSubwaveCount: 5,
      expectedRuleTagFa: '۵ موجی پیشرو (Motive)',
      expectedPatternNoteFa: noteByWave[clean] || 'موج پیشرو با ساختار درونی ۵ موجی (۱-۲-۳-۴-۵).',
      blueprintRawLabels: ['1', '2', '3', '4', '5']
    };
  }

  const corrNote =
    clean === '2'
      ? 'اصلاح عمیق ۳ موجی؛ هرگز از کف موج ۱ فراتر نمی‌رود و مثلث نیست.'
      : clean === '4'
      ? parentPattern === 'TERMINAL' || parentPattern === 'ANTI_TERMINAL'
        ? 'اصلاح ۳ موجی/مثلثی متناوب با موج ۲ (همپوشانی با موج ۱ در ترمینال مجاز است).'
        : 'اصلاح متناوب با موج ۲ (۳ موجی/مثلثی)؛ نباید وارد حریم موج ۱ شود (قانون ۳).'
      : 'ساختار اصلاحی ۳ موجی (A-B-C یا W-X-Y).';

  return {
    role: 'CORRECTIVE',
    expectedSubwaveCount: 3,
    expectedRuleTagFa: '۳ موجی اصلاحی (Corrective)',
    expectedPatternNoteFa: corrNote,
    blueprintRawLabels: ['A', 'B', 'C']
  };
}

function getTargetTimeframeAndStopRule(
  currentTf: string,
  currentDegree: WaveDegree,
  marketType: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX',
  confirmedLowestTF?: string,
  maxAllowedDegreeProp?: number,
  candlesByTf?: Record<string, Candle[]>
): {
  targetTimeframe: string | null;
  targetDegree: WaveDegree;
  canDrillDeeper: boolean;
  stopReasonFa: string | null;
} {
  const tfUpper = (currentTf || '1D').toUpperCase();
  const idx = TF_ORDER.indexOf(tfUpper);
  const nextTf = idx >= 0 && idx + 1 < TF_ORDER.length ? TF_ORDER[idx + 1] : null;
  const targetDegree = getLowerDegree(currentDegree);
  const currentDegLevel = (DEGREE_CONFIGS[currentDegree] ?? DEGREE_CONFIGS.INTERMEDIATE).level;
  const effectiveMaxDegree =
    marketType === 'TSE_IRAN'
      ? Math.min(4, maxAllowedDegreeProp ?? 4)
      : maxAllowedDegreeProp ?? 4;

  if (!nextTf) {
    return {
      targetTimeframe: null,
      targetDegree,
      canDrillDeeper: false,
      stopReasonFa: 'پایین‌ترین تایم‌فریم ساختاری (15M)'
    };
  }

  if (marketType === 'TSE_IRAN' && (nextTf === '1H' || nextTf === '15M')) {
    return {
      targetTimeframe: nextTf,
      targetDegree,
      canDrillDeeper: false,
      stopReasonFa: `توقف بورس ایران: زیر ۴ ساعته (${nextTf}) مجاز نیست`
    };
  }

  if (currentDegLevel >= effectiveMaxDegree) {
    return {
      targetTimeframe: nextTf,
      targetDegree,
      canDrillDeeper: false,
      stopReasonFa: `توقف در سقف ${effectiveMaxDegree} درجه`
    };
  }

  if (confirmedLowestTF) {
    const lowestIdx = TF_ORDER.indexOf(confirmedLowestTF.toUpperCase());
    const nextIdx = TF_ORDER.indexOf(nextTf);
    if (lowestIdx >= 0 && nextIdx > lowestIdx) {
      return {
        targetTimeframe: nextTf,
        targetDegree,
        canDrillDeeper: false,
        stopReasonFa: `کف تایم‌فریم تأییدشده (${confirmedLowestTF})`
      };
    }
  }

  if (candlesByTf && candlesByTf[nextTf] && candlesByTf[nextTf].length < 10) {
    return {
      targetTimeframe: nextTf,
      targetDegree,
      canDrillDeeper: false,
      stopReasonFa: `داده ${nextTf} کمتر از ۱۰ کندل است`
    };
  }

  return {
    targetTimeframe: nextTf,
    targetDegree,
    canDrillDeeper: true,
    stopReasonFa: null
  };
}

function parseKeyLegIndex(key: string): number | null {
  const mDoubleWithTf = key.match(/__(?:leg)?(\d+)__[^_]+$/);
  if (mDoubleWithTf) return parseInt(mDoubleWithTf[1], 10);
  const mDoubleNoTf = key.match(/__(?:leg)?(\d+)$/);
  if (mDoubleNoTf) return parseInt(mDoubleNoTf[1], 10);
  const mSingle = key.match(/_leg(\d+)(?:_[^_]+)?$/);
  if (mSingle) return parseInt(mSingle[1], 10);
  return null;
}

function findMatchingDrillKeysForLeg(
  subScenariosByKey: Record<string, WaveScenario[]>,
  parentScopeIds: string[],
  parentScenarioId: string,
  legIndex: number
): string[] {
  const matched: string[] = [];
  const allKeys = Object.keys(subScenariosByKey);

  for (const key of allKeys) {
    const list = subScenariosByKey[key];
    if (!list || list.length === 0) continue;
    const keyLeg = parseKeyLegIndex(key);
    if (keyLeg !== legIndex) continue;

    // Match explicit parentScope + parentScenarioId prefix first (canonical & compact formats)
    const exactMatch =
      key === `${parentScenarioId}__${legIndex}` ||
      key === `${parentScenarioId}__leg${legIndex}` ||
      key.startsWith(`${parentScenarioId}__${legIndex}__`) ||
      key.startsWith(`${parentScenarioId}__leg${legIndex}__`) ||
      parentScopeIds.some(
        scopeId =>
          key === `${scopeId}__${parentScenarioId}__${legIndex}` ||
          key === `${scopeId}__${parentScenarioId}__leg${legIndex}` ||
          key === `${scopeId}_${parentScenarioId}_leg${legIndex}` ||
          key.startsWith(`${scopeId}__${parentScenarioId}__${legIndex}__`) ||
          key.startsWith(`${scopeId}__${parentScenarioId}__leg${legIndex}__`) ||
          key.startsWith(`${scopeId}_${parentScenarioId}_leg${legIndex}_`)
      );
    if (exactMatch) {
      matched.push(key);
    }
  }

  if (matched.length > 0) return matched;

  // Fallback for depth-0 keys if scope prefix differed (e.g. Studio vs Wizard migration), strictly matching direct 1-level child keys only
  if (parentScopeIds.includes('ROOT') || parentScopeIds.includes(`node_${parentScenarioId}`)) {
    const escapedParent = parentScenarioId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const directRootKeyRegex = new RegExp(
      `^(?:ROOT|node_(?:(?!__).)+)__${escapedParent}__(?:leg)?${legIndex}(?:__[^_]+)?$|^ROOT_${escapedParent}_leg${legIndex}(?:_[^_]+)?$`
    );
    for (const key of allKeys) {
      const list = subScenariosByKey[key];
      if (!list || list.length === 0) continue;
      if (directRootKeyRegex.test(key)) {
        matched.push(key);
      }
    }
  }

  return matched;
}

export function buildCompleteElliottTree(input: BuildElliottTreeInput): ElliottFractalForest {
  const {
    rootScenarios,
    activeRootScenarioId,
    subScenariosByKey = {},
    activeSubIdByKey = {},
    fractalTreeNodes = [],
    drillStack = [],
    activeSubScenarioId,
    marketType = 'CRYPTO',
    confirmedLowestTF,
    maxAllowedDegree,
    candles = [],
    candlesByTf
  } = input;

  const activeDrillKeys = new Set(
    drillStack.map(d => d.key || d.nodeId || '').filter(Boolean)
  );
  const currentActiveDrillKey =
    drillStack.length > 0
      ? drillStack[drillStack.length - 1].key || drillStack[drillStack.length - 1].nodeId || ''
      : '';

  const primaryRootTf = rootScenarios[0]?.timeframe || '1D';
  const degreeAssignment = FractalEngine.assignDegrees(4, primaryRootTf, marketType);
  const effectiveMaxDegree =
    marketType === 'TSE_IRAN'
      ? Math.min(4, maxAllowedDegree ?? degreeAssignment.maxAllowed ?? 4)
      : maxAllowedDegree ?? degreeAssignment.maxAllowed ?? 4;

  let totalScenarios = 0;
  let validScenariosCount = 0;
  let invalidScenariosCount = 0;
  let totalLegsCount = 0;
  let totalDrilledBranchesCount = 0;
  let maxDepthReached = 0;

  const buildScenarioNode = (params: {
    scenario: WaveScenario;
    depth: number;
    parentScenarioId?: string;
    parentLegIndex?: number;
    parentRole: WaveRole;
    parentWaveLabel: string;
    parentCandles: Candle[];
    scopeIds: string[];
    drillKey?: string;
    drillStackPath?: DrillDownContext[];
    studioPathKeys?: ElliottTreeScenarioNode['studioPathKeys'];
    fractalNodeRef?: FractalNode;
    parentLegBounds?: { startTs: number; endTs: number; startPrice: number; endPrice: number };
    visitedKeys: Set<string>;
  }): ElliottTreeScenarioNode => {
    const {
      scenario,
      depth,
      parentScenarioId,
      parentLegIndex,
      parentRole,
      parentWaveLabel,
      parentCandles,
      scopeIds,
      drillKey,
      drillStackPath,
      studioPathKeys,
      fractalNodeRef,
      parentLegBounds,
      visitedKeys
    } = params;

    maxDepthReached = Math.max(maxDepthReached, depth);
    totalScenarios++;

    const tfCandles =
      (candlesByTf && candlesByTf[scenario.timeframe]) ||
      (parentCandles.length > 0 ? parentCandles : candles);

    const hardRules = scenario.rulesResults.filter(r => r.type === 'HARD');
    const softRules = scenario.rulesResults.filter(r => r.type === 'SOFT');
    const hardPassCount = hardRules.filter(r => r.passed).length;
    const softPassCount = softRules.filter(r => r.passed).length;
    const isValid = hardRules.length === 0 ? scenario.validityScore >= 70 : hardPassCount === hardRules.length;

    if (isValid && !scenario.isDiscarded) validScenariosCount++;
    else invalidScenariosCount++;

    const flatCheck = RulesEngine.FlatPatternValidator(
      scenario.patternType,
      scenario.vertices,
      scenario.direction,
      tfCandles
    );
    const terminalCheck = RulesEngine.MarketTerminalValidator(
      scenario.patternType,
      scenario.vertices,
      tfCandles,
      flatCheck.flag
    );

    const consistency = FractalEngine.checkConsistency(
      parentRole,
      parentWaveLabel,
      scenario.patternType,
      scenario.vertices
    );

    let endpointAligned = true;
    if (parentLegBounds && scenario.vertices.length >= 2) {
      const firstV = scenario.vertices[0];
      const lastV = scenario.vertices[scenario.vertices.length - 1];
      const tolStart = Math.max(0.01, Math.abs(parentLegBounds.startPrice) * 0.03);
      const tolEnd = Math.max(0.01, Math.abs(parentLegBounds.endPrice) * 0.03);
      endpointAligned =
        Math.abs(firstV.price - parentLegBounds.startPrice) <= tolStart &&
        Math.abs(lastV.price - parentLegBounds.endPrice) <= tolEnd;
    }

    const isSelectedAtThisLevel =
      depth === 0
        ? scenario.id === activeRootScenarioId
        : Boolean(
            drillKey &&
              (activeSubIdByKey[drillKey] === scenario.id ||
                (drillKey === currentActiveDrillKey && activeSubScenarioId === scenario.id))
          );

    const isActive =
      depth === 0
        ? drillStack.length === 0 && scenario.id === activeRootScenarioId
        : drillKey === currentActiveDrillKey && isSelectedAtThisLevel;

    const isOnActivePath =
      depth === 0
        ? scenario.id === activeRootScenarioId
        : Boolean(drillKey && activeDrillKeys.has(drillKey) && isSelectedAtThisLevel);

    const legNatures = FractalEngine.classifyScenarioWaveNatures(scenario, tfCandles);

    const tfMeta = getTargetTimeframeAndStopRule(
      scenario.timeframe,
      scenario.degree,
      marketType,
      confirmedLowestTF,
      maxAllowedDegree,
      candlesByTf
    );

    const scenarioNodeId = drillKey ? `tree_${drillKey}__${scenario.id}` : `tree_root__${scenario.id}`;
    const legs: ElliottTreeLegBranch[] = [];
    let descendantsCount = 0;
    let drilledBranchesHere = 0;

    for (let legIdx = 0; legIdx < scenario.vertices.length - 1; legIdx++) {
      totalLegsCount++;
      const vStart = scenario.vertices[legIdx];
      const vEnd = scenario.vertices[legIdx + 1];
      const legLabel = `موج ${vStart.label}→${vEnd.label}`;
      const shortLabel = vEnd.label;
      const ruleMeta = getExpectedLegElliottRule(scenario.patternType, vEnd.label, legIdx, scenario);
      const natureEntry = legNatures[legIdx];
      const pctChange =
        vStart.price > 0 ? Math.round(((vEnd.price - vStart.price) / vStart.price) * 1000) / 10 : 0;

      let retracementOfPrevPct: number | null = null;
      if (legIdx > 0) {
        const vPrev = scenario.vertices[legIdx - 1];
        const prevAmp = Math.abs(vStart.price - vPrev.price);
        if (prevAmp > 0) {
          retracementOfPrevPct = Math.round((Math.abs(vEnd.price - vStart.price) / prevAmp) * 1000) / 10;
        }
      }

      const candleSpan = Math.abs(vEnd.candleIndex - vStart.candleIndex) + 1;
      const expectedSubwaves: ElliottTreeBlueprintSubwave[] = ruleMeta.blueprintRawLabels.map(
        (rawLbl, subIdx) => {
          const subRole = inferWaveRole(rawLbl, ruleMeta.role === 'MOTIVE' ? 'IDEAL_CYCLE' : 'ZIGZAG');
          return {
            index: subIdx,
            rawLabel: rawLbl,
            formattedLabel: formatVertexLabelForDegree(rawLbl, tfMeta.targetDegree),
            role: subRole,
            expectedSubCount: subRole === 'MOTIVE' ? 5 : 3
          };
        }
      );

      // Find all matching drilled sub-scenarios for this exact leg (from subScenariosByKey + fractalTreeNodes)
      const matchedKeys = findMatchingDrillKeysForLeg(
        subScenariosByKey,
        scopeIds,
        scenario.id,
        legIdx
      );

      const childScenariosMap = new Map<
        string,
        {
          sc: WaveScenario;
          key: string;
          fNode?: FractalNode;
        }
      >();

      for (const mKey of matchedKeys) {
        if (visitedKeys.has(`${mKey}::${scenario.id}`)) continue;
        const list = subScenariosByKey[mKey] || [];
        for (const subSc of list) {
          childScenariosMap.set(subSc.id, { sc: subSc, key: mKey });
        }
      }

      if (fractalNodeRef && fractalNodeRef.children.length > 0) {
        for (const fn of fractalNodeRef.children) {
          const fnMatchesLeg =
            fn.legIndex !== undefined ? fn.legIndex === legIdx : fn.waveLabel === legLabel;
          if (!fnMatchesLeg) continue;
          const existing = childScenariosMap.get(fn.scenarioId);
          if (existing) {
            existing.fNode = fn;
          } else if (fn.drillKey && subScenariosByKey[fn.drillKey]) {
            const found = subScenariosByKey[fn.drillKey].find(s => s.id === fn.scenarioId);
            if (found) {
              childScenariosMap.set(found.id, { sc: found, key: fn.drillKey, fNode: fn });
            }
          } else {
            const synthSc: WaveScenario = {
              ...scenario,
              id: fn.scenarioId,
              name: fn.scenarioName,
              color: fn.color,
              timeframe: fn.timeframe,
              degree: fn.degree,
              patternType: fn.patternType,
              vertices: fn.vertices,
              validityScore: fn.validityScore,
              isSelectedForTree: true,
              isDiscarded: false
            };
            childScenariosMap.set(fn.scenarioId, {
              sc: synthSc,
              key: fn.drillKey || `${fractalNodeRef.id}__${scenario.id}__leg${legIdx}__${fn.timeframe}`,
              fNode: fn
            });
          }
        }
      }

      const drilledScenarios: ElliottTreeScenarioNode[] = [];
      if (depth < 6 && childScenariosMap.size > 0) {
        for (const entry of childScenariosMap.values()) {
          const nextVisited = new Set(visitedKeys);
          nextVisited.add(`${entry.key}::${scenario.id}`);

          const legDrillEntry: DrillDownContext = {
            nodeId: entry.key,
            parentScenarioId: scenario.id,
            parentScenarioName: scenario.name,
            parentTimeframe: scenario.timeframe,
            targetTimeframe: entry.sc.timeframe,
            waveLabel: legLabel,
            role: ruleMeta.role,
            direction: vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH',
            startTimestamp: Math.min(vStart.timestamp, vEnd.timestamp),
            endTimestamp: Math.max(vStart.timestamp, vEnd.timestamp),
            startPrice: vStart.price,
            endPrice: vEnd.price,
            degree: entry.sc.degree,
            legIndex: legIdx
          };

          const nextDrillStackPath = drillStackPath
            ? [...drillStackPath, legDrillEntry]
            : [legDrillEntry];

          const nextStudioPathKeys = [
            ...(studioPathKeys || []),
            {
              key: entry.key,
              parentScenarioId: scenario.id,
              parentScenarioName: scenario.name,
              parentTimeframe: scenario.timeframe,
              targetTimeframe: entry.sc.timeframe,
              waveLabel: legLabel,
              role: ruleMeta.role,
              direction: (vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH') as 'BULLISH' | 'BEARISH',
              degree: entry.sc.degree,
              startTimestamp: Math.min(vStart.timestamp, vEnd.timestamp),
              endTimestamp: Math.max(vStart.timestamp, vEnd.timestamp),
              legIndex: legIdx
            }
          ];

          const childNode = buildScenarioNode({
            scenario: entry.sc,
            depth: depth + 1,
            parentScenarioId: scenario.id,
            parentLegIndex: legIdx,
            parentRole: ruleMeta.role,
            parentWaveLabel: legLabel,
            parentCandles: tfCandles,
            scopeIds: [entry.key, entry.fNode?.id || ''].filter(Boolean),
            drillKey: entry.key,
            drillStackPath: nextDrillStackPath,
            studioPathKeys: nextStudioPathKeys,
            fractalNodeRef: entry.fNode,
            parentLegBounds: {
              startTs: Math.min(vStart.timestamp, vEnd.timestamp),
              endTs: Math.max(vStart.timestamp, vEnd.timestamp),
              startPrice: vStart.price,
              endPrice: vEnd.price
            },
            visitedKeys: nextVisited
          });

          drilledScenarios.push(childNode);
          descendantsCount += 1 + childNode.totalDescendantsCount;
        }
      }

      if (drilledScenarios.length > 0) {
        drilledBranchesHere++;
        totalDrilledBranchesCount += drilledScenarios.length;
      }

      const legDrillKey = matchedKeys[0] || drilledScenarios[0]?.drillKey || null;
      const isLegOnActiveDrillPath =
        Boolean(legDrillKey && activeDrillKeys.has(legDrillKey)) ||
        drillStack.some(
          d => d.parentScenarioId === scenario.id && d.legIndex === legIdx
        );

      legs.push({
        id: `${scenarioNodeId}__leg${legIdx}`,
        legIndex: legIdx,
        legLabel,
        shortLabel,
        vStart,
        vEnd,
        role: ruleMeta.role,
        expectedSubwaveCount: ruleMeta.expectedSubwaveCount,
        expectedRuleTagFa: ruleMeta.expectedRuleTagFa,
        expectedPatternNoteFa: ruleMeta.expectedPatternNoteFa,
        nature: natureEntry?.nature || 'IMPULSIVE_MOMENTUM',
        natureSummaryFa:
          natureEntry?.summaryFa ||
          (ruleMeta.role === 'MOTIVE'
            ? 'موج پیشرو — فرض ساختار ۵ موجی'
            : 'موج اصلاحی — فرض ساختار ۳ موجی'),
        pctChange,
        retracementOfPrevPct,
        candleSpan,
        targetTimeframe: tfMeta.targetTimeframe,
        targetDegree: tfMeta.targetDegree,
        canDrillDeeper: tfMeta.canDrillDeeper,
        stopReasonFa: tfMeta.stopReasonFa,
        drillKeyMatched: legDrillKey,
        isOnActiveDrillPath: isLegOnActiveDrillPath,
        drilledScenarios,
        expectedSubwaves
      });
    }

    const patternLabelFull = PATTERN_LABELS_FA[scenario.patternType] || scenario.patternType;
    const seqPhasesForTree =
      scenario.metadata?.sequencePhases ||
      RulesEngine.detectSequentialPhasesFromVertices(
        scenario.patternType,
        scenario.vertices,
        scenario.direction
      );
    const patternShortFa =
      seqPhasesForTree && seqPhasesForTree.length >= 2
        ? seqPhasesForTree
            .map(p => PATTERN_LABELS_FA[p.patternType]?.split('(')[0]?.trim() || p.patternType)
            .join(' ← ')
        : patternLabelFull.split('(')[0].trim();
    const resolvedSubSig =
      seqPhasesForTree && seqPhasesForTree.length >= 2
        ? seqPhasesForTree.map(p => getPatternSubdivisionSignature(p.patternType)).join(' ← ')
        : getPatternSubdivisionSignature(scenario.patternType);

    return {
      id: scenarioNodeId,
      scenarioId: scenario.id,
      scenario,
      depth,
      parentScenarioId,
      parentLegIndex,
      parentRole,
      parentWaveLabel,
      drillKey,
      drillStackPath,
      studioPathKeys,
      fractalNodeRef,
      degree: scenario.degree,
      degreeConfig: DEGREE_CONFIGS[scenario.degree] ?? DEGREE_CONFIGS.INTERMEDIATE,
      timeframe: scenario.timeframe,
      patternType: scenario.patternType,
      patternShortFa,
      subdivisionSignature: resolvedSubSig,
      isActive,
      isOnActivePath,
      isSelectedForTree: scenario.isSelectedForTree,
      isDiscarded: Boolean(scenario.isDiscarded),
      isValid,
      hardPassCount,
      hardTotalCount: hardRules.length,
      softPassCount,
      softTotalCount: softRules.length,
      consistency,
      endpointAligned,
      flatFlag: flatCheck.flag,
      terminalFlag: terminalCheck.flag,
      legs,
      totalDescendantsCount: descendantsCount,
      drilledBranchCount: drilledBranchesHere
    };
  };

  // Deduplicate rootScenarios while preserving order (primary / active / alternatives / manual / discarded)
  const seenRootIds = new Set<string>();
  const uniqueRoots: WaveScenario[] = [];
  for (const sc of rootScenarios) {
    if (!seenRootIds.has(sc.id)) {
      seenRootIds.add(sc.id);
      uniqueRoots.push(sc);
    }
  }

  const roots = uniqueRoots.map(rootSc => {
    const fNode = fractalTreeNodes.find(n => n.scenarioId === rootSc.id);
    const rootScopeIds = ['ROOT', `node_${rootSc.id}`, fNode?.id || ''].filter(Boolean);
    return buildScenarioNode({
      scenario: rootSc,
      depth: 0,
      parentRole: 'ROOT',
      parentWaveLabel: 'ساختار کلان',
      parentCandles: (candlesByTf && candlesByTf[rootSc.timeframe]) || candles,
      scopeIds: rootScopeIds,
      fractalNodeRef: fNode,
      visitedKeys: new Set()
    });
  });

  return {
    roots,
    totalScenarios,
    validScenariosCount,
    invalidScenariosCount,
    totalLegsCount,
    totalDrilledBranchesCount,
    maxDepthReached,
    maxAllowedDegree: effectiveMaxDegree,
    degreeAssignment
  };
}

// ─── Cross-Timeframe Chart Projection & Candle Highlighting Helpers ─────────────────────

export interface CrossTfCandleSpanMatch {
  startIndex: number;
  endIndex: number;
  indices: number[];
  matchedCount: number;
  minPrice: number;
  maxPrice: number;
  isSubCandleContained: boolean;
}

export interface ProjectedSubwaveSeries {
  id: string;
  parentScenarioId: string;
  parentLegIndex?: number;
  timeframe: string;
  degree: WaveDegree;
  patternType: PatternFamily;
  color: string;
  direction: 'BULLISH' | 'BEARISH';
  role: WaveRole;
  depth: number;
  validityScore: number;
  vertices: Array<WaveVertex & { displayLabel: string }>;
}

function toEpochMs(ts: number): number {
  if (!Number.isFinite(ts) || ts <= 0) return 0;
  return ts > 1e12 ? ts : ts * 1000;
}

function inferMedianCandleStepMs(candles: Candle[]): number {
  if (candles.length < 2) return 3600_000;
  const diffs: number[] = [];
  const sampleLimit = Math.min(candles.length - 1, 48);
  for (let i = 0; i < sampleLimit; i++) {
    const d = toEpochMs(candles[i + 1].timestamp) - toEpochMs(candles[i].timestamp);
    if (d > 0) diffs.push(d);
  }
  if (diffs.length === 0) return 3600_000;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)] || 3600_000;
}

/**
 * Resolves all higher-timeframe candles whose bar intervals overlap [startTimestamp, endTimestamp].
 * Automatically falls back to the containing or nearest single candle when an entire lower-TF
 * wave completes inside one macro candle.
 */
export function resolveCandlesForTimestampSpan(
  candles: Candle[],
  startTimestamp: number,
  endTimestamp: number
): CrossTfCandleSpanMatch | null {
  if (!Array.isArray(candles) || candles.length === 0) return null;
  const rawLo = toEpochMs(startTimestamp);
  const rawHi = toEpochMs(endTimestamp);
  if (rawLo <= 0 && rawHi <= 0) return null;

  const lo = Math.min(rawLo || rawHi, rawHi || rawLo);
  const hi = Math.max(rawLo || rawHi, rawHi || rawLo);
  const medianStep = inferMedianCandleStepMs(candles);

  const overlapping: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const barStart = toEpochMs(candles[i].timestamp);
    const nextStart =
      i + 1 < candles.length ? toEpochMs(candles[i + 1].timestamp) : barStart + medianStep;
    const barEnd = Math.max(barStart + 1, nextStart - 1);
    if (barStart <= hi && barEnd >= lo) {
      overlapping.push(i);
    }
  }

  let indices = overlapping;
  if (indices.length === 0) {
    const mid = (lo + hi) / 2;
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < candles.length; i++) {
      const barStart = toEpochMs(candles[i].timestamp);
      const nextStart =
        i + 1 < candles.length ? toEpochMs(candles[i + 1].timestamp) : barStart + medianStep;
      const barMid = (barStart + nextStart) / 2;
      const dist = Math.abs(barMid - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    indices = [bestIdx];
  }

  let minPrice = Number.POSITIVE_INFINITY;
  let maxPrice = Number.NEGATIVE_INFINITY;
  for (const idx of indices) {
    const c = candles[idx];
    if (!c) continue;
    if (Number.isFinite(c.low) && c.low < minPrice) minPrice = c.low;
    if (Number.isFinite(c.high) && c.high > maxPrice) maxPrice = c.high;
  }
  if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice)) {
    minPrice = 0;
    maxPrice = 0;
  }

  return {
    startIndex: indices[0],
    endIndex: indices[indices.length - 1],
    indices,
    matchedCount: indices.length,
    minPrice,
    maxPrice,
    isSubCandleContained: indices.length <= 1
  };
}

/**
 * Maps an arbitrary timestamp onto a continuous fractional index [0, candles.length - 1]
 * on the displayed chart so lower-timeframe sub-waves draw with smooth sub-bar alignment.
 */
export function getFractionalCandleIndex(
  candles: Candle[],
  timestamp: number
): { index: number; fraction: number; continuousIndex: number } {
  if (!Array.isArray(candles) || candles.length === 0) {
    return { index: 0, fraction: 0, continuousIndex: 0 };
  }
  const targetMs = toEpochMs(timestamp);
  const firstMs = toEpochMs(candles[0].timestamp);
  if (candles.length === 1 || targetMs <= firstMs) {
    return { index: 0, fraction: 0, continuousIndex: 0 };
  }
  const lastIdx = candles.length - 1;
  const lastMs = toEpochMs(candles[lastIdx].timestamp);
  const medianStep = inferMedianCandleStepMs(candles);
  if (targetMs >= lastMs) {
    const extraFrac = Math.max(0, Math.min(0.85, (targetMs - lastMs) / Math.max(1, medianStep)));
    return { index: lastIdx, fraction: extraFrac, continuousIndex: lastIdx + extraFrac };
  }

  let lo = 0;
  let hi = lastIdx;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const midMs = toEpochMs(candles[mid].timestamp);
    if (midMs <= targetMs) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const idx = Math.max(0, Math.min(lastIdx, hi));
  const barStart = toEpochMs(candles[idx].timestamp);
  const nextStart =
    idx + 1 < candles.length ? toEpochMs(candles[idx + 1].timestamp) : barStart + medianStep;
  const span = Math.max(1, nextStart - barStart);
  const fraction = Math.max(0, Math.min(0.98, (targetMs - barStart) / span));
  return {
    index: idx,
    fraction,
    continuousIndex: idx + fraction
  };
}

/**
 * Collects all non-discarded recursive drilled child sub-wave scenarios under a root/parent scenario
 * so ChartStudio can project and highlight the fractal sub-tree directly on higher-timeframe candles.
 */
export function collectDescendantSubwaves(params: {
  rootScenario: WaveScenario;
  subScenariosByKey?: Record<string, WaveScenario[]>;
  fractalTreeNodes?: FractalNode[];
  maxDepth?: number;
}): ProjectedSubwaveSeries[] {
  const { rootScenario, subScenariosByKey = {}, fractalTreeNodes = [], maxDepth = 4 } = params;
  const out: ProjectedSubwaveSeries[] = [];
  const visitedScenarioIds = new Set<string>([rootScenario.id]);

  const matchedRootNode = fractalTreeNodes.find(n => n.scenarioId === rootScenario.id);
  const rootScopeIds = ['ROOT', `node_${rootScenario.id}`, matchedRootNode?.id || ''].filter(Boolean);

  const walk = (
    parentSc: WaveScenario,
    parentScopeIds: string[],
    parentFractalNode: FractalNode | undefined,
    depth: number
  ) => {
    if (depth > maxDepth || !parentSc.vertices || parentSc.vertices.length < 2) return;

    for (let legIdx = 0; legIdx < parentSc.vertices.length - 1; legIdx++) {
      const vStart = parentSc.vertices[legIdx];
      const vEnd = parentSc.vertices[legIdx + 1];
      const legLabel = `موج ${vStart.label}→${vEnd.label}`;
      const role = inferWaveRole(vEnd.label, parentSc.patternType, legIdx, parentSc);

      const matchedKeys = findMatchingDrillKeysForLeg(
        subScenariosByKey,
        parentScopeIds,
        parentSc.id,
        legIdx
      );

      const children: Array<{ sc: WaveScenario; key: string; fNode?: FractalNode }> = [];
      for (const mKey of matchedKeys) {
        const list = subScenariosByKey[mKey] || [];
        for (const subSc of list) {
          if (!subSc.isDiscarded && subSc.vertices.length >= 2 && !visitedScenarioIds.has(subSc.id)) {
            children.push({ sc: subSc, key: mKey });
          }
        }
      }

      if (parentFractalNode && parentFractalNode.children.length > 0) {
        for (const fn of parentFractalNode.children) {
          const matchesLeg =
            fn.legIndex !== undefined ? fn.legIndex === legIdx : fn.waveLabel === legLabel;
          if (!matchesLeg) continue;
          const already = children.find(c => c.sc.id === fn.scenarioId);
          if (already) {
            already.fNode = fn;
          } else if (fn.vertices.length >= 2 && !visitedScenarioIds.has(fn.scenarioId)) {
            const foundInMap =
              fn.drillKey && subScenariosByKey[fn.drillKey]
                ? subScenariosByKey[fn.drillKey].find(s => s.id === fn.scenarioId)
                : undefined;
            if (foundInMap) {
              if (!foundInMap.isDiscarded) {
                children.push({ sc: foundInMap, key: fn.drillKey || '', fNode: fn });
              }
            } else {
              children.push({
                sc: {
                  ...parentSc,
                  id: fn.scenarioId,
                  name: fn.scenarioName,
                  color: fn.color,
                  timeframe: fn.timeframe,
                  degree: fn.degree,
                  patternType: fn.patternType,
                  vertices: fn.vertices,
                  validityScore: fn.validityScore,
                  isDiscarded: false
                },
                key: fn.drillKey || `${parentSc.id}__leg${legIdx}`,
                fNode: fn
              });
            }
          }
        }
      }

      for (const childEntry of children) {
        const child = childEntry.sc;
        if (visitedScenarioIds.has(child.id)) continue;
        visitedScenarioIds.add(child.id);

        out.push({
          id: child.id,
          parentScenarioId: parentSc.id,
          parentLegIndex: legIdx,
          timeframe: child.timeframe,
          degree: child.degree,
          patternType: child.patternType,
          color: child.color || (role === 'MOTIVE' ? '#22d3ee' : '#fbbf24'),
          direction: child.direction,
          role,
          depth,
          validityScore: child.validityScore,
          vertices: child.vertices.map(v => ({
            ...v,
            displayLabel: formatVertexLabelForDegree(v.label, child.degree)
          }))
        });

        walk(
          child,
          [childEntry.key, childEntry.fNode?.id || ''].filter(Boolean),
          childEntry.fNode,
          depth + 1
        );
      }
    }
  };

  walk(rootScenario, rootScopeIds, matchedRootNode, 1);
  return out;
}

export interface SubwaveHighlightMatch {
  isSubMatched: boolean;
  /** When hovering a specific leg/blueprint inside this sub-scenario, holds that exact leg index. */
  matchedSubLegIndex: number | null;
}

/**
 * Exact ownership-aware matching between a TreeHoverHighlight and a projected subwave.
 * Prevents child legIndex collisions (e.g. hovering subwave 1 of Wave 3 must never match Wave 1's subwave).
 */
export function matchTreeHighlightToSubwave(
  hl: TreeHoverHighlight | null | undefined,
  target: Pick<ProjectedSubwaveSeries, 'id' | 'parentScenarioId' | 'parentLegIndex'>
): SubwaveHighlightMatch {
  if (!hl) return { isSubMatched: false, matchedSubLegIndex: null };

  if (hl.kind === 'SCENARIO') {
    if (hl.scenarioId === target.id) {
      return { isSubMatched: true, matchedSubLegIndex: null };
    }
    if (
      hl.parentScenarioId &&
      hl.parentScenarioId === target.parentScenarioId &&
      typeof hl.legIndex === 'number' &&
      hl.legIndex === target.parentLegIndex
    ) {
      return { isSubMatched: true, matchedSubLegIndex: null };
    }
    return { isSubMatched: false, matchedSubLegIndex: null };
  }

  if (hl.kind === 'LEG') {
    // Specific leg inside THIS sub-scenario (e.g. subwave 1 of wave 3)
    if (hl.scenarioId === target.id && typeof hl.legIndex === 'number') {
      return { isSubMatched: true, matchedSubLegIndex: hl.legIndex };
    }
    // Parent scenario's leg that directly owns THIS sub-scenario (e.g. hovering Wave 3 highlights Wave 3's subwave)
    if (
      hl.scenarioId === target.parentScenarioId &&
      typeof hl.legIndex === 'number' &&
      hl.legIndex === target.parentLegIndex
    ) {
      return { isSubMatched: true, matchedSubLegIndex: null };
    }
    return { isSubMatched: false, matchedSubLegIndex: null };
  }

  if (hl.kind === 'BLUEPRINT') {
    // Blueprint leaf inside a parent leg that owns THIS subwave (e.g. hovering blueprint "(1)" of Wave 3)
    if (
      hl.scenarioId === target.parentScenarioId &&
      typeof hl.legIndex === 'number' &&
      hl.legIndex === target.parentLegIndex
    ) {
      return {
        isSubMatched: true,
        matchedSubLegIndex: typeof hl.subWaveIndex === 'number' ? hl.subWaveIndex : null
      };
    }
    // Blueprint leaf directly inside a leg of THIS sub-scenario
    if (hl.scenarioId === target.id && typeof hl.legIndex === 'number') {
      return {
        isSubMatched: true,
        matchedSubLegIndex: hl.legIndex
      };
    }
    return { isSubMatched: false, matchedSubLegIndex: null };
  }

  return { isSubMatched: false, matchedSubLegIndex: null };
}

/**
 * Resolves whether the active scenario's leg index should be highlighted on the primary chart.
 * Strictly blocks subwave/blueprint/foreign-scenario hovers from ever highlighting an unrelated
 * root wave (e.g. hovering subwave 1 of Wave 3 must never highlight root Wave 1).
 */
export function resolveChartHighlightedLegIndex(
  highlightedLegIndex: number | null | undefined,
  treeHighlight: TreeHoverHighlight | null | undefined,
  activeScenarioId: string
): number | null {
  if (treeHighlight) {
    if (
      treeHighlight.kind === 'LEG' &&
      treeHighlight.scenarioId === activeScenarioId &&
      typeof treeHighlight.legIndex === 'number'
    ) {
      return treeHighlight.legIndex;
    }
    // Active tree highlight is a BLUEPRINT, SCENARIO, or a sub-scenario LEG (different scenarioId):
    // never allow a stale or colliding legIndex to illuminate a root wave on the chart.
    return null;
  }
  return typeof highlightedLegIndex === 'number' ? highlightedLegIndex : null;
}

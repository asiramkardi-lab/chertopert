/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Bi-Directional AI <-> Wizard Synchronization Engine.
 * Executes deterministic, native Wizard workflows (Step 1 Timeframes -> Step 1 Absolute Bottom ->
 * Step 2 Macro Scenarios -> Strict Pruning of Invalid Scenarios -> Step 3 Fractal Tree & Lower-TF Sub-Waves)
 * producing exact `WizardAssetDraftPayload` snapshots and structured Persian sync journal logs
 * visible simultaneously in both the AI Advisor tab and the Wizard tab.
 */

import type {
  Candle,
  DrillDownContext,
  FractalNode,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import type { MarketAssetConfig } from '../data/sampleMarketData';
import { getLowerTimeframe } from '../data/sampleMarketData';
import { getRealOrFallbackCandles } from '../data/marketDataService';
import {
  DEGREE_CONFIGS,
  FractalEngine,
  getDegreeForTimeframe,
  getLowerDegree
} from './fractalEngine';
import { RulesEngine, inferWaveRole } from './rulesEngine';
import {
  alignAndRevalidateSubwaveScenarios,
  resolveWindowCandleBounds
} from './fractalSyncEngine';
import { auditAndSelectStrict19SessionScenarios } from './elliottStrictSelector';
import type { WizardAssetDraftPayload } from './draftStorage';
import type {
  AiWizardSyncCommand,
  AiWizardSyncEvent,
  MultiTimeframeForecastDto,
  PrunedScenarioRecord,
  WizardSyncContextSummary
} from '../types/aiForecast';

const TF_ORDER = ['1M', '1W', '1D', '4H', '1H', '15M'];

export interface WizardSyncMutationResult {
  draft: WizardAssetDraftPayload;
  events: AiWizardSyncEvent[];
  prunedCount: number;
}

function makeEventId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function findAutoAbsoluteBottomForCandles(candles: Candle[]): WaveVertex {
  if (candles.length === 0) {
    return { label: '0 (کف مطلق)', price: 0, timestamp: Date.now(), candleIndex: 0, isConfirmed: true };
  }
  const searchEnd = Math.max(2, Math.floor(candles.length * 0.55));
  let bestIdx = 0;
  let bestLow = candles[0].low;
  for (let i = 1; i < searchEnd; i++) {
    if (candles[i].low < bestLow) {
      bestLow = candles[i].low;
      bestIdx = i;
    }
  }
  return {
    label: '0 (کف مطلق)',
    price: bestLow,
    timestamp: candles[bestIdx].timestamp,
    candleIndex: bestIdx,
    isConfirmed: true
  };
}

export function summarizeWizardDraftForAi(
  draft: WizardAssetDraftPayload | undefined | null,
  asset: MarketAssetConfig
): WizardSyncContextSummary {
  if (!draft) {
    return {
      step: 1,
      step1Phase: 'TIMEFRAMES',
      confirmedHighestTF: asset.timeframes[0] || '1M',
      confirmedLowestTF: asset.marketType === 'TSE_IRAN' ? '4H' : asset.timeframes[asset.timeframes.length - 1] || '15M',
      absoluteBottomPrice: 0,
      absoluteBottomTimestamp: 0,
      macroScenarioCount: 0,
      validMacroScenarioCount: 0,
      fractalNodeCount: 0,
      drillDepth: 0,
      subScenarioGroups: 0
    };
  }

  const activeMacro = draft.macroScenarios.find(s => s.id === draft.activeMacroId) || draft.macroScenarios[0];
  const validMacroCount = draft.macroScenarios.filter(
    s => s.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed) && s.validityScore >= 55
  ).length;

  return {
    step: draft.step,
    step1Phase: draft.step1Phase || (draft.step > 1 ? 'BOTTOM' : 'TIMEFRAMES'),
    confirmedHighestTF: draft.confirmedHighestTF,
    confirmedLowestTF: draft.confirmedLowestTF,
    absoluteBottomPrice: draft.absoluteBottom?.price ?? 0,
    absoluteBottomTimestamp: draft.absoluteBottom?.timestamp ?? 0,
    macroScenarioCount: draft.macroScenarios.length,
    validMacroScenarioCount: validMacroCount,
    activeMacroName: activeMacro?.name,
    activeMacroPattern: activeMacro?.patternType,
    activeMacroValidity: activeMacro?.validityScore,
    fractalNodeCount: draft.fractalTreeNodes.length,
    drillDepth: draft.drillStack.length,
    subScenarioGroups: Object.keys(draft.subScenariosByKey || {}).length
  };
}

function buildBaseDraft(
  asset: MarketAssetConfig,
  dataByTf: Record<string, Candle[]>,
  existingDraft?: WizardAssetDraftPayload | null
): WizardAssetDraftPayload {
  const boundary = FractalEngine.evaluateTimeframeBoundaries(asset.marketType, asset.timeframes, dataByTf);
  const highTF = existingDraft?.confirmedHighestTF || boundary.highestValidTF;
  const lowTF = existingDraft?.confirmedLowestTF || boundary.lowestValidTF;
  const highCandles = dataByTf[highTF] || dataByTf[asset.timeframes[0]] || [];
  const defaultBottom = existingDraft?.absoluteBottom || findAutoAbsoluteBottomForCandles(highCandles);

  return {
    assetId: asset.id,
    step: existingDraft?.step || 1,
    step1Phase: existingDraft?.step1Phase || 'TIMEFRAMES',
    step1TimeframesConfirmed: existingDraft?.step1TimeframesConfirmed ?? false,
    confirmedHighestTF: highTF,
    confirmedLowestTF: lowTF,
    previewTF: existingDraft?.previewTF || highTF,
    isInspectingLowerWindow: existingDraft?.isInspectingLowerWindow ?? false,
    absoluteBottom: defaultBottom,
    macroScenarios: existingDraft?.macroScenarios ? [...existingDraft.macroScenarios] : [],
    activeMacroId: existingDraft?.activeMacroId || '',
    overlayIds: existingDraft?.overlayIds ? [...existingDraft.overlayIds] : [],
    fractalTreeNodes: existingDraft?.fractalTreeNodes ? [...existingDraft.fractalTreeNodes] : [],
    activeRootNodeId: existingDraft?.activeRootNodeId || '',
    drillStack: existingDraft?.drillStack ? [...existingDraft.drillStack] : [],
    subScenariosByKey: existingDraft?.subScenariosByKey ? { ...existingDraft.subScenariosByKey } : {},
    activeSubIdByKey: existingDraft?.activeSubIdByKey ? { ...existingDraft.activeSubIdByKey } : {},
    showPRZ: existingDraft?.showPRZ ?? true,
    showTMV: existingDraft?.showTMV ?? true,
    overlayFlagsByScenarioId: existingDraft?.overlayFlagsByScenarioId,
    lastAccessedAt: Date.now()
  };
}

function resolveValidTimeframeRange(
  asset: MarketAssetConfig,
  dataByTf: Record<string, Candle[]>,
  requestedHigh?: string,
  requestedLow?: string
): { highTF: string; lowTF: string; noteFa: string } {
  const boundary = FractalEngine.evaluateTimeframeBoundaries(asset.marketType, asset.timeframes, dataByTf);
  const allowedPool = boundary.recommendedTFs.length > 0 ? boundary.recommendedTFs : asset.timeframes;

  let highTF = requestedHigh && allowedPool.includes(requestedHigh) ? requestedHigh : boundary.highestValidTF;
  let lowTF = requestedLow && allowedPool.includes(requestedLow) ? requestedLow : boundary.lowestValidTF;

  // Enforce TSE_IRAN 4-degree / 4H floor strictly
  if (asset.marketType === 'TSE_IRAN' && (lowTF === '1H' || lowTF === '15M')) {
    lowTF = '4H';
  }

  const hiIdx = TF_ORDER.indexOf(highTF);
  const loIdx = TF_ORDER.indexOf(lowTF);
  if (hiIdx !== -1 && loIdx !== -1 && hiIdx > loIdx) {
    highTF = boundary.highestValidTF;
    lowTF = boundary.lowestValidTF;
  }

  const noteFa =
    asset.marketType === 'TSE_IRAN'
      ? `بازه تایم‌فریم بورس تهران با رعایت سقف ۴ درجه روی ${highTF} ← ${lowTF} قفل شد.`
      : `بازه تایم‌فریم تحلیل روی ${highTF} (کلان) تا ${lowTF} (ورود ریز) تأیید شد.`;

  return { highTF, lowTF, noteFa };
}

function auditAndPruneScenarios(
  scenarios: WaveScenario[],
  candles: Candle[],
  opts?: { requireCurrentCoverage?: boolean }
): {
  kept: WaveScenario[];
  pruned: PrunedScenarioRecord[];
} {
  const res = auditAndSelectStrict19SessionScenarios(scenarios, candles, {
    maxKept: 4,
    requireCurrentCoverage: opts?.requireCurrentCoverage ?? true
  });
  return { kept: res.kept, pruned: res.pruned };
}

function buildRootFractalNodes(scenarios: WaveScenario[], highCandles: Candle[]): FractalNode[] {
  return scenarios.map(sc => {
    const firstV = sc.vertices[0];
    const lastV = sc.vertices[sc.vertices.length - 1];
    const hardValid = sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
    return {
      id: `node_${sc.id}`,
      scenarioId: sc.id,
      scenarioName: sc.name,
      color: sc.color,
      timeframe: sc.timeframe,
      degree: sc.degree,
      patternType: sc.patternType,
      waveLabel: 'ساختار کلان',
      role: 'ROOT',
      startTimestamp: firstV?.timestamp ?? highCandles[0]?.timestamp ?? 0,
      endTimestamp: lastV?.timestamp ?? highCandles[highCandles.length - 1]?.timestamp ?? 0,
      startPrice: firstV?.price ?? 0,
      endPrice: lastV?.price ?? 0,
      vertices: sc.vertices,
      validityScore: sc.validityScore,
      isValid: hardValid,
      children: []
    };
  });
}

function attachChildrenToTree(
  nodes: FractalNode[],
  parentNodeId: string,
  childScenarios: WaveScenario[],
  drillCtx: DrillDownContext,
  stackPath: DrillDownContext[]
): FractalNode[] {
  const mappedChildren: FractalNode[] = childScenarios.map(sc => {
    const hardValid = sc.rulesResults.filter(r => r.type === 'HARD').every(r => r.passed);
    return {
      id: `node_${sc.id}`,
      scenarioId: sc.id,
      scenarioName: sc.name,
      color: sc.color,
      timeframe: sc.timeframe,
      degree: sc.degree,
      patternType: sc.patternType,
      waveLabel: drillCtx.waveLabel,
      role: drillCtx.role,
      startTimestamp: drillCtx.startTimestamp,
      endTimestamp: drillCtx.endTimestamp,
      startPrice: drillCtx.startPrice,
      endPrice: drillCtx.endPrice,
      vertices: sc.vertices,
      validityScore: sc.validityScore,
      isValid: hardValid,
      parentId: parentNodeId,
      drillKey: drillCtx.nodeId,
      drillStackPath: stackPath,
      children: []
    };
  });

  const visit = (list: FractalNode[]): FractalNode[] =>
    list.map(node => {
      if (node.id === parentNodeId || node.drillKey === parentNodeId) {
        const preservedOtherLegs = node.children.filter(c => c.drillKey !== drillCtx.nodeId);
        return {
          ...node,
          children: [...preservedOtherLegs, ...mappedChildren]
        };
      }
      if (node.children.length > 0) {
        return { ...node, children: visit(node.children) };
      }
      return node;
    });

  return visit(nodes);
}

/**
 * Runs the COMPLETE end-to-end AI -> Wizard Autopilot:
 * Step 1 Timeframes -> Step 1 Absolute Bottom -> Step 2 Macro Scenarios ->
 * Strict Pruning of Invalid Scenarios -> Step 3 Fractal Tree & Multi-Level Sub-Waves -> Final Conclusion.
 */
export function runAiWizardFullAutopilot(
  asset: MarketAssetConfig,
  dataByTf: Record<string, Candle[]>,
  existingDraft?: WizardAssetDraftPayload | null,
  forecast?: MultiTimeframeForecastDto | null,
  source: AiWizardSyncEvent['source'] = 'AI_AUTOPILOT',
  options?: { highestTF?: string; lowestTF?: string; bottomPrice?: number; enterDrilledView?: boolean }
): WizardSyncMutationResult {
  const events: AiWizardSyncEvent[] = [];
  const base = buildBaseDraft(asset, dataByTf, existingDraft);
  const boundary = FractalEngine.evaluateTimeframeBoundaries(asset.marketType, asset.timeframes, dataByTf);

  // 1. Timeframes
  const { highTF, lowTF, noteFa } = resolveValidTimeframeRange(
    asset,
    dataByTf,
    options?.highestTF,
    options?.lowestTF
  );
  const highCandles = dataByTf[highTF] || dataByTf[asset.timeframes[0]] || [];

  events.push({
    id: makeEventId('ev_tf'),
    assetId: asset.id,
    timestamp: Date.now(),
    stage: 'TIMEFRAMES',
    stepTarget: 1,
    titleFa: `تعیین مرزهای تایم‌فریم (${highTF} تا ${lowTF})`,
    detailFa: noteFa,
    source
  });

  // 2. Absolute Bottom
  let bottom = findAutoAbsoluteBottomForCandles(highCandles);
  if (typeof options?.bottomPrice === 'number' && options.bottomPrice > 0 && highCandles.length > 0) {
    let closestIdx = 0;
    let minDiff = Infinity;
    highCandles.forEach((c, idx) => {
      const d = Math.abs(c.low - options.bottomPrice!);
      if (d < minDiff) {
        minDiff = d;
        closestIdx = idx;
      }
    });
    bottom = {
      label: '0 (کف مطلق)',
      price: highCandles[closestIdx].low,
      timestamp: highCandles[closestIdx].timestamp,
      candleIndex: closestIdx,
      isConfirmed: true
    };
  }

  events.push({
    id: makeEventId('ev_bot'),
    assetId: asset.id,
    timestamp: Date.now() + 1,
    stage: 'BOTTOM',
    stepTarget: 1,
    titleFa: `ثبت کف مطلق در تایم‌فریم ${highTF}`,
    detailFa: `کف ساختاری روی قیمت ${bottom.price.toLocaleString('en-US')} (کندل #${bottom.candleIndex}) به‌عنوان نقطه شروع موج‌شماری ثبت شد.`,
    source
  });

  // 3. Generate Macro Scenarios + Prune Invalid Ones
  const macroDegree = getDegreeForTimeframe(highTF);
  const rawMacro = RulesEngine.generateCandidateScenarios(
    highCandles,
    highTF,
    macroDegree,
    bottom.candleIndex,
    'ROOT',
    'BULLISH'
  );
  const { kept: keptMacro, pruned: prunedMacro } = auditAndPruneScenarios(rawMacro, highCandles, {
    requireCurrentCoverage: true
  });
  const primaryMacro = keptMacro[0];

  events.push({
    id: makeEventId('ev_macro'),
    assetId: asset.id,
    timestamp: Date.now() + 2,
    stage: 'MACRO_SCENARIOS',
    stepTarget: 2,
    titleFa: `استخراج ${rawMacro.length} سناریوی تایم‌فریم بالا (${highTF})`,
    detailFa: primaryMacro
      ? `سناریوی برتر «${primaryMacro.name}» با اعتبار ${primaryMacro.validityScore}٪ و اطمینان ${primaryMacro.confidenceScore}٪ به عنوان مسیر اصلی فعال شد.`
      : 'سناریوهای کلان در گام ۲ آماده بررسی هستند.',
    source
  });

  if (prunedMacro.length > 0) {
    events.push({
      id: makeEventId('ev_prune'),
      assetId: asset.id,
      timestamp: Date.now() + 3,
      stage: 'PRUNE_INVALID',
      stepTarget: 2,
      titleFa: `حذف و پالایش ${prunedMacro.length} سناریوی نامناسب`,
      detailFa: `سناریوهای دارای نقض قانون یا اعتبار پایین حذف شدند و ${keptMacro.length} سناریوی معتبر در ویزارد باقی ماند.`,
      source,
      prunedScenarios: prunedMacro
    });
  }

  // 4. Step 3 Fractal Tree & Automatic Lower-Timeframe Sub-Wave Drill-Down (up to 2 levels down!)
  let treeNodes = buildRootFractalNodes(keptMacro, highCandles);
  const activeRootNodeId = primaryMacro ? `node_${primaryMacro.id}` : '';
  const drillStack: DrillDownContext[] = [];
  const subScenariosByKey: Record<string, WaveScenario[]> = {};
  const activeSubIdByKey: Record<string, string> = {};
  let totalSubPruned = 0;

  if (primaryMacro && primaryMacro.vertices.length >= 2) {
    let parentNodeId = activeRootNodeId;
    let parentScenario = primaryMacro;
    const lowestIdx = TF_ORDER.indexOf(lowTF);

    // Drill up to 2 progressive lower timeframes along the active/latest wave leg
    for (let depth = 0; depth < 2; depth++) {
      const currentIdx = TF_ORDER.indexOf(parentScenario.timeframe);
      if (currentIdx === -1 || lowestIdx === -1 || currentIdx >= lowestIdx) break;
      const targetTF =
        TF_ORDER.slice(currentIdx + 1, lowestIdx + 1).find(tf => boundary.recommendedTFs.includes(tf)) ||
        getLowerTimeframe(parentScenario.timeframe);
      if (!targetTF) break;

      const targetIdx = TF_ORDER.indexOf(targetTF);
      const currentDegLevel = DEGREE_CONFIGS[parentScenario.degree].level;
      if (targetIdx > lowestIdx || currentDegLevel >= asset.maxAllowedDegree) break;

      const legIndex = Math.max(0, parentScenario.vertices.length - 2);
      const vStart = parentScenario.vertices[legIndex];
      const vEnd = parentScenario.vertices[legIndex + 1];
      if (!vStart || !vEnd) break;

      const legLabel = `موج ${vStart.label}→${vEnd.label}`;
      const role = inferWaveRole(vEnd.label, parentScenario.patternType, legIndex, parentScenario);
      const direction = vEnd.price >= vStart.price ? 'BULLISH' : 'BEARISH';
      const targetDegree = getLowerDegree(parentScenario.degree);
      const key = `${parentNodeId}__${parentScenario.id}__leg${legIndex}__${targetTF}`;

      const startTs = Math.min(vStart.timestamp, vEnd.timestamp);
      const endTs = Math.max(vStart.timestamp, vEnd.timestamp);
      if (!Number.isFinite(startTs) || !Number.isFinite(endTs) || endTs <= startTs) break;

      const drillCtx: DrillDownContext = {
        nodeId: key,
        parentScenarioId: parentScenario.id,
        parentScenarioName: parentScenario.name,
        parentTimeframe: parentScenario.timeframe,
        targetTimeframe: targetTF,
        waveLabel: legLabel,
        role,
        direction,
        startTimestamp: startTs,
        endTimestamp: endTs,
        startPrice: vStart.price,
        endPrice: vEnd.price,
        degree: targetDegree,
        legIndex
      };

      // ALWAYS use the exact same window-sliced candle source that WizardWorkspace renders via useLiveWindowCandles
      // so vertex candleIndex coordinates match the chart 1-to-1 and never clip off-screen or collapse to 1 bar.
      const legCandles = getRealOrFallbackCandles(asset.id, targetTF, 120, {
        startTs: drillCtx.startTimestamp,
        endTs: drillCtx.endTimestamp
      });
      if (legCandles.length < 10) break;

      const { startIdx, endIdx } = resolveWindowCandleBounds(
        legCandles,
        drillCtx.startTimestamp,
        drillCtx.endTimestamp
      );
      if (endIdx - startIdx < 4) break;

      const rawSubs = RulesEngine.generateCandidateScenarios(
        legCandles,
        targetTF,
        targetDegree,
        startIdx,
        role,
        direction,
        parentNodeId,
        legLabel,
        endIdx
      );

      const alignedSubs = alignAndRevalidateSubwaveScenarios({
        rawScenarios: rawSubs,
        startIdx,
        endIdx,
        candles: legCandles,
        role,
        direction,
        waveLabel: legLabel,
        parentStartPrice: vStart.price,
        parentEndPrice: vEnd.price,
        parentNodeId,
        strictRoleIsolation: true
      });

      const { kept: keptSubs, pruned: prunedSubs } = auditAndPruneScenarios(alignedSubs, legCandles, {
        requireCurrentCoverage: false
      });
      totalSubPruned += prunedSubs.length;
      if (keptSubs.length === 0) break;

      drillStack.push(drillCtx);
      subScenariosByKey[key] = keptSubs;
      activeSubIdByKey[key] = keptSubs[0].id;
      treeNodes = attachChildrenToTree(treeNodes, parentNodeId, keptSubs, drillCtx, [...drillStack]);

      parentNodeId = key;
      parentScenario = keptSubs[0];
    }

    if (drillStack.length > 0) {
      const chainLabel = drillStack.map(d => `${d.targetTimeframe} (${d.waveLabel})`).join(' ← ');
      events.push({
        id: makeEventId('ev_sub'),
        assetId: asset.id,
        timestamp: Date.now() + 4,
        stage: 'FRACTAL_SUBWAVES',
        stepTarget: 3,
        titleFa: `ساخت درخت فرکتالی و ریزشدن تا ${drillStack[drillStack.length - 1].targetTimeframe}`,
        detailFa: `ساختار ریزموج‌ها در مسیر ${chainLabel} با ایزولاسیون کامل والد/فرزند تولید${totalSubPruned > 0 ? ` و ${totalSubPruned} زیرسناریوی نامعتبر حذف` : ''} شد.`,
        source
      });
    }
  }

  // 5. Final Conclusion Event
  if (forecast) {
    events.push({
      id: makeEventId('ev_concl'),
      assetId: asset.id,
      timestamp: Date.now() + 5,
      stage: 'CONCLUSION',
      stepTarget: drillStack.length > 0 ? 3 : 2,
      titleFa: `نتیجه‌گیری نهایی: ${forecast.consensus.overallSignalFa} (هم‌راستایی ${forecast.consensus.alignmentPct}٪)`,
      detailFa: `${forecast.consensus.macroBiasFa} · ${forecast.consensus.microTimingFa}`,
      source
    });
  }

  // Keep Wizard landed on Step 3 Root Macro View (drillStack: []) by default after FULL_AUTOPILOT
  // so the user immediately sees the full macro wave count + projected sub-waves + populated fractal tree
  // and can click any sub-wave branch in the tree to enter its verified lower-TF window.
  const landInSubDrill = Boolean(options?.enterDrilledView && drillStack.length > 0);
  const nextDraft: WizardAssetDraftPayload = {
    ...base,
    step: keptMacro.length > 0 ? (drillStack.length > 0 ? 3 : 2) : 1,
    step1Phase: 'BOTTOM',
    step1TimeframesConfirmed: true,
    confirmedHighestTF: highTF,
    confirmedLowestTF: lowTF,
    previewTF: highTF,
    isInspectingLowerWindow: false,
    absoluteBottom: bottom,
    macroScenarios: keptMacro,
    activeMacroId: primaryMacro?.id || '',
    overlayIds: keptMacro.slice(1, 3).map(s => s.id),
    fractalTreeNodes: treeNodes,
    activeRootNodeId,
    drillStack: landInSubDrill ? drillStack : [],
    subScenariosByKey,
    activeSubIdByKey,
    showPRZ: true,
    showTMV: true,
    lastAccessedAt: Date.now()
  };

  return {
    draft: nextDraft,
    events,
    prunedCount: prunedMacro.length + totalSubPruned
  };
}

/**
 * Applies a single AI Wizard command (from Chatbot tool call or interactive AI UI button)
 * directly onto the live Wizard draft for the active asset.
 */
export function applyAiWizardCommand(
  command: AiWizardSyncCommand,
  asset: MarketAssetConfig,
  dataByTf: Record<string, Candle[]>,
  existingDraft?: WizardAssetDraftPayload | null,
  forecast?: MultiTimeframeForecastDto | null,
  source: AiWizardSyncEvent['source'] = 'AI_CHAT'
): WizardSyncMutationResult {
  if (command.action === 'FULL_AUTOPILOT') {
    return runAiWizardFullAutopilot(asset, dataByTf, existingDraft, forecast, source, {
      highestTF: command.highestTF,
      lowestTF: command.lowestTF,
      bottomPrice: command.bottomPrice
    });
  }

  const base = buildBaseDraft(asset, dataByTf, existingDraft);
  const events: AiWizardSyncEvent[] = [];

  if (command.action === 'SET_TIMEFRAMES') {
    const { highTF, lowTF, noteFa } = resolveValidTimeframeRange(
      asset,
      dataByTf,
      command.highestTF,
      command.lowestTF
    );
    const highCandles = dataByTf[highTF] || dataByTf[asset.timeframes[0]] || [];
    const nextDraft: WizardAssetDraftPayload = {
      ...base,
      step: 1,
      step1Phase: 'BOTTOM',
      step1TimeframesConfirmed: true,
      confirmedHighestTF: highTF,
      confirmedLowestTF: lowTF,
      previewTF: highTF,
      absoluteBottom: findAutoAbsoluteBottomForCandles(highCandles),
      lastAccessedAt: Date.now()
    };
    events.push({
      id: makeEventId('ev_tf'),
      assetId: asset.id,
      timestamp: Date.now(),
      stage: 'TIMEFRAMES',
      stepTarget: 1,
      titleFa: `به‌روزرسانی بازه تایم‌فریم ویزارد (${highTF} ← ${lowTF})`,
      detailFa: command.reasonFa || noteFa,
      source
    });
    return { draft: nextDraft, events, prunedCount: 0 };
  }

  if (command.action === 'SET_BOTTOM') {
    const highCandles = dataByTf[base.confirmedHighestTF] || dataByTf[asset.timeframes[0]] || [];
    let bottom = findAutoAbsoluteBottomForCandles(highCandles);
    if (typeof command.bottomPrice === 'number' && command.bottomPrice > 0 && highCandles.length > 0) {
      let bestIdx = 0;
      let minDiff = Infinity;
      highCandles.forEach((c, idx) => {
        const diff = Math.abs(c.low - command.bottomPrice!);
        if (diff < minDiff) {
          minDiff = diff;
          bestIdx = idx;
        }
      });
      bottom = {
        label: '0 (کف مطلق)',
        price: highCandles[bestIdx].low,
        timestamp: highCandles[bestIdx].timestamp,
        candleIndex: bestIdx,
        isConfirmed: true
      };
    }
    const nextDraft: WizardAssetDraftPayload = {
      ...base,
      step: 1,
      step1Phase: 'BOTTOM',
      step1TimeframesConfirmed: true,
      absoluteBottom: bottom,
      lastAccessedAt: Date.now()
    };
    events.push({
      id: makeEventId('ev_bot'),
      assetId: asset.id,
      timestamp: Date.now(),
      stage: 'BOTTOM',
      stepTarget: 1,
      titleFa: `ثبت کف مطلق روی ${bottom.price.toLocaleString('en-US')}`,
      detailFa: command.reasonFa || `کف مطلق در تایم‌فریم ${base.confirmedHighestTF} به‌روزرسانی شد.`,
      source
    });
    return { draft: nextDraft, events, prunedCount: 0 };
  }

  if (command.action === 'GENERATE_MACRO') {
    const highCandles = dataByTf[base.confirmedHighestTF] || dataByTf[asset.timeframes[0]] || [];
    const deg = getDegreeForTimeframe(base.confirmedHighestTF);
    const rawMacro = RulesEngine.generateCandidateScenarios(
      highCandles,
      base.confirmedHighestTF,
      deg,
      base.absoluteBottom.candleIndex,
      'ROOT',
      'BULLISH'
    );
    const { kept, pruned } = auditAndPruneScenarios(rawMacro, highCandles, {
      requireCurrentCoverage: true
    });
    const nextDraft: WizardAssetDraftPayload = {
      ...base,
      step: 2,
      step1Phase: 'BOTTOM',
      step1TimeframesConfirmed: true,
      macroScenarios: kept,
      activeMacroId: kept[0]?.id || '',
      overlayIds: kept.slice(1, 3).map(s => s.id),
      fractalTreeNodes: buildRootFractalNodes(kept, highCandles),
      activeRootNodeId: kept[0] ? `node_${kept[0].id}` : '',
      lastAccessedAt: Date.now()
    };
    events.push({
      id: makeEventId('ev_macro'),
      assetId: asset.id,
      timestamp: Date.now(),
      stage: 'MACRO_SCENARIOS',
      stepTarget: 2,
      titleFa: `تولید و همگام‌سازی ${kept.length} سناریوی معتبر کلان`,
      detailFa: command.reasonFa || `سناریوهای تایم‌فریم ${base.confirmedHighestTF} ساخته و پالایش شدند.`,
      source,
      prunedScenarios: pruned.length > 0 ? pruned : undefined
    });
    return { draft: nextDraft, events, prunedCount: pruned.length };
  }

  if (command.action === 'PRUNE_INVALID') {
    if (base.macroScenarios.length === 0) {
      return runAiWizardFullAutopilot(asset, dataByTf, existingDraft, forecast, source);
    }
    const highCandles = dataByTf[base.confirmedHighestTF] || dataByTf[asset.timeframes[0]] || [];
    const { kept, pruned } = auditAndPruneScenarios(base.macroScenarios, highCandles, {
      requireCurrentCoverage: true
    });
    const nextSubMap: Record<string, WaveScenario[]> = {};
    const nextActiveSub: Record<string, string> = { ...base.activeSubIdByKey };
    let subPrunedCount = 0;

    for (const [k, list] of Object.entries(base.subScenariosByKey)) {
      const tfCandles = list[0] ? dataByTf[list[0].timeframe] || highCandles : highCandles;
      const subRes = auditAndPruneScenarios(list, tfCandles, { requireCurrentCoverage: false });
      nextSubMap[k] = subRes.kept;
      subPrunedCount += subRes.pruned.length;
      if (subRes.kept[0] && !subRes.kept.some(s => s.id === nextActiveSub[k])) {
        nextActiveSub[k] = subRes.kept[0].id;
      }
    }

    const keptActive = kept.some(s => s.id === base.activeMacroId) ? base.activeMacroId : kept[0]?.id || '';
    const nextDraft: WizardAssetDraftPayload = {
      ...base,
      step: base.step === 1 ? 2 : base.step,
      macroScenarios: kept,
      activeMacroId: keptActive,
      overlayIds: base.overlayIds.filter(id => kept.some(s => s.id === id)),
      fractalTreeNodes:
        base.fractalTreeNodes.length > 0
          ? base.fractalTreeNodes.filter(n => kept.some(s => s.id === n.scenarioId))
          : buildRootFractalNodes(kept, highCandles),
      subScenariosByKey: nextSubMap,
      activeSubIdByKey: nextActiveSub,
      lastAccessedAt: Date.now()
    };

    events.push({
      id: makeEventId('ev_prune'),
      assetId: asset.id,
      timestamp: Date.now(),
      stage: 'PRUNE_INVALID',
      stepTarget: nextDraft.step,
      titleFa:
        pruned.length + subPrunedCount > 0
          ? `پاک‌سازی ${pruned.length + subPrunedCount} سناریوی نامناسب در ویزارد`
          : 'ممیزی کامل سناریوهای ویزارد (همه معتبر هستند)',
      detailFa:
        command.reasonFa ||
        (pruned.length > 0
          ? `${pruned.length} سناریوی کلان نامعتبر حذف شد و ${kept.length} سناریوی استاندارد حفظ گردید.`
          : 'تمامی سناریوهای فعلی ویزارد با قوانین سه‌گانه و نسبت‌های الیوت پیشرفته منطبق هستند.'),
      source,
      prunedScenarios: pruned.length > 0 ? pruned : undefined
    });
    return { draft: nextDraft, events, prunedCount: pruned.length + subPrunedCount };
  }

  if (command.action === 'DRILL_SUBWAVES') {
    const full = runAiWizardFullAutopilot(asset, dataByTf, existingDraft, forecast, source, {
      enterDrilledView: true
    });
    return full;
  }

  if (command.action === 'SELECT_SCENARIO' && command.scenarioNameOrId && base.macroScenarios.length > 0) {
    const needle = command.scenarioNameOrId.toLowerCase();
    const match = base.macroScenarios.find(
      s => s.id.toLowerCase() === needle || s.name.toLowerCase().includes(needle) || s.patternType.toLowerCase().includes(needle)
    );
    if (match) {
      const nextDraft: WizardAssetDraftPayload = {
        ...base,
        step: base.step === 1 ? 2 : base.step,
        macroScenarios: base.macroScenarios.map(s => ({ ...s, isPrimary: s.id === match.id })),
        activeMacroId: match.id,
        activeRootNodeId: `node_${match.id}`,
        lastAccessedAt: Date.now()
      };
      events.push({
        id: makeEventId('ev_sel'),
        assetId: asset.id,
        timestamp: Date.now(),
        stage: 'MACRO_SCENARIOS',
        stepTarget: nextDraft.step,
        titleFa: `انتخاب سناریوی اصلی «${match.name}»`,
        detailFa: command.reasonFa || `سناریوی فعال در ویزارد به «${match.name}» تغییر یافت.`,
        source
      });
      return { draft: nextDraft, events, prunedCount: 0 };
    }
  }

  if (command.action === 'JUMP_STEP' && command.targetStep) {
    const nextDraft: WizardAssetDraftPayload = {
      ...base,
      step: command.targetStep,
      lastAccessedAt: Date.now()
    };
    events.push({
      id: makeEventId('ev_jump'),
      assetId: asset.id,
      timestamp: Date.now(),
      stage: command.targetStep === 1 ? 'TIMEFRAMES' : command.targetStep === 2 ? 'MACRO_SCENARIOS' : 'FRACTAL_SUBWAVES',
      stepTarget: command.targetStep,
      titleFa: `انتقال ویزارد به گام ${command.targetStep}`,
      detailFa: command.reasonFa || `مرحله فعال ویزارد روی گام ${command.targetStep} تنظیم شد.`,
      source
    });
    return { draft: nextDraft, events, prunedCount: 0 };
  }

  return { draft: base, events, prunedCount: 0 };
}

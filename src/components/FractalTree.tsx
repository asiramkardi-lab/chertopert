/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Complete Interactive Fractal Tree Component
 * Renders the full multi-scenario, multi-depth Elliott Wave forest across ALL scenarios
 * and ALL wave legs (drilled sub-scenarios + canonical Elliott sub-wave blueprints)
 * using InteractiveElliottTree (Structured SVG-Connector Outliner + Spatial Graph).
 */

import React, { useMemo, useState } from 'react';
import {
  Candle,
  PatternFamily,
  ScenarioChartOverlayFlags,
  TreeHoverHighlight,
  WaveDegree,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import { DEGREE_CONFIGS, FractalEngine } from '../engine/fractalEngine';
import { RulesEngine, ValidationSummary } from '../engine/rulesEngine';
import {
  buildCompleteElliottTree,
  ElliottTreeLegBranch,
  ElliottTreeScenarioNode
} from '../engine/fractalTreeBuilder';
import { InteractiveElliottTree } from './InteractiveElliottTree';
import {
  GitBranch,
  PlusCircle,
  ArrowUpCircle,
  ShieldAlert,
  CheckCircle2
} from 'lucide-react';

export interface LiveStudioTreeContext {
  rootScenarios: WaveScenario[];
  activeRootScenarioId: string;
  subScenariosByKey: Record<string, WaveScenario[]>;
  activeSubIdByKey: Record<string, string>;
  drillStack: Array<{
    key: string;
    waveLabel: string;
    targetTimeframe: string;
    parentScenarioId: string;
    legIndex?: number;
    role: string;
  }>;
  candlesByTf?: Record<string, Candle[]>;
  lowestValidTimeframe?: string;
  maxAllowedDegree?: number;
  onJumpToLevel?: (levelIdx: number) => void;
  onSelectRootScenario?: (scenarioId: string) => void;
  onJumpToNode?: (node: ElliottTreeScenarioNode) => void;
  onDrillNodeLeg?: (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => void;
  onHoverScenario?: (scenarioId: string | null) => void;
  onHoverLeg?: (legIndex: number | null, scenarioId?: string) => void;
  onHoverTreeNode?: (payload: TreeHoverHighlight | null) => void;
  onSelectTreeLeg?: (
    node: ElliottTreeScenarioNode,
    leg: ElliottTreeLegBranch,
    highlight: TreeHoverHighlight
  ) => void;
  selectedHighlightNodeId?: string | null;
  showSubWaves?: boolean;
  onToggleShowSubWaves?: () => void;
  onApplyPattern?: (pattern: PatternFamily, scenarioId: string) => void;
  onApplyVertices?: (vertices: WaveVertex[], scenarioId: string) => void;
  onValidateScenario?: (scenarioId: string, summary: ValidationSummary) => void;
  onOpenConfirmationReport?: (scenarioId: string) => void;
}

interface FractalTreeProps {
  currentDegree: WaveDegree;
  onSelectDegree: (degree: WaveDegree) => void;
  activeScenario: WaveScenario;
  onBranchScenario: (branchName: string, degree: WaveDegree) => void;
  candles?: Candle[];
  marketType?: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  onPromoteDegree?: (scenarioId?: string) => void;
  liveTreeContext?: LiveStudioTreeContext;
  assetLabel?: string;
  onOpenConfirmationReport?: (scenarioId: string) => void;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  onHoverTreeNode?: (payload: TreeHoverHighlight | null) => void;
  onSelectTreeLeg?: (
    node: ElliottTreeScenarioNode,
    leg: ElliottTreeLegBranch,
    highlight: TreeHoverHighlight
  ) => void;
  selectedHighlightNodeId?: string | null;
  showSubWaves?: boolean;
  onToggleShowSubWaves?: () => void;
}

export const FractalTree: React.FC<FractalTreeProps> = ({
  currentDegree,
  onSelectDegree,
  activeScenario,
  onBranchScenario,
  candles = [],
  marketType = 'CRYPTO',
  onPromoteDegree,
  liveTreeContext,
  assetLabel,
  onOpenConfirmationReport,
  overlayFlagsByScenarioId,
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  onHoverTreeNode,
  onSelectTreeLeg,
  selectedHighlightNodeId,
  showSubWaves,
  onToggleShowSubWaves
}) => {
  const [validationReportsById, setValidationReportsById] = useState<Record<string, ValidationSummary>>({});

  const degreeCap = useMemo(
    () => FractalEngine.assignDegrees(4, activeScenario.timeframe || '1D', marketType),
    [activeScenario.timeframe, marketType]
  );

  const promotionOpp = useMemo(
    () => FractalEngine.detectDegreePromotionOpportunity(activeScenario, candles),
    [activeScenario, candles]
  );

  const activeTerminalCheck = useMemo(() => {
    const flatCheck = RulesEngine.FlatPatternValidator(
      activeScenario.patternType,
      activeScenario.vertices,
      activeScenario.direction,
      candles
    );
    return RulesEngine.MarketTerminalValidator(
      activeScenario.patternType,
      activeScenario.vertices,
      candles,
      flatCheck.flag
    );
  }, [activeScenario, candles]);

  const forest = useMemo(() => {
    const roots =
      liveTreeContext?.rootScenarios && liveTreeContext.rootScenarios.length > 0
        ? liveTreeContext.rootScenarios
        : [activeScenario];

    return buildCompleteElliottTree({
      rootScenarios: roots,
      activeRootScenarioId: liveTreeContext?.activeRootScenarioId || activeScenario.id,
      subScenariosByKey: liveTreeContext?.subScenariosByKey || {},
      activeSubIdByKey: liveTreeContext?.activeSubIdByKey || {},
      drillStack: liveTreeContext?.drillStack || [],
      activeSubScenarioId: activeScenario.id,
      marketType,
      confirmedLowestTF: liveTreeContext?.lowestValidTimeframe,
      maxAllowedDegree: liveTreeContext?.maxAllowedDegree ?? degreeCap.maxAllowed,
      candles,
      candlesByTf: liveTreeContext?.candlesByTf
    });
  }, [
    liveTreeContext?.rootScenarios,
    liveTreeContext?.activeRootScenarioId,
    liveTreeContext?.subScenariosByKey,
    liveTreeContext?.activeSubIdByKey,
    liveTreeContext?.drillStack,
    liveTreeContext?.lowestValidTimeframe,
    liveTreeContext?.maxAllowedDegree,
    liveTreeContext?.candlesByTf,
    activeScenario,
    marketType,
    degreeCap.maxAllowed,
    candles
  ]);

  const handleSelectScenarioNode = (node: ElliottTreeScenarioNode) => {
    if (liveTreeContext?.onJumpToNode) {
      liveTreeContext.onJumpToNode(node);
      return;
    }
    if (node.depth === 0) {
      liveTreeContext?.onJumpToLevel?.(-1);
      liveTreeContext?.onSelectRootScenario?.(node.scenarioId);
      onSelectDegree(node.degree);
    }
  };

  const handleDrillLeg = (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => {
    if (liveTreeContext?.onDrillNodeLeg) {
      liveTreeContext.onDrillNodeLeg(parentNode, leg);
    }
  };

  const handleValidateNode = (node: ElliottTreeScenarioNode) => {
    const targetCandles =
      (liveTreeContext?.candlesByTf && liveTreeContext.candlesByTf[node.timeframe]) || candles;
    const summary = RulesEngine.validateStructure(
      node.patternType,
      node.scenario.vertices,
      node.scenario.direction,
      node.parentRole,
      node.parentWaveLabel,
      targetCandles
    );
    setValidationReportsById(prev => ({ ...prev, [node.scenarioId]: summary }));
    liveTreeContext?.onValidateScenario?.(node.scenarioId, summary);
  };

  return (
    <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm dark:shadow-xl flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="w-4.5 h-4.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 className="text-[13px] font-bold text-slate-900 dark:text-white truncate">درخت فرکتالی جامع امواج</h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10.5px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
            سقف {degreeCap.maxAllowed} درجه ({activeScenario.timeframe})
          </span>
        </div>
      </div>

      {/* MarketTerminalValidator Visual Warning for Active Scenario */}
      {activeTerminalCheck.isFlatAtMarketEnd && activeTerminalCheck.flag && (
        <div
          data-testid="fractal-tree-market-terminal-banner"
          className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-500/45 text-[11px] text-rose-900 dark:text-rose-100 space-y-1"
        >
          <div className="flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-200">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{activeTerminalCheck.flag.warningLabelFa}</span>
          </div>
          <p className="text-[10.5px] text-rose-800/90 dark:text-rose-200/90 leading-relaxed">
            {activeTerminalCheck.flag.countingPriorityNoteFa}
          </p>
        </div>
      )}

      {/* Compact Market Cap & Degree Selector Strip */}
      <div className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex flex-col gap-1.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 min-w-0">
            {marketType === 'TSE_IRAN' ? (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <span className="truncate">
              {marketType === 'TSE_IRAN'
                ? 'مرز توقف بورس ایران: سقف درجه ۴'
                : `درجه فعال: ${DEGREE_CONFIGS[currentDegree].nameFa}`}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onBranchScenario('انشعاب فرکتالی جدید', currentDegree)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-100 dark:hover:bg-indigo-600/35 border border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-200 text-[10px] font-semibold shrink-0 transition-colors"
          >
            <PlusCircle className="w-3 h-3" />
            <span>انشعاب سناریو</span>
          </button>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">{degreeCap.reasonFa}</p>
      </div>

      {/* Degree Promotion Detector (Session 3.6) */}
      {promotionOpp.canPromoteDegree && (
        <div
          className={`px-2.5 py-2 rounded-xl border space-y-1.5 ${
            promotionOpp.shouldPromote
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/50 text-amber-900 dark:text-amber-100'
              : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-bold">
              <ArrowUpCircle
                className={`w-3.5 h-3.5 shrink-0 ${promotionOpp.shouldPromote ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-400'}`}
              />
              <span>ارتقاء درجه امواج (قانون ۳-۶)</span>
            </div>
            {onPromoteDegree && (
              <button
                type="button"
                onClick={() => onPromoteDegree(activeScenario.id)}
                className={`py-0.5 px-2 rounded-md text-[10px] font-bold transition-colors ${
                  promotionOpp.shouldPromote
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                }`}
              >
                {DEGREE_CONFIGS[promotionOpp.fromDegree].symbolPrefix} ← {DEGREE_CONFIGS[promotionOpp.toDegree].symbolPrefix}
              </button>
            )}
          </div>
          <p className="text-[10px] leading-relaxed opacity-85">{promotionOpp.reasonFa}</p>
        </div>
      )}

      {/* Full Interactive Elliott Fractal Forest (All Scenarios + All Wave Legs + Recursive Sub-Branches + Spatial Graph) */}
      <InteractiveElliottTree
        forest={forest}
        activeScenarioId={activeScenario.id}
        onSelectScenarioNode={handleSelectScenarioNode}
        onDrillLeg={handleDrillLeg}
        onHoverScenario={liveTreeContext?.onHoverScenario}
        onHoverLeg={(legIdx, scId) => liveTreeContext?.onHoverLeg?.(legIdx, scId)}
        onHoverTreeNode={onHoverTreeNode || liveTreeContext?.onHoverTreeNode}
        onSelectTreeLeg={onSelectTreeLeg || liveTreeContext?.onSelectTreeLeg}
        selectedHighlightNodeId={selectedHighlightNodeId ?? liveTreeContext?.selectedHighlightNodeId}
        showSubWaves={showSubWaves ?? liveTreeContext?.showSubWaves}
        onToggleShowSubWaves={onToggleShowSubWaves || liveTreeContext?.onToggleShowSubWaves}
        onValidateScenario={handleValidateNode}
        onOpenConfirmationReport={
          onOpenConfirmationReport || liveTreeContext?.onOpenConfirmationReport
            ? node => {
                (onOpenConfirmationReport || liveTreeContext?.onOpenConfirmationReport)?.(node.scenarioId);
              }
            : undefined
        }
        validationReportsById={validationReportsById}
        onCloseValidation={scId =>
          setValidationReportsById(prev => {
            const next = { ...prev };
            delete next[scId];
            return next;
          })
        }
        onApplyPattern={(pattern, scId) => {
          liveTreeContext?.onApplyPattern?.(pattern, scId);
        }}
        onApplyVertices={(verts, scId) => {
          liveTreeContext?.onApplyVertices?.(verts, scId);
        }}
        candles={candles}
        candlesByTf={liveTreeContext?.candlesByTf}
        overlayFlagsByScenarioId={overlayFlagsByScenarioId}
        onToggleScenarioOverlay={onToggleScenarioOverlay}
        onResetScenarioOverlays={onResetScenarioOverlays}
        testIdPrefix="tree"
        assetLabel={assetLabel}
      />
    </div>
  );
};

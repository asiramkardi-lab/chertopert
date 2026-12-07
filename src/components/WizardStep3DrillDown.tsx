/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Wizard Step 3: Recursive Fractal Tree, Bijective Leg-to-Subbranch Mapping,
 * Multi-Timeframe Drill-Down, Independent Per-Scenario Validation, and Final-Step Target & PRZ/TMV Forecast.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Candle,
  FractalNode,
  DrillDownContext,
  WaveScenario,
  PatternFamily,
  WaveVertex,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS
} from '../types/elliott';
import { RulesEngine, ValidationSummary, PATTERN_LABELS_FA, inferWaveRole } from '../engine/rulesEngine';
import { filterPatternsForRole } from '../engine/fractalSyncEngine';
import { DEGREE_CONFIGS } from '../engine/fractalEngine';
import { getLowerTimeframe } from '../data/sampleMarketData';
import { ChartInteractionMode } from './ChartStudio';
import { RuleDiagnosticsPanel } from './RuleDiagnosticsPanel';
import { PatternValidator } from './PatternValidator';
import { TargetProjectionPanel, TargetProjectionBranchItem } from './TargetProjectionPanel';
import { AnglePenetrationWidget } from './AnglePenetrationWidget';
import { BahariSession1819Panel } from './BahariSession1819Panel';
import { TopDownPipelineAudit } from './TopDownPipelineAudit';
import {
  buildCompleteElliottTree,
  ElliottTreeLegBranch,
  ElliottTreeScenarioNode
} from '../engine/fractalTreeBuilder';
import { InteractiveElliottTree } from './InteractiveElliottTree';
import { WaveConfirmationReportModal } from './WaveConfirmationReportModal';
import { ScenarioQuickToolsBar } from './ScenarioQuickToolsBar';
import { ScenarioDashboardPanel } from './ScenarioDashboardPanel';
import { InlineConfirmationReportPanel } from './InlineConfirmationReportPanel';
import { CollapsibleSection } from './CollapsibleSection';
import { RealtimeScenarioAuditDeck, AuditBranchDescriptor } from './RealtimeScenarioAuditDeck';
import {
  GitBranch,
  ChevronLeft,
  ChevronDown,
  ArrowRight,
  Layers,
  Eye,
  EyeOff,
  Check,
  X,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PenTool,
  Plus,
  Move,
  Trash2,
  Sparkles,
  CornerDownLeft,
  ShieldCheck,
  ClipboardCheck,
  Target,
  TrendingUp,
  TrendingDown,
  ArrowUpLeft,
  Pin,
  Search,
  Copy,
  Pencil,
  Lock,
  Unlock
} from 'lucide-react';

const WIZARD3_LAYER_ITEMS: Array<{ key: keyof ScenarioChartOverlayFlags; label: string }> = [
  { key: 'prz', label: 'PRZ' },
  { key: 'tmv', label: 'TMV' },
  { key: 'fibLayers', label: 'فیبو' },
  { key: 'targets', label: 'اهداف' },
  { key: 'expectedPath', label: 'مسیر' },
  { key: 'patternGuides', label: 'الگو' }
];

const TF_ORDER = ['1M', '1W', '1D', '4H', '1H', '15M'];

interface WizardStep3DrillDownProps {
  confirmedLowestTF: string;
  maxAllowedDegree: number;
  fractalTreeNodes: FractalNode[];
  activeRootNodeId: string;
  onSelectRootNode: (nodeId: string) => void;
  drillStack: DrillDownContext[];
  onDrillIntoLeg: (
    parentNodeId: string,
    parentScenario: WaveScenario,
    legIndex: number,
    baseDrillStack?: DrillDownContext[]
  ) => void;
  onJumpToBreadcrumb: (stackIndex: number) => void; // -1 returns to Level 1
  onJumpToBranch?: (node: FractalNode, rootNodeId: string) => void;
  activeSubScenarios: WaveScenario[];
  activeSubScenarioId: string;
  overlayScenarioIds: string[];
  onSelectSubScenario: (id: string) => void;
  onToggleOverlay: (id: string) => void;
  onToggleKeepSubScenario: (id: string) => void;
  onToggleDiscardSubScenario: (id: string) => void;
  onTogglePin?: (id: string) => void;
  onToggleLock?: (id: string) => void;
  onRenameScenario?: (id: string, newName: string) => void;
  onDuplicateScenario?: (id: string) => void;
  onDeleteScenario?: (id: string) => void;
  onCreateCustomScenario?: (pattern: PatternFamily, customName?: string) => void;
  onPatternChange: (pattern: PatternFamily, targetScenarioId?: string) => void;
  onUpdateVertices: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  interactionMode: ChartInteractionMode;
  onChangeInteractionMode: (mode: ChartInteractionMode) => void;
  onCreateScratchScenario: () => void;
  onBackToStep2: () => void;
  activeLevelScenario: WaveScenario;
  rootScenarios?: WaveScenario[];
  subScenariosByKey?: Record<string, WaveScenario[]>;
  activeSubIdByKey?: Record<string, string>;
  onSelectRootScenario?: (scenarioId: string) => void;
  onJumpToTreeNode?: (node: ElliottTreeScenarioNode) => void;
  onDrillTreeLeg?: (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => void;
  assetSymbol?: string;
  allTreeBranchItems?: TargetProjectionBranchItem[];
  onValidateScenario?: (id: string, summary: ValidationSummary) => void;
  onHoverScenario?: (id: string | null) => void;
  onHoverLeg?: (legIndex: number | null) => void;
  candles?: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  marketType?: 'CRYPTO' | 'TSE_IRAN' | 'COMMODITY' | 'FOREX';
  scenarioOverlayFlags?: ScenarioChartOverlayFlags;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
}

export const WizardStep3DrillDown: React.FC<WizardStep3DrillDownProps> = ({
  confirmedLowestTF,
  maxAllowedDegree,
  fractalTreeNodes,
  activeRootNodeId,
  onSelectRootNode,
  drillStack,
  onDrillIntoLeg,
  onJumpToBreadcrumb,
  onJumpToBranch,
  activeSubScenarios,
  activeSubScenarioId,
  overlayScenarioIds,
  onSelectSubScenario,
  onToggleOverlay,
  onToggleKeepSubScenario,
  onToggleDiscardSubScenario,
  onTogglePin,
  onToggleLock,
  onRenameScenario,
  onDuplicateScenario,
  onDeleteScenario,
  onCreateCustomScenario,
  onPatternChange,
  onUpdateVertices,
  interactionMode,
  onChangeInteractionMode,
  onCreateScratchScenario,
  onBackToStep2,
  activeLevelScenario,
  rootScenarios = [],
  subScenariosByKey = {},
  activeSubIdByKey = {},
  onSelectRootScenario,
  onJumpToTreeNode,
  onDrillTreeLeg,
  assetSymbol,
  allTreeBranchItems = [],
  onValidateScenario,
  onHoverScenario,
  onHoverLeg,
  candles = [],
  candlesByTf,
  marketType = 'CRYPTO',
  scenarioOverlayFlags = DEFAULT_SCENARIO_OVERLAY_FLAGS,
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays
}) => {
  const [subTab, setSubTab] = useState<'DASHBOARD' | 'SCENARIOS' | 'LEGS' | 'TARGETS' | 'EDIT' | 'RULES'>('SCENARIOS');
  const [targetsViewMode, setTargetsViewMode] = useState<'ANGLE_RADAR' | 'PRZ_TMV' | 'SESSION_18_19'>('ANGLE_RADAR');
  const [validationReportsById, setValidationReportsById] = useState<Record<string, ValidationSummary>>({});
  const [expandedNodeIds, setExpandedNodeIds] = useState<Record<string, boolean>>({});
  const [showFullForestInDrill, setShowFullForestInDrill] = useState<boolean>(false);
  const [reportScenarioId, setReportScenarioId] = useState<string | null>(null);
  const [subSearchQuery, setSubSearchQuery] = useState<string>('');
  const [showSubCreateDrawer, setShowSubCreateDrawer] = useState<boolean>(false);
  const [newSubName, setNewSubName] = useState<string>('');
  const [newSubPattern, setNewSubPattern] = useState<PatternFamily>('IDEAL_CYCLE');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedLayersById, setExpandedLayersById] = useState<Record<string, boolean>>({});

  const currentDrill = drillStack.length > 0 ? drillStack[drillStack.length - 1] : null;
  const levelScenariosPool = useMemo(
    () => (currentDrill ? activeSubScenarios : rootScenarios),
    [currentDrill, activeSubScenarios, rootScenarios]
  );
  const auditTreeBranches = useMemo<AuditBranchDescriptor[]>(() => {
    const branches: AuditBranchDescriptor[] = [];
    const seenIds = new Set<string>();
    const currentPoolIds = new Set(levelScenariosPool.map(s => s.id));

    if (allTreeBranchItems.length > 0) {
      for (const item of allTreeBranchItems) {
        if (currentPoolIds.has(item.scenario.id) || seenIds.has(item.scenario.id)) continue;
        seenIds.add(item.scenario.id);
        branches.push({
          scenario: item.scenario,
          timeframe: item.timeframe,
          parentRole: item.parentRole,
          parentWaveLabel: item.parentWaveLabel,
          branchLabel: item.branchPathLabel,
          candlesOverride: item.candlesForBranch
        });
      }
      return branches;
    }

    for (const rootSc of rootScenarios) {
      if (rootSc.isDiscarded || currentPoolIds.has(rootSc.id) || seenIds.has(rootSc.id)) continue;
      seenIds.add(rootSc.id);
      branches.push({
        scenario: rootSc,
        timeframe: rootSc.timeframe,
        parentRole: 'ROOT',
        parentWaveLabel: '',
        branchLabel: `سطح کلان (${rootSc.timeframe})`,
        candlesOverride: candlesByTf?.[rootSc.timeframe] || candles
      });
    }

    for (const list of Object.values(subScenariosByKey)) {
      for (const subSc of list) {
        if (subSc.isDiscarded || currentPoolIds.has(subSc.id) || seenIds.has(subSc.id)) continue;
        seenIds.add(subSc.id);
        branches.push({
          scenario: subSc,
          timeframe: subSc.timeframe,
          parentRole: subSc.parentLegLabel ? inferWaveRole(subSc.parentLegLabel) : 'CORRECTIVE',
          parentWaveLabel: subSc.parentLegLabel || '',
          branchLabel: subSc.parentLegLabel
            ? `شاخه ${subSc.parentLegLabel} (${subSc.timeframe})`
            : `زیرشاخه (${subSc.timeframe})`,
          candlesOverride: candlesByTf?.[subSc.timeframe] || candles
        });
      }
    }
    return branches;
  }, [allTreeBranchItems, levelScenariosPool, rootScenarios, subScenariosByKey, candlesByTf, candles]);

  const subAvailablePatterns = useMemo(
    () => filterPatternsForRole(currentDrill?.role || 'ROOT'),
    [currentDrill?.role]
  );
  const sortedActiveSubScenarios = useMemo(() => {
    const q = subSearchQuery.trim().toLowerCase();
    const list = q
      ? activeSubScenarios.filter(sc => {
          const p = (PATTERN_LABELS_FA[sc.patternType] || sc.patternType).toLowerCase();
          return `${sc.name} ${p} ${sc.patternType}`.toLowerCase().includes(q);
        })
      : activeSubScenarios;
    return [...list].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0));
  }, [activeSubScenarios, subSearchQuery]);
  const reportScenario = useMemo(() => {
    if (!reportScenarioId) return null;
    if (reportScenarioId === activeLevelScenario.id) return activeLevelScenario;
    const direct = levelScenariosPool.find(s => s.id === reportScenarioId);
    if (direct) return direct;
    for (const list of Object.values(subScenariosByKey)) {
      const found = list.find(s => s.id === reportScenarioId);
      if (found) return found;
    }
    return rootScenarios.find(s => s.id === reportScenarioId) || activeLevelScenario;
  }, [reportScenarioId, activeLevelScenario, levelScenariosPool, subScenariosByKey, rootScenarios]);

  useEffect(() => {
    if (currentDrill?.nodeId) {
      setSubTab('SCENARIOS');
      setShowFullForestInDrill(false);
    }
  }, [currentDrill?.nodeId]);

  const activeProjection = useMemo(() => {
    if (activeLevelScenario.vertices.length < 2) return null;
    return RulesEngine.predictScenarioProjections(
      activeLevelScenario,
      candles,
      currentDrill?.role || 'ROOT',
      currentDrill?.waveLabel || ''
    );
  }, [activeLevelScenario, candles, currentDrill?.role, currentDrill?.waveLabel]);

  const handleValidateScenario = (sc: WaveScenario) => {
    const summary = RulesEngine.validateStructure(
      sc.patternType,
      sc.vertices,
      sc.direction,
      currentDrill?.role || 'ROOT',
      currentDrill?.waveLabel || ''
    );
    setValidationReportsById(prev => ({ ...prev, [sc.id]: summary }));
    if (onValidateScenario) {
      onValidateScenario(sc.id, summary);
    }
  };

  const handleValidateActiveLevel = () => {
    handleValidateScenario(activeLevelScenario);
  };

  const getNextValidLowerTFFor = (tf: string, deg: WaveScenario['degree']) => {
    const nxt = getLowerTimeframe(tf);
    if (!nxt) return null;
    const lowestIdx = TF_ORDER.indexOf(confirmedLowestTF);
    const nxtIdx = TF_ORDER.indexOf(nxt);
    const degLevel = DEGREE_CONFIGS[deg].level;
    if (nxtIdx > lowestIdx || degLevel >= maxAllowedDegree) return null;
    return nxt;
  };

  const currentTF = activeLevelScenario.timeframe;
  const nextLowerTF = getNextValidLowerTFFor(currentTF, activeLevelScenario.degree);
  const canDrillDeeper = Boolean(nextLowerTF);

  const activeNode = fractalTreeNodes.find(n => n.id === activeRootNodeId) || fractalTreeNodes[0];

  const resolveScenarioForNode = (node: FractalNode): WaveScenario => {
    const branchMatch = allTreeBranchItems.find(b => b.id === node.id)?.scenario;
    if (branchMatch) return branchMatch;
    const foundRoot = rootScenarios.find(s => s.id === node.scenarioId);
    if (foundRoot) return foundRoot;
    return {
      ...activeLevelScenario,
      id: node.scenarioId,
      name: node.scenarioName,
      color: node.color,
      timeframe: node.timeframe,
      degree: node.degree,
      patternType: node.patternType,
      vertices: node.vertices,
      validityScore: node.validityScore
    };
  };

  const toggleNodeExpanded = (nodeId: string) => {
    setExpandedNodeIds(prev => ({ ...prev, [nodeId]: !(prev[nodeId] ?? true) }));
  };

  // Build complete recursive forest across ALL macro/root scenarios and ALL drilled sub-branches
  const completeForest = useMemo(() => {
    const resolvedRoots: WaveScenario[] =
      rootScenarios.length > 0
        ? rootScenarios
        : fractalTreeNodes.map(n => resolveScenarioForNode(n));

    return buildCompleteElliottTree({
      rootScenarios: resolvedRoots.length > 0 ? resolvedRoots : [activeLevelScenario],
      activeRootScenarioId: activeNode?.scenarioId || activeLevelScenario.id,
      subScenariosByKey,
      activeSubIdByKey,
      fractalTreeNodes,
      drillStack,
      activeSubScenarioId,
      marketType,
      confirmedLowestTF,
      maxAllowedDegree,
      candles,
      candlesByTf
    });
  }, [
    rootScenarios,
    fractalTreeNodes,
    activeLevelScenario,
    activeNode?.scenarioId,
    subScenariosByKey,
    activeSubIdByKey,
    drillStack,
    activeSubScenarioId,
    marketType,
    confirmedLowestTF,
    maxAllowedDegree,
    candles,
    candlesByTf
  ]);

  const handleTreeSelectNode = (node: ElliottTreeScenarioNode) => {
    if (onJumpToTreeNode) {
      onJumpToTreeNode(node);
      return;
    }
    if (node.depth === 0) {
      onJumpToBreadcrumb(-1);
      if (onSelectRootScenario) {
        onSelectRootScenario(node.scenarioId);
      } else {
        const matchedRoot = fractalTreeNodes.find(n => n.scenarioId === node.scenarioId);
        if (matchedRoot) onSelectRootNode(matchedRoot.id);
      }
      return;
    }
    if (onJumpToBranch && node.fractalNodeRef) {
      const rootNodeId = node.drillStackPath?.[0]?.parentScenarioId
        ? `node_${node.drillStackPath[0].parentScenarioId}`
        : activeRootNodeId;
      onJumpToBranch(node.fractalNodeRef, rootNodeId);
    }
  };

  const handleTreeDrillLeg = (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => {
    if (onDrillTreeLeg) {
      onDrillTreeLeg(parentNode, leg);
      return;
    }
    const parentScopeId = parentNode.drillKey || parentNode.fractalNodeRef?.id || `node_${parentNode.scenarioId}`;
    onDrillIntoLeg(parentScopeId, parentNode.scenario, leg.legIndex, parentNode.drillStackPath || []);
  };

  const handleValidateTreeNode = (node: ElliottTreeScenarioNode) => {
    const targetCandles = (candlesByTf && candlesByTf[node.timeframe]) || candles;
    const summary = RulesEngine.validateStructure(
      node.patternType,
      node.scenario.vertices,
      node.scenario.direction,
      node.parentRole,
      node.parentWaveLabel,
      targetCandles
    );
    setValidationReportsById(prev => ({ ...prev, [node.scenarioId]: summary }));
    onValidateScenario?.(node.scenarioId, summary);
  };

  // Recursive Bijective Fractal Tree Renderer (Every Node + All Its Wave Legs + All Matching Child Sub-Branches)
  const renderTreeNodes = (nodes: FractalNode[], rootNodeId: string, depth = 0) => {
    return nodes.map(node => {
      const nodeScenario = resolveScenarioForNode(node);
      const isRoot = depth === 0;
      const isSelected = isRoot
        ? node.id === activeNode?.id && !currentDrill
        : Boolean(currentDrill && currentDrill.nodeId === node.drillKey && activeSubScenarioId === node.scenarioId);
      const isExpanded = expandedNodeIds[node.id] ?? (isRoot ? node.id === activeNode?.id || nodes.length === 1 : true);
      const nodeNextTF = getNextValidLowerTFFor(node.timeframe, node.degree);
      const nodeLegs = nodeScenario.vertices.slice(0, -1).map((vStart, legIdx) => {
        const vEnd = nodeScenario.vertices[legIdx + 1];
        const legLabel = `موج ${vStart.label}→${vEnd.label}`;
        const role = inferWaveRole(vEnd.label, nodeScenario.patternType);
        const childBranches = node.children.filter(c =>
          c.legIndex !== undefined ? c.legIndex === legIdx : c.waveLabel === legLabel
        );
        const pct = vStart.price > 0 ? Math.round(((vEnd.price - vStart.price) / vStart.price) * 1000) / 10 : 0;
        return { legIdx, vStart, vEnd, legLabel, role, childBranches, pct };
      });

      const scSummary = isRoot ? validationReportsById[node.scenarioId] : undefined;
      const scValidatedValid = scSummary
        ? scSummary.isValid && scSummary.rules.filter(r => r.type === 'HARD' && !r.passed).length === 0
        : null;
      const nodeFlatCheck = RulesEngine.FlatPatternValidator(
        nodeScenario.patternType,
        nodeScenario.vertices,
        nodeScenario.direction,
        candles
      );
      const nodeTerminalCheck = RulesEngine.MarketTerminalValidator(
        nodeScenario.patternType,
        nodeScenario.vertices,
        candles,
        nodeFlatCheck.flag
      );

      return (
        <div key={node.id} className={depth > 0 ? 'mr-3 pr-2.5 border-r border-indigo-500/30 space-y-1.5' : 'space-y-2'}>
          <div
            onClick={() => {
              if (onJumpToBranch) {
                onJumpToBranch(node, rootNodeId);
              } else if (isRoot) {
                onJumpToBreadcrumb(-1);
                onSelectRootNode(node.id);
              }
            }}
            onMouseEnter={() => {
              if (isRoot) onHoverScenario?.(node.scenarioId);
            }}
            onMouseLeave={() => {
              if (isRoot) onHoverScenario?.(null);
            }}
            className={`p-2.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
              isSelected
                ? 'bg-[#101a32] border-cyan-500/60'
                : 'bg-slate-900/65 border-slate-800 hover:border-indigo-500/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                {nodeLegs.length > 0 && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      toggleNodeExpanded(node.id);
                    }}
                    className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white shrink-0"
                    title={isExpanded ? 'بستن گام‌های متناظر' : 'باز کردن گام‌های متناظر'}
                  >
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                  </button>
                )}
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: node.color }} />
                <span className="text-xs font-bold text-white truncate">{node.scenarioName}</span>
                {scValidatedValid !== null && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border ${
                      scValidatedValid
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {scValidatedValid ? 'معتبر ✓' : 'خطا ✕'}
                  </span>
                )}
                {nodeFlatCheck.isPotentialFlat && nodeFlatCheck.flag && (
                  <span
                    data-testid="wizard-tree-flat-badge"
                    title={nodeFlatCheck.flag.reasonFa}
                    className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold border font-mono tabular-nums whitespace-nowrap ${
                      nodeFlatCheck.isRunningExcluded
                        ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                        : 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                    }`}
                  >
                    احتمال فلت ({nodeFlatCheck.flag.subtypeLabelEn} · {nodeFlatCheck.flag.bRetracePct}%)
                    {nodeFlatCheck.isRunningExcluded ? ' · حذف جاری' : ''}
                  </span>
                )}
                {nodeTerminalCheck.isFlatAtMarketEnd && nodeTerminalCheck.flag && (
                  <span
                    data-testid="wizard-tree-terminal-warning"
                    title={nodeTerminalCheck.flag.warningReasonFa}
                    className="px-1.5 py-0.2 rounded text-[9.5px] font-bold border bg-rose-500/20 border-rose-500/50 text-rose-200 whitespace-nowrap"
                  >
                    هشدار انتهای بازار
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                {isRoot && (
                  <button
                    type="button"
                    onClick={() => handleValidateScenario(nodeScenario)}
                    title="تأیید و ارزیابی مجزای این سناریو"
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition-colors ${
                      scValidatedValid === true
                        ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-200 hover:bg-emerald-600/40'
                        : scValidatedValid === false
                        ? 'bg-rose-600/20 border-rose-500/50 text-rose-200 hover:bg-rose-600/35'
                        : 'bg-emerald-600/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>تأیید</span>
                  </button>
                )}
                <span className="text-[11px] font-mono text-cyan-400 shrink-0">{node.timeframe}</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10.5px] text-slate-400 gap-2">
              <span className="truncate">
                {node.waveLabel} · {PATTERN_LABELS_FA[node.patternType].split('(')[0].trim()}
              </span>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="text-slate-500">{node.children.length} زیرشاخه</span>
                <span className={node.isValid ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {node.validityScore}%
                </span>
              </div>
            </div>
            {nodeTerminalCheck.isFlatAtMarketEnd && nodeTerminalCheck.flag && (
              <div
                data-testid="wizard-tree-terminal-warning-banner"
                className="flex items-start gap-1.5 px-2 py-1 rounded-lg bg-rose-950/35 border border-rose-500/40 text-[10px] text-rose-200 leading-relaxed"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span>{nodeTerminalCheck.flag.warningLabelFa}</span>
              </div>
            )}
          </div>

          {isRoot && scSummary && (
            <RuleDiagnosticsPanel
              scenario={nodeScenario}
              summary={scSummary}
              candles={candles}
              parentRole="ROOT"
              parentWaveLabel=""
              onApplyPattern={pattern => {
                if (node.id !== activeRootNodeId) onSelectRootNode(node.id);
                onPatternChange(pattern, nodeScenario.id);
                const updated = RulesEngine.validateStructure(pattern, nodeScenario.vertices, nodeScenario.direction);
                setValidationReportsById(prev => ({ ...prev, [nodeScenario.id]: updated }));
                onValidateScenario?.(nodeScenario.id, updated);
              }}
              onApplyVertices={verts => {
                if (node.id !== activeRootNodeId) onSelectRootNode(node.id);
                onUpdateVertices(verts, nodeScenario.id);
                const updated = RulesEngine.validateStructure(
                  nodeScenario.patternType,
                  verts,
                  nodeScenario.direction
                );
                setValidationReportsById(prev => ({ ...prev, [nodeScenario.id]: updated }));
                onValidateScenario?.(nodeScenario.id, updated);
              }}
              onRevalidate={() => handleValidateScenario(nodeScenario)}
              onClose={() =>
                setValidationReportsById(prev => {
                  const next = { ...prev };
                  delete next[nodeScenario.id];
                  return next;
                })
              }
              variant="inline"
            />
          )}

          {/* 1-to-1 Wave Legs & Corresponding Sub-Branches inside Tree */}
          {isExpanded && nodeLegs.length > 0 && (
            <div className="mr-3 pr-2.5 border-r border-slate-800 space-y-1.5">
              {nodeLegs.map(leg => {
                const isUp = leg.vEnd.price >= leg.vStart.price;
                const parentScopeId = node.drillKey || node.id;
                const parentStackPath = node.drillStackPath || [];
                const canHighlightOnChart = nodeScenario.id === activeLevelScenario.id;

                return (
                  <div key={`${node.id}-leg-${leg.legIdx}`} className="space-y-1.5">
                    <div
                      onMouseEnter={() => {
                        if (canHighlightOnChart) onHoverLeg?.(leg.legIdx);
                      }}
                      onMouseLeave={() => {
                        if (canHighlightOnChart) onHoverLeg?.(null);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-slate-950/75 border border-slate-800/80 hover:border-slate-700 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                          {isUp ? (
                            <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : (
                            <TrendingDown className="w-3 h-3 text-rose-400 shrink-0" />
                          )}
                          <span className="font-mono font-bold text-slate-200">{leg.legLabel}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9.5px] font-semibold ${
                              leg.role === 'MOTIVE'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {leg.role === 'MOTIVE' ? 'اصلی ۵ موجی' : 'اصلاحی ۳ موجی'}
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[10px] ${
                              leg.pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {leg.pct > 0 ? `+${leg.pct}%` : `${leg.pct}%`}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {leg.vStart.price.toLocaleString()} ← {leg.vEnd.price.toLocaleString()} ·{' '}
                          {Math.abs(leg.vEnd.candleIndex - leg.vStart.candleIndex) + 1} کندل
                        </div>
                      </div>

                      {nodeNextTF ? (
                        <button
                          type="button"
                          onClick={() => onDrillIntoLeg(parentScopeId, nodeScenario, leg.legIdx, parentStackPath)}
                          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold shrink-0 transition-colors border ${
                            leg.childBranches.length > 0
                              ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/45 text-cyan-200'
                              : 'bg-indigo-600/20 hover:bg-indigo-600/35 border-indigo-500/45 text-indigo-200'
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          <span>
                            {leg.childBranches.length > 0
                              ? `مشاهده ${nodeNextTF} (${leg.childBranches.length})`
                              : `متناظر ${nodeNextTF}`}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-600 shrink-0">کف تایم</span>
                      )}
                    </div>

                    {leg.childBranches.length > 0 && (
                      <div className="space-y-1.5">
                        {renderTreeNodes(leg.childBranches, rootNodeId, depth + 1)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    });
  };

  // Wave legs of the currently displayed scenario (either Level 1 root or current sub-scenario)
  const waveLegs = activeLevelScenario.vertices.slice(0, -1).map((vStart, idx) => {
    const vEnd = activeLevelScenario.vertices[idx + 1];
    const role = inferWaveRole(vEnd.label, activeLevelScenario.patternType);
    const pctChange = vStart.price > 0 ? Math.round(((vEnd.price - vStart.price) / vStart.price) * 1000) / 10 : 0;
    const legLabel = `موج ${vStart.label}→${vEnd.label}`;

    // Find matching child nodes in fractalTreeNodes for exact 1-to-1 leg status
    const findChildNodes = (list: FractalNode[]): FractalNode[] => {
      for (const n of list) {
        const matchesActive =
          (!currentDrill && n.scenarioId === activeLevelScenario.id) ||
          (currentDrill && n.drillKey === currentDrill.nodeId && n.scenarioId === activeLevelScenario.id);
        if (matchesActive) {
          return n.children.filter(c => (c.legIndex !== undefined ? c.legIndex === idx : c.waveLabel === legLabel));
        }
        const deep = findChildNodes(n.children);
        if (deep.length > 0) return deep;
      }
      return [];
    };
    const syncedChildren = findChildNodes(fractalTreeNodes);

    return {
      idx,
      vStart,
      vEnd,
      legLabel: `${vStart.label} → ${vEnd.label}`,
      pctChange,
      role,
      candleSpan: Math.abs(vEnd.candleIndex - vStart.candleIndex) + 1,
      syncedChildren
    };
  });

  const failedHardRules = activeLevelScenario.rulesResults.filter(r => r.type === 'HARD' && !r.passed);
  const solvableAlt = failedHardRules.find(r => r.canBeSolvedByAlternate)?.canBeSolvedByAlternate;
  const primaryPrz = activeProjection?.przZones.find(z => z.isPrimary) || activeProjection?.przZones[0];

  const renderValidationBanner = () => {
    const summary = validationReportsById[activeLevelScenario.id];
    if (!summary) return null;
    return (
      <RuleDiagnosticsPanel
        scenario={activeLevelScenario}
        summary={summary}
        candles={candles}
        parentRole={currentDrill?.role || 'ROOT'}
        parentWaveLabel={currentDrill?.waveLabel || ''}
        onApplyPattern={pattern => {
          onPatternChange(pattern);
          const updated = RulesEngine.validateStructure(
            pattern,
            activeLevelScenario.vertices,
            activeLevelScenario.direction,
            currentDrill?.role || 'ROOT',
            currentDrill?.waveLabel || ''
          );
          setValidationReportsById(prev => ({ ...prev, [activeLevelScenario.id]: updated }));
          onValidateScenario?.(activeLevelScenario.id, updated);
        }}
        onApplyVertices={verts => {
          onUpdateVertices(verts);
          const updated = RulesEngine.validateStructure(
            activeLevelScenario.patternType,
            verts,
            activeLevelScenario.direction,
            currentDrill?.role || 'ROOT',
            currentDrill?.waveLabel || ''
          );
          setValidationReportsById(prev => ({ ...prev, [activeLevelScenario.id]: updated }));
          onValidateScenario?.(activeLevelScenario.id, updated);
        }}
        onRevalidate={() => handleValidateScenario(activeLevelScenario)}
        onClose={() =>
          setValidationReportsById(prev => {
            const next = { ...prev };
            delete next[activeLevelScenario.id];
            return next;
          })
        }
        variant="inline"
      />
    );
  };

  return (
    <div className="flex flex-col h-full min-w-0 overflow-hidden bg-[#0b1120]">
      {/* Slim Header + Single-Row Scrollable Tab Strip (Reclaims ~170px of scroll space!) */}
      <div className="px-3 pt-2 pb-1.5 border-b border-slate-800/90 space-y-1.5 shrink-0 bg-[#090f1d]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <GitBranch className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold text-white truncate">
              مرحله ۴: درخت فرکتالی و اهداف
            </h2>
          </div>
          <span className="text-[11px] font-mono text-indigo-300 shrink-0 tabular-nums font-semibold">
            سقف: {confirmedLowestTF}
          </span>
        </div>

        {/* Single-Row Scrollable 6-Tab Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[10.5px]">
          <button
            type="button"
            data-testid="wizard3-tab-dashboard"
            onClick={() => setSubTab('DASHBOARD')}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'DASHBOARD' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            داشبورد
          </button>
          <button
            type="button"
            data-testid="wizard3-tab-scenarios"
            onClick={() => setSubTab('SCENARIOS')}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'SCENARIOS' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {currentDrill ? `زیرها (${activeSubScenarios.length})` : `درخت (${fractalTreeNodes.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('LEGS');
              onHoverScenario?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'LEGS' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            موج‌ها ({waveLegs.length})
          </button>
          <button
            type="button"
            data-testid="wizard3-tab-confirmation"
            onClick={() => {
              setSubTab('RULES');
              onHoverScenario?.(null);
              onHoverLeg?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'RULES' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            تأییدیه ({failedHardRules.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('TARGETS');
              onHoverLeg?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'TARGETS' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            تارگت
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('EDIT');
              onHoverScenario?.(null);
              onHoverLeg?.(null);
            }}
            className={`min-h-[36px] sm:min-h-0 py-1.5 px-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'EDIT' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            ویرایش
          </button>
        </div>
      </div>

      {/* Scrollable Body (Breadcrumb, Context & Quick Tools scroll naturally!) */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-3.5 space-y-2.5 min-w-0">
        {/* Interactive Breadcrumb Trail */}
        <div className="flex items-center gap-1 flex-wrap text-[11px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => onJumpToBreadcrumb(-1)}
            className={`font-medium transition-colors ${
              drillStack.length === 0 ? 'text-cyan-300 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            سطح ۱ ({fractalTreeNodes[0]?.timeframe || currentTF})
          </button>

          {drillStack.map((item, idx) => {
            const isLast = idx === drillStack.length - 1;
            return (
              <React.Fragment key={item.nodeId + idx}>
                <ChevronLeft className="w-3 h-3 text-slate-600 shrink-0" />
                <button
                  type="button"
                  onClick={() => onJumpToBreadcrumb(idx)}
                  className={`font-medium transition-colors ${
                    isLast ? 'text-cyan-300 font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.waveLabel} ({item.targetTimeframe})
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Context Banner when Drilled Down */}
        {currentDrill && (
          <div className="p-2 rounded-lg bg-indigo-950/35 border border-indigo-500/30 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-indigo-300 font-bold">موج مادر: {currentDrill.waveLabel}</span>
              <span className="text-slate-500 mx-1.5">·</span>
              <span>
                تناظر:{' '}
                <strong className={currentDrill.role === 'MOTIVE' ? 'text-emerald-300' : 'text-amber-300'}>
                  {currentDrill.role === 'MOTIVE' ? 'اصلی (۵ موجی / قطر)' : 'اصلاحی (۳ موجی / مثلث)'}
                </strong>
              </span>
            </div>
            <span className="font-mono text-cyan-400 shrink-0">{currentDrill.targetTimeframe}</span>
          </div>
        )}

        {/* Per-Scenario Analytical Layers & Wave Confirmation Report Bar */}
        {activeLevelScenario && (
          <div className="pb-2 border-b border-slate-800/70">
            <ScenarioQuickToolsBar
              scenario={activeLevelScenario}
              overlayFlags={scenarioOverlayFlags}
              onToggleScenarioOverlay={onToggleScenarioOverlay}
              onResetScenarioOverlays={onResetScenarioOverlays}
              confirmationScore={activeLevelScenario.confidenceScore}
              onOpenConfirmationReport={id => setReportScenarioId(id)}
              reportButtonTestId="wizard3-wave-confirmation-report-btn"
            />
          </div>
        )}
        {subTab === 'DASHBOARD' && (
          <ScenarioDashboardPanel
            scenarios={levelScenariosPool}
            activeScenarioId={activeLevelScenario.id}
            onSelectScenario={id => {
              if (currentDrill) {
                onSelectSubScenario(id);
              } else {
                const matchedNode = fractalTreeNodes.find(n => n.scenarioId === id);
                if (matchedNode) onSelectRootNode(matchedNode.id);
                else onSelectRootScenario?.(id);
              }
            }}
            onTogglePin={onTogglePin}
            overlayScenarioIds={overlayScenarioIds}
            onToggleOverlay={onToggleOverlay}
            onHoverScenario={onHoverScenario}
            onOpenConfirmationReport={id => setReportScenarioId(id)}
            candles={candles}
            parentRole={currentDrill?.role || 'ROOT'}
            parentWaveLabel={currentDrill?.waveLabel || ''}
            timeframe={currentDrill?.targetTimeframe || activeLevelScenario.timeframe}
            overlayFlagsByScenarioId={overlayFlagsByScenarioId}
            onToggleScenarioOverlay={onToggleScenarioOverlay}
            onResetScenarioOverlays={onResetScenarioOverlays}
          />
        )}

        {/* Quick Compact Forecast Preview Strip inside Tree / Scenarios view */}
        {subTab === 'SCENARIOS' && activeProjection && (
          <div
            onClick={() => setSubTab('TARGETS')}
            className="px-2.5 py-1.5 rounded-xl bg-[#091326] border border-cyan-500/35 hover:border-cyan-400/70 cursor-pointer transition-colors flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums"
          >
            <span className="flex items-center gap-1.5 font-sans font-bold text-cyan-300 min-w-0 truncate">
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{activeProjection.lastLegLabel}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-amber-300">
                PRZ {primaryPrz ? `${primaryPrz.lowPrice.toLocaleString()}–${primaryPrz.highPrice.toLocaleString()}` : '—'}
              </span>
              <span className="text-emerald-300 font-bold">
                TP {activeProjection.targets[0] ? activeProjection.targets[0].price.toLocaleString() : '—'}
              </span>
              <ArrowUpLeft className="w-3 h-3 text-indigo-300" />
            </div>
          </div>
        )}

        {subTab === 'SCENARIOS' && !currentDrill && (
          <div className="space-y-2.5 min-w-0" onMouseLeave={() => onHoverScenario?.(null)}>
            <InteractiveElliottTree
              forest={completeForest}
              activeScenarioId={activeLevelScenario.id}
              onSelectScenarioNode={handleTreeSelectNode}
              onDrillLeg={handleTreeDrillLeg}
              onHoverScenario={onHoverScenario}
              onHoverLeg={legIdx => onHoverLeg?.(legIdx)}
              onValidateScenario={handleValidateTreeNode}
              onOpenConfirmationReport={node => {
                handleTreeSelectNode(node);
                setReportScenarioId(node.scenarioId);
              }}
              validationReportsById={validationReportsById}
              onCloseValidation={scId =>
                setValidationReportsById(prev => {
                  const next = { ...prev };
                  delete next[scId];
                  return next;
                })
              }
              onApplyPattern={(pattern, scId) => onPatternChange(pattern, scId)}
              onApplyVertices={(verts, scId) => onUpdateVertices(verts, scId)}
              candles={candles}
              candlesByTf={candlesByTf}
              testIdPrefix="wizard-tree"
              assetLabel={assetSymbol}
              overlayFlagsByScenarioId={overlayFlagsByScenarioId}
              onToggleScenarioOverlay={onToggleScenarioOverlay}
              onResetScenarioOverlays={onResetScenarioOverlays}
            />
          </div>
        )}

        {subTab === 'SCENARIOS' && currentDrill && (
          <div className="space-y-2.5 min-w-0" onMouseLeave={() => onHoverScenario?.(null)}>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={subSearchQuery}
                  onChange={e => setSubSearchQuery(e.target.value)}
                  placeholder="جستجوی زیرسناریو..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pr-8 pl-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
                {subSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setSubSearchQuery('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowSubCreateDrawer(prev => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFullForestInDrill(prev => !prev)}
                className={`inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  showFullForestInDrill
                    ? 'bg-cyan-600/25 border-cyan-500/55 text-cyan-200'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <span>{showFullForestInDrill ? 'بستن درخت' : `کل درخت (${completeForest.roots.length})`}</span>
              </button>
            </div>

            {showSubCreateDrawer && (
              <div className="p-2.5 rounded-xl bg-[#0d162a] border border-indigo-500/45 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-white">افزودن زیرسناریو</span>
                  <button
                    type="button"
                    onClick={() => setShowSubCreateDrawer(false)}
                    className="text-slate-400 hover:text-white p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={newSubName}
                    onChange={e => setNewSubName(e.target.value)}
                    placeholder="نام زیرسناریو (اختیاری)"
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <select
                    value={
                      subAvailablePatterns.includes(newSubPattern)
                        ? newSubPattern
                        : subAvailablePatterns[0] || 'IDEAL_CYCLE'
                    }
                    onChange={e => setNewSubPattern(e.target.value as PatternFamily)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  >
                    {subAvailablePatterns.map(pf => (
                      <option key={pf} value={pf}>
                        {PATTERN_LABELS_FA[pf]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {onCreateCustomScenario && (
                    <button
                      type="button"
                      onClick={() => {
                        const chosenPattern = subAvailablePatterns.includes(newSubPattern)
                          ? newSubPattern
                          : subAvailablePatterns[0] || 'IDEAL_CYCLE';
                        onCreateCustomScenario(
                          chosenPattern,
                          newSubName.trim() || PATTERN_LABELS_FA[chosenPattern].split('(')[0].trim()
                        );
                        setNewSubName('');
                        setShowSubCreateDrawer(false);
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10.5px] font-bold whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>با الگو</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onCreateScratchScenario();
                      setShowSubCreateDrawer(false);
                    }}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/45 text-cyan-200 text-[10.5px] font-semibold whitespace-nowrap"
                  >
                    <PenTool className="w-3 h-3" />
                    <span>رسم آزاد</span>
                  </button>
                  {onDuplicateScenario && activeLevelScenario && (
                    <button
                      type="button"
                      onClick={() => {
                        onDuplicateScenario(activeLevelScenario.id);
                        setShowSubCreateDrawer(false);
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10.5px] font-semibold whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" />
                      <span>کپی فعال</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {showFullForestInDrill && (
              <InteractiveElliottTree
                forest={completeForest}
                activeScenarioId={activeLevelScenario.id}
                onSelectScenarioNode={node => {
                  handleTreeSelectNode(node);
                  setShowFullForestInDrill(false);
                }}
                onDrillLeg={handleTreeDrillLeg}
                onHoverScenario={onHoverScenario}
                onHoverLeg={legIdx => onHoverLeg?.(legIdx)}
                onValidateScenario={handleValidateTreeNode}
                onOpenConfirmationReport={node => {
                  handleTreeSelectNode(node);
                  setReportScenarioId(node.scenarioId);
                }}
                validationReportsById={validationReportsById}
                onCloseValidation={scId =>
                  setValidationReportsById(prev => {
                    const next = { ...prev };
                    delete next[scId];
                    return next;
                  })
                }
                onApplyPattern={(pattern, scId) => onPatternChange(pattern, scId)}
                onApplyVertices={(verts, scId) => onUpdateVertices(verts, scId)}
                candles={candles}
                candlesByTf={candlesByTf}
                testIdPrefix="wizard-tree"
                assetLabel={assetSymbol}
                overlayFlagsByScenarioId={overlayFlagsByScenarioId}
                onToggleScenarioOverlay={onToggleScenarioOverlay}
                onResetScenarioOverlays={onResetScenarioOverlays}
              />
            )}

            {sortedActiveSubScenarios.map(sc => {
              const isActive = sc.id === activeSubScenarioId;
              const isOverlay = overlayScenarioIds.includes(sc.id);
              const hardFails = sc.rulesResults.filter(r => r.type === 'HARD' && !r.passed).length;
              const scSummary = validationReportsById[sc.id];
              const scValidatedValid = scSummary
                ? scSummary.isValid && scSummary.rules.filter(r => r.type === 'HARD' && !r.passed).length === 0
                : null;
              const scFlatCheck = RulesEngine.FlatPatternValidator(
                sc.patternType,
                sc.vertices,
                sc.direction,
                candles
              );
              const scTerminalCheck = RulesEngine.MarketTerminalValidator(
                sc.patternType,
                sc.vertices,
                candles,
                scFlatCheck.flag
              );

              return (
                <div key={sc.id} className="space-y-2">
                  <div
                    onClick={() => onSelectSubScenario(sc.id)}
                    onMouseEnter={() => onHoverScenario?.(sc.id)}
                    onMouseLeave={() => onHoverScenario?.(null)}
                    className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      sc.isDiscarded
                        ? 'bg-slate-950/60 border-slate-900 opacity-55'
                        : isActive
                        ? 'bg-[#101a32] border-cyan-500/60'
                        : sc.isPinned
                        ? 'bg-[#0c1426] border-amber-500/35 hover:border-amber-400/60'
                        : 'bg-slate-950/70 border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1" style={{ backgroundColor: sc.color }} />
                        <div className="min-w-0 flex-1">
                          {renamingId === sc.id ? (
                            <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                              <input
                                type="text"
                                autoFocus
                                value={renameDraft}
                                onChange={e => setRenameDraft(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && renameDraft.trim() && onRenameScenario) {
                                    onRenameScenario(sc.id, renameDraft);
                                    setRenamingId(null);
                                  }
                                  if (e.key === 'Escape') setRenamingId(null);
                                }}
                                className="flex-1 min-w-0 bg-slate-900 border border-cyan-500/60 rounded px-2 py-0.5 text-xs text-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameDraft.trim() && onRenameScenario) {
                                    onRenameScenario(sc.id, renameDraft);
                                  }
                                  setRenamingId(null);
                                }}
                                className="p-1 rounded bg-emerald-600/25 text-emerald-300"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingId(null)}
                                className="p-1 rounded bg-slate-800 text-slate-400"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-xs font-bold text-white truncate">{sc.name}</h4>
                              {scValidatedValid !== null && (
                                <span
                                  className={`text-[10px] font-bold ${
                                    scValidatedValid ? 'text-emerald-300' : 'text-rose-300'
                                  }`}
                                >
                                  {scValidatedValid ? '· معتبر' : '· خطا'}
                                </span>
                              )}
                              {scFlatCheck.isPotentialFlat && scFlatCheck.flag && (
                                <span
                                  data-testid="wizard-tree-flat-badge"
                                  title={scFlatCheck.flag.reasonFa}
                                  className={`text-[10px] font-bold font-mono tabular-nums whitespace-nowrap ${
                                    scFlatCheck.isRunningExcluded ? 'text-rose-300' : 'text-amber-300'
                                  }`}
                                >
                                  · احتمال فلت ({scFlatCheck.flag.subtypeLabelEn} · {scFlatCheck.flag.bRetracePct}%)
                                  {scFlatCheck.isRunningExcluded ? ' · حذف جاری' : ''}
                                </span>
                              )}
                              {scTerminalCheck.isFlatAtMarketEnd && scTerminalCheck.flag && (
                                <span
                                  data-testid="wizard-tree-terminal-warning"
                                  title={scTerminalCheck.flag.warningReasonFa}
                                  className="text-[10px] font-bold text-rose-300 whitespace-nowrap"
                                >
                                  · هشدار انتهای بازار
                                </span>
                              )}
                            </div>
                          )}
                          <span className="text-[10.5px] text-slate-400 block">
                            {PATTERN_LABELS_FA[sc.patternType]}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                        {onTogglePin && (
                          <button
                            type="button"
                            data-testid={`wizard3-pin-${sc.id}`}
                            onClick={() => onTogglePin(sc.id)}
                            title={sc.isPinned ? 'برداشتن پین از بالای لیست' : 'پین کردن در بالای لیست'}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              sc.isPinned
                                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-amber-300'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleOverlay(sc.id)}
                          className={`p-1.5 rounded-lg border shrink-0 ${
                            isOverlay || isActive
                              ? 'bg-slate-800 border-slate-600 text-cyan-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                        >
                          {isOverlay || isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        {onToggleLock && (
                          <button
                            type="button"
                            onClick={() => onToggleLock(sc.id)}
                            title={sc.isLocked ? 'باز کردن قفل' : 'قفل کردن'}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              sc.isLocked
                                ? 'bg-amber-500/20 border-amber-500/45 text-amber-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {sc.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>
                    {scTerminalCheck.isFlatAtMarketEnd && scTerminalCheck.flag && (
                      <div
                        data-testid="wizard-sub-terminal-warning-banner"
                        className="flex items-start gap-1.5 px-2 py-1 rounded-lg bg-rose-950/35 border border-rose-500/40 text-[10px] text-rose-200 leading-relaxed"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                        <span>{scTerminalCheck.flag.warningLabelFa}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[10.5px] gap-1.5 flex-wrap" onClick={e => e.stopPropagation()}>
                      <span
                        className={`font-mono tabular-nums ${
                          hardFails === 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                        }`}
                      >
                        اعتبار {sc.validityScore}% · {sc.vertices.length} نقطه
                      </span>

                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          data-testid={`wizard3-sub-report-${sc.id}`}
                          onClick={() => setReportScenarioId(sc.id)}
                          title="گزارش جامع تأییدیه امواج"
                          className="flex items-center gap-1 px-2 py-1 rounded-md border border-slate-800 hover:border-cyan-500/45 bg-slate-900 text-cyan-200 font-semibold transition-colors whitespace-nowrap"
                        >
                          <ClipboardCheck className="w-3 h-3" />
                          <span>گزارش</span>
                        </button>

                        {onToggleScenarioOverlay && (() => {
                          const scFlags = overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                          const activeLayerCount = WIZARD3_LAYER_ITEMS.filter(item => scFlags[item.key]).length;
                          const isLayersOpen = Boolean(expandedLayersById[sc.id]);
                          return (
                            <button
                              type="button"
                              data-testid={`wizard3-layers-toggle-${sc.id}`}
                              onClick={() =>
                                setExpandedLayersById(prev => ({ ...prev, [sc.id]: !prev[sc.id] }))
                              }
                              title="لایه‌های تحلیلی این زیرسناریو"
                              className={`flex items-center gap-1 px-2 py-1 rounded-md border font-semibold transition-colors whitespace-nowrap ${
                                isLayersOpen || activeLayerCount > 0
                                  ? 'bg-indigo-600/20 border-indigo-500/50 text-cyan-200'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                              }`}
                            >
                              <Layers className="w-3 h-3" />
                              <span>{activeLayerCount > 0 ? `لایه‌ها (${activeLayerCount})` : 'لایه‌ها'}</span>
                            </button>
                          );
                        })()}

                        <button
                          type="button"
                          onClick={() => handleValidateScenario(sc)}
                          title="تأیید و ارزیابی مجزای این زیرسناریو"
                          className={`flex items-center gap-1 px-2 py-1 rounded-md border font-semibold transition-colors ${
                            scValidatedValid === true
                              ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-200'
                              : scValidatedValid === false
                              ? 'bg-rose-600/20 border-rose-500/50 text-rose-200'
                              : 'bg-slate-900 hover:bg-emerald-600/20 border-slate-800 text-emerald-300'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>تأیید</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleKeepSubScenario(sc.id)}
                          className={`flex items-center gap-1 px-2 py-1 rounded-md border font-medium ${
                            sc.isSelectedForTree && !sc.isDiscarded
                              ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>{sc.isSelectedForTree && !sc.isDiscarded ? 'درخت' : 'انتخاب'}</span>
                        </button>

                        {onRenameScenario && !sc.isLocked && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(sc.id);
                              setRenameDraft(sc.name);
                            }}
                            title="تغییر نام"
                            className="p-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}

                        {onDuplicateScenario && (
                          <button
                            type="button"
                            onClick={() => onDuplicateScenario(sc.id)}
                            title="کپی زیرسناریو"
                            className="p-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleDiscardSubScenario(sc.id)}
                          title={sc.isDiscarded ? 'بازگرداندن' : 'رد موقت'}
                          className={`p-1 rounded-md border ${
                            sc.isDiscarded
                              ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-amber-300'
                          }`}
                        >
                          <X className="w-3 h-3" />
                        </button>

                        {onDeleteScenario && activeSubScenarios.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(prev => (prev === sc.id ? null : sc.id))}
                            title="حذف کامل زیرسناریو"
                            className="p-1 rounded-md bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {onToggleScenarioOverlay && expandedLayersById[sc.id] && (() => {
                      const scFlags = overlayFlagsByScenarioId[sc.id] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
                      const activeCount = WIZARD3_LAYER_ITEMS.filter(item => scFlags[item.key]).length;
                      return (
                        <div
                          data-testid={`wizard3-layers-drawer-${sc.id}`}
                          onClick={e => e.stopPropagation()}
                          className="p-2 rounded-lg bg-slate-950/90 border border-slate-800 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="text-slate-300 font-semibold">لایه‌های تحلیلی این زیرسناریو</span>
                            {onResetScenarioOverlays && activeCount > 0 && (
                              <button
                                type="button"
                                onClick={() => onResetScenarioOverlays(sc.id)}
                                className="text-slate-400 hover:text-rose-300 font-semibold"
                              >
                                خاموش ({activeCount})
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {WIZARD3_LAYER_ITEMS.map(item => {
                              const enabled = Boolean(scFlags[item.key]);
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() => onToggleScenarioOverlay(item.key, sc.id)}
                                  className={`px-2 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                                    enabled
                                      ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {item.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {confirmDeleteId === sc.id && onDeleteScenario && activeSubScenarios.length > 1 && (
                      <div
                        onClick={e => e.stopPropagation()}
                        className="pt-1.5 border-t border-rose-500/30 flex items-center justify-between gap-2 text-[10.5px]"
                      >
                        <span className="text-rose-200 font-semibold">حذف کامل این زیرسناریو؟</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteScenario(sc.id);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold"
                          >
                            تأیید حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                          >
                            انصراف
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {scSummary && (
                    <RuleDiagnosticsPanel
                      scenario={sc}
                      summary={scSummary}
                      candles={candles}
                      parentRole={currentDrill.role}
                      parentWaveLabel={currentDrill.waveLabel}
                      onApplyPattern={pattern => {
                        if (!isActive) onSelectSubScenario(sc.id);
                        onPatternChange(pattern, sc.id);
                        const updated = RulesEngine.validateStructure(
                          pattern,
                          sc.vertices,
                          sc.direction,
                          currentDrill.role,
                          currentDrill.waveLabel
                        );
                        setValidationReportsById(prev => ({ ...prev, [sc.id]: updated }));
                        onValidateScenario?.(sc.id, updated);
                      }}
                      onApplyVertices={verts => {
                        if (!isActive) onSelectSubScenario(sc.id);
                        onUpdateVertices(verts, sc.id);
                        const updated = RulesEngine.validateStructure(
                          sc.patternType,
                          verts,
                          sc.direction,
                          currentDrill.role,
                          currentDrill.waveLabel
                        );
                        setValidationReportsById(prev => ({ ...prev, [sc.id]: updated }));
                        onValidateScenario?.(sc.id, updated);
                      }}
                      onRevalidate={() => handleValidateScenario(sc)}
                      onClose={() =>
                        setValidationReportsById(prev => {
                          const next = { ...prev };
                          delete next[sc.id];
                          return next;
                        })
                      }
                      variant="inline"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {subTab === 'LEGS' && (
          <div className="space-y-2.5" onMouseLeave={() => onHoverLeg?.(null)}>
            {!canDrillDeeper && (
              <div className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200">
                به پایین‌ترین تایم‌فریم تأییدشده ({confirmedLowestTF}) یا سقف درجه بازار ({maxAllowedDegree} درجه) رسیده‌اید.
              </div>
            )}

            {waveLegs.map(leg => {
              const isUp = leg.vEnd.price >= leg.vStart.price;
              const hasSyncedBranch = leg.syncedChildren.length > 0;
              const allBranchValid = hasSyncedBranch && leg.syncedChildren.every(c => c.isValid);

              return (
                <div
                  key={`legrow-${leg.idx}`}
                  onMouseEnter={() => onHoverLeg?.(leg.idx)}
                  onMouseLeave={() => onHoverLeg?.(null)}
                  className="p-3 rounded-xl bg-slate-900/65 border border-slate-800 hover:border-indigo-500/50 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-white flex-wrap">
                        {isUp ? (
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                        <span className="font-mono text-cyan-300">{leg.legLabel}</span>
                        <span className={leg.role === 'MOTIVE' ? 'text-emerald-400' : 'text-amber-300'}>
                          {leg.role === 'MOTIVE' ? 'اصلی (۵ موجی)' : 'اصلاحی (۳ موجی)'}
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            leg.pctChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {leg.pctChange > 0 ? `+${leg.pctChange}%` : `${leg.pctChange}%`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {leg.vStart.price.toLocaleString()} → {leg.vEnd.price.toLocaleString()} · {leg.candleSpan} کندل
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        onDrillIntoLeg(
                          currentDrill ? currentDrill.nodeId : activeNode?.id || activeLevelScenario.id,
                          activeLevelScenario,
                          leg.idx
                        )
                      }
                      disabled={!canDrillDeeper}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg disabled:bg-slate-800 disabled:text-slate-500 text-white text-[11px] font-semibold shrink-0 transition-colors ${
                        hasSyncedBranch
                          ? 'bg-cyan-600 hover:bg-cyan-500'
                          : 'bg-indigo-600 hover:bg-indigo-500'
                      }`}
                    >
                      <Layers className="w-3 h-3" />
                      <span>
                        {hasSyncedBranch
                          ? `زیرشاخه ${nextLowerTF} (${leg.syncedChildren.length})`
                          : `تحلیل ریزساختار ${nextLowerTF || '—'}`}
                      </span>
                    </button>
                  </div>

                  {/* Live 1-to-1 Fractal Correspondence Status for this Leg */}
                  <div className="pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10.5px] gap-2">
                    {hasSyncedBranch ? (
                      <>
                        <span className="text-slate-300 truncate">
                          متناظر با: {leg.syncedChildren.map(c => c.scenarioName.split('(')[0].trim()).join('، ')}
                        </span>
                        <span
                          className={`shrink-0 font-bold ${
                            allBranchValid ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {allBranchValid ? 'هم‌تراز ✓' : 'نیازمند بررسی'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-slate-500">زیرشاخه تایم پایین‌تر هنوز بارگذاری نشده</span>
                        <span className="font-mono text-indigo-300 shrink-0">
                          {nextLowerTF ? `هدف: ${nextLowerTF}` : 'پایان عمق'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {subTab === 'TARGETS' && (
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap sm:grid sm:grid-cols-3 gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1 text-[11px]">
              <button
                type="button"
                onClick={() => setTargetsViewMode('ANGLE_RADAR')}
                className={`flex-1 min-w-[100px] py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                  targetsViewMode === 'ANGLE_RADAR'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                رادار زوایا و نفوذ
              </button>
              <button
                type="button"
                onClick={() => setTargetsViewMode('PRZ_TMV')}
                className={`flex-1 min-w-[85px] py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                  targetsViewMode === 'PRZ_TMV'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                PRZ و TMV
              </button>
              <button
                type="button"
                onClick={() => setTargetsViewMode('SESSION_18_19')}
                className={`flex-1 min-w-[85px] py-1.5 px-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                  targetsViewMode === 'SESSION_18_19'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                جلسات ۱۸–۱۹
              </button>
            </div>

            {targetsViewMode === 'ANGLE_RADAR' ? (
              <AnglePenetrationWidget
                scenario={activeLevelScenario}
                candles={candles}
                parentRole={currentDrill?.role || 'ROOT'}
                parentWaveLabel={currentDrill?.waveLabel || ''}
              />
            ) : targetsViewMode === 'PRZ_TMV' ? (
              <TargetProjectionPanel
                currentLevelScenarios={
                  currentDrill
                    ? activeSubScenarios
                    : rootScenarios.filter(s => s.isSelectedForTree && !s.isDiscarded)
                }
                allBranchItems={allTreeBranchItems}
                activeScenarioId={activeLevelScenario.id}
                candles={candles}
                parentRole={currentDrill?.role || 'ROOT'}
                parentWaveLabel={currentDrill?.waveLabel || ''}
                onSelectScenario={id => {
                  if (currentDrill) {
                    onSelectSubScenario(id);
                  } else {
                    const matchedNode = fractalTreeNodes.find(n => n.scenarioId === id);
                    if (matchedNode) onSelectRootNode(matchedNode.id);
                  }
                }}
                onHoverScenario={onHoverScenario}
                showPRZ={Boolean(scenarioOverlayFlags?.prz)}
                onToggleShowPRZ={() => onToggleScenarioOverlay?.('prz', activeLevelScenario.id)}
                showTMV={Boolean(scenarioOverlayFlags?.tmv)}
                onToggleShowTMV={() => onToggleScenarioOverlay?.('tmv', activeLevelScenario.id)}
                overlayFlagsByScenarioId={overlayFlagsByScenarioId}
                onToggleScenarioOverlay={onToggleScenarioOverlay}
                onResetScenarioOverlays={onResetScenarioOverlays}
              />
            ) : (
              <BahariSession1819Panel
                scenario={activeLevelScenario}
                candles={candles}
                onHoverLeg={onHoverLeg}
              />
            )}
          </div>
        )}

        {subTab === 'EDIT' && (
          <div className="space-y-3 min-w-0 max-w-full overflow-hidden">
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => onChangeInteractionMode('EDIT')}
                className={`flex-1 min-w-[88px] flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs border whitespace-nowrap ${
                  interactionMode === 'EDIT'
                    ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <Move className="w-3.5 h-3.5 shrink-0" />
                <span>جابجایی</span>
              </button>
              <button
                onClick={() => onChangeInteractionMode('ADD_VERTEX')}
                className={`flex-1 min-w-[88px] flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs border whitespace-nowrap ${
                  interactionMode === 'ADD_VERTEX'
                    ? 'bg-cyan-600 border-cyan-500 text-white font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>افزودن</span>
              </button>
              <button
                onClick={onCreateScratchScenario}
                className={`flex-1 min-w-[88px] flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs border whitespace-nowrap ${
                  interactionMode === 'DRAW_SCRATCH'
                    ? 'bg-emerald-600 border-emerald-500 text-white font-semibold'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                <PenTool className="w-3.5 h-3.5 shrink-0" />
                <span>از صفر</span>
              </button>
            </div>

            <div className="space-y-2 min-w-0">
              <label className="text-[11px] text-slate-400 block">نوع الگو:</label>
              <div className="flex items-center flex-wrap sm:flex-nowrap gap-2 min-w-0">
                <select
                  value={activeLevelScenario.patternType}
                  onChange={e => onPatternChange(e.target.value as PatternFamily)}
                  className="flex-1 min-w-[140px] w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  {filterPatternsForRole(currentDrill?.role || 'ROOT').map(pf => (
                    <option key={pf} value={pf}>
                      {PATTERN_LABELS_FA[pf]}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleValidateActiveLevel}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shrink-0 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>اعتبارسنجی قوانین</span>
                </button>
              </div>
            </div>

            {renderValidationBanner()}

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] text-slate-400">نقاط موج (لیبل و قیمت قابل ویرایش):</span>
                <button
                  onClick={() => {
                    const verts = activeLevelScenario.vertices;
                    const last = verts[verts.length - 1];
                    const defaultLabels =
                      currentDrill?.role === 'CORRECTIVE'
                        ? ['0', 'A', 'B', 'C', 'D', 'E']
                        : ['0', '1', '2', '3', '4', '5'];
                    const nextLabel = defaultLabels[verts.length] || `W${verts.length}`;
                    onUpdateVertices([
                      ...verts,
                      {
                        label: nextLabel,
                        candleIndex: last ? last.candleIndex + 4 : 5,
                        price: last ? Math.round(last.price * 1.03) : 50000,
                        timestamp: last ? last.timestamp + 86400000 : Date.now(),
                        isConfirmed: true
                      }
                    ]);
                  }}
                  className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-medium shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>افزودن نقطه</span>
                </button>
              </div>
              {activeLevelScenario.vertices.map((v, idx) => (
                <div
                  key={`subv-${idx}`}
                  className="flex items-center gap-1.5 sm:gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2 sm:px-2.5 py-1.5 min-w-0 max-w-full"
                >
                  <input
                    type="text"
                    value={v.label}
                    onChange={e => {
                      const next = activeLevelScenario.vertices.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item
                      );
                      onUpdateVertices(next);
                    }}
                    className="w-11 shrink-0 bg-slate-950 border border-slate-700 rounded px-1 py-1 text-xs font-mono font-bold text-center text-cyan-300"
                  />
                  <input
                    type="number"
                    value={v.price}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      if (Number.isNaN(val)) return;
                      const next = activeLevelScenario.vertices.map((item, i) =>
                        i === idx ? { ...item, price: val } : item
                      );
                      onUpdateVertices(next);
                    }}
                    className="flex-1 min-w-0 w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10.5px] text-slate-500 font-mono shrink-0">#{v.candleIndex + 1}</span>
                  <button
                    onClick={() => {
                      if (activeLevelScenario.vertices.length === 0) return;
                      onUpdateVertices(activeLevelScenario.vertices.filter((_, i) => i !== idx));
                    }}
                    disabled={activeLevelScenario.vertices.length === 0}
                    className="p-1 text-slate-500 hover:text-rose-400 disabled:opacity-30 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === 'RULES' && (
          <div className="space-y-2.5">
            <RealtimeScenarioAuditDeck
              scenarios={levelScenariosPool}
              activeScenarioId={activeLevelScenario.id}
              candles={candles}
              candlesByTf={candlesByTf}
              treeBranches={auditTreeBranches}
              parentRole={currentDrill?.role || 'ROOT'}
              parentWaveLabel={currentDrill?.waveLabel || ''}
              timeframe={activeLevelScenario.timeframe}
              onSelectScenario={id => {
                const branchMatch = allTreeBranchItems.find(b => b.scenario.id === id);
                if (branchMatch && !levelScenariosPool.some(s => s.id === id)) {
                  branchMatch.onActivateBranch();
                  return;
                }
                if (currentDrill) {
                  onSelectSubScenario(id);
                } else {
                  const matchedNode = fractalTreeNodes.find(n => n.scenarioId === id);
                  if (matchedNode) onSelectRootNode(matchedNode.id);
                  else onSelectRootScenario?.(id);
                }
              }}
              onApplyPattern={(pattern, targetId) =>
                onPatternChange(pattern, targetId || activeLevelScenario.id)
              }
              onApplyVertices={(verts, targetId) =>
                onUpdateVertices(verts, targetId || activeLevelScenario.id)
              }
              onOpenFullReport={id => setReportScenarioId(id)}
              onHighlightLeg={onHoverLeg}
              onAutoValidatedScenario={(id, summary) => {
                setValidationReportsById(prev => ({ ...prev, [id]: summary }));
                onValidateScenario?.(id, summary);
              }}
            />

            <InlineConfirmationReportPanel
              scenario={activeLevelScenario}
              scenarios={levelScenariosPool}
              onSelectScenario={id => {
                if (currentDrill) {
                  onSelectSubScenario(id);
                } else {
                  const matchedNode = fractalTreeNodes.find(n => n.scenarioId === id);
                  if (matchedNode) onSelectRootNode(matchedNode.id);
                  else onSelectRootScenario?.(id);
                }
              }}
              onOpenFullModal={id => setReportScenarioId(id)}
              onApplyPattern={(pattern, targetId) =>
                onPatternChange(pattern, targetId || activeLevelScenario.id)
              }
              candles={candles}
              parentRole={currentDrill?.role || 'ROOT'}
              parentWaveLabel={currentDrill?.waveLabel || ''}
              timeframe={activeLevelScenario.timeframe}
            />

            {solvableAlt && (
              <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/35 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>رفع خودکار تعارض</span>
                </div>
                <button
                  onClick={() => onPatternChange(solvableAlt)}
                  className="w-full py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
                >
                  تغییر به {PATTERN_LABELS_FA[solvableAlt]}
                </button>
              </div>
            )}

            <CollapsibleSection
              title="ممیزی ۱۱ مرحله‌ای و ساختار الگو"
              meta={`${activeLevelScenario.validityScore}%`}
              icon={<ShieldCheck className="w-3.5 h-3.5" />}
              defaultOpen={false}
            >
              <TopDownPipelineAudit
                candles={candles}
                candlesByTf={candlesByTf}
                scenario={activeLevelScenario}
                scenarios={currentDrill ? activeSubScenarios : rootScenarios}
                marketType={marketType}
                timeframe={activeLevelScenario.timeframe}
                parentRole={currentDrill?.role || 'ROOT'}
                parentWaveLabel={currentDrill?.waveLabel || ''}
                compact
              />

              <PatternValidator
                scenario={activeLevelScenario}
                candles={candles}
                parentRole={currentDrill?.role || 'ROOT'}
                parentWaveLabel={currentDrill?.waveLabel || ''}
                onApplyPattern={pattern => onPatternChange(pattern)}
                onApplyVertices={verts => onUpdateVertices(verts)}
                onValidationComplete={summary => {
                  setValidationReportsById(prev => ({ ...prev, [activeLevelScenario.id]: summary }));
                  onValidateScenario?.(activeLevelScenario.id, summary);
                }}
                onHighlightLeg={onHoverLeg}
                variant="panel"
              />
            </CollapsibleSection>

            <CollapsibleSection
              title="فهرست جزئی قوانین موتور"
              meta={`${failedHardRules.length} خطا`}
              defaultOpen={false}
            >
              <div className="space-y-1.5">
                {activeLevelScenario.rulesResults.map(rule => (
                  <div
                    key={rule.ruleId}
                    className={`p-2.5 rounded-lg border space-y-1 ${
                      rule.passed
                        ? 'bg-slate-900/50 border-slate-800'
                        : rule.type === 'HARD'
                        ? 'bg-rose-950/25 border-rose-500/40'
                        : 'bg-amber-950/20 border-amber-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                        {rule.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : rule.type === 'HARD' ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        <span>{rule.nameFa}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">{rule.score}%</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed pr-5">{rule.messageFa}</p>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="p-3 sm:p-4 border-t border-slate-800 bg-[#0b1120] flex items-center gap-2 shrink-0">
        {currentDrill ? (
          <button
            type="button"
            onClick={() => onJumpToBreadcrumb(drillStack.length - 2)}
            className="w-full min-h-[44px] sm:min-h-0 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <CornerDownLeft className="w-4 h-4" />
            <span>بازگشت به سطح قبلی ({currentDrill.parentTimeframe})</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onBackToStep2}
            className="w-full min-h-[44px] sm:min-h-0 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-medium flex items-center justify-center gap-2"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به ویرایش سناریوهای کلان (مرحله ۲)</span>
          </button>
        )}
      </div>

      {reportScenario && (
        <WaveConfirmationReportModal
          key={reportScenario.id}
          isOpen={Boolean(reportScenarioId)}
          onClose={() => setReportScenarioId(null)}
          scenario={reportScenario}
          scenarios={levelScenariosPool}
          onSelectScenario={id => {
            setReportScenarioId(id);
            if (currentDrill) {
              onSelectSubScenario(id);
            } else {
              const matchedNode = fractalTreeNodes.find(n => n.scenarioId === id);
              if (matchedNode) onSelectRootNode(matchedNode.id);
              else onSelectRootScenario?.(id);
            }
          }}
          candles={candles}
          parentRole={currentDrill?.role || 'ROOT'}
          parentWaveLabel={currentDrill?.waveLabel || ''}
          timeframe={
            reportScenario.timeframe ||
            currentDrill?.targetTimeframe ||
            fractalTreeNodes[0]?.timeframe ||
            confirmedLowestTF
          }
          onApplyPattern={(pattern, targetId) =>
            onPatternChange(pattern, targetId || reportScenario.id)
          }
        />
      )}
    </div>
  );
};

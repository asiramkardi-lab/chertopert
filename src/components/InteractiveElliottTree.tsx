/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Interactive Elliott Wave Fractal Tree
 * Renders ALL scenarios, ALL wave legs, recursive drilled sub-scenarios,
 * and canonical Elliott expected sub-waves in both:
 * 1) Structured SVG-Connector Hierarchical Outliner (sidebar/panel native)
 * 2) Interactive Spatial SVG Node-Link Graph (inline + full-screen pan/zoom canvas)
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ElliottFractalForest,
  ElliottTreeLegBranch,
  ElliottTreeScenarioNode
} from '../engine/fractalTreeBuilder';
import {
  Candle,
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  PatternFamily,
  RuleValidationItem,
  ScenarioChartOverlayFlags,
  WaveScenario
} from '../types/elliott';
import { RuleDiagnosticsPanel } from './RuleDiagnosticsPanel';
import {
  RulesEngine,
  ValidationSummary,
  WaveConfirmationStatus
} from '../engine/rulesEngine';
import {
  GitBranch,
  ChevronDown,
  ChevronLeft,
  Layers,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Zap,
  ShieldCheck,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  Compass,
  ChevronsDownUp,
  ChevronsUpDown,
  ArrowUpLeft,
  ClipboardCheck
} from 'lucide-react';

export interface InteractiveElliottTreeProps {
  forest: ElliottFractalForest;
  activeScenarioId: string;
  onSelectScenarioNode: (node: ElliottTreeScenarioNode) => void;
  onDrillLeg: (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => void;
  onHoverScenario?: (scenarioId: string | null) => void;
  onHoverLeg?: (legIndex: number | null, scenarioId: string) => void;
  onValidateScenario?: (node: ElliottTreeScenarioNode) => void;
  onOpenConfirmationReport?: (node: ElliottTreeScenarioNode) => void;
  validationReportsById?: Record<string, ValidationSummary>;
  onCloseValidation?: (scenarioId: string) => void;
  onApplyPattern?: (pattern: WaveScenario['patternType'], scenarioId: string) => void;
  onApplyVertices?: (vertices: WaveScenario['vertices'], scenarioId: string) => void;
  candles?: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  testIdPrefix?: 'tree' | 'wizard-tree';
  assetLabel?: string;
}

interface TreeNodeTooltipPayload {
  nodeId: string;
  kind: 'SCENARIO' | 'LEG' | 'BLUEPRINT';
  title: string;
  subtitle: string;
  timeframe: string;
  degreePrefix?: string;
  accentColor: string;
  confirmationStatus: WaveConfirmationStatus;
  confirmationStatusLabelFa: string;
  confirmationScore: number;
  rulesPassSummary: string;
  confirmationSummaryFa: string;
  invalidationPrice: number | null;
  invalidationDistancePct: number | null;
  isInvalidationBreached: boolean;
  waveCompletionPct: number;
  waveCompletionLabelFa: string;
}

const TREE_LAYER_ITEMS: ReadonlyArray<{
  key: keyof ScenarioChartOverlayFlags;
  label: string;
  activeCls: string;
}> = [
  { key: 'prz', label: 'PRZ', activeCls: 'bg-amber-500/15 border-amber-500/45 text-amber-200' },
  { key: 'tmv', label: 'TMV', activeCls: 'bg-sky-500/15 border-sky-500/45 text-sky-200' },
  { key: 'fibLayers', label: 'فیبو', activeCls: 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200' },
  { key: 'targets', label: 'اهداف', activeCls: 'bg-indigo-500/20 border-indigo-500/45 text-indigo-200' },
  { key: 'expectedPath', label: 'مسیر', activeCls: 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200' },
  { key: 'patternGuides', label: 'خطوط الگو', activeCls: 'bg-violet-500/15 border-violet-500/45 text-violet-200' }
];

function getExpectedPatternLegsCount(patternType: PatternFamily, scenario: WaveScenario): number {
  const seqPhases =
    scenario.metadata?.sequencePhases ||
    RulesEngine.detectSequentialPhasesFromVertices(patternType, scenario.vertices, scenario.direction);
  if (seqPhases && seqPhases.length >= 2) {
    const maxEnd = seqPhases[seqPhases.length - 1]?.endVertexIndex ?? 5;
    return Math.max(scenario.vertices.length - 1, maxEnd);
  }
  switch (patternType) {
    case 'IDEAL_CYCLE':
    case 'TERMINAL':
    case 'ANTI_TERMINAL':
    case 'LEADING_DIAGONAL':
    case 'ANTI_LEADING_DIAGONAL':
    case 'ENDING_DIAGONAL':
    case 'ANTI_DIAGONAL':
    case 'TRIANGLE_CONVERGING':
    case 'TRIANGLE_EXPANDING':
      return 5;
    case 'COMPLEX_COMBINATION':
      return scenario.vertices.some(v => /Z|X2/i.test(v.label)) ? 5 : 3;
    case 'ANTI_CYCLE':
      return 2;
    default:
      return 3;
  }
}

function formatTooltipPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) return '—';
  if (price >= 1000) return Math.round(price).toLocaleString();
  if (price >= 10) return price.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return price.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

type TreeFilterMode = 'ALL' | 'VALID' | 'DRILLED';
type TreeSurfaceMode = 'OUTLINER' | 'GRAPH_INLINE';

interface GraphPositionedNode {
  id: string;
  kind: 'ROOT_ASSET' | 'SCENARIO' | 'LEG' | 'BLUEPRINT';
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  subtitle: string;
  meta: string;
  accentColor: string;
  isActive: boolean;
  isInvalid: boolean;
  role?: 'MOTIVE' | 'CORRECTIVE' | 'ROOT';
  scenarioNode?: ElliottTreeScenarioNode;
  legBranch?: ElliottTreeLegBranch;
  parentScenarioNode?: ElliottTreeScenarioNode;
}

interface GraphEdge {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  isActive: boolean;
  isDashed: boolean;
}

const LAYOUT_CFG = {
  colStep: 238,
  rowGap: 14,
  padX: 32,
  padY: 28
};

function computeSpatialGraphLayout(
  roots: ElliottTreeScenarioNode[],
  showBlueprintLeaves: boolean,
  assetLabel: string
): {
  nodes: GraphPositionedNode[];
  edges: GraphEdge[];
  width: number;
  height: number;
} {
  interface TempTreeItem {
    id: string;
    kind: GraphPositionedNode['kind'];
    title: string;
    subtitle: string;
    meta: string;
    accentColor: string;
    isActive: boolean;
    isInvalid: boolean;
    role?: 'MOTIVE' | 'CORRECTIVE' | 'ROOT';
    width: number;
    height: number;
    scenarioNode?: ElliottTreeScenarioNode;
    legBranch?: ElliottTreeLegBranch;
    parentScenarioNode?: ElliottTreeScenarioNode;
    children: TempTreeItem[];
  }

  const buildLegItem = (
    parentSc: ElliottTreeScenarioNode,
    leg: ElliottTreeLegBranch
  ): TempTreeItem => {
    const legChildren: TempTreeItem[] = [];
    if (leg.drilledScenarios.length > 0) {
      for (const childSc of leg.drilledScenarios) {
        legChildren.push(buildScenarioItem(childSc));
      }
    } else if (showBlueprintLeaves) {
      const bpSeq = leg.expectedSubwaves.map(s => s.formattedLabel).join(' · ');
      legChildren.push({
        id: `${leg.id}__bp`,
        kind: 'BLUEPRINT',
        title:
          leg.expectedSubwaveCount === 5
            ? `الگوی ۵ موجی (${bpSeq})`
            : `الگوی ۳ موجی (${bpSeq})`,
        subtitle: leg.canDrillDeeper
          ? `انتظار در تایم ${leg.targetTimeframe}`
          : leg.stopReasonFa || 'مرز عمق',
        meta: leg.expectedRuleTagFa,
        accentColor: leg.role === 'MOTIVE' ? '#10b981' : '#f59e0b',
        isActive: false,
        isInvalid: false,
        role: leg.role,
        width: 196,
        height: 50,
        legBranch: leg,
        parentScenarioNode: parentSc,
        children: []
      });
    }

    const pctTxt = leg.pctChange >= 0 ? `+${leg.pctChange}%` : `${leg.pctChange}%`;
    return {
      id: leg.id,
      kind: 'LEG',
      title: `${leg.legLabel} (${pctTxt})`,
      subtitle: `${leg.expectedSubwaveCount} موجی · ${leg.nature === 'IMPULSIVE_MOMENTUM' ? 'شتابدار' : 'فرکتالی'}`,
      meta: leg.targetTimeframe
        ? `${leg.candleSpan} کندل · ${leg.canDrillDeeper ? `هدف ${leg.targetTimeframe}` : 'توقف'}`
        : `${leg.candleSpan} کندل`,
      accentColor: leg.role === 'MOTIVE' ? '#34d399' : '#fbbf24',
      isActive: leg.isOnActiveDrillPath,
      isInvalid: false,
      role: leg.role,
      width: 184,
      height: 58,
      legBranch: leg,
      parentScenarioNode: parentSc,
      children: legChildren
    };
  };

  const buildScenarioItem = (scNode: ElliottTreeScenarioNode): TempTreeItem => {
    const legItems = scNode.legs.map(leg => buildLegItem(scNode, leg));
    const statusTxt = scNode.isDiscarded
      ? 'حذف‌شده'
      : scNode.isValid
      ? `${scNode.scenario.validityScore}% معتبر`
      : `${scNode.scenario.validityScore}% خطا`;
    return {
      id: scNode.id,
      kind: 'SCENARIO',
      title: scNode.scenario.name.split('(')[0].trim(),
      subtitle: `${scNode.patternShortFa} · ${scNode.subdivisionSignature}`,
      meta: `${scNode.timeframe} · ${scNode.degreeConfig.symbolPrefix} · ${statusTxt}`,
      accentColor: scNode.scenario.color || '#38bdf8',
      isActive: scNode.isActive || scNode.isOnActivePath,
      isInvalid: !scNode.isValid || !scNode.consistency.isConsistent || scNode.isDiscarded,
      role: scNode.parentRole,
      width: 204,
      height: 66,
      scenarioNode: scNode,
      children: legItems
    };
  };

  const rootItem: TempTreeItem = {
    id: 'graph_asset_root',
    kind: 'ROOT_ASSET',
    title: assetLabel || 'ساختار کلان فرکتالی',
    subtitle: `${roots.length} سناریو · کل یال‌ها`,
    meta: 'ریشه الیوت',
    accentColor: '#818cf8',
    isActive: true,
    isInvalid: false,
    role: 'ROOT',
    width: 170,
    height: 60,
    children: roots.map(r => buildScenarioItem(r))
  };

  // Measure vertical leaf slots recursively
  const countLeafUnits = (item: TempTreeItem): number => {
    if (item.children.length === 0) return 1;
    return item.children.reduce((sum, ch) => sum + countLeafUnits(ch), 0);
  };

  const nodes: GraphPositionedNode[] = [];
  const edges: GraphEdge[] = [];
  const unitHeight = 72;
  let maxDepth = 0;

  const placeItem = (item: TempTreeItem, depth: number, yStart: number): { centerY: number; spanPx: number } => {
    maxDepth = Math.max(maxDepth, depth);
    const x = LAYOUT_CFG.padX + depth * LAYOUT_CFG.colStep;

    if (item.children.length === 0) {
      const centerY = yStart + unitHeight / 2;
      nodes.push({
        id: item.id,
        kind: item.kind,
        x,
        y: centerY - item.height / 2,
        width: item.width,
        height: item.height,
        title: item.title,
        subtitle: item.subtitle,
        meta: item.meta,
        accentColor: item.accentColor,
        isActive: item.isActive,
        isInvalid: item.isInvalid,
        role: item.role,
        scenarioNode: item.scenarioNode,
        legBranch: item.legBranch,
        parentScenarioNode: item.parentScenarioNode
      });
      return { centerY, spanPx: unitHeight };
    }

    let cursorY = yStart;
    const childPlacements: Array<{ child: TempTreeItem; centerY: number }> = [];
    for (const child of item.children) {
      const units = countLeafUnits(child);
      const res = placeItem(child, depth + 1, cursorY);
      childPlacements.push({ child, centerY: res.centerY });
      cursorY += Math.max(unitHeight, units * unitHeight);
    }

    const firstCY = childPlacements[0].centerY;
    const lastCY = childPlacements[childPlacements.length - 1].centerY;
    const centerY = (firstCY + lastCY) / 2;

    nodes.push({
      id: item.id,
      kind: item.kind,
      x,
      y: centerY - item.height / 2,
      width: item.width,
      height: item.height,
      title: item.title,
      subtitle: item.subtitle,
      meta: item.meta,
      accentColor: item.accentColor,
      isActive: item.isActive,
      isInvalid: item.isInvalid,
      role: item.role,
      scenarioNode: item.scenarioNode,
      legBranch: item.legBranch,
      parentScenarioNode: item.parentScenarioNode
    });

    for (const cp of childPlacements) {
      const childX = LAYOUT_CFG.padX + (depth + 1) * LAYOUT_CFG.colStep;
      edges.push({
        id: `${item.id}__${cp.child.id}`,
        fromX: x + item.width,
        fromY: centerY,
        toX: childX,
        toY: cp.centerY,
        color: cp.child.isInvalid
          ? '#f43f5e'
          : cp.child.isActive
          ? '#22d3ee'
          : cp.child.accentColor,
        isActive: item.isActive && cp.child.isActive,
        isDashed: cp.child.kind === 'BLUEPRINT' || cp.child.isInvalid
      });
    }

    return { centerY, spanPx: cursorY - yStart };
  };

  const totalUnits = countLeafUnits(rootItem);
  placeItem(rootItem, 0, LAYOUT_CFG.padY);

  const width = LAYOUT_CFG.padX * 2 + (maxDepth + 1) * LAYOUT_CFG.colStep;
  const height = Math.max(260, LAYOUT_CFG.padY * 2 + totalUnits * unitHeight);

  return { nodes, edges, width, height };
}

export const InteractiveElliottTree: React.FC<InteractiveElliottTreeProps> = ({
  forest,
  activeScenarioId,
  onSelectScenarioNode,
  onDrillLeg,
  onHoverScenario,
  onHoverLeg,
  onValidateScenario,
  onOpenConfirmationReport,
  validationReportsById = {},
  onCloseValidation,
  onApplyPattern,
  onApplyVertices,
  candles = [],
  candlesByTf,
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  testIdPrefix = 'tree',
  assetLabel = 'ساختار الیوت'
}) => {
  const [filterMode, setFilterMode] = useState<TreeFilterMode>('ALL');
  const [surfaceMode, setSurfaceMode] = useState<TreeSurfaceMode>('OUTLINER');
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [expandedLegs, setExpandedLegs] = useState<Record<string, boolean>>({});
  const [expandedLayersByNodeId, setExpandedLayersByNodeId] = useState<Record<string, boolean>>({});
  const [isGraphModalOpen, setIsGraphModalOpen] = useState(false);
  const [graphShowBlueprints, setGraphShowBlueprints] = useState(true);
  const [graphOnlyActiveScenario, setGraphOnlyActiveScenario] = useState(false);
  const [graphZoom, setGraphZoom] = useState(0.88);
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    rect: { left: number; right: number; top: number; bottom: number; width: number; height: number };
    payload: TreeNodeTooltipPayload;
  } | null>(null);
  const graphScrollRef = useRef<HTMLDivElement | null>(null);
  const tooltipTimerRef = useRef<number | null>(null);

  const clearTooltipTimer = () => {
    if (tooltipTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
  };

  useEffect(() => {
    const clearTooltip = () => {
      clearTooltipTimer();
      setHoveredTooltip(null);
    };
    window.addEventListener('scroll', clearTooltip, true);
    window.addEventListener('resize', clearTooltip);
    return () => {
      clearTooltipTimer();
      window.removeEventListener('scroll', clearTooltip, true);
      window.removeEventListener('resize', clearTooltip);
    };
  }, []);

  const showNodeTooltip = (el: Element | null, payload: TreeNodeTooltipPayload | undefined) => {
    clearTooltipTimer();
    if (!el || !payload) return;
    // Skip aggressive hover popups on coarse touch devices; use explicit tap or inspect
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none)').matches) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const snapshotRect = {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height
    };
    if (typeof window !== 'undefined') {
      tooltipTimerRef.current = window.setTimeout(() => {
        setHoveredTooltip({ rect: snapshotRect, payload });
        tooltipTimerRef.current = null;
      }, 220);
    } else {
      setHoveredTooltip({ rect: snapshotRect, payload });
    }
  };

  const hideNodeTooltip = (nodeId?: string) => {
    clearTooltipTimer();
    setHoveredTooltip(prev => {
      if (!prev) return null;
      if (!nodeId || prev.payload.nodeId === nodeId) return null;
      return prev;
    });
  };

  // Precompute confirmation summary, invalidation price, and wave completion % for every node in the tree
  const { scenarioTooltipById, legTooltipById } = useMemo(() => {
    const scMap: Record<string, TreeNodeTooltipPayload> = {};
    const legMap: Record<string, TreeNodeTooltipPayload> = {};

    const visitScenario = (scNode: ElliottTreeScenarioNode) => {
      const nodeCandles = (candlesByTf && candlesByTf[scNode.timeframe]) || candles;
      const lastClose =
        nodeCandles.length > 0
          ? nodeCandles[nodeCandles.length - 1].close
          : scNode.scenario.vertices[scNode.scenario.vertices.length - 1]?.price ?? 0;

      const confReport = RulesEngine.generateWaveConfirmationReport(scNode.scenario, {
        candles: nodeCandles,
        parentRole: scNode.parentRole,
        parentWaveLabel: scNode.depth > 0 ? scNode.parentWaveLabel : '',
        timeframe: scNode.timeframe
      });

      const expectedLegs = getExpectedPatternLegsCount(scNode.patternType, scNode.scenario);
      const verts = scNode.scenario.vertices;
      const legCount = Math.max(0, verts.length - 1);
      let confirmedLegCount = 0;
      for (let i = 1; i < verts.length; i++) {
        if (verts[i].isConfirmed !== false) confirmedLegCount++;
      }

      const lastVert = verts[verts.length - 1];
      const prevVert = verts[verts.length - 2];
      const isComplete =
        !scNode.scenario.isPartial &&
        legCount >= expectedLegs &&
        verts.length >= 2 &&
        verts.every(v => v.isConfirmed !== false);

      let waveCompletionPct = 100;
      let waveCompletionLabelFa = `کامل (${legCount} از ${expectedLegs} موج تثبیت‌شده)`;

      if (!isComplete) {
        const doneCount = Math.min(confirmedLegCount, expectedLegs);
        if (lastVert && prevVert && lastVert.isConfirmed === false && expectedLegs > 0) {
          const spanPrice = Math.abs(lastVert.price - prevVert.price);
          const progressRatio =
            spanPrice > 0 && lastClose > 0
              ? Math.max(0.08, Math.min(0.95, Math.abs(lastClose - prevVert.price) / spanPrice))
              : 0.5;
          waveCompletionPct = Math.max(
            5,
            Math.min(98, Math.round(((Math.max(0, doneCount) + progressRatio) / expectedLegs) * 100))
          );
          waveCompletionLabelFa = `${doneCount} از ${expectedLegs} موج تثبیت‌شده · موج ${lastVert.label} در حال تشکیل`;
        } else {
          waveCompletionPct = Math.max(
            5,
            Math.min(96, Math.round((doneCount / Math.max(1, expectedLegs)) * 100))
          );
          waveCompletionLabelFa = `${doneCount} از ${expectedLegs} موج ساختار`;
        }
      }

      const invPrice =
        confReport.invalidationPrice > 0
          ? confReport.invalidationPrice
          : scNode.scenario.invalidationPrice > 0
          ? scNode.scenario.invalidationPrice
          : verts[0]?.price ?? null;

      const invDistPct =
        invPrice && invPrice > 0 && lastClose > 0
          ? Math.round(((invPrice - lastClose) / lastClose) * 1000) / 10
          : null;

      const isInvBreached = Boolean(
        invPrice &&
          invPrice > 0 &&
          lastClose > 0 &&
          ((confReport.direction === 'BULLISH' && lastClose < invPrice) ||
            (confReport.direction === 'BEARISH' && lastClose > invPrice))
      );

      const baseStatusText =
        confReport.confirmationStatus === 'CONFIRMED'
          ? 'تأییدشده'
          : confReport.confirmationStatus === 'CONDITIONAL'
          ? 'تأیید مشروط'
          : 'تأییدنشده';

      const statusLabelFa = scNode.isDiscarded ? `حذف‌شده · ${baseStatusText}` : baseStatusText;

      scMap[scNode.id] = {
        nodeId: scNode.id,
        kind: 'SCENARIO',
        title: scNode.scenario.name.split('(')[0].trim(),
        subtitle: `${scNode.patternShortFa} · ${scNode.subdivisionSignature}`,
        timeframe: scNode.timeframe,
        degreePrefix: scNode.degreeConfig.symbolPrefix,
        accentColor: scNode.scenario.color || scNode.degreeConfig.color,
        confirmationStatus: confReport.confirmationStatus,
        confirmationStatusLabelFa: statusLabelFa,
        confirmationScore: confReport.confirmationScore,
        rulesPassSummary: `سخت ${confReport.hardPassedCount}/${confReport.hardTotalCount} · فرعی ${confReport.softPassedCount}/${confReport.softTotalCount}`,
        confirmationSummaryFa:
          confReport.weaknesses.length > 0 && confReport.confirmationStatus !== 'CONFIRMED'
            ? confReport.weaknesses[0].titleFa
            : confReport.statusLabelFa,
        invalidationPrice: invPrice,
        invalidationDistancePct: invDistPct,
        isInvalidationBreached: isInvBreached,
        waveCompletionPct,
        waveCompletionLabelFa
      };

      for (const leg of scNode.legs) {
        for (const child of leg.drilledScenarios) {
          visitScenario(child);
        }

        const primaryDrilled =
          leg.drilledScenarios.find(c => c.isActive || c.isOnActivePath) ||
          leg.drilledScenarios[0] ||
          null;
        const childTooltip = primaryDrilled ? scMap[primaryDrilled.id] : null;

        // Elliott structural invalidation for this individual leg
        const cleanEnd = leg.shortLabel.replace(/[()VW\[\]\s]/g, '').toUpperCase();
        const isDiagonalParent = scNode.patternType.includes('DIAGONAL');
        let legInvPrice: number | null = childTooltip?.invalidationPrice ?? null;
        if (!legInvPrice) {
          if (cleanEnd === '2' && scNode.legs[0]) {
            legInvPrice = scNode.legs[0].vStart.price;
          } else if (cleanEnd === '4' && !isDiagonalParent && scNode.legs[0]) {
            legInvPrice = scNode.legs[0].vEnd.price;
          } else if (leg.legIndex === 0 && invPrice) {
            legInvPrice = invPrice;
          } else {
            legInvPrice = leg.vStart.price;
          }
        }

        const legInvDistPct =
          legInvPrice && legInvPrice > 0 && lastClose > 0
            ? Math.round(((legInvPrice - lastClose) / lastClose) * 1000) / 10
            : null;
        const isLegUp = leg.vEnd.price >= leg.vStart.price;
        const isLegInvBreached = Boolean(
          legInvPrice &&
            legInvPrice > 0 &&
            lastClose > 0 &&
            ((isLegUp && lastClose < legInvPrice) || (!isLegUp && lastClose > legInvPrice))
        );

        let legCompletionPct = 100;
        let legCompletionLabel = 'تثبیت‌شده (۱۰۰٪)';
        if (childTooltip) {
          legCompletionPct = leg.vEnd.isConfirmed === false ? Math.min(98, childTooltip.waveCompletionPct) : childTooltip.waveCompletionPct;
          legCompletionLabel = `ریزموج ${primaryDrilled!.timeframe}: ${childTooltip.waveCompletionLabelFa}`;
        } else if (leg.vEnd.isConfirmed === false) {
          const legAmp = Math.abs(leg.vEnd.price - leg.vStart.price);
          const prog =
            legAmp > 0 && lastClose > 0
              ? Math.round((Math.abs(lastClose - leg.vStart.price) / legAmp) * 100)
              : 50;
          legCompletionPct = Math.max(5, Math.min(97, prog));
          legCompletionLabel = `در حال تشکیل (${leg.candleSpan} کندل)`;
        } else {
          legCompletionLabel = `تثبیت‌شده · ${leg.candleSpan} کندل`;
        }

        let legConfStatus: WaveConfirmationStatus = 'CONDITIONAL';
        let legConfScore = confReport.confirmationScore;
        let legConfStatusLabel = 'تأیید مشروط';
        let legRulesSummary = `${leg.expectedSubwaveCount} موجی · ${leg.candleSpan} کندل`;
        let legConfSummary = '';

        if (childTooltip) {
          legConfStatus = childTooltip.confirmationStatus;
          legConfScore = childTooltip.confirmationScore;
          legConfStatusLabel = childTooltip.confirmationStatusLabelFa;
          legRulesSummary = childTooltip.rulesPassSummary;
          legConfSummary = `تأییدیه ریزساختار ${primaryDrilled!.timeframe}: ${childTooltip.confirmationSummaryFa}`;
        } else if (leg.vEnd.isConfirmed !== false && leg.candleSpan >= 3 && !isLegInvBreached) {
          legConfStatus = confReport.confirmationStatus === 'UNCONFIRMED' ? 'CONDITIONAL' : 'CONFIRMED';
          legConfScore = Math.max(70, confReport.confirmationScore);
          legConfStatusLabel = legConfStatus === 'CONFIRMED' ? 'تأییدشده' : 'تأیید مشروط';
          legConfSummary = 'پیوت پایانی تثبیت‌شده و بازه کندلی معتبر (≥۳ کندل)';
        } else if (leg.vEnd.isConfirmed === false) {
          legConfStatus = 'CONDITIONAL';
          legConfScore = Math.min(78, Math.max(45, confReport.confirmationScore));
          legConfStatusLabel = 'در حال تشکیل';
          legConfSummary = 'پیوت انتهایی هنوز تثبیت نشده؛ منتظر تکمیل یا ریزشماری بمانید';
        } else {
          legConfStatus = isLegInvBreached ? 'UNCONFIRMED' : 'CONDITIONAL';
          legConfScore = isLegInvBreached ? 30 : 58;
          legConfStatusLabel = isLegInvBreached ? 'ابطال‌شده' : 'نیازمند بررسی';
          legConfSummary = isLegInvBreached
            ? 'قیمت از سطح ابطال این موج عبور کرده است'
            : 'فاصله کندلی کم (<۳ کندل)؛ بررسی در تایم پایین‌تر';
        }

        legMap[leg.id] = {
          nodeId: leg.id,
          kind: 'LEG',
          title: `${leg.legLabel} (${leg.pctChange > 0 ? `+${leg.pctChange}%` : `${leg.pctChange}%`})`,
          subtitle: `${leg.expectedRuleTagFa} · ${leg.expectedSubwaveCount} موجی`,
          timeframe: leg.targetTimeframe || scNode.timeframe,
          degreePrefix: scNode.degreeConfig.symbolPrefix,
          accentColor: leg.role === 'MOTIVE' ? '#34d399' : '#fbbf24',
          confirmationStatus: legConfStatus,
          confirmationStatusLabelFa: legConfStatusLabel,
          confirmationScore: legConfScore,
          rulesPassSummary: legRulesSummary,
          confirmationSummaryFa: legConfSummary,
          invalidationPrice: legInvPrice,
          invalidationDistancePct: legInvDistPct,
          isInvalidationBreached: isLegInvBreached,
          waveCompletionPct: legCompletionPct,
          waveCompletionLabelFa: legCompletionLabel
        };
      }
    };

    forest.roots.forEach(visitScenario);
    return { scenarioTooltipById: scMap, legTooltipById: legMap };
  }, [forest.roots, candles, candlesByTf]);

  const filteredRoots = useMemo(() => {
    return forest.roots.filter(r => {
      if (filterMode === 'VALID') return r.isValid && !r.isDiscarded;
      if (filterMode === 'DRILLED') return r.drilledBranchCount > 0 || r.isOnActivePath;
      return true;
    });
  }, [forest.roots, filterMode]);

  const isScenarioExpanded = (node: ElliottTreeScenarioNode): boolean => {
    if (expandedNodes[node.id] !== undefined) return expandedNodes[node.id];
    // Expand active / active-path / drilled scenarios automatically, plus first root
    return node.isActive || node.isOnActivePath || node.depth > 0 || forest.roots[0]?.id === node.id;
  };

  const isLegExpanded = (leg: ElliottTreeLegBranch): boolean => {
    if (expandedLegs[leg.id] !== undefined) return expandedLegs[leg.id];
    return leg.drilledScenarios.length > 0 || leg.isOnActiveDrillPath;
  };

  const expandOrCollapseAll = (expand: boolean) => {
    const nextNodes: Record<string, boolean> = {};
    const nextLegs: Record<string, boolean> = {};
    const walk = (sc: ElliottTreeScenarioNode) => {
      nextNodes[sc.id] = expand;
      for (const l of sc.legs) {
        nextLegs[l.id] = expand;
        for (const child of l.drilledScenarios) {
          walk(child);
        }
      }
    };
    forest.roots.forEach(walk);
    setExpandedNodes(nextNodes);
    setExpandedLegs(nextLegs);
  };

  const graphRoots = useMemo(() => {
    if (graphOnlyActiveScenario) {
      const activeRoot =
        forest.roots.find(r => r.isOnActivePath || r.scenarioId === activeScenarioId) ||
        forest.roots[0];
      return activeRoot ? [activeRoot] : [];
    }
    return filteredRoots.length > 0 ? filteredRoots : forest.roots;
  }, [graphOnlyActiveScenario, forest.roots, filteredRoots, activeScenarioId]);

  const spatialGraph = useMemo(
    () => computeSpatialGraphLayout(graphRoots, graphShowBlueprints, assetLabel),
    [graphRoots, graphShowBlueprints, assetLabel]
  );

  const selectedGraphNode = useMemo(
    () => spatialGraph.nodes.find(n => n.id === selectedGraphNodeId) || null,
    [spatialGraph.nodes, selectedGraphNodeId]
  );

  const renderScenarioBranch = (
    node: ElliottTreeScenarioNode,
    isLastSibling: boolean
  ): React.ReactNode => {
    const expanded = isScenarioExpanded(node);
    const isHighlighted = node.isActive || node.scenarioId === activeScenarioId;
    const scSummary = validationReportsById[node.scenarioId];
    const validatedOk = scSummary
      ? scSummary.isValid && scSummary.rules.filter((r: RuleValidationItem) => r.type === 'HARD' && !r.passed).length === 0
      : null;

    const flatBadgeTestId =
      testIdPrefix === 'wizard-tree' ? 'wizard-tree-flat-badge' : 'tree-flat-pattern-badge';
    const terminalBadgeTestId =
      testIdPrefix === 'wizard-tree' ? 'wizard-tree-terminal-warning' : 'tree-market-terminal-warning';

    const scTooltip = scenarioTooltipById[node.id];
    const scOverlayFlags = overlayFlagsByScenarioId[node.scenarioId] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
    const scActiveLayerCount = Object.values(scOverlayFlags).filter(Boolean).length;
    const isLayerExpanded = Boolean(expandedLayersByNodeId[node.id]);

    return (
      <div key={node.id} className="relative">
        {/* SVG Elbow Connector for nested scenarios */}
        {node.depth > 0 && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 sm:-right-3 top-0 w-2 sm:w-3 h-full overflow-visible"
          >
            {!isLastSibling && (
              <line
                x1="7"
                y1="0"
                x2="7"
                y2="100%"
                stroke={node.isOnActivePath ? '#22d3ee' : '#334155'}
                strokeWidth="1.25"
                strokeOpacity={node.isOnActivePath ? 0.65 : 0.5}
              />
            )}
            <path
              d="M 7 0 L 7 18 Q 7 22 3 22 L 0 22"
              fill="none"
              stroke={node.isOnActivePath ? '#22d3ee' : '#475569'}
              strokeWidth="1.35"
            />
          </svg>
        )}

        {/* Scenario Row (clean elevation, zero thick stripe, zero static pills) */}
        <div
          data-testid={`${testIdPrefix}-scenario-node-${node.scenarioId}`}
          onClick={() => {
            hideNodeTooltip();
            onSelectScenarioNode(node);
          }}
          onMouseEnter={e => {
            onHoverScenario?.(node.scenarioId);
            showNodeTooltip(e.currentTarget, scTooltip);
          }}
          onMouseLeave={() => {
            onHoverScenario?.(null);
            hideNodeTooltip(node.id);
          }}
          className={`group rounded-xl border px-3 py-2.5 cursor-pointer transition-colors duration-150 space-y-1.5 ${
            node.isDiscarded
              ? 'bg-slate-950/40 border-slate-900/90 opacity-55'
              : isHighlighted
              ? 'bg-[#0e1a33] border-cyan-500/60 shadow-[0_0_0_1px_rgba(34,211,238,0.16)]'
              : node.isOnActivePath
              ? 'bg-[#0b1529] border-indigo-500/45 hover:border-cyan-500/45'
              : 'bg-[#09101f] border-slate-800/85 hover:border-slate-700 hover:bg-[#0d1629]'
          }`}
        >
          {/* Row 1: Expand toggle + Color swatch + Name + Quick Actions */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {node.legs.length > 0 && (
                <button
                  type="button"
                  onMouseEnter={e => {
                    e.stopPropagation();
                    hideNodeTooltip();
                  }}
                  onClick={e => {
                    e.stopPropagation();
                    hideNodeTooltip();
                    setExpandedNodes(prev => ({ ...prev, [node.id]: !expanded }));
                  }}
                  aria-label={expanded ? 'بستن یال‌های موج' : 'باز کردن یال‌های موج'}
                  className="min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1 -mr-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0"
                >
                  {expanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronLeft className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: node.scenario.color || node.degreeConfig.color }}
              />
              <span className="text-xs font-bold text-slate-100 truncate">
                {node.scenario.name}
              </span>
              {node.scenario.isPrimary && (
                <span className="text-[10px] font-semibold text-cyan-300 shrink-0">· اصلی</span>
              )}
            </div>

            <div
              className="flex items-center gap-1.5 shrink-0"
              onClick={e => e.stopPropagation()}
              onMouseEnter={e => {
                e.stopPropagation();
                hideNodeTooltip();
              }}
            >
              {onToggleScenarioOverlay && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-layers-toggle-${node.scenarioId}`}
                  onClick={() => {
                    hideNodeTooltip();
                    setExpandedLayersByNodeId(prev => ({
                      ...prev,
                      [node.id]: !isLayerExpanded
                    }));
                  }}
                  title="لایه های تحلیلی اختصاصی این سناریو"
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                    scActiveLayerCount > 0 || isLayerExpanded
                      ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200'
                      : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>لایه‌ها</span>
                  {scActiveLayerCount > 0 && (
                    <span className="font-mono tabular-nums text-[9.5px] text-cyan-300">
                      ({scActiveLayerCount})
                    </span>
                  )}
                </button>
              )}
              {onOpenConfirmationReport && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-report-${node.scenarioId}`}
                  onClick={() => onOpenConfirmationReport(node)}
                  title="گزارش جامع تأییدیه امواج اختصاصی این سناریو"
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-700/80 bg-slate-900/90 hover:border-cyan-500/50 hover:text-cyan-300 text-slate-300 text-[10px] font-semibold transition-colors whitespace-nowrap"
                >
                  <ClipboardCheck className="w-3 h-3" />
                  <span>گزارش</span>
                </button>
              )}
              {onValidateScenario && (
                <button
                  type="button"
                  onClick={() => onValidateScenario(node)}
                  title="بررسی و اعتبارسنجی قوانین این سناریو"
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-700/80 bg-slate-900/90 hover:border-emerald-500/50 hover:text-emerald-300 text-slate-300 text-[10px] font-semibold transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>قوانین</span>
                </button>
              )}
              <span className="text-[11px] font-mono font-bold text-cyan-300 tabular-nums">
                {node.timeframe}
              </span>
            </div>
          </div>

          {/* Row 2: Clean Inline Elliott Metadata (Zero-Pill Typography with · separators) */}
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-400 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="font-semibold text-slate-300">{node.patternShortFa}</span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-indigo-300 tabular-nums">
                {node.subdivisionSignature}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono" style={{ color: node.degreeConfig.color }}>
                درجه {node.degreeConfig.symbolPrefix}
              </span>
              {node.depth > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300">{node.parentWaveLabel}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
              <span className="text-slate-500">{node.legs.length} یال</span>
              <span className="text-slate-700">·</span>
              {node.isDiscarded ? (
                <span className="text-slate-500">حذف‌شده</span>
              ) : (validatedOk ?? node.isValid) ? (
                <span className="inline-flex items-center gap-0.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{node.scenario.validityScore}%</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-rose-400 font-bold">
                  <XCircle className="w-3 h-3" />
                  <span>{node.scenario.validityScore}%</span>
                </span>
              )}
            </div>
          </div>

          {/* Diagnostic Elliott Rule Alerts (only shown when triggered) */}
          {(!node.consistency.isConsistent ||
            !node.endpointAligned ||
            node.flatFlag?.isFlaggedFlat ||
            node.terminalFlag?.isFlatAtMarketEnd) && (
            <div className="pt-1 space-y-1 text-[10px]">
              {!node.consistency.isConsistent && node.consistency.warningFa && (
                <div className="flex items-start gap-1.5 text-rose-300 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{node.consistency.warningFa}</span>
                </div>
              )}

              {!node.endpointAligned && (
                <div className="flex items-start gap-1.5 text-amber-300 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>نقاط شروع/پایان زیرموج نیاز به هم‌ترازی با بازه موج مادر دارد.</span>
                </div>
              )}

              {node.flatFlag?.isFlaggedFlat && (
                <div
                  data-testid={flatBadgeTestId}
                  title={node.flatFlag.reasonFa}
                  className={`flex items-center gap-1.5 font-mono tabular-nums ${
                    node.flatFlag.isRunningExcluded ? 'text-rose-300' : 'text-amber-300'
                  }`}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>
                    احتمال فلت ({node.flatFlag.subtypeLabelEn} · {node.flatFlag.bRetracePct}%)
                    {node.flatFlag.isRunningExcluded ? ' · حذف فلت جاری' : ''}
                  </span>
                </div>
              )}

              {node.terminalFlag?.isFlatAtMarketEnd && (
                <div
                  data-testid={terminalBadgeTestId}
                  title={node.terminalFlag.warningReasonFa}
                  className="flex items-start gap-1.5 text-rose-300 leading-relaxed"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span data-testid={testIdPrefix === 'wizard-tree' ? 'wizard-tree-terminal-warning-banner' : undefined}>
                    هشدار انتهای بازار: {node.terminalFlag.warningLabelFa}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Per-Scenario Analytical Layer Toggles */}
          {onToggleScenarioOverlay && isLayerExpanded && (
            <div
              onClick={e => e.stopPropagation()}
              className="pt-1.5 border-t border-slate-800/80 flex items-center gap-1 flex-wrap"
            >
              {TREE_LAYER_ITEMS.map(item => {
                const isOn = Boolean(scOverlayFlags[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleScenarioOverlay(item.key, node.scenarioId)}
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold transition-colors ${
                      isOn
                        ? item.activeCls
                        : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              {scActiveLayerCount > 0 && onResetScenarioOverlays && (
                <button
                  type="button"
                  onClick={() => onResetScenarioOverlays(node.scenarioId)}
                  className="px-1.5 py-0.5 rounded border border-slate-800 bg-slate-950/80 text-slate-400 hover:text-rose-300 text-[9.5px] font-semibold transition-colors"
                >
                  خاموش
                </button>
              )}
            </div>
          )}
        </div>

        {/* Inline RuleDiagnosticsPanel if user clicked validate on this scenario */}
        {scSummary && (
          <div className="mt-1.5">
            <RuleDiagnosticsPanel
              scenario={node.scenario}
              summary={scSummary}
              candles={candles}
              parentRole={node.parentRole}
              parentWaveLabel={node.depth > 0 ? node.parentWaveLabel : ''}
              onApplyPattern={p => onApplyPattern?.(p, node.scenarioId)}
              onApplyVertices={v => onApplyVertices?.(v, node.scenarioId)}
              onRevalidate={() => onValidateScenario?.(node)}
              onClose={() => onCloseValidation?.(node.scenarioId)}
              variant="inline"
            />
          </div>
        )}

        {/* Wave Legs + All Sub-waves (Drilled + Expected Elliott Subwave Sequence) */}
        {expanded && node.legs.length > 0 && (
          <div className="mr-2 pr-2 sm:mr-3 sm:pr-3 mt-1.5 space-y-1.5 relative">
            {/* Continuous vertical trunk SVG guide */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 w-2 sm:w-3 h-full overflow-visible"
            >
              <line
                x1="7"
                y1="0"
                x2="7"
                y2="98%"
                stroke={isHighlighted ? '#22d3ee' : '#1e293b'}
                strokeWidth="1.25"
                strokeOpacity={isHighlighted ? 0.5 : 0.9}
              />
            </svg>

            {node.legs.map((leg, lIdx) => {
              const isLastLeg = lIdx === node.legs.length - 1;
              const legExpanded = isLegExpanded(leg);
              const isUp = leg.vEnd.price >= leg.vStart.price;
              const hasDrilled = leg.drilledScenarios.length > 0;

              return (
                <div key={leg.id} className="relative">
                  {/* Leg branch elbow SVG */}
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 sm:-right-3 top-0 w-2 sm:w-3 h-7 overflow-visible"
                  >
                    <path
                      d="M 7 0 L 7 15 Q 7 19 3 19 L 0 19"
                      fill="none"
                      stroke={
                        leg.isOnActiveDrillPath
                          ? '#22d3ee'
                          : leg.role === 'MOTIVE'
                          ? '#10b981'
                          : '#f59e0b'
                      }
                      strokeOpacity={leg.isOnActiveDrillPath ? 0.95 : 0.45}
                      strokeWidth="1.35"
                    />
                    <circle
                      cx="0"
                      cy="19"
                      r="2.4"
                      fill={
                        leg.isOnActiveDrillPath
                          ? '#22d3ee'
                          : leg.role === 'MOTIVE'
                          ? '#10b981'
                          : '#f59e0b'
                      }
                    />
                    {isLastLeg && (
                      <line
                        x1="7"
                        y1="19"
                        x2="7"
                        y2="100%"
                        stroke="#070b14"
                        strokeWidth="3"
                      />
                    )}
                  </svg>

                  <div
                    data-testid={`${testIdPrefix}-leg-node-${leg.id}`}
                    onMouseEnter={e => {
                      onHoverLeg?.(leg.legIndex, node.scenarioId);
                      showNodeTooltip(e.currentTarget, legTooltipById[leg.id]);
                    }}
                    onMouseLeave={() => {
                      onHoverLeg?.(null, node.scenarioId);
                      hideNodeTooltip(leg.id);
                    }}
                    className={`rounded-lg border px-2.5 py-2 transition-colors duration-150 space-y-1.5 ${
                      leg.isOnActiveDrillPath
                        ? 'bg-[#0b182e] border-cyan-500/55'
                        : 'bg-[#070d19] border-slate-800/75 hover:border-slate-700'
                    }`}
                  >
                    {/* Leg Header Line */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <button
                          type="button"
                          onMouseEnter={e => {
                            e.stopPropagation();
                            hideNodeTooltip();
                          }}
                          onClick={() => {
                            hideNodeTooltip();
                            setExpandedLegs(prev => ({ ...prev, [leg.id]: !legExpanded }));
                          }}
                          aria-label={legExpanded ? 'بستن زیرموج‌ها' : 'نمایش زیرموج‌ها'}
                          className="min-h-[30px] min-w-[30px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-0.5 rounded text-slate-500 hover:text-slate-200 transition-colors shrink-0"
                        >
                          {legExpanded ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronLeft className="w-3 h-3" />
                          )}
                        </button>

                        {isUp ? (
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}

                        <span className="font-mono text-[11.5px] font-bold text-slate-100">
                          {leg.legLabel}
                        </span>

                        <span
                          className={`text-[10.5px] font-semibold ${
                            leg.role === 'MOTIVE' ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          · {leg.expectedRuleTagFa}
                        </span>

                        <span
                          className={`font-mono text-[10.5px] tabular-nums font-bold ${
                            leg.pctChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {leg.pctChange > 0 ? `+${leg.pctChange}%` : `${leg.pctChange}%`}
                        </span>
                      </div>

                      {leg.canDrillDeeper && leg.targetTimeframe ? (
                        <button
                          type="button"
                          onMouseEnter={e => {
                            e.stopPropagation();
                            hideNodeTooltip();
                          }}
                          onClick={() => {
                            hideNodeTooltip();
                            onDrillLeg(node, leg);
                          }}
                          className={`min-h-[34px] sm:min-h-0 flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            hasDrilled
                              ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/45 text-cyan-200'
                              : 'bg-indigo-600/20 hover:bg-indigo-600/35 border-indigo-500/45 text-indigo-200'
                          }`}
                        >
                          <Layers className="w-3 h-3 shrink-0" />
                          <span>
                            {hasDrilled
                              ? `${leg.targetTimeframe} (${leg.drilledScenarios.length})`
                              : `ریزشماری ${leg.targetTimeframe}`}
                          </span>
                        </button>
                      ) : (
                        <span
                          className="text-[10px] font-mono text-slate-500 shrink-0"
                          title={leg.stopReasonFa || undefined}
                        >
                          {leg.stopReasonFa ? 'توقف عمق' : 'پایان عمق'}
                        </span>
                      )}
                    </div>

                    {/* Leg Metrics & Wave Nature */}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 font-mono tabular-nums flex-wrap pr-4">
                      <span className="truncate">
                        {leg.vStart.price.toLocaleString()} ← {leg.vEnd.price.toLocaleString()} ·{' '}
                        {leg.candleSpan} کندل
                        {leg.retracementOfPrevPct !== null
                          ? ` · نسبت ${leg.retracementOfPrevPct}%`
                          : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 font-sans text-slate-400 shrink-0">
                        {leg.nature === 'IMPULSIVE_MOMENTUM' ? (
                          <Zap className="w-3 h-3 text-amber-400" />
                        ) : (
                          <GitBranch className="w-3 h-3 text-cyan-400" />
                        )}
                        <span>
                          {leg.nature === 'IMPULSIVE_MOMENTUM' ? 'شتابدار' : 'فرکتالی'}
                        </span>
                      </span>
                    </div>

                    {/* Canonical Elliott Expected Subwaves Strip + Rule Hint */}
                    {legExpanded && (
                      <div className="pr-4 pt-1 border-t border-slate-800/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1 font-mono text-[10px] tabular-nums">
                            <span className="font-sans text-slate-500 ml-1">ساختار زیرموج:</span>
                            {leg.expectedSubwaves.map((sw, sIdx) => (
                              <React.Fragment key={`${leg.id}-sw-${sw.rawLabel}`}>
                                <span
                                  className={`font-bold ${
                                    sw.role === 'MOTIVE' ? 'text-emerald-300' : 'text-amber-300'
                                  }`}
                                >
                                  {sw.formattedLabel}
                                </span>
                                {sIdx < leg.expectedSubwaves.length - 1 && (
                                  <span className="text-slate-600">─</span>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                          {!leg.canDrillDeeper && leg.stopReasonFa && (
                            <span className="text-[10px] text-amber-300/90">{leg.stopReasonFa}</span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 leading-relaxed">
                          {leg.expectedPatternNoteFa}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Recursive Drilled Sub-Scenarios for this Leg */}
                  {legExpanded && hasDrilled && (
                    <div className="mr-2 pr-2 sm:mr-3 sm:pr-3 mt-1.5 space-y-1.5 relative">
                      {leg.drilledScenarios.map((childSc, cIdx) =>
                        renderScenarioBranch(
                          childSc,
                          cIdx === leg.drilledScenarios.length - 1
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderSpatialGraphCanvas = (isModal: boolean) => {
    const viewW = spatialGraph.width;
    const viewH = spatialGraph.height;
    const zoomFactor = isModal ? graphZoom : Math.min(0.75, graphZoom);

    return (
      <div className="flex flex-col flex-1 min-h-0 gap-2">
        {/* Graph Controls */}
        <div className="flex items-center justify-between gap-2 flex-wrap bg-[#09101f] border border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px] shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setGraphOnlyActiveScenario(v => !v)}
              className={`px-2 py-1 rounded-md border font-semibold whitespace-nowrap transition-colors ${
                graphOnlyActiveScenario
                  ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {graphOnlyActiveScenario ? 'فقط سناریوی فعال' : `همه سناریوها (${forest.roots.length})`}
            </button>
            <button
              type="button"
              onClick={() => setGraphShowBlueprints(v => !v)}
              className={`px-2 py-1 rounded-md border font-semibold whitespace-nowrap transition-colors ${
                graphShowBlueprints
                  ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {graphShowBlueprints ? 'نمایش زیرموج‌های مورد انتظار' : 'فقط گره‌های بازشده'}
            </button>
          </div>

          <div className="flex items-center gap-1 font-mono tabular-nums shrink-0">
            <button
              type="button"
              onClick={() => setGraphZoom(z => Math.max(0.45, Math.round((z - 0.12) * 100) / 100))}
              title="کوچک‌نمایی"
              className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10.5px] text-slate-300 px-1.5">
              {Math.round(zoomFactor * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setGraphZoom(z => Math.min(1.6, Math.round((z + 0.12) * 100) / 100))}
              title="بزرگ‌نمایی"
              className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setGraphZoom(0.95)}
              title="بازنشانی نما"
              className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            {isModal && (
              <button
                type="button"
                onClick={() => setIsGraphModalOpen(false)}
                className="flex items-center gap-1 px-2.5 py-1 mr-1 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-sans font-semibold"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>بستن</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable & Zoomable SVG Graph Viewport (LTR inside canvas so left->right tree branches cleanly) */}
        <div
          ref={graphScrollRef}
          dir="ltr"
          className={`relative flex-1 min-h-0 overflow-auto rounded-xl border border-slate-800 bg-[#060a13] ${
            isModal ? 'h-full' : 'h-[300px] sm:h-[400px]'
          }`}
        >
          <div
            style={{
              width: `${Math.round(viewW * zoomFactor)}px`,
              height: `${Math.round(viewH * zoomFactor)}px`
            }}
            className="relative"
          >
            <svg
              viewBox={`0 0 ${viewW} ${viewH}`}
              className="w-full h-full block select-none"
            >
              <defs>
                <pattern id="tree-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="0.9" fill="#1e293b" />
                </pattern>
              </defs>
              <rect width={viewW} height={viewH} fill="url(#tree-dot-grid)" />

              {/* Cubic Bezier Connections */}
              {spatialGraph.edges.map(edge => {
                const dx = (edge.toX - edge.fromX) * 0.48;
                const d = `M ${edge.fromX} ${edge.fromY} C ${edge.fromX + dx} ${edge.fromY}, ${
                  edge.toX - dx
                } ${edge.toY}, ${edge.toX} ${edge.toY}`;
                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={edge.color}
                      strokeWidth={edge.isActive ? 2.4 : 1.35}
                      strokeOpacity={edge.isActive ? 0.95 : 0.42}
                      strokeDasharray={edge.isDashed ? '5 4' : undefined}
                    />
                    <circle
                      cx={edge.toX}
                      cy={edge.toY}
                      r={edge.isActive ? 3.2 : 2.2}
                      fill={edge.color}
                    />
                  </g>
                );
              })}

              {/* Interactive SVG Nodes */}
              {spatialGraph.nodes.map(gNode => {
                const isSelected = selectedGraphNodeId === gNode.id;
                const borderCol = isSelected
                  ? '#22d3ee'
                  : gNode.isInvalid
                  ? '#f43f5e'
                  : gNode.isActive
                  ? '#38bdf8'
                  : '#334155';
                const fillCol =
                  gNode.kind === 'ROOT_ASSET'
                    ? '#111936'
                    : gNode.kind === 'SCENARIO'
                    ? gNode.isActive
                      ? '#10203e'
                      : '#0b1326'
                    : gNode.kind === 'LEG'
                    ? '#091120'
                    : '#070b15';

                const graphTooltip =
                  gNode.kind === 'SCENARIO' && gNode.scenarioNode
                    ? scenarioTooltipById[gNode.scenarioNode.id]
                    : (gNode.kind === 'LEG' || gNode.kind === 'BLUEPRINT') && gNode.legBranch
                    ? legTooltipById[gNode.legBranch.id]
                    : undefined;

                return (
                  <g
                    key={gNode.id}
                    transform={`translate(${gNode.x}, ${gNode.y})`}
                    onMouseEnter={e => {
                      if (gNode.kind === 'SCENARIO' && gNode.scenarioNode) {
                        onHoverScenario?.(gNode.scenarioNode.scenarioId);
                      } else if (
                        (gNode.kind === 'LEG' || gNode.kind === 'BLUEPRINT') &&
                        gNode.parentScenarioNode &&
                        gNode.legBranch
                      ) {
                        onHoverLeg?.(gNode.legBranch.legIndex, gNode.parentScenarioNode.scenarioId);
                      }
                      showNodeTooltip(e.currentTarget, graphTooltip);
                    }}
                    onMouseLeave={() => {
                      if (gNode.kind === 'SCENARIO') {
                        onHoverScenario?.(null);
                      } else if (gNode.parentScenarioNode) {
                        onHoverLeg?.(null, gNode.parentScenarioNode.scenarioId);
                      }
                      if (graphTooltip) hideNodeTooltip(graphTooltip.nodeId);
                    }}
                    onClick={() => {
                      setSelectedGraphNodeId(gNode.id);
                      if (gNode.kind === 'SCENARIO' && gNode.scenarioNode) {
                        onSelectScenarioNode(gNode.scenarioNode);
                      } else if (
                        (gNode.kind === 'LEG' || gNode.kind === 'BLUEPRINT') &&
                        gNode.parentScenarioNode &&
                        gNode.legBranch
                      ) {
                        onHoverLeg?.(gNode.legBranch.legIndex, gNode.parentScenarioNode.scenarioId);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={gNode.width}
                      height={gNode.height}
                      rx={10}
                      fill={fillCol}
                      stroke={borderCol}
                      strokeWidth={gNode.isActive || isSelected ? 1.8 : 1}
                    />
                    {/* Color Indicator Square */}
                    <rect
                      x={10}
                      y={12}
                      width={8}
                      height={8}
                      rx={2}
                      fill={gNode.accentColor}
                    />
                    <text
                      x={24}
                      y={19}
                      fill="#f1f5f9"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="Vazirmatn, sans-serif"
                    >
                      {gNode.title.length > 23 ? `${gNode.title.slice(0, 22)}…` : gNode.title}
                    </text>
                    <text
                      x={10}
                      y={36}
                      fill="#94a3b8"
                      fontSize="9.5"
                      fontFamily="Vazirmatn, sans-serif"
                    >
                      {gNode.subtitle.length > 29
                        ? `${gNode.subtitle.slice(0, 28)}…`
                        : gNode.subtitle}
                    </text>
                    <text
                      x={10}
                      y={gNode.height - 9}
                      fill={gNode.isInvalid ? '#fb7185' : '#38bdf8'}
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {gNode.meta.length > 30 ? `${gNode.meta.slice(0, 29)}…` : gNode.meta}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Selected Graph Node Action Inspector */}
        {selectedGraphNode && (
          <div className="rounded-xl bg-[#0b1326] border border-cyan-500/40 px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-[11px] shrink-0">
            <div className="min-w-0 space-y-0.5">
              <div className="font-bold text-white flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: selectedGraphNode.accentColor }}
                />
                <span className="truncate">{selectedGraphNode.title}</span>
              </div>
              <div className="text-slate-400 truncate">
                {selectedGraphNode.subtitle} · {selectedGraphNode.meta}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {selectedGraphNode.kind === 'SCENARIO' && selectedGraphNode.scenarioNode && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectScenarioNode(selectedGraphNode.scenarioNode!);
                    if (isModal) setIsGraphModalOpen(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>نمایش روی چارت</span>
                </button>
              )}

              {(selectedGraphNode.kind === 'LEG' || selectedGraphNode.kind === 'BLUEPRINT') &&
                selectedGraphNode.parentScenarioNode &&
                selectedGraphNode.legBranch &&
                selectedGraphNode.legBranch.canDrillDeeper && (
                  <button
                    type="button"
                    onClick={() => {
                      onDrillLeg(
                        selectedGraphNode.parentScenarioNode!,
                        selectedGraphNode.legBranch!
                      );
                      if (isModal) setIsGraphModalOpen(false);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
                  >
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                    <span>
                      ورود به ریزساختار {selectedGraphNode.legBranch.targetTimeframe}
                    </span>
                  </button>
                )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5 min-w-0 max-w-full overflow-x-hidden">
      {/* Forest Summary & Surface Controls */}
      <div className="rounded-xl bg-[#09101f] border border-slate-800/90 p-2.5 space-y-2 overflow-hidden">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-white min-w-0">
            <GitBranch className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="truncate">جنگل فرکتالی کامل امواج ({forest.roots.length} سناریو)</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-slate-400 shrink-0">
            <span className="text-emerald-400 font-bold">{forest.validScenariosCount} معتبر</span>
            <span className="text-slate-700">·</span>
            <span>{forest.totalLegsCount} یال</span>
            <span className="text-slate-700">·</span>
            <span className="text-cyan-300">عمق {forest.maxDepthReached + 1}</span>
          </div>
        </div>

        {/* Interactive Toolbar */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          {/* Filter Segmented Control */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[10.5px] max-w-full overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              همه ({forest.roots.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('VALID')}
              className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'VALID'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              معتبر
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('DRILLED')}
              className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'DRILLED'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              زیرموج‌دار
            </button>
          </div>

          {/* View Mode & Expand Controls */}
          <div className="flex items-center gap-1 flex-wrap">
            {surfaceMode === 'OUTLINER' && (
              <>
                <button
                  type="button"
                  onClick={() => expandOrCollapseAll(true)}
                  title="باز کردن همه سناریوها و یال‌ها"
                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white transition-colors"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => expandOrCollapseAll(false)}
                  title="بستن همه"
                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white transition-colors"
                >
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() =>
                setSurfaceMode(m => (m === 'OUTLINER' ? 'GRAPH_INLINE' : 'OUTLINER'))
              }
              className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                surfaceMode === 'GRAPH_INLINE'
                  ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{surfaceMode === 'OUTLINER' ? 'گراف' : 'فهرست درختی'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsGraphModalOpen(true)}
              title="نمایش نقشه درختی تمام‌صفحه با زوم و جابجایی"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/45 text-indigo-200 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">تمام‌صفحه</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tree Content */}
      {filteredRoots.length === 0 ? (
        <div className="p-4 rounded-xl bg-[#09101f] border border-slate-800 text-center text-xs text-slate-400">
          سناریویی مطابق این فیلتر یافت نشد. فیلتر «همه» را انتخاب کنید.
        </div>
      ) : surfaceMode === 'GRAPH_INLINE' ? (
        renderSpatialGraphCanvas(false)
      ) : (
        <div className="space-y-2.5">
          {filteredRoots.map((rootNode, rIdx) =>
            renderScenarioBranch(rootNode, rIdx === filteredRoots.length - 1)
          )}
        </div>
      )}

      {/* Full-Screen Spatial Interactive Graph Modal */}
      {isGraphModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نقشه گراف فرکتالی امواج الیوت"
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm p-2 sm:p-5 flex flex-col gap-2 sm:gap-3 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <GitBranch className="w-5 h-5 text-cyan-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                نقشه درختی کامل امواج الیوت · {assetLabel}
              </h3>
            </div>
            <div className="text-xs font-mono text-slate-400 hidden sm:flex items-center gap-2 tabular-nums shrink-0">
              <span className="text-emerald-400">● اصلی ۵ موجی</span>
              <span className="text-amber-400">● اصلاحی ۳ موجی</span>
              <span className="text-cyan-400">● مسیر فعال چارت</span>
              <span className="text-rose-400">● خطای قانون</span>
            </div>
          </div>

          {renderSpatialGraphCanvas(true)}
        </div>
      )}

      {/* Viewport-Clamped Non-Overlapping Portal Hover Tooltip for Fractal Tree Nodes */}
      {hoveredTooltip &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const { rect, payload } = hoveredTooltip;
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
            const tooltipWidth = Math.min(284, Math.max(220, vw - 20));
            const estimatedHeight = 166;

            // Prefer placing BESIDE the tree node (over chart margin) so sibling nodes & buttons inside the tree are never covered!
            const fitsLeft = rect.left - tooltipWidth - 14 >= 10;
            const fitsRight = rect.right + tooltipWidth + 14 <= vw - 10;
            let left: number;
            let top: number;

            if (vw >= 768 && (fitsLeft || fitsRight)) {
              left = fitsLeft ? rect.left - tooltipWidth - 14 : rect.right + 14;
              top = Math.max(10, Math.min(vh - estimatedHeight - 10, rect.top));
            } else {
              left = Math.max(10, Math.min(vw - tooltipWidth - 10, rect.left + rect.width / 2 - tooltipWidth / 2));
              top = rect.top - estimatedHeight - 10;
              if (top < 10) {
                top = Math.min(vh - estimatedHeight - 10, rect.bottom + 10);
              }
              top = Math.max(10, top);
            }

            const statusColor =
              payload.confirmationStatus === 'CONFIRMED'
                ? 'text-emerald-300'
                : payload.confirmationStatus === 'CONDITIONAL'
                ? 'text-amber-300'
                : 'text-rose-300';

            const statusBarColor =
              payload.confirmationStatus === 'CONFIRMED'
                ? 'bg-emerald-500'
                : payload.confirmationStatus === 'CONDITIONAL'
                ? 'bg-amber-400'
                : 'bg-rose-500';

            return (
              <div
                data-testid="fractal-tree-node-tooltip"
                role="tooltip"
                dir="rtl"
                style={{ left, top, width: tooltipWidth }}
                className="fixed z-[9999] pointer-events-none rounded-xl bg-[#091122]/95 border border-slate-700/90 shadow-2xl p-3 space-y-2 text-right backdrop-blur-md"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1"
                      style={{ backgroundColor: payload.accentColor }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{payload.title}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {payload.subtitle} · {payload.timeframe}
                        {payload.degreePrefix ? ` · درجه ${payload.degreePrefix}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className={`font-mono font-bold text-xs tabular-nums shrink-0 ${statusColor}`}>
                    {payload.confirmationScore}%
                  </span>
                </div>

                {/* Confirmation Status Summary */}
                <div className="p-2 rounded-lg bg-slate-950/85 border border-slate-800/80 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className={`inline-flex items-center gap-1 font-bold ${statusColor}`}>
                      {payload.confirmationStatus === 'CONFIRMED' ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : payload.confirmationStatus === 'CONDITIONAL' ? (
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                      ) : (
                        <XCircle className="w-3 h-3 shrink-0" />
                      )}
                      <span>{payload.confirmationStatusLabelFa}</span>
                    </span>
                    <span className="font-mono text-[9.5px] text-slate-400 tabular-nums">
                      {payload.rulesPassSummary}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-relaxed line-clamp-2">
                    {payload.confirmationSummaryFa}
                  </p>
                </div>

                {/* Invalidation Price & Wave Completion % */}
                <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                  <div className="p-1.5 rounded-lg bg-slate-950/75 border border-slate-800/80 space-y-0.5">
                    <div className="text-[9.5px] text-slate-400">قیمت ابطال</div>
                    <div
                      className={`font-mono font-bold tabular-nums ${
                        payload.isInvalidationBreached ? 'text-rose-400' : 'text-rose-300'
                      }`}
                    >
                      {formatTooltipPrice(payload.invalidationPrice)}
                    </div>
                    <div className="text-[9.5px] font-mono tabular-nums text-slate-400">
                      {payload.isInvalidationBreached
                        ? 'ابطال فعال شد'
                        : payload.invalidationDistancePct !== null
                        ? `${payload.invalidationDistancePct > 0 ? '+' : ''}${payload.invalidationDistancePct}% فاصله`
                        : '—'}
                    </div>
                  </div>

                  <div className="p-1.5 rounded-lg bg-slate-950/75 border border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] text-slate-400">تکمیل موج</span>
                      <span className="font-mono font-bold tabular-nums text-cyan-300">
                        {payload.waveCompletionPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${statusBarColor} transition-all duration-200`}
                        style={{ width: `${Math.max(4, Math.min(100, payload.waveCompletionPct))}%` }}
                      />
                    </div>
                    <div className="text-[9.5px] text-slate-400 truncate">
                      {payload.waveCompletionLabelFa}
                    </div>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
};

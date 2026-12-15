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
  TreeHoverHighlight,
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
  Eye,
  Compass,
  ChevronsDownUp,
  ChevronsUpDown,
  ArrowUpLeft,
  ClipboardCheck,
  Crosshair,
  Maximize
} from 'lucide-react';
import { useOptionalAppTheme } from './AppThemeContext';

export interface InteractiveElliottTreeProps {
  forest: ElliottFractalForest;
  activeScenarioId: string;
  onSelectScenarioNode: (node: ElliottTreeScenarioNode) => void;
  onDrillLeg: (parentNode: ElliottTreeScenarioNode, leg: ElliottTreeLegBranch) => void;
  onHoverScenario?: (scenarioId: string | null) => void;
  onHoverLeg?: (legIndex: number | null, scenarioId: string) => void;
  onHoverTreeNode?: (payload: TreeHoverHighlight | null) => void;
  onSelectTreeLeg?: (
    node: ElliottTreeScenarioNode,
    leg: ElliottTreeLegBranch,
    highlight: TreeHoverHighlight
  ) => void;
  selectedHighlightNodeId?: string | null;
  showSubWaves?: boolean;
  onToggleShowSubWaves?: () => void;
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
  { key: 'prz', label: 'PRZ', activeCls: 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/45 text-amber-800 dark:text-amber-200' },
  { key: 'tmv', label: 'TMV', activeCls: 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-500/45 text-sky-800 dark:text-sky-200' },
  { key: 'fibLayers', label: 'فیبو', activeCls: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/45 text-emerald-800 dark:text-emerald-200' },
  { key: 'fibTimeZones', label: 'زمان فیبو', activeCls: 'bg-teal-50 dark:bg-teal-500/15 border-teal-300 dark:border-teal-500/45 text-teal-800 dark:text-teal-200' },
  { key: 'targets', label: 'اهداف', activeCls: 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-300 dark:border-indigo-500/45 text-indigo-800 dark:text-indigo-200' },
  { key: 'expectedPath', label: 'مسیر', activeCls: 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200' },
  { key: 'patternGuides', label: 'خطوط الگو', activeCls: 'bg-violet-50 dark:bg-violet-500/15 border-violet-300 dark:border-violet-500/45 text-violet-800 dark:text-violet-200' },
  { key: 'subwaves', label: 'زیر امواج', activeCls: 'bg-teal-50 dark:bg-teal-500/20 border-teal-300 dark:border-teal-500/50 text-teal-800 dark:text-teal-200' }
];

function collectScenarioHighlightChildren(
  scNode: ElliottTreeScenarioNode,
  maxDepth = 3,
  seen = new Set<string>()
): NonNullable<TreeHoverHighlight['drilledChildren']> {
  const out: NonNullable<TreeHoverHighlight['drilledChildren']> = [];
  const walk = (node: ElliottTreeScenarioNode, d: number) => {
    if (d > maxDepth) return;
    for (const l of node.legs) {
      for (const ch of l.drilledScenarios) {
        if (!ch.isDiscarded && ch.scenario.vertices.length >= 2) {
          const v0 = ch.scenario.vertices[0];
          const vLast = ch.scenario.vertices[ch.scenario.vertices.length - 1];
          const dedupeKey = `${ch.id}::${ch.scenarioId}::${ch.timeframe}::${v0?.timestamp ?? 0}::${vLast?.timestamp ?? 0}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          out.push({
            scenarioId: ch.scenarioId,
            timeframe: ch.timeframe,
            label: ch.scenario.name.split('(')[0].trim(),
            color: ch.scenario.color || ch.degreeConfig.color,
            vertices: ch.scenario.vertices
          });
          walk(ch, d + 1);
        }
      }
    }
  };
  walk(scNode, 1);
  return out;
}

function collectLegHighlightChildren(
  leg: ElliottTreeLegBranch
): NonNullable<TreeHoverHighlight['drilledChildren']> {
  const seen = new Set<string>();
  const out: NonNullable<TreeHoverHighlight['drilledChildren']> = [];
  for (const ch of leg.drilledScenarios) {
    if (!ch.isDiscarded && ch.scenario.vertices.length >= 2) {
      const v0 = ch.scenario.vertices[0];
      const vLast = ch.scenario.vertices[ch.scenario.vertices.length - 1];
      const dedupeKey = `${ch.id}::${ch.scenarioId}::${ch.timeframe}::${v0?.timestamp ?? 0}::${vLast?.timestamp ?? 0}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        out.push({
          scenarioId: ch.scenarioId,
          timeframe: ch.timeframe,
          label: ch.scenario.name.split('(')[0].trim(),
          color: ch.scenario.color || ch.degreeConfig.color,
          vertices: ch.scenario.vertices
        });
      }
      out.push(...collectScenarioHighlightChildren(ch, 2, seen));
    }
  }
  return out;
}

function buildScenarioHoverHighlight(node: ElliottTreeScenarioNode): TreeHoverHighlight {
  const verts = node.scenario.vertices || [];
  const startV = verts[0];
  const endV = verts[verts.length - 1];
  return {
    kind: 'SCENARIO',
    nodeId: node.id,
    ownerNodeId: node.id,
    parentNodeId: node.parentScenarioId,
    depth: node.depth,
    scenarioId: node.scenarioId,
    parentScenarioId: node.parentScenarioId,
    legIndex: node.parentLegIndex,
    timeframe: node.timeframe,
    label: node.scenario.name.split('(')[0].trim(),
    subtitle: `${node.patternShortFa} · ${node.subdivisionSignature}`,
    color: node.scenario.color || node.degreeConfig.color || '#38bdf8',
    startTimestamp: startV?.timestamp ?? 0,
    endTimestamp: endV?.timestamp ?? 0,
    startPrice: startV?.price,
    endPrice: endV?.price,
    role: node.parentRole,
    vertices: verts,
    drilledChildren: collectScenarioHighlightChildren(node)
  };
}

function buildLegHoverHighlight(
  parentNode: ElliottTreeScenarioNode,
  leg: ElliottTreeLegBranch
): TreeHoverHighlight {
  return {
    kind: 'LEG',
    nodeId: leg.id,
    ownerNodeId: parentNode.id,
    parentNodeId: parentNode.id,
    depth: parentNode.depth,
    scenarioId: parentNode.scenarioId,
    parentScenarioId: parentNode.parentScenarioId,
    legIndex: leg.legIndex,
    role: leg.role,
    timeframe: leg.targetTimeframe || parentNode.timeframe,
    label: leg.legLabel,
    subtitle: `${leg.expectedRuleTagFa} · ${leg.expectedSubwaveCount} موجی`,
    color: leg.role === 'MOTIVE' ? '#34d399' : '#fbbf24',
    startTimestamp: leg.vStart.timestamp,
    endTimestamp: leg.vEnd.timestamp,
    startPrice: leg.vStart.price,
    endPrice: leg.vEnd.price,
    drilledChildren: collectLegHighlightChildren(leg)
  };
}

function buildBlueprintHoverHighlight(
  parentNode: ElliottTreeScenarioNode,
  leg: ElliottTreeLegBranch,
  subIndex?: number,
  subFormattedLabel?: string,
  subRole?: 'MOTIVE' | 'CORRECTIVE'
): TreeHoverHighlight {
  const totalSubs = Math.max(1, leg.expectedSubwaves.length);
  const startTs = leg.vStart.timestamp;
  const endTs = leg.vEnd.timestamp;
  const startPrice = leg.vStart.price;
  const endPrice = leg.vEnd.price;

  let sliceStartTs = startTs;
  let sliceEndTs = endTs;
  let sliceStartPrice = startPrice;
  let sliceEndPrice = endPrice;
  let label = `زیرساختار ${leg.legLabel}`;

  if (typeof subIndex === 'number' && subIndex >= 0 && subIndex < totalSubs) {
    const f0 = subIndex / totalSubs;
    const f1 = (subIndex + 1) / totalSubs;
    sliceStartTs = startTs + (endTs - startTs) * f0;
    sliceEndTs = startTs + (endTs - startTs) * f1;
    sliceStartPrice = startPrice + (endPrice - startPrice) * f0;
    sliceEndPrice = startPrice + (endPrice - startPrice) * f1;
    label = `ریزموج ${subFormattedLabel || subIndex + 1} از ${leg.legLabel}`;
  }

  return {
    kind: 'BLUEPRINT',
    nodeId: typeof subIndex === 'number' ? `${leg.id}__bp_${subIndex}` : `${leg.id}__bp`,
    ownerNodeId: parentNode.id,
    parentNodeId: leg.id,
    depth: parentNode.depth + 1,
    scenarioId: parentNode.scenarioId,
    parentScenarioId: parentNode.parentScenarioId,
    legIndex: leg.legIndex,
    subWaveIndex: typeof subIndex === 'number' ? subIndex : undefined,
    role: subRole || leg.role,
    timeframe: leg.targetTimeframe || parentNode.timeframe,
    label,
    subtitle: `${leg.expectedRuleTagFa} · الگوی ${leg.expectedSubwaveCount} موجی`,
    color: (subRole || leg.role) === 'MOTIVE' ? '#2dd4bf' : '#f59e0b',
    startTimestamp: sliceStartTs,
    endTimestamp: sliceEndTs,
    startPrice: sliceStartPrice,
    endPrice: sliceEndPrice,
    drilledChildren: typeof subIndex === 'number' ? undefined : collectLegHighlightChildren(leg)
  };
}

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
  validityScore?: number;
  role?: 'MOTIVE' | 'CORRECTIVE' | 'ROOT';
  scenarioNode?: ElliottTreeScenarioNode;
  legBranch?: ElliottTreeLegBranch;
  parentScenarioNode?: ElliottTreeScenarioNode;
}

interface GraphEdge {
  id: string;
  fromId: string;
  toId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  isActive: boolean;
  isDashed: boolean;
}

const LAYOUT_CFG = {
  colStep: 294,
  rowGap: 18,
  padX: 36,
  padY: 32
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
    validityScore?: number;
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
    if (showBlueprintLeaves) {
      if (leg.drilledScenarios.length > 0) {
        for (const childSc of leg.drilledScenarios) {
          legChildren.push(buildScenarioItem(childSc));
        }
      } else {
        const bpSeq = leg.expectedSubwaves.map(s => s.formattedLabel).join(' · ');
        legChildren.push({
          id: `${leg.id}__bp`,
          kind: 'BLUEPRINT',
          title:
            leg.expectedSubwaveCount === 5
              ? `الگوی ۵ موجی (${bpSeq})`
              : `الگوی ۳ موجی (${bpSeq})`,
          subtitle: leg.canDrillDeeper
            ? `ساختار مورد انتظار در تایم‌فریم ${leg.targetTimeframe}`
            : leg.stopReasonFa || 'مرز عمق فرکتالی',
          meta: leg.expectedRuleTagFa,
          accentColor: leg.role === 'MOTIVE' ? '#10b981' : '#f59e0b',
          isActive: false,
          isInvalid: false,
          role: leg.role,
          width: 236,
          height: 68,
          legBranch: leg,
          parentScenarioNode: parentSc,
          children: []
        });
      }
    }

    const pctTxt = leg.pctChange >= 0 ? `+${leg.pctChange}%` : `${leg.pctChange}%`;
    return {
      id: leg.id,
      kind: 'LEG',
      title: `${leg.legLabel} (${pctTxt})`,
      subtitle: `${leg.expectedSubwaveCount} موجی · ${leg.nature === 'IMPULSIVE_MOMENTUM' ? 'شتابدار' : 'فرکتالی'}`,
      meta: leg.targetTimeframe
        ? `${leg.candleSpan} کندل · ${leg.canDrillDeeper ? `تایم هدف ${leg.targetTimeframe}` : 'انتهای عمق'}`
        : `${leg.candleSpan} کندل`,
      accentColor: leg.role === 'MOTIVE' ? '#34d399' : '#fbbf24',
      isActive: leg.isOnActiveDrillPath,
      isInvalid: false,
      role: leg.role,
      width: 226,
      height: 82,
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
      validityScore: scNode.scenario.validityScore,
      role: scNode.parentRole,
      width: 244,
      height: 92,
      scenarioNode: scNode,
      children: legItems
    };
  };

  const rootItem: TempTreeItem = {
    id: 'graph_asset_root',
    kind: 'ROOT_ASSET',
    title: assetLabel || 'ساختار کلان فرکتالی',
    subtitle: `${roots.length} سناریوی ریشه · نقشه درختی`,
    meta: 'ریشه الیوت',
    accentColor: '#818cf8',
    isActive: true,
    isInvalid: false,
    role: 'ROOT',
    width: 212,
    height: 76,
    children: roots.map(r => buildScenarioItem(r))
  };

  const countLeafUnits = (item: TempTreeItem): number => {
    if (item.children.length === 0) return 1;
    return item.children.reduce((sum, ch) => sum + countLeafUnits(ch), 0);
  };

  const nodes: GraphPositionedNode[] = [];
  const edges: GraphEdge[] = [];
  const unitHeight = 104;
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
        validityScore: item.validityScore,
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
      validityScore: item.validityScore,
      role: item.role,
      scenarioNode: item.scenarioNode,
      legBranch: item.legBranch,
      parentScenarioNode: item.parentScenarioNode
    });

    for (const cp of childPlacements) {
      const childX = LAYOUT_CFG.padX + (depth + 1) * LAYOUT_CFG.colStep;
      edges.push({
        id: `${item.id}__${cp.child.id}`,
        fromId: item.id,
        toId: cp.child.id,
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
  const height = Math.max(320, LAYOUT_CFG.padY * 2 + totalUnits * unitHeight);

  return { nodes, edges, width, height };
}

export const InteractiveElliottTree: React.FC<InteractiveElliottTreeProps> = ({
  forest,
  activeScenarioId,
  onSelectScenarioNode,
  onDrillLeg,
  onHoverScenario,
  onHoverLeg,
  onHoverTreeNode,
  onSelectTreeLeg,
  selectedHighlightNodeId = null,
  showSubWaves: controlledShowSubWaves,
  onToggleShowSubWaves,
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
  const appTheme = useOptionalAppTheme();
  const isDark = appTheme ? appTheme.isDark : true;

  const effectiveShowSubWaves = Boolean(
    controlledShowSubWaves ?? overlayFlagsByScenarioId[activeScenarioId]?.subwaves
  );

  const handleToggleSubWaves = () => {
    if (onToggleShowSubWaves) {
      onToggleShowSubWaves();
      return;
    }
    if (onToggleScenarioOverlay) {
      onToggleScenarioOverlay('subwaves', activeScenarioId);
    }
  };

  const canControlSubWaves = Boolean(onToggleShowSubWaves || onToggleScenarioOverlay);

  const renderShowSubWavesCheckbox = (compact = false) => {
    if (!canControlSubWaves) return null;
    const subTreeCount = forest.totalDrilledBranchesCount || 0;
    return (
      <label
        data-testid={`${testIdPrefix}-show-subwaves-toggle`}
        title="نمایش یا مخفی کردن ساختار زیرموج‌های درختی (زیردرخت) مستقیم روی کندل‌های تایم‌فریم جاری چارت"
        className={`group inline-flex items-center gap-1.5 cursor-pointer select-none rounded-lg border transition-all duration-150 whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-1 text-[10.5px]' : 'px-2.5 py-1 text-[11px]'
        } ${
          effectiveShowSubWaves
            ? 'bg-teal-50 dark:bg-teal-500/15 border-teal-400 dark:border-teal-400/55 text-teal-800 dark:text-teal-100 shadow-[0_0_0_1px_rgba(45,212,191,0.12)]'
            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <input
          type="checkbox"
          checked={effectiveShowSubWaves}
          onChange={handleToggleSubWaves}
          className="sr-only"
        />
        <span
          aria-hidden="true"
          className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition-colors shrink-0 ${
            effectiveShowSubWaves
              ? 'bg-teal-500 dark:bg-teal-400 border-teal-600 dark:border-teal-300 text-white dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border-slate-400 dark:border-slate-600 text-transparent group-hover:border-slate-500 dark:group-hover:border-slate-400'
          }`}
        >
          <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 fill-none stroke-current" strokeWidth="2.2">
            <path d="M2.5 6.2L5 8.7L9.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="font-semibold">نمایش زیر امواج</span>
        {subTreeCount > 0 && (
          <span
            className={`font-mono text-[9.5px] tabular-nums px-1 rounded ${
              effectiveShowSubWaves
                ? 'bg-teal-100 dark:bg-teal-400/20 text-teal-800 dark:text-teal-200'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {subTreeCount}
          </span>
        )}
      </label>
    );
  };
  const [showTreeSubWaves, setShowTreeSubWaves] = useState(true);
  const [localSelectedLegId, setLocalSelectedLegId] = useState<string | null>(null);
  const [scopedHoveredNodeId, setScopedHoveredNodeId] = useState<string | null>(null);
  const activeSelectedHighlightId = selectedHighlightNodeId ?? localSelectedLegId;

  const clearScopedHoverIfMatching = (leavingId: string, scenarioIdForLegClear?: string) => {
    setScopedHoveredNodeId(prev => (prev === leavingId ? null : prev));
    onHoverScenario?.(null);
    if (scenarioIdForLegClear) {
      onHoverLeg?.(null, scenarioIdForLegClear);
    }
    onHoverTreeNode?.(null);
  };

  const triggerSelectLeg = (
    parentNode: ElliottTreeScenarioNode,
    leg: ElliottTreeLegBranch,
    payload: TreeHoverHighlight
  ) => {
    setLocalSelectedLegId(payload.nodeId);
    onSelectTreeLeg?.(parentNode, leg, {
      ...payload,
      isSelected: true,
      focusNonce: Date.now()
    });
  };

  const renderTreeSubWavesSwitch = (compact = false) => (
    <button
      type="button"
      role="switch"
      aria-checked={showTreeSubWaves}
      data-testid={`${testIdPrefix}-subwaves-visibility-switch`}
      onClick={() => {
        setShowTreeSubWaves(prev => {
          const next = !prev;
          setGraphShowBlueprints(next);
          return next;
        });
      }}
      title="نمایش یا مخفی‌سازی زیرموج‌ها و زیردرخت‌ها درون نمای درختی"
      className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        compact ? 'px-2 py-1 text-[10.5px]' : 'px-2.5 py-1 text-[11px]'
      } ${
        showTreeSubWaves
          ? 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-100'
          : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-400 dark:hover:border-slate-700'
      }`}
    >
      <span
        dir="ltr"
        aria-hidden="true"
        className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
          showTreeSubWaves ? 'bg-cyan-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
        }`}
      >
        <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
      </span>
      <span className="font-semibold">زیرموج‌های درخت</span>
    </button>
  );

  const [filterMode, setFilterMode] = useState<TreeFilterMode>('ALL');
  const [surfaceMode, setSurfaceMode] = useState<TreeSurfaceMode>('OUTLINER');
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [expandedLegs, setExpandedLegs] = useState<Record<string, boolean>>({});
  const [expandedLayersByNodeId, setExpandedLayersByNodeId] = useState<Record<string, boolean>>({});
  const [isGraphModalOpen, setIsGraphModalOpen] = useState(false);
  const [fullscreenSurface, setFullscreenSurface] = useState<'OUTLINER' | 'GRAPH'>('OUTLINER');
  const [graphShowBlueprints, setGraphShowBlueprints] = useState(true);
  const [graphOnlyActiveScenario, setGraphOnlyActiveScenario] = useState(false);
  const [graphView, setGraphView] = useState<{ zoom: number; panX: number; panY: number }>({
    zoom: 0.9,
    panX: 18,
    panY: 18
  });
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    rect: { left: number; right: number; top: number; bottom: number; width: number; height: number };
    payload: TreeNodeTooltipPayload;
  } | null>(null);
  const graphViewportRef = useRef<HTMLDivElement | null>(null);
  const graphDragRef = useRef<{
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const graphPinchRef = useRef<{
    startDist: number;
    startZoom: number;
    midX: number;
    midY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const graphIgnoreClickRef = useRef<boolean>(false);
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

  const openTreeFullscreen = (preferred?: 'OUTLINER' | 'GRAPH') => {
    clearTooltipTimer();
    setHoveredTooltip(null);
    setFullscreenSurface(preferred ?? (surfaceMode === 'GRAPH_INLINE' ? 'GRAPH' : 'OUTLINER'));
    setIsGraphModalOpen(true);
  };

  useEffect(() => {
    if (!isGraphModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsGraphModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isGraphModalOpen]);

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
    () => computeSpatialGraphLayout(graphRoots, showTreeSubWaves && graphShowBlueprints, assetLabel),
    [graphRoots, showTreeSubWaves, graphShowBlueprints, assetLabel]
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
                stroke={node.isOnActivePath ? '#06b6d4' : isDark ? '#334155' : '#cbd5e1'}
                strokeWidth="1.25"
                strokeOpacity={node.isOnActivePath ? 0.75 : 0.7}
              />
            )}
            <path
              d="M 7 0 L 7 18 Q 7 22 3 22 L 0 22"
              fill="none"
              stroke={node.isOnActivePath ? '#06b6d4' : isDark ? '#475569' : '#94a3b8'}
              strokeWidth="1.35"
            />
          </svg>
        )}

        {/* Scenario Row (clean elevation, isolated node-scoped hover) */}
        <div
          data-testid={`${testIdPrefix}-scenario-node-${node.scenarioId}`}
          data-tree-node-id={node.id}
          data-hovered={scopedHoveredNodeId === node.id ? 'true' : 'false'}
          onClick={e => {
            e.stopPropagation();
            hideNodeTooltip();
            onSelectScenarioNode(node);
          }}
          onMouseEnter={e => {
            e.stopPropagation();
            setScopedHoveredNodeId(node.id);
            onHoverLeg?.(null, node.scenarioId);
            onHoverScenario?.(node.depth === 0 ? node.scenarioId : null);
            onHoverTreeNode?.(buildScenarioHoverHighlight(node));
            showNodeTooltip(e.currentTarget, scTooltip);
          }}
          onMouseLeave={e => {
            e.stopPropagation();
            clearScopedHoverIfMatching(node.id, node.scenarioId);
            hideNodeTooltip(node.id);
          }}
          className={`group rounded-xl border px-3 py-2.5 cursor-pointer transition-colors duration-150 space-y-1.5 ${
            node.isDiscarded
              ? 'bg-slate-100/80 dark:bg-slate-950/40 border-slate-200 dark:border-slate-900/90 opacity-60'
              : scopedHoveredNodeId === node.id
              ? 'bg-cyan-50/90 dark:bg-[#112240] border-cyan-500 dark:border-cyan-400/80 shadow-[0_0_0_1px_rgba(34,211,238,0.28)]'
              : isHighlighted
              ? 'bg-cyan-50/75 dark:bg-[#0e1a33] border-cyan-400 dark:border-cyan-500/60 shadow-[0_0_0_1px_rgba(34,211,238,0.16)]'
              : node.isOnActivePath
              ? 'bg-indigo-50/65 dark:bg-[#0b1529] border-indigo-300 dark:border-indigo-500/45'
              : 'bg-white dark:bg-[#09101f] border-slate-200 dark:border-slate-800/85 shadow-sm dark:shadow-none'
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
                  className="min-h-[32px] min-w-[32px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1 -mr-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors shrink-0"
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
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                {node.scenario.name}
              </span>
              {node.scenario.isPrimary && (
                <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0">· اصلی</span>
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
                      ? 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200'
                      : 'bg-slate-50 dark:bg-slate-900/90 border-slate-300 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-cyan-400 dark:hover:border-cyan-500/45 hover:text-cyan-700 dark:hover:text-cyan-200'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>لایه‌ها</span>
                  {scActiveLayerCount > 0 && (
                    <span className="font-mono tabular-nums text-[9.5px] text-cyan-700 dark:text-cyan-300">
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
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/90 hover:border-cyan-400 dark:hover:border-cyan-500/50 hover:text-cyan-700 dark:hover:text-cyan-300 text-slate-700 dark:text-slate-300 text-[10px] font-semibold transition-colors whitespace-nowrap"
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
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/90 hover:border-emerald-400 dark:hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300 text-slate-700 dark:text-slate-300 text-[10px] font-semibold transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>قوانین</span>
                </button>
              )}
              <span className="text-[11px] font-mono font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                {node.timeframe}
              </span>
            </div>
          </div>

          {/* Row 2: Clean Inline Elliott Metadata (Zero-Pill Typography with · separators) */}
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{node.patternShortFa}</span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="font-mono text-indigo-700 dark:text-indigo-300 tabular-nums">
                {node.subdivisionSignature}
              </span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="font-mono" style={{ color: node.degreeConfig.color }}>
                درجه {node.degreeConfig.symbolPrefix}
              </span>
              {node.depth > 0 && (
                <>
                  <span className="text-slate-400 dark:text-slate-600">·</span>
                  <span className="text-slate-700 dark:text-slate-300">{node.parentWaveLabel}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
              <span className="text-slate-500">{node.legs.length} یال</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              {node.isDiscarded ? (
                <span className="text-slate-500">حذف‌شده</span>
              ) : (validatedOk ?? node.isValid) ? (
                <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{node.scenario.validityScore}%</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-rose-700 dark:text-rose-400 font-bold">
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
                <div className="flex items-start gap-1.5 text-rose-700 dark:text-rose-300 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{node.consistency.warningFa}</span>
                </div>
              )}

              {!node.endpointAligned && (
                <div className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>نقاط شروع/پایان زیرموج نیاز به هم‌ترازی با بازه موج مادر دارد.</span>
                </div>
              )}

              {node.flatFlag?.isFlaggedFlat && (
                <div
                  data-testid={flatBadgeTestId}
                  title={node.flatFlag.reasonFa}
                  className={`flex items-center gap-1.5 font-mono tabular-nums ${
                    node.flatFlag.isRunningExcluded
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-amber-700 dark:text-amber-300'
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
                  className="flex items-start gap-1.5 text-rose-700 dark:text-rose-300 leading-relaxed"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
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
              className="pt-1.5 border-t border-slate-200 dark:border-slate-800/80 flex items-center gap-1 flex-wrap"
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
                        : 'bg-slate-50 dark:bg-slate-950/80 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
                  className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-300 text-[9.5px] font-semibold transition-colors"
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
                stroke={isHighlighted ? '#06b6d4' : isDark ? '#1e293b' : '#cbd5e1'}
                strokeWidth="1.25"
                strokeOpacity={isHighlighted ? 0.6 : 0.9}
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
                          ? '#06b6d4'
                          : leg.role === 'MOTIVE'
                          ? '#10b981'
                          : '#f59e0b'
                      }
                      strokeOpacity={leg.isOnActiveDrillPath ? 0.95 : 0.55}
                      strokeWidth="1.35"
                    />
                    <circle
                      cx="0"
                      cy="19"
                      r="2.4"
                      fill={
                        leg.isOnActiveDrillPath
                          ? '#06b6d4'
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
                        stroke={isDark ? '#070b14' : '#ffffff'}
                        strokeWidth="3"
                      />
                    )}
                  </svg>

                  <div
                    data-testid={`${testIdPrefix}-leg-node-${leg.id}`}
                    data-tree-node-id={leg.id}
                    data-hovered={scopedHoveredNodeId === leg.id ? 'true' : 'false'}
                    onClick={e => {
                      e.stopPropagation();
                      hideNodeTooltip();
                      triggerSelectLeg(node, leg, buildLegHoverHighlight(node, leg));
                    }}
                    onMouseEnter={e => {
                      e.stopPropagation();
                      setScopedHoveredNodeId(leg.id);
                      onHoverScenario?.(null);
                      onHoverLeg?.(leg.legIndex, node.scenarioId);
                      onHoverTreeNode?.(buildLegHoverHighlight(node, leg));
                      showNodeTooltip(e.currentTarget, legTooltipById[leg.id]);
                    }}
                    onMouseLeave={e => {
                      e.stopPropagation();
                      clearScopedHoverIfMatching(leg.id, node.scenarioId);
                      hideNodeTooltip(leg.id);
                    }}
                    title="کلیک برای زوم و تمرکز نرم چارت روی بازه کندل‌های این موج"
                    className={`rounded-lg border px-2.5 py-2 cursor-pointer transition-colors duration-150 space-y-1.5 ${
                      activeSelectedHighlightId === leg.id
                        ? 'bg-cyan-50 dark:bg-[#0e203d] border-cyan-500 dark:border-cyan-400/80 ring-1 ring-cyan-500/35 dark:ring-cyan-400/35'
                        : scopedHoveredNodeId === leg.id
                        ? 'bg-cyan-50/75 dark:bg-[#0c1d36] border-cyan-400 dark:border-cyan-400/75 ring-1 ring-cyan-400/25'
                        : leg.isOnActiveDrillPath
                        ? 'bg-sky-50/70 dark:bg-[#0b182e] border-cyan-400 dark:border-cyan-500/55'
                        : 'bg-slate-50 dark:bg-[#070d19] border-slate-200 dark:border-slate-800/75'
                    }`}
                  >
                    {/* Leg Header Line */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        {showTreeSubWaves && (
                          <button
                            type="button"
                            onMouseEnter={e => {
                              e.stopPropagation();
                              hideNodeTooltip();
                            }}
                            onClick={e => {
                              e.stopPropagation();
                              hideNodeTooltip();
                              setExpandedLegs(prev => ({ ...prev, [leg.id]: !legExpanded }));
                            }}
                            aria-label={legExpanded ? 'بستن زیرموج‌ها' : 'نمایش زیرموج‌ها'}
                            className="min-h-[30px] min-w-[30px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-0.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition-colors shrink-0"
                          >
                            {legExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronLeft className="w-3 h-3" />
                            )}
                          </button>
                        )}

                        {isUp ? (
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                        )}

                        <span className="font-mono text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
                          {leg.legLabel}
                        </span>

                        <span
                          className={`text-[10.5px] font-semibold ${
                            leg.role === 'MOTIVE'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          · {leg.expectedRuleTagFa}
                        </span>

                        <span
                          className={`font-mono text-[10.5px] tabular-nums font-bold ${
                            leg.pctChange >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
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
                          onClick={e => {
                            e.stopPropagation();
                            hideNodeTooltip();
                            onDrillLeg(node, leg);
                          }}
                          className={`min-h-[34px] sm:min-h-0 flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            hasDrilled
                              ? 'bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200'
                              : 'bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-100 dark:hover:bg-indigo-600/35 border-indigo-300 dark:border-indigo-500/45 text-indigo-800 dark:text-indigo-200'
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
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-slate-400 font-mono tabular-nums flex-wrap pr-4">
                      <span className="truncate">
                        {leg.vStart.price.toLocaleString()} ← {leg.vEnd.price.toLocaleString()} ·{' '}
                        {leg.candleSpan} کندل
                        {leg.retracementOfPrevPct !== null
                          ? ` · نسبت ${leg.retracementOfPrevPct}%`
                          : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 font-sans text-slate-600 dark:text-slate-400 shrink-0">
                        {leg.nature === 'IMPULSIVE_MOMENTUM' ? (
                          <Zap className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <GitBranch className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                        )}
                        <span>
                          {leg.nature === 'IMPULSIVE_MOMENTUM' ? 'شتابدار' : 'فرکتالی'}
                        </span>
                      </span>
                    </div>

                    {/* Canonical Elliott Expected Subwaves Strip + Rule Hint */}
                    {showTreeSubWaves && legExpanded && (
                      <div className="pr-4 pt-1 border-t border-slate-200 dark:border-slate-800/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1 font-mono text-[10px] tabular-nums">
                            <span className="font-sans text-slate-500 ml-1">ساختار زیرموج:</span>
                            {leg.expectedSubwaves.map((sw, sIdx) => {
                              const bpId = `${leg.id}__bp_${sIdx}`;
                              const isBpSelected = activeSelectedHighlightId === bpId;
                              return (
                                <React.Fragment key={`${leg.id}-sw-${sw.rawLabel}`}>
                                  <span
                                    data-testid={`${testIdPrefix}-blueprint-leaf-${leg.id}-${sIdx}`}
                                    data-tree-node-id={bpId}
                                    data-hovered={scopedHoveredNodeId === bpId ? 'true' : 'false'}
                                    onClick={e => {
                                      e.stopPropagation();
                                      triggerSelectLeg(
                                        node,
                                        leg,
                                        buildBlueprintHoverHighlight(
                                          node,
                                          leg,
                                          sIdx,
                                          sw.formattedLabel,
                                          sw.role === 'CORRECTIVE' ? 'CORRECTIVE' : 'MOTIVE'
                                        )
                                      );
                                    }}
                                    onMouseEnter={e => {
                                      e.stopPropagation();
                                      setScopedHoveredNodeId(bpId);
                                      onHoverScenario?.(null);
                                      onHoverLeg?.(null, node.scenarioId);
                                      onHoverTreeNode?.(
                                        buildBlueprintHoverHighlight(
                                          node,
                                          leg,
                                          sIdx,
                                          sw.formattedLabel,
                                          sw.role === 'CORRECTIVE' ? 'CORRECTIVE' : 'MOTIVE'
                                        )
                                      );
                                    }}
                                    onMouseLeave={e => {
                                      e.stopPropagation();
                                      const nextEl = e.relatedTarget as HTMLElement | null;
                                      const returnedToParentLeg = Boolean(
                                        nextEl &&
                                          typeof nextEl.closest === 'function' &&
                                          nextEl.closest(`[data-tree-node-id="${leg.id}"]`) &&
                                          !nextEl.closest('[data-tree-node-id]')?.getAttribute('data-tree-node-id')?.includes('__bp_')
                                      );
                                      if (returnedToParentLeg) {
                                        setScopedHoveredNodeId(leg.id);
                                        onHoverLeg?.(leg.legIndex, node.scenarioId);
                                        onHoverTreeNode?.(buildLegHoverHighlight(node, leg));
                                      } else {
                                        clearScopedHoverIfMatching(bpId, node.scenarioId);
                                      }
                                    }}
                                    title={`هوور برای ردیاب نورانی و کلیک برای زوم چارت روی ریزموج ${sw.formattedLabel}`}
                                    className={`font-bold px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                                      isBpSelected
                                        ? 'bg-cyan-100 dark:bg-cyan-500/25 ring-1 ring-cyan-500 dark:ring-cyan-400/60 text-cyan-950 dark:text-white'
                                        : scopedHoveredNodeId === bpId
                                        ? 'bg-teal-100 dark:bg-teal-500/25 ring-1 ring-teal-500 dark:ring-teal-400/70 text-teal-950 dark:text-white'
                                        : sw.role === 'MOTIVE'
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : 'text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {sw.formattedLabel}
                                  </span>
                                  {sIdx < leg.expectedSubwaves.length - 1 && (
                                    <span className="text-slate-400 dark:text-slate-600">─</span>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </div>
                          {!leg.canDrillDeeper && leg.stopReasonFa && (
                            <span className="text-[10px] text-amber-700 dark:text-amber-300/90">{leg.stopReasonFa}</span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          {leg.expectedPatternNoteFa}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Recursive Drilled Sub-Scenarios for this Leg */}
                  {showTreeSubWaves && legExpanded && hasDrilled && (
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

  const clampGraphZoom = (z: number) => Math.max(0.28, Math.min(2.2, Math.round(z * 1000) / 1000));

  const fitGraphToViewport = () => {
    const el = graphViewportRef.current;
    const viewW = Math.max(320, spatialGraph.width);
    const viewH = Math.max(240, spatialGraph.height);
    if (!el) {
      setGraphView({ zoom: 0.72, panX: 16, panY: 16 });
      return;
    }
    const rect = el.getBoundingClientRect();
    const cw = Math.max(260, rect.width - 24);
    const ch = Math.max(220, rect.height - 24);
    const fitZ = clampGraphZoom(Math.min(1.08, Math.max(0.32, Math.min(cw / viewW, ch / viewH))));
    const panX = Math.round((rect.width - viewW * fitZ) / 2);
    const panY = Math.round(Math.max(12, (rect.height - viewH * fitZ) / 2));
    setGraphView({ zoom: fitZ, panX, panY });
  };

  const focusActiveGraphNode = () => {
    const el = graphViewportRef.current;
    const activeGNode =
      spatialGraph.nodes.find(n => n.kind === 'SCENARIO' && n.isActive) || spatialGraph.nodes[0];
    if (!el || !activeGNode) return;
    const rect = el.getBoundingClientRect();
    const targetZ = clampGraphZoom(Math.max(0.95, graphView.zoom));
    const nodeCx = activeGNode.x + activeGNode.width / 2;
    const nodeCy = activeGNode.y + activeGNode.height / 2;
    setGraphView({
      zoom: targetZ,
      panX: Math.round(rect.width / 2 - nodeCx * targetZ),
      panY: Math.round(rect.height / 2 - nodeCy * targetZ)
    });
  };

  const zoomGraphAtCenter = (factor: number) => {
    const el = graphViewportRef.current;
    setGraphView(prev => {
      const nextZoom = clampGraphZoom(prev.zoom * factor);
      if (!el) return { ...prev, zoom: nextZoom };
      const rect = el.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const worldX = (cx - prev.panX) / prev.zoom;
      const worldY = (cy - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: Math.round(cx - worldX * nextZoom),
        panY: Math.round(cy - worldY * nextZoom)
      };
    });
  };

  useEffect(() => {
    if (surfaceMode === 'GRAPH_INLINE' || (isGraphModalOpen && fullscreenSurface === 'GRAPH')) {
      const id = window.requestAnimationFrame(() => fitGraphToViewport());
      return () => window.cancelAnimationFrame(id);
    }
  }, [surfaceMode, isGraphModalOpen, fullscreenSurface, graphOnlyActiveScenario, graphShowBlueprints, forest.roots.length]);

  const handleGraphWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = graphViewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setGraphView(prev => {
      const nextZoom = clampGraphZoom(prev.zoom * factor);
      const worldX = (px - prev.panX) / prev.zoom;
      const worldY = (py - prev.panY) / prev.zoom;
      return {
        zoom: nextZoom,
        panX: Math.round(px - worldX * nextZoom),
        panY: Math.round(py - worldY * nextZoom)
      };
    });
  };

  const handleGraphMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    graphIgnoreClickRef.current = false;
    graphDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPanX: graphView.panX,
      startPanY: graphView.panY,
      moved: false
    };
  };

  const handleGraphMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const drag = graphDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true;
      graphIgnoreClickRef.current = true;
      setHoveredTooltip(null);
    }
    if (drag.moved) {
      setGraphView(prev => ({
        ...prev,
        panX: Math.round(drag.startPanX + dx),
        panY: Math.round(drag.startPanY + dy)
      }));
    }
  };

  const handleGraphMouseUp = () => {
    if (graphDragRef.current?.moved) {
      window.setTimeout(() => {
        graphIgnoreClickRef.current = false;
      }, 0);
    }
    graphDragRef.current = null;
  };

  const handleGraphTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const el = graphViewportRef.current;
      const rect = el?.getBoundingClientRect();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
      const midX = (t0.clientX + t1.clientX) / 2 - (rect?.left ?? 0);
      const midY = (t0.clientY + t1.clientY) / 2 - (rect?.top ?? 0);
      graphDragRef.current = null;
      graphPinchRef.current = {
        startDist: dist,
        startZoom: graphView.zoom,
        midX,
        midY,
        startPanX: graphView.panX,
        startPanY: graphView.panY
      };
      return;
    }
    if (e.touches.length === 1) {
      const t = e.touches[0];
      graphPinchRef.current = null;
      graphIgnoreClickRef.current = false;
      graphDragRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        startPanX: graphView.panX,
        startPanY: graphView.panY,
        moved: false
      };
    }
  };

  const handleGraphTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && graphPinchRef.current) {
      const p = graphPinchRef.current;
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || p.startDist;
      const nextZoom = clampGraphZoom(p.startZoom * (dist / p.startDist));
      const worldX = (p.midX - p.startPanX) / p.startZoom;
      const worldY = (p.midY - p.startPanY) / p.startZoom;
      graphIgnoreClickRef.current = true;
      setGraphView({
        zoom: nextZoom,
        panX: Math.round(p.midX - worldX * nextZoom),
        panY: Math.round(p.midY - worldY * nextZoom)
      });
      return;
    }
    if (e.touches.length === 1 && graphDragRef.current) {
      const t = e.touches[0];
      const dx = t.clientX - graphDragRef.current.startX;
      const dy = t.clientY - graphDragRef.current.startY;
      if (!graphDragRef.current.moved && Math.hypot(dx, dy) > 6) {
        graphDragRef.current.moved = true;
        graphIgnoreClickRef.current = true;
      }
      if (graphDragRef.current.moved) {
        setGraphView(prev => ({
          ...prev,
          panX: Math.round(graphDragRef.current!.startPanX + dx),
          panY: Math.round(graphDragRef.current!.startPanY + dy)
        }));
      }
    }
  };

  const handleGraphTouchEnd = () => {
    graphPinchRef.current = null;
    if (graphDragRef.current?.moved) {
      window.setTimeout(() => {
        graphIgnoreClickRef.current = false;
      }, 0);
    }
    graphDragRef.current = null;
  };

  const renderSpatialGraphCanvas = (isModal: boolean) => {
    const viewW = spatialGraph.width;
    const viewH = spatialGraph.height;

    return (
      <div className="flex flex-col flex-1 min-h-0 gap-2">
        {/* Graph Controls */}
        <div className="flex items-center justify-between gap-2 flex-wrap bg-white dark:bg-[#09101f] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px] shrink-0 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setGraphOnlyActiveScenario(v => !v)}
              className={`min-h-[32px] sm:min-h-0 px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap transition-colors ${
                graphOnlyActiveScenario
                  ? 'bg-cyan-50 dark:bg-cyan-500/20 border-cyan-400 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {graphOnlyActiveScenario ? 'فقط سناریوی فعال' : `همه سناریوها (${forest.roots.length})`}
            </button>
            {renderTreeSubWavesSwitch(true)}
            {renderShowSubWavesCheckbox(true)}
          </div>

          <div className="flex items-center gap-1 font-mono tabular-nums shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => zoomGraphAtCenter(0.84)}
              title="کوچک‌نمایی"
              className="p-1.5 sm:p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10.5px] text-slate-800 dark:text-slate-200 px-1.5 min-w-[42px] text-center">
              {Math.round(graphView.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomGraphAtCenter(1.18)}
              title="بزرگ‌نمایی"
              className="p-1.5 sm:p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={fitGraphToViewport}
              title="جا دادن کل گراف در کادر"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:text-cyan-700 dark:hover:text-cyan-300 font-sans text-[10.5px] font-semibold"
            >
              <Maximize className="w-3 h-3" />
              <span>تناسب</span>
            </button>
            <button
              type="button"
              onClick={focusActiveGraphNode}
              title="تمرکز و بزرگنمایی روی سناریوی فعال"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:text-cyan-700 dark:hover:text-cyan-300 font-sans text-[10.5px] font-semibold"
            >
              <Crosshair className="w-3 h-3" />
              <span>فعال</span>
            </button>
            {!isModal && (
              <button
                type="button"
                onClick={() => openTreeFullscreen('GRAPH')}
                className="flex items-center gap-1 px-2.5 py-1 mr-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-sans font-bold text-[10.5px]"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>تمام‌صفحه</span>
              </button>
            )}
          </div>
        </div>

        {/* Pan & Zoom Interactive Viewport (Drag to pan, Wheel / Pinch to zoom, HTML RTL Cards) */}
        <div
          ref={graphViewportRef}
          dir="ltr"
          data-testid={isModal ? 'spatial-graph-modal-viewport' : 'spatial-graph-inline-viewport'}
          onWheel={handleGraphWheel}
          onMouseDown={handleGraphMouseDown}
          onMouseMove={handleGraphMouseMove}
          onMouseUp={handleGraphMouseUp}
          onMouseLeave={handleGraphMouseUp}
          onTouchStart={handleGraphTouchStart}
          onTouchMove={handleGraphTouchMove}
          onTouchEnd={handleGraphTouchEnd}
          onTouchCancel={handleGraphTouchEnd}
          style={{
            backgroundImage: isDark
              ? 'radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)'
              : 'radial-gradient(rgba(100, 116, 139, 0.22) 1px, transparent 1px)',
            backgroundSize: `${Math.max(14, Math.round(24 * graphView.zoom))}px ${Math.max(
              14,
              Math.round(24 * graphView.zoom)
            )}px`,
            backgroundPosition: `${graphView.panX}px ${graphView.panY}px`
          }}
          className={`relative flex-1 min-h-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#050912] select-none touch-none cursor-grab active:cursor-grabbing ${
            isModal ? 'h-full' : 'h-[380px] sm:h-[460px]'
          }`}
        >
          {/* Floating Pan/Zoom Hint Pill */}
          <div
            dir="rtl"
            className="pointer-events-none absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-950/85 border border-slate-300 dark:border-slate-800 text-[10px] text-slate-600 dark:text-slate-400 hidden sm:block shadow-sm dark:shadow-none"
          >
            درگ: جابجایی · اسکرول موس: بزرگنمایی
          </div>

          <div
            style={{
              width: `${viewW}px`,
              height: `${viewH}px`,
              transform: `translate(${graphView.panX}px, ${graphView.panY}px) scale(${graphView.zoom})`,
              transformOrigin: '0 0'
            }}
            className="relative will-change-transform"
          >
            {/* Smooth Cubic Bezier Connections Layer */}
            <svg
              width={viewW}
              height={viewH}
              className="absolute inset-0 pointer-events-none block"
            >
              {spatialGraph.edges.map(edge => {
                const dx = (edge.toX - edge.fromX) * 0.48;
                const d = `M ${edge.fromX} ${edge.fromY} C ${edge.fromX + dx} ${edge.fromY}, ${
                  edge.toX - dx
                } ${edge.toY}, ${edge.toX} ${edge.toY}`;
                const isEdgeHovered = Boolean(scopedHoveredNodeId && edge.toId === scopedHoveredNodeId);
                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={isEdgeHovered ? '#22d3ee' : edge.color}
                      strokeWidth={isEdgeHovered ? 3 : edge.isActive ? 2.6 : 1.5}
                      strokeOpacity={isEdgeHovered ? 1 : edge.isActive ? 0.95 : 0.6}
                      strokeDasharray={edge.isDashed ? '5 4' : undefined}
                    />
                    <circle
                      cx={edge.toX}
                      cy={edge.toY}
                      r={isEdgeHovered ? 4 : edge.isActive ? 3.5 : 2.5}
                      fill={isEdgeHovered ? '#22d3ee' : edge.color}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Crisp Interactive HTML RTL Node Cards Layer */}
            {spatialGraph.nodes.map(gNode => {
              const isSelected = selectedGraphNodeId === gNode.id;
              const isGraphHovered = scopedHoveredNodeId === gNode.id;
              const borderCol = isSelected
                ? 'border-cyan-500 dark:border-cyan-400 ring-2 ring-cyan-400/35'
                : isGraphHovered
                ? 'border-cyan-400 dark:border-cyan-400 ring-2 ring-cyan-400/30'
                : gNode.isInvalid
                ? 'border-rose-400 dark:border-rose-500/70'
                : gNode.isActive
                ? 'border-sky-400 dark:border-sky-400/80 ring-1 ring-sky-400/25'
                : 'border-slate-300 dark:border-slate-700/85';
              const bgCol =
                gNode.kind === 'ROOT_ASSET'
                  ? 'bg-indigo-50 dark:bg-[#111936]'
                  : gNode.kind === 'SCENARIO'
                  ? gNode.isActive
                    ? 'bg-sky-50 dark:bg-[#0f203d]'
                    : 'bg-white dark:bg-[#0b1326]'
                  : gNode.kind === 'LEG'
                  ? 'bg-white dark:bg-[#091222]'
                  : 'bg-slate-50 dark:bg-[#070b15]';

              const graphTooltip =
                gNode.kind === 'SCENARIO' && gNode.scenarioNode
                  ? scenarioTooltipById[gNode.scenarioNode.id]
                  : (gNode.kind === 'LEG' || gNode.kind === 'BLUEPRINT') && gNode.legBranch
                  ? legTooltipById[gNode.legBranch.id]
                  : undefined;

              return (
                <div
                  key={gNode.id}
                  data-tree-node-id={gNode.id}
                  data-hovered={isGraphHovered ? 'true' : 'false'}
                  dir="rtl"
                  style={{
                    left: gNode.x,
                    top: gNode.y,
                    width: gNode.width,
                    height: gNode.height
                  }}
                  onMouseEnter={e => {
                    e.stopPropagation();
                    if (graphDragRef.current?.moved) return;
                    setScopedHoveredNodeId(gNode.id);
                    if (gNode.kind === 'SCENARIO' && gNode.scenarioNode) {
                      onHoverScenario?.(gNode.scenarioNode.depth === 0 ? gNode.scenarioNode.scenarioId : null);
                      onHoverLeg?.(null, gNode.scenarioNode.scenarioId);
                      onHoverTreeNode?.(buildScenarioHoverHighlight(gNode.scenarioNode));
                    } else if (
                      gNode.kind === 'LEG' &&
                      gNode.parentScenarioNode &&
                      gNode.legBranch
                    ) {
                      onHoverScenario?.(null);
                      onHoverLeg?.(gNode.legBranch.legIndex, gNode.parentScenarioNode.scenarioId);
                      onHoverTreeNode?.(buildLegHoverHighlight(gNode.parentScenarioNode, gNode.legBranch));
                    } else if (
                      gNode.kind === 'BLUEPRINT' &&
                      gNode.parentScenarioNode &&
                      gNode.legBranch
                    ) {
                      onHoverScenario?.(null);
                      onHoverLeg?.(null, gNode.parentScenarioNode.scenarioId);
                      onHoverTreeNode?.(buildBlueprintHoverHighlight(gNode.parentScenarioNode, gNode.legBranch));
                    } else {
                      onHoverScenario?.(null);
                      onHoverTreeNode?.(null);
                    }
                    showNodeTooltip(e.currentTarget, graphTooltip);
                  }}
                  onMouseLeave={e => {
                    e.stopPropagation();
                    clearScopedHoverIfMatching(
                      gNode.id,
                      gNode.parentScenarioNode?.scenarioId || gNode.scenarioNode?.scenarioId
                    );
                    if (graphTooltip) hideNodeTooltip(graphTooltip.nodeId);
                  }}
                  onClick={e => {
                    e.stopPropagation();
                    if (graphIgnoreClickRef.current) return;
                    setSelectedGraphNodeId(gNode.id);
                    if (gNode.kind === 'SCENARIO' && gNode.scenarioNode) {
                      onSelectScenarioNode(gNode.scenarioNode);
                    } else if (
                      gNode.kind === 'LEG' &&
                      gNode.parentScenarioNode &&
                      gNode.legBranch
                    ) {
                      onHoverLeg?.(gNode.legBranch.legIndex, gNode.parentScenarioNode.scenarioId);
                      const payload = buildLegHoverHighlight(gNode.parentScenarioNode, gNode.legBranch);
                      triggerSelectLeg(gNode.parentScenarioNode, gNode.legBranch, payload);
                    } else if (
                      gNode.kind === 'BLUEPRINT' &&
                      gNode.parentScenarioNode &&
                      gNode.legBranch
                    ) {
                      onHoverLeg?.(null, gNode.parentScenarioNode.scenarioId);
                      const payload = buildBlueprintHoverHighlight(gNode.parentScenarioNode, gNode.legBranch);
                      triggerSelectLeg(gNode.parentScenarioNode, gNode.legBranch, payload);
                    }
                  }}
                  className={`absolute rounded-xl border ${borderCol} ${bgCol} px-3 py-2 flex flex-col justify-between shadow-md dark:shadow-lg cursor-pointer transition-colors overflow-hidden`}
                >
                  {/* Top Accent Strip */}
                  <div
                    className="absolute inset-x-0 top-0 h-0.5"
                    style={{ backgroundColor: gNode.accentColor }}
                  />

                  <div className="flex items-start justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-sm shrink-0"
                        style={{ backgroundColor: gNode.accentColor }}
                      />
                      <span className="text-[12px] font-bold text-slate-900 dark:text-slate-100 truncate">
                        {gNode.title}
                      </span>
                    </div>
                    {typeof gNode.validityScore === 'number' && (
                      <span
                        className={`font-mono text-[10.5px] font-bold tabular-nums shrink-0 ${
                          gNode.isInvalid
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {gNode.validityScore}%
                      </span>
                    )}
                  </div>

                  <div className="text-[10.5px] text-slate-600 dark:text-slate-300/90 truncate">
                    {gNode.subtitle}
                  </div>

                  <div className="flex items-center justify-between gap-1.5 text-[9.5px] font-mono tabular-nums pt-0.5 border-t border-slate-200 dark:border-slate-800/70">
                    <span
                      className={
                        gNode.isInvalid
                          ? 'text-rose-700 dark:text-rose-300 truncate'
                          : 'text-cyan-700 dark:text-cyan-300 truncate'
                      }
                    >
                      {gNode.meta}
                    </span>

                    {gNode.kind === 'SCENARIO' && gNode.scenarioNode && (
                      <button
                        type="button"
                        onMouseDown={e => e.stopPropagation()}
                        onTouchStart={e => e.stopPropagation()}
                        onClick={e => {
                          e.stopPropagation();
                          onSelectScenarioNode(gNode.scenarioNode!);
                          if (isModal) setIsGraphModalOpen(false);
                        }}
                        className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-500/20 hover:bg-cyan-100 dark:hover:bg-cyan-500/35 border border-cyan-300 dark:border-cyan-500/45 text-cyan-800 dark:text-cyan-200 font-sans text-[9.5px] font-semibold shrink-0"
                      >
                        چارت
                      </button>
                    )}

                    {(gNode.kind === 'LEG' || gNode.kind === 'BLUEPRINT') &&
                      gNode.parentScenarioNode &&
                      gNode.legBranch?.canDrillDeeper && (
                        <button
                          type="button"
                          onMouseDown={e => e.stopPropagation()}
                          onTouchStart={e => e.stopPropagation()}
                          onClick={e => {
                            e.stopPropagation();
                            onDrillLeg(gNode.parentScenarioNode!, gNode.legBranch!);
                            if (isModal) setIsGraphModalOpen(false);
                          }}
                          className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/25 hover:bg-indigo-100 dark:hover:bg-indigo-500/40 border border-indigo-300 dark:border-indigo-500/45 text-indigo-800 dark:text-indigo-200 font-sans text-[9.5px] font-semibold shrink-0"
                        >
                          ریزشماری
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Graph Node Action Inspector */}
        {selectedGraphNode && (
          <div className="rounded-xl bg-white dark:bg-[#0b1326] border border-cyan-300 dark:border-cyan-500/40 px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-[11px] shrink-0 shadow-sm dark:shadow-none">
            <div className="min-w-0 space-y-0.5">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: selectedGraphNode.accentColor }}
                />
                <span className="truncate">{selectedGraphNode.title}</span>
              </div>
              <div className="text-slate-600 dark:text-slate-400 truncate">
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
      <div className="rounded-xl bg-white dark:bg-[#09101f] border border-slate-200 dark:border-slate-800/90 p-2.5 space-y-2 overflow-hidden shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white min-w-0">
            <GitBranch className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">جنگل فرکتالی کامل امواج ({forest.roots.length} سناریو)</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">{forest.validScenariosCount} معتبر</span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>{forest.totalLegsCount} یال</span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-cyan-700 dark:text-cyan-300">عمق {forest.maxDepthReached + 1}</span>
          </div>
        </div>

        {/* Interactive Toolbar */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          {/* Filter Segmented Control */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 text-[10.5px] max-w-full overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
                  className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => expandOrCollapseAll(false)}
                  title="بستن همه"
                  className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {renderTreeSubWavesSwitch(true)}
            {renderShowSubWavesCheckbox(true)}

            <button
              type="button"
              onClick={() =>
                setSurfaceMode(m => (m === 'OUTLINER' ? 'GRAPH_INLINE' : 'OUTLINER'))
              }
              className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                surfaceMode === 'GRAPH_INLINE'
                  ? 'bg-cyan-50 dark:bg-cyan-500/20 border-cyan-400 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{surfaceMode === 'OUTLINER' ? 'گراف' : 'فهرست درختی'}</span>
            </button>

            <button
              type="button"
              data-testid={`${testIdPrefix}-fullscreen-btn`}
              onClick={() => openTreeFullscreen()}
              title="نمایش تمام‌صفحه ساختار درختی یا گراف"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-100 dark:hover:bg-indigo-600/35 border border-indigo-300 dark:border-indigo-500/45 text-indigo-800 dark:text-indigo-200 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">تمام‌صفحه</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tree Content */}
      {filteredRoots.length === 0 ? (
        <div className="p-4 rounded-xl bg-white dark:bg-[#09101f] border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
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

      {/* Full-Screen Modal for BOTH Structured Hierarchical Tree & Spatial Graph rendered in body Portal */}
      {isGraphModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={
              fullscreenSurface === 'OUTLINER'
                ? 'ساختار درختی تمام‌صفحه امواج الیوت'
                : 'نقشه گراف فرکتالی امواج الیوت'
            }
            data-testid="spatial-graph-fullscreen-modal"
            className="fixed inset-0 z-[9990] bg-slate-50/95 dark:bg-[#04070f]/95 backdrop-blur-md p-2 sm:p-5 flex flex-col gap-2.5 sm:gap-3 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap shrink-0 border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <GitBranch className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    {fullscreenSurface === 'OUTLINER'
                      ? `ساختار درختی فرکتالی امواج الیوت · ${assetLabel}`
                      : `نقشه گرافی کامل امواج الیوت · ${assetLabel}`}
                  </h3>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span>{forest.roots.length} سناریو</span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">{forest.validScenariosCount} معتبر</span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span>{forest.totalLegsCount} یال</span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-cyan-700 dark:text-cyan-300">عمق {forest.maxDepthReached + 1}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <div
                  data-testid="tree-fullscreen-mode-switch"
                  className="flex items-center bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    data-testid="tree-fullscreen-tab-outliner"
                    onClick={() => setFullscreenSurface('OUTLINER')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                      fullscreenSurface === 'OUTLINER'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5 shrink-0" />
                    <span>ساختار درختی</span>
                  </button>
                  <button
                    type="button"
                    data-testid="tree-fullscreen-tab-graph"
                    onClick={() => setFullscreenSurface('GRAPH')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                      fullscreenSurface === 'GRAPH'
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>نمایش گرافی</span>
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="tree-fullscreen-close-btn"
                  onClick={() => setIsGraphModalOpen(false)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-colors"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>بستن</span>
                </button>
              </div>
            </div>

            {fullscreenSurface === 'OUTLINER' ? (
              <div className="flex flex-col flex-1 min-h-0 gap-2.5">
                {/* Fullscreen Structured Tree Controls */}
                <div className="flex items-center justify-between gap-2 flex-wrap bg-white dark:bg-[#09101f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 shrink-0 shadow-sm dark:shadow-none">
                  <div className="flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 text-[11px] overflow-x-auto scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setFilterMode('ALL')}
                      className={`px-2.5 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                        filterMode === 'ALL'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      همه ({forest.roots.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterMode('VALID')}
                      className={`px-2.5 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                        filterMode === 'VALID'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      فقط معتبرها
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterMode('DRILLED')}
                      className={`px-2.5 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                        filterMode === 'DRILLED'
                          ? 'bg-cyan-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      زیرموج‌دار
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {renderTreeSubWavesSwitch(false)}
                    {renderShowSubWavesCheckbox(false)}
                    <button
                      type="button"
                      onClick={() => expandOrCollapseAll(true)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold transition-colors"
                    >
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                      <span>باز کردن همه</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => expandOrCollapseAll(false)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold transition-colors"
                    >
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                      <span>بستن همه</span>
                    </button>
                  </div>
                </div>

                {/* Fullscreen Scrollable Hierarchical Structured Tree */}
                <div
                  data-testid="tree-fullscreen-outliner-viewport"
                  className="flex-1 min-h-0 overflow-y-auto px-1 py-1"
                >
                  {filteredRoots.length === 0 ? (
                    <div className="p-6 rounded-xl bg-white dark:bg-[#09101f] border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400 max-w-xl mx-auto mt-6">
                      سناریویی مطابق این فیلتر یافت نشد. فیلتر «همه» را انتخاب کنید.
                    </div>
                  ) : (
                    <div
                      className={
                        filteredRoots.length > 1
                          ? 'grid grid-cols-1 xl:grid-cols-2 gap-3 items-start max-w-[1600px] mx-auto w-full'
                          : 'max-w-4xl mx-auto w-full space-y-2.5'
                      }
                    >
                      {filteredRoots.map((rootNode, rIdx) =>
                        renderScenarioBranch(rootNode, rIdx === filteredRoots.length - 1)
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              renderSpatialGraphCanvas(true)
            )}
          </div>,
          document.body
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
                ? 'text-emerald-700 dark:text-emerald-300'
                : payload.confirmationStatus === 'CONDITIONAL'
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-rose-700 dark:text-rose-300';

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
                className="fixed z-[9999] pointer-events-none rounded-xl bg-white/95 dark:bg-[#091122]/95 border border-slate-300 dark:border-slate-700/90 shadow-2xl p-3 space-y-2 text-right backdrop-blur-md"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1"
                      style={{ backgroundColor: payload.accentColor }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{payload.title}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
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
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/85 border border-slate-200 dark:border-slate-800/80 space-y-1">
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
                    <span className="font-mono text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {payload.rulesPassSummary}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {payload.confirmationSummaryFa}
                  </p>
                </div>

                {/* Invalidation Price & Wave Completion % */}
                <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                  <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800/80 space-y-0.5">
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400">قیمت ابطال</div>
                    <div
                      className={`font-mono font-bold tabular-nums ${
                        payload.isInvalidationBreached
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {formatTooltipPrice(payload.invalidationPrice)}
                    </div>
                    <div className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {payload.isInvalidationBreached
                        ? 'ابطال فعال شد'
                        : payload.invalidationDistancePct !== null
                        ? `${payload.invalidationDistancePct > 0 ? '+' : ''}${payload.invalidationDistancePct}% فاصله`
                        : '—'}
                    </div>
                  </div>

                  <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] text-slate-500 dark:text-slate-400">تکمیل موج</span>
                      <span className="font-mono font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
                        {payload.waveCompletionPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${statusBarColor} transition-all duration-200`}
                        style={{ width: `${Math.max(4, Math.min(100, payload.waveCompletionPct))}%` }}
                      />
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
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

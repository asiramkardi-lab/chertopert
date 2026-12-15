/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView Pro Style Candlestick Chart with Multi-Scenario Color Overlays,
 * Drag & Drop Vertices, Inline Rename/Delete, Add/Draw-From-Scratch Modes,
 * Absolute Bottom Anchor Picker, Parent Window Highlight, and Double-Click Drill-Down.
 */

import React, { useState, useRef, useMemo, useEffect, useLayoutEffect, useCallback } from 'react';
import gsap from 'gsap';
import { scaleLinear, scaleLog } from 'd3-scale';
import {
  Candle,
  WaveScenario,
  WaveVertex,
  PatternFamily,
  WaveRole,
  FibonacciExtensionLayer,
  RuleValidationItem,
  ScenarioChartOverlayFlags,
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  TreeHoverHighlight,
  FractalNode,
  WaveDirection
} from '../types/elliott';
import { DEGREE_CONFIGS, FractalEngine, calculateProjection } from '../engine/fractalEngine';
import { PATTERN_LABELS_FA, RulesEngine, ValidationSummary, inferWaveRole, inspectWave3ShortestRule } from '../engine/rulesEngine';
import {
  collectDescendantSubwaves,
  getFractionalCandleIndex,
  matchTreeHighlightToSubwave,
  resolveCandlesForTimestampSpan,
  resolveChartHighlightedLegIndex
} from '../engine/fractalTreeBuilder';
import { TargetProjectionEngine } from '../engine/targetProjectionEngine';
import { BahariExpectedPathEngine } from '../engine/bahariExpectedPathEngine';
import { TrendStrengthIndicator, TrendSignalLevel } from '../engine/trendStrengthIndicator';
import { guardManualVertexEdit } from '../engine/waveToleranceLayer';
import { PatternValidator } from './PatternValidator';
import {
  AuditWorkspaceWindow,
  AuditWindowPrefs,
  loadAuditWindowPrefs
} from './AuditWorkspaceWindow';
import { useOptionalAuditWorkspace } from './AuditWorkspaceContext';
import { useOptionalAppTheme } from './AppThemeContext';
import { RuleViolationToast, ActiveViolationToast, ValidWaveSnapshot } from './RuleViolationToast';
import {
  filterPatternsForRole
} from '../engine/fractalSyncEngine';
import {
  ChartStyleType,
  PriceScaleMode,
  DrawingToolKind,
  PatternDrawingToolKind,
  DrawingPoint,
  ChartDrawing,
  toHeikinAshi,
  computeEMA,
  computeBollingerBands,
  computeRSI,
  transformPrice,
  inverseTransformPrice,
  formatScalePrice,
  formatCandleAxisTime,
  getPriceFormatForCandles,
  roundByPrecision,
  computeResponsiveChartMetrics
} from '../engine/chartToolsEngine';
import {
  TradingViewLightweightCanvas,
  TradingViewCanvasBridge
} from './TradingViewLightweightCanvas';
import { TradingViewAdvancedWidget } from './TradingViewAdvancedWidget';
import { ChartToolbarControls } from './ChartToolbarControls';
import { ChartDrawingDock } from './ChartDrawingDock';
import { TradingViewPatternSvgLayer } from './TradingViewPatternSvgLayer';
import { CustomScenarioDrawHud } from './CustomScenarioDrawHud';
import {
  SCRATCH_SCENARIO_TEMPLATES,
  ScratchScenarioTemplateId,
  convertDrawingToScenarioVertices,
  getLabelSequenceForPattern,
  getNextVertexLabel,
  getPatternLabelShort,
  getPatternToolMeta,
  getScratchTemplateForPattern,
  isPatternDrawingTool,
  relabelVerticesChronologically,
  resolveFreeCandleIndex,
  snapVertexToCandleExtreme
} from '../engine/patternDrawingTools';
import {
  ChartStudioTheme,
  getPresetTheme,
  hexToRgba,
  isLightHexColor,
  loadChartTheme,
  saveChartTheme
} from '../engine/chartTheme';
import {
  Lock,
  Unlock,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Move,
  Plus,
  PenTool,
  Crosshair,
  Trash2,
  Edit3,
  Layers,
  X,
  GitBranch,
  ChevronLeft,
  CornerDownLeft,
  ShieldCheck,
  Activity,
  TrendingUp,
  Type,
  CandlestickChart,
  Camera,
  Maximize2,
  Minimize2,
  Globe,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Clock,
  Volume2,
  VolumeX
} from 'lucide-react';

export type ChartInteractionMode = 'EDIT' | 'ADD_VERTEX' | 'DRAW_SCRATCH' | 'PICK_BOTTOM';

const TF_HIERARCHY = ['1M', '1W', '1D', '4H', '1H', '15M'];

export interface DrillTrailItem {
  label: string;
  timeframe: string;
}

interface ChartStudioProps {
  candles: Candle[];
  activeScenario: WaveScenario;
  overlayScenarios?: WaveScenario[];
  onUpdateVertices: (newVertices: WaveVertex[]) => void;
  onPatternChange: (newPattern: PatternFamily) => void;
  onToggleLock: () => void;
  onResetToAI: () => void;
  timeframe: string;
  assetSymbol: string;
  interactionMode?: ChartInteractionMode;
  onChangeInteractionMode?: (mode: ChartInteractionMode) => void;
  absoluteBottom?: WaveVertex | null;
  onUpdateAbsoluteBottom?: (v: WaveVertex) => void;
  onDoubleClickWaveLeg?: (legIndex: number) => void;
  parentWindowHighlight?: { startTs: number; endTs: number; label: string } | null;
  onStartScratchDraw?: () => void;
  hideToolbarLockAndReset?: boolean;
  lowestValidTimeframe?: string;
  validTimeframes?: string[];
  drillTrail?: DrillTrailItem[];
  onJumpDrillLevel?: (levelIndex: number) => void;
  onSwitchDrillTimeframe?: (tf: string) => void;
  hoveredScenario?: WaveScenario | null;
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  onValidateActiveScenario?: (scenarioId: string, summary: ValidationSummary) => void;
  showPRZ?: boolean;
  onToggleShowPRZ?: () => void;
  showTMV?: boolean;
  onToggleShowTMV?: () => void;
  scenarioOverlayFlags?: ScenarioChartOverlayFlags;
  allScenarios?: WaveScenario[];
  overlayFlagsByScenarioId?: Record<string, ScenarioChartOverlayFlags>;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  hideZoneControls?: boolean;
  highlightedLegIndex?: number | null;
  hoveredTreeHighlight?: TreeHoverHighlight | null;
  selectedTreeHighlight?: TreeHoverHighlight | null;
  onClearSelectedTreeHighlight?: () => void;
  subScenariosByKey?: Record<string, WaveScenario[]>;
  candlesByTf?: Record<string, Candle[]>;
  fractalTreeNodes?: FractalNode[];
  onDirectionChange?: (dir: WaveDirection) => void;
  onCreateCustomScenarioWithPattern?: (
    pattern: PatternFamily,
    vertices: WaveVertex[],
    customName?: string
  ) => void;
}

const QUICK_LABELS = ['0', '1', '2', '3', '4', '5', 'A', 'B', 'C', 'D', 'E', 'W', 'X', 'Y'];

export const ChartStudio: React.FC<ChartStudioProps> = ({
  candles,
  activeScenario,
  overlayScenarios = [],
  onUpdateVertices,
  onPatternChange,
  onToggleLock,
  onResetToAI,
  timeframe,
  assetSymbol,
  interactionMode = 'EDIT',
  onChangeInteractionMode,
  absoluteBottom,
  onUpdateAbsoluteBottom,
  onDoubleClickWaveLeg,
  parentWindowHighlight,
  onStartScratchDraw,
  hideToolbarLockAndReset = false,
  lowestValidTimeframe,
  validTimeframes,
  drillTrail,
  onJumpDrillLevel,
  onSwitchDrillTimeframe,
  hoveredScenario = null,
  parentRole = 'ROOT',
  parentWaveLabel = '',
  onValidateActiveScenario,
  showPRZ: controlledShowPRZ,
  onToggleShowPRZ,
  showTMV: controlledShowTMV,
  onToggleShowTMV,
  scenarioOverlayFlags: controlledScenarioOverlays,
  allScenarios = [],
  overlayFlagsByScenarioId = {},
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  hideZoneControls = false,
  highlightedLegIndex = null,
  hoveredTreeHighlight = null,
  selectedTreeHighlight = null,
  onClearSelectedTreeHighlight,
  subScenariosByKey,
  candlesByTf,
  fractalTreeNodes,
  onDirectionChange,
  onCreateCustomScenarioWithPattern
}) => {
  const appAuditCtx = useOptionalAuditWorkspace();
  const rootWrapperRef = useRef<HTMLDivElement>(null);
  const tvBridgeRef = useRef<TradingViewCanvasBridge | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const vertexEditorRef = useRef<HTMLDivElement>(null);
  const noteEditorRef = useRef<HTMLDivElement>(null);
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragMovedRef = useRef<boolean>(false);
  const frozenBoundsRef = useRef<{ minPrice: number; priceRange: number } | null>(null);
  const viewportTweenRef = useRef<gsap.core.Tween | null>(null);
  const fractalHighlightGroupRef = useRef<SVGGElement>(null);
  const pathTracerStrokeRef = useRef<SVGPolylineElement>(null);
  const pathTracerOrbRef = useRef<SVGCircleElement>(null);
  const lastFocusedNonceRef = useRef<string>('');
  const [chartEngineMode, setChartEngineMode] = useState<'LIGHTWEIGHT_PRO' | 'TRADINGVIEW_LIVE'>('LIGHTWEIGHT_PRO');
  const [tvEngineAvailable, setTvEngineAvailable] = useState<boolean>(false);
  const tvEngineAvailableRef = useRef<boolean>(false);
  tvEngineAvailableRef.current = tvEngineAvailable;
  const [tvSyncTick, setTvSyncTick] = useState<number>(0);
  const [tvCrosshairInfo, setTvCrosshairInfo] = useState<{
    candleIndex: number | null;
    price: number | null;
    x: number | null;
    y: number | null;
  }>({ candleIndex: null, price: null, x: null, y: null });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [draggingVertexIndex, setDraggingVertexIndex] = useState<number | null>(null);
  const [draggingBottom, setDraggingBottom] = useState<boolean>(false);
  const [dragMoved, setDragMoved] = useState<boolean>(false);
  const [hoveredVertex, setHoveredVertex] = useState<number | null>(null);
  const [hoveredLeg, setHoveredLeg] = useState<number | null>(null);
  const [selectedVertexIndex, setSelectedVertexIndex] = useState<number | null>(null);
  const [customLabelInput, setCustomLabelInput] = useState<string>('');
  const [hoveredExtLayerId, setHoveredExtLayerId] = useState<string | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [hoveredFibTzId, setHoveredFibTzId] = useState<string | null>(null);
  const [fibHorizonMaxIdx, setFibHorizonMaxIdx] = useState<number | null>(null);
  // Per-scenario isolated analytical overlay layers (ALL default OFF so the chart stays clean until requested)
  const [internalOverlaysByScenarioId, setInternalOverlaysByScenarioId] = useState<
    Record<string, ScenarioChartOverlayFlags>
  >({});
  const [tmvSpanMode, setTmvSpanMode] = useState<'COMPACT' | 'ANALYSIS' | 'FULL'>('ANALYSIS');
  const [tmvCustomRatio, setTmvCustomRatio] = useState<number | null>(null);
  const [draggingTmvEdge, setDraggingTmvEdge] = useState<boolean>(false);
  const [priceZoom, setPriceZoom] = useState<number>(1);
  const [invertScale, setInvertScale] = useState<boolean>(false);
  const [autoScale, setAutoScale] = useState<boolean>(true);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showTrendStrength, setShowTrendStrength] = useState<boolean>(false);
  const [showChartHud, setShowChartHud] = useState<boolean>(false);
  const [snapToCandleExtreme, setSnapToCandleExtreme] = useState<boolean>(true);
  const [ruleGuardEnabled, setRuleGuardEnabled] = useState<boolean>(false);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const [repositionVertexIndex, setRepositionVertexIndex] = useState<number | null>(null);
  const scratchManualDirectionRef = useRef<boolean>(false);
  const [chartStyle, setChartStyle] = useState<ChartStyleType>('CANDLES');
  const [scaleMode, setScaleMode] = useState<PriceScaleMode>('LINEAR');
  const [drawingTool, setDrawingTool] = useState<DrawingToolKind>('SELECT');
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [redoStack, setRedoStack] = useState<ChartDrawing[]>([]);
  const [pendingDrawPoints, setPendingDrawPoints] = useState<DrawingPoint[]>([]);
  const [drawColor, setDrawColor] = useState<string>('#38bdf8');
  const [stayInDrawMode, setStayInDrawMode] = useState<boolean>(true);
  const [hideDrawings, setHideDrawings] = useState<boolean>(false);
  const [lockDrawings, setLockDrawings] = useState<boolean>(false);
  const [editingNoteDraft, setEditingNoteDraft] = useState<{ id: string; text: string } | null>(null);
  const [viewRange, setViewRange] = useState<{ start: number; end: number } | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ clientX: number; startIdx: number; endIdx: number } | null>(null);
  const [showEMA20, setShowEMA20] = useState<boolean>(false);
  const [showEMA50, setShowEMA50] = useState<boolean>(false);
  const [showEMA200, setShowEMA200] = useState<boolean>(false);
  const [showSMA20, setShowSMA20] = useState<boolean>(false);
  const [showBB, setShowBB] = useState<boolean>(false);
  const [showVWAP, setShowVWAP] = useState<boolean>(false);
  const [showRSI, setShowRSI] = useState<boolean>(false);
  const [showMACD, setShowMACD] = useState<boolean>(false);
  const [showIndicatorsMenu, setShowIndicatorsMenu] = useState<boolean>(false);
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [showPatternMenu, setShowPatternMenu] = useState<boolean>(false);
  const [lastPatternTool, setLastPatternTool] = useState<PatternDrawingToolKind>('XABCD');
  const [elliottDrawsAsScenario, setElliottDrawsAsScenario] = useState<boolean>(Boolean(onStartScratchDraw));
  const [favoritePatternTools, setFavoritePatternTools] = useState<PatternDrawingToolKind[]>([
    'XABCD',
    'ELLIOTT_IMPULSE',
    'ELLIOTT_CORRECTION'
  ]);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [draggingDrawingPoint, setDraggingDrawingPoint] = useState<{
    drawingId: string;
    pointIndex: number;
  } | null>(null);
  const [scratchTemplateId, setScratchTemplateId] = useState<ScratchScenarioTemplateId>(() =>
    getScratchTemplateForPattern(
      activeScenario.patternType,
      activeScenario.vertices.map(v => v.label)
    )
  );
  const appTheme = useOptionalAppTheme();
  const [chartTheme, setChartTheme] = useState<ChartStudioTheme>(() => {
    const loaded = loadChartTheme();
    if (
      appTheme?.colorMode === 'light' &&
      loaded.presetId !== 'custom' &&
      !isLightHexColor(loaded.priceAction.backgroundColor)
    ) {
      return getPresetTheme('daylight-clean');
    }
    return loaded;
  });
  const lastDarkChartThemeRef = useRef<ChartStudioTheme>(
    isLightHexColor(chartTheme.priceAction.backgroundColor)
      ? getPresetTheme('minimal-dark')
      : chartTheme
  );
  const prevAppColorModeRef = useRef(appTheme?.colorMode);

  useEffect(() => {
    if (!appTheme) return;
    if (prevAppColorModeRef.current === appTheme.colorMode) return;
    prevAppColorModeRef.current = appTheme.colorMode;
    setChartTheme(curr => {
      if (curr.presetId === 'custom') return curr;
      if (appTheme.colorMode === 'light') {
        if (!isLightHexColor(curr.priceAction.backgroundColor)) {
          lastDarkChartThemeRef.current = curr;
        }
        const lightPreset = getPresetTheme('daylight-clean');
        saveChartTheme(lightPreset);
        return lightPreset;
      }
      const darkPreset =
        lastDarkChartThemeRef.current && !isLightHexColor(lastDarkChartThemeRef.current.priceAction.backgroundColor)
          ? lastDarkChartThemeRef.current
          : getPresetTheme('minimal-dark');
      saveChartTheme(darkPreset);
      return darkPreset;
    });
  }, [appTheme?.colorMode]);

  const isLightChartBg = useMemo(
    () => isLightHexColor(chartTheme.priceAction.backgroundColor),
    [chartTheme.priceAction.backgroundColor]
  );

  const [showMobileToolsBar, setShowMobileToolsBar] = useState<boolean>(false);
  const [showDesktopToolsBar, setShowDesktopToolsBar] = useState<boolean>(true);
  const [isTopChromeCollapsed, setIsTopChromeCollapsed] = useState<boolean>(false);
  const [showMobileDrawDock, setShowMobileDrawDock] = useState<boolean>(false);
  const [dismissedInstructionStrip, setDismissedInstructionStrip] = useState<boolean>(false);

  const handleUpdateChartTheme = useCallback((next: ChartStudioTheme) => {
    if (!isLightHexColor(next.priceAction.backgroundColor)) {
      lastDarkChartThemeRef.current = next;
    }
    setChartTheme(next);
    saveChartTheme(next);
  }, []);
  const [drillNotice, setDrillNotice] = useState<string | null>(null);
  const [diagnosticOpenById, setDiagnosticOpenById] = useState<Record<string, boolean>>({});
  const [validatorOpenById, setValidatorOpenById] = useState<Record<string, boolean>>({});
  const [validatorHighlightLeg, setValidatorHighlightLeg] = useState<number | null>(null);
  const [auditWindowPrefs, setAuditWindowPrefs] = useState<AuditWindowPrefs>(() =>
    loadAuditWindowPrefs('fei_chart_audit_window_prefs_v1')
  );
  const chartBodyBoundsRef = useRef<HTMLDivElement | null>(null);
  const [violationToast, setViolationToast] = useState<ActiveViolationToast | null>(null);
  const [revertedToastMsg, setRevertedToastMsg] = useState<string | null>(null);
  const [wave3EditAlert, setWave3EditAlert] = useState<{
    messageFa: string;
    shortfallPct: number;
    minRequiredLength: number;
  } | null>(null);
  const [wave3SoundMuted, setWave3SoundMuted] = useState(false);
  const lastWave3BeepAtRef = useRef<number>(0);

  const playWave3ViolationTone = useCallback(() => {
    if (wave3SoundMuted) return;
    const nowMs = Date.now();
    if (nowMs - lastWave3BeepAtRef.current < 1400) return;
    lastWave3BeepAtRef.current = nowMs;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const t0 = ctx.currentTime;
      const playNote = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      playNote(520, t0, 0.14);
      playNote(370, t0 + 0.15, 0.19);
      window.setTimeout(() => {
        ctx.close().catch(() => {});
      }, 600);
    } catch {
      // Gracefully ignore autoplay / AudioContext restrictions
    }
  }, [wave3SoundMuted]);

  const evaluateManualWave3Alert = useCallback(
    (nextVertices: WaveVertex[]) => {
      const pType = activeScenario.patternType;
      const isMotiveCycle =
        pType === 'IDEAL_CYCLE' ||
        pType === 'TERMINAL' ||
        pType === 'ANTI_TERMINAL' ||
        pType.includes('DIAGONAL');
      if (!isMotiveCycle || nextVertices.length < 6) {
        setWave3EditAlert(null);
        return;
      }
      const check = inspectWave3ShortestRule({
        vertices: nextVertices,
        direction: activeScenario.direction
      });
      if (!check.passed && check.status === 'VIOLATION_SHORTEST') {
        setWave3EditAlert({
          messageFa: check.summaryFa,
          shortfallPct: check.shortfallPct,
          minRequiredLength: check.minRequiredWave3Length
        });
        playWave3ViolationTone();
      } else {
        setWave3EditAlert(null);
      }
    },
    [activeScenario.patternType, activeScenario.direction, playWave3ViolationTone]
  );

  const validSnapshotByKeyRef = useRef<Record<string, ValidWaveSnapshot>>({});
  const preEditFallbackByKeyRef = useRef<Record<string, ValidWaveSnapshot>>({});
  const prevWaveTrackRef = useRef<{
    key: string;
    geomSig: string;
    hadHardFail: boolean;
    vertices: WaveVertex[];
    patternType: PatternFamily;
    validityScore: number;
  } | null>(null);
  const suppressNextViolationToastRef = useRef<boolean>(false);

  const internalScenarioScopeKey = `${assetSymbol}::${timeframe}::${activeScenario.id}`;

  useEffect(() => {
    setHoveredZoneId(null);
    setHoveredExtLayerId(null);
    setHoveredFibTzId(null);
    setFibHorizonMaxIdx(null);
    setSelectedVertexIndex(null);
  }, [activeScenario.id]);

  const activeOverlayFlags: ScenarioChartOverlayFlags = useMemo(() => {
    const base = controlledScenarioOverlays
      ? { ...DEFAULT_SCENARIO_OVERLAY_FLAGS, ...controlledScenarioOverlays }
      : internalOverlaysByScenarioId[internalScenarioScopeKey] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
    return base;
  }, [controlledScenarioOverlays, internalOverlaysByScenarioId, internalScenarioScopeKey]);

  const effectiveShowPRZ = !hideZoneControls && (controlledShowPRZ ?? activeOverlayFlags.prz);
  const effectiveShowTMV = !hideZoneControls && (controlledShowTMV ?? activeOverlayFlags.tmv);
  const effectiveShowFibLayers = !hideZoneControls && activeOverlayFlags.fibLayers;
  const effectiveShowFibTimeZones = !hideZoneControls && Boolean(activeOverlayFlags.fibTimeZones);
  const effectiveShowTargets = !hideZoneControls && activeOverlayFlags.targets;
  const effectiveShowExpectedPath = !hideZoneControls && activeOverlayFlags.expectedPath;
  const effectiveShowPatternGuides = !hideZoneControls && activeOverlayFlags.patternGuides;
  const effectiveShowSubWaves = !hideZoneControls && Boolean(activeOverlayFlags.subwaves);
  const hasAnyActiveOverlayLayer =
    effectiveShowPRZ ||
    effectiveShowTMV ||
    effectiveShowFibLayers ||
    effectiveShowFibTimeZones ||
    effectiveShowTargets ||
    effectiveShowExpectedPath ||
    effectiveShowPatternGuides ||
    effectiveShowSubWaves;

  const toggleOverlayLayer = (layer: keyof ScenarioChartOverlayFlags) => {
    if (onToggleScenarioOverlay) {
      onToggleScenarioOverlay(layer, activeScenario.id);
      return;
    }
    if (layer === 'prz' && onToggleShowPRZ) {
      onToggleShowPRZ();
      return;
    }
    if (layer === 'tmv' && onToggleShowTMV) {
      onToggleShowTMV();
      return;
    }
    setInternalOverlaysByScenarioId(prev => {
      const curr = prev[internalScenarioScopeKey] || DEFAULT_SCENARIO_OVERLAY_FLAGS;
      return {
        ...prev,
        [internalScenarioScopeKey]: {
          ...curr,
          [layer]: !curr[layer]
        }
      };
    });
  };

  const resetAllOverlaysForActiveScenario = () => {
    if (onResetScenarioOverlays) {
      onResetScenarioOverlays(activeScenario.id);
      return;
    }
    if (onToggleScenarioOverlay) {
      (
        [
          'prz',
          'tmv',
          'fibLayers',
          'fibTimeZones',
          'targets',
          'expectedPath',
          'patternGuides',
          'subwaves'
        ] as const
      ).forEach(k => {
        if (activeOverlayFlags[k]) onToggleScenarioOverlay(k, activeScenario.id);
      });
      return;
    }
    setInternalOverlaysByScenarioId(prev => ({
      ...prev,
      [internalScenarioScopeKey]: { ...DEFAULT_SCENARIO_OVERLAY_FLAGS }
    }));
  };

  const diagnosticOpen = Boolean(diagnosticOpenById[activeScenario.id]);
  const validatorOpen = Boolean(validatorOpenById[activeScenario.id]);
  const isLocalAuditOpen = !appAuditCtx && (diagnosticOpen || validatorOpen);
  const isAuditWindowOpen = appAuditCtx ? appAuditCtx.isOpen : isLocalAuditOpen;

  const [dimensions, setDimensions] = useState({ width: 900, height: 600 });
  const dimensionsRef = useRef(dimensions);
  dimensionsRef.current = dimensions;
  const [vertexEditorPos, setVertexEditorPos] = useState<{
    left: number;
    top: number;
    maxWidth: number;
    maxHeight: number;
  } | null>(null);
  const vertexEditorPosRef = useRef(vertexEditorPos);
  vertexEditorPosRef.current = vertexEditorPos;
  const [noteEditorPos, setNoteEditorPos] = useState<{
    left: number;
    top: number;
    maxWidth: number;
    maxHeight: number;
  } | null>(null);
  const noteEditorPosRef = useRef(noteEditorPos);
  noteEditorPosRef.current = noteEditorPos;

  const syncDimensionsFromContainer = useCallback(
    (explicitWidth?: number, explicitHeight?: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const rawW = explicitWidth && explicitWidth > 0 ? explicitWidth : rect.width || el.clientWidth;
      const rawH = explicitHeight && explicitHeight > 0 ? explicitHeight : rect.height || el.clientHeight;
      if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) return;
      const nextW = Math.max(120, Math.round(rawW));
      const nextH = Math.max(120, Math.round(rawH));
      if (dimensionsRef.current.width === nextW && dimensionsRef.current.height === nextH) {
        return;
      }
      dimensionsRef.current = { width: nextW, height: nextH };
      setDimensions({ width: nextW, height: nextH });
      setTvSyncTick(t => t + 1);
    },
    []
  );

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    syncDimensionsFromContainer();
    const ro = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) {
        syncDimensionsFromContainer(entry.contentRect.width, entry.contentRect.height);
      } else {
        syncDimensionsFromContainer();
      }
    });
    ro.observe(el);
    const onWinResize = () => syncDimensionsFromContainer();
    window.addEventListener('resize', onWinResize);
    window.addEventListener('orientationchange', onWinResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('orientationchange', onWinResize);
    };
  }, [
    syncDimensionsFromContainer,
    candles.length > 0,
    showVolume,
    showRSI,
    showMACD,
    chartEngineMode,
    isFullscreen,
    showMobileToolsBar,
    showDesktopToolsBar,
    isTopChromeCollapsed,
    showMobileDrawDock,
    interactionMode,
    repositionVertexIndex
  ]);

  // Reset selected vertex popover, hovered leg & custom TMV width when active scenario, timeframe, or mode changes
  useEffect(() => {
    setSelectedVertexIndex(null);
    setRepositionVertexIndex(null);
    setHoveredLeg(null);
    setHoveredExtLayerId(null);
    setHoveredZoneId(null);
    setHoveredFibTzId(null);
    setFibHorizonMaxIdx(null);
    setDrillNotice(null);
    setTmvCustomRatio(null);
    dragMovedRef.current = false;
    setDragMoved(false);
    setDismissedInstructionStrip(false);
    scratchManualDirectionRef.current = false;
    setScratchTemplateId(
      getScratchTemplateForPattern(
        activeScenario.patternType,
        activeScenario.vertices.map(v => v.label)
      )
    );
  }, [activeScenario.id, interactionMode, timeframe, drawingTool]);

  const currentDatasetKey = `${assetSymbol}::${timeframe}::${candles.length}::${candles[0]?.timestamp ?? 0}::${
    candles[candles.length - 1]?.timestamp ?? 0
  }`;
  const isTvSyncedToDataset =
    !tvEngineAvailable ||
    candles.length === 0 ||
    Boolean(tvBridgeRef.current?.isReadyForDataset(currentDatasetKey));

  // Reset open states & zoom viewport when timeframe, symbol, or drill-down dataset changes
  useEffect(() => {
    viewportTweenRef.current?.kill();
    lastFocusedNonceRef.current = '';
    setDiagnosticOpenById({});
    setValidatorOpenById({});
    setValidatorHighlightLeg(null);
    setHoveredLeg(null);
    setHoveredVertex(null);
    setViewRange(null);
    setPriceZoom(1);
    setFibHorizonMaxIdx(null);
    setPendingDrawPoints([]);
    setEditingNoteDraft(null);
    setSelectedDrawingId(null);
    setShowPatternMenu(false);
  }, [timeframe, assetSymbol, currentDatasetKey]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (ev.key === 'Escape') {
        if (drawingTool === 'BRUSH' && pendingDrawPoints.length >= 2) {
          setDrawings(prev => [
            ...prev,
            {
              id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: 'BRUSH',
              points: pendingDrawPoints,
              color: drawColor
            }
          ]);
          setRedoStack([]);
        }
        setPendingDrawPoints([]);
        setDrawingTool('SELECT');
        setSelectedDrawingId(null);
        setRepositionVertexIndex(null);
        setShowPatternMenu(false);
        setShowIndicatorsMenu(false);
        setShowThemeMenu(false);
        setShowMobileToolsBar(false);
        setShowMobileDrawDock(false);
        setEditingNoteDraft(null);
        setValidatorHighlightLeg(null);
        onClearSelectedTreeHighlight?.();
        setDiagnosticOpenById(prev =>
          prev[activeScenario.id] ? { ...prev, [activeScenario.id]: false } : prev
        );
        setValidatorOpenById(prev =>
          prev[activeScenario.id] ? { ...prev, [activeScenario.id]: false } : prev
        );
        return;
      }

      if (isTyping) return;

      if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedDrawingId) {
        ev.preventDefault();
        setDrawings(prev => prev.filter(d => d.id !== selectedDrawingId));
        setSelectedDrawingId(null);
        return;
      }

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        if (pendingDrawPoints.length > 0) {
          ev.preventDefault();
          setPendingDrawPoints(prev => prev.slice(0, -1));
        } else if (interactionMode === 'DRAW_SCRATCH' && activeScenario.vertices.length > 0 && !activeScenario.isLocked) {
          ev.preventDefault();
          onUpdateVertices(activeScenario.vertices.slice(0, -1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeScenario.id,
    activeScenario.isLocked,
    activeScenario.vertices,
    drawingTool,
    pendingDrawPoints,
    drawColor,
    selectedDrawingId,
    interactionMode,
    onUpdateVertices
  ]);

  // Real-time Elliott Core Rule Violation Toast & Last-Valid Snapshot Tracker
  const scenarioToastKey = `${timeframe}::${parentWaveLabel || 'ROOT'}::${activeScenario.id}`;

  useEffect(() => {
    if (hideZoneControls) {
      setViolationToast(null);
      prevWaveTrackRef.current = null;
      return;
    }

    const verts = activeScenario.vertices;
    const summary = RulesEngine.validateStructure(
      activeScenario.patternType,
      verts,
      activeScenario.direction,
      parentRole,
      parentWaveLabel,
      candles
    );

    const hardFails: RuleValidationItem[] = summary.rules.filter(r => r.type === 'HARD' && !r.passed);
    if (verts.length >= 2) {
      for (let i = 1; i < verts.length; i++) {
        if (verts[i].candleIndex <= verts[i - 1].candleIndex) {
          hardFails.unshift({
            ruleId: 'CHRONOLOGY_ORDER',
            name: 'Chronological Pivot Order',
            nameFa: `ترتیب زمانی پیوت‌ها (${verts[i - 1].label} ← ${verts[i].label})`,
            type: 'HARD',
            passed: false,
            score: 0,
            conceptId: 'C06',
            messageFa: `نقطه ${verts[i].label} (کندل #${verts[i].candleIndex + 1}) باید بعد از نقطه ${verts[i - 1].label} (کندل #${verts[i - 1].candleIndex + 1}) قرار بگیرد.`
          });
          break;
        }
      }
    }

    const curGeomSig = `${activeScenario.patternType}::${verts
      .map(v => `${v.label}@${v.candleIndex}:${v.price}`)
      .join('|')}`;
    const hadHardFail = hardFails.length > 0;
    const cloneVerts = (list: WaveVertex[]) => list.map(v => ({ ...v }));
    const prev = prevWaveTrackRef.current;

    // Initial mount or switched scenario/timeframe: seed snapshots quietly without firing toast
    if (!prev || prev.key !== scenarioToastKey) {
      setViolationToast(null);
      if (!hadHardFail && verts.length >= 2) {
        validSnapshotByKeyRef.current[scenarioToastKey] = {
          vertices: cloneVerts(verts),
          patternType: activeScenario.patternType,
          validityScore: summary.validityScore,
          capturedAt: Date.now()
        };
      }
      preEditFallbackByKeyRef.current[scenarioToastKey] = {
        vertices: cloneVerts(verts),
        patternType: activeScenario.patternType,
        validityScore: summary.validityScore,
        capturedAt: Date.now()
      };
      prevWaveTrackRef.current = {
        key: scenarioToastKey,
        geomSig: curGeomSig,
        hadHardFail,
        vertices: cloneVerts(verts),
        patternType: activeScenario.patternType,
        validityScore: summary.validityScore
      };
      return;
    }

    // Geometry unchanged (e.g. only draggingVertexIndex changed on mouseup): update drag state on toast
    if (prev.geomSig === curGeomSig) {
      setViolationToast(curr => {
        if (!curr || curr.scenarioId !== activeScenario.id) return curr;
        const nextDragging = draggingVertexIndex !== null;
        return curr.isDragging === nextDragging ? curr : { ...curr, isDragging: nextDragging };
      });
      return;
    }

    // Geometry or pattern changed on the active scenario!
    if (suppressNextViolationToastRef.current) {
      suppressNextViolationToastRef.current = false;
      if (!hadHardFail && verts.length >= 2) {
        validSnapshotByKeyRef.current[scenarioToastKey] = {
          vertices: cloneVerts(verts),
          patternType: activeScenario.patternType,
          validityScore: summary.validityScore,
          capturedAt: Date.now()
        };
      }
      prevWaveTrackRef.current = {
        key: scenarioToastKey,
        geomSig: curGeomSig,
        hadHardFail,
        vertices: cloneVerts(verts),
        patternType: activeScenario.patternType,
        validityScore: summary.validityScore
      };
      return;
    }

    if (!hadHardFail) {
      // Valid edit or resolved violation: refresh last valid snapshot & clear violation toast
      if (verts.length >= 2) {
        validSnapshotByKeyRef.current[scenarioToastKey] = {
          vertices: cloneVerts(verts),
          patternType: activeScenario.patternType,
          validityScore: summary.validityScore,
          capturedAt: Date.now()
        };
      }
      preEditFallbackByKeyRef.current[scenarioToastKey] = {
        vertices: cloneVerts(verts),
        patternType: activeScenario.patternType,
        validityScore: summary.validityScore,
        capturedAt: Date.now()
      };
      setViolationToast(null);
    } else {
      // Violation detected! Preserve prior valid snapshot before updating tracker
      if (!prev.hadHardFail && prev.vertices.length >= 2) {
        validSnapshotByKeyRef.current[scenarioToastKey] = {
          vertices: cloneVerts(prev.vertices),
          patternType: prev.patternType,
          validityScore: prev.validityScore,
          capturedAt: Date.now()
        };
      }
      if (!prev.hadHardFail || !preEditFallbackByKeyRef.current[scenarioToastKey]) {
        preEditFallbackByKeyRef.current[scenarioToastKey] = {
          vertices: cloneVerts(prev.vertices),
          patternType: prev.patternType,
          validityScore: prev.validityScore,
          capturedAt: Date.now()
        };
      }

      const skipInitialScratchPoint = interactionMode === 'DRAW_SCRATCH' && verts.length < 2;
      if (!skipInitialScratchPoint) {
        const validSnap = validSnapshotByKeyRef.current[scenarioToastKey];
        const fallbackSnap = preEditFallbackByKeyRef.current[scenarioToastKey];
        const activeSnap = validSnap || fallbackSnap;
        const snapshotSummaryFa = activeSnap
          ? `${activeSnap.vertices.length} نقطه${validSnap ? ` · اعتبار ${activeSnap.validityScore}٪` : ''}`
          : '';

        setRevertedToastMsg(null);
        setViolationToast(curr => ({
          id: curr && curr.scenarioId === activeScenario.id ? curr.id : `viol_${Date.now()}`,
          scenarioId: activeScenario.id,
          scenarioName: activeScenario.name,
          violatedRules: hardFails,
          hasValidSnapshot: Boolean(validSnap),
          snapshotSummaryFa,
          triggeredAt: Date.now(),
          isDragging: draggingVertexIndex !== null
        }));
      }
    }

    prevWaveTrackRef.current = {
      key: scenarioToastKey,
      geomSig: curGeomSig,
      hadHardFail,
      vertices: cloneVerts(verts),
      patternType: activeScenario.patternType,
      validityScore: summary.validityScore
    };
  }, [
    hideZoneControls,
    scenarioToastKey,
    activeScenario.id,
    activeScenario.name,
    activeScenario.patternType,
    activeScenario.vertices,
    activeScenario.direction,
    parentRole,
    parentWaveLabel,
    interactionMode,
    draggingVertexIndex,
    candles
  ]);

  const handleRevertToLastValidState = () => {
    const targetSnap =
      validSnapshotByKeyRef.current[scenarioToastKey] ||
      preEditFallbackByKeyRef.current[scenarioToastKey];
    if (!targetSnap) return;

    const restoredVerts = targetSnap.vertices.map(v => ({ ...v }));
    suppressNextViolationToastRef.current = true;
    setViolationToast(null);
    onUpdateVertices(restoredVerts);
    if (targetSnap.patternType !== activeScenario.patternType) {
      onPatternChange(targetSnap.patternType);
    }
    setRevertedToastMsg(
      validSnapshotByKeyRef.current[scenarioToastKey]
        ? 'موج‌شماری به آخرین حالت معتبر بازگردانی شد ✓'
        : 'تغییرات به وضعیت قبلی بازگردانی شد ✓'
    );
  };

  useEffect(() => {
    if (!revertedToastMsg) return;
    const t = window.setTimeout(() => setRevertedToastMsg(null), 2400);
    return () => window.clearTimeout(t);
  }, [revertedToastMsg]);

  const latestScenarioForEvalRef = useRef(activeScenario);
  latestScenarioForEvalRef.current = activeScenario;
  const latestCandlesForEvalRef = useRef(candles);
  latestCandlesForEvalRef.current = candles;

  const evaluateCurrentCount = () => {
    if ((interactionMode === 'DRAW_SCRATCH' || interactionMode === 'ADD_VERTEX') && onChangeInteractionMode) {
      onChangeInteractionMode('EDIT');
    }
    const latestSc = latestScenarioForEvalRef.current;
    const latestCandles = latestCandlesForEvalRef.current;
    const summary = RulesEngine.validateStructure(
      latestSc.patternType,
      latestSc.vertices,
      latestSc.direction,
      parentRole,
      parentWaveLabel,
      latestCandles
    );
    if (appAuditCtx) {
      appAuditCtx.openAudit('ACTION_CENTER');
    } else {
      setValidatorOpenById(prev => ({ ...prev, [latestSc.id]: true }));
      setDiagnosticOpenById(prev => ({ ...prev, [latestSc.id]: false }));
      setAuditWindowPrefs(prev =>
        prev.mode === 'MINIMIZED' ? { ...prev, mode: prev.lastNonMinMode } : prev
      );
    }
    onValidateActiveScenario?.(latestSc.id, summary);
  };

  const activeHardFailsCount = activeScenario.rulesResults.filter(r => r.type === 'HARD' && !r.passed).length;
  const isUserModifiedCount = activeScenario.source === 'USER_EDITED' || activeScenario.source === 'MANUAL_DRAW';

  const liveValidationForHud = useMemo(
    () =>
      RulesEngine.validateStructure(
        activeScenario.patternType,
        activeScenario.vertices,
        activeScenario.direction,
        parentRole,
        parentWaveLabel,
        candles
      ),
    [
      activeScenario.patternType,
      activeScenario.vertices,
      activeScenario.direction,
      parentRole,
      parentWaveLabel,
      candles
    ]
  );
  const liveNonIdealFlag = liveValidationForHud.nonIdealPatternFlag;
  const liveFlatFlag = liveValidationForHud.flatPatternFlag;
  const liveMarketTerminalFlag = liveValidationForHud.marketTerminalFlag;
  const liveUnified = liveValidationForHud.unifiedDetection;

  // Compute next valid lower timeframe for Fractal Drill-Down
  const nextLowerValidTF = useMemo(() => {
    const currentIdx = TF_HIERARCHY.indexOf(timeframe);
    const lowestIdx = lowestValidTimeframe ? TF_HIERARCHY.indexOf(lowestValidTimeframe) : TF_HIERARCHY.length - 1;
    if (currentIdx === -1 || currentIdx >= lowestIdx) return null;
    if (validTimeframes && validTimeframes.length > 0) {
      return TF_HIERARCHY.slice(currentIdx + 1, lowestIdx + 1).find(tf => validTimeframes.includes(tf)) || null;
    }
    return TF_HIERARCHY[currentIdx + 1] || null;
  }, [timeframe, lowestValidTimeframe, validTimeframes]);

  const triggerDrillDown = (legIndex: number) => {
    if (!onDoubleClickWaveLeg) return;
    if (!nextLowerValidTF && lowestValidTimeframe) {
      setDrillNotice(`تایم‌فریم ${lowestValidTimeframe} پایین‌ترین تایم‌فریم معتبر این نماد است.`);
      return;
    }
    setDrillNotice(null);
    onDoubleClickWaveLeg(legIndex);
  };

  const { width, height } = dimensions;
  const tvPlotGeom =
    tvEngineAvailable && tvBridgeRef.current?.isReady()
      ? tvBridgeRef.current.getPlotGeometry()
      : null;
  const chartMetrics = computeResponsiveChartMetrics(width, height, {
    showVolume,
    showRSI,
    tvPlotGeom
  });
  const {
    isCompact: isCompactChart,
    isTablet: isTabletChart,
    padding,
    volumeHeight,
    rsiHeight,
    bottomReserved,
    usableWidth,
    axisTagW,
    axisFontSize,
    gridSteps,
    xAxisMaxTicks,
    vertexRadius,
    vertexBadgeW,
    vertexBadgeH,
    vertexFontSize,
    waveStrokeWidth: baseWaveStrokeWidth,
    minPrzWidth,
    minBandWidth,
    minCorridorWidth,
    tooltipMaxWidth
  } = chartMetrics;
  const waveStrokeWidth = Math.max(1.4, baseWaveStrokeWidth + chartTheme.elliottWaves.strokeWidthOffset);

  const displayCandles = useMemo(() => {
    return chartStyle === 'HEIKIN_ASHI' ? toHeikinAshi(candles) : candles;
  }, [chartStyle, candles]);

  const ema20Values = useMemo(
    () => (showEMA20 ? computeEMA(displayCandles, 20) : []),
    [showEMA20, displayCandles]
  );
  const ema50Values = useMemo(
    () => (showEMA50 ? computeEMA(displayCandles, 50) : []),
    [showEMA50, displayCandles]
  );
  const bbValues = useMemo(
    () => (showBB ? computeBollingerBands(displayCandles, 20, 2) : []),
    [showBB, displayCandles]
  );
  const rsiValues = useMemo(
    () => (showRSI ? computeRSI(candles, 14) : []),
    [showRSI, candles]
  );

  // Dynamic completed-structure Fibonacci extensions, PRZ, TMV & Targets via TargetProjectionEngine
  const projectionReport = useMemo(() => {
    if (hideZoneControls || activeScenario.vertices.length < 2) return null;
    return TargetProjectionEngine.projectScenario(activeScenario, candles, parentRole, parentWaveLabel);
  }, [hideZoneControls, activeScenario, candles, parentRole, parentWaveLabel]);

  const fibTimeZoneReport = useMemo(() => {
    if (!effectiveShowFibTimeZones || hideZoneControls || activeScenario.vertices.length < 2) {
      return null;
    }
    return TargetProjectionEngine.computeFibonacciTimeZones(
      activeScenario,
      candles,
      parentRole,
      parentWaveLabel
    );
  }, [effectiveShowFibTimeZones, hideZoneControls, activeScenario, candles, parentRole, parentWaveLabel]);

  // Independent per-scenario analytical layers for non-active scenarios
  const secondaryScenarioOverlays = useMemo(() => {
    if (hideZoneControls || candles.length === 0 || allScenarios.length === 0) return [];
    const items: Array<{
      scenario: WaveScenario;
      flags: ScenarioChartOverlayFlags;
      report: ReturnType<typeof TargetProjectionEngine.projectScenario>;
      fibTimeZoneReport: ReturnType<typeof TargetProjectionEngine.computeFibonacciTimeZones> | null;
    }> = [];
    for (const sc of allScenarios) {
      if (sc.id === activeScenario.id || sc.isDiscarded || sc.vertices.length < 2) continue;
      const flags = overlayFlagsByScenarioId[sc.id];
      if (!flags) continue;
      if (
        !flags.prz &&
        !flags.tmv &&
        !flags.fibLayers &&
        !flags.fibTimeZones &&
        !flags.targets &&
        !flags.expectedPath &&
        !flags.patternGuides
      ) {
        continue;
      }
      const resolvedRole: WaveRole =
        parentRole !== 'ROOT'
          ? parentRole
          : sc.parentLegLabel
          ? inferWaveRole(sc.parentLegLabel.split(/[←→]/).pop() || sc.parentLegLabel)
          : 'ROOT';
      const resolvedLabel = parentWaveLabel || sc.parentLegLabel || '';
      const report = TargetProjectionEngine.projectScenario(sc, candles, resolvedRole, resolvedLabel);
      const fibTimeZoneReport = flags.fibTimeZones
        ? TargetProjectionEngine.computeFibonacciTimeZones(sc, candles, resolvedRole, resolvedLabel)
        : null;
      items.push({ scenario: sc, flags, report, fibTimeZoneReport });
    }
    return items;
  }, [hideZoneControls, candles, allScenarios, activeScenario.id, overlayFlagsByScenarioId, parentRole, parentWaveLabel]);

  // RSI Divergence & Volume-Weighted Momentum per segment and vertex via TrendStrengthIndicator
  const trendStrengthReport = useMemo(() => {
    return TrendStrengthIndicator.analyzeScenario(activeScenario, candles);
  }, [activeScenario, candles]);

  const maxPlotIndex = Math.max(1, candles.length - 1);
  const visStart = useMemo(() => {
    if (!viewRange || candles.length <= 1) return 0;
    return Math.max(0, Math.min(candles.length - 2, viewRange.start));
  }, [viewRange, candles.length]);
  const visEnd = useMemo(() => {
    if (!viewRange || candles.length <= 1) return maxPlotIndex;
    return Math.max(visStart + 1, Math.min(maxPlotIndex, viewRange.end));
  }, [viewRange, candles.length, maxPlotIndex, visStart]);
  const visSpan = Math.max(1, visEnd - visStart);

  const futureHorizonBars = useMemo(() => {
    if (!effectiveShowFibTimeZones || !fibTimeZoneReport || candles.length < 2) return 0;
    const lastIdx = candles.length - 1;
    if (fibHorizonMaxIdx !== null && fibHorizonMaxIdx > lastIdx) {
      return Math.min(260, fibHorizonMaxIdx - visEnd + 5);
    }
    if (viewRange) return 0;
    const targetZone =
      fibTimeZoneReport.zones.find(z => z.isFuture && z.ratio >= 1.618) ||
      fibTimeZoneReport.zones.find(z => z.isFuture);
    if (!targetZone) return Math.max(8, Math.round(visSpan * 0.22));
    return Math.max(10, Math.min(Math.round(visSpan * 0.45), targetZone.targetCandleIndex - lastIdx + 5));
  }, [effectiveShowFibTimeZones, fibTimeZoneReport, candles.length, fibHorizonMaxIdx, viewRange, visEnd, visSpan]);

  const svgTotalSpan = Math.max(1, visSpan + futureHorizonBars);

  const percentBaseline = useMemo(() => {
    const c = displayCandles[visStart] || displayCandles[0];
    return c ? Math.max(1e-6, c.close) : 1;
  }, [displayCandles, visStart]);

  // Price bounds including overlays, bounded PRZ/targets, and absolute bottom (computed over visible window)
  const { minPrice, maxPrice, priceRange, sMin, sMax, sRange, maxVolume } = useMemo(() => {
    if (displayCandles.length === 0) {
      return { minPrice: 0, maxPrice: 100, priceRange: 100, sMin: 0, sMax: 100, sRange: 100, maxVolume: 1000 };
    }
    let candleMin = Infinity;
    let candleMax = -Infinity;
    let maxVol = 0;

    const sliceStart = Math.max(0, visStart);
    const sliceEnd = Math.min(displayCandles.length - 1, visEnd);
    for (let i = sliceStart; i <= sliceEnd; i++) {
      const c = displayCandles[i];
      if (c.low < candleMin) candleMin = c.low;
      if (c.high > candleMax) candleMax = c.high;
      if (c.volume > maxVol) maxVol = c.volume;
    }

    let min = candleMin;
    let max = candleMax;
    const candleSpan = Math.max(1, candleMax - candleMin);
    const guardLow = candleMin - candleSpan * 0.55;
    const guardHigh = candleMax + candleSpan * 0.55;
    const przGuardLow = candleMin - candleSpan * 0.75;
    const przGuardHigh = candleMax + candleSpan * 0.75;

    activeScenario.vertices.forEach(v => {
      if (v.candleIndex >= sliceStart && v.candleIndex <= sliceEnd) {
        if (v.price < min) min = v.price;
        if (v.price > max) max = v.price;
      }
    });
    if (effectiveShowTargets && !viewRange) {
      const targetPool = projectionReport?.targets.length ? projectionReport.targets : activeScenario.targets;
      targetPool.forEach(t => {
        if (t.price >= guardLow && t.price <= guardHigh) {
          if (t.price < min) min = t.price;
          if (t.price > max) max = t.price;
        }
      });
    }
    if (effectiveShowFibLayers && projectionReport?.extensionLayers && !viewRange) {
      projectionReport.extensionLayers.forEach(layer => {
        if (layer.bandLow >= guardLow && layer.bandHigh <= guardHigh) {
          if (layer.bandLow < min) min = layer.bandLow;
          if (layer.bandHigh > max) max = layer.bandHigh;
        }
      });
    }
    if (effectiveShowPRZ && projectionReport && !viewRange) {
      projectionReport.przZones.forEach(z => {
        if (z.highPrice >= przGuardLow && z.lowPrice <= przGuardHigh) {
          const clampedLow = Math.max(przGuardLow, z.lowPrice);
          const clampedHigh = Math.min(przGuardHigh, z.highPrice);
          if (clampedLow < min) min = clampedLow;
          if (clampedHigh > max) max = clampedHigh;
        }
      });
    }
    if (effectiveShowTMV && projectionReport && !viewRange) {
      const tmvGuardLow = candleMin - candleSpan * 0.95;
      const tmvGuardHigh = candleMax + candleSpan * 0.95;
      projectionReport.tmvZones.forEach(z => {
        const prices = [z.lowPrice, z.highPrice, ...(z.targetPrices?.map(tp => tp.price) || [])];
        prices.forEach(p => {
          if (p >= tmvGuardLow && p <= tmvGuardHigh) {
            if (p < min) min = p;
            if (p > max) max = p;
          }
        });
      });
    }
    if (!viewRange && secondaryScenarioOverlays.length > 0) {
      secondaryScenarioOverlays.forEach(({ flags, report }) => {
        if (flags.prz) {
          report.przZones.slice(0, 1).forEach(z => {
            if (z.highPrice >= przGuardLow && z.lowPrice <= przGuardHigh) {
              min = Math.min(min, Math.max(przGuardLow, z.lowPrice));
              max = Math.max(max, Math.min(przGuardHigh, z.highPrice));
            }
          });
        }
        if (flags.tmv) {
          report.tmvZones.slice(0, 1).forEach(z => {
            if (z.highPrice >= przGuardLow && z.lowPrice <= przGuardHigh) {
              min = Math.min(min, Math.max(przGuardLow, z.lowPrice));
              max = Math.max(max, Math.min(przGuardHigh, z.highPrice));
            }
          });
        }
        if (flags.targets) {
          report.targets.slice(0, 3).forEach(t => {
            if (t.price >= guardLow && t.price <= guardHigh) {
              if (t.price < min) min = t.price;
              if (t.price > max) max = t.price;
            }
          });
        }
      });
    }
    if (absoluteBottom && !viewRange) {
      if (absoluteBottom.price < min) min = absoluteBottom.price;
      if (absoluteBottom.price > max) max = absoluteBottom.price;
    }

    const baseRange = Math.max(1e-4, max - min);
    const mid = (max + min) / 2;
    const zoomedRange = baseRange / Math.max(0.5, Math.min(2.5, priceZoom));
    const zoomedMin = mid - zoomedRange / 2;
    const zoomedMax = mid + zoomedRange / 2;
    const finalMin = Math.max(scaleMode === 'LOG' ? Math.max(1e-3, candleMin * 0.5) : 0, zoomedMin - zoomedRange * 0.06);
    const finalMax = zoomedMax + zoomedRange * 0.09;

    const scaledMin = transformPrice(finalMin, scaleMode, percentBaseline);
    const scaledMax = transformPrice(finalMax, scaleMode, percentBaseline);
    return {
      minPrice: finalMin,
      maxPrice: finalMax,
      priceRange: Math.max(1e-4, finalMax - finalMin),
      sMin: scaledMin,
      sMax: scaledMax,
      sRange: Math.max(1e-6, scaledMax - scaledMin),
      maxVolume: maxVol || 1
    };
  }, [
    displayCandles,
    visStart,
    visEnd,
    viewRange,
    activeScenario,
    effectiveShowTargets,
    hideZoneControls,
    effectiveShowPRZ,
    effectiveShowTMV,
    effectiveShowFibLayers,
    projectionReport,
    secondaryScenarioOverlays,
    absoluteBottom,
    priceZoom,
    scaleMode,
    percentBaseline
  ]);

  const yPlotTop = padding.top;
  const yPlotBottom = Math.max(padding.top + 20, height - bottomReserved);

  const xScale = useMemo(() => {
    return scaleLinear<number, number>()
      .domain([visStart, visStart + svgTotalSpan])
      .range([padding.left, padding.left + usableWidth]);
  }, [visStart, svgTotalSpan, padding.left, usableWidth]);

  const yScale = useMemo(() => {
    const rangeBounds: [number, number] = invertScale ? [yPlotTop, yPlotBottom] : [yPlotBottom, yPlotTop];
    if (scaleMode === 'LOG' && minPrice > 0 && maxPrice > minPrice) {
      return scaleLog<number, number>()
        .domain([Math.max(1e-6, minPrice), Math.max(1e-5, maxPrice)])
        .range(rangeBounds);
    }
    return scaleLinear<number, number>()
      .domain([sMin, sMin + sRange])
      .range(rangeBounds);
  }, [scaleMode, minPrice, maxPrice, sMin, sRange, yPlotTop, yPlotBottom, invertScale]);

  const invertPriceFromY = useCallback(
    (mouseY: number, frozenBounds?: { minPrice: number; priceRange: number } | null): number => {
      if (frozenBounds && frozenBounds.priceRange > 0) {
        const rangeBounds: [number, number] = invertScale ? [yPlotTop, yPlotBottom] : [yPlotBottom, yPlotTop];
        const frozenScale = scaleLinear<number, number>()
          .domain([frozenBounds.minPrice, frozenBounds.minPrice + frozenBounds.priceRange])
          .range(rangeBounds);
        return frozenScale.invert(mouseY);
      }
      if (scaleMode === 'LOG' && minPrice > 0 && maxPrice > minPrice) {
        return yScale.invert(mouseY);
      }
      const rawScaled = yScale.invert(mouseY);
      return inverseTransformPrice(rawScaled, scaleMode, percentBaseline);
    },
    [yScale, scaleMode, minPrice, maxPrice, percentBaseline, invertScale, yPlotTop, yPlotBottom]
  );

  const getX = useCallback(
    (index: number) => {
      if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
        const tvX = tvBridgeRef.current.getX(index);
        if (tvX !== null && Number.isFinite(tvX)) {
          return tvX;
        }
      }
      return xScale(index);
    },
    [tvEngineAvailable, xScale, tvSyncTick]
  );

  const getY = useCallback(
    (price: number) => {
      if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
        const tvY = tvBridgeRef.current.getY(price);
        if (tvY !== null && Number.isFinite(tvY)) {
          return tvY;
        }
      }
      if (scaleMode === 'LOG' && minPrice > 0 && maxPrice > minPrice) {
        return yScale(Math.max(1e-6, price));
      }
      const scaled = transformPrice(price, scaleMode, percentBaseline);
      return yScale(scaled);
    },
    [tvEngineAvailable, yScale, scaleMode, minPrice, maxPrice, percentBaseline, tvSyncTick]
  );

  const getTimestampX = useCallback(
    (timestamp: number) => {
      if (candles.length === 0) return padding.left;
      if (candles.length === 1) return getX(0);
      const { index, fraction } = getFractionalCandleIndex(candles, timestamp);
      const x0 = getX(index);
      const nextIdx = Math.min(candles.length - 1, index + 1);
      if (nextIdx === index) return x0;
      const x1 = getX(nextIdx);
      return x0 + (x1 - x0) * fraction;
    },
    [candles, getX, padding.left]
  );

  const projectedSubwaves = useMemo(() => {
    return collectDescendantSubwaves({
      rootScenario: activeScenario,
      subScenariosByKey,
      fractalTreeNodes
    });
  }, [activeScenario, subScenariosByKey, fractalTreeNodes]);

  const effectiveTreeHighlight = hoveredTreeHighlight || selectedTreeHighlight || null;
  const effectiveHighlightedLegIndex = useMemo(
    () =>
      resolveChartHighlightedLegIndex(
        highlightedLegIndex,
        effectiveTreeHighlight,
        activeScenario.id
      ),
    [highlightedLegIndex, effectiveTreeHighlight, activeScenario.id]
  );
  const isTreeHighlightSelectionActive = Boolean(
    selectedTreeHighlight &&
      (!hoveredTreeHighlight || hoveredTreeHighlight.nodeId === selectedTreeHighlight.nodeId)
  );

  const treeHighlightMatch = useMemo(() => {
    if (!effectiveTreeHighlight || candles.length === 0) return null;
    return resolveCandlesForTimestampSpan(
      candles,
      effectiveTreeHighlight.startTimestamp,
      effectiveTreeHighlight.endTimestamp
    );
  }, [effectiveTreeHighlight, candles]);

  // Smooth GSAP center & zoom transition when selecting a wave leg / sub-wave from the Tree view
  useEffect(() => {
    if (typeof window === 'undefined' || !selectedTreeHighlight || candles.length < 3) {
      return;
    }
    const focusKey = `${selectedTreeHighlight.nodeId}::${selectedTreeHighlight.focusNonce ?? 0}::${assetSymbol}::${timeframe}`;
    if (lastFocusedNonceRef.current === focusKey) return;
    lastFocusedNonceRef.current = focusKey;

    const match = resolveCandlesForTimestampSpan(
      candles,
      selectedTreeHighlight.startTimestamp,
      selectedTreeHighlight.endTimestamp
    );
    if (!match) return;

    const spanBars = Math.max(1, match.endIndex - match.startIndex + 1);
    const minVisibleSpan = Math.min(candles.length, 10);
    const desiredTotal = Math.max(minVisibleSpan, Math.round(spanBars * 2.15));
    const pad = Math.max(3, Math.round((desiredTotal - spanBars) / 2));

    const targetStart = Math.max(0, match.startIndex - pad);
    const targetEnd = Math.min(candles.length - 1, match.endIndex + pad);
    const rightMargin =
      match.endIndex >= candles.length - 3 ? Math.min(6, Math.max(2, Math.round(pad * 0.45))) : 0.6;
    const tvFrom = Math.max(-0.6, targetStart - 0.5);
    const tvTo = Math.max(tvFrom + minVisibleSpan, match.endIndex + pad + rightMargin);

    const prefersReduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    let disposed = false;
    viewportTweenRef.current?.kill();

    if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
      const bridge = tvBridgeRef.current;
      const curr = bridge.getVisibleLogicalRange();
      if (prefersReduced || !curr) {
        bridge.setVisibleLogicalRange(tvFrom, tvTo);
      } else {
        const proxy = { from: curr.from, to: curr.to };
        viewportTweenRef.current = gsap.to(proxy, {
          from: tvFrom,
          to: tvTo,
          duration: 0.78,
          ease: 'power3.out',
          onUpdate: () => {
            if (disposed || !tvBridgeRef.current?.isReady()) return;
            tvBridgeRef.current.setVisibleLogicalRange(proxy.from, proxy.to);
          }
        });
      }
    } else {
      const svgStart = Math.max(0, Math.min(candles.length - 2, targetStart));
      const svgEnd = Math.max(svgStart + 1, Math.min(candles.length - 1, targetEnd));
      if (prefersReduced) {
        setViewRange({ start: svgStart, end: svgEnd });
      } else {
        const startCur = viewRange ? viewRange.start : 0;
        const endCur = viewRange ? viewRange.end : Math.max(1, candles.length - 1);
        const proxy = { start: startCur, end: endCur };
        viewportTweenRef.current = gsap.to(proxy, {
          start: svgStart,
          end: svgEnd,
          duration: 0.75,
          ease: 'power3.out',
          onUpdate: () => {
            if (disposed) return;
            const s = Math.max(0, Math.min(candles.length - 2, Math.round(proxy.start)));
            const e = Math.max(s + 1, Math.min(candles.length - 1, Math.round(proxy.end)));
            setViewRange({ start: s, end: e });
          }
        });
      }
    }

    return () => {
      disposed = true;
      viewportTweenRef.current?.kill();
    };
  }, [selectedTreeHighlight, candles, tvEngineAvailable, assetSymbol, timeframe]);

  // GSAP glowing path-tracer sweep + ambient candle glow animation for Tree hover & selected leg
  useEffect(() => {
    if (typeof window === 'undefined' || !effectiveTreeHighlight || !treeHighlightMatch) return;
    const container = fractalHighlightGroupRef.current;
    if (!container) return;

    const prefersReduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    if (prefersReduced) return;

    let disposed = false;

    const parsePolylineSegments = (pointsAttr: string | null) => {
      if (!pointsAttr) return { total: 0, segments: [] as Array<{ x1: number; y1: number; x2: number; y2: number; len: number; cumStart: number }> };
      const coords = pointsAttr
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter(n => Number.isFinite(n));
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i + 1 < coords.length; i += 2) {
        pts.push({ x: coords[i], y: coords[i + 1] });
      }
      const segments: Array<{ x1: number; y1: number; x2: number; y2: number; len: number; cumStart: number }> = [];
      let total = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy);
        if (len > 0) {
          segments.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y, len, cumStart: total });
          total += len;
        }
      }
      return { total, segments };
    };

    const samplePolylinePoint = (
      segments: Array<{ x1: number; y1: number; x2: number; y2: number; len: number; cumStart: number }>,
      total: number,
      progress: number
    ) => {
      if (segments.length === 0 || total <= 0) return null;
      const dist = Math.max(0, Math.min(total, progress * total));
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (dist <= seg.cumStart + seg.len || i === segments.length - 1) {
          const localT = seg.len > 0 ? Math.max(0, Math.min(1, (dist - seg.cumStart) / seg.len)) : 0;
          return {
            x: seg.x1 + (seg.x2 - seg.x1) * localT,
            y: seg.y1 + (seg.y2 - seg.y1) * localT
          };
        }
      }
      return null;
    };

    const ctx = gsap.context(() => {
      const ambientCandles = container.querySelectorAll('.fractal-ambient-candle');
      if (ambientCandles.length > 0) {
        gsap.fromTo(
          ambientCandles,
          { opacity: isTreeHighlightSelectionActive ? 0.48 : 0.34 },
          {
            opacity: isTreeHighlightSelectionActive ? 0.98 : 0.86,
            duration: isTreeHighlightSelectionActive ? 1.25 : 1.05,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            stagger: { amount: 0.28, from: 'start' }
          }
        );
      }

      const ambientBand = container.querySelectorAll('.fractal-ambient-band');
      if (ambientBand.length > 0) {
        gsap.fromTo(
          ambientBand,
          { opacity: 0.56 },
          {
            opacity: 1,
            duration: 1.4,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut'
          }
        );
      }

      const strokeEl = pathTracerStrokeRef.current;
      const orbEl = pathTracerOrbRef.current;
      if (strokeEl) {
        const drawProgress = { p: 0 };
        const initialGeom = parsePolylineSegments(strokeEl.getAttribute('points'));
        const initLen = Math.max(1, initialGeom.total || 120);
        strokeEl.style.strokeDasharray = `${initLen}`;
        strokeEl.style.strokeDashoffset = `${initLen}`;
        gsap.to(drawProgress, {
          p: 1,
          duration: 0.68,
          ease: 'power3.out',
          onUpdate: () => {
            if (disposed || !strokeEl.isConnected) return;
            const liveGeom = parsePolylineSegments(strokeEl.getAttribute('points'));
            const liveLen = Math.max(1, liveGeom.total || initLen);
            strokeEl.style.strokeDasharray = `${liveLen}`;
            strokeEl.style.strokeDashoffset = `${(liveLen * (1 - drawProgress.p)).toFixed(2)}`;
          }
        });

        if (orbEl) {
          const tracerRunner = { t: 0 };
          gsap.to(tracerRunner, {
            t: 1,
            duration: 1.85,
            repeat: -1,
            delay: 0.18,
            ease: 'sine.inOut',
            onUpdate: () => {
              if (disposed || !strokeEl.isConnected || !orbEl.isConnected) return;
              const liveGeom = parsePolylineSegments(strokeEl.getAttribute('points'));
              const pt = samplePolylinePoint(liveGeom.segments, liveGeom.total, tracerRunner.t);
              if (pt) {
                const edgeFade = Math.sin(Math.max(0, Math.min(1, tracerRunner.t)) * Math.PI);
                orbEl.setAttribute('cx', pt.x.toFixed(1));
                orbEl.setAttribute('cy', pt.y.toFixed(1));
                orbEl.setAttribute('opacity', (0.18 + 0.8 * edgeFade).toFixed(2));
              }
            }
          });
        }
      }
    }, fractalHighlightGroupRef);

    return () => {
      disposed = true;
      ctx.revert();
    };
  }, [
    effectiveTreeHighlight?.nodeId,
    effectiveTreeHighlight?.kind,
    effectiveTreeHighlight?.focusNonce,
    isTreeHighlightSelectionActive,
    treeHighlightMatch?.startIndex,
    treeHighlightMatch?.endIndex
  ]);

  const getIndexAndPriceFromCoords = (mouseX: number, mouseY: number, forceLowSnap = false) => {
    let candleIndex = 0;
    let rawPrice = 0;

    const tvHit =
      tvEngineAvailable && tvBridgeRef.current?.isReady()
        ? tvBridgeRef.current.getIndexAndPrice(mouseX, mouseY)
        : null;

    if (tvHit) {
      candleIndex = tvHit.candleIndex;
      rawPrice = tvHit.price;
    } else {
      const rawIndex = Math.round(xScale.invert(mouseX));
      candleIndex = Math.max(0, Math.min(candles.length - 1, rawIndex));
      rawPrice = invertPriceFromY(mouseY, frozenBoundsRef.current);
      const dynPrecision = getPriceFormatForCandles(candles, assetSymbol).precision;
      rawPrice = roundByPrecision(rawPrice, dynPrecision);
    }

    const candle = candles[candleIndex];
    let finalPrice = rawPrice;
    if (candle && (snapToCandleExtreme || forceLowSnap)) {
      if (forceLowSnap) {
        finalPrice = candle.low;
      } else {
        const distHigh = Math.abs(rawPrice - candle.high);
        const distLow = Math.abs(rawPrice - candle.low);
        finalPrice = distHigh <= distLow ? candle.high : candle.low;
      }
    }

    return {
      candleIndex,
      price: finalPrice,
      rawPrice,
      timestamp: candle?.timestamp ?? Date.now()
    };
  };

  const getSvgCoordsFromClient = (clientX: number, clientY: number) => {
    if (svgRef.current) {
      const ctm = svgRef.current.getScreenCTM();
      if (ctm) {
        const pt = svgRef.current.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const svgPt = pt.matrixTransform(ctm.inverse());
        return { mouseX: svgPt.x, mouseY: svgPt.y };
      }
    }
    if (!containerRef.current) return { mouseX: 0, mouseY: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    const scaleX = rect.width > 0 ? width / rect.width : 1;
    const scaleY = rect.height > 0 ? height / rect.height : 1;
    return {
      mouseX: (clientX - rect.left) * scaleX,
      mouseY: (clientY - rect.top) * scaleY
    };
  };

  const getSvgCoords = (e: React.MouseEvent | MouseEvent) => getSvgCoordsFromClient(e.clientX, e.clientY);

  const handleVertexMouseDown = (index: number, e: React.MouseEvent) => {
    if (
      interactionMode === 'PICK_BOTTOM' ||
      repositionVertexIndex !== null ||
      drawingTool !== 'SELECT'
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
    frozenBoundsRef.current = { minPrice, priceRange };
    dragMovedRef.current = false;
    setDraggingVertexIndex(index);
    setDragMoved(false);
  };

  const handleVertexTouchStart = (index: number, e: React.TouchEvent) => {
    if (
      e.touches.length !== 1 ||
      interactionMode === 'PICK_BOTTOM' ||
      repositionVertexIndex !== null ||
      drawingTool !== 'SELECT'
    ) {
      return;
    }
    e.stopPropagation();
    const t = e.touches[0];
    dragStartPosRef.current = { x: t.clientX, y: t.clientY };
    frozenBoundsRef.current = { minPrice, priceRange };
    dragMovedRef.current = false;
    setDraggingVertexIndex(index);
    setDragMoved(false);
  };

  const handleBottomMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (interactionMode === 'PICK_BOTTOM' || onUpdateAbsoluteBottom) {
      dragStartPosRef.current = { x: e.clientX, y: e.clientY };
      frozenBoundsRef.current = { minPrice, priceRange };
      dragMovedRef.current = false;
      setDraggingBottom(true);
      setDragMoved(false);
    }
  };

  const handleBottomTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (interactionMode === 'PICK_BOTTOM' || onUpdateAbsoluteBottom) {
      e.stopPropagation();
      const t = e.touches[0];
      dragStartPosRef.current = { x: t.clientX, y: t.clientY };
      frozenBoundsRef.current = { minPrice, priceRange };
      dragMovedRef.current = false;
      setDraggingBottom(true);
      setDragMoved(false);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (tvEngineAvailable) return;
    if (candles.length < 16) return;
    const { mouseX } = getSvgCoords(e);
    const usableWidth = Math.max(1, width - padding.left - padding.right);
    const anchorRatio = Math.max(0, Math.min(1, (mouseX - padding.left) / usableWidth));
    const zoomIn = e.deltaY < 0;
    const minVisibleBars = Math.min(candles.length - 1, 14);
    const factor = zoomIn ? 0.84 : 1.18;
    const targetSpan = Math.max(minVisibleBars, Math.min(maxPlotIndex, Math.round(visSpan * factor)));
    if (targetSpan === visSpan) return;

    const anchorIdx = visStart + anchorRatio * visSpan;
    let nextStart = Math.round(anchorIdx - anchorRatio * targetSpan);
    nextStart = Math.max(0, Math.min(maxPlotIndex - targetSpan, nextStart));
    const nextEnd = nextStart + targetSpan;
    if (nextStart === 0 && nextEnd >= maxPlotIndex) {
      setViewRange(null);
    } else {
      setViewRange({ start: nextStart, end: nextEnd });
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (tvEngineAvailable) return;
    if (
      drawingTool !== 'SELECT' ||
      interactionMode !== 'EDIT' ||
      draggingVertexIndex !== null ||
      draggingBottom ||
      draggingTmvEdge ||
      candles.length < 8
    ) {
      return;
    }
    if (e.button !== 0 && e.button !== 1) return;
    if (viewRange === null && !e.shiftKey) return;
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
    dragMovedRef.current = false;
    panStartRef.current = { clientX: e.clientX, startIdx: visStart, endIdx: visEnd };
    setIsPanning(true);
  };

  const handleCanvasTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && containerRef.current) {
      const t = e.touches[0];
      const isAimingMode =
        drawingTool !== 'SELECT' ||
        interactionMode === 'DRAW_SCRATCH' ||
        interactionMode === 'ADD_VERTEX' ||
        interactionMode === 'PICK_BOTTOM' ||
        repositionVertexIndex !== null;
      if (isAimingMode) {
        const { mouseX, mouseY } = getSvgCoordsFromClient(t.clientX, t.clientY);
        setMousePos({ x: mouseX, y: mouseY });
      }
    }
    if (tvEngineAvailable || e.touches.length !== 1) return;
    if (
      drawingTool !== 'SELECT' ||
      interactionMode !== 'EDIT' ||
      repositionVertexIndex !== null ||
      draggingVertexIndex !== null ||
      draggingBottom ||
      draggingTmvEdge ||
      candles.length < 8 ||
      viewRange === null
    ) {
      return;
    }
    const t = e.touches[0];
    dragStartPosRef.current = { x: t.clientX, y: t.clientY };
    dragMovedRef.current = false;
    panStartRef.current = { clientX: t.clientX, startIdx: visStart, endIdx: visEnd };
    setIsPanning(true);
  };

  const handleCanvasTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const isAimingMode =
      drawingTool !== 'SELECT' ||
      interactionMode === 'DRAW_SCRATCH' ||
      interactionMode === 'ADD_VERTEX' ||
      interactionMode === 'PICK_BOTTOM' ||
      repositionVertexIndex !== null;
    if (
      isAimingMode &&
      draggingVertexIndex === null &&
      draggingDrawingPoint === null &&
      !draggingBottom &&
      !isPanning
    ) {
      const t = e.touches[0];
      const { mouseX, mouseY } = getSvgCoordsFromClient(t.clientX, t.clientY);
      setMousePos({ x: mouseX, y: mouseY });
    }
  };

  const handlePointerClientMove = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const { mouseX, mouseY } = getSvgCoordsFromClient(clientX, clientY);
    setMousePos({ x: mouseX, y: mouseY });

    if (isPanning && panStartRef.current) {
      const dxPx = clientX - panStartRef.current.clientX;
      if (Math.abs(dxPx) >= 4) {
        dragMovedRef.current = true;
        setDragMoved(true);
        const usableWidth = Math.max(1, width - padding.left - padding.right);
        const span = panStartRef.current.endIdx - panStartRef.current.startIdx;
        const barShift = Math.round((-dxPx / usableWidth) * span);
        const nextStart = Math.max(0, Math.min(maxPlotIndex - span, panStartRef.current.startIdx + barShift));
        const nextEnd = nextStart + span;
        setViewRange({ start: nextStart, end: nextEnd });
      }
      return;
    }

    if (draggingTmvEdge) {
      const endX = width - padding.right;
      const plotW = Math.max(1, endX - padding.left);
      const clampedX = Math.max(padding.left, Math.min(endX - 72, mouseX));
      const ratio = Math.max(0.12, Math.min(1, (endX - clampedX) / plotW));
      setTmvCustomRatio(ratio);
      return;
    }

    const dist = dragStartPosRef.current
      ? Math.hypot(clientX - dragStartPosRef.current.x, clientY - dragStartPosRef.current.y)
      : 0;

    if (draggingBottom && onUpdateAbsoluteBottom) {
      if (dist < 4 && !dragMovedRef.current) return;
      dragMovedRef.current = true;
      setDragMoved(true);
      const { candleIndex, price, timestamp } = getIndexAndPriceFromCoords(mouseX, mouseY, true);
      onUpdateAbsoluteBottom({
        label: '0 (کف مطلق)',
        candleIndex,
        price,
        timestamp,
        isConfirmed: true
      });
      return;
    }

    if (draggingDrawingPoint && !lockDrawings) {
      if (dist < 3 && !dragMovedRef.current) return;
      dragMovedRef.current = true;
      setDragMoved(true);
      const hit = getIndexAndPriceFromCoords(mouseX, mouseY, false);
      const nextPrice = snapToCandleExtreme ? hit.price : hit.rawPrice;
      setDrawings(prev =>
        prev.map(d => {
          if (d.id !== draggingDrawingPoint.drawingId) return d;
          return {
            ...d,
            points: d.points.map((pt, idx) =>
              idx === draggingDrawingPoint.pointIndex
                ? {
                    candleIndex: hit.candleIndex,
                    price: nextPrice,
                    timestamp: hit.timestamp
                  }
                : pt
            )
          };
        })
      );
      return;
    }

    if (draggingVertexIndex === null || activeScenario.isLocked) return;
    if (dist < 4 && !dragMovedRef.current) return;
    dragMovedRef.current = true;
    setDragMoved(true);

    const { candleIndex, price, timestamp } = getIndexAndPriceFromCoords(mouseX, mouseY);
    const guarded = ruleGuardEnabled
      ? guardManualVertexEdit(
          activeScenario.patternType,
          activeScenario.vertices,
          draggingVertexIndex,
          candleIndex,
          price,
          activeScenario.direction,
          candles
        )
      : { candleIndex, price, timestamp, clampedByRules: [] };

    const updated = activeScenario.vertices.map((v, i) =>
      i === draggingVertexIndex
        ? {
            ...v,
            candleIndex: guarded.candleIndex,
            price: guarded.price,
            timestamp: guarded.timestamp
          }
        : v
    );
    onUpdateVertices(updated);
    evaluateManualWave3Alert(updated);
  };

  const handleMouseMove = (e: React.MouseEvent | MouseEvent) => {
    handlePointerClientMove(e.clientX, e.clientY);
  };

  const handleMouseUp = () => {
    const wasVertexClick = draggingVertexIndex !== null && !dragMovedRef.current;
    const wasDrawingClick = draggingDrawingPoint !== null && !dragMovedRef.current;
    if (wasVertexClick && draggingVertexIndex !== null) {
      setSelectedVertexIndex(prev => (prev === draggingVertexIndex ? null : draggingVertexIndex));
      setCustomLabelInput(activeScenario.vertices[draggingVertexIndex]?.label || '');
    }
    if (wasDrawingClick && draggingDrawingPoint !== null) {
      setSelectedDrawingId(draggingDrawingPoint.drawingId);
    }
    setDraggingVertexIndex(null);
    setDraggingDrawingPoint(null);
    setDraggingBottom(false);
    setDraggingTmvEdge(false);
    setIsPanning(false);
    panStartRef.current = null;
    dragStartPosRef.current = null;
    frozenBoundsRef.current = null;
    // Ensure dragMovedRef never lingers into the next unrelated click if vertex <g> stopped propagation
    if (dragMovedRef.current) {
      window.setTimeout(() => {
        dragMovedRef.current = false;
        setDragMoved(false);
      }, 0);
    }
  };

  const mouseMoveRef = useRef(handlePointerClientMove);
  const mouseUpRef = useRef(handleMouseUp);
  mouseMoveRef.current = handlePointerClientMove;
  mouseUpRef.current = handleMouseUp;

  useEffect(() => {
    if (
      draggingVertexIndex === null &&
      draggingDrawingPoint === null &&
      !draggingBottom &&
      !draggingTmvEdge &&
      !isPanning
    ) {
      return;
    }
    const onWinMove = (ev: MouseEvent) => mouseMoveRef.current(ev.clientX, ev.clientY);
    const onWinTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length === 1) {
        ev.preventDefault();
        mouseMoveRef.current(ev.touches[0].clientX, ev.touches[0].clientY);
      }
    };
    const onWinUp = () => mouseUpRef.current();
    window.addEventListener('mousemove', onWinMove);
    window.addEventListener('mouseup', onWinUp);
    window.addEventListener('touchmove', onWinTouchMove, { passive: false });
    window.addEventListener('touchend', onWinUp);
    window.addEventListener('touchcancel', onWinUp);
    return () => {
      window.removeEventListener('mousemove', onWinMove);
      window.removeEventListener('mouseup', onWinUp);
      window.removeEventListener('touchmove', onWinTouchMove);
      window.removeEventListener('touchend', onWinUp);
      window.removeEventListener('touchcancel', onWinUp);
    };
  }, [draggingVertexIndex, draggingDrawingPoint, draggingBottom, draggingTmvEdge, isPanning]);

  const handleSvgClick = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    setShowPatternMenu(false);
    if (dragMovedRef.current || dragMoved) {
      dragMovedRef.current = false;
      setDragMoved(false);
      return;
    }

    const { mouseX, mouseY } = getSvgCoords(e);

    if (
      mouseX < padding.left ||
      mouseX > width - padding.right ||
      mouseY < padding.top ||
      mouseY > height - bottomReserved
    ) {
      setSelectedVertexIndex(null);
      setSelectedDrawingId(null);
      return;
    }

    if (drawingTool !== 'SELECT') {
      if (lockDrawings) return;
      const ptInfo = getIndexAndPriceFromCoords(mouseX, mouseY, false);
      const dp: DrawingPoint = {
        candleIndex: ptInfo.candleIndex,
        price: snapToCandleExtreme ? ptInfo.price : ptInfo.rawPrice,
        timestamp: ptInfo.timestamp
      };

      const defaultToolColor = (kind: Exclude<DrawingToolKind, 'SELECT'>): string => {
        const patternMeta = getPatternToolMeta(kind);
        if (patternMeta) return patternMeta.defaultColor;
        if (kind === 'HLINE') return '#f59e0b';
        if (kind === 'VLINE') return '#a855f7';
        if (kind === 'FIB_RETRACE' || kind === 'FIB_EXTENSION') return '#eab308';
        if (kind === 'LONG_POSITION' || kind === 'MEASURE') return '#10b981';
        if (kind === 'SHORT_POSITION') return '#f43f5e';
        if (kind === 'CHANNEL' || kind === 'PITCHFORK') return '#c084fc';
        return drawColor || '#38bdf8';
      };

      const commitDrawing = (kind: Exclude<DrawingToolKind, 'SELECT'>, pts: DrawingPoint[], label?: string) => {
        const newDrawing: ChartDrawing = {
          id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind,
          points: pts,
          color: defaultToolColor(kind),
          label,
          visible: true
        };
        setDrawings(prev => [...prev, newDrawing]);
        setRedoStack([]);
        setPendingDrawPoints([]);
        if (kind === 'TEXT') {
          setEditingNoteDraft({ id: newDrawing.id, text: label || 'یادداشت' });
        }
        if (!stayInDrawMode) {
          setDrawingTool('SELECT');
          setSelectedDrawingId(newDrawing.id);
        }
      };

      if (isPatternDrawingTool(drawingTool)) {
        const meta = getPatternToolMeta(drawingTool)!;
        const nextPts = [...pendingDrawPoints, dp];
        if (nextPts.length < meta.pointCount) {
          setPendingDrawPoints(nextPts);
        } else {
          commitDrawing(drawingTool, nextPts);
        }
        return;
      }

      if (drawingTool === 'HLINE' || drawingTool === 'VLINE' || drawingTool === 'TEXT') {
        commitDrawing(
          drawingTool,
          [dp],
          drawingTool === 'TEXT' ? `یادداشت ${formatScalePrice(dp.price, scaleMode, percentBaseline)}` : undefined
        );
        return;
      }

      if (drawingTool === 'PITCHFORK' || drawingTool === 'FIB_EXTENSION') {
        const nextPts = [...pendingDrawPoints, dp];
        if (nextPts.length < 3) {
          setPendingDrawPoints(nextPts);
        } else {
          commitDrawing(drawingTool, nextPts);
        }
        return;
      }

      if (drawingTool === 'BRUSH') {
        const nextPts = [...pendingDrawPoints, dp];
        setPendingDrawPoints(nextPts);
        return;
      }

      if (pendingDrawPoints.length === 0) {
        setPendingDrawPoints([dp]);
      } else {
        commitDrawing(drawingTool, [pendingDrawPoints[0], dp]);
      }
      return;
    }

    setSelectedDrawingId(null);

    if (interactionMode === 'PICK_BOTTOM' && onUpdateAbsoluteBottom) {
      const { candleIndex, price, timestamp } = getIndexAndPriceFromCoords(mouseX, mouseY, true);
      onUpdateAbsoluteBottom({
        label: '0 (کف مطلق)',
        candleIndex,
        price,
        timestamp,
        isConfirmed: true
      });
      return;
    }

    if (activeScenario.isLocked) {
      setSelectedVertexIndex(null);
      setRepositionVertexIndex(null);
      return;
    }

    // Single-vertex chart reposition mode ("جاگذاری نقطه با کلیک روی چارت")
    if (repositionVertexIndex !== null && repositionVertexIndex >= 0 && repositionVertexIndex < activeScenario.vertices.length) {
      const { candleIndex, price, timestamp } = getIndexAndPriceFromCoords(mouseX, mouseY);
      const others = activeScenario.vertices.filter((_, idx) => idx !== repositionVertexIndex);
      const safeIdx = resolveFreeCandleIndex(candleIndex, others, candles.length);
      const targetCandle = candles[safeIdx];
      const nextVerts = activeScenario.vertices
        .map((v, idx) =>
          idx === repositionVertexIndex
            ? {
                ...v,
                candleIndex: safeIdx,
                price,
                timestamp: targetCandle?.timestamp ?? timestamp
              }
            : v
        )
        .sort((a, b) => a.candleIndex - b.candleIndex);
      const newIdx = nextVerts.findIndex(v => v.candleIndex === safeIdx);
      onUpdateVertices(nextVerts);
      setRepositionVertexIndex(null);
      setSelectedVertexIndex(newIdx >= 0 ? newIdx : null);
      return;
    }

    if (interactionMode === 'ADD_VERTEX' || interactionMode === 'DRAW_SCRATCH') {
      const { candleIndex, price, timestamp } = getIndexAndPriceFromCoords(mouseX, mouseY);
      const current = [...activeScenario.vertices];
      const safeCandleIndex = resolveFreeCandleIndex(candleIndex, current, candles.length);
      const safeCandle = candles[safeCandleIndex];
      const resolvedTimestamp = safeCandle?.timestamp ?? timestamp;

      const activeTpl =
        SCRATCH_SCENARIO_TEMPLATES.find(t => t.id === scratchTemplateId) ||
        SCRATCH_SCENARIO_TEMPLATES[0];

      const nextLabel =
        interactionMode === 'DRAW_SCRATCH'
          ? activeTpl.labels[current.length] || `W${current.length}`
          : getNextVertexLabel(activeScenario.patternType, current, parentRole);

      const rawVertex: WaveVertex = {
        label: nextLabel,
        candleIndex: safeCandleIndex,
        price,
        timestamp: resolvedTimestamp,
        isConfirmed: true
      };

      // Auto-infer direction when placing point #2 during scratch draw unless user flipped it manually
      if (
        interactionMode === 'DRAW_SCRATCH' &&
        current.length === 1 &&
        !scratchManualDirectionRef.current &&
        onDirectionChange
      ) {
        const inferredDir: WaveDirection = price >= current[0].price ? 'BULLISH' : 'BEARISH';
        if (inferredDir !== activeScenario.direction) {
          onDirectionChange(inferredDir);
        }
      }

      const tentative = [...current, rawVertex].sort((a, b) => a.candleIndex - b.candleIndex);
      const insertedIdx = tentative.indexOf(rawVertex);
      const guarded =
        ruleGuardEnabled && insertedIdx >= 0
          ? guardManualVertexEdit(
              activeScenario.patternType,
              tentative,
              insertedIdx,
              rawVertex.candleIndex,
              rawVertex.price,
              activeScenario.direction,
              candles
            )
          : null;

      let nextList = tentative.map((v, idx) =>
        guarded && idx === insertedIdx
          ? { ...v, candleIndex: guarded.candleIndex, price: guarded.price, timestamp: guarded.timestamp }
          : v
      );

      if (interactionMode === 'DRAW_SCRATCH') {
        nextList = relabelVerticesChronologically(nextList, activeTpl.labels);
      }

      onUpdateVertices(nextList);
      evaluateManualWave3Alert(nextList);

      if (interactionMode === 'ADD_VERTEX' && insertedIdx >= 0) {
        setSelectedVertexIndex(insertedIdx);
        setCustomLabelInput(nextList[insertedIdx]?.label || nextLabel);
      }

      if (
        interactionMode === 'DRAW_SCRATCH' &&
        activeTpl.targetCount !== null &&
        nextList.length >= activeTpl.targetCount
      ) {
        const effectiveDir: WaveDirection =
          !scratchManualDirectionRef.current && nextList.length >= 2
            ? nextList[1].price >= nextList[0].price
              ? 'BULLISH'
              : 'BEARISH'
            : activeScenario.direction;
        const summary = RulesEngine.validateStructure(
          activeScenario.patternType,
          nextList,
          effectiveDir,
          parentRole,
          parentWaveLabel,
          candles
        );
        onValidateActiveScenario?.(activeScenario.id, summary);
        onChangeInteractionMode?.('EDIT');
      }
      return;
    }

    setSelectedVertexIndex(null);
  };

  const handleRenameVertex = (idx: number, newLabel: string) => {
    if (!newLabel.trim() || activeScenario.isLocked) return;
    const updated = activeScenario.vertices.map((v, i) => (i === idx ? { ...v, label: newLabel.trim() } : v));
    onUpdateVertices(updated);
    setCustomLabelInput(newLabel.trim());
  };

  const handleDeleteVertex = (idx: number) => {
    if (activeScenario.isLocked || activeScenario.vertices.length === 0) return;
    const updated = activeScenario.vertices.filter((_, i) => i !== idx);
    onUpdateVertices(updated);
    setSelectedVertexIndex(null);
  };

  const handleFitContent = () => {
    setViewRange(null);
    setFibHorizonMaxIdx(null);
    setPriceZoom(1);
    setAutoScale(true);
    if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
      tvBridgeRef.current.fitContent();
      tvBridgeRef.current.resetAutoScale();
    }
    setTvSyncTick(t => t + 1);
  };

  const focusFibTimeHorizon = useCallback(
    (targetCandleIndex?: number) => {
      if (!fibTimeZoneReport || candles.length < 3) return;
      const defaultZone =
        fibTimeZoneReport.zones[Math.min(3, fibTimeZoneReport.zones.length - 1)] ||
        fibTimeZoneReport.zones[0];
      const targetIdx = targetCandleIndex ?? defaultZone?.targetCandleIndex ?? candles.length - 1 + 18;
      const anchorIdx = fibTimeZoneReport.anchorCandleIndex;
      const minLeft = Math.max(0, Math.min(anchorIdx - Math.max(4, Math.round(fibTimeZoneReport.baseCycleBars * 0.5)), targetIdx - 42));
      const maxRight = Math.max(candles.length - 1 + 6, targetIdx + 6);

      if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
        const bridge = tvBridgeRef.current;
        const curr = bridge.getVisibleLogicalRange();
        const prefersReduced =
          typeof window !== 'undefined' &&
          window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced || !curr) {
          bridge.setVisibleLogicalRange(minLeft - 0.5, maxRight);
        } else {
          viewportTweenRef.current?.kill();
          const proxy = { from: curr.from, to: curr.to };
          viewportTweenRef.current = gsap.to(proxy, {
            from: minLeft - 0.5,
            to: maxRight,
            duration: 0.65,
            ease: 'power3.out',
            onUpdate: () => {
              if (!tvBridgeRef.current?.isReady()) return;
              tvBridgeRef.current.setVisibleLogicalRange(proxy.from, proxy.to);
            }
          });
        }
      } else {
        setFibHorizonMaxIdx(targetIdx);
        setViewRange({
          start: Math.max(0, Math.min(candles.length - 2, minLeft)),
          end: Math.max(1, candles.length - 1)
        });
      }
    },
    [fibTimeZoneReport, candles.length, tvEngineAvailable]
  );

  const handleToggleFullscreen = () => {
    const el = rootWrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleDownloadScreenshot = async () => {
    try {
      const baseCanvas = tvEngineAvailable ? tvBridgeRef.current?.takeScreenshot() : null;
      const outW = baseCanvas?.width || width;
      const outH = baseCanvas?.height || height;
      const composite = document.createElement('canvas');
      composite.width = outW;
      composite.height = outH;
      const ctx = composite.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = chartTheme.priceAction.backgroundColor || '#080d1a';
      ctx.fillRect(0, 0, outW, outH);
      if (baseCanvas) {
        ctx.drawImage(baseCanvas, 0, 0, outW, outH);
      }
      if (svgRef.current) {
        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(svgRef.current);
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        await new Promise<void>(resolve => {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, 0, outW, outH);
            URL.revokeObjectURL(url);
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve();
          };
          img.src = url;
        });
      }
      const link = document.createElement('a');
      link.download = `${assetSymbol}_${timeframe}_tradingview.png`;
      link.href = composite.toDataURL('image/png');
      link.click();
    } catch {
      // Ignore canvas export errors in restricted environments
    }
  };

  const finishBrushStroke = () => {
    if (drawingTool === 'BRUSH' && pendingDrawPoints.length >= 2) {
      const stroke: ChartDrawing = {
        id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'BRUSH',
        points: pendingDrawPoints,
        color: drawColor,
        visible: true
      };
      setDrawings(prev => [...prev, stroke]);
      setRedoStack([]);
    }
    setPendingDrawPoints([]);
    if (!stayInDrawMode) {
      setDrawingTool('SELECT');
    }
  };

  const degreeInfo = DEGREE_CONFIGS[activeScenario.degree];
  const scenarioColor =
    chartTheme.elliottWaves.colorMode === 'CUSTOM'
      ? chartTheme.elliottWaves.motiveColor
      : activeScenario.color || degreeInfo.color;

  const activeHoveredScenario = useMemo(() => {
    if (!hoveredScenario || hoveredScenario.timeframe !== timeframe || hoveredScenario.vertices.length < 2) {
      return null;
    }
    return hoveredScenario;
  }, [hoveredScenario, timeframe]);

  const hoveredTraceData = useMemo(() => {
    if (!activeHoveredScenario || candles.length === 0) return null;
    const maxIdx = candles.length - 1;
    const pts = activeHoveredScenario.vertices.map(v => {
      const clampedIdx = Math.max(0, Math.min(maxIdx, v.candleIndex));
      return {
        x: getX(clampedIdx),
        y: getY(v.price),
        label: v.label,
        price: v.price
      };
    });
    if (pts.length < 2) return null;

    let totalLength = 0;
    const segments: { x1: number; y1: number; x2: number; y2: number; length: number; cumStart: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      segments.push({
        x1: pts[i].x,
        y1: pts[i].y,
        x2: pts[i + 1].x,
        y2: pts[i + 1].y,
        length: len,
        cumStart: totalLength
      });
      totalLength += len;
    }

    const pathD = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
    const color = activeHoveredScenario.color || DEGREE_CONFIGS[activeHoveredScenario.degree].color || '#38bdf8';

    return {
      scenario: activeHoveredScenario,
      color,
      pts,
      segments,
      pathD,
      totalLength: Math.max(1, Math.ceil(totalLength))
    };
  }, [activeHoveredScenario, candles.length, width, height, minPrice, priceRange, sMin, sRange, scaleMode, percentBaseline, visStart, visEnd, showVolume, showRSI, tvEngineAvailable, tvSyncTick]);

  // Scale-adaptive & Timeframe-Synchronized PRZ Horizontal Bounding Box coordinates
  const renderedPrzBoxes = useMemo(() => {
    if (!effectiveShowPRZ || !projectionReport || projectionReport.przZones.length === 0 || candles.length === 0) {
      return [];
    }
    const plotTop = padding.top;
    const plotBottom = height - bottomReserved;
    const endX = width - padding.right;
    const usableW = Math.max(1, endX - padding.left);
    const maxIdx = Math.max(1, candles.length - 1);
    const xAt = (idx: number) => getX(idx);
    const yAt = (price: number) => getY(price);

    // Calibrate minimum horizontal projection horizon by active timeframe
    const tfMinShareMap: Record<string, number> = {
      '1M': 0.24,
      '1W': 0.28,
      '1D': 0.34,
      '4H': 0.4,
      '1H': 0.46,
      '15M': 0.52
    };
    const tfMinShare = tfMinShareMap[timeframe] ?? 0.34;
    const minTfBandW = Math.min(usableW, Math.max(minPrzWidth, usableW * tfMinShare));

    const verts = activeScenario.vertices;
    const prevV = verts.length >= 2 ? verts[verts.length - 2] : verts[0];
    const lastV = verts[verts.length - 1];
    const lastWaveStartIdx = prevV ? Math.min(prevV.candleIndex, lastV?.candleIndex ?? prevV.candleIndex) : 0;
    const lastWaveEndIdx = Math.max(maxIdx, lastV?.candleIndex ?? maxIdx);

    return projectionReport.przZones
      .map(prz => {
        const hi = Math.max(prz.lowPrice, prz.highPrice);
        const lo = Math.min(prz.lowPrice, prz.highPrice);
        const rawYTop = yAt(hi);
        const rawYBot = yAt(lo);
        if (rawYBot < plotTop || rawYTop > plotBottom) return null;

        const yTop = Math.max(plotTop, Math.min(plotBottom - 16, rawYTop));
        const yBot = Math.min(plotBottom, Math.max(yTop + 16, rawYBot));
        const bandH = Math.max(16, yBot - yTop);
        const yMid = Math.max(yTop + 2, Math.min(yBot - 2, yAt(prz.midPrice)));

        const sIdx = prz.isPrimary ? lastWaveStartIdx : (prz.startCandleIndex ?? prz.anchorCandleIndex ?? lastWaveStartIdx);
        const eIdx = prz.isPrimary ? lastWaveEndIdx : (prz.endCandleIndex ?? lastWaveEndIdx);
        const clampedSIdx = Math.max(0, Math.min(maxIdx, sIdx));
        const clampedEIdx = Math.max(clampedSIdx + 1, Math.min(maxIdx, eIdx));

        const rawX1 = xAt(clampedSIdx);
        const rawX2 = xAt(clampedEIdx);
        const xEnd = Math.min(endX, Math.max(padding.left + minTfBandW, Math.max(rawX1, rawX2)));
        const maxAllowedXStart = Math.max(padding.left, xEnd - minTfBandW);
        const xStart = Math.max(padding.left, Math.min(maxAllowedXStart, Math.min(rawX1, rawX2)));
        const bandW = Math.max(minBandWidth, xEnd - xStart);

        const anchorVertX = lastV ? Math.max(padding.left, Math.min(endX, xAt(lastV.candleIndex))) : xStart;
        const anchorVertY = lastV ? Math.max(plotTop, Math.min(plotBottom, yAt(lastV.price))) : yMid;
        const candleSpan = Math.max(1, Math.round(clampedEIdx - clampedSIdx));
        const currentClose = candles[candles.length - 1]?.close ?? 0;
        const distPct = currentClose > 0 ? (((prz.midPrice - currentClose) / currentClose) * 100).toFixed(1) : '0.0';
        const signedDist = Number(distPct) > 0 ? `+${distPct}%` : `${distPct}%`;

        return {
          prz,
          hiPrice: hi,
          loPrice: lo,
          yTop,
          yBot,
          yMid,
          bandH,
          xStart,
          xEnd,
          bandW,
          anchorVertX,
          anchorVertY,
          candleSpan,
          signedDist
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [
    effectiveShowPRZ,
    projectionReport,
    activeScenario.vertices,
    candles,
    timeframe,
    width,
    height,
    padding.left,
    padding.right,
    padding.top,
    bottomReserved,
    minPrice,
    priceRange,
    sMin,
    sRange,
    scaleMode,
    percentBaseline,
    visStart,
    visEnd,
    priceZoom,
    tvEngineAvailable,
    tvSyncTick,
    invertScale
  ]);

  // Scale-adaptive TMV Horizontal Bounding Box coordinates (mirrors PRZ horizontal geometry)
  const renderedTmvBoxes = useMemo(() => {
    if (!effectiveShowTMV || !projectionReport || projectionReport.tmvZones.length === 0 || candles.length === 0) {
      return [];
    }
    const plotTop = padding.top;
    const plotBottom = height - bottomReserved;
    const endX = width - padding.right;
    const usableW = Math.max(80, endX - padding.left);
    const usableH = Math.max(1, plotBottom - plotTop);
    const maxIdx = Math.max(1, candles.length - 1);
    const xAt = (idx: number) => getX(idx);
    const yAt = (price: number) => getY(price);

    return projectionReport.tmvZones.map(tmv => {
      // Responsive horizontal width synchronized with Analysis Window / Mode / Custom Drag
      const xEnd = endX;
      let xStart = padding.left;
      const minHorizW = Math.min(usableW, minCorridorWidth);

      if (tmvCustomRatio !== null) {
        const customW = Math.max(minHorizW, Math.min(usableW, usableW * tmvCustomRatio));
        xStart = Math.max(padding.left, xEnd - customW);
      } else if (tmvSpanMode === 'FULL') {
        xStart = padding.left;
      } else if (tmvSpanMode === 'COMPACT') {
        const anchorX = xAt(Math.max(0, Math.min(maxIdx, tmv.anchorCandleIndex ?? tmv.startCandleIndex)));
        const compactW = Math.max(minHorizW, Math.min(usableW * 0.36, Math.max(minHorizW, xEnd - anchorX + 36)));
        xStart = Math.max(padding.left, xEnd - compactW);
      } else {
        const analysisRawX1 = xAt(Math.max(0, Math.min(maxIdx, tmv.startCandleIndex)));
        const minAnalysisW = Math.max(minHorizW, usableW * 0.32);
        const maxAnalysisW = usableW * 0.74;
        const desiredW = Math.max(minAnalysisW, Math.min(maxAnalysisW, xEnd - analysisRawX1));
        xStart = Math.max(padding.left, xEnd - desiredW);
      }
      const bandW = Math.max(minHorizW, xEnd - xStart);

      const hi = Math.max(tmv.lowPrice, tmv.highPrice);
      const lo = Math.min(tmv.lowPrice, tmv.highPrice);
      const rawYTop = yAt(hi);
      const rawYBot = yAt(lo);
      const rawIdealY = yAt(tmv.ideal100Price);
      const showBand = !(rawYBot < plotTop || rawYTop > plotBottom);

      let yTop = Math.max(plotTop, Math.min(plotBottom - 18, rawYTop));
      let yBot = Math.min(plotBottom, Math.max(yTop + 18, rawYBot));

      // Enforce horizontal box proportion (bandW > bandH) centered around Ideal TMV price
      const maxAllowedH = Math.max(26, Math.min(usableH * 0.28, bandW * 0.45));
      if (yBot - yTop > maxAllowedH) {
        const centerY = Math.max(plotTop + maxAllowedH / 2, Math.min(plotBottom - maxAllowedH / 2, rawIdealY));
        yTop = Math.max(plotTop, centerY - maxAllowedH / 2);
        yBot = Math.min(plotBottom, centerY + maxAllowedH / 2);
      }
      const bandH = Math.max(18, yBot - yTop);
      const idealY = Math.max(plotTop + 2, Math.min(plotBottom - 2, rawIdealY));

      return {
        tmv,
        showBand,
        yTop,
        yBot,
        bandH,
        idealY,
        xStart,
        xEnd,
        bandW
      };
    });
  }, [
    effectiveShowTMV,
    projectionReport,
    candles.length,
    width,
    height,
    padding.left,
    padding.right,
    padding.top,
    bottomReserved,
    minPrice,
    priceRange,
    sMin,
    sRange,
    scaleMode,
    percentBaseline,
    visStart,
    visEnd,
    priceZoom,
    tmvSpanMode,
    tmvCustomRatio,
    tvEngineAvailable,
    tvSyncTick,
    invertScale
  ]);

  // Active Wave Leg X-Y-Z 3-Point Projection TMV + PRZ + Overlap / Primary-Target Highlighting
  const activeLegProjectionState = useMemo(() => {
    if (hideZoneControls || activeScenario.vertices.length < 2 || candles.length === 0) {
      return null;
    }
    const targetLegIdx =
      hoveredLeg ??
      effectiveHighlightedLegIndex ??
      validatorHighlightLeg ??
      Math.max(0, activeScenario.vertices.length - 2);

    const legZones = FractalEngine.calculateActiveWaveLegZones(
      activeScenario.vertices,
      targetLegIdx,
      activeScenario.direction,
      activeScenario.patternType
    );

    const primaryPrz = projectionReport?.przZones.find(z => z.isPrimary) || projectionReport?.przZones[0];
    const primaryTmv = projectionReport?.tmvZones.find(z => z.isPrimary) || projectionReport?.tmvZones[0];

    // Prefer leg-specific X-Y-Z projection if valid, or fall back to scenario primary TMV/PRZ
    const tmv100 =
      legZones.tmv100Price ??
      (legZones.xVertex && legZones.yVertex && legZones.zVertex
        ? calculateProjection(legZones.xVertex.price, legZones.yVertex.price, legZones.zVertex.price, 100)
        : primaryTmv?.ideal100Price ?? null);
    const tmv1618 =
      legZones.tmv1618Price ??
      (legZones.xVertex && legZones.yVertex && legZones.zVertex
        ? calculateProjection(legZones.xVertex.price, legZones.yVertex.price, legZones.zVertex.price, 161.8)
        : primaryTmv?.alternate1618Price ?? null);

    const przLow = legZones.przLow ?? primaryPrz?.lowPrice ?? null;
    const przHigh = legZones.przHigh ?? primaryPrz?.highPrice ?? null;
    const przMid = legZones.przMid ?? primaryPrz?.midPrice ?? null;

    let overlapType = legZones.overlapType;
    let overlapLow = legZones.overlapLow;
    let overlapHigh = legZones.overlapHigh;
    let highlightMode = legZones.highlightMode;
    let statusLabelFa = legZones.statusLabelFa;

    if (tmv100 !== null && przLow !== null && przHigh !== null) {
      const denom = Math.max(1e-9, Math.abs(tmv100));
      if (tmv100 >= przLow && tmv100 <= przHigh) {
        overlapType = (przHigh - przLow) / denom <= 0.015 ? 'FULL' : 'PARTIAL';
        overlapLow = przLow;
        overlapHigh = przHigh;
        highlightMode = 'OVERLAP_CONFLUENCE';
        statusLabelFa =
          overlapType === 'FULL'
            ? `تلاقی کامل TMV (${tmv100.toLocaleString()}) و PRZ · اعتبار بالا`
            : `همپوشانی TMV (${tmv100.toLocaleString()}) درون PRZ`;
      } else {
        const dist = tmv100 < przLow ? przLow - tmv100 : tmv100 - przHigh;
        const gPct = Math.round((dist / denom) * 1000) / 10;
        if (gPct <= 10.0) {
          overlapType = 'PARTIAL';
          const pad = Math.max(0.1, denom * 0.008);
          overlapLow = Math.min(tmv100 - pad, przHigh);
          overlapHigh = Math.max(tmv100 + pad, przLow);
          highlightMode = 'OVERLAP_CONFLUENCE';
          statusLabelFa = `همپوشانی جزئی TMV/PRZ (فاصله ${gPct}٪ ≤ ۱۰٪)`;
        } else {
          overlapType = 'NONE';
          overlapLow = null;
          overlapHigh = null;
          highlightMode = 'TMV_PRIMARY_TARGET';
          statusLabelFa = `هدف اصلی قیمت (TMV 100%: ${tmv100.toLocaleString()}) · اولویت بالاتر از PRZ`;
        }
      }
    }

    return {
      ...legZones,
      isExplicitLegFocus: hoveredLeg !== null || effectiveHighlightedLegIndex !== null || validatorHighlightLeg !== null,
      tmv100Price: tmv100,
      tmv1618Price: tmv1618,
      przLow,
      przHigh,
      przMid,
      overlapType,
      overlapLow,
      overlapHigh,
      highlightMode,
      statusLabelFa
    };
  }, [
    hideZoneControls,
    activeScenario.vertices,
    activeScenario.direction,
    activeScenario.patternType,
    candles.length,
    hoveredLeg,
    effectiveHighlightedLegIndex,
    validatorHighlightLeg,
    projectionReport
  ]);

  // Bahari 19-Session Compliant Fractal Expected Path (exact multi-leg targets, ratios & time proportions)
  const expectedPathData = useMemo(() => {
    if (!effectiveShowExpectedPath || activeScenario.vertices.length < 2 || candles.length === 0) {
      return null;
    }
    const plan =
      projectionReport?.expectedPathPlan ||
      BahariExpectedPathEngine.buildExpectedPath(activeScenario, candles, parentRole);
    if (!plan || plan.points.length < 2) return null;

    const plotTop = padding.top;
    const plotBottom = height - bottomReserved;
    const endX = width - padding.right;
    const usableW = Math.max(1, endX - padding.left);
    const maxIdx = Math.max(1, candles.length - 1);
    const xAt = (idx: number) => getX(idx);
    const yAt = (price: number) => Math.max(plotTop + 12, Math.min(plotBottom - 12, getY(price)));

    const lastV = plan.anchorVertex;
    const rawStartX =
      Number.isFinite(lastV.timestamp) && lastV.timestamp > 0
        ? getTimestampX(lastV.timestamp)
        : xAt(Math.max(0, Math.min(maxIdx, lastV.candleIndex)));
    const startX = rawStartX;

    // Scale forecast leg spacing proportionally in real zoomed candle-bar units so zoom in/out never distorts geometry
    const legCount = plan.points.length - 1;
    const liveBarSpacingPx =
      candles.length >= 2
        ? Math.max(1.5, Math.abs(xAt(candles.length - 1) - xAt(candles.length - 2)))
        : usableW / Math.max(20, candles.length);
    const defaultForecastBars = Math.max(8, Math.min(34, legCount * 5 + 4));
    const barScaledSpanX = defaultForecastBars * liveBarSpacingPx;
    const effectiveSpanX = Math.max(24, barScaledSpanX);

    const mappedPts = plan.points.map(pt => ({
      x: startX + pt.relativeTime * effectiveSpanX,
      y: getY(pt.price),
      label: pt.label,
      price: pt.price,
      phaseKind: pt.phaseKind,
      ratioLabel: pt.ratioLabel,
      sessionRef: pt.sessionRef,
      ruleNoteFa: pt.ruleNoteFa
    }));

    // Build full halo path + separate current-pattern vs post-pattern transition paths
    const pathD = mappedPts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const currentSegs: string[] = [];
    const transitionSegs: string[] = [];
    for (let i = 1; i < mappedPts.length; i++) {
      const a = mappedPts[i - 1];
      const b = mappedPts[i];
      const seg = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      if (b.phaseKind === 'POST_PATTERN_TRANSITION') {
        transitionSegs.push(seg);
      } else {
        currentSegs.push(seg);
      }
    }

    const tip = mappedPts[mappedPts.length - 1];
    const prevTip = mappedPts[mappedPts.length - 2];
    const angleRad = Math.atan2(tip.y - prevTip.y, tip.x - prevTip.x);
    const arrowLen = 7.5;
    const arrowLeftX = tip.x - arrowLen * Math.cos(angleRad - Math.PI / 6);
    const arrowLeftY = tip.y - arrowLen * Math.sin(angleRad - Math.PI / 6);
    const arrowRightX = tip.x - arrowLen * Math.cos(angleRad + Math.PI / 6);
    const arrowRightY = tip.y - arrowLen * Math.sin(angleRad + Math.PI / 6);
    const arrowPath = `M ${arrowLeftX.toFixed(1)} ${arrowLeftY.toFixed(1)} L ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${arrowRightX.toFixed(1)} ${arrowRightY.toFixed(1)}`;

    const confidencePct = Math.max(20, Math.min(98, Math.round(activeScenario.confidenceScore || 65)));
    const coreOpacity = Math.round((0.28 + (confidencePct / 100) * 0.68) * chartTheme.analyticalLayers.layerOpacity * 100) / 100;
    const haloOpacity = Math.round((0.08 + (confidencePct / 100) * 0.28) * chartTheme.analyticalLayers.layerOpacity * 100) / 100;
    const nextDir = plan.nextDirection;
    const strokeColor =
      nextDir === 'BULLISH'
        ? chartTheme.analyticalLayers.expectedPathBullColor
        : chartTheme.analyticalLayers.expectedPathBearColor;

    const seqLabels = mappedPts.slice(1).map(p => p.label);
    const seqBadgeShort =
      seqLabels.length >= 2
        ? `${seqLabels[0]}←${seqLabels[seqLabels.length - 1]}`
        : seqLabels[0] || '';

    return {
      pathD,
      currentPatternPathD: currentSegs.join(' '),
      postTransitionPathD: transitionSegs.join(' '),
      points: mappedPts,
      arrowPath,
      tip,
      destPrice: plan.finalTargetPrice,
      primaryTargetPrice: plan.primaryTargetPrice,
      confidencePct,
      coreOpacity,
      haloOpacity,
      strokeColor,
      cadenceLabelFa: plan.cadenceLabelFa,
      summaryFa: plan.summaryFa,
      seqBadgeShort,
      nextDir,
      complianceOk: plan.compliance.allRulesPassed
    };
  }, [
    effectiveShowExpectedPath,
    hideZoneControls,
    activeScenario,
    projectionReport,
    parentRole,
    candles.length,
    width,
    height,
    padding.left,
    padding.right,
    padding.top,
    bottomReserved,
    minPrice,
    priceRange,
    sMin,
    sRange,
    scaleMode,
    percentBaseline,
    visStart,
    visEnd,
    priceZoom,
    tvEngineAvailable,
    tvSyncTick,
    invertScale
  ]);

  const gridLines = useMemo(() => {
    const lines = [];
    for (let i = 0; i <= gridSteps; i++) {
      const scaledVal = sMin + (sRange / gridSteps) * i;
      const p = inverseTransformPrice(scaledVal, scaleMode, percentBaseline);
      const y = getY(p);
      lines.push({ price: p, label: formatScalePrice(p, scaleMode, percentBaseline), y });
    }
    return lines;
  }, [sMin, sRange, scaleMode, percentBaseline, gridSteps, getY]);

  const lastCandle = displayCandles[displayCandles.length - 1];
  const lastPrice = lastCandle?.close || 0;
  const lastPriceY = getY(lastPrice);

  // Parent window highlight indices (for Step 3 lower-TF drill-down)
  const parentWindowBounds = useMemo(() => {
    if (!parentWindowHighlight || candles.length === 0) return null;
    let startIdx = candles.findIndex(c => c.timestamp >= parentWindowHighlight.startTs);
    if (startIdx === -1) startIdx = 0;
    let endIdx = candles.length - 1;
    for (let i = candles.length - 1; i >= 0; i--) {
      if (candles[i].timestamp <= parentWindowHighlight.endTs) {
        endIdx = i;
        break;
      }
    }
    return { startIdx, endIdx: Math.max(startIdx, endIdx) };
  }, [parentWindowHighlight, candles]);

  // Three Market Trends Classifier (Session 2.1: Impulse / Correction / Side)
  const marketTrend = useMemo(() => {
    return RulesEngine.classifyMarketTrend(candles, activeScenario.vertices);
  }, [candles, activeScenario.vertices]);

  // Floating measurement HUD info
  const hudInfo = useMemo(() => {
    const v = activeScenario.vertices;
    if (v.length < 3) return null;
    const p0 = v[0]?.price ?? 0;
    const p1 = v[1]?.price ?? 0;
    const p2 = v[2]?.price ?? 0;
    const p3 = v[3]?.price ?? 0;
    const p4 = v[4]?.price ?? 0;
    const len1 = Math.abs(p1 - p0);
    const retrace2 = Math.abs(p1 - p2);
    const r2Pct = len1 > 0 ? ((retrace2 / len1) * 100).toFixed(1) : '0';
    const len3 = Math.abs(p3 - p2);
    const w3Ratio = len1 > 0 ? (len3 / len1).toFixed(2) : '0';
    const isBull = activeScenario.direction === 'BULLISH';
    const hasOverlap = v.length >= 5 && (isBull ? p4 <= p1 : p4 >= p1);

    return { retrace2Pct: r2Pct, w3Ratio, hasOverlap };
  }, [activeScenario]);

  const selectedVertex = selectedVertexIndex !== null ? activeScenario.vertices[selectedVertexIndex] : null;

  const computeClampedPopoverPosition = useCallback(
    (anchorX: number, anchorY: number, popoverEl: HTMLElement | null) => {
      const containerEl = containerRef.current;
      if (!containerEl) return null;
      const cRect = containerEl.getBoundingClientRect();
      if (cRect.width <= 0 || cRect.height <= 0) return null;

      const edgePad = cRect.width < 480 ? 8 : 12;
      const vpPad = 8;

      const maxAllowedW = Math.max(
        180,
        Math.min(
          288,
          Math.floor(cRect.width - edgePad * 2),
          Math.floor(window.innerWidth - vpPad * 2)
        )
      );
      const maxAllowedH = Math.max(
        140,
        Math.floor(Math.min(cRect.height - edgePad * 2, window.innerHeight - vpPad * 2))
      );

      const pRect = popoverEl?.getBoundingClientRect();
      const measuredW = pRect && pRect.width > 0 ? Math.min(pRect.width, maxAllowedW) : maxAllowedW;
      const measuredH =
        pRect && pRect.height > 0 ? Math.min(pRect.height, maxAllowedH) : Math.min(300, maxAllowedH);

      let desiredLeft: number;
      let desiredTop: number;
      if (cRect.width < 520) {
        desiredLeft = (cRect.width - measuredW) / 2;
        desiredTop =
          anchorY > cRect.height * 0.5
            ? edgePad
            : Math.max(edgePad, cRect.height - measuredH - edgePad);
      } else {
        const gap = 16;
        desiredLeft =
          anchorX + gap + measuredW <= cRect.width - edgePad
            ? anchorX + gap
            : anchorX - gap - measuredW;
        desiredTop = anchorY - measuredH * 0.4;
      }

      const maxContainerLeft = Math.max(edgePad, cRect.width - measuredW - edgePad);
      const maxContainerTop = Math.max(edgePad, cRect.height - measuredH - edgePad);
      let left = Math.max(edgePad, Math.min(maxContainerLeft, desiredLeft));
      let top = Math.max(edgePad, Math.min(maxContainerTop, desiredTop));

      const minVpLeft = vpPad - cRect.left;
      const maxVpLeft = window.innerWidth - vpPad - measuredW - cRect.left;
      if (minVpLeft <= maxVpLeft) {
        left = Math.max(minVpLeft, Math.min(maxVpLeft, left));
      }
      const minVpTop = vpPad - cRect.top;
      const maxVpTop = window.innerHeight - vpPad - measuredH - cRect.top;
      if (minVpTop <= maxVpTop) {
        top = Math.max(minVpTop, Math.min(maxVpTop, top));
      }

      return {
        left: Math.round(left),
        top: Math.round(top),
        maxWidth: maxAllowedW,
        maxHeight: maxAllowedH
      };
    },
    []
  );

  const getXRef = useRef(getX);
  getXRef.current = getX;
  const getYRef = useRef(getY);
  getYRef.current = getY;
  const selectedVertexRef = useRef(selectedVertex);
  selectedVertexRef.current = selectedVertex;
  const drawingsRef = useRef(drawings);
  drawingsRef.current = drawings;
  const editingNoteDraftRef = useRef(editingNoteDraft);
  editingNoteDraftRef.current = editingNoteDraft;

  const updateVertexPopoverPosition = useCallback(() => {
    const v = selectedVertexRef.current;
    if (!v) return;
    const vx = getXRef.current(v.candleIndex);
    const vy = getYRef.current(v.price);
    const next = computeClampedPopoverPosition(vx, vy, vertexEditorRef.current);
    if (!next) return;
    setVertexEditorPos(prev =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.maxWidth === next.maxWidth &&
      prev.maxHeight === next.maxHeight
        ? prev
        : next
    );
  }, [computeClampedPopoverPosition]);

  const updateNotePopoverPosition = useCallback(() => {
    const draft = editingNoteDraftRef.current;
    if (!draft) return;
    const targetDrawing = drawingsRef.current.find(d => d.id === draft.id);
    const anchorPt = targetDrawing?.points[0];
    const ax = anchorPt ? getXRef.current(anchorPt.candleIndex) : dimensionsRef.current.width * 0.5;
    const ay = anchorPt ? getYRef.current(anchorPt.price) : dimensionsRef.current.height * 0.35;
    const next = computeClampedPopoverPosition(ax, ay, noteEditorRef.current);
    if (!next) return;
    setNoteEditorPos(prev =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.maxWidth === next.maxWidth &&
      prev.maxHeight === next.maxHeight
        ? prev
        : next
    );
  }, [computeClampedPopoverPosition]);

  useLayoutEffect(() => {
    if (!selectedVertex || selectedVertexIndex === null) {
      if (vertexEditorPosRef.current !== null) {
        vertexEditorPosRef.current = null;
        setVertexEditorPos(null);
      }
      return;
    }
    updateVertexPopoverPosition();
    let rafId = 0;
    const scheduleUpdate = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        updateVertexPopoverPosition();
      });
    };
    const ro = new ResizeObserver(scheduleUpdate);
    if (containerRef.current) ro.observe(containerRef.current);
    if (vertexEditorRef.current) ro.observe(vertexEditorRef.current);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
    };
  }, [
    Boolean(selectedVertex),
    selectedVertexIndex,
    activeScenario.id,
    activeScenario.isLocked,
    updateVertexPopoverPosition
  ]);

  // Re-anchor open vertex popover smoothly on chart pan/zoom/drag without re-mounting observers in layout phase
  useEffect(() => {
    if (!selectedVertex || selectedVertexIndex === null) return;
    const rafId = requestAnimationFrame(() => {
      updateVertexPopoverPosition();
    });
    return () => cancelAnimationFrame(rafId);
  }, [
    selectedVertex?.candleIndex,
    selectedVertex?.price,
    selectedVertexIndex,
    dimensions.width,
    dimensions.height,
    tvSyncTick,
    updateVertexPopoverPosition
  ]);

  useLayoutEffect(() => {
    if (!editingNoteDraft) {
      if (noteEditorPosRef.current !== null) {
        noteEditorPosRef.current = null;
        setNoteEditorPos(null);
      }
      return;
    }
    updateNotePopoverPosition();
    let rafId = 0;
    const scheduleUpdate = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        updateNotePopoverPosition();
      });
    };
    const ro = new ResizeObserver(scheduleUpdate);
    if (containerRef.current) ro.observe(containerRef.current);
    if (noteEditorRef.current) ro.observe(noteEditorRef.current);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
    };
  }, [editingNoteDraft?.id, updateNotePopoverPosition]);

  useEffect(() => {
    if (!editingNoteDraft) return;
    const rafId = requestAnimationFrame(() => {
      updateNotePopoverPosition();
    });
    return () => cancelAnimationFrame(rafId);
  }, [
    editingNoteDraft?.id,
    drawings,
    dimensions.width,
    dimensions.height,
    tvSyncTick,
    updateNotePopoverPosition
  ]);

  const handleTvViewportChange = useCallback(() => {
    setTvSyncTick(t => t + 1);
  }, []);

  const handleTvEngineAvailabilityChange = useCallback((available: boolean) => {
    if (tvEngineAvailableRef.current === available) return;
    tvEngineAvailableRef.current = available;
    setTvEngineAvailable(available);
    setTvSyncTick(t => t + 1);
  }, []);

  const handleTvCrosshairChange = useCallback(
    (info: { candleIndex: number | null; price: number | null; x: number | null; y: number | null }) => {
      setTvCrosshairInfo(info);
    },
    []
  );

  return (
    <div
      ref={rootWrapperRef}
      style={{ backgroundColor: chartTheme.priceAction.backgroundColor }}
      className="flex-1 min-h-[540px] sm:min-h-[580px] md:min-h-0 flex flex-col h-full border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden relative select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        setMousePos(null);
      }}
    >
      {/* Collapsible Top Pro Chart Toolbar (hidden in TradingView Live mode so live chart gets 100% vertical space) */}
      {chartEngineMode === 'TRADINGVIEW_LIVE' ? null : isTopChromeCollapsed ? (
        <div
          data-testid="chart-top-chrome-collapsed"
          className="px-2.5 py-1 bg-slate-50 dark:bg-[#0a1122] border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0 text-[11px]">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeScenario.color }}
            />
            <span className="font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">{assetSymbol}</span>
            <span className="text-slate-400 dark:text-slate-600">·</span>
            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 whitespace-nowrap">{timeframe}</span>
            {!hideZoneControls && (
              <>
                <span className="text-slate-400 dark:text-slate-600 hidden sm:inline">·</span>
                <span className="text-slate-700 dark:text-slate-300 truncate max-w-[160px] sm:max-w-[260px] hidden sm:inline">
                  {activeScenario.name}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!hideToolbarLockAndReset && (
              <button
                type="button"
                data-testid="chart-collapsed-evaluate-btn"
                onClick={evaluateCurrentCount}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                  activeHardFailsCount > 0
                    ? 'bg-rose-50 dark:bg-rose-600/20 border-rose-300 dark:border-rose-500/45 text-rose-700 dark:text-rose-200'
                    : isUserModifiedCount
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-300 dark:border-indigo-500/45 text-indigo-700 dark:text-indigo-200'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>
                  {activeHardFailsCount > 0 ? `ممیزی (${activeHardFailsCount} خطا)` : 'ممیزی'}
                </span>
              </button>
            )}
            <button
              type="button"
              data-testid="toggle-chart-top-chrome"
              onClick={() => setIsTopChromeCollapsed(false)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700/80 text-cyan-700 dark:text-cyan-300 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
              title="باز کردن نوار بالای چارت"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>نمایش نوار چارت</span>
            </button>
          </div>
        </div>
      ) : (
      <div className="bg-slate-50 dark:bg-[#0c1427] border-b border-slate-200 dark:border-slate-800 shrink-0">
        {/* Row 1: Symbol/TF/Scenario + Primary Mode & Quick Actions */}
        <div className="px-2 sm:px-3 py-1 sm:py-1.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <div className="flex items-center gap-1 sm:gap-2 whitespace-nowrap shrink-0">
              <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white tracking-wide font-mono">{assetSymbol}</span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="text-[11px] sm:text-xs font-bold text-cyan-600 dark:text-cyan-400 font-mono">{timeframe}</span>
              <span className="text-slate-400 dark:text-slate-600 hidden sm:inline">·</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums hidden sm:inline">{candles.length} کندل</span>
            </div>

            {!hideZoneControls && (
              <>
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeScenario.color }}
                  />
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[110px] sm:max-w-[260px]">
                    {activeScenario.name}
                  </span>
                  <span className="hidden md:inline text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    · {getPatternLabelShort(activeScenario.patternType)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* TradingView Engine Mode + Primary Audit / Mobile Draw & Settings / Lock / Fullscreen Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap shrink-0">
            <div
              className="flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 shrink-0"
              title="انتخاب موتور چارت: بوم تعاملی موج‌شماری یا ویجت زنده TradingView"
            >
              <button
                type="button"
                onClick={() => setChartEngineMode('LIGHTWEIGHT_PRO')}
                className="flex items-center gap-1 px-1.5 sm:px-2 py-1 text-[10px] sm:text-[10.5px] rounded-md transition-colors whitespace-nowrap min-h-[28px] sm:min-h-0 bg-cyan-600 text-white font-bold"
              >
                <CandlestickChart className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">بوم تحلیلی</span>
                <span className="sm:hidden">تعاملی</span>
              </button>
              <button
                type="button"
                onClick={() => setChartEngineMode('TRADINGVIEW_LIVE')}
                className="flex items-center gap-1 px-1.5 sm:px-2 py-1 text-[10px] sm:text-[10.5px] rounded-md transition-colors whitespace-nowrap min-h-[28px] sm:min-h-0 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              >
                <Globe className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">چارت زنده</span>
                <span className="sm:hidden">زنده</span>
              </button>
            </div>

            {chartEngineMode === 'LIGHTWEIGHT_PRO' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowMobileDrawDock(prev => !prev)}
                  className={`sm:hidden flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-lg border transition-colors whitespace-nowrap min-h-[32px] ${
                    showMobileDrawDock || drawingTool !== 'SELECT'
                      ? 'bg-indigo-50 dark:bg-indigo-600/25 border-indigo-400 dark:border-indigo-500/50 text-indigo-700 dark:text-indigo-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                  title="نمایش یا مخفی کردن ابزارهای ترسیم TradingView"
                >
                  <PenTool className="w-3 h-3" />
                  <span>رسم</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-chart-settings-toggle"
                  onClick={() => {
                    setShowPatternMenu(false);
                    setShowIndicatorsMenu(false);
                    setShowThemeMenu(false);
                    setShowMobileToolsBar(prev => !prev);
                  }}
                  className={`md:hidden flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-lg border transition-colors whitespace-nowrap min-h-[32px] ${
                    showMobileToolsBar || hasAnyActiveOverlayLayer
                      ? 'bg-cyan-50 dark:bg-cyan-600/20 border-cyan-400 dark:border-cyan-500/50 text-cyan-700 dark:text-cyan-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>ابزار چارت</span>
                </button>
                <button
                  type="button"
                  data-testid="desktop-chart-toolbar-toggle"
                  onClick={() => setShowDesktopToolsBar(prev => !prev)}
                  title={showDesktopToolsBar ? 'جمع کردن نوار ابزار چارت برای فضای بیشتر' : 'نمایش نوار ابزار چارت'}
                  className={`hidden md:flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    showDesktopToolsBar
                      ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'bg-cyan-50 dark:bg-cyan-600/20 border-cyan-400 dark:border-cyan-500/50 text-cyan-700 dark:text-cyan-200'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{showDesktopToolsBar ? 'نوار ابزار' : 'نمایش ابزار'}</span>
                </button>
              </>
            )}

            {!hideToolbarLockAndReset && (
              <>
                <button
                  type="button"
                  data-testid="chart-audit-btn"
                  onClick={() => {
                    if (isAuditWindowOpen && !isUserModifiedCount && activeHardFailsCount === 0) {
                      if (appAuditCtx) {
                        appAuditCtx.closeAudit();
                      } else {
                        setDiagnosticOpenById(prev => ({ ...prev, [activeScenario.id]: false }));
                        setValidatorOpenById(prev => ({ ...prev, [activeScenario.id]: false }));
                        setValidatorHighlightLeg(null);
                      }
                      return;
                    }
                    evaluateCurrentCount();
                  }}
                  title="باز/بستن پنجره مستقل ممیزی و ارزیابی لحظه‌ای تغییرات ساختار موج"
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] sm:text-[11px] font-bold rounded-lg border transition-all whitespace-nowrap min-h-[32px] sm:min-h-0 ${
                    isAuditWindowOpen
                      ? 'bg-cyan-600 text-white border-cyan-500 shadow-sm'
                      : activeHardFailsCount > 0
                      ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white shadow-sm'
                      : isUserModifiedCount
                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white shadow-sm'
                      : 'bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-100 dark:hover:bg-indigo-600/35 border-indigo-300 dark:border-indigo-500/45 text-indigo-700 dark:text-indigo-200'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>ممیزی</span>
                  {activeHardFailsCount > 0 && (
                    <span className="text-[10px] font-mono tabular-nums font-bold text-white">
                      · {activeHardFailsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleLock}
                  className={`hidden sm:flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    activeScenario.isLocked
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {activeScenario.isLocked ? <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" /> : <Unlock className="w-3 h-3 text-slate-500 dark:text-slate-400" />}
                  <span>{activeScenario.isLocked ? 'قفل' : 'آزاد'}</span>
                </button>

                <button
                  type="button"
                  onClick={onResetToAI}
                  title="بازنشانی به پیشنهاد الگوریتم"
                  className="hidden sm:block p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 shrink-0">
              {chartEngineMode === 'LIGHTWEIGHT_PRO' && (
                <button
                  type="button"
                  onClick={handleDownloadScreenshot}
                  title="ذخیره تصویر PNG از چارت و موج‌شماری"
                  className="hidden sm:block p-1 text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 rounded-md transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                title={isFullscreen ? 'خروج از تمام‌صفحه' : 'نمایش تمام‌صفحه چارت'}
                className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white rounded-md transition-colors"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                data-testid="toggle-chart-top-chrome"
                onClick={() => {
                  setShowPatternMenu(false);
                  setShowIndicatorsMenu(false);
                  setShowThemeMenu(false);
                  setShowMobileToolsBar(false);
                  setIsTopChromeCollapsed(true);
                }}
                title="جمع کردن قسمت بالای چارت برای تمرکز کامل روی نمودار"
                className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 rounded-md transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Categorized Chart Workspace Toolbar & Mobile Tools Sheet */}
        {chartEngineMode === 'LIGHTWEIGHT_PRO' && (
          <ChartToolbarControls
            showDesktopToolsBar={showDesktopToolsBar}
            showMobileToolsBar={showMobileToolsBar}
            onCloseMobileToolsBar={() => setShowMobileToolsBar(false)}
            hideToolbarLockAndReset={hideToolbarLockAndReset}
            hideZoneControls={hideZoneControls}
            activeScenario={activeScenario}
            interactionMode={interactionMode}
            onChangeInteractionMode={onChangeInteractionMode}
            onStartScratchDraw={onStartScratchDraw}
            hasAbsoluteBottomHandler={Boolean(onUpdateAbsoluteBottom)}
            ruleGuardEnabled={ruleGuardEnabled}
            onToggleRuleGuard={() => setRuleGuardEnabled(prev => !prev)}
            onToggleLock={onToggleLock}
            onResetToAI={onResetToAI}
            onDownloadScreenshot={handleDownloadScreenshot}
            effectiveShowPRZ={effectiveShowPRZ}
            effectiveShowTMV={effectiveShowTMV}
            effectiveShowFibLayers={effectiveShowFibLayers}
            effectiveShowFibTimeZones={effectiveShowFibTimeZones}
            effectiveShowTargets={effectiveShowTargets}
            effectiveShowExpectedPath={effectiveShowExpectedPath}
            effectiveShowPatternGuides={effectiveShowPatternGuides}
            effectiveShowSubWaves={effectiveShowSubWaves}
            subWavesCount={projectedSubwaves.length}
            hasAnyActiveOverlayLayer={hasAnyActiveOverlayLayer}
            onToggleOverlayLayer={toggleOverlayLayer}
            onResetAllOverlays={resetAllOverlaysForActiveScenario}
            tmvSpanMode={tmvSpanMode}
            tmvCustomRatio={tmvCustomRatio}
            onChangeTmvSpanMode={mode => {
              setTmvCustomRatio(null);
              setTmvSpanMode(mode);
            }}
            chartStyle={chartStyle}
            onChangeChartStyle={setChartStyle}
            scaleMode={scaleMode}
            onChangeScaleMode={setScaleMode}
            invertScale={invertScale}
            onToggleInvertScale={() => setInvertScale(v => !v)}
            autoScale={autoScale}
            hasCustomViewRange={viewRange !== null}
            priceZoom={priceZoom}
            tvEngineAvailable={tvEngineAvailable}
            onFitContent={handleFitContent}
            onZoomIn={() => {
              if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
                tvBridgeRef.current.zoomIn();
              } else {
                setPriceZoom(z => Math.min(2.4, Math.round((z + 0.15) * 100) / 100));
              }
            }}
            onZoomOut={() => {
              if (tvEngineAvailable && tvBridgeRef.current?.isReady()) {
                tvBridgeRef.current.zoomOut();
              } else {
                setPriceZoom(z => Math.max(0.6, Math.round((z - 0.15) * 100) / 100));
              }
            }}
            showEMA20={showEMA20}
            onToggleEMA20={() => setShowEMA20(v => !v)}
            showEMA50={showEMA50}
            onToggleEMA50={() => setShowEMA50(v => !v)}
            showEMA200={showEMA200}
            onToggleEMA200={() => setShowEMA200(v => !v)}
            showSMA20={showSMA20}
            onToggleSMA20={() => setShowSMA20(v => !v)}
            showBB={showBB}
            onToggleBB={() => setShowBB(v => !v)}
            showVWAP={showVWAP}
            onToggleVWAP={() => setShowVWAP(v => !v)}
            showRSI={showRSI}
            onToggleRSI={() => setShowRSI(v => !v)}
            showMACD={showMACD}
            onToggleMACD={() => setShowMACD(v => !v)}
            showVolume={showVolume}
            onToggleVolume={() => setShowVolume(v => !v)}
            showTrendStrength={showTrendStrength}
            onToggleTrendStrength={() => setShowTrendStrength(v => !v)}
            showChartHud={showChartHud}
            onToggleChartHud={() => setShowChartHud(v => !v)}
            showIndicatorsMenu={showIndicatorsMenu}
            onSetShowIndicatorsMenu={setShowIndicatorsMenu}
            showThemeMenu={showThemeMenu}
            onSetShowThemeMenu={setShowThemeMenu}
            onCloseOtherMenus={() => setShowPatternMenu(false)}
            chartTheme={chartTheme}
            onChangeChartTheme={handleUpdateChartTheme}
            marketTrendRegime={marketTrend.regime}
            marketTrendLabelFa={marketTrend.shortLabelFa}
            hudRetrace2Pct={hudInfo?.retrace2Pct}
            hudW3Ratio={hudInfo?.w3Ratio}
          />
        )}
      </div>
      )}

      {/* Drill-Down Breadcrumb & Valid Lower-TF Bar */}
      {drillTrail && drillTrail.length > 0 && (
        <div className="bg-indigo-50/90 dark:bg-[#091224] border-b border-indigo-200 dark:border-indigo-500/25 px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <GitBranch className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            {onJumpDrillLevel && (
              <button
                onClick={() => onJumpDrillLevel(-1)}
                className="text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white font-medium transition-colors"
              >
                نمای کلان
              </button>
            )}
            {drillTrail.map((item, idx) => {
              const isLast = idx === drillTrail.length - 1;
              return (
                <React.Fragment key={`${item.label}-${idx}`}>
                  <ChevronLeft className="w-3 h-3 text-slate-400 dark:text-slate-600 shrink-0" />
                  <button
                    onClick={() => onJumpDrillLevel && onJumpDrillLevel(idx)}
                    disabled={!onJumpDrillLevel || isLast}
                    className={`font-medium transition-colors ${
                      isLast ? 'text-cyan-700 dark:text-cyan-300 font-bold cursor-default' : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}{' '}
                    <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-300">({item.timeframe})</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {onSwitchDrillTimeframe && lowestValidTimeframe && timeframe !== lowestValidTimeframe && (
              <button
                onClick={() => onSwitchDrillTimeframe(lowestValidTimeframe)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-100 dark:bg-cyan-500/15 hover:bg-cyan-200 dark:hover:bg-cyan-500/25 border border-cyan-300 dark:border-cyan-500/40 text-cyan-800 dark:text-cyan-300 text-[10.5px] font-medium transition-colors"
                title="نمایش همین محدوده کندل‌ها در پایین‌ترین تایم‌فریم معتبر"
              >
                <Layers className="w-3 h-3" />
                <span>پایین‌ترین معتبر ({lowestValidTimeframe})</span>
              </button>
            )}
            {onJumpDrillLevel && (
              <button
                onClick={() => onJumpDrillLevel(drillTrail.length - 2)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-transparent text-slate-700 dark:text-slate-200 text-[10.5px] font-medium transition-colors"
              >
                <CornerDownLeft className="w-3 h-3" />
                <span>سطح قبلی</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Docked Guided Draw / Add / Reposition / Pattern Tool HUD (never blocks candles on chart!) */}
      <CustomScenarioDrawHud
        mode={
          isLocalAuditOpen
            ? 'NONE'
            : repositionVertexIndex !== null
            ? 'REPOSITION_VERTEX'
            : isPatternDrawingTool(drawingTool)
            ? 'PATTERN_TOOL'
            : interactionMode === 'DRAW_SCRATCH'
            ? 'DRAW_SCRATCH'
            : interactionMode === 'ADD_VERTEX'
            ? 'ADD_VERTEX'
            : 'NONE'
        }
        activeScenario={activeScenario}
        activeTemplateId={scratchTemplateId}
        onSelectTemplate={tplId => {
          setScratchTemplateId(tplId);
          const tpl = SCRATCH_SCENARIO_TEMPLATES.find(t => t.id === tplId);
          if (!tpl) return;
          if (tpl.patternType !== activeScenario.patternType) {
            onPatternChange(tpl.patternType);
          }
          if (activeScenario.vertices.length > 0 && !activeScenario.isLocked) {
            const relabeled = activeScenario.vertices.map((v, i) => ({
              ...v,
              label: tpl.labels[i] || `W${i}`
            }));
            onUpdateVertices(relabeled);
          }
        }}
        onChangeDirection={
          onDirectionChange
            ? dir => {
                scratchManualDirectionRef.current = true;
                onDirectionChange(dir);
              }
            : undefined
        }
        onUndoScenarioPoint={() => {
          if (activeScenario.isLocked || activeScenario.vertices.length === 0) return;
          onUpdateVertices(activeScenario.vertices.slice(0, -1));
        }}
        onClearScenarioPoints={() => {
          if (activeScenario.isLocked || activeScenario.vertices.length === 0) return;
          scratchManualDirectionRef.current = false;
          onUpdateVertices([]);
        }}
        onRelabelScenarioPoints={() => {
          if (activeScenario.isLocked || activeScenario.vertices.length < 2) return;
          const labels = getLabelSequenceForPattern(
            activeScenario.patternType,
            parentRole,
            activeScenario.vertices.map(v => v.label)
          );
          onUpdateVertices(relabelVerticesChronologically(activeScenario.vertices, labels));
        }}
        onUnlockScenario={activeScenario.isLocked ? onToggleLock : undefined}
        onFitChart={handleFitContent}
        repositionVertexIndex={repositionVertexIndex}
        onCancelReposition={() => setRepositionVertexIndex(null)}
        onFinishAndValidate={!hideToolbarLockAndReset ? evaluateCurrentCount : undefined}
        onCancelScenarioDraw={() => {
          setRepositionVertexIndex(null);
          onChangeInteractionMode?.('EDIT');
        }}
        snapToCandleExtreme={snapToCandleExtreme}
        onToggleSnap={() => setSnapToCandleExtreme(v => !v)}
        drawingTool={drawingTool}
        pendingDrawPoints={pendingDrawPoints}
        stayInDrawMode={stayInDrawMode}
        onToggleStayInDrawMode={() => setStayInDrawMode(v => !v)}
        onUndoPendingDrawPoint={() => setPendingDrawPoints(prev => prev.slice(0, -1))}
        onCancelDrawingTool={() => {
          setPendingDrawPoints([]);
          setDrawingTool('SELECT');
        }}
        selectedDrawing={drawings.find(d => d.id === selectedDrawingId) || null}
        onRecolorSelectedDrawing={color => {
          if (!selectedDrawingId) return;
          setDrawings(prev =>
            prev.map(d => (d.id === selectedDrawingId ? { ...d, color } : d))
          );
        }}
        onDeleteSelectedDrawing={() => {
          if (!selectedDrawingId) return;
          setDrawings(prev => prev.filter(d => d.id !== selectedDrawingId));
          setSelectedDrawingId(null);
        }}
        onConvertSelectedElliottToScenario={
          onCreateCustomScenarioWithPattern
            ? () => {
                const sel = drawings.find(d => d.id === selectedDrawingId);
                if (!sel) return;
                const meta = getPatternToolMeta(sel.kind);
                if (!meta || meta.group !== 'ELLIOTT' || !meta.scenarioPattern) return;
                const verts = convertDrawingToScenarioVertices(sel.points, meta.pointLabels, candles);
                onCreateCustomScenarioWithPattern(meta.scenarioPattern, verts, meta.nameFa);
                setDrawings(prev => prev.filter(d => d.id !== sel.id));
                setSelectedDrawingId(null);
              }
            : undefined
        }
        onClearSelectedDrawing={() => setSelectedDrawingId(null)}
      />

      {/* Main Chart Body: TradingView Live Widget OR Interactive TradingView Canvas + 15-Tool Dock */}
      {chartEngineMode === 'TRADINGVIEW_LIVE' ? (
        <div className="flex-1 flex flex-col min-h-[560px] sm:min-h-[600px] md:min-h-0 relative overflow-hidden">
          <TradingViewAdvancedWidget
            assetSymbol={assetSymbol}
            timeframe={timeframe}
            onBackToInteractiveCanvas={() => setChartEngineMode('LIGHTWEIGHT_PRO')}
          />
        </div>
      ) : (
      <div
        ref={chartBodyBoundsRef}
        className={`flex-1 flex min-h-[440px] sm:min-h-[480px] md:min-h-0 relative overflow-hidden ${
          isLocalAuditOpen &&
          (auditWindowPrefs.mode === 'DOCK_BOTTOM' || auditWindowPrefs.mode === 'DOCK_TOP')
            ? 'flex-col'
            : 'flex-row'
        }`}
      >
        <div className="order-2 flex-1 flex min-w-0 min-h-[440px] sm:min-h-[480px] md:min-h-0 relative overflow-hidden">
          {/* Left-Edge Categorized TradingView Drawing & Patterns Dock */}
          <ChartDrawingDock
          drawingTool={drawingTool}
          onSelectDrawingTool={tool => {
            setDrawingTool(tool);
            setPendingDrawPoints([]);
            setShowPatternMenu(false);
          }}
          showMobileDrawDock={showMobileDrawDock}
          onCloseMobileDrawDock={() => setShowMobileDrawDock(false)}
          showPatternMenu={showPatternMenu}
          onSetShowPatternMenu={setShowPatternMenu}
          lastPatternTool={lastPatternTool}
          favoritePatternTools={favoritePatternTools}
          onToggleFavoritePattern={toolId => {
            setFavoritePatternTools(prev =>
              prev.includes(toolId)
                ? prev.filter(id => id !== toolId)
                : [...prev, toolId].slice(-6)
            );
          }}
          elliottDrawsAsScenario={elliottDrawsAsScenario}
          canDrawScenario={Boolean(onCreateCustomScenarioWithPattern || onStartScratchDraw)}
          onChangeElliottDrawsAsScenario={setElliottDrawsAsScenario}
          onSelectPatternMeta={meta => {
            setLastPatternTool(meta.id);
            if (
              elliottDrawsAsScenario &&
              meta.group === 'ELLIOTT' &&
              (onCreateCustomScenarioWithPattern || onStartScratchDraw)
            ) {
              if (onCreateCustomScenarioWithPattern) {
                onCreateCustomScenarioWithPattern(meta.scenarioPattern || 'IDEAL_CYCLE', [], meta.nameFa);
              } else {
                onStartScratchDraw?.();
              }
              onChangeInteractionMode?.('DRAW_SCRATCH');
              setScratchTemplateId(meta.id as ScratchScenarioTemplateId);
              setDrawingTool('SELECT');
              setPendingDrawPoints([]);
              return;
            }
            setDrawingTool(meta.id);
            setPendingDrawPoints([]);
            setSelectedDrawingId(null);
            onChangeInteractionMode?.('EDIT');
          }}
          onQuickSelectFavoritePattern={(favId, meta) => {
            setLastPatternTool(favId);
            setShowPatternMenu(false);
            if (
              elliottDrawsAsScenario &&
              meta.group === 'ELLIOTT' &&
              (onCreateCustomScenarioWithPattern || onStartScratchDraw)
            ) {
              if (onCreateCustomScenarioWithPattern) {
                onCreateCustomScenarioWithPattern(meta.scenarioPattern || 'IDEAL_CYCLE', [], meta.nameFa);
              } else {
                onStartScratchDraw?.();
              }
              onChangeInteractionMode?.('DRAW_SCRATCH');
              setScratchTemplateId(favId as ScratchScenarioTemplateId);
              setDrawingTool('SELECT');
              setPendingDrawPoints([]);
            } else {
              setDrawingTool(favId);
              setPendingDrawPoints([]);
              onChangeInteractionMode?.('EDIT');
            }
          }}
          drawColor={drawColor}
          onChangeDrawColor={setDrawColor}
          snapToCandleExtreme={snapToCandleExtreme}
          onToggleSnap={() => setSnapToCandleExtreme(v => !v)}
          stayInDrawMode={stayInDrawMode}
          onToggleStayInDrawMode={() => setStayInDrawMode(v => !v)}
          hideDrawings={hideDrawings}
          onToggleHideDrawings={() => setHideDrawings(v => !v)}
          lockDrawings={lockDrawings}
          onToggleLockDrawings={() => setLockDrawings(v => !v)}
          drawingsCount={drawings.length}
          pendingPointsCount={pendingDrawPoints.length}
          canRedo={redoStack.length > 0}
          onUndo={() => {
            if (pendingDrawPoints.length > 0) {
              setPendingDrawPoints(prev => prev.slice(0, -1));
            } else if (drawings.length > 0) {
              const popped = drawings[drawings.length - 1];
              setDrawings(prev => prev.slice(0, -1));
              setRedoStack(prev => [...prev, popped]);
            }
          }}
          onRedo={() => {
            if (redoStack.length === 0) return;
            const restored = redoStack[redoStack.length - 1];
            setRedoStack(prev => prev.slice(0, -1));
            setDrawings(prev => [...prev, restored]);
          }}
          onClearAll={() => {
            setDrawings([]);
            setRedoStack([]);
            setPendingDrawPoints([]);
            setEditingNoteDraft(null);
          }}
        />

        {/* Main Chart Canvas: TradingView Lightweight Charts HTML5 Engine + Interactive Elliott Overlay */}
        {(() => {
          const svgPassThrough =
            tvEngineAvailable &&
            drawingTool === 'SELECT' &&
            interactionMode === 'EDIT' &&
            repositionVertexIndex === null &&
            draggingVertexIndex === null &&
            draggingDrawingPoint === null &&
            !draggingBottom &&
            !draggingTmvEdge;

          return (
        <div
          ref={containerRef}
          onWheel={handleWheel}
          onMouseDown={handleCanvasMouseDown}
          onTouchStart={handleCanvasTouchStart}
          onTouchMove={handleCanvasTouchMove}
          onClick={handleSvgClick}
          className={`flex-1 w-full h-full min-h-[420px] sm:min-h-[460px] md:min-h-0 relative overflow-hidden ${
            draggingTmvEdge ||
            isPanning ||
            draggingVertexIndex !== null ||
            draggingDrawingPoint !== null ||
            draggingBottom ||
            repositionVertexIndex !== null ||
            drawingTool !== 'SELECT' ||
            interactionMode !== 'EDIT'
              ? 'touch-none '
              : ''
          }${
            draggingTmvEdge
              ? 'cursor-ew-resize'
              : isPanning || draggingVertexIndex !== null || draggingDrawingPoint !== null || draggingBottom
              ? 'cursor-grabbing'
              : repositionVertexIndex !== null ||
                drawingTool !== 'SELECT' ||
                interactionMode === 'ADD_VERTEX' ||
                interactionMode === 'DRAW_SCRATCH' ||
                interactionMode === 'PICK_BOTTOM'
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
        >
          <div className="absolute inset-0 z-[1]">
            <TradingViewLightweightCanvas
              ref={tvBridgeRef}
              candles={candles}
              timeframe={timeframe}
              assetSymbol={assetSymbol}
              chartStyle={chartStyle}
              scaleMode={scaleMode}
              invertScale={invertScale}
              magnetMode={snapToCandleExtreme}
              autoScale={autoScale}
              showVolume={showVolume}
              showEMA20={showEMA20}
              showEMA50={showEMA50}
              showEMA200={showEMA200}
              showSMA20={showSMA20}
              showBB={showBB}
              showVWAP={showVWAP}
              showRSI={showRSI}
              showMACD={showMACD}
              theme={chartTheme}
              lockNavigation={
                drawingTool !== 'SELECT' ||
                interactionMode !== 'EDIT' ||
                repositionVertexIndex !== null ||
                draggingVertexIndex !== null ||
                draggingDrawingPoint !== null ||
                draggingBottom ||
                draggingTmvEdge
              }
              onViewportChange={handleTvViewportChange}
              onEngineAvailabilityChange={handleTvEngineAvailabilityChange}
              onCrosshairChange={handleTvCrosshairChange}
            />
          </div>
          <svg
            ref={svgRef}
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="xMidYMid meet"
            style={{
              width: `${width}px`,
              height: `${height}px`,
              opacity: isTvSyncedToDataset ? 1 : 0
            }}
            className={`absolute top-0 left-0 block z-[2] ${svgPassThrough ? 'pointer-events-none' : 'pointer-events-auto'}`}
          >
          <defs>
            <linearGradient id="bullVol" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="bearVol" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="areaChartFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="tmvBullZoneGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.24" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="tmvBearZoneGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.24" />
              <stop offset="50%" stopColor="#6366f1" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#ec4899" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="fibLayerPrimary" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.26" />
              <stop offset="45%" stopColor="#06b6d4" stopOpacity="0.13" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="fibLayerSecondary" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.18" />
              <stop offset="55%" stopColor="#6366f1" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id="fibLayerExtreme" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.16" />
              <stop offset="55%" stopColor="#ec4899" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="fibLayerTmv" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#eab308" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.20" />
            </linearGradient>
            <linearGradient id="tmvPrzOverlapGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.30" />
            </linearGradient>
            <clipPath id="chartPlotClip">
              <rect
                x={tvPlotGeom ? 0 : padding.left}
                y={tvPlotGeom ? 0 : padding.top - 4}
                width={Math.max(10, tvPlotGeom ? tvPlotGeom.plotWidth : width - padding.left - padding.right)}
                height={Math.max(20, (tvPlotGeom ? tvPlotGeom.plotHeight : height - padding.top - bottomReserved) + 4)}
              />
            </clipPath>
            <filter id="elliott-wave-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blurInner" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="7.5" result="blurOuter" />
              <feMerge>
                <feMergeNode in="blurOuter" />
                <feMergeNode in="blurInner" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="elliott-neon-line" x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="2.1" result="neonCoreBlur" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="5.6" result="neonOuterBloom" />
              <feColorMatrix
                in="neonOuterBloom"
                type="matrix"
                values="1.18 0 0 0 0  0 1.18 0 0 0  0 0 1.22 0 0  0 0 0 1.15 0"
                result="neonBoosted"
              />
              <feMerge>
                <feMergeNode in="neonBoosted" />
                <feMergeNode in="neonCoreBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="elliott-neon-node" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="nodeBloom" />
              <feMerge>
                <feMergeNode in="nodeBloom" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="zone-hover-glow" x="-10%" y="-25%" width="120%" height="150%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="zoneBlur" />
              <feMerge>
                <feMergeNode in="zoneBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="fractal-tracer-glow" x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="tracerInner" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="tracerOuter" />
              <feMerge>
                <feMergeNode in="tracerOuter" />
                <feMergeNode in="tracerInner" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="fractal-ambient-candle-aura" x="-45%" y="-30%" width="190%" height="160%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="candleAura" />
              <feMerge>
                <feMergeNode in="candleAura" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="fractalSpotlightColumnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.03" />
              <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="fibTzGoldenGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.04" />
              <stop offset="50%" stopColor="#2dd4bf" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="fibTzCyanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.03" />
              <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.04" />
            </linearGradient>
          </defs>

          {/* Parent Wave Time-Window Shade (in Step 3 Drill-Down) */}
          {parentWindowBounds && (
            <g clipPath="url(#chartPlotClip)">
              <rect
                x={getX(parentWindowBounds.startIdx)}
                y={padding.top}
                width={Math.max(20, getX(parentWindowBounds.endIdx) - getX(parentWindowBounds.startIdx))}
                height={Math.max(20, height - padding.top - bottomReserved)}
                fill="#38bdf8"
                fillOpacity="0.06"
                stroke="#38bdf8"
                strokeOpacity="0.26"
                strokeWidth="1"
              />
              <text
                x={(getX(parentWindowBounds.startIdx) + getX(parentWindowBounds.endIdx)) / 2}
                y={padding.top + 14}
                textAnchor="middle"
                fill="#7dd3fc"
                fontSize="10.5"
                fontWeight="600"
              >
                بازه دقیق کندل‌های {parentWindowHighlight?.label}
              </text>
            </g>
          )}

          {/* Absolute Bottom Region Shading + Drag-Only Hairline Guide (zero static dashed lines on chart) */}
          {absoluteBottom && (
            <g>
              <rect
                x={padding.left}
                y={padding.top}
                width={Math.max(0, getX(absoluteBottom.candleIndex) - padding.left)}
                height={Math.max(20, height - padding.top - bottomReserved)}
                fill="#020617"
                fillOpacity="0.34"
              />
              {(draggingBottom || interactionMode === 'PICK_BOTTOM') && (
                <>
                  <line
                    x1={padding.left}
                    y1={getY(absoluteBottom.price)}
                    x2={width - padding.right}
                    y2={getY(absoluteBottom.price)}
                    stroke="#f59e0b"
                    strokeWidth="1.2"
                    opacity="0.55"
                  />
                  <line
                    x1={getX(absoluteBottom.candleIndex)}
                    y1={padding.top}
                    x2={getX(absoluteBottom.candleIndex)}
                    y2={height - padding.bottom}
                    stroke="#f59e0b"
                    strokeWidth="1"
                    opacity="0.4"
                  />
                </>
              )}
              <rect
                x={width - padding.right + 2}
                y={getY(absoluteBottom.price) - 9}
                width={axisTagW}
                height="18"
                rx="4"
                fill="#451a03"
                stroke="#f59e0b"
                strokeWidth="1"
              />
              <text
                x={width - padding.right + 5}
                y={getY(absoluteBottom.price) + 3.5}
                fill="#fde68a"
                fontSize={axisFontSize}
                fontWeight="bold"
                fontFamily="JetBrains Mono, Vazirmatn, monospace"
              >
                {formatScalePrice(absoluteBottom.price, scaleMode, percentBaseline)}
              </text>
            </g>
          )}

          {!tvEngineAvailable && (
            <>
              {/* Background Grid Lines & Prices */}
              {chartTheme.priceAction.gridOpacity > 0.02 &&
                gridLines.map((line, idx) => (
                  <g key={`grid-${idx}`}>
                    <line
                      x1={padding.left}
                      y1={line.y}
                      x2={width - padding.right}
                      y2={line.y}
                      stroke={chartTheme.priceAction.gridColor}
                      strokeOpacity={chartTheme.priceAction.gridOpacity}
                      strokeWidth="1"
                    />
                    <text
                      x={width - padding.right + 5}
                      y={line.y + 3.5}
                      fill={isLightChartBg ? '#475569' : '#64748b'}
                      fontSize={axisFontSize}
                      fontFamily="JetBrains Mono, Vazirmatn, monospace"
                    >
                      {line.label}
                    </text>
                  </g>
                ))}

              {/* Volume separator & Bars */}
              {showVolume && (
                <>
                  <line
                    x1={padding.left}
                    y1={height - bottomReserved}
                    x2={width - padding.right}
                    y2={height - bottomReserved}
                    stroke={isLightChartBg ? '#cbd5e1' : '#1e293b'}
                    strokeWidth="1"
                  />
                  {displayCandles.slice(visStart, visEnd + 1).map((candle, offset) => {
                    const i = visStart + offset;
                    const x = getX(i);
                    const isUp = candle.close >= candle.open;
                    const barWidth = Math.max(2, ((width - padding.left - padding.right) / Math.max(1, svgTotalSpan)) * 0.62);
                    const vHeight = (candle.volume / maxVolume) * (volumeHeight - 8);
                    const y = height - padding.bottom - rsiHeight - vHeight;
                    return (
                      <rect
                        key={`vol-${i}`}
                        x={x - barWidth / 2}
                        y={y}
                        width={barWidth}
                        height={vHeight}
                        fill={isUp ? 'url(#bullVol)' : 'url(#bearVol)'}
                        opacity="0.85"
                      />
                    );
                  })}
                </>
              )}

              {/* Price Series Rendering by Active TradingView Chart Style */}
              <g clipPath="url(#chartPlotClip)">
                {(chartStyle === 'LINE' || chartStyle === 'AREA' || chartStyle === 'BASELINE') &&
                  displayCandles.length >= 2 &&
                  (() => {
                    const pts = displayCandles
                      .slice(visStart, visEnd + 1)
                      .map((c, offset) => `${getX(visStart + offset).toFixed(1)},${getY(c.close).toFixed(1)}`);
                    const firstX = getX(visStart);
                    const lastX = getX(visEnd);
                    const baseY = height - bottomReserved;
                    return (
                      <>
                        {chartStyle === 'AREA' && (
                          <polygon
                            points={`${firstX},${baseY} ${pts.join(' ')} ${lastX},${baseY}`}
                            fill="url(#areaChartFill)"
                          />
                        )}
                        <polyline
                          points={pts.join(' ')}
                          fill="none"
                          stroke={chartTheme.priceAction.lineColor}
                          strokeOpacity={chartTheme.priceAction.candleOpacity}
                          strokeWidth="2"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      </>
                    );
                  })()}

                {chartStyle !== 'LINE' &&
                  chartStyle !== 'AREA' &&
                  chartStyle !== 'BASELINE' &&
                  displayCandles.slice(visStart, visEnd + 1).map((candle, offset) => {
                    const i = visStart + offset;
                    const x = getX(i);
                    const openY = getY(candle.open);
                    const closeY = getY(candle.close);
                    const highY = getY(candle.high);
                    const lowY = getY(candle.low);
                    const isUp = candle.close >= candle.open;
                    const bodyColor = isUp ? chartTheme.priceAction.bullCandleColor : chartTheme.priceAction.bearCandleColor;
                    const wickColor =
                      chartTheme.priceAction.wickMode === 'NEUTRAL'
                        ? chartTheme.priceAction.neutralWickColor
                        : bodyColor;
                    const candleOpacity = chartTheme.priceAction.candleOpacity;
                    const bodyTop = Math.min(openY, closeY);
                    const bodyHeight = Math.max(1.5, Math.abs(openY - closeY));
                    const barWidth = Math.max(2.5, ((width - padding.left - padding.right) / Math.max(1, svgTotalSpan)) * 0.62);
                    const slotWidth = Math.max(6, (width - padding.left - padding.right) / Math.max(1, svgTotalSpan));
                    const isStartCandle = Boolean(absoluteBottom && absoluteBottom.candleIndex === i);
                    const hollowFill = chartStyle === 'HOLLOW' && isUp ? chartTheme.priceAction.backgroundColor : bodyColor;

                    return (
                      <g
                        key={`candle-${i}`}
                        opacity={candleOpacity}
                        onClick={
                          onUpdateAbsoluteBottom && drawingTool === 'SELECT'
                            ? e => {
                                if (dragMovedRef.current) return;
                                e.stopPropagation();
                                onUpdateAbsoluteBottom({
                                  label: '0 (کف مطلق)',
                                  candleIndex: i,
                                  price: candles[i]?.low ?? candle.low,
                                  timestamp: candle.timestamp,
                                  isConfirmed: true
                                });
                              }
                            : undefined
                        }
                        className={onUpdateAbsoluteBottom && drawingTool === 'SELECT' ? 'cursor-pointer' : undefined}
                      >
                        {isStartCandle && (
                          <rect
                            x={x - barWidth / 2 - 3}
                            y={highY - 3}
                            width={barWidth + 6}
                            height={Math.max(8, lowY - highY + 6)}
                            rx="3"
                            fill="#f59e0b"
                            fillOpacity="0.16"
                            stroke="#f59e0b"
                            strokeWidth="1.2"
                          />
                        )}
                        {chartStyle === 'BARS' ? (
                          <>
                            <line x1={x} y1={highY} x2={x} y2={lowY} stroke={wickColor} strokeWidth="1.5" />
                            <line x1={x - barWidth * 0.5} y1={openY} x2={x} y2={openY} stroke={bodyColor} strokeWidth="1.5" />
                            <line x1={x} y1={closeY} x2={x + barWidth * 0.5} y2={closeY} stroke={bodyColor} strokeWidth="1.5" />
                          </>
                        ) : (
                          <>
                            <line x1={x} y1={highY} x2={x} y2={lowY} stroke={wickColor} strokeWidth="1.15" />
                            <rect
                              x={x - barWidth / 2}
                              y={bodyTop}
                              width={barWidth}
                              height={bodyHeight}
                              fill={hollowFill}
                              stroke={bodyColor}
                              strokeWidth={chartStyle === 'HOLLOW' && isUp ? '1.2' : '0.4'}
                              rx="0.8"
                            />
                          </>
                        )}
                        {onUpdateAbsoluteBottom && drawingTool === 'SELECT' && (
                          <rect
                            x={x - slotWidth / 2}
                            y={padding.top}
                            width={slotWidth}
                            height={Math.max(20, height - padding.top - bottomReserved)}
                            fill="transparent"
                          />
                        )}
                      </g>
                    );
                  })}

                {/* Technical Indicators Overlay: Bollinger Bands & EMAs */}
                {showBB &&
                  bbValues.length > 0 &&
                  (() => {
                    const upperPts: string[] = [];
                    const midPts: string[] = [];
                    const lowerPts: string[] = [];
                    for (let i = visStart; i <= visEnd; i++) {
                      const pt = bbValues[i];
                      if (!pt) continue;
                      const x = getX(i).toFixed(1);
                      upperPts.push(`${x},${getY(pt.upper).toFixed(1)}`);
                      midPts.push(`${x},${getY(pt.mid).toFixed(1)}`);
                      lowerPts.push(`${x},${getY(pt.lower).toFixed(1)}`);
                    }
                    if (upperPts.length < 2) return null;
                    return (
                      <g pointerEvents="none" opacity="0.82">
                        <polyline points={upperPts.join(' ')} fill="none" stroke="#818cf8" strokeWidth="1.1" />
                        <polyline points={midPts.join(' ')} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="3 3" />
                        <polyline points={lowerPts.join(' ')} fill="none" stroke="#818cf8" strokeWidth="1.1" />
                      </g>
                    );
                  })()}

                {showEMA20 &&
                  ema20Values.length > 0 &&
                  (() => {
                    const pts: string[] = [];
                    for (let i = visStart; i <= visEnd; i++) {
                      const v = ema20Values[i];
                      if (v !== null && v !== undefined) pts.push(`${getX(i).toFixed(1)},${getY(v).toFixed(1)}`);
                    }
                    if (pts.length < 2) return null;
                    return <polyline points={pts.join(' ')} fill="none" stroke="#fbbf24" strokeWidth="1.4" pointerEvents="none" />;
                  })()}

                {showEMA50 &&
                  ema50Values.length > 0 &&
                  (() => {
                    const pts: string[] = [];
                    for (let i = visStart; i <= visEnd; i++) {
                      const v = ema50Values[i];
                      if (v !== null && v !== undefined) pts.push(`${getX(i).toFixed(1)},${getY(v).toFixed(1)}`);
                    }
                    if (pts.length < 2) return null;
                    return <polyline points={pts.join(' ')} fill="none" stroke="#38bdf8" strokeWidth="1.4" pointerEvents="none" />;
                  })()}
              </g>

              {/* Current Price Axis Badge (clean chart without full-width horizontal dashed line) */}
              {lastPriceY >= padding.top && lastPriceY <= height - bottomReserved && (
                <g>
                  <rect x={width - padding.right + 2} y={lastPriceY - 9} width={axisTagW} height="18" rx="4" fill={chartTheme.priceAction.bullCandleColor} />
                  <text
                    x={width - padding.right + 5}
                    y={lastPriceY + 3.5}
                    fill="#022c22"
                    fontSize={axisFontSize}
                    fontWeight="bold"
                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                  >
                    {formatScalePrice(lastPrice, scaleMode, percentBaseline)}
                  </text>
                </g>
              )}
            </>
          )}

          {/* Unified Horizontal Overlays (PRZ Bounding Box, Width-Adjustable TMV Target Ribbons, Fib Extension Layers, Targets) with Shared Zero-Overlap Collision Solver */}
          {(() => {
            const plotTop = padding.top;
            const plotBottom = height - bottomReserved;
            const endX = width - padding.right;
            const plotW = Math.max(80, endX - padding.left);

            const usedAxisBadgeYs: number[] = [];
            if (lastPriceY >= plotTop && lastPriceY <= plotBottom) {
              usedAxisBadgeYs.push(lastPriceY);
            }
            if (absoluteBottom) {
              const absY = getY(absoluteBottom.price);
              if (absY >= plotTop && absY <= plotBottom) usedAxisBadgeYs.push(absY);
            }

            // Seed inline badge exclusion boxes with wave vertex labels so overlay tags never obscure wave counts
            const usedInlineBadgeRects: Array<{ x: number; y: number; w: number; h: number }> =
              activeScenario.vertices.map(v => {
                const vx = getX(v.candleIndex);
                const vy = getY(v.price);
                const bY = Math.max(plotTop + 14, vy - 24);
                return { x: vx - 22, y: bY - 14, w: 44, h: 26 };
              });

            const resolveTagY = (preferredY: number, x: number, w: number, boxH = 18): number => {
              let y = Math.max(plotTop + 3, Math.min(plotBottom - boxH - 3, preferredY));
              let guard = 0;
              while (
                guard < 12 &&
                usedInlineBadgeRects.some(
                  r =>
                    y < r.y + r.h + 4 &&
                    y + boxH + 4 > r.y &&
                    x < r.x + r.w + 8 &&
                    x + w + 8 > r.x
                )
              ) {
                const step = (guard % 2 === 0 ? 1 : -1) * (Math.floor(guard / 2) + 1) * (boxH + 4);
                const candidate = Math.max(plotTop + 3, Math.min(plotBottom - boxH - 3, preferredY + step));
                y = candidate;
                guard += 1;
              }
              usedInlineBadgeRects.push({ x, y, w, h: boxH });
              return y;
            };

            const resolveAxisY = (preferredY: number, minGap = 20): number | null => {
              const clamped = Math.max(plotTop + 10, Math.min(plotBottom - 10, preferredY));
              if (usedAxisBadgeYs.every(prevY => Math.abs(prevY - clamped) >= minGap)) {
                usedAxisBadgeYs.push(clamped);
                return clamped;
              }
              return null;
            };

            // Compute TMV horizontal coordinates & rendered target prices for Target deduplication
            const tmvTargetPricesForDedup: number[] = [];
            const lastVerts = activeScenario.vertices;
            const fallbackStartIdx =
              lastVerts.length >= 2 ? Math.min(lastVerts[lastVerts.length - 2].candleIndex, lastVerts[lastVerts.length - 1].candleIndex) : 0;
            const fallbackEndIdx = Math.max(1, candles.length - 1);

            const targetPool = !hideZoneControls
              ? projectionReport?.targets.length
                ? projectionReport.targets
                : activeScenario.targets
              : [];

            return (
              <g>
                {/* 1. SVG Interactive Layer & Price-Axis Alignment for Glassmorphic PRZ Container */}
                {effectiveShowPRZ &&
                  renderedPrzBoxes.map(box => {
                    const { prz, hiPrice, loPrice, yTop, yBot, yMid, bandH, xStart, xEnd, bandW, anchorVertX, anchorVertY } = box;
                    const isBullZone = prz.direction === 'BULLISH';
                    const isHovered = hoveredZoneId === prz.id;
                    const strokeCol = prz.isPrimary
                      ? isBullZone
                        ? chartTheme.analyticalLayers.przColor
                        : hexToRgba(chartTheme.analyticalLayers.przColor, 0.85)
                      : hexToRgba(chartTheme.analyticalLayers.przColor, 0.72);
                    const axisY = prz.isPrimary ? resolveAxisY(yMid, 20) : null;
                    const przHeaderY = bandH >= 36 ? yTop + 4 : yTop - 26 >= plotTop ? yTop - 24 : yBot + 4;
                    usedInlineBadgeRects.push({
                      x: Math.max(padding.left + 8, xEnd - Math.min(bandW, 240)),
                      y: przHeaderY,
                      w: Math.min(bandW, 240),
                      h: 20
                    });

                    return (
                      <g
                        key={prz.id}
                        onMouseEnter={() => setHoveredZoneId(prz.id)}
                        onMouseLeave={() => setHoveredZoneId(prev => (prev === prz.id ? null : prev))}
                        className="cursor-pointer"
                        opacity={hoveredZoneId && !isHovered ? 0.55 : prz.isPrimary ? 1 : 0.72}
                        style={{ transition: 'opacity 160ms ease', pointerEvents: 'auto' }}
                      >
                        {/* Transparent hit-target aligned to Glassmorphic PRZ Horizontal Container */}
                        <rect
                          x={xStart}
                          y={yTop}
                          width={bandW}
                          height={bandH}
                          fill="transparent"
                        />

                        {/* Last-Wave Vertex Neon Anchor Connector */}
                        {prz.isPrimary && (
                          <line
                            x1={anchorVertX}
                            y1={anchorVertY}
                            x2={anchorVertX}
                            y2={yMid}
                            stroke={strokeCol}
                            strokeWidth="1.2"
                            strokeDasharray="3 3"
                            strokeOpacity={isHovered ? '0.92' : '0.68'}
                            filter={isHovered ? 'url(#zone-hover-glow)' : undefined}
                            pointerEvents="none"
                          />
                        )}
                        <circle
                          cx={xStart}
                          cy={yMid}
                          r={isHovered ? 4.4 : prz.isPrimary ? 3.5 : 2.5}
                          fill={strokeCol}
                          stroke="#020617"
                          strokeWidth="1.4"
                          filter="url(#zone-hover-glow)"
                          pointerEvents="none"
                        />

                        {/* Right Price-Axis High/Low Tick Markers & PRZ Mid-Price Pill */}
                        {axisY !== null && (
                          <g pointerEvents="none">
                            <line
                              x1={endX - 2}
                              y1={yTop}
                              x2={endX + 2}
                              y2={yTop}
                              stroke={strokeCol}
                              strokeWidth="1.4"
                              strokeOpacity="0.85"
                            />
                            <line
                              x1={endX - 2}
                              y1={yBot}
                              x2={endX + 2}
                              y2={yBot}
                              stroke={strokeCol}
                              strokeWidth="1.4"
                              strokeOpacity="0.85"
                            />
                            <line
                              x1={endX - 1}
                              y1={yTop}
                              x2={endX - 1}
                              y2={yBot}
                              stroke={strokeCol}
                              strokeWidth="2.6"
                              strokeOpacity="0.92"
                            />
                            <rect
                              x={endX + 2}
                              y={axisY - 9.5}
                              width={axisTagW}
                              height="19"
                              rx="4"
                              fill="#291202"
                              stroke={strokeCol}
                              strokeWidth={isHovered ? '1.3' : '0.95'}
                            />
                            <text
                              x={endX + 5}
                              y={axisY + 3.5}
                              fill="#fde68a"
                              fontSize={axisFontSize}
                              fontWeight="bold"
                              fontFamily="JetBrains Mono, Vazirmatn, monospace"
                            >
                              {isCompactChart ? prz.midPrice.toLocaleString() : `PRZ ${prz.midPrice.toLocaleString()}`}
                            </text>
                            {isHovered && (
                              <title>{`${loPrice.toLocaleString()} - ${hiPrice.toLocaleString()}`}</title>
                            )}
                          </g>
                        )}
                      </g>
                    );
                  })}

                {/* 2. Luminous Horizontal Width-Adjustable TMV Target Zone (Mirrors PRZ Horizontal Bounding Box UI/UX) */}
                {effectiveShowTMV &&
                  renderedTmvBoxes.map(box => {
                    const { tmv, showBand, yTop, yBot, bandH, idealY, xStart, xEnd, bandW } = box;
                    const isBullZone = tmv.direction === 'BULLISH';
                    const isHovered = hoveredZoneId === tmv.id || draggingTmvEdge;
                    const strokeCol = isBullZone
                      ? chartTheme.analyticalLayers.tmvColor
                      : chartTheme.elliottWaves.xWaveColor;
                    const accentCol = isBullZone
                      ? chartTheme.analyticalLayers.tmvColor
                      : chartTheme.elliottWaves.xWaveColor;
                    const fillUrl = isBullZone ? 'url(#tmvBullZoneGrad)' : 'url(#tmvBearZoneGrad)';
                    const cornerSize = Math.min(10, bandH * 0.34, bandW * 0.12);

                    const tmvLevels =
                      tmv.targetPrices && tmv.targetPrices.length > 0
                        ? tmv.targetPrices
                        : [
                            {
                              id: `${tmv.id}-ideal`,
                              label: 'TMV Ideal',
                              ratioLabel: 'Ideal',
                              price: tmv.ideal100Price
                            }
                          ];
                    tmvLevels.forEach(lvl => tmvTargetPricesForDedup.push(lvl.price));

                    const tmvText = isCompactChart
                      ? `TMV · ${tmv.ideal100Price.toLocaleString()}`
                      : `TMV افقی (${tmv.basisPairLabel}) · هدف ${tmv.ideal100Price.toLocaleString()}`;
                    const maxBadgeAllow = Math.max(54, Math.min(bandW - 8, usableWidth - 12));
                    const rawBadgeDesired = Math.max(
                      isCompactChart ? 76 : 140,
                      tmvText.length * (isCompactChart ? 4.3 : 5.0) + 20
                    );
                    const tmvBadgeW = Math.min(maxBadgeAllow, rawBadgeDesired);
                    const tmvBadgeX = Math.max(padding.left + 4, Math.min(xStart + 8, xEnd - tmvBadgeW - 4));
                    const preferredTmvY = bandH >= 32 ? yTop + 6 : yTop - 22 >= plotTop ? yTop - 22 : yBot + 4;
                    const tmvTagY = showBand ? resolveTagY(preferredTmvY, tmvBadgeX, tmvBadgeW, 19) : 0;
                    const distPct = lastPrice > 0 ? (((tmv.ideal100Price - lastPrice) / lastPrice) * 100).toFixed(1) : '0.0';
                    const signedDist = Number(distPct) > 0 ? `+${distPct}%` : `${distPct}%`;

                    return (
                      <g
                        key={tmv.id}
                        onMouseEnter={() => setHoveredZoneId(tmv.id)}
                        onMouseLeave={() => setHoveredZoneId(prev => (prev === tmv.id ? null : prev))}
                        opacity={hoveredZoneId && !isHovered ? 0.58 : 1}
                        style={{ transition: 'opacity 150ms ease', pointerEvents: 'auto' }}
                      >
                        {showBand && (
                          <g>
                            {/* Luminous Horizontal TMV Corridor Bounding Box */}
                            <rect
                              x={xStart}
                              y={yTop}
                              width={bandW}
                              height={bandH}
                              rx="3"
                              fill={fillUrl}
                              fillOpacity={isHovered ? 1 : 0.85}
                              stroke={strokeCol}
                              strokeWidth={isHovered ? '1.55' : '1.05'}
                              strokeDasharray={isHovered ? undefined : '6 3'}
                              strokeOpacity={isHovered ? '0.95' : '0.68'}
                              filter={isHovered ? 'url(#zone-hover-glow)' : undefined}
                            />

                            {/* Crisp Horizontal Top & Bottom Corridor Rails */}
                            <line x1={xStart} y1={yTop} x2={xEnd} y2={yTop} stroke={strokeCol} strokeWidth={isHovered ? '1.6' : '1.2'} strokeOpacity="0.9" pointerEvents="none" />
                            <line x1={xStart} y1={yBot} x2={xEnd} y2={yBot} stroke={strokeCol} strokeWidth={isHovered ? '1.6' : '1.2'} strokeOpacity="0.9" pointerEvents="none" />

                            {/* 4 Sharp L-Corner Brackets Matching PRZ */}
                            <path
                              d={`M ${xStart} ${yTop + cornerSize} L ${xStart} ${yTop} L ${xStart + cornerSize} ${yTop}
                                  M ${xEnd - cornerSize} ${yTop} L ${xEnd} ${yTop} L ${xEnd} ${yTop + cornerSize}
                                  M ${xStart} ${yBot - cornerSize} L ${xStart} ${yBot} L ${xStart + cornerSize} ${yBot}
                                  M ${xEnd - cornerSize} ${yBot} L ${xEnd} ${yBot} L ${xEnd} ${yBot - cornerSize}`}
                              fill="none"
                              stroke={accentCol}
                              strokeWidth={isHovered ? '2.2' : '1.8'}
                              strokeOpacity="0.98"
                              pointerEvents="none"
                            />

                            {/* Right-Axis Span Bracket */}
                            <line
                              x1={endX - 1}
                              y1={yTop}
                              x2={endX - 1}
                              y2={yBot}
                              stroke={strokeCol}
                              strokeWidth="2.4"
                              strokeOpacity="0.88"
                              pointerEvents="none"
                            />

                            {/* Sleek Horizontal TMV Header Pill */}
                            <g pointerEvents="none">
                              <rect
                                x={tmvBadgeX}
                                y={tmvTagY}
                                width={tmvBadgeW}
                                height={isCompactChart ? 16 : 19}
                                rx="5"
                                fill="#020617"
                                fillOpacity={isHovered ? '0.96' : '0.88'}
                                stroke={strokeCol}
                                strokeOpacity={isHovered ? '0.95' : '0.68'}
                                strokeWidth={isHovered ? '1.1' : '0.8'}
                              />
                              <rect x={tmvBadgeX + 6} y={tmvTagY + (isCompactChart ? 5 : 6.5)} width="5.5" height="5.5" rx="1.5" fill={accentCol} />
                              <text
                                x={tmvBadgeX + 14}
                                y={tmvTagY + (isCompactChart ? 11 : 12.5)}
                                fill={isBullZone ? '#bae6fd' : '#f3e8ff'}
                                fontSize={isCompactChart ? '8' : '9'}
                                fontWeight="700"
                              >
                                {tmvText}
                              </text>
                            </g>

                            {/* Compact Centered Left-Border Pill Grip for Horizontal Width Adjustment (↔) */}
                            <g
                              className="cursor-ew-resize"
                              style={{ pointerEvents: 'auto', touchAction: 'none' }}
                              onMouseDown={e => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDraggingTmvEdge(true);
                              }}
                              onTouchStart={e => {
                                e.stopPropagation();
                                setDraggingTmvEdge(true);
                              }}
                            >
                              <title>برای تغییر عرض افقی ناحیه TMV به چپ یا راست بکشید</title>
                              <rect x={xStart - 10} y={yTop} width={20} height={bandH} fill="transparent" />
                              <rect
                                x={xStart - 7}
                                y={idealY - 11}
                                width="14"
                                height="22"
                                rx="4"
                                fill="#090f1e"
                                stroke={accentCol}
                                strokeWidth={draggingTmvEdge ? '1.6' : '1.1'}
                              />
                              <path
                                d={`M ${xStart - 4} ${idealY} L ${xStart - 1.5} ${idealY - 2.5} M ${xStart - 4} ${idealY} L ${xStart - 1.5} ${idealY + 2.5}
                                    M ${xStart + 4} ${idealY} L ${xStart + 1.5} ${idealY - 2.5} M ${xStart + 4} ${idealY} L ${xStart + 1.5} ${idealY + 2.5}
                                    M ${xStart - 3.5} ${idealY} L ${xStart + 3.5} ${idealY}`}
                                fill="none"
                                stroke={accentCol}
                                strokeWidth="1.2"
                                strokeLinecap="round"
                              />
                            </g>

                            {/* Hover Inspector Card for TMV Horizontal Zone */}
                            {isHovered && !draggingTmvEdge && (
                              <g pointerEvents="none">
                                {(() => {
                                  const topRungs = tmvLevels.slice(0, 3);
                                  const cardW = Math.min(tooltipMaxWidth, Math.max(140, usableWidth - 16));
                                  const cardH = 38 + topRungs.length * 14;
                                  const cardX = Math.max(padding.left + 6, Math.min(xEnd - cardW - 6, xStart + 12));
                                  const cardY =
                                    yTop - cardH - 8 >= plotTop ? yTop - cardH - 8 : Math.min(plotBottom - cardH - 6, yBot + 8);
                                  return (
                                    <>
                                      <rect
                                        x={cardX}
                                        y={cardY}
                                        width={cardW}
                                        height={cardH}
                                        rx="7"
                                        fill={isLightChartBg ? '#ffffff' : '#090f1e'}
                                        fillOpacity="0.96"
                                        stroke={accentCol}
                                        strokeWidth="1.1"
                                      />
                                      <text x={cardX + cardW - 10} y={cardY + 15} textAnchor="end" fill={accentCol} fontSize="9.5" fontWeight="700">
                                        {isBullZone ? '↑ ناحیه افقی اهداف TMV' : '↓ ناحیه افقی اهداف TMV'} · {signedDist}
                                      </text>
                                      <text
                                        x={cardX + 10}
                                        y={cardY + 15}
                                        fill={isLightChartBg ? '#334155' : '#cbd5e1'}
                                        fontSize="8.8"
                                        fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                      >
                                        {tmv.lowPrice.toLocaleString()}–{tmv.highPrice.toLocaleString()}
                                      </text>
                                      {topRungs.map((r, rIdx) => (
                                        <g key={`${tmv.id}-tip-${r.id}-${rIdx}`}>
                                          <text
                                            x={cardX + 10}
                                            y={cardY + 32 + rIdx * 14}
                                            fill={isLightChartBg ? '#0f172a' : '#e2e8f0'}
                                            fontSize="8.8"
                                            fontWeight="bold"
                                            fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                          >
                                            {r.price.toLocaleString()}
                                          </text>
                                          <text
                                            x={cardX + cardW - 10}
                                            y={cardY + 32 + rIdx * 14}
                                            textAnchor="end"
                                            fill={isLightChartBg ? '#64748b' : '#94a3b8'}
                                            fontSize="8.5"
                                          >
                                            {r.ratioLabel}
                                          </text>
                                        </g>
                                      ))}
                                    </>
                                  );
                                })()}
                              </g>
                            )}
                          </g>
                        )}

                        {/* Horizontal Target Price Rungs Rendered Strictly Inside/Across [xStart, xEnd] */}
                        {tmvLevels.map((lvl, lvlIdx) => {
                          const lvlY = getY(lvl.price);
                          if (lvlY < plotTop + 4 || lvlY > plotBottom - 4) return null;
                          const isIdeal = Math.abs(lvl.price - tmv.ideal100Price) < Math.max(0.05, tmv.ideal100Price * 0.0005);
                          const lvlAxisY = resolveAxisY(lvlY, 19);

                          return (
                            <g key={`${tmv.id}-${lvl.id}-${lvlIdx}`} pointerEvents="none">
                              <line
                                x1={xStart}
                                y1={lvlY}
                                x2={xEnd}
                                y2={lvlY}
                                stroke={isIdeal ? accentCol : '#818cf8'}
                                strokeWidth={isIdeal ? (isHovered ? '2' : '1.55') : '1.05'}
                                strokeDasharray={isIdeal ? '8 3' : '3 3'}
                                strokeOpacity={isIdeal ? '0.96' : '0.78'}
                              />
                              {isIdeal && (
                                <polygon
                                  points={`${xStart + 10},${lvlY} ${xStart + 14},${lvlY - 3.5} ${xStart + 18},${lvlY} ${xStart + 14},${lvlY + 3.5}`}
                                  fill={accentCol}
                                  stroke="#020617"
                                  strokeWidth="0.9"
                                />
                              )}
                              {lvlAxisY !== null && (
                                <g>
                                  <rect
                                    x={endX + 2}
                                    y={lvlAxisY - 9.5}
                                    width={axisTagW}
                                    height="19"
                                    rx="4"
                                    fill={isIdeal ? (isBullZone ? '#0c4a6e' : '#3b0764') : '#1e1b4b'}
                                    stroke={isIdeal ? accentCol : '#818cf8'}
                                    strokeWidth={isIdeal ? '1' : '0.8'}
                                  />
                                  <text
                                    x={endX + 5}
                                    y={lvlAxisY + 3.5}
                                    fill={isIdeal ? (isBullZone ? '#7dd3fc' : '#f3e8ff') : '#c7d2fe'}
                                    fontSize={axisFontSize}
                                    fontWeight="bold"
                                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                  >
                                    {isCompactChart ? '' : isIdeal ? 'TMV ' : 'TGT '}
                                    {lvl.price.toLocaleString()}
                                  </text>
                                </g>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}

                {/* 2b. Active Wave Leg X-Y-Z Projection TMV (100% / 161.8%), PRZ, & Overlap / TMV-Primary Highlight Layer */}
                {activeLegProjectionState &&
                  (effectiveShowTMV || effectiveShowPRZ) &&
                  (() => {
                    const st = activeLegProjectionState;
                    const legVStart = activeScenario.vertices[st.legIndex];
                    const legAnchorX = legVStart
                      ? Math.max(padding.left + 8, Math.min(endX - 120, getX(legVStart.candleIndex)))
                      : padding.left + 8;
                    const bandW = Math.max(110, endX - legAnchorX);

                    const tmv100Y = st.tmv100Price !== null ? getY(st.tmv100Price) : null;
                    const tmv1618Y = st.tmv1618Price !== null ? getY(st.tmv1618Price) : null;
                    const tmv100Visible = tmv100Y !== null && tmv100Y >= plotTop + 4 && tmv100Y <= plotBottom - 4;
                    const tmv1618Visible = tmv1618Y !== null && tmv1618Y >= plotTop + 4 && tmv1618Y <= plotBottom - 4;

                    const hasOverlapBand =
                      effectiveShowTMV &&
                      effectiveShowPRZ &&
                      st.highlightMode === 'OVERLAP_CONFLUENCE' &&
                      st.overlapLow !== null &&
                      st.overlapHigh !== null;

                    const overlapYTop = hasOverlapBand ? Math.max(plotTop, getY(st.overlapHigh!)) : 0;
                    const overlapYBot = hasOverlapBand ? Math.min(plotBottom, getY(st.overlapLow!)) : 0;
                    const overlapH = hasOverlapBand ? Math.max(10, overlapYBot - overlapYTop) : 0;

                    const statusBadgeW = Math.min(
                      Math.max(60, Math.min(bandW - 10, usableWidth - 16)),
                      Math.max(isCompactChart ? 90 : 175, st.statusLabelFa.length * 5.0 + 24)
                    );
                    const statusBadgeX = Math.max(padding.left + 6, endX - statusBadgeW - 8);
                    const statusAnchorY =
                      hasOverlapBand && overlapYTop >= plotTop + 26
                        ? overlapYTop - 22
                        : tmv100Visible && tmv100Y! >= plotTop + 28
                        ? tmv100Y! - 24
                        : plotTop + 8;
                    const statusTagY = resolveTagY(statusAnchorY, statusBadgeX, statusBadgeW, 19);

                    return (
                      <g pointerEvents="none">
                        {/* X -> Y -> Z Anchor Trace when inspecting an active wave leg */}
                        {st.isExplicitLegFocus && st.xVertex && st.yVertex && st.zVertex && (
                          <polyline
                            points={`${getX(st.xVertex.candleIndex)},${getY(st.xVertex.price)} ${getX(st.yVertex.candleIndex)},${getY(st.yVertex.price)} ${getX(st.zVertex.candleIndex)},${getY(st.zVertex.price)}`}
                            fill="none"
                            stroke="#22d3ee"
                            strokeWidth="1.4"
                            strokeDasharray="2 3"
                            strokeOpacity="0.62"
                          />
                        )}

                        {/* Active Leg PRZ Band when explicit leg focus has no overlapping global PRZ */}
                        {effectiveShowPRZ &&
                          st.isExplicitLegFocus &&
                          st.przLow !== null &&
                          st.przHigh !== null &&
                          (() => {
                            const pyTop = Math.max(plotTop, getY(st.przHigh));
                            const pyBot = Math.min(plotBottom, getY(st.przLow));
                            if (pyBot <= pyTop) return null;
                            return (
                              <rect
                                x={legAnchorX}
                                y={pyTop}
                                width={bandW}
                                height={Math.max(8, pyBot - pyTop)}
                                rx="3"
                                fill="rgba(251, 191, 36, 0.14)"
                                stroke="#fbbf24"
                                strokeWidth="1"
                                strokeDasharray="4 3"
                                strokeOpacity={st.highlightMode === 'TMV_PRIMARY_TARGET' ? 0.52 : 0.85}
                              />
                            );
                          })()}

                        {/* TMV & PRZ Overlap Confluence Band */}
                        {hasOverlapBand && overlapYBot > plotTop && overlapYTop < plotBottom && (
                          <g>
                            <rect
                              x={legAnchorX}
                              y={overlapYTop}
                              width={bandW}
                              height={overlapH}
                              rx="3"
                              fill="url(#tmvPrzOverlapGrad)"
                              stroke="#34d399"
                              strokeWidth="1.6"
                              strokeDasharray="6 2"
                              filter="url(#zone-hover-glow)"
                            />
                            <line
                              x1={legAnchorX}
                              y1={overlapYTop}
                              x2={endX}
                              y2={overlapYTop}
                              stroke="#34d399"
                              strokeWidth="1.4"
                              strokeOpacity="0.95"
                            />
                            <line
                              x1={legAnchorX}
                              y1={overlapYBot}
                              x2={endX}
                              y2={overlapYBot}
                              stroke="#fbbf24"
                              strokeWidth="1.4"
                              strokeOpacity="0.95"
                            />
                          </g>
                        )}

                        {/* TMV 100% Standard Target Line (Primary Target Highlight when separated from PRZ or overlapping) */}
                        {effectiveShowTMV && tmv100Visible && tmv100Y !== null && st.tmv100Price !== null && (
                          <g>
                            {st.highlightMode === 'TMV_PRIMARY_TARGET' && (
                              <line
                                x1={legAnchorX}
                                y1={tmv100Y}
                                x2={endX}
                                y2={tmv100Y}
                                stroke="#22d3ee"
                                strokeWidth="6"
                                strokeOpacity="0.22"
                                filter="url(#elliott-wave-glow)"
                              />
                            )}
                            <line
                              x1={legAnchorX}
                              y1={tmv100Y}
                              x2={endX}
                              y2={tmv100Y}
                              stroke={st.highlightMode === 'OVERLAP_CONFLUENCE' ? '#34d399' : '#22d3ee'}
                              strokeWidth={st.highlightMode === 'TMV_PRIMARY_TARGET' ? '2.2' : '1.7'}
                              strokeDasharray={st.highlightMode === 'TMV_PRIMARY_TARGET' ? undefined : '7 3'}
                            />
                            <polygon
                              points={`${legAnchorX + 6},${tmv100Y} ${legAnchorX + 11},${tmv100Y - 4.5} ${legAnchorX + 16},${tmv100Y} ${legAnchorX + 11},${tmv100Y + 4.5}`}
                              fill={st.highlightMode === 'OVERLAP_CONFLUENCE' ? '#34d399' : '#22d3ee'}
                              stroke="#020617"
                              strokeWidth="1"
                            />
                            {(() => {
                              const axY = resolveAxisY(tmv100Y, 19);
                              if (axY === null) return null;
                              const isOverlap = st.highlightMode === 'OVERLAP_CONFLUENCE';
                              return (
                                <g>
                                  <rect
                                    x={endX + 2}
                                    y={axY - 9.5}
                                    width={axisTagW}
                                    height="19"
                                    rx="4"
                                    fill={isOverlap ? '#064e3b' : '#083344'}
                                    stroke={isOverlap ? '#34d399' : '#22d3ee'}
                                    strokeWidth="1.2"
                                  />
                                  <text
                                    x={endX + 5}
                                    y={axY + 3.5}
                                    fill={isOverlap ? '#a7f3d0' : '#a5f3fc'}
                                    fontSize={axisFontSize}
                                    fontWeight="bold"
                                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                  >
                                    {isCompactChart ? st.tmv100Price.toLocaleString() : `100% ${st.tmv100Price.toLocaleString()}`}
                                  </text>
                                </g>
                              );
                            })()}
                          </g>
                        )}

                        {/* TMV 161.8% Standard Alternate Projection Line */}
                        {effectiveShowTMV && tmv1618Visible && tmv1618Y !== null && st.tmv1618Price !== null && (
                          <g>
                            <line
                              x1={legAnchorX}
                              y1={tmv1618Y}
                              x2={endX}
                              y2={tmv1618Y}
                              stroke="#a855f7"
                              strokeWidth="1.25"
                              strokeDasharray="4 4"
                              strokeOpacity="0.88"
                            />
                            {(() => {
                              const axY = resolveAxisY(tmv1618Y, 19);
                              if (axY === null) return null;
                              return (
                                <g>
                                  <rect
                                    x={endX + 2}
                                    y={axY - 9.5}
                                    width={axisTagW}
                                    height="19"
                                    rx="4"
                                    fill="#2e1065"
                                    stroke="#a855f7"
                                    strokeWidth="0.95"
                                  />
                                  <text
                                    x={endX + 5}
                                    y={axY + 3.5}
                                    fill="#e9d5ff"
                                    fontSize={axisFontSize}
                                    fontWeight="bold"
                                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                  >
                                    {isCompactChart ? st.tmv1618Price.toLocaleString() : `161.8 ${st.tmv1618Price.toLocaleString()}`}
                                  </text>
                                </g>
                              );
                            })()}
                          </g>
                        )}

                        {/* Overlap vs TMV-Primary Indicator Pill */}
                        {!isCompactChart && (st.highlightMode === 'OVERLAP_CONFLUENCE' || st.highlightMode === 'TMV_PRIMARY_TARGET') && (
                          <g>
                            <rect
                              x={statusBadgeX}
                              y={statusTagY}
                              width={statusBadgeW}
                              height="19"
                              rx="5"
                              fill={st.highlightMode === 'OVERLAP_CONFLUENCE' ? '#042f2e' : '#082f49'}
                              fillOpacity="0.94"
                              stroke={st.highlightMode === 'OVERLAP_CONFLUENCE' ? '#34d399' : '#22d3ee'}
                              strokeWidth="1.05"
                            />
                            <text
                              x={statusBadgeX + statusBadgeW - 8}
                              y={statusTagY + 12.5}
                              textAnchor="end"
                              fill={st.highlightMode === 'OVERLAP_CONFLUENCE' ? '#a7f3d0' : '#bae6fd'}
                              fontSize="8.8"
                              fontWeight="700"
                            >
                              {st.statusLabelFa}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })()}

                {/* 3. Dynamic Horizontal Fibonacci Extension Layers (TargetProjectionEngine) */}
                {effectiveShowFibLayers &&
                  projectionReport?.extensionLayers &&
                  projectionReport.extensionLayers.length > 0 &&
                  (() => {
                    const visibleLayers = projectionReport.extensionLayers.filter(layer => {
                      const cy = getY(layer.price);
                      return cy >= plotTop + 4 && cy <= plotBottom - 4;
                    });
                    const hoveredLayer: FibonacciExtensionLayer | null =
                      visibleLayers.find(l => l.id === hoveredExtLayerId) || null;

                    const tierStyle = (tier: FibonacciExtensionLayer['tier']) => {
                      if (tier === 'PRIMARY') {
                        return {
                          stroke: isLightChartBg ? '#059669' : '#34d399',
                          fill: 'url(#fibLayerPrimary)',
                          badgeBg: isLightChartBg ? '#ecfdf5' : '#022c22',
                          badgeText: isLightChartBg ? '#065f46' : '#6ee7b7',
                          tierFa: 'کلیدی',
                          dash: '7 3'
                        };
                      }
                      if (tier === 'TMV') {
                        return {
                          stroke: isLightChartBg ? '#d97706' : '#fbbf24',
                          fill: 'url(#fibLayerTmv)',
                          badgeBg: isLightChartBg ? '#fffbeb' : '#451a03',
                          badgeText: isLightChartBg ? '#92400e' : '#fde68a',
                          tierFa: 'TMV طلایی',
                          dash: '6 2.5'
                        };
                      }
                      if (tier === 'EXTREME') {
                        return {
                          stroke: isLightChartBg ? '#7c3aed' : '#c084fc',
                          fill: 'url(#fibLayerExtreme)',
                          badgeBg: isLightChartBg ? '#f5f3ff' : '#2e1065',
                          badgeText: isLightChartBg ? '#5b21b6' : '#e9d5ff',
                          tierFa: 'اکستنشن',
                          dash: '2.5 3.5'
                        };
                      }
                      return {
                        stroke: isLightChartBg ? '#0284c7' : '#38bdf8',
                        fill: 'url(#fibLayerSecondary)',
                        badgeBg: isLightChartBg ? '#f0f9ff' : '#082f49',
                        badgeText: isLightChartBg ? '#075985' : '#bae6fd',
                        tierFa: 'امتداد',
                        dash: '4.5 3.5'
                      };
                    };

                    return (
                      <g data-testid="chart-fib-extension-layers">
                        {visibleLayers.map((layer, layerIdx) => {
                          const style = tierStyle(layer.tier);
                          const centerY = getY(layer.price);
                          const rawYTop = getY(layer.bandHigh);
                          const rawYBot = getY(layer.bandLow);
                          const yTop = Math.max(plotTop, Math.min(rawYTop, centerY - 3));
                          const yBot = Math.min(plotBottom, Math.max(rawYBot, centerY + 3));
                          const bandH = Math.max(6, yBot - yTop);
                          const startX = Math.max(padding.left, Math.min(endX - 110, getX(layer.anchorCandleIndex)));
                          const layerW = Math.max(40, endX - startX);
                          const isHovered = hoveredExtLayerId === layer.id;

                          const axisY = isHovered ? centerY : resolveAxisY(centerY, 19);
                          const canShowInlineTag = axisY !== null || isHovered;
                          const tagW = isHovered ? 168 : 126;
                          const tagY = canShowInlineTag
                            ? resolveTagY(centerY - 9, startX + 8, tagW, 18)
                            : centerY - 9;
                          const signedPct = layer.distancePct > 0 ? `+${layer.distancePct}%` : `${layer.distancePct}%`;

                          return (
                            <g
                              key={layer.id}
                              onMouseEnter={() => setHoveredExtLayerId(layer.id)}
                              onMouseLeave={() => setHoveredExtLayerId(null)}
                              className="cursor-pointer fei-fib-layer-enter"
                              opacity={hoveredExtLayerId && !isHovered ? 0.28 : 1}
                              style={{ animationDelay: `${Math.min(layerIdx * 45, 270)}ms`, pointerEvents: 'auto' }}
                            >
                              <rect
                                x={startX}
                                y={centerY - 7}
                                width={layerW}
                                height={14}
                                fill="transparent"
                              />
                              <rect
                                x={startX}
                                y={yTop}
                                width={layerW}
                                height={bandH}
                                fill={style.fill}
                                fillOpacity={isHovered ? 0.88 : layer.tier === 'PRIMARY' || layer.tier === 'TMV' ? 0.56 : 0.36}
                                stroke={isHovered ? style.stroke : 'none'}
                                strokeWidth={isHovered ? 0.9 : 0}
                                strokeOpacity={0.6}
                              />
                              <line
                                x1={startX}
                                y1={centerY}
                                x2={endX}
                                y2={centerY}
                                stroke={style.stroke}
                                strokeWidth={isHovered ? 2.1 : layer.tier === 'PRIMARY' || layer.tier === 'TMV' ? 1.45 : 1}
                                strokeDasharray={isHovered ? undefined : style.dash}
                                strokeOpacity={isHovered ? 1 : layer.tier === 'EXTREME' ? 0.62 : 0.86}
                                className={layer.tier === 'PRIMARY' || layer.tier === 'TMV' ? (isHovered ? '' : 'fei-fib-line-flow') : ''}
                              />
                              {/* Right-edge anchor tick for crisp price-axis alignment */}
                              <line
                                x1={Math.max(startX, endX - 6)}
                                y1={centerY}
                                x2={endX}
                                y2={centerY}
                                stroke={style.stroke}
                                strokeWidth={layer.tier === 'PRIMARY' || layer.tier === 'TMV' ? 2.4 : 1.6}
                                strokeOpacity={0.95}
                              />
                              {/* Start pivot anchor diamond */}
                              <polygon
                                points={`${startX},${centerY - 3.6} ${startX + 3.6},${centerY} ${startX},${centerY + 3.6} ${startX - 3.6},${centerY}`}
                                fill={style.stroke}
                                stroke={isLightChartBg ? '#ffffff' : '#080d1a'}
                                strokeWidth="1"
                              />

                              {canShowInlineTag && (!isCompactChart || isHovered) && (
                                <g pointerEvents="none">
                                  <rect
                                    x={startX + 8}
                                    y={tagY}
                                    width={tagW}
                                    height={18}
                                    rx="5"
                                    fill={style.badgeBg}
                                    fillOpacity={isHovered ? 0.98 : 0.92}
                                    stroke={style.stroke}
                                    strokeOpacity={isHovered ? 0.95 : 0.58}
                                    strokeWidth="0.8"
                                  />
                                  <text
                                    x={startX + 12}
                                    y={tagY + 12}
                                    fill={style.badgeText}
                                    fontSize="9"
                                    fontWeight="700"
                                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                  >
                                    {layer.ratioLabel}
                                    {isHovered ? ` · ${signedPct}` : ` · ${layer.confidence}%`}
                                  </text>
                                </g>
                              )}

                              {axisY !== null && (
                                <g pointerEvents="none">
                                  <rect
                                    x={endX + 2}
                                    y={axisY - 9}
                                    width={axisTagW}
                                    height="18"
                                    rx="4"
                                    fill={style.badgeBg}
                                    stroke={style.stroke}
                                    strokeWidth={isHovered ? '1.3' : '0.85'}
                                  />
                                  <text
                                    x={endX + 5}
                                    y={axisY + 3.5}
                                    fill={style.badgeText}
                                    fontSize={axisFontSize}
                                    fontWeight="bold"
                                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                  >
                                    {isCompactChart ? layer.price.toLocaleString() : `${layer.ratio}·${layer.price.toLocaleString()}`}
                                  </text>
                                </g>
                              )}
                            </g>
                          );
                        })}

                        {hoveredLayer &&
                          (() => {
                            const style = tierStyle(hoveredLayer.tier);
                            const startX = Math.max(padding.left, Math.min(endX - Math.min(110, usableWidth * 0.4), getX(hoveredLayer.anchorCandleIndex)));
                            const yTarget = getY(hoveredLayer.price);
                            const yAnchor = Math.max(plotTop, Math.min(plotBottom, getY(hoveredLayer.anchorPrice)));
                            const bracketX = startX + 3;
                            const infoW = Math.min(276, Math.max(140, usableWidth - 16));
                            const infoX = Math.max(padding.left + 6, Math.min(endX - infoW - 6, startX + 20));
                            const infoY = yTarget - 32 >= plotTop ? yTarget - 30 : Math.min(plotBottom - 26, yTarget + 10);
                            return (
                              <g pointerEvents="none">
                                <line
                                  x1={bracketX}
                                  y1={yAnchor}
                                  x2={bracketX}
                                  y2={yTarget}
                                  stroke={style.stroke}
                                  strokeWidth="1.6"
                                  strokeDasharray="3 2"
                                />
                                <circle cx={bracketX} cy={yAnchor} r="3.5" fill="#080d1a" stroke={style.stroke} strokeWidth="1.5" />
                                <circle cx={bracketX} cy={yTarget} r="4" fill={style.stroke} stroke="#ffffff" strokeWidth="1.2" />
                                <rect
                                  x={infoX}
                                  y={infoY}
                                  width={infoW}
                                  height="22"
                                  rx="5"
                                  fill="#020617"
                                  fillOpacity="0.95"
                                  stroke={style.stroke}
                                  strokeWidth="1"
                                />
                                <text
                                  x={infoX + infoW - 8}
                                  y={infoY + 14.5}
                                  textAnchor="end"
                                  fill="#f8fafc"
                                  fontSize={isCompactChart ? '8.5' : '9.5'}
                                  fontWeight="700"
                                >
                                  {hoveredLayer.titleFa} ({hoveredLayer.formulaFa})
                                </text>
                              </g>
                            );
                          })()}
                      </g>
                    );
                  })()}

                {/* 4. Targets & Invalidation (Deduplicated against TMV Target Lines + Shared Axis Collision Solver) */}
                {effectiveShowTargets &&
                  targetPool.map(target => {
                    const isInv = Boolean(target.isInvalidation);
                    if (
                      !isInv &&
                      effectiveShowTMV &&
                      tmvTargetPricesForDedup.some(tp => Math.abs(tp - target.price) / Math.max(1, target.price) < 0.0025)
                    ) {
                      return null;
                    }
                    const targetY = getY(target.price);
                    if (targetY < plotTop || targetY > plotBottom) return null;
                    const color = isInv
                      ? chartTheme.analyticalLayers.invalidationColor
                      : target.type === 'TMV'
                      ? chartTheme.analyticalLayers.tmvColor
                      : chartTheme.analyticalLayers.targetColor;
                    const axisY = resolveAxisY(targetY, 19);

                    return (
                      <g key={target.id} pointerEvents="none">
                        <line
                          x1={padding.left}
                          y1={targetY}
                          x2={endX}
                          y2={targetY}
                          stroke={color}
                          strokeWidth="1.15"
                          strokeDasharray={isInv ? '5 4' : '3 3'}
                          opacity={0.72 * chartTheme.analyticalLayers.layerOpacity}
                        />
                        {axisY !== null && (
                          <>
                            <rect
                              x={endX + 2}
                              y={axisY - 9}
                              width={axisTagW}
                              height="18"
                              rx="4"
                              fill={isInv ? '#4c0519' : '#082f49'}
                              stroke={color}
                              strokeWidth="0.8"
                            />
                            <text
                              x={endX + 5}
                              y={axisY + 3.5}
                              fill={color}
                              fontSize={axisFontSize}
                              fontWeight="bold"
                              fontFamily="JetBrains Mono, Vazirmatn, monospace"
                            >
                              {isCompactChart ? '' : isInv ? 'INV ' : target.type === 'TMV' ? 'TMV ' : 'TGT '}
                              {target.price.toLocaleString()}
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}
              </g>
            );
          })()}

          {/* Multi-Scenario Color Overlays (non-active checked scenarios) */}
          <g clipPath="url(#chartPlotClip)">
          {overlayScenarios
            .filter(sc => sc.id !== activeScenario.id && sc.vertices.length >= 2)
            .map(sc => {
              const plotLeftBound = tvPlotGeom ? 0 : padding.left;
              const plotRightBound = tvPlotGeom ? tvPlotGeom.plotWidth : width - padding.right;
              const plotTopBound = tvPlotGeom ? 0 : padding.top;
              const plotBottomBound = tvPlotGeom ? tvPlotGeom.plotHeight : height - bottomReserved;
              const pts = sc.vertices.map(v => `${getX(v.candleIndex)},${getY(v.price)}`).join(' ');
              const lastV = sc.vertices[sc.vertices.length - 1];
              const isDimmedByHover = Boolean(hoveredTraceData && hoveredTraceData.scenario.id !== sc.id);
              const isSelfHovered = hoveredTraceData?.scenario.id === sc.id;
              const lastVX = lastV ? getX(lastV.candleIndex) : -9999;
              const lastVY = lastV ? getY(lastV.price) : -9999;
              const isLastVInPlot =
                lastVX >= plotLeftBound - 10 &&
                lastVX <= plotRightBound + 10 &&
                lastVY >= plotTopBound - 10 &&
                lastVY <= plotBottomBound + 10;
              return (
                <g
                  key={`overlay-${sc.id}`}
                  opacity={isSelfHovered ? 0.85 : isDimmedByHover ? 0.18 : 0.45}
                  style={{ transition: 'opacity 180ms ease' }}
                >
                  <polyline
                    points={pts}
                    fill="none"
                    stroke={sc.color}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {sc.vertices.slice(0, -1).map((ovStart, ovLegIdx) => {
                    const ovEnd = sc.vertices[ovLegIdx + 1];
                    const ovEndLbl = (ovEnd.label || '').trim().toUpperCase();
                    const ovIsX =
                      ovEndLbl === 'X' ||
                      ovEndLbl === 'XX' ||
                      ovEndLbl === 'X1' ||
                      ovEndLbl === 'X2';
                    if (!ovIsX) return null;
                    return (
                      <line
                        key={`ov-xwave-${sc.id}-${ovLegIdx}`}
                        x1={getX(ovStart.candleIndex)}
                        y1={getY(ovStart.price)}
                        x2={getX(ovEnd.candleIndex)}
                        y2={getY(ovEnd.price)}
                        stroke={chartTheme.elliottWaves.xWaveColor}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    );
                  })}
                  {sc.vertices.map((v, vIdx) => {
                    const ovX = getX(v.candleIndex);
                    const ovY = getY(v.price);
                    if (
                      ovX < plotLeftBound - 14 ||
                      ovX > plotRightBound + 14 ||
                      ovY < plotTopBound - 14 ||
                      ovY > plotBottomBound + 14
                    ) {
                      return null;
                    }
                    return (
                      <g key={`ov-${sc.id}-${vIdx}`}>
                        <circle cx={ovX} cy={ovY} r={isCompactChart ? 2.8 : 3.5} fill={sc.color} stroke="#080d1a" strokeWidth="1" />
                        <text
                          x={ovX}
                          y={ovY - (isCompactChart ? 6 : 8)}
                          textAnchor="middle"
                          fill={sc.color}
                          fontSize={isCompactChart ? '8.5' : '10'}
                          fontWeight="700"
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                        >
                          {v.label}
                        </text>
                      </g>
                    );
                  })}
                  {lastV && !isCompactChart && isLastVInPlot && (
                    <text
                      x={Math.min(plotRightBound - 6, lastVX + 10)}
                      y={lastVY + 4}
                      fill={sc.color}
                      fontSize={isTabletChart ? '9' : '10'}
                      fontWeight="600"
                    >
                      {sc.name.split('(')[0].trim()}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* Independent Analytical Layers for Non-Active Scenarios (PRZ, TMV, Fib, Targets, Expected Path, Pattern Guides) */}
          {secondaryScenarioOverlays.length > 0 && (
            <g data-testid="chart-secondary-scenario-layers" pointerEvents="none">
              {secondaryScenarioOverlays.map(({ scenario: sc, flags, report, fibTimeZoneReport: scFibTz }) => {
                const plotTop = padding.top;
                const plotBottom = height - bottomReserved;
                const endX = width - padding.right;
                const scColor = sc.color || '#38bdf8';
                const scShort = sc.name.split('(')[0].trim();
                const lastV = sc.vertices[sc.vertices.length - 1];
                const anchorX = Math.max(
                  padding.left + 8,
                  Math.min(endX - 110, getX(lastV.candleIndex))
                );
                const bandW = Math.max(64, endX - anchorX);
                const primaryPrz = report.przZones.find(z => z.isPrimary) || report.przZones[0];
                const primaryTmv = report.tmvZones?.find(z => z.isPrimary) || report.tmvZones?.[0];

                return (
                  <g key={`sec-layers-${sc.id}`} opacity="0.88">
                    {flags.prz && primaryPrz && (() => {
                      const rawTop = getY(primaryPrz.highPrice);
                      const rawBot = getY(primaryPrz.lowPrice);
                      const yTop = Math.max(plotTop + 2, Math.min(plotBottom - 8, rawTop));
                      const yBot = Math.max(yTop + 8, Math.min(plotBottom - 2, rawBot));
                      const h = Math.max(8, yBot - yTop);
                      return (
                        <g>
                          <rect
                            x={anchorX}
                            y={yTop}
                            width={bandW}
                            height={h}
                            rx="3"
                            fill={hexToRgba(scColor, 0.11)}
                            stroke={scColor}
                            strokeWidth="1.1"
                            strokeDasharray="5 3"
                          />
                          {!isCompactChart && (
                            <text
                              x={endX - 6}
                              y={Math.max(plotTop + 11, yTop + 11)}
                              textAnchor="end"
                              fill={scColor}
                              fontSize="8.5"
                              fontWeight="700"
                            >
                              {scShort} · PRZ {primaryPrz.lowPrice.toLocaleString()}–{primaryPrz.highPrice.toLocaleString()}
                            </text>
                          )}
                        </g>
                      );
                    })()}

                    {flags.tmv && primaryTmv && (() => {
                      const rawTop = getY(primaryTmv.highPrice);
                      const rawBot = getY(primaryTmv.lowPrice);
                      const yTop = Math.max(plotTop + 2, Math.min(plotBottom - 8, rawTop));
                      const yBot = Math.max(yTop + 8, Math.min(plotBottom - 2, rawBot));
                      const idealY = Math.max(plotTop + 4, Math.min(plotBottom - 4, getY(primaryTmv.ideal100Price)));
                      return (
                        <g>
                          <rect
                            x={anchorX}
                            y={yTop}
                            width={bandW}
                            height={Math.max(8, yBot - yTop)}
                            rx="3"
                            fill={hexToRgba(scColor, 0.08)}
                            stroke={scColor}
                            strokeWidth="1"
                            strokeDasharray="6 3"
                          />
                          <line
                            x1={anchorX}
                            y1={idealY}
                            x2={endX}
                            y2={idealY}
                            stroke={scColor}
                            strokeWidth="1.35"
                            strokeDasharray="7 3"
                          />
                          {!isCompactChart && (
                            <text
                              x={anchorX + 6}
                              y={Math.max(plotTop + 11, idealY - 4)}
                              fill={scColor}
                              fontSize="8.5"
                              fontWeight="700"
                            >
                              {scShort} · TMV {primaryTmv.ideal100Price.toLocaleString()}
                            </text>
                          )}
                        </g>
                      );
                    })()}

                    {flags.fibLayers &&
                      (report.extensionLayers || [])
                        .filter(l => l.tier === 'PRIMARY' || l.tier === 'TMV')
                        .slice(0, 3)
                        .map(layer => {
                          const ly = getY(layer.price);
                          if (ly < plotTop + 4 || ly > plotBottom - 4) return null;
                          return (
                            <g key={`sec-fib-${sc.id}-${layer.id}`}>
                              <line
                                x1={anchorX}
                                y1={ly}
                                x2={endX}
                                y2={ly}
                                stroke={scColor}
                                strokeWidth="1"
                                strokeDasharray="4 4"
                                strokeOpacity="0.72"
                              />
                              {!isCompactChart && (
                                <text
                                  x={anchorX + 6}
                                  y={Math.max(plotTop + 10, ly - 3)}
                                  fill={scColor}
                                  fontSize="8.5"
                                  fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                >
                                  {scShort} · {layer.ratioLabel} ({layer.price.toLocaleString()})
                                </text>
                              )}
                            </g>
                          );
                        })}

                    {flags.fibTimeZones && scFibTz && (() => {
                      const anchorXPos = getX(scFibTz.anchorCandleIndex);
                      const plotH = Math.max(24, plotBottom - plotTop);
                      const baseColW = Math.max(4, Math.min(14, usableWidth / Math.max(12, svgTotalSpan)));
                      return (
                        <g data-testid={`sec-fib-timezone-${sc.id}`} opacity="0.82">
                          {anchorXPos >= padding.left - 4 && anchorXPos <= endX + 4 && (
                            <line
                              x1={anchorXPos}
                              y1={plotTop + 14}
                              x2={anchorXPos}
                              y2={plotBottom - 8}
                              stroke={scColor}
                              strokeOpacity="0.48"
                              strokeWidth="1"
                              strokeDasharray="2 3"
                            />
                          )}
                          {scFibTz.zones.slice(0, 6).map((zone, zIdx) => {
                            const zx = getX(zone.targetCandleIndex);
                            if (zx < padding.left - 6 || zx > endX + 6) return null;
                            const halfW = baseColW * (zone.isGoldenConfluence ? 0.95 : 0.65);
                            const badgeY = plotTop + 22 + (zIdx % 2) * 15;
                            return (
                              <g key={`sec-ftz-${sc.id}-${zone.id}`}>
                                <rect
                                  x={zx - halfW}
                                  y={plotTop}
                                  width={halfW * 2}
                                  height={plotH}
                                  fill={hexToRgba(scColor, zone.isGoldenConfluence ? 0.1 : 0.05)}
                                />
                                <line
                                  x1={zx}
                                  y1={badgeY + 11}
                                  x2={zx}
                                  y2={plotBottom - 10}
                                  stroke={scColor}
                                  strokeWidth={zone.isGoldenConfluence ? '1.25' : '0.9'}
                                  strokeDasharray={zone.isGoldenConfluence ? '5 3' : '3 4'}
                                  strokeOpacity="0.72"
                                />
                                {!isCompactChart && (
                                  <text
                                    x={Math.max(padding.left + 6, Math.min(endX - 6, zx))}
                                    y={badgeY + 9}
                                    textAnchor="middle"
                                    fill={scColor}
                                    fontSize="8"
                                    fontWeight="700"
                                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                                  >
                                    {scShort} · {zone.ratioLabel}
                                  </text>
                                )}
                              </g>
                            );
                          })}
                        </g>
                      );
                    })()}

                    {flags.targets &&
                      (report.targets.length ? report.targets : sc.targets).slice(0, 4).map(tgt => {
                        const ty = getY(tgt.price);
                        if (ty < plotTop + 4 || ty > plotBottom - 4) return null;
                        const col = tgt.isInvalidation ? '#fb7185' : scColor;
                        return (
                          <g key={`sec-tgt-${sc.id}-${tgt.id}`}>
                            <line
                              x1={padding.left + 8}
                              y1={ty}
                              x2={endX}
                              y2={ty}
                              stroke={col}
                              strokeWidth="1"
                              strokeDasharray={tgt.isInvalidation ? '5 3' : '2 3'}
                              strokeOpacity="0.72"
                            />
                            {!isCompactChart && (
                              <text
                                x={endX - 6}
                                y={Math.max(plotTop + 10, ty - 3)}
                                textAnchor="end"
                                fill={col}
                                fontSize="8.5"
                                fontFamily="JetBrains Mono, Vazirmatn, monospace"
                              >
                                {scShort} · {tgt.isInvalidation ? 'ابطال' : tgt.ratioLabel} {tgt.price.toLocaleString()}
                              </text>
                            )}
                          </g>
                        );
                      })}

                    {flags.expectedPath && sc.vertices.length >= 2 && (() => {
                      const plan =
                        report.expectedPathPlan ||
                        BahariExpectedPathEngine.buildExpectedPath(sc, candles, parentRole);
                      if (!plan || plan.points.length < 2) return null;

                      const maxIdx = Math.max(1, candles.length - 1);
                      const rawSx =
                        Number.isFinite(lastV.timestamp) && lastV.timestamp > 0
                          ? getTimestampX(lastV.timestamp)
                          : getX(Math.max(0, Math.min(maxIdx, lastV.candleIndex)));
                      const sx = Math.max(padding.left + 6, Math.min(endX - 42, rawSx));
                      const usableW = Math.max(1, endX - padding.left);
                      const availRight = Math.max(36, endX - sx - 10);
                      const legCount = plan.points.length - 1;
                      const desiredRatio = legCount >= 4 ? 0.28 : legCount === 3 ? 0.24 : 0.21;
                      const effectiveSpanX = Math.min(availRight, Math.max(84, usableW * desiredRatio));

                      const clampedPts = plan.points.map(pt => ({
                        x: Math.max(padding.left + 4, Math.min(endX - 6, sx + pt.relativeTime * effectiveSpanX)),
                        y: Math.max(plotTop + 12, Math.min(plotBottom - 12, getY(pt.price))),
                        label: pt.label,
                        phaseKind: pt.phaseKind,
                        ratioLabel: pt.ratioLabel,
                        price: pt.price
                      }));

                      const curSegs: string[] = [];
                      const transSegs: string[] = [];
                      for (let i = 1; i < clampedPts.length; i++) {
                        const a = clampedPts[i - 1];
                        const b = clampedPts[i];
                        const seg = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
                        if (b.phaseKind === 'POST_PATTERN_TRANSITION') transSegs.push(seg);
                        else curSegs.push(seg);
                      }

                      const tip = clampedPts[clampedPts.length - 1];
                      const prevTip = clampedPts[clampedPts.length - 2];
                      const angleRad = Math.atan2(tip.y - prevTip.y, tip.x - prevTip.x);
                      const arrowLen = 6.5;
                      const arrowLeftX = tip.x - arrowLen * Math.cos(angleRad - Math.PI / 6);
                      const arrowLeftY = tip.y - arrowLen * Math.sin(angleRad - Math.PI / 6);
                      const arrowRightX = tip.x - arrowLen * Math.cos(angleRad + Math.PI / 6);
                      const arrowRightY = tip.y - arrowLen * Math.sin(angleRad + Math.PI / 6);
                      const arrowPath = `M ${arrowLeftX.toFixed(1)} ${arrowLeftY.toFixed(1)} L ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${arrowRightX.toFixed(1)} ${arrowRightY.toFixed(1)}`;
                      const scConf = Math.max(20, Math.min(98, Math.round(sc.confidenceScore || 65)));

                      return (
                        <g>
                          {curSegs.length > 0 && (
                            <path
                              d={curSegs.join(' ')}
                              fill="none"
                              stroke={scColor}
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeDasharray="6 4"
                            />
                          )}
                          {transSegs.length > 0 && (
                            <path
                              d={transSegs.join(' ')}
                              fill="none"
                              stroke={scColor}
                              strokeWidth="1.65"
                              strokeOpacity="0.82"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeDasharray="3 4"
                            />
                          )}
                          {clampedPts.slice(1, -1).map((pt, idx) => (
                            <circle
                              key={`sec-exp-pt-${sc.id}-${idx}`}
                              cx={pt.x}
                              cy={pt.y}
                              r="2.1"
                              fill={isLightChartBg ? '#ffffff' : '#0b1222'}
                              stroke={scColor}
                              strokeWidth="1.25"
                            />
                          ))}
                          <path
                            d={arrowPath}
                            fill="none"
                            stroke={scColor}
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <circle cx={tip.x} cy={tip.y} r="2.6" fill={scColor} stroke="#ffffff" strokeWidth="1" />
                          {!isCompactChart && (
                            <text
                              x={Math.max(padding.left + 8, Math.min(endX - 8, tip.x - 4))}
                              y={tip.y - 10 >= plotTop + 10 ? tip.y - 9 : tip.y + 14}
                              textAnchor="end"
                              fill={scColor}
                              fontSize="8.5"
                              fontWeight="700"
                            >
                              {scShort} · {tip.label} ({scConf}%)
                            </text>
                          )}
                        </g>
                      );
                    })()}

                    {flags.patternGuides && sc.vertices.length >= 3 && (() => {
                      const verts = sc.vertices;
                      if ((sc.patternType === 'TRIANGLE_CONVERGING' || sc.patternType === 'TRIANGLE_EXPANDING') && verts.length >= 5) {
                        const vA = verts[1];
                        const vB = verts[2];
                        const vC = verts[3];
                        const vD = verts[4];
                        return (
                          <g opacity="0.72">
                            <line
                              x1={getX(vA.candleIndex)}
                              y1={getY(vA.price)}
                              x2={getX(vC.candleIndex)}
                              y2={getY(vC.price)}
                              stroke={scColor}
                              strokeWidth="1.2"
                              strokeDasharray="4 3"
                            />
                            <line
                              x1={getX(vB.candleIndex)}
                              y1={getY(vB.price)}
                              x2={getX(vD.candleIndex)}
                              y2={getY(vD.price)}
                              stroke={scColor}
                              strokeWidth="1.2"
                              strokeDasharray="4 3"
                            />
                          </g>
                        );
                      }
                      const v0 = verts[0];
                      const v1 = verts[1];
                      const x0 = getX(v0.candleIndex);
                      const y0 = getY(v0.price);
                      const xEnd = getX(lastV.candleIndex) + 12;
                      return (
                        <g opacity="0.65">
                          <line x1={x0} y1={y0} x2={xEnd} y2={y0} stroke={scColor} strokeWidth="1" strokeDasharray="4 3" />
                          <line
                            x1={getX(v1.candleIndex)}
                            y1={getY(v1.price)}
                            x2={xEnd}
                            y2={getY(v1.price)}
                            stroke={scColor}
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                        </g>
                      );
                    })()}
                  </g>
                );
              })}
            </g>
          )}

          {/* Hovered / Externally Highlighted Wave Leg Candle-Window Preview Band */}
          {(() => {
            const activeLegIdx = hoveredLeg ?? effectiveHighlightedLegIndex ?? validatorHighlightLeg;
            if (activeLegIdx === null || activeLegIdx === undefined) return null;
            const vA = activeScenario.vertices[activeLegIdx];
            const vB = activeScenario.vertices[activeLegIdx + 1];
            if (!vA || !vB) return null;
            const sIdx = Math.min(vA.candleIndex, vB.candleIndex);
            const eIdx = Math.max(vA.candleIndex, vB.candleIndex);
            const rx = getX(sIdx);
            const rw = Math.max(8, getX(eIdx) - rx);
            return (
              <rect
                x={rx}
                y={padding.top}
                width={rw}
                height={Math.max(0, height - padding.top - bottomReserved)}
                fill={scenarioColor}
                fillOpacity="0.08"
                stroke={scenarioColor}
                strokeOpacity="0.32"
                strokeWidth="1"
                pointerEvents="none"
              />
            );
          })()}

          {/* Fibonacci Time Zone Cyclical Turning-Point Overlay for Future Wave Legs */}
          {effectiveShowFibTimeZones && fibTimeZoneReport && (() => {
            const plotTop = padding.top;
            const plotBottom = height - bottomReserved;
            const plotH = Math.max(24, plotBottom - plotTop);
            const endX = width - padding.right;
            const anchorX = getX(fibTimeZoneReport.anchorCandleIndex);
            const lastBarX = getX(Math.max(0, candles.length - 1));
            const futureRegionW = endX - lastBarX;
            const baseColW = Math.max(5, Math.min(18, usableWidth / Math.max(12, svgTotalSpan)));

            return (
              <g data-testid="chart-fib-timezone-overlay" clipPath="url(#chartPlotClip)">
                {/* Future Time Horizon Backdrop Right of Latest Candle */}
                {futureRegionW > 8 && lastBarX < endX && (
                  <g pointerEvents="none">
                    <rect
                      x={Math.max(padding.left, lastBarX)}
                      y={plotTop}
                      width={Math.max(4, endX - Math.max(padding.left, lastBarX))}
                      height={plotH}
                      fill={isLightChartBg ? '#e2e8f0' : '#0f172a'}
                      fillOpacity={isLightChartBg ? '0.45' : '0.36'}
                    />
                    <line
                      x1={lastBarX}
                      y1={plotTop}
                      x2={lastBarX}
                      y2={plotBottom}
                      stroke={isLightChartBg ? '#0284c7' : '#38bdf8'}
                      strokeOpacity="0.45"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                    />
                    {!isCompactChart && futureRegionW > 72 && (
                      <text
                        x={Math.min(endX - 8, lastBarX + 8)}
                        y={plotTop + 14}
                        fill={isLightChartBg ? '#0369a1' : '#7dd3fc'}
                        fillOpacity="0.82"
                        fontSize="8.5"
                        fontWeight="700"
                      >
                        افق چرخش‌های زمانی آتی →
                      </text>
                    )}
                  </g>
                )}

                {/* Pivot Anchor Baseline */}
                {anchorX >= padding.left - 4 && anchorX <= endX + 4 && (
                  <g pointerEvents="none">
                    <line
                      x1={anchorX}
                      y1={plotTop + 16}
                      x2={anchorX}
                      y2={plotBottom - 8}
                      stroke={isLightChartBg ? '#64748b' : '#94a3b8'}
                      strokeOpacity="0.52"
                      strokeWidth="1.15"
                      strokeDasharray="2 3"
                    />
                    <rect
                      x={Math.max(padding.left + 2, Math.min(endX - 66, anchorX - 31))}
                      y={plotTop + 4}
                      width="62"
                      height="16"
                      rx="4"
                      fill={isLightChartBg ? '#ffffff' : '#091020'}
                      stroke={isLightChartBg ? '#94a3b8' : '#64748b'}
                      strokeWidth="0.9"
                    />
                    <text
                      x={Math.max(padding.left + 33, Math.min(endX - 35, anchorX))}
                      y={plotTop + 15}
                      textAnchor="middle"
                      fill={isLightChartBg ? '#0f172a' : '#cbd5e1'}
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, Vazirmatn, monospace"
                    >
                      مبنا {fibTimeZoneReport.anchorVertexLabel}
                    </text>
                  </g>
                )}

                {/* Individual Fibonacci Time Zone Turning Corridors */}
                {fibTimeZoneReport.zones.map((zone, zIdx) => {
                  const zx = getX(zone.targetCandleIndex);
                  if (zx < padding.left - 8 || zx > endX + 8) return null;
                  const isHovered = hoveredFibTzId === zone.id;
                  const isGolden = zone.zoneKind === 'GOLDEN_CYCLE';
                  const isSeq = zone.zoneKind === 'FIB_SEQUENCE';
                  const accent = isLightChartBg
                    ? (isGolden ? '#d97706' : isSeq ? '#0284c7' : '#0d9488')
                    : (isGolden ? '#fbbf24' : isSeq ? '#22d3ee' : '#2dd4bf');
                  const gradFill = isGolden ? 'url(#fibTzGoldenGrad)' : 'url(#fibTzCyanGrad)';
                  const halfW = baseColW * (zone.isGoldenConfluence ? 1.25 : 0.85);
                  const tierY = plotTop + 24 + (zIdx % 2) * 18;
                  const badgeW = isCompactChart ? 40 : 54;
                  const badgeX = Math.max(padding.left + 2, Math.min(endX - badgeW - 2, zx - badgeW / 2));
                  const legBadgeW = Math.min(112, Math.max(66, zone.waveLegLabelFa.length * 5.2 + 16));
                  const legBadgeX = Math.max(padding.left + 2, Math.min(endX - legBadgeW - 2, zx - legBadgeW / 2));
                  const legBadgeY = plotBottom - 22 - (zIdx % 2) * 17;

                  return (
                    <g
                      key={zone.id}
                      onMouseEnter={() => setHoveredFibTzId(zone.id)}
                      onMouseLeave={() => setHoveredFibTzId(prev => (prev === zone.id ? null : prev))}
                      style={{ pointerEvents: 'auto', animationDelay: `${Math.min(zIdx * 55, 330)}ms` }}
                      className="cursor-pointer fei-tz-corridor-enter"
                      opacity={hoveredFibTzId && !isHovered ? 0.35 : 1}
                    >
                      {/* Vertical Harmonic Turning Corridor */}
                      <rect
                        x={zx - halfW}
                        y={plotTop}
                        width={halfW * 2}
                        height={plotH}
                        fill={gradFill}
                        opacity={isHovered ? 1 : 0.72}
                        style={{ transition: 'opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                      />
                      <line
                        x1={zx}
                        y1={tierY + 15}
                        x2={zx}
                        y2={legBadgeY}
                        stroke={accent}
                        strokeWidth={isHovered ? '2' : zone.isGoldenConfluence ? '1.5' : '1.05'}
                        strokeDasharray={zone.isGoldenConfluence ? '6 2.5' : '3 4'}
                        strokeOpacity={isHovered ? 0.98 : 0.78}
                        className={zone.isGoldenConfluence && !isHovered ? 'fei-fib-line-flow' : ''}
                      />
                      {/* Bahari Golden-Time Confluence Diamond Marker */}
                      {zone.isGoldenConfluence && (
                        <polygon
                          points={`${zx},${tierY + 22} ${zx + 4.5},${tierY + 26.5} ${zx},${tierY + 31} ${zx - 4.5},${tierY + 26.5}`}
                          fill={accent}
                          stroke={isLightChartBg ? '#ffffff' : '#091020'}
                          strokeWidth="1"
                          className="fei-tz-golden-pulse"
                        />
                      )}

                      {/* Ratio Pill at Top */}
                      <rect
                        x={badgeX}
                        y={tierY}
                        width={badgeW}
                        height="17"
                        rx="5"
                        fill={isLightChartBg ? (isGolden ? '#fffbeb' : '#f0f9ff') : (isGolden ? '#451a03' : '#082f49')}
                        fillOpacity="0.96"
                        stroke={accent}
                        strokeWidth={isHovered ? '1.4' : zone.isGoldenConfluence ? '1.15' : '0.9'}
                      />
                      <text
                        x={badgeX + badgeW / 2}
                        y={tierY + 11.5}
                        textAnchor="middle"
                        fill={isLightChartBg ? (isGolden ? '#92400e' : '#0369a1') : (isGolden ? '#fde68a' : '#a5f3fc')}
                        fontSize={isCompactChart ? '8' : '9'}
                        fontWeight="800"
                        fontFamily="JetBrains Mono, Vazirmatn, monospace"
                      >
                        {zone.ratioLabel}
                      </text>

                      {/* Target Future Wave Leg Label at Bottom */}
                      {!isCompactChart && (
                        <g pointerEvents="none">
                          <rect
                            x={legBadgeX}
                            y={legBadgeY}
                            width={legBadgeW}
                            height="16"
                            rx="4"
                            fill={isLightChartBg ? '#ffffff' : '#091020'}
                            fillOpacity="0.94"
                            stroke={accent}
                            strokeOpacity="0.65"
                            strokeWidth="0.85"
                          />
                          <text
                            x={legBadgeX + legBadgeW / 2}
                            y={legBadgeY + 11}
                            textAnchor="middle"
                            fill={isLightChartBg ? '#0f172a' : '#e2e8f0'}
                            fontSize="8.2"
                            fontWeight="700"
                          >
                            {zone.waveLegLabelFa}
                          </text>
                        </g>
                      )}

                      {/* Turning-Point Diamond Anchor */}
                      <polygon
                        points={`${zx},${plotTop + plotH * 0.5 - 4.5} ${zx + 4.5},${plotTop + plotH * 0.5} ${zx},${plotTop + plotH * 0.5 + 4.5} ${zx - 4.5},${plotTop + plotH * 0.5}`}
                        fill={accent}
                        stroke={isLightChartBg ? '#ffffff' : '#020617'}
                        strokeWidth="1"
                      />

                      {/* Interactive Hover Tooltip */}
                      {isHovered && (() => {
                        const tipW = Math.min(238, Math.max(150, usableWidth - 16));
                        const tipH = 54;
                        const tipX = Math.max(padding.left + 8, Math.min(endX - tipW - 8, zx - tipW / 2));
                        const tipY = Math.max(plotTop + 46, Math.min(plotBottom - tipH - 28, plotTop + plotH * 0.25));
                        const deltaText =
                          zone.barsFromLastCandle >= 0
                            ? `+${zone.barsFromLastCandle} کندل آتی`
                            : `${Math.abs(zone.barsFromLastCandle)} کندل قبل`;
                        return (
                          <g pointerEvents="none">
                            <rect
                              x={tipX}
                              y={tipY}
                              width={tipW}
                              height={tipH}
                              rx="7"
                              fill={isLightChartBg ? '#ffffff' : '#060c1a'}
                              fillOpacity="0.97"
                              stroke={accent}
                              strokeWidth="1.2"
                            />
                            <text
                              x={tipX + tipW - 10}
                              y={tipY + 16}
                              textAnchor="end"
                              fill={accent}
                              fontSize="9.5"
                              fontWeight="800"
                            >
                              {zone.waveLegLabelFa} · {zone.ratioLabel}
                            </text>
                            <text
                              x={tipX + 10}
                              y={tipY + 16}
                              fill={isLightChartBg ? '#334155' : '#cbd5e1'}
                              fontSize="8.8"
                              fontFamily="JetBrains Mono, Vazirmatn, monospace"
                            >
                              {zone.confidence}%
                            </text>
                            <text
                              x={tipX + tipW - 10}
                              y={tipY + 32}
                              textAnchor="end"
                              fill={isLightChartBg ? '#0f172a' : '#e2e8f0'}
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, Vazirmatn, monospace"
                            >
                              {deltaText} · {zone.estimatedDateLabelFa}
                            </text>
                            <text
                              x={tipX + tipW - 10}
                              y={tipY + 46}
                              textAnchor="end"
                              fill={isLightChartBg ? '#64748b' : '#94a3b8'}
                              fontSize="8"
                            >
                              {zone.isCycleSequenceConfluence ? 'هم‌گرایی سری فیبو' : zone.isGoldenConfluence ? 'نسبت طلایی سیکل' : 'تراز هارمونیک'}
                            </text>
                          </g>
                        );
                      })()}
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {/* Corrective Wave Geometry Guides (Triangle Wedges, Flat 0/A Thresholds, Zigzag Parallel Channel) — OFF by default, toggled per scenario */}
          {effectiveShowPatternGuides && (
            <g clipPath="url(#chartPlotClip)">
            {(() => {
            const verts = activeScenario.vertices;
            const pType = activeScenario.patternType;
            if (verts.length < 3) return null;
            const guideColor = chartTheme.analyticalLayers.patternGuideColor || scenarioColor;
            const guideOpacity = Math.max(0.25, Math.min(1, chartTheme.analyticalLayers.layerOpacity));

            // 1. Triangle Converging / Expanding Boundary Lines (A-C-E and B-D)
            if ((pType === 'TRIANGLE_CONVERGING' || pType === 'TRIANGLE_EXPANDING') && verts.length >= 5) {
              const vA = verts[1];
              const vB = verts[2];
              const vC = verts[3];
              const vD = verts[4];
              const vE = verts[5];
              const xA = getX(vA.candleIndex);
              const yA = getY(vA.price);
              const xB = getX(vB.candleIndex);
              const yB = getY(vB.price);
              const xC = getX(vC.candleIndex);
              const yC = getY(vC.price);
              const xD = getX(vD.candleIndex);
              const yD = getY(vD.price);
              const endIdxX = vE ? getX(vE.candleIndex) : Math.max(xC, xD) + 18;

              const acSlope = Math.abs(xC - xA) > 0.5 ? (yC - yA) / (xC - xA) : 0;
              const bdSlope = Math.abs(xD - xB) > 0.5 ? (yD - yB) / (xD - xB) : 0;
              const yAC_atEnd = yA + acSlope * (endIdxX - xA);
              const yBD_atEnd = yB + bdSlope * (endIdxX - xB);

              const polyPts = `${xA},${yA} ${endIdxX},${yAC_atEnd} ${endIdxX},${yBD_atEnd} ${xB},${yB}`;
              return (
                <g pointerEvents="none" data-testid="chart-triangle-geometry">
                  <polygon points={polyPts} fill={guideColor} fillOpacity={0.07 * guideOpacity} />
                  <line
                    x1={xA}
                    y1={yA}
                    x2={endIdxX}
                    y2={yAC_atEnd}
                    stroke={guideColor}
                    strokeWidth="1.3"
                    strokeOpacity={0.68 * guideOpacity}
                  />
                  <line
                    x1={xB}
                    y1={yB}
                    x2={endIdxX}
                    y2={yBD_atEnd}
                    stroke={guideColor}
                    strokeWidth="1.3"
                    strokeOpacity={0.68 * guideOpacity}
                  />
                </g>
              );
            }

            // 2. Flat Patterns (Regular / Expanded / Running): Reference lines at Origin (0) & Wave A End
            if (pType === 'FLAT_REGULAR' || pType === 'FLAT_EXPANDED' || pType === 'FLAT_RUNNING') {
              const v0 = verts[0];
              const vA = verts[1];
              const vB = verts[2];
              const vLast = verts[verts.length - 1];
              const x0 = getX(v0.candleIndex);
              const y0 = getY(v0.price);
              const xA = getX(vA.candleIndex);
              const yA = getY(vA.price);
              const xEnd = Math.max(getX(vLast.candleIndex), getX(vB.candleIndex)) + 12;
              const lenA = Math.abs(vA.price - v0.price);
              const bRetPct = lenA > 0 ? Math.round((Math.abs(vB.price - vA.price) / lenA) * 100) : 0;

              return (
                <g pointerEvents="none" data-testid="chart-flat-geometry">
                  <line
                    x1={x0}
                    y1={y0}
                    x2={xEnd}
                    y2={y0}
                    stroke={guideColor}
                    strokeWidth="1.1"
                    strokeOpacity={0.58 * guideOpacity}
                  />
                  <line
                    x1={xA}
                    y1={yA}
                    x2={xEnd}
                    y2={yA}
                    stroke={chartTheme.analyticalLayers.tmvColor || guideColor}
                    strokeWidth="1.1"
                    strokeOpacity={0.52 * guideOpacity}
                  />
                  {!isCompactChart && (
                    <text
                      x={xEnd - 4}
                      y={y0 - 4}
                      textAnchor="end"
                      fill={guideColor}
                      fontSize="9"
                      fontFamily="JetBrains Mono, Vazirmatn, monospace"
                      opacity={0.85 * guideOpacity}
                    >
                      100% Ref · B={bRetPct}%
                    </text>
                  )}
                </g>
              );
            }

            // 3. Zigzag Corrective Channel (0 -> B baseline + parallel projection through A)
            if (pType === 'ZIGZAG' && verts.length >= 3) {
              const v0 = verts[0];
              const vA = verts[1];
              const vB = verts[2];
              const vC = verts[3];
              const x0 = getX(v0.candleIndex);
              const y0 = getY(v0.price);
              const xA = getX(vA.candleIndex);
              const yA = getY(vA.price);
              const xB = getX(vB.candleIndex);
              const yB = getY(vB.price);
              const xEnd = vC ? getX(vC.candleIndex) : xB + 20;
              const dx = xB - x0;
              if (Math.abs(dx) > 1) {
                const slope = (yB - y0) / dx;
                const yBaseAtA = y0 + slope * (xA - x0);
                const offset = yA - yBaseAtA;
                const yBaseEnd = y0 + slope * (xEnd - x0);
                const yParStart = y0 + offset;
                const yParEnd = yBaseEnd + offset;
                return (
                  <g pointerEvents="none" data-testid="chart-zigzag-channel">
                    <line
                      x1={x0}
                      y1={y0}
                      x2={xEnd}
                      y2={yBaseEnd}
                      stroke={guideColor}
                      strokeWidth="1.1"
                      strokeOpacity={0.48 * guideOpacity}
                    />
                    <line
                      x1={x0}
                      y1={yParStart}
                      x2={xEnd}
                      y2={yParEnd}
                      stroke={guideColor}
                      strokeWidth="1.1"
                      strokeOpacity={0.48 * guideOpacity}
                    />
                  </g>
                );
              }
            }
            return null;
          })()}
            </g>
          )}

          {/* Active Scenario Wave Leg Segments (3-Layer Neon Fractal Tubes with Zoom-Invariant pathLength=100 Draw-On) */}
          <g
            key={`neon-active-waves-${activeScenario.id}-${timeframe}-${activeScenario.patternType}-${activeScenario.direction}`}
            clipPath="url(#chartPlotClip)"
            data-testid="chart-active-neon-waves"
          >
          {activeScenario.vertices.length >= 2 &&
            activeScenario.vertices.slice(0, -1).map((vStart, legIdx) => {
              const vEnd = activeScenario.vertices[legIdx + 1];
              const x1 = getX(vStart.candleIndex);
              const y1 = getY(vStart.price);
              const x2 = getX(vEnd.candleIndex);
              const y2 = getY(vEnd.price);
              const isLegHovered =
                hoveredLeg === legIdx ||
                effectiveHighlightedLegIndex === legIdx ||
                validatorHighlightLeg === legIdx;
              const candleSpan = Math.abs(vEnd.candleIndex - vStart.candleIndex) + 1;
              const endLbl = (vEnd.label || '').trim().toUpperCase();
              const startLbl = (vStart.label || '').trim().toUpperCase();
              const cleanEndLbl = endLbl.replace(/[()VW\[\]\s]/g, '');
              const isXWaveLeg =
                endLbl === 'X' ||
                endLbl === 'XX' ||
                endLbl === 'X1' ||
                endLbl === 'X2' ||
                (activeScenario.patternType === 'COMPLEX_COMBINATION' &&
                  legIdx === 1 &&
                  startLbl === 'W');
              const isSeqCorrectiveLeg =
                !isXWaveLeg &&
                Boolean(activeScenario.metadata?.sequenceKind) &&
                ['A', 'B', 'C', 'D', 'E', 'W', 'Y', 'Z'].includes(cleanEndLbl);
              const legStrokeColor = isXWaveLeg
                ? chartTheme.elliottWaves.xWaveColor
                : isSeqCorrectiveLeg
                ? chartTheme.elliottWaves.correctiveColor
                : scenarioColor;
              const isDimmedByHover = Boolean(
                hoveredTraceData && hoveredTraceData.scenario.id !== activeScenario.id
              );
              const legDelayMs = Math.min(legIdx * 90, 620);
              const baseAuraOpacity = isLightChartBg
                ? isLegHovered
                  ? 0.34
                  : 0.17
                : isLegHovered
                ? 0.56
                : 0.34;

              return (
                <g
                  key={`leg-${legIdx}`}
                  data-xwave-leg={isXWaveLeg ? 'true' : undefined}
                  data-corrective-leg={isSeqCorrectiveLeg ? 'true' : undefined}
                  data-testid={isXWaveLeg ? `chart-xwave-leg-${legIdx}` : undefined}
                  onMouseEnter={() => setHoveredLeg(legIdx)}
                  onMouseLeave={() => setHoveredLeg(null)}
                  onDoubleClick={e => {
                    if (
                      interactionMode !== 'EDIT' ||
                      repositionVertexIndex !== null ||
                      draggingVertexIndex !== null ||
                      draggingBottom ||
                      dragMovedRef.current ||
                      !onDoubleClickWaveLeg
                    ) {
                      return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    triggerDrillDown(legIdx);
                  }}
                  style={{ pointerEvents: 'auto' }}
                  className={onDoubleClickWaveLeg && interactionMode === 'EDIT' && repositionVertexIndex === null ? 'cursor-pointer' : ''}
                >
                  {/* Layer 1: Outer Neon Bloom Halo (zoom-invariant pathLength=100 sequential draw-on) */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    pathLength={100}
                    stroke={legStrokeColor}
                    strokeWidth={isLegHovered ? waveStrokeWidth + 8.5 : waveStrokeWidth + 5.2}
                    strokeOpacity={isDimmedByHover ? 0.08 : baseAuraOpacity}
                    strokeLinecap="round"
                    filter="url(#elliott-neon-line)"
                    pointerEvents="none"
                    className={`fei-neon-leg-draw fei-wave-segment ${isLegHovered ? 'fei-neon-aura-breathe' : ''}`}
                    style={{ animationDelay: `${legDelayMs}ms` }}
                  />
                  {isXWaveLeg && (
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      pathLength={100}
                      stroke={chartTheme.elliottWaves.xWaveColor}
                      strokeWidth={waveStrokeWidth + 6}
                      strokeOpacity={isLightChartBg ? 0.16 : 0.28}
                      strokeLinecap="round"
                      filter="url(#elliott-neon-line)"
                      pointerEvents="none"
                      className="fei-neon-leg-draw"
                      style={{ animationDelay: `${legDelayMs}ms` }}
                    />
                  )}
                  {/* Layer 2: Primary Luminous Neon Tube Stroke */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    pathLength={100}
                    stroke={legStrokeColor}
                    strokeWidth={isLegHovered ? waveStrokeWidth + 1.9 : isXWaveLeg ? waveStrokeWidth + 0.5 : waveStrokeWidth + 0.25}
                    strokeLinecap="round"
                    opacity={isDimmedByHover ? 0.32 : 1}
                    className="fei-neon-leg-draw fei-wave-segment"
                    style={{ animationDelay: `${legDelayMs}ms` }}
                  />
                  {/* Layer 3: Bright Inner Plasma Filament Core */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    pathLength={100}
                    stroke="#ffffff"
                    strokeWidth={Math.max(0.85, (isLegHovered ? waveStrokeWidth + 1.2 : waveStrokeWidth) * 0.34)}
                    strokeOpacity={isDimmedByHover ? 0.08 : isLightChartBg ? 0.35 : isLegHovered ? 0.85 : 0.58}
                    strokeLinecap="round"
                    pointerEvents="none"
                    className="fei-neon-leg-draw fei-wave-segment"
                    style={{ animationDelay: `${legDelayMs}ms` }}
                  />
                  {/* Layer 4: Subtle Flowing Neon Energy Pulse along Wave Trajectory */}
                  {!isDimmedByHover && (
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      pathLength={100}
                      stroke="#ffffff"
                      strokeWidth={isLegHovered ? 2.4 : 1.35}
                      strokeOpacity={isLightChartBg ? (isLegHovered ? 0.55 : 0.2) : isLegHovered ? 0.82 : 0.38}
                      strokeLinecap="round"
                      pointerEvents="none"
                      className="fei-neon-energy-flow"
                      style={{ animationDelay: `${legIdx * 240}ms` }}
                    />
                  )}
                  {effectiveShowPatternGuides && isXWaveLeg && hoveredLeg !== legIdx && (
                    <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2 - 11})`} pointerEvents="none">
                      <rect
                        x="-26"
                        y="-8"
                        width="52"
                        height="15"
                        rx="4"
                        fill="#1e1b4b"
                        fillOpacity="0.9"
                        stroke={chartTheme.elliottWaves.xWaveColor}
                        strokeOpacity="0.75"
                        strokeWidth="0.9"
                      />
                      <text
                        x="0"
                        y="2.5"
                        textAnchor="middle"
                        fill="#e9d5ff"
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, Vazirmatn, monospace"
                      >
                        X-Wave
                      </text>
                    </g>
                  )}
                  {/* Invisible thick hit target for easy hover & click drill-down */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="transparent"
                    strokeWidth="16"
                  />
                  {onDoubleClickWaveLeg && interactionMode === 'EDIT' && hoveredLeg === legIdx && (() => {
                    const tipW = Math.min(216, Math.max(120, usableWidth - 16));
                    const halfTip = tipW / 2;
                    const tipX = Math.max(padding.left + halfTip + 4, Math.min(width - padding.right - halfTip - 4, (x1 + x2) / 2));
                    const tipY = Math.max(padding.top + 14, Math.min(height - bottomReserved - 14, (y1 + y2) / 2 - 14));
                    return (
                      <g
                        transform={`translate(${tipX}, ${tipY})`}
                        pointerEvents="none"
                      >
                        <rect x={-halfTip} y="-11" width={tipW} height="20" rx="5" fill={isLightChartBg ? '#ffffff' : '#0f172a'} stroke={legStrokeColor} strokeWidth="1" />
                        <text x="0" y="3" textAnchor="middle" fill={isLightChartBg ? '#0f172a' : '#f8fafc'} fontSize={isCompactChart ? '8.5' : '9.5'} fontWeight="600">
                          {isXWaveLeg
                            ? `موج X (${candleSpan} کندل) · دابل‌کلیک: ${nextLowerValidTF || lowestValidTimeframe || timeframe}`
                            : nextLowerValidTF
                            ? `دابل‌کلیک: ${nextLowerValidTF} (${candleSpan} کندل)`
                            : `پایین‌ترین تایم‌فریم (${lowestValidTimeframe || timeframe})`}
                        </text>
                      </g>
                    );
                  })()}
                </g>
              );
            })}
          </g>

          {/* Refined Forecast Path (Neon Projected Trajectory + Wave Pivot Labels) */}
          {expectedPathData && (
            <g
              key={`expected-neon-${activeScenario.id}-${timeframe}`}
              clipPath="url(#chartPlotClip)"
              pointerEvents="none"
              data-testid="chart-expected-path-layer"
              className="fei-wave-enter"
            >
              <title>{`${expectedPathData.cadenceLabelFa} — ${expectedPathData.summaryFa}`}</title>
              {/* Luminous Neon Guide Halo with Delayed Draw-On */}
              <path
                d={expectedPathData.pathD}
                pathLength={100}
                fill="none"
                stroke={expectedPathData.strokeColor}
                strokeWidth="5.2"
                strokeOpacity={isLightChartBg ? Math.min(0.2, expectedPathData.haloOpacity * 0.75) : Math.min(0.36, expectedPathData.haloOpacity * 1.25)}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#elliott-neon-line)"
                className="fei-neon-leg-draw"
                style={{ animationDelay: `${Math.min(activeScenario.vertices.length * 80, 480)}ms` }}
              />
              {/* Active Pattern Remaining Legs (Crisp 6-4 Dash) */}
              {expectedPathData.currentPatternPathD && (
                <path
                  d={expectedPathData.currentPatternPathD}
                  fill="none"
                  stroke={expectedPathData.strokeColor}
                  strokeWidth="2.1"
                  strokeOpacity={Math.max(0.75, expectedPathData.coreOpacity)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="6 4"
                  className="fei-expected-flow"
                />
              )}
              {/* Post-Pattern C17 Transition / Thrust / Snapback Legs (Refined 3-4 Dotted Dash) */}
              {expectedPathData.postTransitionPathD && (
                <path
                  d={expectedPathData.postTransitionPathD}
                  fill="none"
                  stroke={expectedPathData.strokeColor}
                  strokeWidth="1.85"
                  strokeOpacity={Math.max(0.62, expectedPathData.coreOpacity * 0.9)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="3 4"
                  className="fei-expected-flow"
                />
              )}
              {/* Projected Turning-Point Pivot Dots + Collision-Safe Wave Labels */}
              {(() => {
                let lastLabelX = -Infinity;
                return expectedPathData.points.slice(1).map((pt, idx) => {
                  const fullIdx = idx + 1;
                  const isTip = fullIdx === expectedPathData.points.length - 1;
                  const prevPt = expectedPathData.points[fullIdx - 1];
                  const nextPt = expectedPathData.points[fullIdx + 1];
                  const isLocalPeak = nextPt
                    ? pt.y <= prevPt.y && pt.y <= nextPt.y
                    : pt.y <= prevPt.y;
                  const showLabel =
                    !isCompactChart &&
                    !isTip &&
                    pt.x - lastLabelX >= 17;
                  if (showLabel) lastLabelX = pt.x;
                  const labelY = isLocalPeak
                    ? Math.max(padding.top + 11, pt.y - 8)
                    : Math.min(height - bottomReserved - 6, pt.y + 13);
                  const labelFill = isLightChartBg ? '#0f172a' : '#e0f2fe';

                  return (
                    <g key={`exp-pt-${idx}`}>
                      <title>{`موج ${pt.label} · ${pt.price.toLocaleString()} (${pt.ratioLabel}) — ${pt.sessionRef}: ${pt.ruleNoteFa}`}</title>
                      {!isTip && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="2.4"
                          fill={isLightChartBg ? '#ffffff' : '#0b1222'}
                          stroke={expectedPathData.strokeColor}
                          strokeWidth="1.5"
                          opacity={Math.max(0.8, expectedPathData.coreOpacity)}
                        />
                      )}
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={labelY}
                          textAnchor="middle"
                          fill={labelFill}
                          fontSize="8.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                          opacity={Math.max(0.85, expectedPathData.coreOpacity)}
                        >
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                });
              })()}
              {/* Crisp Directional Arrowhead at Projected Terminal */}
              <path
                d={expectedPathData.arrowPath}
                fill="none"
                stroke={expectedPathData.strokeColor}
                strokeWidth="2"
                strokeOpacity={Math.min(1, expectedPathData.coreOpacity + 0.12)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Subtle Terminal Target Dot */}
              <circle
                cx={expectedPathData.tip.x}
                cy={expectedPathData.tip.y}
                r="5.2"
                fill={expectedPathData.strokeColor}
                fillOpacity={Math.min(0.26, expectedPathData.haloOpacity)}
                className="fei-expected-pulse"
              />
              <circle
                cx={expectedPathData.tip.x}
                cy={expectedPathData.tip.y}
                r="2.8"
                fill={expectedPathData.strokeColor}
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              {/* Compact Confidence & Forecast Path Badge (shown when projected tip is visible in plot) */}
              {(() => {
                const plotLeftBound = tvPlotGeom ? 0 : padding.left;
                const plotRightBound = tvPlotGeom ? tvPlotGeom.plotWidth : width - padding.right;
                const plotTopBound = tvPlotGeom ? 0 : padding.top;
                const plotBottomBound = tvPlotGeom ? tvPlotGeom.plotHeight : height - bottomReserved;
                if (
                  expectedPathData.tip.x < plotLeftBound - 20 ||
                  expectedPathData.tip.x > plotRightBound + 20 ||
                  expectedPathData.tip.y < plotTopBound - 20 ||
                  expectedPathData.tip.y > plotBottomBound + 20
                ) {
                  return null;
                }
                const badgeTextStr = isCompactChart
                  ? `${expectedPathData.seqBadgeShort || 'مسیر'} · ${expectedPathData.confidencePct}%`
                  : `مسیر الیوت (${expectedPathData.seqBadgeShort}) · ${expectedPathData.confidencePct}%`;
                const badgeW = isCompactChart ? 92 : Math.max(134, Math.min(180, badgeTextStr.length * 6.4 + 16));
                const badgeH = isCompactChart ? 16 : 18;
                const bx = Math.max(
                  plotLeftBound + 6,
                  Math.min(plotRightBound - badgeW - 6, expectedPathData.tip.x - badgeW)
                );
                const by =
                  expectedPathData.tip.y - 26 >= plotTopBound + 4
                    ? expectedPathData.tip.y - 23
                    : expectedPathData.tip.y + 10;
                const badgeBg = isLightChartBg ? 'rgba(255,255,255,0.92)' : 'rgba(9,17,34,0.88)';
                const badgeText = isLightChartBg ? '#0f172a' : '#e0f2fe';
                return (
                  <g opacity={Math.max(0.88, expectedPathData.coreOpacity)}>
                    <rect
                      x={bx}
                      y={by}
                      width={badgeW}
                      height={badgeH}
                      rx="6"
                      fill={badgeBg}
                      stroke={expectedPathData.strokeColor}
                      strokeOpacity="0.65"
                      strokeWidth="1"
                    />
                    <text
                      x={bx + badgeW / 2}
                      y={by + (isCompactChart ? 11 : 12)}
                      textAnchor="middle"
                      fill={badgeText}
                      fontSize={isCompactChart ? '8.5' : '9.5'}
                      fontWeight="700"
                    >
                      {badgeTextStr}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Projected Recursive Sub-Waves Layer (Toggled via "نمایش زیر امواج" — Neon Draw-On) */}
          {effectiveShowSubWaves && projectedSubwaves.length > 0 && (
            <g clipPath="url(#chartPlotClip)" pointerEvents="none" data-testid="chart-projected-subwaves-layer">
              {projectedSubwaves.map((sub, subIdx) => {
                const rawValidVerts = sub.vertices.filter(v => Number.isFinite(v.price) && v.price > 0);
                if (rawValidVerts.length < 2) return null;

                const rawPts = rawValidVerts.map((v, idx) => ({
                  x: Number.isFinite(v.timestamp) && v.timestamp > 0 ? getTimestampX(v.timestamp) : getX(v.candleIndex),
                  y: getY(v.price),
                  label: v.displayLabel,
                  idx
                }));

                // Only spread intra-bar subwaves when all vertices genuinely fall inside a single parent candle (never shift multi-bar waves when zoomed out)
                const firstX = rawPts[0].x;
                const lastX = rawPts[rawPts.length - 1].x;
                const rawSpanPx = Math.abs(lastX - firstX);
                const minBarIdx = Math.min(...rawValidVerts.map(v => v.candleIndex));
                const maxBarIdx = Math.max(...rawValidVerts.map(v => v.candleIndex));
                const isTrulyIntraBar = maxBarIdx - minBarIdx < 1;
                const approxBarWidthPx =
                  candles.length > 1
                    ? Math.max(3, Math.abs(getX(candles.length - 1) - getX(candles.length - 2)))
                    : 8;
                const intraBarSpanPx = Math.min(approxBarWidthPx * 0.72, Math.max(4, (rawPts.length - 1) * 2));
                const pts =
                  isTrulyIntraBar && rawSpanPx < 2 && rawPts.length > 2
                    ? rawPts.map((p, idx) => {
                        const frac = idx / Math.max(1, rawPts.length - 1);
                        const midX = (firstX + lastX) / 2;
                        return {
                          ...p,
                          x: midX - intraBarSpanPx / 2 + frac * intraBarSpanPx
                        };
                      })
                    : rawPts;

                const totalSpanPx = Math.abs(pts[pts.length - 1].x - pts[0].x);
                const polyPts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                const hasAnyMatchedSub = Boolean(
                  effectiveTreeHighlight &&
                    projectedSubwaves.some(s => matchTreeHighlightToSubwave(effectiveTreeHighlight, s).isSubMatched)
                );
                const subMatch = matchTreeHighlightToSubwave(effectiveTreeHighlight, sub);
                const isHighlightedSub = subMatch.isSubMatched;
                const focusedLegIdx = subMatch.matchedSubLegIndex;
                const isWholeSubHighlighted = isHighlightedSub && focusedLegIdx === null;
                const focusedLegStart =
                  focusedLegIdx !== null && focusedLegIdx >= 0 && focusedLegIdx + 1 < pts.length
                    ? pts[focusedLegIdx]
                    : null;
                const focusedLegEnd =
                  focusedLegIdx !== null && focusedLegIdx >= 0 && focusedLegIdx + 1 < pts.length
                    ? pts[focusedLegIdx + 1]
                    : null;
                const strokeOpacity = isWholeSubHighlighted
                  ? 1
                  : isHighlightedSub
                  ? 0.56
                  : hasAnyMatchedSub
                  ? 0.28
                  : sub.depth === 1
                  ? 0.9
                  : 0.72;
                const badgeFill = isLightChartBg ? '#ffffff' : '#060c1a';
                const badgeText = isLightChartBg ? '#0f172a' : '#f8fafc';
                const dotFill = isLightChartBg ? '#ffffff' : '#040814';
                const placedSubBadges: Array<{ x: number; y: number }> = [];
                const hideCrowdedDeepBadges = !isHighlightedSub && sub.depth >= 2 && totalSpanPx < 36;
                const subDelayMs = Math.min(subIdx * 75, 480);

                return (
                  <g
                    key={`proj-sub-${sub.id}-${timeframe}`}
                    className="fei-wave-segment"
                    opacity={hasAnyMatchedSub && !isHighlightedSub ? 0.45 : 1}
                  >
                    {/* Sub-Wave Neon Halo */}
                    <polyline
                      points={polyPts}
                      pathLength={100}
                      fill="none"
                      stroke={sub.color}
                      strokeWidth={isWholeSubHighlighted ? 8.2 : 5}
                      strokeOpacity={
                        isLightChartBg
                          ? isWholeSubHighlighted
                            ? 0.3
                            : 0.14
                          : isWholeSubHighlighted
                          ? 0.48
                          : 0.26
                      }
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter="url(#elliott-neon-line)"
                      className="fei-neon-subwave-draw fei-wave-segment"
                      style={{ animationDelay: `${subDelayMs}ms` }}
                    />
                    {/* Sub-Wave Crisp Core Line */}
                    <polyline
                      points={polyPts}
                      pathLength={sub.depth > 1 ? undefined : 100}
                      fill="none"
                      stroke={sub.color}
                      strokeWidth={isWholeSubHighlighted ? 2.9 : 1.9}
                      strokeOpacity={strokeOpacity}
                      strokeDasharray={sub.depth > 1 ? '4 2.5' : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={sub.depth > 1 ? 'fei-wave-enter fei-wave-segment' : 'fei-neon-subwave-draw fei-wave-segment'}
                      style={{ animationDelay: `${subDelayMs}ms` }}
                    />
                    {/* Sub-Wave Luminous Inner Filament (depth 1) */}
                    {sub.depth === 1 && (
                      <polyline
                        points={polyPts}
                        pathLength={100}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={isWholeSubHighlighted ? 1.15 : 0.7}
                        strokeOpacity={isLightChartBg ? 0.28 : isWholeSubHighlighted ? 0.72 : 0.42}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="fei-neon-subwave-draw"
                        style={{ animationDelay: `${subDelayMs}ms` }}
                      />
                    )}
                    {isWholeSubHighlighted && (
                      <polyline
                        points={polyPts}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="1.9"
                        strokeOpacity="0.65"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="fei-subwave-flow"
                      />
                    )}
                    {focusedLegStart && focusedLegEnd && (
                      <g pointerEvents="none" className="fei-fractal-focus-in">
                        <line
                          x1={focusedLegStart.x}
                          y1={focusedLegStart.y}
                          x2={focusedLegEnd.x}
                          y2={focusedLegEnd.y}
                          stroke={effectiveTreeHighlight?.color || sub.color}
                          strokeWidth="8.5"
                          strokeOpacity="0.38"
                          strokeLinecap="round"
                          filter="url(#elliott-wave-glow)"
                          className="fei-wave-segment"
                        />
                        <line
                          x1={focusedLegStart.x}
                          y1={focusedLegStart.y}
                          x2={focusedLegEnd.x}
                          y2={focusedLegEnd.y}
                          stroke={effectiveTreeHighlight?.color || sub.color}
                          strokeWidth="3.1"
                          strokeOpacity="1"
                          strokeLinecap="round"
                          className="fei-wave-segment"
                        />
                        <line
                          x1={focusedLegStart.x}
                          y1={focusedLegStart.y}
                          x2={focusedLegEnd.x}
                          y2={focusedLegEnd.y}
                          stroke="#ffffff"
                          strokeWidth="1.9"
                          strokeOpacity="0.72"
                          strokeLinecap="round"
                          className="fei-subwave-flow"
                        />
                      </g>
                    )}
                    {pts.map((p, vIdx) => {
                      const isVertexFocused =
                        isWholeSubHighlighted ||
                        (focusedLegIdx !== null && (vIdx === focusedLegIdx || vIdx === focusedLegIdx + 1));
                      const prevP = vIdx > 0 ? pts[vIdx - 1] : null;
                      const nextP = vIdx < pts.length - 1 ? pts[vIdx + 1] : null;
                      const isLocalPeak =
                        (prevP && p.y <= prevP.y && (!nextP || p.y <= nextP.y)) ||
                        (nextP && !prevP && p.y < nextP.y);
                      const plotLeftBound = tvPlotGeom ? 0 : padding.left;
                      const plotRightBound = tvPlotGeom ? tvPlotGeom.plotWidth : width - padding.right;
                      const plotTopBound = tvPlotGeom ? 0 : padding.top;
                      const plotBottomBound = tvPlotGeom ? tvPlotGeom.plotHeight : height - bottomReserved;
                      const isSubPointInPlot =
                        p.x >= plotLeftBound - 10 &&
                        p.x <= plotRightBound + 10 &&
                        p.y >= plotTopBound - 10 &&
                        p.y <= plotBottomBound + 10;
                      const labelOffsetY = isLocalPeak ? -12 : 13;
                      let ly = Math.max(plotTopBound + 10, Math.min(plotBottomBound - 10, p.y + labelOffsetY));
                      const lx = Math.max(plotLeftBound + 12, Math.min(plotRightBound - 12, p.x));

                      // Collision-safe badge placement for compressed low-TF subwaves
                      const hasBadgeCollision = placedSubBadges.some(
                        b => Math.abs(b.x - lx) < 20 && Math.abs(b.y - ly) < 13
                      );
                      if (hasBadgeCollision) {
                        const altY = Math.max(
                          plotTopBound + 10,
                          Math.min(plotBottomBound - 10, ly + (isLocalPeak ? -13 : 13))
                        );
                        ly = altY;
                      }
                      const stillCollides = placedSubBadges.some(
                        b => Math.abs(b.x - lx) < 18 && Math.abs(b.y - ly) < 12
                      );
                      const isEndpoint = vIdx === 0 || vIdx === pts.length - 1;
                      const showBadge =
                        isSubPointInPlot &&
                        (isVertexFocused || (!hideCrowdedDeepBadges && (!stillCollides || isEndpoint)));
                      if (showBadge) {
                        placedSubBadges.push({ x: lx, y: ly });
                      }

                      return (
                        <g key={`proj-sub-${sub.id}-v-${vIdx}`} className="fei-wave-segment">
                          {isVertexFocused && (
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="6.5"
                              fill={focusedLegIdx !== null ? effectiveTreeHighlight?.color || sub.color : sub.color}
                              fillOpacity="0.34"
                              className="fei-subwave-node-pulse"
                              style={{ animationDelay: `${Math.min(400, vIdx * 70)}ms` }}
                            />
                          )}
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={isVertexFocused ? 4 : sub.depth > 1 ? 2.2 : 2.8}
                            fill={dotFill}
                            stroke={focusedLegIdx !== null && isVertexFocused ? effectiveTreeHighlight?.color || sub.color : sub.color}
                            strokeWidth={isVertexFocused ? 2 : 1.35}
                            className="fei-wave-segment"
                          />
                          {showBadge && (
                            <g transform={`translate(${lx}, ${ly})`}>
                              <rect
                                x="-10"
                                y="-6.5"
                                width="20"
                                height="13"
                                rx="3"
                                fill={badgeFill}
                                fillOpacity={isVertexFocused ? 0.98 : 0.9}
                                stroke={focusedLegIdx !== null && isVertexFocused ? effectiveTreeHighlight?.color || sub.color : sub.color}
                                strokeOpacity={isVertexFocused ? 0.95 : 0.6}
                                strokeWidth={isVertexFocused ? 1.2 : 0.9}
                              />
                              <text
                                x="0"
                                y="2.5"
                                textAnchor="middle"
                                fill={badgeText}
                                fontSize="7.8"
                                fontWeight="800"
                                fontFamily="JetBrains Mono, Vazirmatn, monospace"
                              >
                                {p.label}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          )}

          {/* Cross-Timeframe Fractal Highlight + Path-Tracer + Ambient Candle Glow */}
          {effectiveTreeHighlight && treeHighlightMatch && (() => {
            const accent = effectiveTreeHighlight.color || '#22d3ee';
            const plotH = Math.max(20, height - padding.top - bottomReserved);
            const approxSlotW =
              visSpan > 0 ? (width - padding.left - padding.right) / Math.max(1, visSpan) : 12;
            const liveSlotW =
              treeHighlightMatch.startIndex + 1 < candles.length
                ? Math.max(4, Math.abs(getX(treeHighlightMatch.startIndex + 1) - getX(treeHighlightMatch.startIndex)))
                : approxSlotW;
            const candleBoxW = Math.max(6, Math.min(30, liveSlotW * 0.82));
            const halfSlot = Math.max(5, liveSlotW * 0.54);

            const xStartBand = getX(treeHighlightMatch.startIndex) - halfSlot;
            const xEndBand = getX(treeHighlightMatch.endIndex) + halfSlot;
            const bandX = Math.min(xStartBand, xEndBand);
            const bandW = Math.max(14, Math.abs(xEndBand - xStartBand));

            const hasValidPriceRange =
              treeHighlightMatch.maxPrice > 0 && treeHighlightMatch.minPrice > 0;
            const topRailY = hasValidPriceRange
              ? Math.max(padding.top + 4, getY(treeHighlightMatch.maxPrice) - 6)
              : padding.top + 4;
            const botRailY = hasValidPriceRange
              ? Math.min(height - bottomReserved - 4, getY(treeHighlightMatch.minPrice) + 6)
              : height - bottomReserved - 4;

            const startWaveX =
              effectiveTreeHighlight.startTimestamp > 0
                ? getTimestampX(effectiveTreeHighlight.startTimestamp)
                : getX(treeHighlightMatch.startIndex);
            const endWaveX =
              effectiveTreeHighlight.endTimestamp > 0
                ? getTimestampX(effectiveTreeHighlight.endTimestamp)
                : getX(treeHighlightMatch.endIndex);

            const tracerVertices: Array<{ x: number; y: number }> =
              effectiveTreeHighlight.vertices && effectiveTreeHighlight.vertices.length >= 2
                ? effectiveTreeHighlight.vertices
                    .filter(v => Number.isFinite(v.price) && v.price > 0)
                    .map(v => ({
                      x:
                        Number.isFinite(v.timestamp) && v.timestamp > 0
                          ? getTimestampX(v.timestamp)
                          : getX(v.candleIndex),
                      y: getY(v.price)
                    }))
                : effectiveTreeHighlight.startPrice &&
                  effectiveTreeHighlight.endPrice &&
                  effectiveTreeHighlight.startPrice > 0 &&
                  effectiveTreeHighlight.endPrice > 0
                ? [
                    { x: startWaveX, y: getY(effectiveTreeHighlight.startPrice) },
                    { x: endWaveX, y: getY(effectiveTreeHighlight.endPrice) }
                  ]
                : [];
            const tracerPolylineStr = tracerVertices
              .map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(' ');

            const labelMain = `${effectiveTreeHighlight.label} · ${effectiveTreeHighlight.timeframe}`;
            const labelCount = treeHighlightMatch.isSubCandleContained
              ? 'درون‌کندلی (۱ کندل)'
              : `${treeHighlightMatch.matchedCount} کندل تایم جاری`;
            const priceSpanTxt = hasValidPriceRange
              ? `${formatScalePrice(treeHighlightMatch.minPrice, scaleMode, percentBaseline)} – ${formatScalePrice(treeHighlightMatch.maxPrice, scaleMode, percentBaseline)}`
              : '';
            const prefixState = isTreeHighlightSelectionActive ? 'تمرکز موج · ' : '';
            const fullHudTxt = priceSpanTxt
              ? `${prefixState}${labelMain} · ${labelCount} · ${priceSpanTxt}`
              : `${prefixState}${labelMain} · ${labelCount}`;
            const hudW = Math.min(370, Math.max(186, fullHudTxt.length * 5.8 + 28));
            const hudCenterX = bandX + bandW / 2;
            const hudX = Math.max(
              padding.left + 6,
              Math.min(width - padding.right - hudW - 6, hudCenterX - hudW / 2)
            );
            const hudY = padding.top + 8;

            return (
              <g
                key={`cross-tf-hl-${effectiveTreeHighlight.nodeId}`}
                ref={fractalHighlightGroupRef}
                pointerEvents="none"
                data-testid="cross-tf-hover-candle-highlight"
                data-selected-leg={isTreeHighlightSelectionActive ? 'true' : 'false'}
                className="fei-fractal-focus-in"
              >
                <g clipPath="url(#chartPlotClip)">
                  {/* Luminous higher-TF column backdrop covering the hovered/selected wave span */}
                  <rect
                    x={bandX}
                    y={padding.top}
                    width={bandW}
                    height={plotH}
                    fill={isTreeHighlightSelectionActive ? 'url(#fractalSpotlightColumnGrad)' : accent}
                    fillOpacity={isTreeHighlightSelectionActive ? 0.9 : 0.12}
                    stroke={accent}
                    strokeOpacity={isTreeHighlightSelectionActive ? 0.72 : 0.56}
                    strokeWidth={isTreeHighlightSelectionActive ? 1.5 : 1.2}
                    className="fractal-ambient-band"
                  />

                  {/* Crisp High-Low Price Envelope Bracket Box around matched candles */}
                  {hasValidPriceRange && (
                    <rect
                      x={bandX}
                      y={Math.min(topRailY, botRailY)}
                      width={bandW}
                      height={Math.max(12, Math.abs(botRailY - topRailY))}
                      rx="4"
                      fill={accent}
                      fillOpacity={isTreeHighlightSelectionActive ? 0.14 : 0.1}
                      stroke={accent}
                      strokeOpacity={isTreeHighlightSelectionActive ? 0.92 : 0.78}
                      strokeWidth={isTreeHighlightSelectionActive ? 1.6 : 1.3}
                      strokeDasharray={isTreeHighlightSelectionActive ? '6 3' : '4 2.5'}
                      className="fractal-ambient-band"
                    />
                  )}

                  {/* Per-Candle Illuminated Wick-to-Wick Ambient Glow Frames */}
                  {treeHighlightMatch.indices.slice(0, 120).map(cIdx => {
                    if (cIdx < visStart - 1 || cIdx > visEnd + 1) return null;
                    const cBar = displayCandles[cIdx] || candles[cIdx];
                    if (!cBar) return null;
                    const cx = getX(cIdx);
                    const cHiY = getY(cBar.high);
                    const cLoY = getY(cBar.low);
                    const frameTop = Math.min(cHiY, cLoY) - 4;
                    const frameH = Math.max(12, Math.abs(cLoY - cHiY) + 8);
                    return (
                      <g key={`ctf-bar-${cIdx}`}>
                        <rect
                          x={cx - candleBoxW / 2 - 2}
                          y={frameTop - 2}
                          width={candleBoxW + 4}
                          height={frameH + 4}
                          rx="4"
                          fill={accent}
                          fillOpacity={isTreeHighlightSelectionActive ? 0.24 : 0.16}
                          filter="url(#fractal-ambient-candle-aura)"
                          className="fractal-ambient-candle"
                        />
                        <rect
                          x={cx - candleBoxW / 2}
                          y={frameTop}
                          width={candleBoxW}
                          height={frameH}
                          rx="2.5"
                          fill={accent}
                          fillOpacity={isTreeHighlightSelectionActive ? 0.26 : 0.21}
                          stroke={accent}
                          strokeOpacity={isTreeHighlightSelectionActive ? 0.98 : 0.92}
                          strokeWidth={isTreeHighlightSelectionActive ? 1.65 : 1.35}
                          filter="url(#zone-hover-glow)"
                        />
                        <circle cx={cx} cy={frameTop} r="1.9" fill="#ffffff" fillOpacity="0.94" />
                        <circle cx={cx} cy={frameTop + frameH} r="1.9" fill="#ffffff" fillOpacity="0.94" />
                      </g>
                    );
                  })}

                  {/* Glowing Path-Tracer Effect Tracing Exact Wave / Sub-Wave Geometry */}
                  {tracerVertices.length >= 2 && (
                    <g data-testid="fractal-path-tracer">
                      <polyline
                        points={tracerPolylineStr}
                        fill="none"
                        stroke={accent}
                        strokeWidth={isTreeHighlightSelectionActive ? 8.5 : 7}
                        strokeOpacity="0.38"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        filter="url(#fractal-tracer-glow)"
                      />
                      <polyline
                        ref={pathTracerStrokeRef}
                        points={tracerPolylineStr}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={isTreeHighlightSelectionActive ? 2.4 : 2}
                        strokeOpacity="0.96"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        ref={pathTracerOrbRef}
                        cx={tracerVertices[0].x}
                        cy={tracerVertices[0].y}
                        r={isTreeHighlightSelectionActive ? 4.8 : 4.2}
                        fill="#ffffff"
                        stroke={accent}
                        strokeWidth="2.2"
                        opacity="0.95"
                        filter="url(#fractal-tracer-glow)"
                      />
                      {tracerVertices.map((p, idx) => (
                        <circle
                          key={`ctf-pt-${idx}`}
                          cx={p.x}
                          cy={p.y}
                          r={idx === 0 || idx === tracerVertices.length - 1 ? 4.1 : 3.2}
                          fill={accent}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      ))}
                    </g>
                  )}

                  {/* Also brighten any drilled sub-waves attached to the hovered/selected node */}
                  {effectiveTreeHighlight.drilledChildren &&
                    effectiveTreeHighlight.drilledChildren.length > 0 &&
                    effectiveTreeHighlight.drilledChildren.map((dc, dcIdx) => {
                      const dPts = dc.vertices
                        .filter(v => Number.isFinite(v.price) && v.price > 0)
                        .map(
                          v =>
                            `${(Number.isFinite(v.timestamp) && v.timestamp > 0 ? getTimestampX(v.timestamp) : getX(v.candleIndex)).toFixed(1)},${getY(v.price).toFixed(1)}`
                        );
                      if (dPts.length < 2) return null;
                      return (
                        <polyline
                          key={`ctf-dc-${dc.scenarioId}-${dc.timeframe}-${dcIdx}`}
                          points={dPts.join(' ')}
                          fill="none"
                          stroke={dc.color || accent}
                          strokeWidth="2.1"
                          strokeOpacity="0.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter="url(#zone-hover-glow)"
                        />
                      );
                    })}
                </g>

                {/* Crisp Clamped Top Spotlight HUD Banner */}
                <g transform={`translate(${hudX}, ${hudY})`}>
                  <rect
                    x="0"
                    y="0"
                    width={hudW}
                    height="22"
                    rx="6"
                    fill="#040814"
                    fillOpacity="0.95"
                    stroke={accent}
                    strokeOpacity="0.88"
                    strokeWidth={isTreeHighlightSelectionActive ? 1.45 : 1.15}
                  />
                  <circle cx="11" cy="11" r="3.4" fill={accent} />
                  <text
                    x={(hudW + 12) / 2}
                    y="14.5"
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                  >
                    {fullHudTxt}
                  </text>
                </g>
              </g>
            );
          })()}

          {/* Active Scenario Vertices + Neon Bloom Rings + TrendStrengthIndicator */}
          <g
            key={`neon-active-vertices-${activeScenario.id}-${timeframe}-${activeScenario.patternType}-${activeScenario.direction}`}
            clipPath="url(#chartPlotClip)"
          >
          {activeScenario.vertices.map((vertex, idx) => {
            const plotLeftBound = tvPlotGeom ? 0 : padding.left;
            const plotRightBound = tvPlotGeom ? tvPlotGeom.plotWidth : width - padding.right;
            const plotTopBound = tvPlotGeom ? 0 : padding.top;
            const plotBottomBound = tvPlotGeom ? tvPlotGeom.plotHeight : height - bottomReserved;
            const vx = getX(vertex.candleIndex);
            const vy = getY(vertex.price);
            const isHovered = hoveredVertex === idx;
            const isDragging = draggingVertexIndex === idx;
            const isSelected = selectedVertexIndex === idx;
            // Never clamp off-screen vertices onto chart edges when zoomed in (keeps zoomed layout spotless)
            const isVertexVisible =
              isDragging ||
              vx >= plotLeftBound - 18 &&
              vx <= plotRightBound + 18 &&
              vy >= plotTopBound - 18 &&
              vy <= plotBottomBound + 18;
            if (!isVertexVisible) return null;

            const vStrength = trendStrengthReport.vertices[idx];
            const badgeW = vertexBadgeW;
            const badgeH = vertexBadgeH;
            const badgeX = Math.max(plotLeftBound + badgeW / 2 + 2, Math.min(plotRightBound - badgeW / 2 - 2, vx));
            const badgeY = Math.max(plotTopBound + 12, Math.min(plotBottomBound - 12, vy - (isCompactChart ? 16 : isTabletChart ? 20 : 24)));
            const placeSignalOnLeft = badgeX + 40 > plotRightBound;
            const signalOffsetX = placeSignalOnLeft ? -(badgeW / 2 + 13) : badgeW / 2 + 13;
            const isLatestVertex = idx === activeScenario.vertices.length - 1;
            const vertexDelayMs = Math.min(idx * 90 + 50, 680);

            const signalColors = (level: TrendSignalLevel) => {
              if (level === 'GREEN') {
                return { bg: '#052e16', border: '#10b981', glyph: '#34d399', text: '#a7f3d0' };
              }
              if (level === 'RED') {
                return { bg: '#4c0519', border: '#f43f5e', glyph: '#fb7185', text: '#fecdd3' };
              }
              return { bg: '#451a03', border: '#f59e0b', glyph: '#fbbf24', text: '#fde68a' };
            };

            const sStyle = vStrength ? signalColors(vStrength.signal) : null;

            return (
              <g
                key={`vertex-${idx}`}
                className={activeScenario.isLocked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}
                style={{ pointerEvents: 'auto' }}
                onMouseEnter={() => setHoveredVertex(idx)}
                onMouseLeave={() => setHoveredVertex(null)}
                onMouseDown={e => handleVertexMouseDown(idx, e)}
                onTouchStart={e => handleVertexTouchStart(idx, e)}
                onClick={e => {
                  if (interactionMode === 'EDIT') e.stopPropagation();
                }}
                onDoubleClick={e => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onDoubleClickWaveLeg && idx > 0) {
                    triggerDrillDown(idx - 1);
                  }
                }}
              >
                {(() => {
                  const cleanVTok = (vertex.label || '').replace(/[()VW\[\]\s]/g, '').toUpperCase();
                  const isSeqCorrVertex =
                    Boolean(activeScenario.metadata?.sequenceKind) &&
                    ['A', 'B', 'C', 'D', 'E', 'W', 'X', 'XX', 'Y', 'Z'].includes(cleanVTok);
                  const vertexColor = isSeqCorrVertex ? chartTheme.elliottWaves.correctiveColor : scenarioColor;
                  return (
                    <>
                      {/* Generous invisible hit circle for easy grabbing & touch selection */}
                      <circle cx={vx} cy={vy} r={isCompactChart ? 18 : 14} fill="transparent" />
                      {repositionVertexIndex === idx && (
                        <circle
                          cx={vx}
                          cy={vy}
                          r={vertexRadius + 7}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth="2"
                          strokeDasharray="3 2"
                        />
                      )}
                      {/* Luminous Neon Halo Ring around Wave Pivot */}
                      <circle
                        cx={vx}
                        cy={vy}
                        r={isDragging ? vertexRadius + 7.5 : isHovered || isSelected ? vertexRadius + 6 : vertexRadius + 4.2}
                        fill={vertexColor}
                        fillOpacity={
                          isLightChartBg
                            ? isHovered || isSelected || isLatestVertex
                              ? 0.24
                              : 0.14
                            : isHovered || isSelected || isLatestVertex
                            ? 0.42
                            : 0.26
                        }
                        filter="url(#elliott-neon-node)"
                        pointerEvents="none"
                        className={isLatestVertex || isHovered || isSelected ? 'fei-neon-ring-pulse' : 'fei-neon-vertex-enter'}
                        style={{ animationDelay: `${vertexDelayMs}ms` }}
                      />
                      <circle
                        cx={vx}
                        cy={vy}
                        r={isDragging ? vertexRadius + 3 : isHovered || isSelected ? vertexRadius + 1.8 : vertexRadius}
                        fill={vertexColor}
                        stroke={repositionVertexIndex === idx ? '#fde68a' : '#ffffff'}
                        strokeWidth={isSelected || isDragging || repositionVertexIndex === idx ? '2.5' : '1.6'}
                        className="fei-neon-vertex-enter"
                        style={{ animationDelay: `${vertexDelayMs}ms` }}
                      />

                      {/* Label Badge */}
                      <g
                        transform={`translate(${badgeX}, ${badgeY})`}
                        className="fei-neon-vertex-enter"
                        style={{ animationDelay: `${vertexDelayMs + 35}ms` }}
                      >
                        <rect
                          x={-badgeW / 2}
                          y={-badgeH / 2 - 1}
                          width={badgeW}
                          height={badgeH}
                          rx="5"
                          fill={isSelected ? vertexColor : chartTheme.elliottWaves.vertexBgColor}
                          stroke={vertexColor}
                          strokeWidth={isCompactChart ? '1.3' : '1.6'}
                          filter={!isLightChartBg && (isHovered || isSelected || isLatestVertex) ? 'url(#elliott-neon-node)' : undefined}
                        />
                        <text
                          x="0"
                          y={isCompactChart ? '2.3' : '3'}
                          textAnchor="middle"
                          fill={isSelected ? '#020617' : chartTheme.elliottWaves.vertexTextColor}
                          fontSize={vertexFontSize}
                          fontWeight="800"
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                        >
                          {vertex.label}
                        </text>
                      </g>
                    </>
                  );
                })()}

                {/* Color-Coded Trend Strength Signal Icon (Shown by default on desktop/tablet, or on active focus in compact view) */}
                {showTrendStrength && vStrength && sStyle && (!isCompactChart || isHovered || isSelected) && (
                  <g transform={`translate(${badgeX + signalOffsetX}, ${badgeY})`}>
                    <title>
                      {`${vStrength.signalLabelFa} (${vStrength.strengthScore}٪) · RSI ${vStrength.rsi} · مومنتوم وزنی حجم ${vStrength.volumeWeightedMomentum}٪ · ${vStrength.divergenceLabelFa}`}
                    </title>
                    <line
                      x1={placeSignalOnLeft ? 10 : -10}
                      y1="-1"
                      x2={placeSignalOnLeft ? 11 : -11}
                      y2="-1"
                      stroke={sStyle.border}
                      strokeOpacity="0.65"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="-9.5"
                      y="-10.5"
                      width="19"
                      height="19"
                      rx="5"
                      fill={sStyle.bg}
                      stroke={sStyle.border}
                      strokeWidth={isHovered || isSelected ? '1.8' : '1.25'}
                    />
                    {vStrength.signal === 'GREEN' ? (
                      /* Distinct Upward Strength Arrow Icon */
                      <path
                        d="M -3.8 1.2 L 0 -3.2 L 3.8 1.2 M 0 -2.8 L 0 3.4"
                        transform="translate(0, -1)"
                        fill="none"
                        stroke={sStyle.glyph}
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : vStrength.signal === 'RED' ? (
                      /* Distinct Exhaustion / Divergence Warning Triangle Icon */
                      <g transform="translate(0, -1)">
                        <path
                          d="M 0 -4.2 L 4.3 3.4 L -4.3 3.4 Z"
                          fill="none"
                          stroke={sStyle.glyph}
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                        />
                        <line
                          x1="0"
                          y1="-1.2"
                          x2="0"
                          y2="1.3"
                          stroke={sStyle.glyph}
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </g>
                    ) : (
                      /* Distinct Moderate / Transitional Momentum Wave-Bar Icon */
                      <g transform="translate(0, -1)">
                        <path
                          d="M -4 -1.4 Q -2 -3.6 0 -1.4 T 4 -1.4"
                          fill="none"
                          stroke={sStyle.glyph}
                          strokeWidth="1.65"
                          strokeLinecap="round"
                        />
                        <line
                          x1="-3.2"
                          y1="2.4"
                          x2="3.2"
                          y2="2.4"
                          stroke={sStyle.glyph}
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      </g>
                    )}
                  </g>
                )}

                {(isHovered || isDragging) && (() => {
                  const hasStrength = Boolean(showTrendStrength && vStrength && sStyle);
                  const tipW = hasStrength ? Math.min(232, Math.max(140, usableWidth - 16)) : Math.min(116, Math.max(90, usableWidth - 16));
                  const halfTipW = tipW / 2;
                  const tipX = Math.max(padding.left + halfTipW + 4, Math.min(width - padding.right - halfTipW - 4, vx));
                  const tipH = hasStrength ? 38 : 20;
                  const tipY = vy + 28 + tipH <= height - bottomReserved - 4
                    ? vy + 28
                    : Math.max(padding.top + 14, vy - 28 - tipH);
                  return (
                  <g
                    transform={`translate(${tipX}, ${tipY})`}
                    pointerEvents="none"
                  >
                    {hasStrength && vStrength && sStyle ? (
                      <>
                        <rect
                          x={-halfTipW}
                          y="-12"
                          width={tipW}
                          height="38"
                          rx="6"
                          fill="#020617"
                          fillOpacity="0.96"
                          stroke={sStyle.border}
                          strokeOpacity="0.75"
                          strokeWidth="1"
                        />
                        <text
                          x="0"
                          y="2"
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize={isCompactChart ? '8.2' : '9.5'}
                          fontWeight="bold"
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                        >
                          {vertex.price.toLocaleString()} ({vertex.label}) · RSI {vStrength.rsi}
                        </text>
                        <text
                          x="0"
                          y="17.5"
                          textAnchor="middle"
                          fill={sStyle.text}
                          fontSize={isCompactChart ? '8.0' : '9.2'}
                          fontWeight="700"
                        >
                          {vStrength.signalLabelFa} ({vStrength.strengthScore}٪) · {vStrength.divergenceLabelFa}
                        </text>
                      </>
                    ) : (
                      <>
                        <rect x={-halfTipW} y="-11" width={tipW} height="20" rx="4" fill={isLightChartBg ? '#ffffff' : '#020617'} stroke={isLightChartBg ? '#cbd5e1' : '#334155'} strokeWidth="1" />
                        <text
                          x="0"
                          y="3"
                          textAnchor="middle"
                          fill={isLightChartBg ? '#0f172a' : '#e2e8f0'}
                          fontSize={isCompactChart ? '8.5' : '9.5'}
                          fontWeight="bold"
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                        >
                          {vertex.price.toLocaleString()} ({vertex.label})
                        </text>
                      </>
                    )}
                  </g>
                  );
                })()}
              </g>
            );
          })}
          </g>

          {/* Smooth Sidebar-Hover Elliott Wave Path Trace & Glow Layer */}
          {hoveredTraceData && (
            <g
              key={`hover-trace-${hoveredTraceData.scenario.id}`}
              clipPath="url(#chartPlotClip)"
              pointerEvents="none"
              style={{ ['--wave-path-len' as string]: hoveredTraceData.totalLength }}
            >
              {/* Soft outer bloom halo */}
              <path
                d={hoveredTraceData.pathD}
                fill="none"
                stroke={hoveredTraceData.color}
                strokeWidth="10"
                strokeOpacity="0.34"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#elliott-wave-glow)"
                className="fei-wave-trace"
              />

              {/* Mid luminous neon wave stroke */}
              <path
                d={hoveredTraceData.pathD}
                fill="none"
                stroke={hoveredTraceData.color}
                strokeWidth="5"
                strokeOpacity="0.88"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#elliott-wave-glow)"
                className="fei-wave-trace"
              />

              {/* Crisp bright centerline core */}
              <path
                d={hoveredTraceData.pathD}
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.9"
                strokeOpacity="0.92"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="fei-wave-trace"
              />

              {/* Directional flowing shimmer along wave segments */}
              <path
                d={hoveredTraceData.pathD}
                fill="none"
                stroke="#ffffff"
                strokeWidth="3"
                strokeOpacity="0.55"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="fei-wave-glow-flow"
              />

              {/* Staggered glowing vertex nodes & labels */}
              {hoveredTraceData.pts.map((pt, vIdx) => {
                const progress = hoveredTraceData.pts.length > 1 ? vIdx / (hoveredTraceData.pts.length - 1) : 0;
                const delayMs = Math.round(progress * 420);
                const showHoverBadge = hoveredTraceData.scenario.id !== activeScenario.id;
                return (
                  <g
                    key={`ht-node-${vIdx}`}
                    className="fei-vertex-bloom"
                    style={{ animationDelay: `${delayMs}ms` }}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={vertexRadius + 4}
                      fill={hoveredTraceData.color}
                      fillOpacity="0.24"
                      filter="url(#elliott-wave-glow)"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={vertexRadius}
                      fill={hoveredTraceData.color}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    {showHoverBadge && (
                      <g transform={`translate(${Math.max(padding.left + vertexBadgeW / 2, Math.min(width - padding.right - vertexBadgeW / 2, pt.x))}, ${Math.max(padding.top + 12, pt.y - (isCompactChart ? 18 : 22))})`}>
                        <rect
                          x={-(vertexBadgeW - 4) / 2}
                          y={-(vertexBadgeH - 2) / 2 - 1}
                          width={vertexBadgeW - 4}
                          height={vertexBadgeH - 2}
                          rx="4"
                          fill="#080e1c"
                          stroke={hoveredTraceData.color}
                          strokeWidth="1.4"
                        />
                        <text
                          x="0"
                          y="2.5"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize={vertexFontSize}
                          fontWeight="800"
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                        >
                          {pt.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Starting Candle & Horizontal Absolute Bottom Draggable Anchor Handle */}
          {absoluteBottom && (() => {
            const plotLeftBound = tvPlotGeom ? 0 : padding.left;
            const plotRightBound = tvPlotGeom ? tvPlotGeom.plotWidth : width - padding.right;
            const plotTopBound = tvPlotGeom ? 0 : padding.top;
            const plotBottomBound = tvPlotGeom ? tvPlotGeom.plotHeight : height - bottomReserved;
            const absX = getX(absoluteBottom.candleIndex);
            const absY = getY(absoluteBottom.price);
            const isAbsInPlot =
              draggingBottom ||
              (absX >= plotLeftBound - 18 &&
                absX <= plotRightBound + 18 &&
                absY >= plotTopBound - 18 &&
                absY <= plotBottomBound + 18);
            if (!isAbsInPlot) return null;
            const pillW = isCompactChart ? 116 : 156;
            const pillX = Math.max(plotLeftBound + pillW / 2 + 4, Math.min(plotRightBound - pillW / 2 - 4, absX));
            const pillY = absY + 24 > plotBottomBound - 12 ? Math.max(plotTopBound + 12, absY - 22) : absY + 22;
            return (
              <g
                clipPath="url(#chartPlotClip)"
                onMouseDown={handleBottomMouseDown}
                onTouchStart={handleBottomTouchStart}
                style={{ pointerEvents: 'auto' }}
                className="cursor-grab active:cursor-grabbing"
              >
                <circle
                  cx={absX}
                  cy={absY}
                  r="11"
                  fill="#f59e0b"
                  fillOpacity="0.18"
                />
                <circle
                  cx={absX}
                  cy={absY}
                  r="6.5"
                  fill="#f59e0b"
                  stroke="#020617"
                  strokeWidth="2"
                />
                <g transform={`translate(${pillX}, ${pillY})`}>
                  <rect x={-pillW / 2} y="-10" width={pillW} height="19" rx="5" fill="#451a03" stroke="#f59e0b" strokeWidth="1.1" />
                  <text x="0" y="3" textAnchor="middle" fill="#fde68a" fontSize={isCompactChart ? '9' : '10'} fontWeight="700" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                    {isCompactChart
                      ? `شروع #${absoluteBottom.candleIndex + 1} · ${absoluteBottom.price.toLocaleString()}`
                      : `کندل شروع #${absoluteBottom.candleIndex + 1} · کف ${absoluteBottom.price.toLocaleString()}`}
                  </text>
                </g>
              </g>
            );
          })()}

          {/* TradingView User Drawings (15 Pro Tools) + Live Multi-Point Preview */}
          {!hideDrawings && (
            <g clipPath="url(#chartPlotClip)">
              {drawings.map(d => {
                if (d.visible === false) return null;
                const p1 = d.points[0];
                const p2 = d.points[1];
                const p3 = d.points[2];
                if (!p1) return null;
                const x1 = getX(p1.candleIndex);
                const y1 = getY(p1.price);

                if (d.kind === 'HLINE') {
                  return (
                    <g key={d.id}>
                      <line x1={padding.left} y1={y1} x2={width - padding.right} y2={y1} stroke={d.color} strokeWidth="1.4" strokeDasharray="5 3" />
                      <rect x={padding.left + 6} y={y1 - 10} width="72" height="16" rx="4" fill={isLightChartBg ? '#ffffff' : '#080d1a'} stroke={d.color} strokeWidth="0.9" />
                      <text x={padding.left + 12} y={y1 + 1.5} fill={d.color} fontSize="8.5" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                        {formatScalePrice(p1.price, scaleMode, percentBaseline)}
                      </text>
                    </g>
                  );
                }
                if (d.kind === 'VLINE') {
                  return (
                    <g key={d.id}>
                      <line x1={x1} y1={padding.top} x2={x1} y2={height - bottomReserved} stroke={d.color} strokeWidth="1.3" strokeDasharray="4 3" />
                    </g>
                  );
                }
                if (d.kind === 'TEXT') {
                  const textVal = d.label || 'یادداشت';
                  const boxW = Math.max(96, Math.min(220, textVal.length * 6.5 + 18));
                  return (
                    <g
                      key={d.id}
                      style={{ pointerEvents: 'auto' }}
                      className="cursor-pointer"
                      onClick={e => {
                        e.stopPropagation();
                        setEditingNoteDraft({ id: d.id, text: textVal });
                      }}
                    >
                      <circle cx={x1} cy={y1} r="3.5" fill={d.color} />
                      <rect x={x1 + 6} y={y1 - 11} width={boxW} height="20" rx="4" fill={isLightChartBg ? '#ffffff' : '#080d1a'} stroke={d.color} strokeWidth="1" />
                      <text x={x1 + 12} y={y1 + 2.5} fill={isLightChartBg ? '#0f172a' : '#e2e8f0'} fontSize="9.5" fontWeight="600">
                        {textVal}
                      </text>
                    </g>
                  );
                }
                if (d.kind === 'BRUSH') {
                  if (d.points.length < 2) return null;
                  const pts = d.points.map(pt => `${getX(pt.candleIndex).toFixed(1)},${getY(pt.price).toFixed(1)}`).join(' ');
                  return (
                    <g key={d.id} pointerEvents="none">
                      <polyline points={pts} fill="none" stroke={d.color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                  );
                }
                if (!p2) return null;
                const x2 = getX(p2.candleIndex);
                const y2 = getY(p2.price);

                if (d.kind === 'TRENDLINE') {
                  return (
                    <g key={d.id}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={d.color} strokeWidth="1.8" />
                      <circle cx={x1} cy={y1} r="3.2" fill="#080d1a" stroke={d.color} strokeWidth="1.4" />
                      <circle cx={x2} cy={y2} r="3.2" fill="#080d1a" stroke={d.color} strokeWidth="1.4" />
                    </g>
                  );
                }
                if (d.kind === 'RAY') {
                  const dx = x2 - x1;
                  const dy = y2 - y1;
                  const endX = width - padding.right;
                  const scale = Math.abs(dx) > 1 ? Math.max(1, (endX - x1) / dx) : 1;
                  const rx2 = x1 + dx * scale;
                  const ry2 = y1 + dy * scale;
                  return (
                    <g key={d.id}>
                      <line x1={x1} y1={y1} x2={rx2} y2={ry2} stroke={d.color} strokeWidth="1.7" />
                      <circle cx={x1} cy={y1} r="3.2" fill={d.color} />
                      <circle cx={x2} cy={y2} r="3.2" fill="#080d1a" stroke={d.color} strokeWidth="1.4" />
                    </g>
                  );
                }
                if (d.kind === 'EXTENDED_LINE') {
                  const dx = x2 - x1;
                  const dy = y2 - y1;
                  const startX = padding.left;
                  const endX = width - padding.right;
                  if (Math.abs(dx) < 0.5) {
                    return <line key={d.id} x1={x1} y1={padding.top} x2={x1} y2={height - bottomReserved} stroke={d.color} strokeWidth="1.6" />;
                  }
                  const slope = dy / dx;
                  const ly1 = y1 + (startX - x1) * slope;
                  const ly2 = y1 + (endX - x1) * slope;
                  return (
                    <g key={d.id}>
                      <line x1={startX} y1={ly1} x2={endX} y2={ly2} stroke={d.color} strokeWidth="1.6" />
                      <circle cx={x1} cy={y1} r="3" fill="#080d1a" stroke={d.color} strokeWidth="1.3" />
                      <circle cx={x2} cy={y2} r="3" fill="#080d1a" stroke={d.color} strokeWidth="1.3" />
                    </g>
                  );
                }
                if (d.kind === 'CHANNEL') {
                  const offY = 38;
                  return (
                    <g key={d.id}>
                      <polygon points={`${x1},${y1} ${x2},${y2} ${x2},${y2 + offY} ${x1},${y1 + offY}`} fill={d.color} fillOpacity="0.08" />
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={d.color} strokeWidth="1.6" />
                      <line x1={x1} y1={y1 + offY} x2={x2} y2={y2 + offY} stroke={d.color} strokeWidth="1.4" strokeDasharray="4 3" />
                    </g>
                  );
                }
                if (d.kind === 'PITCHFORK' && p3) {
                  const x3 = getX(p3.candleIndex);
                  const y3 = getY(p3.price);
                  const midX = (x2 + x3) / 2;
                  const midY = (y2 + y3) / 2;
                  const dx = midX - x1;
                  const dy = midY - y1;
                  const endX = width - padding.right;
                  const scale = Math.abs(dx) > 1 ? Math.max(1.5, (endX - x1) / dx) : 2;
                  const exM = x1 + dx * scale;
                  const eyM = y1 + dy * scale;
                  const ex2 = x2 + dx * scale;
                  const ey2 = y2 + dy * scale;
                  const ex3 = x3 + dx * scale;
                  const ey3 = y3 + dy * scale;
                  return (
                    <g key={d.id} pointerEvents="none">
                      <polygon points={`${x2},${y2} ${ex2},${ey2} ${ex3},${ey3} ${x3},${y3}`} fill={d.color} fillOpacity="0.06" />
                      <line x1={x1} y1={y1} x2={exM} y2={eyM} stroke={d.color} strokeWidth="1.7" />
                      <line x1={x2} y1={y2} x2={ex2} y2={ey2} stroke={d.color} strokeWidth="1.3" strokeDasharray="4 3" />
                      <line x1={x3} y1={y3} x2={ex3} y2={ey3} stroke={d.color} strokeWidth="1.3" strokeDasharray="4 3" />
                      <line x1={x2} y1={y2} x2={x3} y2={y3} stroke={d.color} strokeWidth="1" opacity="0.6" />
                      <circle cx={x1} cy={y1} r="3" fill={d.color} />
                      <circle cx={x2} cy={y2} r="3" fill={d.color} />
                      <circle cx={x3} cy={y3} r="3" fill={d.color} />
                    </g>
                  );
                }
                if (d.kind === 'FIB_RETRACE') {
                  const ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
                  const leftX = Math.min(x1, x2);
                  const rightX = Math.max(x1, x2);
                  return (
                    <g key={d.id}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={d.color} strokeWidth="1.1" strokeDasharray="3 3" opacity="0.7" />
                      {ratios.map(r => {
                        const fp = p1.price + (p2.price - p1.price) * r;
                        const fy = getY(fp);
                        return (
                          <g key={r}>
                            <line x1={leftX} y1={fy} x2={rightX} y2={fy} stroke={d.color} strokeWidth={r === 0.5 || r === 0.618 ? '1.3' : '0.9'} opacity="0.85" />
                            <text x={rightX + 4} y={fy + 3} fill={d.color} fontSize="8.5" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                              {(r * 100).toFixed(1)}% ({formatScalePrice(fp, scaleMode, percentBaseline)})
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                }
                if (d.kind === 'FIB_EXTENSION' && p3) {
                  const x3 = getX(p3.candleIndex);
                  const y3 = getY(p3.price);
                  const swing = p2.price - p1.price;
                  const ratios = [0, 0.618, 1, 1.272, 1.618, 2.618];
                  const leftX = Math.min(x1, x2, x3);
                  const rightX = Math.max(width - padding.right - 90, Math.max(x2, x3) + 60);
                  return (
                    <g key={d.id} pointerEvents="none">
                      <polyline points={`${x1},${y1} ${x2},${y2} ${x3},${y3}`} fill="none" stroke={d.color} strokeWidth="1.2" strokeDasharray="3 3" opacity="0.8" />
                      {ratios.map(r => {
                        const fp = p3.price + swing * r;
                        const fy = getY(fp);
                        return (
                          <g key={r}>
                            <line x1={leftX} y1={fy} x2={rightX} y2={fy} stroke={d.color} strokeWidth={r === 1 || r === 1.618 ? '1.4' : '0.9'} opacity="0.88" />
                            <text x={rightX - 4} y={fy - 3} textAnchor="end" fill={d.color} fontSize="8.5" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                              {r.toFixed(3)} ({formatScalePrice(fp, scaleMode, percentBaseline)})
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                }
                if (d.kind === 'LONG_POSITION' || d.kind === 'SHORT_POSITION') {
                  const isLong = d.kind === 'LONG_POSITION';
                  const entry = p1.price;
                  const slDelta = Math.max(Math.abs(entry - p2.price), Math.max(0.01, Math.abs(entry) * 0.01));
                  const slPrice = isLong ? Math.min(entry - 1e-6, p2.price < entry ? p2.price : entry - slDelta) : Math.max(entry + 1e-6, p2.price > entry ? p2.price : entry + slDelta);
                  const risk = Math.abs(entry - slPrice);
                  const tpPrice = isLong ? entry + risk * 2 : entry - risk * 2;
                  const boxLeft = Math.min(x1, x2);
                  const boxW = Math.max(88, Math.abs(x2 - x1));
                  const entryY = getY(entry);
                  const slY = getY(slPrice);
                  const tpY = getY(tpPrice);
                  const tpTop = Math.min(entryY, tpY);
                  const tpH = Math.max(6, Math.abs(entryY - tpY));
                  const slTop = Math.min(entryY, slY);
                  const slH = Math.max(6, Math.abs(entryY - slY));
                  return (
                    <g key={d.id} pointerEvents="none">
                      <rect x={boxLeft} y={tpTop} width={boxW} height={tpH} fill="#10b981" fillOpacity="0.18" stroke="#10b981" strokeWidth="1" />
                      <rect x={boxLeft} y={slTop} width={boxW} height={slH} fill="#f43f5e" fillOpacity="0.18" stroke="#f43f5e" strokeWidth="1" />
                      <line x1={boxLeft} y1={entryY} x2={boxLeft + boxW} y2={entryY} stroke={isLightChartBg ? '#334155' : '#e2e8f0'} strokeWidth="1.2" />
                      <rect x={boxLeft + 4} y={entryY - 9} width="128" height="17" rx="4" fill={isLightChartBg ? '#ffffff' : '#020617'} stroke={isLong ? '#10b981' : '#f43f5e'} strokeWidth="0.9" />
                      <text x={boxLeft + 10} y={entryY + 2.5} fill={isLightChartBg ? '#0f172a' : '#f8fafc'} fontSize="8.5" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                        {isLong ? 'LONG' : 'SHORT'} R:R 1:2 · {formatScalePrice(tpPrice, scaleMode, percentBaseline)}
                      </text>
                    </g>
                  );
                }
                if (d.kind === 'MEASURE') {
                  const rx = Math.min(x1, x2);
                  const ry = Math.min(y1, y2);
                  const rw = Math.max(24, Math.abs(x2 - x1));
                  const rh = Math.max(18, Math.abs(y2 - y1));
                  const diff = p2.price - p1.price;
                  const pct = p1.price !== 0 ? ((diff / p1.price) * 100).toFixed(2) : '0.00';
                  const bars = Math.abs(p2.candleIndex - p1.candleIndex);
                  const col = diff >= 0 ? '#10b981' : '#f43f5e';
                  return (
                    <g key={d.id} pointerEvents="none">
                      <rect x={rx} y={ry} width={rw} height={rh} fill={col} fillOpacity="0.14" stroke={col} strokeWidth="1.2" />
                      <rect x={rx + rw / 2 - 66} y={ry + rh + 4} width="132" height="19" rx="4" fill={isLightChartBg ? '#ffffff' : '#020617'} stroke={col} strokeWidth="1" />
                      <text x={rx + rw / 2} y={ry + rh + 16.5} textAnchor="middle" fill={isLightChartBg ? '#0f172a' : '#f8fafc'} fontSize="9" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                        {`${diff >= 0 ? '+' : ''}${pct}% · ${bars} کندل`}
                      </text>
                    </g>
                  );
                }
                return null;
              })}

              {pendingDrawPoints.length > 0 && !isPatternDrawingTool(drawingTool) && (
                <g pointerEvents="none">
                  {pendingDrawPoints.map((pt, idx) => (
                    <circle
                      key={`pend-${idx}`}
                      cx={getX(pt.candleIndex)}
                      cy={getY(pt.price)}
                      r="3.8"
                      fill="#22d3ee"
                      stroke="#020617"
                      strokeWidth="1.2"
                    />
                  ))}
                  {pendingDrawPoints.length >= 2 && (
                    <polyline
                      points={pendingDrawPoints.map(pt => `${getX(pt.candleIndex).toFixed(1)},${getY(pt.price).toFixed(1)}`).join(' ')}
                      fill="none"
                      stroke={drawColor}
                      strokeWidth="1.8"
                      strokeDasharray={drawingTool === 'BRUSH' ? undefined : '4 3'}
                    />
                  )}
                  {mousePos && (
                    <line
                      x1={getX(pendingDrawPoints[pendingDrawPoints.length - 1].candleIndex)}
                      y1={getY(pendingDrawPoints[pendingDrawPoints.length - 1].price)}
                      x2={mousePos.x}
                      y2={mousePos.y}
                      stroke="#22d3ee"
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                    />
                  )}
                </g>
              )}

              {/* TradingView Harmonic/Classic Patterns, Elliott Wave Drawings & Live Rubber-Band Cursor Preview */}
              <TradingViewPatternSvgLayer
                drawings={drawings}
                selectedDrawingId={selectedDrawingId}
                drawingTool={drawingTool}
                pendingDrawPoints={pendingDrawPoints}
                drawColor={drawColor}
                lockDrawings={lockDrawings}
                mousePos={mousePos}
                isScenarioScratchOrAdd={
                  interactionMode === 'DRAW_SCRATCH' ||
                  interactionMode === 'ADD_VERTEX' ||
                  repositionVertexIndex !== null
                }
                scenarioVertices={activeScenario.vertices}
                nextScenarioLabel={(() => {
                  if (repositionVertexIndex !== null) {
                    return activeScenario.vertices[repositionVertexIndex]?.label || `W${repositionVertexIndex}`;
                  }
                  if (interactionMode === 'ADD_VERTEX') {
                    return getNextVertexLabel(activeScenario.patternType, activeScenario.vertices, parentRole);
                  }
                  const activeTpl =
                    SCRATCH_SCENARIO_TEMPLATES.find(t => t.id === scratchTemplateId) ||
                    SCRATCH_SCENARIO_TEMPLATES[0];
                  const idx = activeScenario.vertices.length;
                  const lbls = activeTpl.displayLabels || activeTpl.labels;
                  return lbls[idx] || `W${idx}`;
                })()}
                scenarioColor={scenarioColor}
                snapToCandleExtreme={snapToCandleExtreme}
                candles={candles}
                width={width}
                height={height}
                padding={padding}
                bottomReserved={bottomReserved}
                scaleMode={scaleMode}
                percentBaseline={percentBaseline}
                isCompactChart={isCompactChart}
                getX={getX}
                getY={getY}
                getIndexAndPriceFromCoords={getIndexAndPriceFromCoords}
                onSelectDrawing={id => setSelectedDrawingId(id)}
                onStartDragDrawingPoint={(drawingId, pointIndex, ev) => {
                  const ptClient =
                    'touches' in ev && ev.touches.length > 0
                      ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY }
                      : { x: (ev as React.MouseEvent).clientX, y: (ev as React.MouseEvent).clientY };
                  dragStartPosRef.current = ptClient;
                  dragMovedRef.current = false;
                  setDragMoved(false);
                  setDraggingDrawingPoint({ drawingId, pointIndex });
                  setSelectedDrawingId(drawingId);
                }}
              />
            </g>
          )}

          {!tvEngineAvailable && (
            <>
              {/* RSI (14) Lower Sub-Pane */}
              {showRSI && rsiValues.length > 0 && (() => {
                const rsiTop = height - padding.bottom - rsiHeight + 6;
                const rsiBot = height - padding.bottom - 4;
                const rsiSpanH = Math.max(16, rsiBot - rsiTop);
                const yRsi = (val: number) => rsiBot - (Math.max(0, Math.min(100, val)) / 100) * rsiSpanH;
                const pts: string[] = [];
                for (let i = visStart; i <= visEnd; i++) {
                  const val = rsiValues[i];
                  if (val !== null && val !== undefined) pts.push(`${getX(i).toFixed(1)},${yRsi(val).toFixed(1)}`);
                }
                const latestRsi = rsiValues[visEnd] ?? rsiValues[rsiValues.length - 1];
                return (
                  <g pointerEvents="none">
                    <line x1={padding.left} y1={rsiTop - 4} x2={width - padding.right} y2={rsiTop - 4} stroke={isLightChartBg ? '#cbd5e1' : '#1e293b'} strokeWidth="1" />
                    <line x1={padding.left} y1={yRsi(70)} x2={width - padding.right} y2={yRsi(70)} stroke={isLightChartBg ? '#94a3b8' : '#475569'} strokeDasharray="3 3" strokeWidth="0.8" />
                    <line x1={padding.left} y1={yRsi(30)} x2={width - padding.right} y2={yRsi(30)} stroke={isLightChartBg ? '#94a3b8' : '#475569'} strokeDasharray="3 3" strokeWidth="0.8" />
                    {pts.length >= 2 && <polyline points={pts.join(' ')} fill="none" stroke="#a78bfa" strokeWidth="1.4" />}
                    <text x={padding.left + 6} y={rsiTop + 10} fill={isLightChartBg ? '#7c3aed' : '#a78bfa'} fontSize="9" fontFamily="JetBrains Mono, Vazirmatn, monospace">
                      RSI(14){latestRsi !== null && latestRsi !== undefined ? `: ${latestRsi.toFixed(1)}` : ''}
                    </text>
                  </g>
                );
              })()}

              {/* Bottom X-Axis Calendar / Time Ticks */}
              {displayCandles.length >= 4 && (() => {
                const tickCount = Math.min(xAxisMaxTicks, Math.max(2, Math.floor(usableWidth / (isCompactChart ? 95 : 130))));
                const stepIdx = Math.max(1, Math.floor(visSpan / tickCount));
                const ticks: number[] = [];
                for (let idx = visStart + Math.floor(stepIdx / 2); idx <= visEnd; idx += stepIdx) {
                  ticks.push(idx);
                }
                if (ticks.length === 0) ticks.push(visStart);
                return (
                  <g pointerEvents="none">
                    <line x1={padding.left} y1={height - padding.bottom} x2={width - padding.right} y2={height - padding.bottom} stroke={isLightChartBg ? '#cbd5e1' : '#1e293b'} strokeWidth="1" />
                    {ticks.map(idx => {
                      const c = displayCandles[idx];
                      if (!c) return null;
                      const rawTx = getX(idx);
                      const tx = Math.max(padding.left + 26, Math.min(width - padding.right - 26, rawTx));
                      return (
                        <text
                          key={`xtick-${idx}`}
                          x={tx}
                          y={height - 7}
                          textAnchor="middle"
                          fill={isLightChartBg ? '#475569' : '#64748b'}
                          fontSize={isCompactChart ? '8' : '9'}
                          fontFamily="JetBrains Mono, Vazirmatn, monospace"
                        >
                          {formatCandleAxisTime(c.timestamp, timeframe, true)}
                        </text>
                      );
                    })}
                  </g>
                );
              })()}

              {/* Crosshair + Right Y-Axis Price Pill + Bottom Time Pill */}
              {mousePos &&
                mousePos.x >= padding.left &&
                mousePos.x <= width - padding.right &&
                mousePos.y >= padding.top &&
                mousePos.y <= height - bottomReserved && (() => {
                  const chInfo = getIndexAndPriceFromCoords(mousePos.x, mousePos.y, false);
                  const rawCursorPrice = invertPriceFromY(mousePos.y, null);
                  const chCandle = displayCandles[chInfo.candleIndex];
                  return (
                    <g pointerEvents="none">
                      <line
                        x1={mousePos.x}
                        y1={padding.top}
                        x2={mousePos.x}
                        y2={height - padding.bottom}
                        stroke={isLightChartBg ? '#64748b' : '#64748b'}
                        strokeWidth="1"
                        strokeDasharray="3 3"
                        opacity="0.65"
                      />
                      <line
                        x1={padding.left}
                        y1={mousePos.y}
                        x2={width - padding.right}
                        y2={mousePos.y}
                        stroke={isLightChartBg ? '#64748b' : '#64748b'}
                        strokeWidth="1"
                        strokeDasharray="3 3"
                        opacity="0.65"
                      />
                      <rect x={width - padding.right + 2} y={mousePos.y - 9} width={axisTagW} height="18" rx="4" fill={isLightChartBg ? '#f1f5f9' : '#1e293b'} stroke={isLightChartBg ? '#94a3b8' : '#64748b'} strokeWidth="0.9" />
                      <text
                        x={width - padding.right + 5}
                        y={mousePos.y + 3.5}
                        fill={isLightChartBg ? '#0f172a' : '#f8fafc'}
                        fontSize={axisFontSize}
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, Vazirmatn, monospace"
                      >
                        {formatScalePrice(rawCursorPrice, scaleMode, percentBaseline)}
                      </text>
                      {chCandle && (
                        <g>
                          <rect x={Math.max(padding.left, Math.min(width - padding.right - 96, mousePos.x - 48))} y={height - padding.bottom + 2} width="96" height="16" rx="3" fill={isLightChartBg ? '#f1f5f9' : '#1e293b'} stroke={isLightChartBg ? '#94a3b8' : '#475569'} strokeWidth="0.8" />
                          <text
                            x={Math.max(padding.left + 48, Math.min(width - padding.right - 48, mousePos.x))}
                            y={height - padding.bottom + 13}
                            textAnchor="middle"
                            fill={isLightChartBg ? '#0f172a' : '#e2e8f0'}
                            fontSize="8.5"
                            fontFamily="JetBrains Mono, Vazirmatn, monospace"
                          >
                            {formatCandleAxisTime(chCandle.timestamp, timeframe, true)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })()}
            </>
          )}
        </svg>

        {/* Glassmorphic Graphical PRZ Containers (Frosted Glass, Luminous Gradients, Neon Borders, Timeframe & Price-Level Synced) */}
        {effectiveShowPRZ &&
          renderedPrzBoxes.map(box => {
            const { prz, hiPrice, loPrice, yTop, yMid, bandH, xStart, bandW, candleSpan, signedDist } = box;
            const isBullZone = prz.direction === 'BULLISH';
            const isHovered = hoveredZoneId === prz.id;
            const isDimmed = Boolean(hoveredZoneId && !isHovered);
            const midPct = Math.max(8, Math.min(92, ((yMid - yTop) / Math.max(1, bandH)) * 100));
            const labelInside = bandH >= (isCompactChart ? 28 : 36);
            const showAbove = !labelInside && yTop - 26 >= padding.top;

            const neonHex = chartTheme.analyticalLayers.przColor;
            const accentHex = chartTheme.analyticalLayers.przColor;
            const gradientBg = isBullZone
              ? `linear-gradient(105deg, ${hexToRgba(neonHex, 0.2)} 0%, ${hexToRgba(neonHex, 0.08)} 45%, ${hexToRgba(chartTheme.priceAction.bullCandleColor, 0.14)} 100%)`
              : `linear-gradient(105deg, ${hexToRgba(neonHex, 0.2)} 0%, ${hexToRgba(neonHex, 0.08)} 45%, ${hexToRgba(chartTheme.priceAction.bearCandleColor, 0.14)} 100%)`;

            return (
              <div
                key={`glass-prz-${prz.id}`}
                aria-label={`ناحیه افقی PRZ در بازه ${loPrice.toLocaleString()} تا ${hiPrice.toLocaleString()}`}
                className="absolute pointer-events-none select-none transition-all duration-200"
                style={{
                  left: `${(xStart / Math.max(1, width)) * 100}%`,
                  top: `${(yTop / Math.max(1, height)) * 100}%`,
                  width: `${(bandW / Math.max(1, width)) * 100}%`,
                  height: `${(bandH / Math.max(1, height)) * 100}%`,
                  opacity: (isDimmed ? 0.5 : prz.isPrimary ? 1 : 0.72) * chartTheme.analyticalLayers.layerOpacity,
                  zIndex: isHovered ? 6 : 3
                }}
              >
                {/* Frosted Glassmorphism Box with Luminous Inner Glow & Neon Perimeter */}
                <div
                  className="relative w-full h-full rounded-[4px] overflow-hidden backdrop-blur-[5px]"
                  style={{
                    backgroundImage: `${gradientBg}, radial-gradient(ellipse at 50% 50%, ${
                      isBullZone ? 'rgba(251, 191, 36, 0.16)' : 'rgba(251, 146, 60, 0.16)'
                    } 0%, rgba(9, 14, 28, 0.34) 78%)`,
                    border: `1px solid ${isHovered ? neonHex : `${accentHex}88`}`,
                    boxShadow: isHovered
                      ? `0 0 22px ${neonHex}55, inset 0 0 20px ${neonHex}26, inset 0 1px 0 rgba(255,255,255,0.28)`
                      : `0 0 14px ${neonHex}26, inset 0 0 12px ${neonHex}14, inset 0 1px 0 rgba(255,255,255,0.16)`
                  }}
                >
                  {/* Top & Bottom Neon Price-Level Rails */}
                  <div
                    className="absolute inset-x-0 top-0 h-[1.5px]"
                    style={{
                      background: `linear-gradient(90deg, ${neonHex}cc 0%, #fef3c7aa 50%, ${neonHex}cc 100%)`,
                      boxShadow: `0 0 8px ${neonHex}99`
                    }}
                  />
                  <div
                    className="absolute inset-x-0 bottom-0 h-[1.5px]"
                    style={{
                      background: `linear-gradient(90deg, ${neonHex}cc 0%, #fef3c7aa 50%, ${neonHex}cc 100%)`,
                      boxShadow: `0 0 8px ${neonHex}99`
                    }}
                  />

                  {/* Mid-Price Equilibrium Neon Dashed Rail */}
                  {bandH >= 20 && (
                    <div
                      className="absolute inset-x-2 border-t border-dashed"
                      style={{
                        top: `${midPct}%`,
                        borderColor: isHovered ? `${neonHex}cc` : `${neonHex}66`
                      }}
                    />
                  )}

                  {/* 4 Luminous L-Corner Neon Brackets */}
                  <span
                    className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 rounded-tl-[2px]"
                    style={{ borderColor: neonHex, filter: `drop-shadow(0 0 4px ${neonHex})` }}
                  />
                  <span
                    className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 rounded-tr-[2px]"
                    style={{ borderColor: neonHex, filter: `drop-shadow(0 0 4px ${neonHex})` }}
                  />
                  <span
                    className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 rounded-bl-[2px]"
                    style={{ borderColor: neonHex, filter: `drop-shadow(0 0 4px ${neonHex})` }}
                  />
                  <span
                    className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 rounded-br-[2px]"
                    style={{ borderColor: neonHex, filter: `drop-shadow(0 0 4px ${neonHex})` }}
                  />

                  {/* Clean Unboxed Metadata Header Inside Container (when band height permits) */}
                  {labelInside && (
                    <div className="relative z-10 flex items-center justify-between gap-2 px-2 sm:px-3 pt-1 text-[9.5px] sm:text-[10px] leading-none">
                      <div className="flex items-center gap-1 min-w-0 truncate font-semibold text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        <span className="text-amber-300 font-mono whitespace-nowrap">PRZ</span>
                        <span aria-hidden="true" className="text-amber-400/60 hidden sm:inline">·</span>
                        <span className="truncate hidden sm:inline">{prz.labelFa.replace(/^PRZ\s*/i, '')}</span>
                        <span aria-hidden="true" className="text-amber-400/60">·</span>
                        <span className="font-mono tabular-nums text-amber-200 whitespace-nowrap sm:hidden">
                          {prz.midPrice.toLocaleString()}
                        </span>
                        <span className="font-mono text-cyan-200 whitespace-nowrap hidden sm:inline">{timeframe}</span>
                        <span aria-hidden="true" className="text-amber-400/60 hidden sm:inline">·</span>
                        <span className="font-mono tabular-nums text-amber-200 whitespace-nowrap hidden sm:inline">{prz.confidence}%</span>
                      </div>
                      <div className="hidden sm:flex items-center gap-1.5 font-mono tabular-nums text-[9.5px] text-amber-200/95 whitespace-nowrap shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        <span>{loPrice.toLocaleString()}</span>
                        <span className="text-amber-400/60">–</span>
                        <span>{hiPrice.toLocaleString()}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact Floating Header Strip when Band is Thin (< 36px) */}
                {!labelInside && (
                  <div
                    className="flex absolute right-1 sm:right-2 max-w-[calc(100%-0.5rem)] items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md backdrop-blur-md text-[10px] sm:text-[10.5px] whitespace-nowrap shadow-lg"
                    style={{
                      ...(showAbove ? { bottom: 'calc(100% + 4px)' } : { top: 'calc(100% + 4px)' }),
                      background: 'rgba(8, 13, 26, 0.88)',
                      border: `1px solid ${neonHex}77`,
                      boxShadow: `0 0 12px ${neonHex}30`
                    }}
                  >
                    <span className="font-mono font-bold text-amber-300">PRZ</span>
                    <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
                    <span className="text-amber-100 font-medium hidden sm:inline">{prz.labelFa.replace(/^PRZ\s*/i, '')}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono tabular-nums text-amber-200 sm:hidden">{prz.midPrice.toLocaleString()}</span>
                    <span className="font-mono text-cyan-300 hidden sm:inline">{timeframe}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono tabular-nums text-amber-200">{prz.confidence}%</span>
                  </div>
                )}

                {/* Glassmorphic Hover Inspector Card */}
                {isHovered && (
                  <div
                    className="absolute w-[min(256px,calc(100vw-3rem))] max-w-[calc(100vw-2rem)] rounded-lg px-3 py-2 backdrop-blur-xl shadow-2xl"
                    style={{
                      ...(xStart > width * 0.52 ? { right: '4px' } : { left: '4px' }),
                      ...(yTop - 68 >= padding.top ? { bottom: 'calc(100% + 8px)' } : { top: 'calc(100% + 8px)' }),
                      background: 'linear-gradient(135deg, rgba(10, 16, 34, 0.92), rgba(28, 18, 8, 0.88))',
                      border: `1px solid ${neonHex}bb`,
                      boxShadow: `0 8px 28px rgba(0, 0, 0, 0.55), 0 0 18px ${neonHex}38`
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                      <span className={`min-w-0 truncate ${isBullZone ? 'text-amber-200' : 'text-orange-200'}`}>
                        {isBullZone ? '↑ ناحیه حمایت بازگشتی PRZ' : '↓ ناحیه مقاومت بازگشتی PRZ'}
                      </span>
                      <span className="font-mono tabular-nums text-cyan-300 shrink-0">{signedDist}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums text-slate-300 flex-wrap">
                      <span>Mid {prz.midPrice.toLocaleString()}</span>
                      <span>
                        {loPrice.toLocaleString()} – {hiPrice.toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 pt-1 border-t border-amber-500/20 flex items-center justify-between gap-2 text-[10px] text-amber-300/90">
                      <span className="truncate min-w-0">{prz.contributingRatios.slice(0, 2).join(' · ')}</span>
                      <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                        {candleSpan} کندل ({timeframe})
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

        {/* Inline Vertex Editor Popover (Rename / Delete / Drill-down) */}
        {selectedVertex && selectedVertexIndex !== null && (
          <div
            ref={vertexEditorRef}
            data-testid="vertex-editor-popover"
            onClick={e => e.stopPropagation()}
            style={
              vertexEditorPos
                ? {
                    left: `${vertexEditorPos.left}px`,
                    top: `${vertexEditorPos.top}px`,
                    width: `${vertexEditorPos.maxWidth}px`,
                    maxWidth: `${vertexEditorPos.maxWidth}px`,
                    maxHeight: `${vertexEditorPos.maxHeight}px`
                  }
                : {
                    left: '8px',
                    top: '8px',
                    maxWidth: 'calc(100% - 16px)',
                    maxHeight: 'calc(100% - 16px)'
                  }
            }
            className="absolute z-20 overflow-y-auto overflow-x-hidden bg-white/95 dark:bg-[#0b1324]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-2xl space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white min-w-0">
                <Edit3 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">ویرایش نقطه «{selectedVertex.label}»</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVertexIndex(null)}
                className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums flex items-center justify-between flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
              <span className="truncate">قیمت: {selectedVertex.price.toLocaleString()}</span>
              <span className="shrink-0">کندل: #{selectedVertex.candleIndex + 1}</span>
            </div>

            {(() => {
              const selStrength = trendStrengthReport.vertices[selectedVertexIndex];
              if (!selStrength) return null;
              const badgeCls =
                selStrength.signal === 'GREEN'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                  : selStrength.signal === 'RED'
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200';
              return (
                <div className={`rounded-lg border px-2.5 py-2 space-y-1 text-[10.5px] ${badgeCls}`}>
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="flex items-center gap-1 min-w-0">
                      <Activity className="w-3 h-3 shrink-0" />
                      <span className="truncate">{selStrength.signalLabelFa}</span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">{selStrength.strengthScore}٪</span>
                  </div>
                  <div className="flex items-center justify-between flex-wrap gap-x-2 gap-y-0.5 text-[10px] opacity-90 font-mono tabular-nums">
                    <span>RSI: {selStrength.rsi}</span>
                    <span>VW-Mom: {selStrength.volumeWeightedMomentum}%</span>
                    <span>حجم: {selStrength.volumeRatio}x</span>
                  </div>
                  <div className="text-[10px] opacity-90 leading-relaxed">{selStrength.divergenceLabelFa}</div>
                </div>
              );
            })()}

            {!activeScenario.isLocked && (
              <>
                {/* Candle Index Nudge, Extreme Snap & Chart Reposition Quick Actions */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5">
                      <button
                        type="button"
                        disabled={selectedVertex.candleIndex <= 0}
                        onClick={() => {
                          const targetIdx = Math.max(0, selectedVertex.candleIndex - 1);
                          const c = candles[targetIdx];
                          if (!c) return;
                          const next = activeScenario.vertices.map((v, i) =>
                            i === selectedVertexIndex
                              ? { ...v, candleIndex: targetIdx, timestamp: c.timestamp }
                              : v
                          );
                          onUpdateVertices(next);
                        }}
                        title="یک کندل به چپ"
                        className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white disabled:opacity-30"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5 text-[10.5px] font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
                        کندل #{selectedVertex.candleIndex + 1}
                      </span>
                      <button
                        type="button"
                        disabled={selectedVertex.candleIndex >= candles.length - 1}
                        onClick={() => {
                          const targetIdx = Math.min(candles.length - 1, selectedVertex.candleIndex + 1);
                          const c = candles[targetIdx];
                          if (!c) return;
                          const next = activeScenario.vertices.map((v, i) =>
                            i === selectedVertexIndex
                              ? { ...v, candleIndex: targetIdx, timestamp: c.timestamp }
                              : v
                          );
                          onUpdateVertices(next);
                        }}
                        title="یک کندل به راست"
                        className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white disabled:opacity-30"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const snapped = snapVertexToCandleExtreme(selectedVertex, candles, 'HIGH');
                          onUpdateVertices(
                            activeScenario.vertices.map((v, i) => (i === selectedVertexIndex ? snapped : v))
                          );
                        }}
                        title="چسباندن قیمت به سقف کندل (High)"
                        className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold"
                      >
                        سقف کندل
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const snapped = snapVertexToCandleExtreme(selectedVertex, candles, 'LOW');
                          onUpdateVertices(
                            activeScenario.vertices.map((v, i) => (i === selectedVertexIndex ? snapped : v))
                          );
                        }}
                        title="چسباندن قیمت به کف کندل (Low)"
                        className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-300 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-[10px] font-mono font-bold"
                      >
                        کف کندل
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRepositionVertexIndex(selectedVertexIndex);
                        setSelectedVertexIndex(null);
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-[10.5px] font-semibold"
                    >
                      <Crosshair className="w-3 h-3 shrink-0" />
                      <span className="truncate">جاگذاری روی چارت</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = activeScenario.vertices;
                        const a = cur[selectedVertexIndex];
                        const b = cur[selectedVertexIndex + 1];
                        const targetCIdx = b
                          ? Math.round((a.candleIndex + b.candleIndex) / 2)
                          : Math.min(candles.length - 1, a.candleIndex + 4);
                        const safeCIdx = resolveFreeCandleIndex(targetCIdx, cur, candles.length);
                        const targetCandle = candles[safeCIdx];
                        const midPrice = b
                          ? Number(((a.price + b.price) / 2).toFixed(4))
                          : a.price;
                        const inserted: WaveVertex = {
                          label: getNextVertexLabel(activeScenario.patternType, cur, parentRole),
                          candleIndex: safeCIdx,
                          price: midPrice,
                          timestamp: targetCandle?.timestamp ?? a.timestamp + 3600000,
                          isConfirmed: true
                        };
                        const nextVerts = [...cur];
                        nextVerts.splice(selectedVertexIndex + 1, 0, inserted);
                        nextVerts.sort((x, y) => x.candleIndex - y.candleIndex);
                        onUpdateVertices(nextVerts);
                        setSelectedVertexIndex(nextVerts.findIndex(v => v.candleIndex === safeCIdx));
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 border border-cyan-300 dark:border-cyan-500/40 text-cyan-800 dark:text-cyan-200 text-[10.5px] font-semibold"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span className="truncate">درج نقطه بعدی</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">تغییر سریع برچسب موج:</span>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_LABELS.map(lbl => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => handleRenameVertex(selectedVertexIndex, lbl)}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                          selectedVertex.label === lbl
                            ? 'bg-indigo-600 border-indigo-500 text-white font-bold'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 pt-1 min-w-0">
                    <input
                      type="text"
                      value={customLabelInput}
                      onChange={e => setCustomLabelInput(e.target.value)}
                      placeholder="لیبل دلخواه..."
                      className="flex-1 min-w-0 w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameVertex(selectedVertexIndex, customLabelInput)}
                      className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium rounded-lg shrink-0"
                    >
                      ثبت
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between flex-wrap pt-1.5 border-t border-slate-200 dark:border-slate-800 gap-2">
                  {onDoubleClickWaveLeg && selectedVertexIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerDrillDown(selectedVertexIndex - 1);
                        setSelectedVertexIndex(null);
                      }}
                      disabled={!nextLowerValidTF && Boolean(lowestValidTimeframe)}
                      className="flex-1 min-w-[120px] flex items-center justify-center gap-1 py-1.5 px-2 bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-100 dark:hover:bg-indigo-600/35 border border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-[11px] font-medium disabled:opacity-40"
                    >
                      <Layers className="w-3 h-3 shrink-0" />
                      <span className="truncate">{nextLowerValidTF ? `ریزش به ${nextLowerValidTF}` : 'پایین‌ترین تایم معتبر'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteVertex(selectedVertexIndex)}
                    disabled={activeScenario.vertices.length === 0}
                    className="flex items-center justify-center gap-1 py-1.5 px-2.5 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 border border-rose-300 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 rounded-lg text-[11px] disabled:opacity-35 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Inline Drawing Note Editor Popover */}
        {editingNoteDraft && (
          <div
            ref={noteEditorRef}
            data-testid="note-editor-popover"
            onClick={e => e.stopPropagation()}
            style={
              noteEditorPos
                ? {
                    left: `${noteEditorPos.left}px`,
                    top: `${noteEditorPos.top}px`,
                    width: `${noteEditorPos.maxWidth}px`,
                    maxWidth: `${noteEditorPos.maxWidth}px`,
                    maxHeight: `${noteEditorPos.maxHeight}px`
                  }
                : {
                    left: '8px',
                    top: '8px',
                    maxWidth: 'calc(100% - 16px)',
                    maxHeight: 'calc(100% - 16px)'
                  }
            }
            className="absolute z-30 overflow-y-auto overflow-x-hidden bg-white/95 dark:bg-[#0b1324]/95 backdrop-blur-md border border-cyan-400 dark:border-cyan-500/40 rounded-xl p-3 shadow-2xl space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white min-w-0">
                <Type className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">متن یادداشت روی چارت</span>
              </div>
              <button type="button" onClick={() => setEditingNoteDraft(null)} className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={editingNoteDraft.text}
              onChange={e => setEditingNoteDraft({ ...editingNoteDraft, text: e.target.value })}
              placeholder="متن یادداشت..."
              className="w-full min-w-0 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setDrawings(prev =>
                    prev.map(d => (d.id === editingNoteDraft.id ? { ...d, label: editingNoteDraft.text.trim() || 'یادداشت' } : d))
                  );
                  setEditingNoteDraft(null);
                }}
                className="flex-1 min-w-0 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold rounded-lg"
              >
                ذخیره یادداشت
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawings(prev => prev.filter(d => d.id !== editingNoteDraft.id));
                  setEditingNoteDraft(null);
                }}
                className="px-2.5 py-1.5 bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 dark:hover:bg-rose-900/70 border border-rose-300 dark:border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs rounded-lg shrink-0"
              >
                حذف
              </button>
            </div>
          </div>
        )}

        {/* Floating Wave Metrics, Market Trend Regime & Live OHLCV HUD (toggled off by default) */}
        {showChartHud && (hudInfo || candles.length >= 6) && (() => {
          const hoverIdx =
            tvEngineAvailable && tvCrosshairInfo.candleIndex !== null
              ? tvCrosshairInfo.candleIndex
              : mousePos && mousePos.x >= padding.left && mousePos.x <= width - padding.right
              ? getIndexAndPriceFromCoords(mousePos.x, mousePos.y, false).candleIndex
              : displayCandles.length - 1;
          const activeBar = displayCandles[Math.max(0, Math.min(displayCandles.length - 1, hoverIdx))];
          return (
            <div className="hidden md:flex absolute top-2.5 left-2.5 max-w-[calc(100%-5.5rem)] flex-col gap-1 pointer-events-none z-10">
              <div className="bg-white/95 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-3 shadow-sm">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">روند:</span>
                  <strong
                    className={
                      marketTrend.regime === 'IMPULSE'
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : marketTrend.regime === 'CORRECTION'
                        ? 'text-amber-600 dark:text-amber-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 font-semibold'
                    }
                  >
                    {marketTrend.shortLabelFa}
                  </strong>
                </div>
                {hudInfo && (
                  <>
                    <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800" />
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                      <span className="text-slate-500">اصلاح موج ۲:</span>
                      <strong className="text-cyan-600 dark:text-cyan-400 font-mono tabular-nums">{hudInfo.retrace2Pct}%</strong>
                    </div>
                    <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800" />
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                      <span className="text-slate-500">موج ۳ / ۱:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">{hudInfo.w3Ratio}x</strong>
                    </div>
                    <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-800" />
                    <div className="flex items-center gap-1">
                      {hudInfo.hasOverlap ? (
                        <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> هم‌پوشانی ۴ و ۱
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> بدون هم‌پوشانی
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              {activeBar && (
                <div className="hidden md:flex items-center gap-2.5 bg-white/95 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-md px-2.5 py-1 text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300 shadow-sm">
                  <span>O <strong className="text-slate-900 dark:text-white">{activeBar.open.toLocaleString()}</strong></span>
                  <span>H <strong className="text-emerald-600 dark:text-emerald-300">{activeBar.high.toLocaleString()}</strong></span>
                  <span>L <strong className="text-rose-600 dark:text-rose-300">{activeBar.low.toLocaleString()}</strong></span>
                  <span>C <strong className={activeBar.close >= activeBar.open ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{activeBar.close.toLocaleString()}</strong></span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Drill-Down Lowest TF Notice Banner */}
        {drillNotice && (
          <div className="absolute top-3 inset-x-2 sm:inset-x-auto sm:right-4 max-w-[calc(100%-1rem)] z-20 flex items-center gap-2 bg-amber-50 dark:bg-amber-950/95 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 px-3 py-1.5 rounded-lg text-[11px] shadow-xl">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="min-w-0 truncate">{drillNotice}</span>
            <button onClick={() => setDrillNotice(null)} className="text-amber-600 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white mr-1 shrink-0">
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* (Unified Audit Workspace is rendered inside the Left Sidebar Menu) */}

        {/* Active Mode Instruction Strip (Dismissible; automatically hidden if Toast, HUD, or Audit Drawer is visible) */}
        {(() => {
          const isHudHandling =
            repositionVertexIndex !== null ||
            interactionMode === 'DRAW_SCRATCH' ||
            interactionMode === 'ADD_VERTEX' ||
            isPatternDrawingTool(drawingTool) ||
            isLocalAuditOpen ||
            Boolean(violationToast || revertedToastMsg);
          const isActiveEditAction =
            !isHudHandling &&
            !dismissedInstructionStrip &&
            (interactionMode !== 'EDIT' || drawingTool !== 'SELECT' || (!hideToolbarLockAndReset && isUserModifiedCount));
          if (!isActiveEditAction) return null;
          return (
        <div
          className="flex absolute bottom-7 md:bottom-3 right-2.5 sm:right-[72px] max-w-[calc(100%-1.25rem)] sm:max-w-[calc(100%-5.25rem)] z-10 flex-wrap items-center gap-1.5 sm:gap-2 bg-white/95 dark:bg-slate-950/95 border border-slate-200 dark:border-slate-800 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-[11px] text-slate-700 dark:text-slate-300 shadow-lg"
        >
          {interactionMode === 'PICK_BOTTOM' ? (
            <>
              <Crosshair className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>انتخاب کندل شروع: روی هر کندل کلیک کنید تا خط افقی کف مطلق و خط عمودی کندل شروع هم‌زمان تنظیم شوند.</span>
            </>
          ) : drawingTool !== 'SELECT' ? (
            <>
              <TrendingUp className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>
                ابزار ترسیم ({drawingTool}):{' '}
                {drawingTool === 'BRUSH'
                  ? `روی چارت کلیک کنید (${pendingDrawPoints.length} نقطه)`
                  : drawingTool === 'PITCHFORK' || drawingTool === 'FIB_EXTENSION'
                  ? `نقطه ${pendingDrawPoints.length + 1} از ۳ را روی چارت کلیک کنید`
                  : drawingTool === 'HLINE' || drawingTool === 'VLINE' || drawingTool === 'TEXT'
                  ? '۱ کلیک روی محل دلخواه در چارت'
                  : pendingDrawPoints.length > 0
                  ? 'نقطه دوم را روی چارت کلیک کنید'
                  : 'نقطه اول را روی چارت کلیک کنید'}{' '}
                · برای لغو کلید Esc را بزنید
              </span>
              {drawingTool === 'BRUSH' && pendingDrawPoints.length >= 2 && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    finishBrushStroke();
                  }}
                  className="px-2 py-0.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-[10px] font-bold"
                >
                  ثبت براش
                </button>
              )}
            </>
          ) : (
            <>
              <Move className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                {activeScenario.isLocked
                  ? 'سناریو قفل است؛ برای تغییر نقاط قفل را باز کنید.'
                  : onDoubleClickWaveLeg && nextLowerValidTF
                  ? `نقاط را بکشید، برای تغییر لیبل کلیک کنید و برای ورود به ${nextLowerValidTF} روی موج دابل‌کلیک کنید.`
                  : onDoubleClickWaveLeg
                  ? `نقاط را بکشید یا کلیک کنید · در پایین‌ترین تایم‌فریم معتبر (${lowestValidTimeframe || timeframe}) هستید.`
                  : 'نقاط پیوت را بکشید یا برای تغییر لیبل روی هر نقطه کلیک کنید.'}
              </span>
            </>
          )}
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              setDismissedInstructionStrip(true);
            }}
            title="بستن راهنما"
            className="p-0.5 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white rounded transition-colors shrink-0 mr-1"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
          );
        })()}

        {/* Active Selected Tree Wave-Leg Focus Dismiss Bar */}
        {selectedTreeHighlight && !hideZoneControls && (
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2 bg-white/95 dark:bg-slate-950/92 border border-cyan-300 dark:border-cyan-500/45 px-2.5 py-1.5 rounded-lg text-[11px] text-slate-900 dark:text-slate-100 shadow-lg backdrop-blur-sm">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: selectedTreeHighlight.color || '#22d3ee' }}
            />
            <span className="font-semibold truncate max-w-[180px]">
              تمرکز روی {selectedTreeHighlight.label}
            </span>
            <button
              type="button"
              data-testid="clear-tree-selection-btn"
              onClick={e => {
                e.stopPropagation();
                onClearSelectedTreeHighlight?.();
                handleFitContent();
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-cyan-700 dark:text-cyan-200 font-medium text-[10.5px] whitespace-nowrap transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>بازگشت نمای کل</span>
            </button>
          </div>
        )}

        {/* Fibonacci Time Zone Cyclical Horizon Strip */}
        {!hideZoneControls && effectiveShowFibTimeZones && fibTimeZoneReport && (
          <div
            data-testid="fib-timezone-horizon-hud"
            onClick={e => e.stopPropagation()}
            className="hidden sm:flex flex-col gap-1.5 absolute top-2.5 right-3 z-20 max-w-[min(470px,calc(100%-5.5rem))] bg-white/95 dark:bg-[#081021]/92 backdrop-blur-md border border-teal-300 dark:border-teal-500/35 rounded-xl px-2.5 py-2 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-300 shrink-0" />
                <span className="font-bold text-teal-800 dark:text-teal-100 truncate">
                  چرخش زمانی فیبو ({fibTimeZoneReport.anchorVertexLabel})
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  سیکل پایه {fibTimeZoneReport.baseCycleBars} کندل
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => focusFibTimeHorizon()}
                  className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 border border-teal-300 dark:border-teal-400/35 text-teal-800 dark:text-teal-200 text-[10px] font-semibold whitespace-nowrap transition-colors"
                >
                  افق آینده
                </button>
                {fibHorizonMaxIdx !== null && (
                  <button
                    type="button"
                    onClick={handleFitContent}
                    className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] whitespace-nowrap transition-colors"
                  >
                    نمای کل
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-1">
              {fibTimeZoneReport.zones.map(zone => {
                const isGolden = zone.zoneKind === 'GOLDEN_CYCLE';
                const isActive = hoveredFibTzId === zone.id;
                return (
                  <button
                    key={`hud-${zone.id}`}
                    type="button"
                    onMouseEnter={() => setHoveredFibTzId(zone.id)}
                    onMouseLeave={() => setHoveredFibTzId(prev => (prev === zone.id ? null : prev))}
                    onClick={() => focusFibTimeHorizon(zone.targetCandleIndex)}
                    title={zone.reasonFa}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-100 dark:bg-teal-500/25 border-teal-500 dark:border-teal-300/70 text-teal-900 dark:text-white'
                        : isGolden
                        ? 'bg-amber-50 dark:bg-amber-500/12 border-amber-300 dark:border-amber-400/35 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                        : 'bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-teal-400 dark:hover:border-teal-500/45 hover:text-teal-800 dark:hover:text-teal-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isGolden ? 'bg-amber-500 dark:bg-amber-400' : zone.isCycleSequenceConfluence ? 'bg-cyan-500 dark:bg-cyan-400' : 'bg-teal-500 dark:bg-teal-400'
                      }`}
                    />
                    <span className="font-mono font-bold tabular-nums">{zone.ratioLabel}</span>
                    <span className="text-slate-400">·</span>
                    <span className="truncate max-w-[78px]">{zone.waveLegLabelFa}</span>
                    <span className="font-mono tabular-nums text-[9.5px] text-teal-700 dark:text-teal-300">
                      {zone.barsFromLastCandle >= 0 ? `+${zone.barsFromLastCandle}` : zone.barsFromLastCandle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom-Left Fibonacci Extension Basis Readout */}
        {!hideZoneControls && effectiveShowFibLayers && projectionReport?.completedStructure && (
          <div className="hidden lg:flex flex-col items-start gap-1.5 absolute bottom-3 left-3 z-10 pointer-events-none">
            <div className="flex items-center gap-2 bg-white/95 dark:bg-slate-950/90 border border-emerald-300 dark:border-emerald-500/35 px-2.5 py-1.5 rounded-lg text-[10.5px] text-slate-800 dark:text-slate-200 shadow-lg">
              <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-slate-500 dark:text-slate-400">مبنای اکستنشن:</span>
              <strong className="text-emerald-700 dark:text-emerald-300 font-semibold">
                {projectionReport.completedStructure.structureLabelFa}
              </strong>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
                {projectionReport.extensionLayers?.length || 0} لایه
              </span>
            </div>
          </div>
        )}

        {/* Real-Time Audio + Visual Alert Banner for Bahari Cardinal Rule 2 (Wave 3 Shortest) */}
        {wave3EditAlert && !hideZoneControls && (
          <div
            data-testid="wave3-violation-alert-banner"
            role="alert"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[min(480px,calc(100%-1.5rem))] fei-wave3-violation-banner rounded-xl border border-rose-500/70 bg-rose-50/95 dark:bg-rose-950/90 backdrop-blur-md shadow-lg shadow-rose-500/20 px-3 py-2 flex items-start gap-2.5 pointer-events-auto"
          >
            <div className="mt-0.5 p-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-rose-800 dark:text-rose-200">
                  هشدار قانون دوم الیوت پیشرفته — موج ۳ کوتاه‌ترین موج
                </span>
                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-800 dark:text-rose-200 font-semibold">
                  -{wave3EditAlert.shortfallPct.toFixed(1)}%
                </span>
              </div>
              <p className="text-[10.5px] text-rose-700 dark:text-rose-300/95 mt-0.5 leading-relaxed">
                {wave3EditAlert.messageFa}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setWave3SoundMuted(prev => !prev)}
                title={wave3SoundMuted ? 'فعال‌سازی صدای هشدار' : 'قطع صدای هشدار'}
                className="p-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 transition-colors"
              >
                {wave3SoundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setWave3EditAlert(null)}
                title="بستن هشدار"
                className="p-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Non-Intrusive Real-Time Hard Rule Violation Toast Notification */}
        {(violationToast || revertedToastMsg) && !hideZoneControls && (
          <div className="absolute bottom-9 sm:bottom-14 inset-x-2 sm:inset-x-auto sm:right-14 lg:right-[96px] sm:w-[min(420px,calc(100%-4rem))] lg:w-[min(420px,calc(100%-6.75rem))] max-w-[calc(100%-1rem)] z-40 pointer-events-none">
            <RuleViolationToast
              toast={violationToast}
              revertedMessage={revertedToastMsg}
              onRevertToLastValid={handleRevertToLastValidState}
              onOpenValidator={
                !hideToolbarLockAndReset
                  ? () => {
                      evaluateCurrentCount();
                      setViolationToast(null);
                    }
                  : undefined
              }
              onDismiss={() => setViolationToast(null)}
              onClearReverted={() => setRevertedToastMsg(null)}
            />
          </div>
        )}
        </div>
          );
        })()}
        </div>

        {/* Standalone fallback Evaluation & Audit Workspace (when ChartStudio is mounted outside AppProvider) */}
        {isLocalAuditOpen && !hideToolbarLockAndReset && (
          <div
            className={
              auditWindowPrefs.mode === 'DOCK_RIGHT' || auditWindowPrefs.mode === 'DOCK_TOP'
                ? 'order-1 shrink-0 flex min-h-0'
                : auditWindowPrefs.mode === 'DOCK_LEFT' || auditWindowPrefs.mode === 'DOCK_BOTTOM'
                ? 'order-3 shrink-0 flex min-h-0'
                : 'contents'
            }
          >
            <AuditWorkspaceWindow
              scope="PANEL"
              storageKey="fei_chart_audit_window_prefs_v1"
              prefs={auditWindowPrefs}
              onChangePrefs={setAuditWindowPrefs}
              boundsRef={chartBodyBoundsRef}
              scenarioName={activeScenario.name}
              scenarioColor={activeScenario.color}
              patternLabel={getPatternLabelShort(activeScenario.patternType)}
              validityScore={liveValidationForHud.validityScore}
              hardFailsCount={liveValidationForHud.rules.filter(r => r.type === 'HARD' && !r.passed).length}
              warningsCount={liveValidationForHud.rules.filter(r => r.type !== 'HARD' && !r.passed).length}
              isLocked={activeScenario.isLocked}
              onToggleLock={onToggleLock}
              onRevalidate={() => {
                const latestSc = latestScenarioForEvalRef.current;
                const latestCandles = latestCandlesForEvalRef.current;
                const summary = RulesEngine.validateStructure(
                  latestSc.patternType,
                  latestSc.vertices,
                  latestSc.direction,
                  parentRole,
                  parentWaveLabel,
                  latestCandles
                );
                onValidateActiveScenario?.(latestSc.id, summary);
              }}
              onClose={() => {
                setValidatorHighlightLeg(null);
                setDiagnosticOpenById(prev => ({ ...prev, [activeScenario.id]: false }));
                setValidatorOpenById(prev => ({ ...prev, [activeScenario.id]: false }));
              }}
            >
              {({ isWideLayout }) => (
                <PatternValidator
                  scenario={activeScenario}
                  candles={candles}
                  parentRole={parentRole}
                  parentWaveLabel={parentWaveLabel}
                  onApplyPattern={onPatternChange}
                  onApplyVertices={onUpdateVertices}
                  onValidationComplete={summary => onValidateActiveScenario?.(activeScenario.id, summary)}
                  onHighlightLeg={setValidatorHighlightLeg}
                  onUnlock={onToggleLock}
                  onClose={() => {
                    setValidatorHighlightLeg(null);
                    setDiagnosticOpenById(prev => ({ ...prev, [activeScenario.id]: false }));
                    setValidatorOpenById(prev => ({ ...prev, [activeScenario.id]: false }));
                  }}
                  variant="panel"
                  embedded
                  isWideLayout={isWideLayout}
                />
              )}
            </AuditWorkspaceWindow>
          </div>
        )}
      </div>
      )}
    </div>
  );
};

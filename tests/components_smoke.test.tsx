import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Candle,
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  FractalNode,
  PatternFamily,
  TimeframeBoundaryReport,
  TreeHoverHighlight,
  WaveScenario,
  WaveVertex
} from '../src/types/elliott';
import { RulesEngine, ValidationSummary } from '../src/engine/rulesEngine';
import {
  buildCompleteElliottTree,
  collectDescendantSubwaves,
  getFractionalCandleIndex,
  resolveCandlesForTimestampSpan
} from '../src/engine/fractalTreeBuilder';
import {
  adaptVerticesForPatternTransition,
  getPatternLabelShort
} from '../src/engine/patternDrawingTools';
import { DEFAULT_CHART_THEME } from '../src/engine/chartTheme';

import { ChartStudio } from '../src/components/ChartStudio';
import { ChartDrawingDock } from '../src/components/ChartDrawingDock';
import { ChartToolbarControls } from '../src/components/ChartToolbarControls';
import { SleekSidebar } from '../src/components/SleekSidebar';
import { InteractiveElliottTree } from '../src/components/InteractiveElliottTree';
import { FractalTree } from '../src/components/FractalTree';
import { PatternValidator } from '../src/components/PatternValidator';
import { AuditWorkspaceWindow, loadAuditWindowPrefs } from '../src/components/AuditWorkspaceWindow';
import { AuditWorkspaceProvider, AppAuditWorkspaceHost } from '../src/components/AuditWorkspaceContext';
import { DockableWorkspacePanel, DockPosition } from '../src/components/DockableWorkspacePanel';
import { AppThemeProvider } from '../src/components/AppThemeContext';
import { SddAndCodeViewer } from '../src/components/SddAndCodeViewer';
import { McpWorkspaceViewer } from '../src/components/McpWorkspaceViewer';
import { McpDocsReference } from '../src/components/McpDocsReference';
import { TargetProjectionPanel } from '../src/components/TargetProjectionPanel';
import { ScenarioVertexListEditor } from '../src/components/ScenarioVertexListEditor';
import { RuleDiagnosticsPanel } from '../src/components/RuleDiagnosticsPanel';
import { SmartRuleAlertWidget } from '../src/components/SmartRuleAlertWidget';
import { ExplainabilityPanel } from '../src/components/ExplainabilityPanel';
import { ScenarioManager } from '../src/components/ScenarioManager';
import { ScenarioDashboardPanel } from '../src/components/ScenarioDashboardPanel';
import { WizardStep2Scenarios } from '../src/components/WizardStep2Scenarios';
import { WizardStep3DrillDown } from '../src/components/WizardStep3DrillDown';
import { MarketSymbolSelector } from '../src/components/MarketSymbolSelector';
import { SUPPORTED_ASSETS } from '../src/data/sampleMarketData';
import { TargetProjectionEngine } from '../src/engine/targetProjectionEngine';

const BASE_TS = 1_700_000_000_000;
const DAY_MS = 86_400_000;

function makeCandles(count: number, stepMs = DAY_MS): Candle[] {
  const prices = [100, 108, 118, 125, 114, 128, 146, 168, 152, 162, 185, 179, 170, 160, 150, 165];
  return Array.from({ length: count }, (_, idx) => {
    const close = prices[idx % prices.length] + Math.floor(idx / prices.length) * 6;
    const open = idx === 0 ? close - 2 : prices[(idx - 1) % prices.length];
    const high = Math.max(open, close) + 5;
    const low = Math.min(open, close) - 4;
    return {
      time: new Date(BASE_TS + idx * stepMs).toISOString().slice(0, 10),
      timestamp: BASE_TS + idx * stepMs,
      open,
      high,
      low,
      close,
      volume: 1000 + idx * 50
    };
  });
}

function makeScenario(
  id: string,
  patternType: PatternFamily,
  candles: Candle[],
  overrides: Partial<WaveScenario> = {}
): WaveScenario {
  const vertices: WaveVertex[] =
    patternType === 'ZIGZAG' || patternType === 'FLAT_REGULAR'
      ? [
          { label: '0', candleIndex: 0, price: candles[0]?.low ?? 100, timestamp: candles[0]?.timestamp ?? BASE_TS, isConfirmed: true },
          { label: 'A', candleIndex: 4, price: candles[4]?.high ?? 140, timestamp: candles[4]?.timestamp ?? BASE_TS + 4 * DAY_MS, isConfirmed: true },
          { label: 'B', candleIndex: 7, price: candles[7]?.low ?? 116, timestamp: candles[7]?.timestamp ?? BASE_TS + 7 * DAY_MS, isConfirmed: true },
          { label: 'C', candleIndex: 11, price: candles[11]?.high ?? 175, timestamp: candles[11]?.timestamp ?? BASE_TS + 11 * DAY_MS, isConfirmed: true }
        ]
      : [
          { label: '0', candleIndex: 0, price: candles[0]?.low ?? 96, timestamp: candles[0]?.timestamp ?? BASE_TS, isConfirmed: true },
          { label: '1', candleIndex: 3, price: candles[3]?.high ?? 130, timestamp: candles[3]?.timestamp ?? BASE_TS + 3 * DAY_MS, isConfirmed: true },
          { label: '2', candleIndex: 5, price: candles[5]?.low ?? 112, timestamp: candles[5]?.timestamp ?? BASE_TS + 5 * DAY_MS, isConfirmed: true },
          { label: '3', candleIndex: 9, price: candles[9]?.high ?? 178, timestamp: candles[9]?.timestamp ?? BASE_TS + 9 * DAY_MS, isConfirmed: true },
          { label: '4', candleIndex: 11, price: candles[11]?.low ?? 150, timestamp: candles[11]?.timestamp ?? BASE_TS + 11 * DAY_MS, isConfirmed: true },
          { label: '5', candleIndex: 14, price: candles[14]?.high ?? 198, timestamp: candles[14]?.timestamp ?? BASE_TS + 14 * DAY_MS, isConfirmed: true }
        ];

  const validation = RulesEngine.validateStructure(patternType, vertices, 'BULLISH', 'ROOT', '', candles);
  return {
    id,
    name: `سناریو ${id}`,
    color: '#38bdf8',
    isPrimary: id === 'sc_main',
    isPinned: false,
    isLocked: false,
    isSelectedForTree: true,
    patternType,
    degree: 'PRIMARY',
    direction: 'BULLISH',
    vertices,
    currentWave: vertices[vertices.length - 1].label,
    completionPercentage: 85,
    validityScore: validation.validityScore,
    idealnessScore: validation.idealnessScore,
    confidenceScore: validation.confidenceScore,
    invalidationPrice: validation.invalidationPrice,
    targets: validation.targets,
    rulesResults: validation.rules,
    source: 'AI',
    timeframe: '1D',
    ...overrides
  };
}

const noop = () => {};

describe('Cross-Timeframe Projection & Pattern Conversion Helpers', () => {
  it('resolveCandlesForTimestampSpan highlights exact higher-TF bars and falls back on sub-candle containment', () => {
    const dailyCandles = makeCandles(16, DAY_MS);

    const spanSec = resolveCandlesForTimestampSpan(
      dailyCandles,
      Math.floor((BASE_TS + 4.2 * DAY_MS) / 1000),
      Math.floor((BASE_TS + 7.4 * DAY_MS) / 1000)
    );
    expect(spanSec).not.toBeNull();
    expect(spanSec!.startIndex).toBe(4);
    expect(spanSec!.endIndex).toBe(7);
    expect(spanSec!.matchedCount).toBe(4);
    expect(spanSec!.isSubCandleContained).toBe(false);

    const insideSingleBar = resolveCandlesForTimestampSpan(
      dailyCandles,
      BASE_TS + 5 * DAY_MS + 3_600_000,
      BASE_TS + 5 * DAY_MS + 14_400_000
    );
    expect(insideSingleBar).not.toBeNull();
    expect(insideSingleBar!.indices).toEqual([5]);
    expect(insideSingleBar!.matchedCount).toBe(1);
    expect(insideSingleBar!.isSubCandleContained).toBe(true);
  });

  it('getFractionalCandleIndex maps timestamps continuously between higher-TF bars', () => {
    const dailyCandles = makeCandles(10, DAY_MS);
    const midBar4 = getFractionalCandleIndex(dailyCandles, BASE_TS + 4.5 * DAY_MS);
    expect(midBar4.index).toBe(4);
    expect(midBar4.fraction).toBeCloseTo(0.5, 1);
    expect(midBar4.continuousIndex).toBeCloseTo(4.5, 1);

    const emptyRes = getFractionalCandleIndex([], BASE_TS);
    expect(emptyRes.continuousIndex).toBe(0);
  });

  it('collectDescendantSubwaves traverses subScenariosByKey & fractalTreeNodes recursively without discarded branches', () => {
    const dailyCandles = makeCandles(16, DAY_MS);
    const fourHourCandles = makeCandles(48, DAY_MS / 6);
    const rootSc = makeScenario('sc_main', 'IDEAL_CYCLE', dailyCandles);

    const subImpulse = makeScenario('sub_w1', 'IDEAL_CYCLE', fourHourCandles, {
      timeframe: '4H',
      degree: 'INTERMEDIATE',
      parentNodeId: rootSc.id,
      parentLegLabel: 'موج 0→1',
      color: '#22d3ee'
    });
    const discardedSub = makeScenario('sub_discarded', 'ZIGZAG', fourHourCandles, {
      timeframe: '4H',
      degree: 'INTERMEDIATE',
      isDiscarded: true
    });
    const nestedMinor = makeScenario('sub_w1_minor', 'ZIGZAG', fourHourCandles, {
      timeframe: '1H',
      degree: 'INTERMEDIATE',
      parentNodeId: 'sub_w1',
      parentLegLabel: 'موج 1→2',
      color: '#f59e0b'
    });

    const fNodes: FractalNode[] = [
      {
        id: 'fn_root',
        scenarioId: rootSc.id,
        scenarioName: rootSc.name,
        waveLabel: 'ریشه',
        role: 'ROOT',
        startTimestamp: rootSc.vertices[0].timestamp,
        endTimestamp: rootSc.vertices[rootSc.vertices.length - 1].timestamp,
        startPrice: rootSc.vertices[0].price,
        endPrice: rootSc.vertices[rootSc.vertices.length - 1].price,
        timeframe: '1D',
        degree: 'PRIMARY',
        patternType: 'IDEAL_CYCLE',
        vertices: rootSc.vertices,
        validityScore: rootSc.validityScore,
        isValid: true,
        color: '#38bdf8',
        children: [
          {
            id: 'fn_sub1',
            scenarioId: subImpulse.id,
            scenarioName: subImpulse.name,
            waveLabel: 'موج 0→1',
            role: 'MOTIVE',
            startTimestamp: subImpulse.vertices[0].timestamp,
            endTimestamp: subImpulse.vertices[subImpulse.vertices.length - 1].timestamp,
            startPrice: subImpulse.vertices[0].price,
            endPrice: subImpulse.vertices[subImpulse.vertices.length - 1].price,
            legIndex: 0,
            drillKey: 'ROOT_sc_main_leg0',
            timeframe: '4H',
            degree: 'INTERMEDIATE',
            patternType: 'IDEAL_CYCLE',
            vertices: subImpulse.vertices,
            validityScore: subImpulse.validityScore,
            isValid: true,
            color: '#22d3ee',
            children: []
          }
        ]
      }
    ];

    const collected = collectDescendantSubwaves({
      rootScenario: rootSc,
      subScenariosByKey: {
        ROOT_sc_main_leg0: [subImpulse, discardedSub],
        [`${subImpulse.id}__leg1`]: [nestedMinor]
      },
      fractalTreeNodes: fNodes
    });

    expect(collected.map(c => c.id)).toEqual(['sub_w1', 'sub_w1_minor']);
    expect(collected[0].depth).toBe(1);
    expect(collected[1].depth).toBe(2);
    expect(collected[0].vertices[0].displayLabel.length).toBeGreaterThan(0);
  });

  it('adaptVerticesForPatternTransition & getPatternLabelShort handle incompatible families safely', () => {
    const dailyCandles = makeCandles(16, DAY_MS);
    const impulseSc = makeScenario('sc_conv', 'IDEAL_CYCLE', dailyCandles);
    const zigzagSc = makeScenario('sc_zz', 'ZIGZAG', dailyCandles);

    const toZigzag = adaptVerticesForPatternTransition(impulseSc.vertices, 'IDEAL_CYCLE', 'ZIGZAG', 'ROOT');
    expect(toZigzag.map(v => v.label)).toEqual(['0', 'A', 'B', 'C', 'D', 'E']);

    const toTriangle = adaptVerticesForPatternTransition(impulseSc.vertices, 'IDEAL_CYCLE', 'TRIANGLE_CONVERGING', 'CORRECTIVE');
    expect(toTriangle.map(v => v.label)).toEqual(['0', 'A', 'B', 'C', 'D', 'E']);

    const toComplex = adaptVerticesForPatternTransition(impulseSc.vertices, 'IDEAL_CYCLE', 'COMPLEX_COMBINATION', 'ROOT');
    expect(toComplex.map(v => v.label)).toEqual(['0', 'W', 'X', 'Y', 'XX', 'Z']);

    const toImpulse = adaptVerticesForPatternTransition(zigzagSc.vertices, 'ZIGZAG', 'IDEAL_CYCLE', 'ROOT');
    expect(toImpulse.map(v => v.label)).toEqual(['0', '1', '2', '3']);

    expect(getPatternLabelShort('IDEAL_CYCLE').length).toBeGreaterThan(0);
    expect(getPatternLabelShort('UNKNOWN_PATTERN_XYZ' as PatternFamily)).toBe('UNKNOWN_PATTERN_XYZ');
  });

  it('TargetProjectionEngine.computeFibonacciTimeZones projects monotonic future turning windows with golden confluence', () => {
    const dailyCandles = makeCandles(24, DAY_MS);
    const impulseSc = makeScenario('sc_tz', 'IDEAL_CYCLE', dailyCandles);
    const report = TargetProjectionEngine.computeFibonacciTimeZones(impulseSc, dailyCandles);
    expect(report).not.toBeNull();
    expect(report!.scenarioId).toBe('sc_tz');
    expect(report!.baseCycleBars).toBeGreaterThanOrEqual(3);
    expect(report!.zones.length).toBe(6);

    for (let i = 1; i < report!.zones.length; i++) {
      expect(report!.zones[i].targetCandleIndex).toBeGreaterThan(report!.zones[i - 1].targetCandleIndex);
    }
    expect(report!.zones.some(z => z.isGoldenConfluence)).toBe(true);
    expect(report!.zones.some(z => z.isFuture)).toBe(true);

    const zigzagSc = makeScenario('sc_tz_zz', 'ZIGZAG', dailyCandles);
    const zzReport = TargetProjectionEngine.computeFibonacciTimeZones(zigzagSc, dailyCandles);
    expect(zzReport).not.toBeNull();
    expect(zzReport!.zones[0].waveLegLabelFa.length).toBeGreaterThan(0);

    expect(
      TargetProjectionEngine.computeFibonacciTimeZones(
        { ...impulseSc, vertices: impulseSc.vertices.slice(0, 1) },
        dailyCandles
      )
    ).toBeNull();
  });
});

describe('Component SSR Smoke Tests & Edge Guards', () => {
  const candles = makeCandles(16, DAY_MS);
  const subCandles = makeCandles(24, DAY_MS / 6);
  const scMain = makeScenario('sc_main', 'IDEAL_CYCLE', candles);
  const scAlt = makeScenario('sc_alt', 'ZIGZAG', candles, { color: '#f59e0b', isPrimary: false });
  const scLockedZero = makeScenario('sc_locked', 'ENDING_DIAGONAL', candles, {
    isLocked: true,
    vertices: scMain.vertices.map((v, i) => ({ ...v, price: i === 2 ? 0 : v.price })),
    validityScore: 42
  });
  const subImpulse = makeScenario('sub_w1', 'IDEAL_CYCLE', subCandles, {
    timeframe: '4H',
    degree: 'INTERMEDIATE',
    parentNodeId: scMain.id,
    parentLegLabel: 'موج 0→1'
  });

  const boundaryReport: TimeframeBoundaryReport = {
    highestValidTF: '1D',
    lowestValidTF: '4H',
    recommendedTFs: ['1D', '4H'],
    unreliableTFs: [],
    evaluations: {}
  };

  const subScenariosByKey = {
    ROOT_sc_main_leg0: [subImpulse]
  };
  const forest = buildCompleteElliottTree({
    rootScenarios: [scMain, scAlt],
    activeRootScenarioId: scMain.id,
    subScenariosByKey,
    activeSubIdByKey: {},
    candlesByTf: { '1D': candles, '4H': subCandles }
  });
  const summary: ValidationSummary = RulesEngine.validateStructure('IDEAL_CYCLE', scMain.vertices, 'BULLISH');
  const hoveredHighlight: TreeHoverHighlight = {
    kind: 'LEG',
    nodeId: 'leg_0',
    scenarioId: scMain.id,
    timeframe: '4H',
    label: 'موج 0→1',
    subtitle: 'شتابدار · ۵ موجی',
    color: '#22d3ee',
    startTimestamp: candles[0].timestamp,
    endTimestamp: candles[3].timestamp,
    startPrice: candles[0].low,
    endPrice: candles[3].high,
    legIndex: 0
  };

  it('renders all primary studio components cleanly with populated data and cross-TF highlights', () => {
    const htmlStudio = renderToString(
      <ChartStudio
        candles={candles}
        activeScenario={scMain}
        overlayScenarios={[scAlt]}
        onUpdateVertices={noop}
        onPatternChange={noop}
        onToggleLock={noop}
        onResetToAI={noop}
        timeframe="1D"
        assetSymbol="BTCUSDT"
        scenarioOverlayFlags={{
          ...DEFAULT_SCENARIO_OVERLAY_FLAGS,
          subwaves: true,
          targets: true,
          fibTimeZones: true
        }}
        allScenarios={[scMain, scAlt]}
        subScenariosByKey={subScenariosByKey}
        hoveredTreeHighlight={hoveredHighlight}
        selectedTreeHighlight={{ ...hoveredHighlight, isSelected: true, focusNonce: 42 }}
        onClearSelectedTreeHighlight={noop}
      />
    );
    expect(htmlStudio).toContain('BTCUSDT');
    expect(htmlStudio).toContain('cross-tf-hover-candle-highlight');
    expect(htmlStudio).toContain('fractal-path-tracer');
    expect(htmlStudio).toContain('fractal-ambient-candle');
    expect(htmlStudio).toContain('clear-tree-selection-btn');
    expect(htmlStudio).toContain('chart-projected-subwaves-layer');
    expect(htmlStudio).toContain('chart-fib-timezone-overlay');
    expect(htmlStudio).toContain('fib-timezone-horizon-hud');
    expect(htmlStudio).toContain('overlay-toggle-fib-timezone');

    const htmlDock = renderToString(
      <ChartDrawingDock
        drawingTool="SELECT"
        onSelectDrawingTool={noop}
        showMobileDrawDock={false}
        onCloseMobileDrawDock={noop}
        showPatternMenu={false}
        onSetShowPatternMenu={noop}
        lastPatternTool="ELLIOTT_IMPULSE"
        favoritePatternTools={['ELLIOTT_IMPULSE', 'ELLIOTT_CORRECTION']}
        onToggleFavoritePattern={noop}
        elliottDrawsAsScenario={true}
        canDrawScenario={true}
        onChangeElliottDrawsAsScenario={noop}
        onSelectPatternMeta={noop}
        onQuickSelectFavoritePattern={noop}
        drawColor="#22d3ee"
        onChangeDrawColor={noop}
        snapToCandleExtreme={true}
        onToggleSnap={noop}
        stayInDrawMode={false}
        onToggleStayInDrawMode={noop}
        hideDrawings={false}
        onToggleHideDrawings={noop}
        lockDrawings={false}
        onToggleLockDrawings={noop}
        drawingsCount={0}
        pendingPointsCount={0}
        canRedo={false}
        onUndo={noop}
        onRedo={noop}
        onClearAll={noop}
      />
    );
    expect(htmlDock).toContain('chart-drawing-dock');

    const htmlToolbar = renderToString(
      <ChartToolbarControls
        showDesktopToolsBar={true}
        showMobileToolsBar={false}
        onCloseMobileToolsBar={noop}
        hideToolbarLockAndReset={false}
        hideZoneControls={false}
        activeScenario={scMain}
        interactionMode="EDIT"
        onChangeInteractionMode={noop}
        hasAbsoluteBottomHandler={true}
        ruleGuardEnabled={true}
        onToggleRuleGuard={noop}
        onToggleLock={noop}
        onResetToAI={noop}
        onDownloadScreenshot={noop}
        effectiveShowPRZ={false}
        effectiveShowTMV={false}
        effectiveShowFibLayers={false}
        effectiveShowFibTimeZones={true}
        effectiveShowTargets={false}
        effectiveShowExpectedPath={false}
        effectiveShowPatternGuides={false}
        effectiveShowSubWaves={true}
        subWavesCount={1}
        hasAnyActiveOverlayLayer={true}
        onToggleOverlayLayer={noop}
        onResetAllOverlays={noop}
        tmvSpanMode="ANALYSIS"
        tmvCustomRatio={null}
        onChangeTmvSpanMode={noop}
        chartStyle="CANDLES"
        onChangeChartStyle={noop}
        scaleMode="LINEAR"
        onChangeScaleMode={noop}
        invertScale={false}
        onToggleInvertScale={noop}
        autoScale={true}
        hasCustomViewRange={false}
        priceZoom={1}
        tvEngineAvailable={false}
        onFitContent={noop}
        onZoomIn={noop}
        onZoomOut={noop}
        showEMA20={false}
        onToggleEMA20={noop}
        showEMA50={false}
        onToggleEMA50={noop}
        showEMA200={false}
        onToggleEMA200={noop}
        showSMA20={false}
        onToggleSMA20={noop}
        showBB={false}
        onToggleBB={noop}
        showVWAP={false}
        onToggleVWAP={noop}
        showRSI={false}
        onToggleRSI={noop}
        showMACD={false}
        onToggleMACD={noop}
        showVolume={false}
        onToggleVolume={noop}
        showTrendStrength={false}
        onToggleTrendStrength={noop}
        showChartHud={true}
        onToggleChartHud={noop}
        showIndicatorsMenu={false}
        onSetShowIndicatorsMenu={noop}
        showThemeMenu={false}
        onSetShowThemeMenu={noop}
        onCloseOtherMenus={noop}
        chartTheme={DEFAULT_CHART_THEME}
        onChangeChartTheme={noop}
        marketTrendRegime="IMPULSE"
        marketTrendLabelFa="روند صعودی"
      />
    );
    expect(htmlToolbar).toContain('نمایش زیر امواج');
    expect(htmlToolbar).toContain('overlay-toggle-subwaves');
    expect(htmlToolbar).toContain('overlay-toggle-fib-timezone');

    const htmlTree = renderToString(
      <InteractiveElliottTree
        forest={forest}
        activeScenarioId={scMain.id}
        onSelectScenarioNode={noop}
        onDrillLeg={noop}
        onHoverTreeNode={noop}
        onSelectTreeLeg={noop}
        selectedHighlightNodeId="leg_0"
        showSubWaves={true}
        onToggleShowSubWaves={noop}
        candles={candles}
        candlesByTf={{ '1D': candles, '4H': subCandles }}
      />
    );
    expect(htmlTree).toContain('نمایش زیر امواج');
    expect(htmlTree).toContain('tree-show-subwaves-toggle');
    expect(htmlTree).toContain('tree-subwaves-visibility-switch');
    expect(htmlTree).toContain('زیرموج‌های درخت');

    const htmlFractal = renderToString(
      <FractalTree
        currentDegree="PRIMARY"
        onSelectDegree={noop}
        activeScenario={scMain}
        onBranchScenario={noop}
        candles={candles}
        showSubWaves={true}
        onToggleShowSubWaves={noop}
      />
    );
    expect(htmlFractal.length).toBeGreaterThan(20);

    const htmlSidebar = renderToString(
      <AuditWorkspaceProvider>
        <SleekSidebar
          activeScenario={scMain}
          scenarios={[scMain, scAlt]}
          activeScenarioId={scMain.id}
          onSelectScenario={noop}
          onDuplicateScenario={noop}
          onToggleLock={noop}
          onDeleteScenario={noop}
          onNewScenario={noop}
          onPatternChange={noop}
          currentDegree="PRIMARY"
          onSelectDegree={noop}
          onBranchScenario={noop}
          boundaryReport={boundaryReport}
          activeTimeframe="1D"
          onSelectTimeframe={noop}
          candles={candles}
          onHoverTreeNode={noop}
        />
      </AuditWorkspaceProvider>
    );
    expect(htmlSidebar.length).toBeGreaterThan(50);
    expect(htmlSidebar).not.toContain('sidebar-tab-copilot');
    expect(htmlSidebar).toContain('sidebar-open-audit-btn');

    const htmlValidator = renderToString(
      <PatternValidator scenario={scMain} candles={candles} />
    );
    const htmlTargets = renderToString(
      <TargetProjectionPanel
        currentLevelScenarios={[scMain, scAlt]}
        activeScenarioId={scMain.id}
        candles={candles}
        onUpdateVertices={noop}
        onToggleLock={noop}
      />
    );
    const htmlVertices = renderToString(
      <ScenarioVertexListEditor
        scenario={scMain}
        candles={candles}
        onUpdateVertices={noop}
      />
    );
    const htmlDiag = renderToString(
      <RuleDiagnosticsPanel scenario={scMain} summary={summary} candles={candles} />
    );
    const htmlAlert = renderToString(
      <SmartRuleAlertWidget scenario={scMain} candles={candles} />
    );
    const htmlExplain = renderToString(
      <ExplainabilityPanel
        scenario={scMain}
        onApplyAlternative={noop}
        onApplyExtendedAdjustment={noop}
      />
    );
    const htmlManager = renderToString(
      <ScenarioManager
        scenarios={[scMain, scAlt]}
        activeScenarioId={scMain.id}
        onSelectScenario={noop}
        onDuplicateScenario={noop}
        onToggleLock={noop}
        onDeleteScenario={noop}
        onNewScenario={noop}
        onPatternChange={noop}
        candles={candles}
      />
    );
    const htmlWiz2 = renderToString(
      <WizardStep2Scenarios
        highestTF="1D"
        scenarios={[scMain, scAlt]}
        activeScenarioId={scMain.id}
        overlayScenarioIds={[scMain.id]}
        onSelectScenario={noop}
        onToggleOverlay={noop}
        onToggleKeepForTree={noop}
        onToggleDiscard={noop}
        onPatternChange={noop}
        onApplySuggestedAlternative={noop}
        onUpdateVertices={noop}
        interactionMode="EDIT"
        onChangeInteractionMode={noop}
        onCreateScratchScenario={noop}
        onBackToStep1={noop}
        onProceedToStep3={noop}
        onRegenerateScenarios={noop}
        candles={candles}
      />
    );
    const htmlWiz3 = renderToString(
      <WizardStep3DrillDown
        confirmedLowestTF="4H"
        maxAllowedDegree={4}
        fractalTreeNodes={[]}
        activeRootNodeId="fn_root"
        onSelectRootNode={noop}
        drillStack={[]}
        onDrillIntoLeg={noop}
        onJumpToBreadcrumb={noop}
        activeSubScenarios={[scMain]}
        activeSubScenarioId={scMain.id}
        overlayScenarioIds={[scMain.id]}
        onSelectSubScenario={noop}
        onToggleOverlay={noop}
        onToggleKeepSubScenario={noop}
        onToggleDiscardSubScenario={noop}
        onPatternChange={noop}
        onUpdateVertices={noop}
        interactionMode="EDIT"
        onChangeInteractionMode={noop}
        onCreateScratchScenario={noop}
        onBackToStep2={noop}
        activeLevelScenario={scMain}
        rootScenarios={[scMain, scAlt]}
        subScenariosByKey={subScenariosByKey}
        onHoverTreeNode={noop}
        showSubWaves={true}
        onToggleShowSubWaves={noop}
        candles={candles}
        candlesByTf={{ '1D': candles, '4H': subCandles }}
      />
    );

    const htmlWiz3Drilled = renderToString(
      <WizardStep3DrillDown
        confirmedLowestTF="4H"
        maxAllowedDegree={4}
        fractalTreeNodes={[]}
        activeRootNodeId="fn_root"
        onSelectRootNode={noop}
        drillStack={[
          {
            nodeId: 'fn_sub1',
            parentScenarioId: scMain.id,
            parentScenarioName: scMain.name,
            parentTimeframe: '1D',
            targetTimeframe: '4H',
            waveLabel: 'موج 0→1',
            role: 'MOTIVE',
            direction: 'BULLISH',
            startTimestamp: subImpulse.vertices[0].timestamp,
            endTimestamp: subImpulse.vertices[subImpulse.vertices.length - 1].timestamp,
            startPrice: subImpulse.vertices[0].price,
            endPrice: subImpulse.vertices[subImpulse.vertices.length - 1].price,
            degree: 'INTERMEDIATE',
            legIndex: 0
          }
        ]}
        onDrillIntoLeg={noop}
        onJumpToBreadcrumb={noop}
        activeSubScenarios={[subImpulse]}
        activeSubScenarioId={subImpulse.id}
        overlayScenarioIds={[subImpulse.id]}
        onSelectSubScenario={noop}
        onToggleOverlay={noop}
        onToggleKeepSubScenario={noop}
        onToggleDiscardSubScenario={noop}
        onPatternChange={noop}
        onUpdateVertices={noop}
        interactionMode="EDIT"
        onChangeInteractionMode={noop}
        onCreateScratchScenario={noop}
        onBackToStep2={noop}
        activeLevelScenario={subImpulse}
        rootScenarios={[scMain, scAlt]}
        subScenariosByKey={subScenariosByKey}
        onHoverTreeNode={noop}
        showSubWaves={true}
        onToggleShowSubWaves={noop}
        candles={subCandles}
        candlesByTf={{ '1D': candles, '4H': subCandles }}
      />
    );

    const htmlDashboard = renderToString(
      <ScenarioDashboardPanel
        scenarios={[scMain, scAlt]}
        activeScenarioId={scMain.id}
        overlayScenarioIds={[scMain.id]}
        onSelectScenario={noop}
        onToggleOverlay={noop}
        candles={candles}
      />
    );

    expect(htmlValidator.length).toBeGreaterThan(20);
    expect(htmlTargets.length).toBeGreaterThan(20);
    expect(htmlVertices.length).toBeGreaterThan(20);
    expect(htmlDiag.length).toBeGreaterThan(20);
    expect(htmlAlert.length).toBeGreaterThan(20);
    expect(htmlExplain.length).toBeGreaterThan(20);
    expect(htmlManager).toContain('fei-scenario-enter');
    expect(htmlManager).toContain('fei-validity-badge');
    expect(htmlManager).toContain(`studio-validity-badge-${scMain.id}`);
    expect(htmlDashboard).toContain('fei-scenario-enter');
    expect(htmlDashboard).toContain(`dashboard-validity-badge-${scMain.id}`);
    expect(htmlWiz2).toContain('fei-scenario-enter');
    expect(htmlWiz2).toContain(`wizard2-validity-badge-${scMain.id}`);
    expect(htmlWiz2).not.toContain('wizard2-tab-confirmation');
    expect(htmlWiz3Drilled).toContain('fei-scenario-enter');
    expect(htmlWiz3Drilled).toContain(`wizard3-validity-badge-${subImpulse.id}`);
    expect(htmlWiz3Drilled).not.toContain('wizard3-tab-confirmation');
    expect(htmlWiz3).toContain('نمایش زیر امواج');
    expect(htmlWiz3).not.toContain('wizard3-tab-confirmation');
  });

  it('survives defensive edge cases: empty candles, zero prices, locked scenarios, and unknown patterns', () => {
    const emptyStudio = renderToString(
      <ChartStudio
        candles={[]}
        activeScenario={scLockedZero}
        onUpdateVertices={noop}
        onPatternChange={noop}
        onToggleLock={noop}
        onResetToAI={noop}
        timeframe="1D"
        assetSymbol="BTCUSDT"
      />
    );
    const edgeValidator = renderToString(
      <PatternValidator scenario={scLockedZero} candles={[]} />
    );
    const edgeTargets = renderToString(
      <TargetProjectionPanel
        currentLevelScenarios={[scLockedZero]}
        activeScenarioId={scLockedZero.id}
        candles={[]}
        onUpdateVertices={noop}
        onToggleLock={noop}
      />
    );
    const edgeVertices = renderToString(
      <ScenarioVertexListEditor
        scenario={scLockedZero}
        candles={[]}
        onUpdateVertices={noop}
      />
    );
    expect(emptyStudio.length).toBeGreaterThan(20);
    expect(edgeValidator.length).toBeGreaterThan(20);
    expect(edgeTargets.length).toBeGreaterThan(20);
    expect(edgeVertices.length).toBeGreaterThan(20);

    // Unified AuditWorkspaceWindow renders cleanly across all layout modes (including DOCK_TOP)
    const basePrefs = loadAuditWindowPrefs();
    for (const mode of ['DOCK_RIGHT', 'DOCK_LEFT', 'DOCK_TOP', 'DOCK_BOTTOM', 'FLOAT', 'FULLSCREEN', 'MINIMIZED'] as const) {
      const htmlAuditWindow = renderToString(
        <AuditWorkspaceWindow
          scope="APP"
          prefs={{ ...basePrefs, mode }}
          onChangePrefs={noop}
          scenarioName={scMain.name}
          scenarioColor={scMain.color}
          patternLabel={getPatternLabelShort(scMain.patternType)}
          validityScore={summary.validityScore}
          hardFailsCount={0}
          warningsCount={1}
          onClose={noop}
        >
          {({ isWideLayout }) => (
            <PatternValidator
              scenario={scMain}
              candles={candles}
              embedded
              isWideLayout={isWideLayout}
            />
          )}
        </AuditWorkspaceWindow>
      );
      if (mode === 'MINIMIZED') {
        expect(htmlAuditWindow).toContain('audit-window-minimized');
        expect(htmlAuditWindow).toContain('data-window-scope="APP"');
      } else {
        expect(htmlAuditWindow).toContain('audit-workspace-window');
        expect(htmlAuditWindow).toContain('data-window-scope="APP"');
        expect(htmlAuditWindow).toContain('audit-tab-action-center');
        expect(htmlAuditWindow).toContain('audit-tab-rules-audit');
        expect(htmlAuditWindow).toContain('audit-tab-patterns-traits');
        expect(htmlAuditWindow).toContain('audit-visual-timeline-stepper');
      }
    }

    const htmlProviderShell = renderToString(
      <AuditWorkspaceProvider>
        <div data-testid="provider-mounted">
          <ChartStudio
            candles={candles}
            activeScenario={scMain}
            overlayScenarios={[]}
            onUpdateVertices={noop}
            timeframe="1D"
            assetSymbol="BTCUSDT"
          />
          <AppAuditWorkspaceHost />
        </div>
      </AuditWorkspaceProvider>
    );
    expect(htmlProviderShell).toContain('provider-mounted');
    expect(htmlProviderShell).toContain('BTCUSDT');
    expect(htmlProviderShell).not.toContain('ممیزی کل اپ');

    const htmlOpenAuditHost = renderToString(
      <AuditWorkspaceProvider
        initialIsOpen
        initialLiveBinding={{
          bindingKey: 'test::audit::host',
          scenario: scMain,
          scenarios: [scMain, scAlt],
          candles,
          candlesByTf: { '1D': candles, '4H': subCandles },
          marketType: 'CRYPTO',
          timeframe: '1D',
          parentRole: 'ROOT',
          parentWaveLabel: ''
        }}
      >
        <AppAuditWorkspaceHost />
      </AuditWorkspaceProvider>
    );
    expect(htmlOpenAuditHost).toContain('app-wide-audit-host');
    expect(htmlOpenAuditHost).toContain('audit-workspace-window');
    expect(htmlOpenAuditHost).toContain('audit-window-section-validator');
    expect(htmlOpenAuditHost).toContain('audit-window-section-deck');
    expect(htmlOpenAuditHost).toContain('audit-window-section-pipeline');
    expect(htmlOpenAuditHost).toContain('audit-mode-dock-right');
    expect(htmlOpenAuditHost).toContain('audit-mode-dock-left');
    expect(htmlOpenAuditHost).toContain('audit-mode-dock-top');
    expect(htmlOpenAuditHost).toContain('audit-mode-dock-bottom');
    expect(htmlOpenAuditHost).toContain('audit-mode-float');
    expect(htmlOpenAuditHost).toContain('audit-mode-fullscreen');

    for (const pos of ['LEFT', 'TOP', 'BOTTOM'] as DockPosition[]) {
      const htmlDockPanel = renderToString(
        <AppThemeProvider>
          <DockableWorkspacePanel
            dockPosition={pos}
            onChangeDockPosition={noop}
            sizePx={pos === 'LEFT' ? 420 : 310}
            onChangeSizePx={noop}
            onResetSize={noop}
            isFullscreen={false}
            onToggleFullscreen={noop}
            isCollapsed={false}
            onToggleCollapse={noop}
            onApplyPreset={noop}
            title="پنل تحلیل و سناریوها"
            testIdPrefix="test-dock"
          >
            <div>panel body</div>
          </DockableWorkspacePanel>
        </AppThemeProvider>
      );
      expect(htmlDockPanel).not.toContain('data-panel-theme');
      expect(htmlDockPanel).not.toContain('test-dock-theme-switcher');
      expect(htmlDockPanel).toContain('test-dock-preset-selector');
    }

    const htmlSdd = renderToString(
      <AppThemeProvider>
        <SddAndCodeViewer />
      </AppThemeProvider>
    );
    expect(htmlSdd).toContain('sdd-and-code-viewer');
    expect(htmlSdd).toContain('sdd-tab-catalog');
    expect(htmlSdd).not.toContain('sdd-tab-mcp');
    expect(htmlSdd).not.toContain('mcp-workspace-viewer');

    const htmlMcp = renderToString(
      <AppThemeProvider>
        <McpWorkspaceViewer />
      </AppThemeProvider>
    );
    expect(htmlMcp).toContain('mcp-workspace-viewer');
    expect(htmlMcp).toContain('mcp-tab-tools');
    expect(htmlMcp).toContain('mcp-tab-resources');
    expect(htmlMcp).toContain('mcp-tab-prompts');
    expect(htmlMcp).toContain('mcp-tab-swagger');
    expect(htmlMcp).not.toContain('mcp-tab-docs');
    expect(htmlMcp).toContain('mcp-tab-config');

    const htmlDocs = renderToString(
      <AppThemeProvider>
        <McpDocsReference />
      </AppThemeProvider>
    );
    expect(htmlDocs).toContain('mcp-docs-reference');
    expect(htmlDocs).toContain('mcp-docs-audit-guide');

    const htmlGlobalSymbolBar = renderToString(
      <MarketSymbolSelector
        currentAsset={SUPPORTED_ASSETS[0]}
        allAssets={SUPPORTED_ASSETS}
        customAssets={[]}
        isMarketLoading={false}
        liveSourceLabel="Binance Spot"
        latestPrice={94250.5}
        priceChangePct={2.45}
        onSelectAsset={noop}
        onRefreshMarketData={noop}
      />
    );
    expect(htmlGlobalSymbolBar).toContain('global-market-symbol-bar');
    expect(htmlGlobalSymbolBar).toContain('market-hub-btn-TSE_IRAN');
    expect(htmlGlobalSymbolBar).toContain('market-hub-btn-FOREX');
    expect(htmlGlobalSymbolBar).toContain('market-hub-btn-CRYPTO');
    expect(htmlGlobalSymbolBar).toContain('market-hub-btn-COMMODITY');
    expect(htmlGlobalSymbolBar).toContain('94,250.50');
    expect(htmlGlobalSymbolBar).toContain('+2.45%');
  });
});

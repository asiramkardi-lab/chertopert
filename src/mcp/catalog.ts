/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * FEI Model Context Protocol (MCP) Browser-Safe Full-Coverage Manifest & Catalog
 * Lists all 72 Tools, 18 Resources / URI Templates, and 18 Prompts / Skills
 * strictly aligned with Step 1 -> Step 2 -> Step 3 flow + separate optional Audit panel.
 */

export type McpDomainId =
  | 'MARKET_DATA'
  | 'INDICATORS_PIVOTS'
  | 'RULES_TOLERANCE'
  | 'PATTERN_ENGINES'
  | 'PROJECTIONS_GEOMETRY'
  | 'FRACTAL_WORKSPACE'
  | 'E2E_WORKFLOWS';

export type McpGranularity = 'GRANULAR' | 'COMPOSITE' | 'END_TO_END';

export interface McpToolCatalogItem {
  name: string;
  title: string;
  domain: McpDomainId;
  granularity: McpGranularity;
  description: string;
  engineSource: string;
  sampleInput: Record<string, unknown>;
}

export interface McpResourceCatalogItem {
  name: string;
  uri: string;
  isTemplate: boolean;
  mimeType: string;
  title: string;
  description: string;
}

export interface McpPromptSkillCatalogItem {
  name: string;
  title: string;
  category: 'WIZARD_STEP' | 'SEPARATE_AUDIT' | 'PATTERN_SKILL' | 'PROJECTION_SKILL' | 'MULTI_TF';
  description: string;
  args: Array<{ name: string; required: boolean; description: string }>;
  sampleArgs: Record<string, string>;
}

export const MCP_PROTOCOL_META = {
  serverName: 'fractal-elliott-intelligence',
  serverTitle: 'Fractal Elliott Intelligence (FEI) MCP Server',
  version: '2.0.0',
  protocolStandard: 'Model Context Protocol (2025-03-26 Streamable HTTP & Stdio)',
  endpointPath: '/mcp',
  stdioEntrypoint: 'mcp-server.ts',
  workflowInvariant:
    'Wizard enforces Step 1 (Boundaries & Absolute Bottom) -> Step 2 (Higher-TF Macro Scenarios) -> Step 3 (Lower-TF Fractal Tree); Audit (ممیزی و ارزیابی تغییرات) runs as an independent separate optional workspace.'
} as const;

export const MCP_TOOLS_CATALOG: readonly McpToolCatalogItem[] = [
  // 1. MARKET DATA (7)
  {
    name: 'market_list_presets',
    title: 'List All Market Presets (Crypto, Commodity, Forex, TSE Iran)',
    domain: 'MARKET_DATA',
    granularity: 'GRANULAR',
    description: 'Returns official FEI MARKET_ASSETS catalog with optional marketType filtering.',
    engineSource: 'src/data/marketDataService.ts',
    sampleInput: { marketType: 'CRYPTO' }
  },
  {
    name: 'market_search_assets',
    title: 'Search Live Assets (Binance, Yahoo Finance, TSETMC)',
    domain: 'MARKET_DATA',
    granularity: 'GRANULAR',
    description: 'Searches remote exchanges or built-in catalog via MarketDataService.searchLiveAssets.',
    engineSource: 'src/data/marketDataService.ts',
    sampleInput: { query: 'BTC', marketType: 'ALL' }
  },
  {
    name: 'market_get_candles',
    title: 'Fetch or Synthesize Single-Timeframe OHLCV Candles',
    domain: 'MARKET_DATA',
    granularity: 'GRANULAR',
    description: 'Resolves real live exchange OHLCV candles or deterministic realistic series.',
    engineSource: 'src/server/marketProxy.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D', limit: 120, useLiveMarket: false }
  },
  {
    name: 'market_get_multi_tf',
    title: 'Load Synchronized Multi-Timeframe OHLCV Bundle',
    domain: 'MARKET_DATA',
    granularity: 'COMPOSITE',
    description: 'Resolves aligned multi-timeframe candles (1M..15M) in a single call.',
    engineSource: 'src/server/marketProxy.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', timeframes: ['1M', '1W', '1D', '4H'], useLiveMarket: false }
  },
  {
    name: 'market_generate_fractal_candles',
    title: 'Generate Deterministic Elliott Fractal Synthetic Candles',
    domain: 'MARKET_DATA',
    granularity: 'GRANULAR',
    description: 'Synthesizes realistic fractal OHLCV candles calibrated to Elliott pattern benchmarks.',
    engineSource: 'src/data/sampleMarketData.ts',
    sampleInput: { assetId: 'ETHUSDT', timeframe: '4H', count: 120 }
  },
  {
    name: 'market_normalize_symbol',
    title: 'Normalize & Format Persian/English Market Symbols & Currencies',
    domain: 'MARKET_DATA',
    granularity: 'GRANULAR',
    description: 'Normalizes Persian numerals/characters to ASCII ticker symbols and price formatting.',
    engineSource: 'src/data/marketDataService.ts',
    sampleInput: { rawQuery: 'فولاد', assetId: 'FOLD1' }
  },
  {
    name: 'market_aggregate_and_adjust',
    title: 'Aggregate Timeframes (e.g. Daily→Weekly) & TSE Dividend/Split Adjustment',
    domain: 'MARKET_DATA',
    granularity: 'GRANULAR',
    description: 'Aggregates raw candles to higher TF or adjusts TSE Iran prices for dividends/splits.',
    engineSource: 'src/engine/marketAggregation.ts',
    sampleInput: { operation: 'AGGREGATE_TO_WEEKLY', assetId: 'BTCUSDT', timeframe: '1D' }
  },

  // 2. INDICATORS & PIVOTS (6)
  {
    name: 'data_validate_ohlcv_preflight',
    title: 'Validate OHLCV Integrity & Input Preflight Check',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Audits candle count, duplicates, flat lines, NaN values, and high/low consistency.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D', useLiveMarket: false }
  },
  {
    name: 'pivot_calculate_atr_and_swings',
    title: 'Calculate ATR(14) & Adaptive Multi-Scale ZigZag Swing Pivots',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Computes Wilder ATR and adaptive High/Low swing pivots via PivotDetector.',
    engineSource: 'src/engine/pivotDetector.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D', atrMultiplier: 0.75 }
  },
  {
    name: 'pivot_find_lows_and_bottom',
    title: 'Find Absolute Bottom & Valid Higher Lows (Concept C14)',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'COMPOSITE',
    description: 'Locates Absolute Bottom / High, validates 5-bar buffer, and ranks subsequent Valid Lows.',
    engineSource: 'src/engine/pivotDetector.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1W', direction: 'BULLISH' }
  },
  {
    name: 'indicator_compute_suite',
    title: 'Compute Technical Indicators (SMA, EMA, Bollinger, RSI, MACD, VWAP, Heikin-Ashi)',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'COMPOSITE',
    description: 'Computes exact studio overlay & oscillator series across candles.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D', indicators: ['SMA', 'EMA', 'RSI', 'MACD'] }
  },
  {
    name: 'trend_classify_regime_and_strength',
    title: 'Classify Market Trend Regime & Wave RSI/Volume Momentum Strength',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'COMPOSITE',
    description: 'Runs Session 2 Efficiency Ratio trend classifier plus Wilder RSI(14) divergence & momentum.',
    engineSource: 'src/engine/trendStrengthIndicator.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D', rsiPeriod: 14 }
  },
  {
    name: 'chart_scale_and_tv_mapping',
    title: 'TradingView Symbol/Interval Mapping, Price Precision & Log/Percent Scale Transforms',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Maps assetId/timeframe to TradingView symbols, computes precision, Linear/Log/Percent transforms.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', timeframe: '1D', scaleMode: 'LOG', price: 68500, basePrice: 60000 }
  },

  // 3. RULES, TOLERANCE & AUDIT (8)
  {
    name: 'tolerance_evaluate_cardinal_rules',
    title: 'Evaluate 3 Cardinal Elliott Rules with Dynamic Volatility Tolerance Layer',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Checks Rules 1–3 using ATR-adaptive tolerance zones (STRICT/RELAXED/NONE).',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: {
      assetId: 'BTCUSDT',
      timeframe: '1D',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      vertices: [
        { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
        { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
        { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
        { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true },
        { label: '4', price: 61000, timestamp: 1704000000000, candleIndex: 75, isConfirmed: true },
        { label: '5', price: 78000, timestamp: 1705000000000, candleIndex: 95, isConfirmed: true }
      ]
    }
  },
  {
    name: 'tolerance_guard_vertex_edit',
    title: 'Guard & Clamp Proposed Vertex Price Edit Against Cardinal Hard Limits',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Checks whether dragging a vertex breaks Cardinal Rules and optionally clamps safely.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: {
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      editedVertexIndex: 2,
      proposedPrice: 39000,
      vertices: [
        { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
        { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
        { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
        { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true }
      ]
    }
  },
  {
    name: 'rules_validate_structure',
    title: 'Full Pattern Rules Validation (Hard, Soft, Sequential Phases & Scoring)',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Runs RulesEngine.validateStructure for any Elliott wave pattern & subwave role.',
    engineSource: 'src/engine/rulesEngine.ts',
    sampleInput: {
      assetId: 'BTCUSDT',
      timeframe: '1D',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      vertices: [
        { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
        { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
        { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
        { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true },
        { label: '4', price: 61000, timestamp: 1704000000000, candleIndex: 75, isConfirmed: true },
        { label: '5', price: 78000, timestamp: 1705000000000, candleIndex: 95, isConfirmed: true }
      ]
    }
  },
  {
    name: 'rules_evaluate_all_patterns',
    title: 'Multi-Pattern Priority Evaluation & Pattern Ranking (C06)',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Evaluates all eligible Elliott patterns against vertices and ranks by priority tier & validity.',
    engineSource: 'src/engine/rulesEngine.ts',
    sampleInput: {
      assetId: 'BTCUSDT',
      timeframe: '1D',
      direction: 'BULLISH',
      vertices: [
        { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
        { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
        { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
        { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true },
        { label: '4', price: 61000, timestamp: 1704000000000, candleIndex: 75, isConfirmed: true },
        { label: '5', price: 78000, timestamp: 1705000000000, candleIndex: 95, isConfirmed: true }
      ]
    }
  },
  {
    name: 'rules_generate_candidates_and_fixes',
    title: 'Generate Pivot-Based Scenarios & Suggested Vertex/Pattern Auto-Fixes',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Generates clean pivot wave candidates or recommends concrete pattern/vertex fixes.',
    engineSource: 'src/engine/rulesEngine.ts',
    sampleInput: { operation: 'GENERATE_CANDIDATES', assetId: 'BTCUSDT', timeframe: '1D', parentRole: 'ROOT' }
  },
  {
    name: 'rules_audit_smart_alerts',
    title: 'Real-Time Smart Rule Deviations & Invalidation Proximity Alerts',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Detects edge-case rule deviations, invalidation proximity, and repair suggestions.',
    engineSource: 'src/engine/smartRuleAlertEngine.ts',
    sampleInput: {
      assetId: 'BTCUSDT',
      timeframe: '1D',
      scenario: {
        id: 'sample_1',
        name: 'Sample Cycle',
        color: '#22d3ee',
        isPrimary: true,
        isLocked: false,
        isSelectedForTree: true,
        isPartial: false,
        patternType: 'IDEAL_CYCLE',
        degree: 'PRIMARY',
        direction: 'BULLISH',
        vertices: [
          { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
          { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
          { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
          { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true }
        ],
        currentWave: '3',
        completionPercentage: 65,
        validityScore: 88,
        idealnessScore: 85,
        confidenceScore: 84,
        invalidationPrice: 40000,
        targets: [],
        rulesResults: [],
        source: 'AI',
        timeframe: '1D'
      }
    }
  },
  {
    name: 'rules_validate_specialized_filters',
    title: 'Validate Flat Flags, TSE Market Terminals, Timeframes & Overlapping Structures',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Runs FlatPatternValidator, MarketTerminalValidator, TimeframeValidator & sequential helpers.',
    engineSource: 'src/engine/rulesEngine.ts',
    sampleInput: {
      assetId: 'BTCUSDT',
      timeframe: '1D',
      patternType: 'FLAT_EXPANDED',
      direction: 'BULLISH',
      vertices: [
        { label: '0', price: 50000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
        { label: 'A', price: 42000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
        { label: 'B', price: 51500, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
        { label: 'C', price: 40500, timestamp: 1703000000000, candleIndex: 55, isConfirmed: true }
      ]
    }
  },
  {
    name: 'rules_batch_audit_and_export',
    title: 'Batch Evaluate Multiple Scenarios & Export Structured Audit Package',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Batch re-validates scenario arrays and packages audit summary for export.',
    engineSource: 'src/engine/scenarioBatchUtils.ts',
    sampleInput: {
      assetId: 'BTCUSDT',
      timeframe: '1D',
      scenarios: [
        {
          id: 'sc_batch_1',
          name: 'Primary Impulse',
          color: '#38bdf8',
          isPrimary: true,
          isLocked: false,
          isSelectedForTree: true,
          isPartial: false,
          patternType: 'IDEAL_CYCLE',
          degree: 'PRIMARY',
          direction: 'BULLISH',
          vertices: [
            { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
            { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
            { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
            { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true }
          ],
          currentWave: '3',
          completionPercentage: 65,
          validityScore: 88,
          idealnessScore: 85,
          confidenceScore: 84,
          invalidationPrice: 40000,
          targets: [],
          rulesResults: [],
          source: 'AI',
          timeframe: '1D'
        }
      ]
    }
  },

  // 4. PATTERN ENGINES (8)
  {
    name: 'pattern_diagonal_analyze',
    title: 'Session 9: Diagonal, Leading/Ending Diagonal & Anti-Diagonal Analyzer',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Detects convergent/expanding wedge channels, 3-3-3-3-3 subdivisions & post-diagonal reversals.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: {
      w1Start: 100, w1End: 130, w2Start: 130, w2End: 112,
      w3Start: 112, w3End: 136, w4Start: 136, w4End: 122, w5Start: 122, w5End: 141
    }
  },
  {
    name: 'pattern_zigzag_analyze',
    title: 'Session 10: Zigzag 5-3-5 Structure & Post-Zigzag Target Calculator',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Validates Zigzag A-B-C structure (B < 100% A) and calculates post-zigzag Fibonacci targets.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { aStart: 100, aEnd: 80, bStart: 80, bEnd: 92, cStart: 92, cEnd: 70 }
  },
  {
    name: 'pattern_entry_strategy_analyze',
    title: 'Session 11: Actionable Entry Strategy (W2/W4 Zones, 1-Step vs 2-Step)',
    domain: 'PATTERN_ENGINES',
    granularity: 'COMPOSITE',
    description: 'Computes Golden Zone entry triggers, stop levels, 1-step/2-step sizing & Wave 2 vs A warnings.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D' }
  },
  {
    name: 'pattern_flat_analyze',
    title: 'Session 12: Regular / Expanded / Running Flat (3-3-5) Engine',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Classifies Flat A-B-C structures using B/A retracement and C termination.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { aStart: 100, aEnd: 80, bStart: 80, bEnd: 103, cStart: 103, cEnd: 78 }
  },
  {
    name: 'pattern_triangle_analyze',
    title: 'Session 13: Contracting / Expanding Triangle (3-3-3-3-3) & Thrust Engine',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Validates A-B-C-D-E converging/expanding trendlines, Wave E fakeout & post-triangle thrust.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: {
      aStart: 100, aEnd: 130, bStart: 130, bEnd: 108, cStart: 108, cEnd: 126,
      dStart: 126, dEnd: 113, eStart: 113, eEnd: 121
    }
  },
  {
    name: 'pattern_complex_analyze',
    title: 'Session 14: Complex Double/Triple Combinations (W-X-Y & W-X-Y-XX-Z)',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Validates X-wave linkage (<95%), forbidden Triangle-first placement & last-resort priority.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: {
      wStart: 100, wEnd: 85, xStart: 85, xEnd: 94, yStart: 94, yEnd: 79,
      wPattern: 'ZIGZAG', xPattern: 'ZIGZAG', yPattern: 'FLAT_REGULAR'
    }
  },
  {
    name: 'pattern_extension_tmv_analyze',
    title: 'Sessions 15–17: Extension Engine (Waves 1, 3, 5 Extended, Double Ext & Failure 5)',
    domain: 'PATTERN_ENGINES',
    granularity: 'COMPOSITE',
    description: 'Detects extended waves (>=161.8%), Truncated/Failure Wave 5, double extensions & TMV.',
    engineSource: 'src/engine/extensionEngine.ts',
    sampleInput: { operation: 'FULL_SCENARIO', assetId: 'BTCUSDT', timeframe: '1D' }
  },
  {
    name: 'pattern_characteristics_analyze',
    title: 'Sessions 18–19: Fibonacci Personality Clusters & S19 Golden Ratio Target Matrix',
    domain: 'PATTERN_ENGINES',
    granularity: 'COMPOSITE',
    description: 'Evaluates Golden Ratio wave personalities, alternation and dynamic risk-reward TP clusters.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D' }
  },

  // 5. PROJECTIONS & GEOMETRY (4)
  {
    name: 'projection_project_scenario',
    title: 'Full Scenario Target, Extension, Active-Leg PRZ & 3-Point TMV Engine',
    domain: 'PROJECTIONS_GEOMETRY',
    granularity: 'COMPOSITE',
    description: 'Runs TargetProjectionEngine + FractalEngine active-leg TMV/PRZ overlap calculation.',
    engineSource: 'src/engine/targetProjectionEngine.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D' }
  },
  {
    name: 'projection_fibonacci_tools_and_time',
    title: 'Fibonacci Tool Selection Validator, Importance Catalog & Time Zones',
    domain: 'PROJECTIONS_GEOMETRY',
    granularity: 'GRANULAR',
    description: 'Enforces Advanced Elliott tool usage rules, level confluence scoring, TMV/PRZ overlap & Fib Time Zones.',
    engineSource: 'src/engine/targetProjectionEngine.ts',
    sampleInput: { operation: 'CATALOG_AND_TOOL_CHECK', toolType: 'RETRACEMENT', waveRole: '2' }
  },
  {
    name: 'projection_confluence_zones',
    title: 'Multi-Wave Fibonacci Confluence Clusters (PRZ Zones)',
    domain: 'PROJECTIONS_GEOMETRY',
    granularity: 'COMPOSITE',
    description: 'Aggregates retracement, extension, and equality levels across legs into PRZ clusters.',
    engineSource: 'src/engine/confluenceZonesEngine.ts',
    sampleInput: { tolerancePct: 1.8 }
  },
  {
    name: 'projection_angle_penetration',
    title: 'Scale-Invariant Wave Slope Angles, Divergence & Penetration Depth',
    domain: 'PROJECTIONS_GEOMETRY',
    granularity: 'COMPOSITE',
    description: 'Computes slope angles, velocity ratios, consecutive wave divergence & penetration ladder.',
    engineSource: 'src/engine/anglePenetrationEngine.ts',
    sampleInput: { parentRole: 'ROOT' }
  },

  // 6. FRACTAL TREE & WORKSPACE (6)
  {
    name: 'fractal_evaluate_boundaries_and_degrees',
    title: 'Timeframe Boundaries, Wave Degree Assignments & Cycle Promotion',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'COMPOSITE',
    description: 'Evaluates valid TF ranges, V/W/Bold/Simple degrees, 4-degree Red caps & breakout promotions.',
    engineSource: 'src/engine/fractalEngine.ts',
    sampleInput: { operation: 'BOUNDARIES', assetId: 'BTCUSDT', marketType: 'CRYPTO' }
  },
  {
    name: 'fractal_refine_and_check_consistency',
    title: 'Multi-Timeframe Cycle Refinement, Wave Nature & Parent-Child Consistency',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'COMPOSITE',
    description: 'Refines waves 1M->15M (respecting TSE Iran <4H rule), classifies Impulsive vs Fractal legs.',
    engineSource: 'src/engine/fractalEngine.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', startTf: '1W' }
  },
  {
    name: 'fractal_sync_hierarchy',
    title: 'Bottom-Up & Top-Down Fractal Hierarchy Synchronization',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'GRANULAR',
    description: 'Propagates edits Bottom-Up or Top-Down and resolves cross-TF candle spans/descendants.',
    engineSource: 'src/engine/fractalSyncEngine.ts',
    sampleInput: { mode: 'TOP_DOWN', assetId: 'BTCUSDT', highestTimeframe: '1W' }
  },
  {
    name: 'fractal_build_complete_tree',
    title: 'Build Complete Multi-Scenario Recursive Elliott Fractal Tree',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'COMPOSITE',
    description: 'Constructs ElliottFractalForest with subdivision signatures, per-leg expectations & rule stats.',
    engineSource: 'src/engine/fractalTreeBuilder.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', confirmedLowestTF: '4H' }
  },
  {
    name: 'drawing_pattern_tools_and_ratios',
    title: 'TradingView Harmonic/Elliott Drawing Tools, Ratios & Vertex Labeling',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'GRANULAR',
    description: 'Lists 11 pattern tools, computes harmonic ratios, converts drawings to WaveVertex[].',
    engineSource: 'src/engine/patternDrawingTools.ts',
    sampleInput: { operation: 'CATALOG', toolKind: 'ELLIOTT_IMPULSE', patternType: 'IDEAL_CYCLE' }
  },
  {
    name: 'workspace_theme_and_draft_utils',
    title: 'Global Light/Dark App Theme, Chart Themes, Dock Layout Presets & SDD Knowledge',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'GRANULAR',
    description: 'Inspects global Light/Dark mode (`fei_app_color_mode_v1`), 5 Chart themes, 6 Dock presets & SDD KB.',
    engineSource: 'src/engine/chartTheme.ts',
    sampleInput: { section: 'ALL', chartPresetId: 'minimal-dark' }
  },

  // 7. END-TO-END WORKFLOWS (7)
  {
    name: 'e2e_run_top_down_pipeline',
    title: 'Run Complete 11-Step Top-Down Pipeline & 15 Edge-Case Tables',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Executes TopDownPipelineEngine across Steps 0..11 & all 15 edge-case boundary tables.',
    engineSource: 'src/engine/topDownPipeline.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', direction: 'BULLISH' }
  },
  {
    name: 'e2e_wizard_step1_setup',
    title: 'E2E Wizard Step 1: Timeframe Boundaries & Absolute Bottom',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Step 1 of 3: finds valid TF range, optimal start TF & Absolute Bottom -> Step 2 (Macro Scenarios).',
    engineSource: 'src/engine/topDownPipeline.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', direction: 'BULLISH' }
  },
  {
    name: 'e2e_wizard_step2_macro_discovery',
    title: 'E2E Wizard Step 2: Higher-TF Macro Scenarios Discovery',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Step 2 of 3 immediately after Step 1: generates prioritized macro scenarios -> Step 3 (Fractal Tree).',
    engineSource: 'src/engine/topDownPipeline.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', highestTimeframe: '1W', direction: 'BULLISH' }
  },
  {
    name: 'e2e_wizard_step3_fractal_tree',
    title: 'E2E Wizard Step 3: Lower-TF Fractal Tree & Subwave Decomposition',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Step 3 of 3 immediately after Step 2: refines lower TFs and builds complete recursive Fractal Tree.',
    engineSource: 'src/engine/fractalTreeBuilder.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', confirmedLowestTF: '4H' }
  },
  {
    name: 'e2e_analyze_asset_from_scratch',
    title: 'Full End-to-End Multi-TF Asset Elliott Analysis (Steps 1 → 2 → 3)',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Single-call full analysis from raw asset to Boundaries, Macro Scenarios, Fractal Tree & Trade Setup.',
    engineSource: 'src/engine/topDownPipeline.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', direction: 'BULLISH' }
  },
  {
    name: 'e2e_evaluate_and_repair_changes',
    title: 'Separate Optional Audit Workspace: Evaluate & Repair Edits ("ممیزی")',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Standalone optional Audit & Repair workflow (separate from Wizard Steps 1->2->3 progression).',
    engineSource: 'src/engine/smartRuleAlertEngine.ts',
    sampleInput: { assetId: 'BTCUSDT', marketType: 'CRYPTO', applySafeRepairs: true }
  },
  {
    name: 'e2e_full_trade_setup_brief',
    title: 'Full Actionable Trade Setup Brief (TMV, PRZ, Confluence, Entry & Stops)',
    domain: 'E2E_WORKFLOWS',
    granularity: 'END_TO_END',
    description: 'Synthesizes Rule Audit, TMV/PRZ Overlap, Confluence, Entry Trigger, Stop & TP1/TP2/TP3 + R:R.',
    engineSource: 'src/engine/targetProjectionEngine.ts',
    sampleInput: { assetId: 'BTCUSDT', timeframe: '1D' }
  },

  // 8. EXTENDED ELLIOTT COVERAGE (26 -> total 72 Tools)
  {
    name: 'tolerance_check_wave2_retracement',
    title: 'Check Cardinal Rule 1 (Wave 2 Retracement with 0.1% Tolerance)',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Evaluates Wave 2 retracement against Wave 1 using FEI 0.1% float-safe tolerance layer.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: { len1: 100, retrace2: 61.8, tolerance: 0.001 }
  },
  {
    name: 'tolerance_check_wave3_not_shortest',
    title: 'Check Cardinal Rule 2 (Wave 3 Cannot Be Shortest)',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Evaluates Wave 3 length against Waves 1 and 5 using 0.1% equality tolerance.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: { len1: 100, len3: 161.8, len5: 100, tolerance: 0.001 }
  },
  {
    name: 'tolerance_check_wave4_overlap',
    title: 'Check Cardinal Rule 3 (Wave 4 / Wave 1 Overlap)',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Checks whether Wave 4 penetrates into Wave 1 price territory using 0.1% tolerance.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: { p1: 120, p4: 130, len1: 100, direction: 'BULLISH', tolerance: 0.001 }
  },
  {
    name: 'tolerance_check_zigzag_wave_b',
    title: 'Check Zigzag Wave B Retracement (<100% Wave A)',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Evaluates whether Zigzag Wave B stays below 100% of Wave A using 0.1% tolerance.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: { lenA: 100, retraceB: 61.8, tolerance: 0.001 }
  },
  {
    name: 'tolerance_check_flat_wave_b',
    title: 'Check Flat Wave B Retracement (>=61.8% Wave A)',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Evaluates whether Flat Wave B satisfies >=61.8% Wave A threshold with 0.1% cushion.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: { lenA: 100, retraceB: 90, tolerance: 0.001 }
  },
  {
    name: 'tolerance_guard_manual_vertex_edit',
    title: 'Pre-Commit Manual Vertex Edit Guard (Cardinal Rules 1/2/3)',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Tests a candidate manual vertex drag position with full candle bounds and clamps Cardinal Rule violations.',
    engineSource: 'src/engine/waveToleranceLayer.ts',
    sampleInput: {
      pattern: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      editedIndex: 2,
      candidateCandleIndex: 35,
      candidatePrice: 39000,
      vertices: [
        { label: '0', price: 40000, timestamp: 1700000000000, candleIndex: 5, isConfirmed: true },
        { label: '1', price: 52000, timestamp: 1701000000000, candleIndex: 20, isConfirmed: true },
        { label: '2', price: 45000, timestamp: 1702000000000, candleIndex: 35, isConfirmed: true },
        { label: '3', price: 70000, timestamp: 1703000000000, candleIndex: 60, isConfirmed: true }
      ]
    }
  },
  {
    name: 'chart_compute_sma_ema',
    title: 'Compute SMA & EMA Moving Averages',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Computes Simple Moving Average (SMA) and Exponential Moving Average (EMA) series over OHLCV candles.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: {
      smaPeriod: 3,
      emaPeriod: 3,
      candles: [
        { timestamp: 1700000000000, open: 100, high: 105, low: 98, close: 103, volume: 1000 },
        { timestamp: 1700086400000, open: 103, high: 108, low: 101, close: 107, volume: 1200 },
        { timestamp: 1700172800000, open: 107, high: 112, low: 106, close: 110, volume: 1500 },
        { timestamp: 1700259200000, open: 110, high: 115, low: 109, close: 114, volume: 1600 }
      ]
    }
  },
  {
    name: 'chart_compute_bollinger_bands',
    title: 'Compute Bollinger Bands (Upper / Middle / Lower)',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Computes Bollinger Bands over candle closes for volatility & Wave 4/5 exhaustion.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: {
      period: 3,
      stdDevMult: 2,
      candles: [
        { timestamp: 1700000000000, open: 100, high: 105, low: 98, close: 103, volume: 1000 },
        { timestamp: 1700086400000, open: 103, high: 108, low: 101, close: 107, volume: 1200 },
        { timestamp: 1700172800000, open: 107, high: 112, low: 106, close: 110, volume: 1500 },
        { timestamp: 1700259200000, open: 110, high: 115, low: 109, close: 114, volume: 1600 }
      ]
    }
  },
  {
    name: 'chart_compute_rsi',
    title: 'Compute Wilder RSI Oscillator',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Computes Wilder Relative Strength Index (RSI) to evaluate Wave 3 vs Wave 5 divergence.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: {
      period: 3,
      candles: [
        { timestamp: 1700000000000, open: 100, high: 105, low: 98, close: 103, volume: 1000 },
        { timestamp: 1700086400000, open: 103, high: 108, low: 101, close: 107, volume: 1200 },
        { timestamp: 1700172800000, open: 107, high: 112, low: 106, close: 110, volume: 1500 },
        { timestamp: 1700259200000, open: 110, high: 115, low: 109, close: 114, volume: 1600 },
        { timestamp: 1700345600000, open: 114, high: 116, low: 110, close: 111, volume: 1400 }
      ]
    }
  },
  {
    name: 'chart_compute_macd',
    title: 'Compute MACD (Line / Signal / Histogram)',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Computes MACD line, signal line, and histogram for momentum peaks and divergence.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: {
      fastPeriod: 2,
      slowPeriod: 4,
      signalPeriod: 2,
      candles: [
        { timestamp: 1700000000000, open: 100, high: 105, low: 98, close: 103, volume: 1000 },
        { timestamp: 1700086400000, open: 103, high: 108, low: 101, close: 107, volume: 1200 },
        { timestamp: 1700172800000, open: 107, high: 112, low: 106, close: 110, volume: 1500 },
        { timestamp: 1700259200000, open: 110, high: 115, low: 109, close: 114, volume: 1600 },
        { timestamp: 1700345600000, open: 114, high: 116, low: 110, close: 111, volume: 1400 },
        { timestamp: 1700432000000, open: 111, high: 118, low: 110, close: 117, volume: 1800 }
      ]
    }
  },
  {
    name: 'chart_compute_vwap',
    title: 'Compute Anchored Cumulative VWAP',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Computes cumulative Volume-Weighted Average Price anchored at the first candle.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: {
      candles: [
        { timestamp: 1700000000000, open: 100, high: 105, low: 98, close: 103, volume: 1000 },
        { timestamp: 1700086400000, open: 103, high: 108, low: 101, close: 107, volume: 1200 },
        { timestamp: 1700172800000, open: 107, high: 112, low: 106, close: 110, volume: 1500 }
      ]
    }
  },
  {
    name: 'chart_convert_heikin_ashi',
    title: 'Convert OHLCV Candles to Heikin-Ashi',
    domain: 'INDICATORS_PIVOTS',
    granularity: 'GRANULAR',
    description: 'Smooths raw candlestick noise into Heikin-Ashi candles for trend clarity.',
    engineSource: 'src/engine/chartToolsEngine.ts',
    sampleInput: {
      candles: [
        { timestamp: 1700000000000, open: 100, high: 105, low: 98, close: 103, volume: 1000 },
        { timestamp: 1700086400000, open: 103, high: 108, low: 101, close: 107, volume: 1200 }
      ]
    }
  },
  {
    name: 'drawing_compute_ratio_annotations',
    title: 'Compute Live Fibonacci / Elliott / Harmonic Ratio Annotations',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'GRANULAR',
    description: 'Computes leg-to-leg Fibonacci ratios (AB/XA, W2/W1, W3/W1, etc.) for drawn points.',
    engineSource: 'src/engine/patternDrawingTools.ts',
    sampleInput: {
      kind: 'ELLIOTT_IMPULSE',
      points: [
        { candleIndex: 0, price: 100 },
        { candleIndex: 10, price: 130 },
        { candleIndex: 18, price: 112 },
        { candleIndex: 35, price: 160 }
      ]
    }
  },
  {
    name: 'drawing_adapt_pattern_transition',
    title: 'Adapt Vertices When Switching Elliott Pattern Family',
    domain: 'FRACTAL_WORKSPACE',
    granularity: 'GRANULAR',
    description: 'Safely adapts wave vertices and labels when converting between pattern families.',
    engineSource: 'src/engine/patternDrawingTools.ts',
    sampleInput: {
      fromPattern: 'IDEAL_CYCLE',
      toPattern: 'TERMINAL',
      parentRole: 'ROOT',
      vertices: [
        { label: '0', price: 100, timestamp: 1700000000000, candleIndex: 0, isConfirmed: true },
        { label: '1', price: 130, timestamp: 1701000000000, candleIndex: 10, isConfirmed: true },
        { label: '2', price: 112, timestamp: 1702000000000, candleIndex: 20, isConfirmed: true },
        { label: '3', price: 160, timestamp: 1703000000000, candleIndex: 35, isConfirmed: true }
      ]
    }
  },
  {
    name: 'scenario_audit_batch_invalidity',
    title: 'Batch Audit Multiple Scenarios for Rule Invalidity',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Audits scenarios against RulesEngine, Excluded Flat & Invalid Triangle checks; groups invalid IDs.',
    engineSource: 'src/engine/scenarioBatchUtils.ts',
    sampleInput: {
      parentRole: 'ROOT',
      parentWaveLabel: '',
      scenarios: [
        {
          id: 'sc_valid',
          name: 'Valid Impulse',
          patternType: 'IDEAL_CYCLE',
          direction: 'BULLISH',
          timeframe: '1D',
          vertices: [
            { label: '0', price: 100, timestamp: 1700000000000, candleIndex: 0, isConfirmed: true },
            { label: '1', price: 120, timestamp: 1701000000000, candleIndex: 10, isConfirmed: true },
            { label: '2', price: 108, timestamp: 1702000000000, candleIndex: 20, isConfirmed: true },
            { label: '3', price: 150, timestamp: 1703000000000, candleIndex: 35, isConfirmed: true }
          ]
        }
      ]
    }
  },
  {
    name: 'extension_tmv_quick_calculator',
    title: 'Session 18-19 TMV Prime / Ideal / Alternate Calculator',
    domain: 'PROJECTIONS_GEOMETRY',
    granularity: 'GRANULAR',
    description: 'Computes exact TMV Prime, Ideal, and Alternate price targets from Wave 0, 1, and 2 pivots.',
    engineSource: 'src/engine/extensionEngine.ts',
    sampleInput: { wave0Price: 100, wave1Price: 150, wave2Price: 120, direction: 'BULLISH' }
  },
  {
    name: 'audit_snapshot_build',
    title: 'Build Fingerprinted Audit Report Snapshot',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Validates a scenario and outputs a fingerprinted AuditReportSnapshot matching localStorage audit history.',
    engineSource: 'src/engine/auditReportHistory.ts',
    sampleInput: {
      scenarioId: 'sc_main',
      scenarioName: 'Primary Impulse',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      timeframe: '1D',
      vertices: [
        { label: '0', price: 100, timestamp: 1700000000000, candleIndex: 0, isConfirmed: true },
        { label: '1', price: 150, timestamp: 1701000000000, candleIndex: 10, isConfirmed: true },
        { label: '2', price: 120, timestamp: 1702000000000, candleIndex: 20, isConfirmed: true },
        { label: '3', price: 220, timestamp: 1703000000000, candleIndex: 35, isConfirmed: true },
        { label: '4', price: 185, timestamp: 1704000000000, candleIndex: 45, isConfirmed: true },
        { label: '5', price: 260, timestamp: 1705000000000, candleIndex: 60, isConfirmed: true }
      ]
    }
  },
  {
    name: 'audit_snapshots_compare',
    title: 'Compare Two Scenario Audit Results Side by Side',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Compares two scenarios or historical snapshots, computing score/error deltas, winner, and rule-by-rule diffs.',
    engineSource: 'src/engine/auditReportHistory.ts',
    sampleInput: {
      scenarioA: {
        id: 'sc_a',
        name: 'Scenario A',
        patternType: 'IDEAL_CYCLE',
        direction: 'BULLISH',
        timeframe: '1D',
        vertices: [
          { label: '0', price: 100, timestamp: 1700000000000, candleIndex: 0, isConfirmed: true },
          { label: '1', price: 150, timestamp: 1701000000000, candleIndex: 10, isConfirmed: true },
          { label: '2', price: 120, timestamp: 1702000000000, candleIndex: 20, isConfirmed: true },
          { label: '3', price: 220, timestamp: 1703000000000, candleIndex: 35, isConfirmed: true },
          { label: '4', price: 185, timestamp: 1704000000000, candleIndex: 45, isConfirmed: true },
          { label: '5', price: 260, timestamp: 1705000000000, candleIndex: 60, isConfirmed: true }
        ]
      },
      scenarioB: {
        id: 'sc_b',
        name: 'Scenario B (Overlap)',
        patternType: 'IDEAL_CYCLE',
        direction: 'BULLISH',
        timeframe: '1D',
        vertices: [
          { label: '0', price: 100, timestamp: 1700000000000, candleIndex: 0, isConfirmed: true },
          { label: '1', price: 160, timestamp: 1701000000000, candleIndex: 10, isConfirmed: true },
          { label: '2', price: 125, timestamp: 1702000000000, candleIndex: 20, isConfirmed: true },
          { label: '3', price: 215, timestamp: 1703000000000, candleIndex: 35, isConfirmed: true },
          { label: '4', price: 145, timestamp: 1704000000000, candleIndex: 45, isConfirmed: true },
          { label: '5', price: 250, timestamp: 1705000000000, candleIndex: 60, isConfirmed: true }
        ]
      }
    }
  },
  {
    name: 'invalidation_alert_evaluate',
    title: 'Evaluate Invalidation Price Alert Status',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Evaluates live price against a scenario invalidation level (SAFE / APPROACHING / BREACHED).',
    engineSource: 'src/engine/invalidationAlertEngine.ts',
    sampleInput: {
      scenarioName: 'Primary Impulse',
      direction: 'BULLISH',
      invalidationPrice: 100,
      currentPrice: 101.2,
      triggerMode: 'APPROACH_2PCT'
    }
  },
  {
    name: 'audit_smart_autofix_plan',
    title: 'Generate Smart Auto-Fix & Alternative Pattern Morph Plans',
    domain: 'RULES_TOLERANCE',
    granularity: 'COMPOSITE',
    description: 'Combines RulesEngine.generateFixSuggestions with top valid alternative pattern hypotheses for guaranteed actionable fixes.',
    engineSource: 'src/engine/rulesEngine.ts',
    sampleInput: {
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      parentRole: 'ROOT',
      vertices: [
        { label: '0', price: 100, timestamp: 1700000000000, candleIndex: 0, isConfirmed: true },
        { label: '1', price: 160, timestamp: 1701000000000, candleIndex: 10, isConfirmed: true },
        { label: '2', price: 125, timestamp: 1702000000000, candleIndex: 20, isConfirmed: true },
        { label: '3', price: 215, timestamp: 1703000000000, candleIndex: 35, isConfirmed: true },
        { label: '4', price: 145, timestamp: 1704000000000, candleIndex: 45, isConfirmed: true },
        { label: '5', price: 250, timestamp: 1705000000000, candleIndex: 60, isConfirmed: true }
      ]
    }
  },
  {
    name: 'triangle_market_indecision_eval',
    title: 'Evaluate Neutral Triangle Market Indecision',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Evaluates market indecision state and subwave counts to confirm neutral/horizontal triangles vs diagonals.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { marketState: 'INDECISIVE', subwaves: [3, 3, 3, 3, 3], diagonalPossible: false }
  },
  {
    name: 'triangle_largest_wave_classify',
    title: 'Classify Neutral/Horizontal Triangle by Largest Wave',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Classifies a triangle into COUNTER (A), IRREGULAR (B), LIMITED (C), or UNLIMITED (D) by largest leg.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { legA: 42, legB: 55, legC: 31, legD: 24 }
  },
  {
    name: 'triangle_trendline_credibility',
    title: 'Evaluate Triangle Trendline Touch Credibility',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Rates triangle boundary trendline credibility by touch count (0 to 3+).',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { touches: 3 }
  },
  {
    name: 'triangle_wave5_ending_eval',
    title: 'Evaluate Ending Triangle in Wave 5',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Evaluates Wave 5 ending triangle/diagonal/ideal structure and sharp reversal risk.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { wave5Structure: 'TRIANGLE' }
  },
  {
    name: 'complex_credibility_eval',
    title: 'Evaluate Complex Corrective Pattern Credibility',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Scores credibility tier and public market visibility for complex combinations vs simple counts.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { isComplex: true, hasSimpleConfirmation: false }
  },
  {
    name: 'complex_market_end_restriction',
    title: 'Evaluate Complex Corrective Market-End Restriction',
    domain: 'PATTERN_ENGINES',
    granularity: 'GRANULAR',
    description: 'Checks Advanced Elliott Session 16 market-end restriction rules for complex corrective patterns.',
    engineSource: 'src/engine/patternEngines.ts',
    sampleInput: { isMarketEnd: true, simplePatternPossible: false, hasStrongConfirmation: false }
  },
  {
    name: 'rules_inspect_wave3_shortest',
    title: 'Smart Wave 3 Not-Shortest Rule Inspector',
    domain: 'RULES_TOLERANCE',
    granularity: 'GRANULAR',
    description: 'Inspects Advanced Elliott Cardinal Rule 2 (Wave 3 not shortest) with 0.1% tolerance, exact ratios, minimum required W3 target, shortfall %, and Persian remediations.',
    engineSource: 'src/engine/rulesEngine.ts',
    sampleInput: { len1: 120, len3: 210, len5: 135, direction: 'BULLISH' }
  }
];

export const MCP_RESOURCES_CATALOG: readonly McpResourceCatalogItem[] = [
  {
    name: 'registry-manifest',
    uri: 'fei://registry/manifest',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'FEI MCP Full Registry Manifest',
    description: 'Complete structured JSON manifest of all 73 Tools, 18 Resources, 18 Skills/Prompts & Step Invariants.'
  },
  {
    name: 'sdd-concepts',
    uri: 'fei://docs/concepts',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Advanced Elliott SDD Concepts Catalog (C01–C14)',
    description: 'Authoritative domain definitions: Fractal Nature, Degree Caps, Mutual Exclusivity, Absolute Bottom.'
  },
  {
    name: 'sdd-product-specs',
    uri: 'fei://docs/product-specs',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Advanced Elliott Product Specifications (P01–P12)',
    description: 'Product rules enforcing Priority Hierarchy, Pattern Engines, PRZ/TMV, and Edge-Case Boundaries.'
  },
  {
    name: 'sdd-disambiguations',
    uri: 'fei://docs/disambiguations',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Elliott Wave Disambiguation Notes (N01–N10)',
    description: 'Clarifications preventing Wave 2 vs A errors, Degree 5 over-counting, and Diagonal vs Impulse confusion.'
  },
  {
    name: 'sdd-session-doc',
    uri: 'fei://docs/sessions/{sessionId}',
    isTemplate: true,
    mimeType: 'application/json',
    title: 'Advanced Elliott Course Session Specification (01–19)',
    description: 'Parameterized resource returning detailed rules and formulas for any Advanced Elliott Session (e.g. sessionId=09).'
  },
  {
    name: 'catalog-assets',
    uri: 'fei://catalog/assets',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Supported Market Assets Catalog',
    description: 'Built-in Crypto, Forex, Commodity & Tehran Stock Exchange presets with degree caps.'
  },
  {
    name: 'catalog-patterns',
    uri: 'fei://catalog/patterns',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Elliott Pattern Priority, Labels & Subdivision Signatures',
    description: 'Canonical pattern families (1..7 priority order), Persian labels, and 5-3-5-3-5 / 3-3-5 / 3-3-3 signatures.'
  },
  {
    name: 'catalog-timeframes',
    uri: 'fei://catalog/timeframes',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Timeframe Hierarchy & Market Degree Limits',
    description: 'Official 1M->15M cascade, pivot window sizes, and TSE Iran >=4H constraints.'
  },
  {
    name: 'catalog-degrees',
    uri: 'fei://catalog/degrees',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Wave Degree Styles (V, W, Bold, Simple Red)',
    description: 'Color codes, prefixes, and degree promotion rules across 4 visual levels.'
  },
  {
    name: 'catalog-fibonacci-tools',
    uri: 'fei://catalog/fibonacci-tools',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Fibonacci Retracement, Extension & 3-Point TMV Matrix',
    description: 'Official Advanced Elliott retracement/extension importance ratios and tool-usage restrictions.'
  },
  {
    name: 'catalog-draw-templates',
    uri: 'fei://catalog/draw-templates',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'TradingView Drawing Tools & Scratch Wave Templates',
    description: 'All 11 drawing tool definitions and scratch pattern wave starting points.'
  },
  {
    name: 'catalog-themes',
    uri: 'fei://catalog/themes',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Global Light/Dark App Theme & Chart Themes & Dock Presets',
    description: 'Global app color mode key (`fei_app_color_mode_v1`), ChartStudio 5 presets & 6 Dock layout presets.'
  },
  {
    name: 'skill-specification',
    uri: 'fei://skills/{skillId}',
    isTemplate: true,
    mimeType: 'application/json',
    title: 'Executable MCP Skill Specification & Playbook',
    description: 'Returns step-by-step tool invocation recipe and invariants for any FEI skill ID.'
  },
  {
    name: 'rules-tolerance-layer',
    uri: 'fei://rules/tolerance-layer',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Cardinal Rule Tolerance Layer (0.1% Boundary Spec)',
    description: 'Official FEI 0.1% float-safe tolerance cushion for Wave 2, 3, 4, Zigzag B, Flat B & edit guards.'
  },
  {
    name: 'reference-extension-tmv',
    uri: 'fei://reference/extension-tmv',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Sessions 15–19 Extension & TMV Target Formulas',
    description: 'Exact formulas for TMV Prime, Ideal, Alternate, extensions, and Failure Wave 5.'
  },
  {
    name: 'reference-drawing-tools',
    uri: 'fei://reference/drawing-tools',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Pattern Drawing Ratio Annotations & Transition Matrix',
    description: 'Reference guide for live ratio annotations, drawing kinds, and safe pattern transitions.'
  },
  {
    name: 'reference-angle-and-confluence',
    uri: 'fei://reference/angle-and-confluence',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Scale-Invariant Angle, Divergence & PRZ Confluence Reference',
    description: 'Reference spec for multi-wave PRZ confluence clustering, slope divergence, and penetration depth.'
  },
  {
    name: 'docs-audit-workspace-guide',
    uri: 'fei://docs/audit-workspace-guide',
    isTemplate: false,
    mimeType: 'application/json',
    title: 'Independent Audit Workspace Guide (ممیزی و ارزیابی تغییرات)',
    description: 'Architecture, window modes, smooth animations, and validation tools for the separate Audit workspace.'
  }
];

export const MCP_PROMPTS_SKILLS_CATALOG: readonly McpPromptSkillCatalogItem[] = [
  {
    name: 'skill_full_top_down_analysis',
    title: 'Full Top-Down Elliott Wave Analysis (Steps 1 → 2 → 3)',
    category: 'WIZARD_STEP',
    description: 'End-to-end top-down analysis strictly in Step 1 (Bottom) -> Step 2 (Macro Scenarios) -> Step 3 (Fractal Tree) order.',
    args: [
      { name: 'assetId', required: true, description: 'Ticker/asset symbol (e.g. BTCUSDT, XAUUSD, FOLD1)' },
      { name: 'direction', required: false, description: 'BULLISH or BEARISH (default BULLISH)' }
    ],
    sampleArgs: { assetId: 'BTCUSDT', direction: 'BULLISH' }
  },
  {
    name: 'skill_wizard_step1_boundaries',
    title: 'Wizard Step 1 Skill: Timeframe Bounds & Absolute Bottom',
    category: 'WIZARD_STEP',
    description: 'Guides an AI client through Step 1 TF Boundary validation and Absolute Bottom selection.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_wizard_step2_macro_scenarios',
    title: 'Wizard Step 2 Skill: Higher-TF Macro Scenarios',
    category: 'WIZARD_STEP',
    description: 'Follows Step 1 immediately: generates, filters & ranks macro cycle hypotheses in Higher-TF.',
    args: [
      { name: 'assetId', required: true, description: 'Asset identifier' },
      { name: 'highestTimeframe', required: false, description: 'Highest valid TF (e.g. 1W)' }
    ],
    sampleArgs: { assetId: 'BTCUSDT', highestTimeframe: '1W' }
  },
  {
    name: 'skill_wizard_step3_fractal_tree',
    title: 'Wizard Step 3 Skill: Lower-TF Fractal Tree Decomposition',
    category: 'WIZARD_STEP',
    description: 'Follows Step 2 immediately: refines subwaves across lower TFs & builds ElliottFractalForest.',
    args: [
      { name: 'assetId', required: true, description: 'Asset identifier' },
      { name: 'confirmedLowestTF', required: false, description: 'Lowest valid TF (e.g. 4H)' }
    ],
    sampleArgs: { assetId: 'BTCUSDT', confirmedLowestTF: '4H' }
  },
  {
    name: 'skill_separate_audit_and_repair',
    title: 'Separate Audit Workspace Skill: Evaluate & Repair Edits ("ممیزی")',
    category: 'SEPARATE_AUDIT',
    description: 'On-demand independent audit skill (separate floating/dockable workspace, never blocks Wizard Steps 1->2->3).',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_cardinal_rule_audit',
    title: 'Cardinal Rules (1, 2, 3) & Dynamic ATR Tolerance Audit',
    category: 'SEPARATE_AUDIT',
    description: 'Verifies Wave 2 < 100% Wave 1, Wave 3 non-shortest, Wave 4 non-overlap & safe clamping.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'ETHUSDT' }
  },
  {
    name: 'skill_diagonal_pattern_expert',
    title: 'Session 9: Diagonal & Anti-Diagonal Pattern Specialist',
    category: 'PATTERN_SKILL',
    description: 'Distinguishes Leading/Ending Diagonals vs Terminal/Impulse and validates 3-3-3-3-3 wedge lines.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_corrective_patterns_master',
    title: 'Sessions 10, 12, 13, 14: Corrective Wave Classifier',
    category: 'PATTERN_SKILL',
    description: 'Arbitrates Zigzag vs Regular/Expanded/Running Flat vs Triangle vs Complex W-X-Y.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'XAUUSD' }
  },
  {
    name: 'skill_extension_and_failure5',
    title: 'Sessions 15–17: Wave Extension & Truncation (Failure 5) Specialist',
    category: 'PATTERN_SKILL',
    description: 'Identifies extended Wave 1/3/5, Double Extensions, and Failure Wave 5 warning signals.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'SOLUSDT' }
  },
  {
    name: 'skill_tmv_prz_trade_setup',
    title: 'Actionable TMV + PRZ Confluence & Entry Strategy Playbook',
    category: 'PROJECTION_SKILL',
    description: 'Combines 3-point TMV, Multi-Wave Confluence PRZ, Impact Angles & 1-Step/2-Step Entry.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_tse_iran_stock_specialist',
    title: 'Tehran Stock Exchange (بورس ایران) Dividend & 4-Degree Specialist',
    category: 'MULTI_TF',
    description: 'Applies dividend adjustment, >=4H timeframe boundary, 4-degree Red cap, and Terminal Wave 4/5 rules.',
    args: [{ name: 'assetId', required: true, description: 'TSE symbol (e.g. FOLD1, FEMELI)' }],
    sampleArgs: { assetId: 'FOLD1' }
  },
  {
    name: 'skill_multi_tf_sync_architect',
    title: 'Bottom-Up & Top-Down Fractal Hierarchy Synchronization Architect',
    category: 'MULTI_TF',
    description: 'Coordinates subwave edits across timeframes without endpoint drift or parent-child role mismatch.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_tolerance_boundary_audit',
    title: 'Cardinal Rule 0.1% Boundary & Manual Edit Guard Specialist',
    category: 'SEPARATE_AUDIT',
    description: 'Audits exact float-drift boundaries on Wave 2, Wave 3, Wave 4, Zigzag B, and Flat B rules.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_pattern_conversion_wizard',
    title: 'Pattern Transition & Live Ratio Annotation Wizard',
    category: 'PATTERN_SKILL',
    description: 'Safely converts wave labels between Elliott pattern families and refreshes ratio annotations.',
    args: [
      { name: 'fromPattern', required: true, description: 'Source pattern family' },
      { name: 'toPattern', required: true, description: 'Target pattern family' }
    ],
    sampleArgs: { fromPattern: 'IDEAL_CYCLE', toPattern: 'TERMINAL' }
  },
  {
    name: 'skill_tmv_extension_forecast',
    title: 'Sessions 18–19 TMV Prime / Ideal / Alternate Target Forecaster',
    category: 'PROJECTION_SKILL',
    description: 'Computes quick TMV targets from W0/W1/W2 pivots and cross-checks with extension & PRZ confluence.',
    args: [
      { name: 'assetId', required: true, description: 'Asset identifier' },
      { name: 'direction', required: false, description: 'BULLISH or BEARISH' }
    ],
    sampleArgs: { assetId: 'BTCUSDT', direction: 'BULLISH' }
  },
  {
    name: 'skill_batch_scenario_cleanup',
    title: 'Batch Scenario Invalidity Audit & Cleanup Playbook',
    category: 'SEPARATE_AUDIT',
    description: 'Scans multiple scenarios simultaneously to flag invalid motive, corrective, and sequential counts.',
    args: [{ name: 'assetId', required: true, description: 'Asset identifier' }],
    sampleArgs: { assetId: 'BTCUSDT' }
  },
  {
    name: 'skill_indicator_confluence_scan',
    title: 'Technical Indicator Confluence Scan (SMA/EMA, Bollinger, RSI, MACD, VWAP)',
    category: 'PROJECTION_SKILL',
    description: 'Confirms Elliott wave exhaustion, Wave 3 peaks, and Wave 5 divergence across 5 core indicators.',
    args: [
      { name: 'assetId', required: true, description: 'Asset identifier' },
      { name: 'timeframe', required: false, description: 'Timeframe (e.g. 1D, 4H)' }
    ],
    sampleArgs: { assetId: 'BTCUSDT', timeframe: '1D' }
  },
  {
    name: 'skill_heikin_ashi_trend_filter',
    title: 'Heikin-Ashi Impulsive vs Corrective Noise Filter',
    category: 'PROJECTION_SKILL',
    description: 'Smooths raw candlestick volatility into Heikin-Ashi bars to clarify Elliott impulse legs.',
    args: [
      { name: 'assetId', required: true, description: 'Asset identifier' },
      { name: 'timeframe', required: false, description: 'Timeframe (e.g. 4H, 1D)' }
    ],
    sampleArgs: { assetId: 'ETHUSDT', timeframe: '4H' }
  }
];

export function buildMcpClientConfigs(baseOrigin = 'http://localhost:3000') {
  return {
    streamableHttp: {
      mcpServers: {
        'fractal-elliott-intelligence': {
          url: `${baseOrigin}/mcp`,
          transport: 'streamable-http'
        }
      }
    },
    stdioCli: {
      mcpServers: {
        'fractal-elliott-intelligence': {
          command: 'npm',
          args: ['run', '--silent', 'mcp'],
          cwd: '/app/applet'
        }
      }
    }
  };
}

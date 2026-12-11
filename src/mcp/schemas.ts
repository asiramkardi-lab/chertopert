/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Bounded Zod Validation Schemas for the Full-Coverage FEI MCP Server.
 * Every union and structure aligns 1:1 with `src/types/elliott.ts` with strict bounds.
 */

import { z } from 'zod';

export const FiniteNumber = z.number().finite();
export const PositiveNumber = z.number().finite().positive();
export const NonNegativeNumber = z.number().finite().min(0);

export const TimeframeSchema = z
  .enum(['1M', '1W', '1D', '4H', '1H', '15M'])
  .describe('Standard chart timeframe');

export const MarketTypeSchema = z
  .enum(['CRYPTO', 'TSE_IRAN', 'COMMODITY', 'FOREX'])
  .describe('Target financial market category (TSE_IRAN caps at 4 fractal degrees)');

export const WaveDirectionSchema = z
  .enum(['BULLISH', 'BEARISH'])
  .describe('Primary trend direction of the Elliott structure');

export const WaveRoleSchema = z
  .enum(['ROOT', 'MOTIVE', 'CORRECTIVE'])
  .describe('Role of this scenario relative to parent wave degree');

export const PatternFamilySchema = z.enum([
  'IDEAL_CYCLE',
  'TERMINAL',
  'ANTI_TERMINAL',
  'LEADING_DIAGONAL',
  'ANTI_LEADING_DIAGONAL',
  'ENDING_DIAGONAL',
  'ANTI_DIAGONAL',
  'ANTI_CYCLE',
  'ZIGZAG',
  'FLAT_REGULAR',
  'FLAT_EXPANDED',
  'FLAT_RUNNING',
  'TRIANGLE_CONVERGING',
  'TRIANGLE_EXPANDING',
  'COMPLEX_COMBINATION'
]);

export const WaveDegreeSchema = z.enum([
  'SUPER_CYCLE',
  'CYCLE',
  'PRIMARY',
  'INTERMEDIATE'
]);

export const CandleSchema = z.object({
  time: z.string().max(64).default(''),
  timestamp: FiniteNumber,
  open: PositiveNumber,
  high: PositiveNumber,
  low: PositiveNumber,
  close: PositiveNumber,
  volume: NonNegativeNumber.default(0)
});

export const CandlesArraySchema = z
  .array(CandleSchema)
  .min(1)
  .max(2000)
  .describe('OHLCV candle series sorted chronologically (max 2000 bars)');

export const WaveVertexSchema = z.object({
  label: z.string().max(32),
  price: FiniteNumber,
  timestamp: FiniteNumber,
  candleIndex: z.number().int().min(0),
  isConfirmed: z.boolean().default(true)
});

export const VerticesArraySchema = z
  .array(WaveVertexSchema)
  .min(1)
  .max(64)
  .describe('Ordered wave vertices (e.g. 0..5 or A..E)');

export const RuleResultSchema = z.object({
  ruleId: z.string().max(64),
  name: z.string().max(240).default('Rule Check'),
  nameFa: z.string().max(240),
  type: z.enum(['HARD', 'SOFT', 'FIBONACCI', 'STRUCTURE']),
  passed: z.boolean(),
  score: FiniteNumber,
  messageFa: z.string().max(600),
  details: z.string().max(600).optional(),
  conceptId: z.string().max(32).optional(),
  canBeSolvedByAlternate: PatternFamilySchema.optional()
});

export const WaveTargetSchema = z.object({
  id: z.string().max(64),
  label: z.string().max(120).default('Target'),
  ratioLabel: z.string().max(64),
  price: FiniteNumber,
  descriptionFa: z.string().max(240).default(''),
  type: z.enum(['FIB_EXTENSION', 'FIB_RETRACEMENT', 'WAVE_EQUALITY', 'TMV', 'INVALIDATION']),
  confidence: FiniteNumber,
  isInvalidation: z.boolean().optional()
});

export const WaveScenarioSchema = z.object({
  id: z.string().max(96),
  name: z.string().max(200),
  color: z.string().max(32).default('#06b6d4'),
  isPrimary: z.boolean().default(true),
  isPinned: z.boolean().optional(),
  isLocked: z.boolean().default(false),
  isSelectedForTree: z.boolean().default(true),
  isDiscarded: z.boolean().optional(),
  isPartial: z.boolean().optional(),
  patternType: PatternFamilySchema,
  degree: WaveDegreeSchema,
  direction: WaveDirectionSchema,
  vertices: VerticesArraySchema,
  currentWave: z.string().max(120).default(''),
  completionPercentage: FiniteNumber.default(50),
  validityScore: FiniteNumber.default(80),
  idealnessScore: FiniteNumber.default(75),
  confidenceScore: FiniteNumber.default(78),
  invalidationPrice: FiniteNumber.default(0),
  targets: z.array(WaveTargetSchema).max(32).default([]),
  rulesResults: z.array(RuleResultSchema).max(64).default([]),
  source: z.enum(['AI', 'USER_EDITED', 'MANUAL_DRAW']).default('AI'),
  timeframe: z.string().max(16).default('1D'),
  parentNodeId: z.string().max(96).optional(),
  parentLegLabel: z.string().max(64).optional(),
  notes: z.string().max(1000).optional()
});

export const CandlesByTfSchema = z
  .record(z.string().max(16), CandlesArraySchema)
  .describe('Map of timeframe keys (1M, 1W, 1D, 4H, 1H, 15M) to OHLCV arrays');

export const AssetIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .describe(
    'Asset identifier (e.g. BTCUSDT, ETHUSDT, XAUUSD, EURUSD, TSE_TEDPIX, TSE_SHAPNA, TSE_ZOB, TSE_FARS, BINANCE_..., YAHOO_..., TSE_INS_...)'
  );

export const OptionalAssetContextSchema = {
  assetId: AssetIdSchema.default('BTCUSDT'),
  marketType: MarketTypeSchema.optional(),
  timeframe: TimeframeSchema.default('1D'),
  count: z.number().int().min(15).max(500).default(150),
  useLiveMarket: z
    .boolean()
    .default(false)
    .describe('If true, attempts live exchange/TSETMC/Yahoo fetch with deterministic fallback')
};

export const DrillDownContextSchema = z.object({
  nodeId: z.string().min(1),
  parentScenarioId: z.string().min(1),
  parentScenarioName: z.string(),
  parentTimeframe: TimeframeSchema,
  targetTimeframe: TimeframeSchema,
  waveLabel: z.string(),
  role: WaveRoleSchema,
  direction: WaveDirectionSchema,
  startTimestamp: z.number().finite(),
  endTimestamp: z.number().finite(),
  startPrice: z.number().finite(),
  endPrice: z.number().finite(),
  degree: WaveDegreeSchema,
  legIndex: z.number().int().min(0).optional()
});

export interface FractalNodeZodInput {
  id: string;
  scenarioId: string;
  scenarioName: string;
  color: string;
  timeframe: string;
  degree: 'SUPER_CYCLE' | 'CYCLE' | 'PRIMARY' | 'INTERMEDIATE';
  patternType: z.infer<typeof PatternFamilySchema>;
  waveLabel: string;
  role: 'MOTIVE' | 'CORRECTIVE' | 'ROOT';
  startTimestamp: number;
  endTimestamp: number;
  startPrice: number;
  endPrice: number;
  vertices: z.infer<typeof WaveVertexSchema>[];
  validityScore: number;
  isValid: boolean;
  parentNodeId?: string;
  legIndex?: number;
  drillKey?: string;
  drillStackPath?: z.infer<typeof DrillDownContextSchema>[];
  children: FractalNodeZodInput[];
}

export const FractalNodeSchema: z.ZodType<FractalNodeZodInput> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    scenarioId: z.string().min(1),
    scenarioName: z.string(),
    color: z.string(),
    timeframe: TimeframeSchema,
    degree: WaveDegreeSchema,
    patternType: PatternFamilySchema,
    waveLabel: z.string(),
    role: WaveRoleSchema,
    startTimestamp: z.number().finite(),
    endTimestamp: z.number().finite(),
    startPrice: z.number().finite(),
    endPrice: z.number().finite(),
    vertices: z.array(WaveVertexSchema),
    validityScore: z.number().finite(),
    isValid: z.boolean(),
    parentNodeId: z.string().optional(),
    legIndex: z.number().int().min(0).optional(),
    drillKey: z.string().optional(),
    drillStackPath: z.array(DrillDownContextSchema).optional(),
    children: z.array(FractalNodeSchema).default([])
  })
);


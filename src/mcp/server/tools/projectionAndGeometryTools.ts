/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MCP Tools Module 5: Price Projections, 3-Point TMV, PRZ Overlap, Fibonacci Tool Validation,
 * Fibonacci Time Zones, Multi-Wave Confluence Zones & Impact-Angle Penetration Analysis.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { AnglePenetrationEngine } from '../../../engine/anglePenetrationEngine.ts';
import { ConfluenceZonesEngine } from '../../../engine/confluenceZonesEngine.ts';
import { FractalEngine } from '../../../engine/fractalEngine.ts';
import { RulesEngine } from '../../../engine/rulesEngine.ts';
import { TargetProjectionEngine } from '../../../engine/targetProjectionEngine.ts';
import {
  CandlesArraySchema,
  PatternFamilySchema,
  TimeframeSchema,
  WaveDirectionSchema,
  WaveRoleSchema,
  WaveScenarioSchema
} from '../../schemas.ts';
import { errToolResult, okToolResult, resolveServerCandles } from '../utils.ts';

export function registerProjectionAndGeometryTools(server: McpServer): void {
  server.registerTool(
    'projection_project_scenario',
    {
      title: 'Full Scenario Target & Extension Projection Engine',
      description:
        'Runs TargetProjectionEngine (`projectScenario`, `analyzeLastCompletedStructure`, `calculateExtensionLayers`, `computeTmvTiersAndOverlap`, `evaluateTmvPrzOverlap`, `evaluateProjectionExtensionConfluence`, `evaluateTwoPointExtension`), FractalEngine 3-point TMV & active-leg zones, and RulesEngine scenario predictions.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        candles: CandlesArraySchema.optional(),
        assetId: z.string().max(64).default('BTCUSDT'),
        timeframe: TimeframeSchema.default('1D'),
        useLiveMarket: z.boolean().default(false),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default(''),
        activeLegIndex: z.number().int().min(0).max(16).optional()
      },
      annotations: {
        title: 'Full Scenario Projection',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const resolved = await resolveServerCandles({
        assetId: params.assetId,
        timeframe: params.timeframe,
        candles: params.candles,
        useLiveMarket: params.useLiveMarket
      });
      const candles = resolved.candles;
      const projection = TargetProjectionEngine.projectScenario(
        params.scenario,
        candles,
        params.parentRole,
        params.parentWaveLabel
      );
      const lastStructure = TargetProjectionEngine.analyzeLastCompletedStructure(
        params.scenario,
        params.parentRole,
        params.parentWaveLabel
      );
      const rulesPredictions = RulesEngine.predictScenarioProjections(
        params.scenario,
        candles,
        params.parentRole,
        params.parentWaveLabel
      );
      const activeLegIdx = params.activeLegIndex ?? Math.max(0, params.scenario.vertices.length - 2);
      const activeLegZones = FractalEngine.calculateActiveWaveLegZones(
        params.scenario.vertices,
        activeLegIdx,
        params.scenario.direction,
        params.scenario.patternType
      );

      let threePointTmv = null;
      let fractalProjection: number | null = null;
      if (params.scenario.vertices.length >= 3) {
        const x = params.scenario.vertices[0].price;
        const y = params.scenario.vertices[1].price;
        const z = params.scenario.vertices[2].price;
        fractalProjection = FractalEngine.calculateProjection(x, y, z, 1.0);
        threePointTmv = FractalEngine.calculateThreePointTmvProjection({ x, y, z });
      }

      return okToolResult(
        `Projected ${projection.targets.length} price targets & ${projection.przZones.length} PRZ zones (nextDir=${projection.nextDirection}, invalidation=${projection.invalidationPrice}).`,
        {
          projection,
          lastStructure,
          rulesPredictions,
          fractalProjection,
          activeLegZones,
          threePointTmv
        }
      );
    }
  );

  server.registerTool(
    'projection_fibonacci_tools_and_time',
    {
      title: 'Fibonacci Tool Selection Validator, Importance Catalog & Time Zones',
      description:
        'Validates Fibonacci tool usage per Advanced Elliott rules (blocks Retracement on Wave 5), scores price-level confluence, computes 2-point extension / TMV-PRZ overlap, lists official Fib tools catalog, and calculates Fibonacci Time Zones.',
      inputSchema: {
        operation: z
          .enum(['CATALOG_AND_TOOL_CHECK', 'CONFLUENCE_CHECK', 'TMV_PRZ_OVERLAP', 'TIME_ZONES'])
          .default('CATALOG_AND_TOOL_CHECK'),
        toolType: z.enum(['RETRACEMENT', 'EXTENSION', 'PROJECTION', 'ARC', 'FAN', 'TIME']).default('RETRACEMENT'),
        waveRole: z.enum(['1', '2', '3', '4', '5', 'A', 'B', 'C', 'UNKNOWN']).default('2'),
        candidatePrice: z.number().finite().positive().optional(),
        ratio: z.number().finite().positive().optional(),
        tolerancePct: z.number().finite().positive().default(1.5),
        hasManualSupportResistance: z.boolean().default(false),
        tmvPrice: z.number().finite().positive().optional(),
        przLow: z.number().finite().positive().optional(),
        przHigh: z.number().finite().positive().optional(),
        x: z.number().finite().optional(),
        y: z.number().finite().optional(),
        z: z.number().finite().optional(),
        direction: WaveDirectionSchema.default('BULLISH'),
        scenario: WaveScenarioSchema.optional(),
        candles: CandlesArraySchema.optional()
      },
      annotations: {
        title: 'Fibonacci Tools & Time Zones',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async params => {
      const sampleX = params.x ?? 100;
      const sampleY = params.y ?? 200;
      const sampleZ = params.z ?? 150;

      if (params.operation === 'CATALOG_AND_TOOL_CHECK') {
        const fibPoints =
          params.toolType === 'PROJECTION'
            ? [{ price: sampleX }, { price: sampleY }, { price: sampleZ }]
            : [{ price: sampleX }, { price: sampleY }];
        const usage = TargetProjectionEngine.validateFibonacciToolUsage({
          toolType: params.toolType,
          points: fibPoints,
          direction: params.direction,
          targetWave: params.waveRole === 'UNKNOWN' ? undefined : params.waveRole
        });
        return okToolResult(
          `Fib tool ${params.toolType} on wave ${params.waveRole}: valid=${usage.isValid}.`,
          {
            usageValidation: usage,
            catalog: TargetProjectionEngine.getFibonacciToolCatalog(),
            retracementImportance: TargetProjectionEngine.getRetracementImportanceLevels(
              sampleX,
              sampleY,
              params.direction,
              params.candles
            ),
            extensionLevels: TargetProjectionEngine.getExtensionLevels(sampleY, sampleX, params.direction),
            threePointProjectionLevels: TargetProjectionEngine.getThreePointProjectionLevels(
              sampleX,
              sampleY,
              sampleZ,
              params.direction
            )
          }
        );
      }

      if (params.operation === 'CONFLUENCE_CHECK') {
        const levelPrice = params.candidatePrice ?? sampleZ;
        const evalRes = TargetProjectionEngine.evaluateFibonacciLevelConfluence({
          levelPrice,
          ratio: params.ratio,
          candles: params.candles ?? [],
          tolerancePct: params.tolerancePct,
          hasManualSupportResistance: params.hasManualSupportResistance
        });
        return okToolResult(
          `Fibonacci confluence: ${evalRes.strength} (score=${evalRes.score}, touches=${evalRes.srTouchCount}).`,
          evalRes
        );
      }

      if (params.operation === 'TMV_PRZ_OVERLAP') {
        if (params.scenario) {
          const prz = params.scenario
            ? TargetProjectionEngine.projectScenario(params.scenario, params.candles ?? []).przZones
            : [];
          const tiers = TargetProjectionEngine.computeTmvTiersAndOverlap(params.scenario, prz);
          return okToolResult(`Computed TMV tiers & PRZ overlap for scenario ${params.scenario.id}.`, tiers);
        }
        if (params.x !== undefined && params.y !== undefined && params.z !== undefined) {
          const twoPt = TargetProjectionEngine.evaluateTwoPointExtension({
            waveStartY: params.x,
            waveEndX: params.y,
            targetPriceZ: params.z,
            direction: params.direction
          });
          return okToolResult(`Evaluated 2-point extension: ${twoPt.extensionTier} (${twoPt.totalExtensionPct}%).`, twoPt);
        }
        if (params.tmvPrice !== undefined && params.przLow !== undefined) {
          const overlap = TargetProjectionEngine.evaluateTmvPrzOverlap({
            tmvPrice: params.tmvPrice,
            przLow: params.przLow,
            przHigh: params.przHigh
          });
          return okToolResult(`TMV/PRZ Overlap: ${overlap.overlapType} (${overlap.confidenceTier}).`, overlap);
        }
        return errToolResult('Provide scenario, (x, y, z), or (tmvPrice, przLow, przHigh).');
      }

      if (!params.scenario || !params.candles?.length) {
        return errToolResult('scenario and candles are required for TIME_ZONES.');
      }
      const timeZones = TargetProjectionEngine.computeFibonacciTimeZones(params.scenario, params.candles);
      return okToolResult(`Computed ${timeZones?.zones.length ?? 0} Fibonacci time zones.`, {
        count: timeZones?.zones.length ?? 0,
        timeZones
      });
    }
  );

  server.registerTool(
    'projection_confluence_zones',
    {
      title: 'Compute Multi-Wave Fibonacci Confluence Clusters (PRZ Zones)',
      description:
        'Aggregates retracement, extension, and equality levels across all wave legs and structural macro spans to find clustered HIGH_CONFIDENCE / MEDIUM_CONFIDENCE price zones.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        candles: CandlesArraySchema.optional(),
        tolerancePct: z.number().finite().min(0.1).max(10).default(1.8)
      },
      annotations: {
        title: 'Multi-Wave Confluence Zones',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ scenario, candles = [], tolerancePct }) => {
      const report = ConfluenceZonesEngine.analyze(scenario, candles, tolerancePct);
      return okToolResult(
        `Confluence analysis: ${report.zones.length} clustered zones (${report.highConfidenceCount} high confidence).`,
        report
      );
    }
  );

  server.registerTool(
    'projection_angle_penetration',
    {
      title: 'Compute Wave Impact Angles, Momentum Divergence & Penetration Depth',
      description:
        'Analyzes scale-invariant geometric wave slope angles, velocity ratios, consecutive wave divergence, Fibonacci penetration ladder, and calibrated Short/Medium-Term targets.',
      inputSchema: {
        scenario: WaveScenarioSchema,
        candles: CandlesArraySchema.optional(),
        parentRole: WaveRoleSchema.default('ROOT'),
        parentWaveLabel: z.string().max(48).default('')
      },
      annotations: {
        title: 'Angle & Penetration Analyzer',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ scenario, candles = [], parentRole, parentWaveLabel }) => {
      const report = AnglePenetrationEngine.analyze(scenario, candles, parentRole, parentWaveLabel);
      return okToolResult(
        `Angle/Penetration: activeAngle=${report.activeLegAngle?.absAngleDeg ?? 'N/A'}°, overallConf=${report.overallConfidencePct}%.`,
        report
      );
    }
  );
}

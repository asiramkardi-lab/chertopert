/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * FEI MCP Prompts & Executable Skills (12 skills)
 * Strictly preserves Step 1 (Boundaries & Bottom) -> Step 2 (Higher-TF Macro Scenarios) -> Step 3 (Lower-TF Fractal Tree)
 * with Audit ("ممیزی و ارزیابی تغییرات") kept cleanly as an independent separate optional workspace skill.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

function promptText(text: string) {
  return {
    messages: [
      {
        role: 'user' as const,
        content: {
          type: 'text' as const,
          text
        }
      }
    ]
  };
}

export function registerMcpPromptsAndSkills(server: McpServer): void {
  server.registerPrompt(
    'skill_full_top_down_analysis',
    {
      title: 'Full Top-Down Elliott Wave Analysis (Steps 1 → 2 → 3)',
      description:
        'Executes the complete top-down Elliott analysis pipeline strictly preserving Wizard Step 1 (Bounds & Absolute Bottom) -> Step 2 (Higher-TF Macro Scenarios) -> Step 3 (Lower-TF Fractal Tree).',
      argsSchema: {
        assetId: z.string().default('BTCUSDT'),
        direction: z.enum(['BULLISH', 'BEARISH']).default('BULLISH')
      }
    },
    async ({ assetId, direction }) =>
      promptText(
        `Perform a complete Top-Down Elliott Wave analysis for asset "${assetId}" (${direction}) following exact FEI workflow order:
1) Step 1 (Boundaries & Absolute Bottom): call \`e2e_wizard_step1_setup\` (or \`fractal_evaluate_boundaries_and_degrees\` + \`pivot_find_lows_and_bottom\`).
2) Step 2 (Higher-TF Macro Scenarios): immediately follow with \`e2e_wizard_step2_macro_discovery\` to rank Ideal, Diagonal, Terminal, Zigzag, Flat, Triangle, and Complex candidates anchored on the Absolute Bottom.
3) Step 3 (Lower-TF Fractal Tree): immediately follow with \`e2e_wizard_step3_fractal_tree\` to refine lower timeframes and build the complete recursive \`ElliottFractalForest\`.
4) Actionable Output: run \`e2e_full_trade_setup_brief\` for TMV/PRZ confluence, entry triggers, invalidation stop, and TP targets.
Do NOT insert Audit ("ممیزی") inside the 1->2->3 progression; invoke \`e2e_evaluate_and_repair_changes\` only separately if audit/repair is needed.`
      )
  );

  server.registerPrompt(
    'skill_wizard_step1_boundaries',
    {
      title: 'Wizard Step 1: Timeframe Boundaries & Absolute Bottom',
      description: 'Guide for validating timeframe sufficiency and locking the Absolute Bottom.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Execute Step 1 for "${assetId}":
1. Call \`market_get_multi_tf\` and \`e2e_wizard_step1_setup\`.
2. Confirm Highest Valid TF & Lowest Valid TF (note: TSE_IRAN strictly disallows <4H).
3. Verify the Absolute Bottom index and check Concept C14 Valid Higher Lows via \`pivot_find_lows_and_bottom\`.
4. Confirm direct handoff into Step 2 (Higher-TF Macro Scenarios).`
      )
  );

  server.registerPrompt(
    'skill_wizard_step2_macro_scenarios',
    {
      title: 'Wizard Step 2: Higher-TF Macro Scenarios Discovery',
      description: 'Runs immediately after Step 1 Absolute Bottom confirmation to discover and rank higher-TF wave scenarios.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT'),
        highestTimeframe: z.string().default('1W')
      }
    },
    async ({ assetId, highestTimeframe }) =>
      promptText(
        `Execute Step 2 for "${assetId}" on highest timeframe "${highestTimeframe}":
1. Call \`e2e_wizard_step2_macro_discovery\` anchored on Step 1's Absolute Bottom.
2. Inspect ranked macro scenarios ordered by Bahari Priority Tier (1 Ideal -> 7 Complex).
3. Check \`projection_project_scenario\` for macro TMV/PRZ zones before proceeding directly to Step 3 (Lower-TF Fractal Tree).`
      )
  );

  server.registerPrompt(
    'skill_wizard_step3_fractal_tree',
    {
      title: 'Wizard Step 3: Lower-TF Fractal Tree & Subwave Decomposition',
      description: 'Runs immediately after Step 2 to decompose confirmed macro legs into lower-TF fractal subwaves.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT'),
        confirmedLowestTF: z.string().default('4H')
      }
    },
    async ({ assetId, confirmedLowestTF }) =>
      promptText(
        `Execute Step 3 for "${assetId}" down to "${confirmedLowestTF}":
1. Call \`e2e_wizard_step3_fractal_tree\` passing the confirmed macro scenarios from Step 2.
2. Classify each parent leg as IMPULSIVE_MOMENTUM or FRACTAL_EXTENDED via \`fractal_refine_and_check_consistency\`.
3. Verify parent-child Motive/Corrective exclusivity (Concept C04) and inspect the resulting \`ElliottFractalForest\`.`
      )
  );

  server.registerPrompt(
    'skill_separate_audit_and_repair',
    {
      title: 'Separate Audit Workspace: Evaluate & Repair User Changes ("ممیزی و ارزیابی تغییرات")',
      description:
        'Independent on-demand Audit & Repair workflow matching the separate floating/dockable Audit window—never part of the forced Wizard 1->2->3 flow.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Run an independent Separate Audit inspection ("ممیزی و ارزیابی تغییرات") on "${assetId}":
1. Call \`e2e_evaluate_and_repair_changes\` with \`applySafeRepairs: true\`.
2. Inspect \`hardFailures\`, \`softFailures\`, \`smartAlerts.deviations\`, \`pipelineAudit.triggeredEdgeCases\`, and \`degreePromotionOpportunity\`.
3. Present concrete fixes without altering the main Wizard Step 1->2->3 progression.`
      )
  );

  server.registerPrompt(
    'skill_cardinal_rule_audit',
    {
      title: 'Cardinal Rules (1, 2, 3) & ATR Tolerance Audit',
      description: 'Audits strict vs dynamic ATR tolerance compliance and vertex edit bounds.',
      argsSchema: {
        assetId: z.string().default('ETHUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Audit the 3 Cardinal Elliott Rules for "${assetId}":
1. Call \`tolerance_evaluate_cardinal_rules\` to compare strict violations vs ATR tolerance zones.
2. If moving any wave vertex interactively, call \`tolerance_guard_vertex_edit\` with \`clampToSafeLimit: true\` to prevent Wave 2 breaking Wave 0 or Wave 4 overlapping Wave 1 (unless Diagonal/Terminal).`
      )
  );

  server.registerPrompt(
    'skill_diagonal_pattern_expert',
    {
      title: 'Session 9: Diagonal & Anti-Diagonal Pattern Expert',
      description: 'Diagnoses Leading/Ending Diagonals vs Terminal or Impulse patterns.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Analyze potential Diagonal / Wedge structure on "${assetId}":
1. Call \`pattern_diagonal_analyze\` with exact wave endpoints (w1..w5).
2. Confirm 3-3-3-3-3 subdivisions, Wave 4-1 overlap allowance, and converging/expanding trendlines.
3. Evaluate post-diagonal sharp reversal zone.`
      )
  );

  server.registerPrompt(
    'skill_corrective_patterns_master',
    {
      title: 'Sessions 10, 12, 13, 14: Corrective Pattern Classifier',
      description: 'Distinguishes Zigzag, Regular/Expanded/Running Flat, Triangle & Complex Combinations.',
      argsSchema: {
        assetId: z.string().default('XAUUSD')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Classify corrective structure on "${assetId}":
1. Test \`pattern_zigzag_analyze\` (5-3-5, B < 100% A).
2. Test \`pattern_flat_analyze\` (3-3-5, B >= 61.8% A; distinguish Regular, Expanded, Running).
3. Test \`pattern_triangle_analyze\` (A-B-C-D-E, post-E thrust) and only fall back to \`pattern_complex_analyze\` (W-X-Y) as priority 7 last resort.`
      )
  );

  server.registerPrompt(
    'skill_extension_and_failure5',
    {
      title: 'Sessions 15–17: Extension & Truncated Wave 5 Specialist',
      description: 'Detects extended Waves 1/3/5, double extensions, and Failure Wave 5.',
      argsSchema: {
        assetId: z.string().default('SOLUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Analyze wave extensions and Failure Wave 5 risk on "${assetId}":
1. Call \`pattern_extension_tmv_analyze\` across the active scenario.
2. Identify whether Wave 1, Wave 3, or Wave 5 exceeds 161.8% and whether Failure/Truncation applies.
3. Combine with \`projection_angle_penetration\` to verify momentum divergence.`
      )
  );

  server.registerPrompt(
    'skill_tmv_prz_trade_setup',
    {
      title: 'Actionable TMV + PRZ Confluence & Trade Setup Playbook',
      description: 'Builds institutional trade setups with Entry, Stop, TP1/TP2/TP3 and R:R.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Generate an actionable Elliott trade setup for "${assetId}":
1. Call \`e2e_full_trade_setup_brief\`.
2. Verify Hard Rules pass, check \`activeLegZones\` TMV/PRZ overlap (\`FULL\` or \`PARTIAL\`), and inspect multi-wave \`confluence\` clusters.
3. Return clear Entry Zone (1-step vs 2-step), Invalidation Price, TP1/TP2/TP3, and Risk/Reward.`
      )
  );

  server.registerPrompt(
    'skill_tse_iran_stock_specialist',
    {
      title: 'Tehran Stock Exchange (بورس ایران) Dividend & 4-Degree Specialist',
      description: 'Applies Bahari TSE Iran rules: adjusted prices, >=4H floor, 4-degree cap & Terminal.',
      argsSchema: {
        assetId: z.string().default('FOLD1')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Analyze Tehran Stock Exchange asset "${assetId}" with \`marketType: 'TSE_IRAN'\`:
1. Adjust OHLCV data if needed via \`market_aggregate_and_adjust\` (\`ADJUST_TSE_DIVIDEND\`).
2. Run \`e2e_wizard_step1_setup\` with \`marketType: 'TSE_IRAN'\` — verify 1H and 15M are marked ineligible and degree count is capped at 4 (Red).
3. Run \`rules_validate_specialized_filters\` to verify TSE Terminal Wave 4/5 rules.`
      )
  );

  server.registerPrompt(
    'skill_multi_tf_sync_architect',
    {
      title: 'Bottom-Up & Top-Down Fractal Hierarchy Synchronization Architect',
      description: 'Synchronizes edits between sub-scenarios and macro scenarios safely.',
      argsSchema: {
        assetId: z.string().default('BTCUSDT')
      }
    },
    async ({ assetId }) =>
      promptText(
        `Synchronize multi-timeframe subwave hierarchy on "${assetId}":
1. Use \`fractal_sync_hierarchy\` with \`BOTTOM_UP\` after editing a lower-TF child scenario so ancestor endpoints update automatically.
2. Use \`TOP_DOWN\` after moving a parent vertex to clamp drilled child branches inside exact timestamp bounds.
3. Call \`fractal_build_complete_tree\` to verify full forest validity and endpoint alignment.`
      )
  );
}

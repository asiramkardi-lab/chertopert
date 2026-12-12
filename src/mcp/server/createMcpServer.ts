/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Central MCP Server Factory for Fractal Elliott Intelligence (FEI)
 * Registers all 46 Tools, 13 Resources / Templates, and 12 Prompts / Skills.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { MCP_PROTOCOL_META } from '../catalog.ts';
import { registerMcpPromptsAndSkills } from './promptsAndSkills.ts';
import { registerMcpResources } from './resources.ts';
import { registerEndToEndWorkflowTools } from './tools/endToEndWorkflowTools.ts';
import { registerExtendedElliottTools } from './tools/extendedElliottTools.ts';
import { registerFractalAndWorkspaceTools } from './tools/fractalAndWorkspaceTools.ts';
import { registerIndicatorsAndPivotsTools } from './tools/indicatorsAndPivotsTools.ts';
import { registerMarketDataTools } from './tools/marketDataTools.ts';
import { registerPatternEnginesTools } from './tools/patternEnginesTools.ts';
import { registerProjectionAndGeometryTools } from './tools/projectionAndGeometryTools.ts';
import { registerRulesAndAuditTools } from './tools/rulesAndAuditTools.ts';

export function createFeiMcpServer(): McpServer {
  const server = new McpServer({
    name: MCP_PROTOCOL_META.serverName,
    version: MCP_PROTOCOL_META.version
  });

  registerMarketDataTools(server);
  registerIndicatorsAndPivotsTools(server);
  registerRulesAndAuditTools(server);
  registerPatternEnginesTools(server);
  registerProjectionAndGeometryTools(server);
  registerFractalAndWorkspaceTools(server);
  registerEndToEndWorkflowTools(server);
  registerExtendedElliottTools(server);
  registerMcpResources(server);
  registerMcpPromptsAndSkills(server);

  return server;
}

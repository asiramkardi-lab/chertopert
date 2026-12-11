/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Standalone Stdio MCP Server Entrypoint (`npm run mcp`)
 * Strict JSON-RPC stdio rule: NEVER write logs to stdout; log diagnostics only to console.error.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createFeiMcpServer } from './src/mcp/server/createMcpServer.ts';

async function main() {
  const server = createFeiMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[FEI MCP Stdio Server] Connected and serving 46 tools, 13 resources & 12 prompts/skills.');

  const shutdown = async () => {
    try {
      await server.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(err => {
  console.error('[FEI MCP Stdio Server] Fatal error:', err);
  process.exit(1);
});

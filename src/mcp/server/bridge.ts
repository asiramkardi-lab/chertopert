/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Protocol-Compliant In-Memory MCP Bridge
 * Connects an official `@modelcontextprotocol/sdk` Client to `createFeiMcpServer()`
 * over `InMemoryTransport` so browser `/api/mcp/execute` calls and tests exercise real JSON-RPC validation.
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { MCP_PROTOCOL_META } from '../catalog.ts';
import { createFeiMcpServer } from './createMcpServer.ts';

export async function withMcpClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const server = createFeiMcpServer();
  const client = new Client(
    {
      name: `${MCP_PROTOCOL_META.serverName}-bridge-client`,
      version: MCP_PROTOCOL_META.version
    },
    { capabilities: {} }
  );

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  try {
    return await fn(client);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
}

export async function executeMcpAction(request: {
  kind: 'tool' | 'resource' | 'prompt';
  name: string;
  args?: Record<string, unknown>;
}) {
  return withMcpClient(async client => {
    if (request.kind === 'tool') {
      const result = await client.callTool({
        name: request.name,
        arguments: request.args ?? {}
      });
      return result;
    }

    if (request.kind === 'resource') {
      return await client.readResource({ uri: request.name });
    }

    const stringArgs: Record<string, string> = {};
    if (request.args) {
      for (const [k, v] of Object.entries(request.args)) {
        if (v !== undefined && v !== null) {
          stringArgs[k] = typeof v === 'string' ? v : JSON.stringify(v);
        }
      }
    }
    return await client.getPrompt({
      name: request.name,
      arguments: stringArgs
    });
  });
}

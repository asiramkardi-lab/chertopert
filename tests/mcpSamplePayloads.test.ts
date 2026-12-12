import { describe, it, expect } from 'vitest';
import {
  MCP_PROMPTS_SKILLS_CATALOG,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG
} from '../src/mcp/catalog';
import { buildSwaggerEndpointCatalog } from '../src/mcp/openapi';
import {
  buildMcpPromptSampleEnvelope,
  buildMcpResourceSampleEnvelope,
  buildMcpToolSampleEnvelope,
  buildSwaggerSampleResponse
} from '../src/mcp/samplePayloads';

describe('MCP Sample JSON Request & Response Envelopes (All 72/18/18 Methods)', () => {
  it('generates valid JSON-RPC 2.0 request and response envelopes for all 72 tools', () => {
    for (const tool of MCP_TOOLS_CATALOG) {
      const env = buildMcpToolSampleEnvelope(tool);
      expect(env.restMethod).toBe('POST');
      expect(env.restPath).toBe(`/api/mcp/tools/${tool.name}`);
      expect(env.jsonRpcRequest.jsonrpc).toBe('2.0');
      expect(env.jsonRpcRequest.method).toBe('tools/call');
      expect(env.jsonRpcResponse.jsonrpc).toBe('2.0');
      expect(env.jsonRpcResponse.result).toBeDefined();
      expect(() => JSON.stringify(env.jsonRpcRequest)).not.toThrow();
      expect(() => JSON.stringify(env.jsonRpcResponse)).not.toThrow();
    }
  });

  it('generates valid JSON-RPC 2.0 envelopes for all 18 resources and 18 prompts', () => {
    for (const res of MCP_RESOURCES_CATALOG) {
      const env = buildMcpResourceSampleEnvelope(res);
      expect(env.jsonRpcRequest.method).toBe('resources/read');
      expect((env.jsonRpcResponse.result as { contents?: unknown[] }).contents?.length).toBeGreaterThanOrEqual(1);
    }

    for (const prompt of MCP_PROMPTS_SKILLS_CATALOG) {
      const env = buildMcpPromptSampleEnvelope(prompt);
      expect(env.jsonRpcRequest.method).toBe('prompts/get');
      expect((env.jsonRpcResponse.result as { messages?: unknown[] }).messages?.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('generates sample JSON responses for every Swagger endpoint', () => {
    const endpoints = buildSwaggerEndpointCatalog();
    for (const ep of endpoints) {
      const sample = buildSwaggerSampleResponse(
        ep.method,
        ep.path,
        MCP_TOOLS_CATALOG,
        MCP_RESOURCES_CATALOG,
        MCP_PROMPTS_SKILLS_CATALOG
      );
      expect(sample).toBeDefined();
      expect(typeof sample).toBe('object');
      expect(() => JSON.stringify(sample)).not.toThrow();
    }
  });
});

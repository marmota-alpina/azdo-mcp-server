#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { getConfig } from "./config.js";
import { detectCapabilities } from "./tfs/capabilities.js";
import { registerTools } from "./server.js";
import { logInfo, logError } from "./utils/errors.js";

async function main(): Promise<void> {
  try {
    getConfig();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[azdo-mcp] FATAL: ${message}\n`);
    process.exit(1);
  }

  const server = new McpServer({
    name: "azdo-mcp-server",
    version: "0.1.0",
  });

  registerTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  logInfo("azdo-mcp-server started — run tfs_ping to verify connectivity");

  detectCapabilities().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    logError(`Server capability detection failed: ${message}`);
  });
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[azdo-mcp] FATAL: ${message}\n`);
  process.exit(1);
});

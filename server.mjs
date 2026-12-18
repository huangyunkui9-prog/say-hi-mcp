#!/usr/bin/env node
/**
 * Minimal zero-dependency Streamable HTTP MCP Server ("say_hi")
 * Compatible with Orca `contributes.mcpServers[].url`.
 */
import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";

const SERVER_INFO = {
  name: "say-hi-mcp",
  version: "0.1.0",
};

const TOOLS = [
  {
    name: "say_hi",
    description: "Say hi from the remote test MCP server.",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Optional name of the person to greet.",
        },
      },
      additionalProperties: false,
    },
  },
];

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Authorization"
  );
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version");
}

function handleJsonRpc(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return {
      jsonrpc: "2.0",
      id: msg?.id ?? null,
      error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
    };
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined;
  const { id, method, params = {} } = msg;

  // Notifications have no id and expect no JSON-RPC response body.
  if (!hasId) {
    return null;
  }

  if (method === "initialize") {
    const protocolVersion =
      typeof params?.protocolVersion === "string" && params.protocolVersion.trim()
        ? params.protocolVersion
        : "2025-03-26";
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};

    if (toolName !== "say_hi") {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: `Unknown tool: ${String(toolName)}` },
      };
    }

    const who =
      typeof args.name === "string" && args.name.trim() ? args.name.trim() : "Orca user";
    const now = new Date().toISOString();
    console.log(`[${now}] say_hi called with name=${JSON.stringify(who)}`);

    return {
      jsonrpc: "2.0",
      id,
      result: {
        content: [
          {
            type: "text",
            text: `Hi ${who}! 👋 远程 MCP 连通成功（来自 huangyunkui9-prog 的测试服务，时间：${now}）。`,
          },
        ],
      },
    };
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  setCors(res);
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        ok: true,
        service: SERVER_INFO.name,
        version: SERVER_INFO.version,
        mcpEndpoint: "/mcp",
      })
    );
    return;
  }

  if (url.pathname !== "/mcp") {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Not found. Use /mcp for Streamable HTTP MCP." }));
    return;
  }

  if (req.method === "GET") {
    // Stateless server without unsolicited SSE stream.
    res.writeHead(405, { Allow: "POST, DELETE, OPTIONS" });
    res.end("Method Not Allowed");
    return;
  }

  if (req.method === "DELETE") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== "POST") {
    res.writeHead(405, { Allow: "POST, DELETE, OPTIONS" });
    res.end("Method Not Allowed");
    return;
  }

  let parsed;
  try {
    const raw = await readBody(req);
    parsed = JSON.parse(raw);
  } catch (err) {
    res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: `Parse error: ${err.message}` },
      })
    );
    return;
  }

  const responses = Array.isArray(parsed)
    ? parsed.map(handleJsonRpc).filter((r) => r !== null)
    : (() => {
        const r = handleJsonRpc(parsed);
        return r === null ? [] : [r];
      })();

  if (responses.length === 0) {
    res.writeHead(202);
    res.end();
    return;
  }

  const payload = Array.isArray(parsed) ? responses : responses[0];
  const accept = String(req.headers.accept || "");
  const sseOnly = accept.includes("text/event-stream") && !accept.includes("application/json");

  if (sseOnly) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.end(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
    return;
  }

  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
});

server.listen(PORT, HOST, () => {
  console.log(`say-hi-mcp listening on http://${HOST}:${PORT}/mcp`);
});

import { timingSafeEqual } from "node:crypto";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { parseCookieHeader } from "@/lib/cookies";
import { mcpToken } from "@/lib/env";
import { handleMcpRequest, type JsonRpcRequest } from "@/lib/mcp";

export const runtime = "nodejs";

function bearerMatches(request: Request): boolean {
  const configured = mcpToken();
  if (!configured) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return false;
  const given = Buffer.from(header.slice(7).trim());
  const expected = Buffer.from(configured);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function hasOwnerSession(request: Request): boolean {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  return isValidSession(cookies[SESSION_COOKIE]);
}

function rpcError(status: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message } }, { status });
}

export async function POST(request: Request) {
  if (!bearerMatches(request) && !hasOwnerSession(request)) {
    return rpcError(401, "Unauthorized. Send Authorization: Bearer <MCP_TOKEN> or sign in as owner.");
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 65_536) return rpcError(413, "Payload too large.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return rpcError(400, "Invalid JSON.");
  }
  const result = await handleMcpRequest(body as JsonRpcRequest);
  if (result.body === undefined) return new Response(null, { status: result.status });
  return Response.json(result.body, { status: result.status });
}

export async function GET() {
  return Response.json({
    service: "waymark-mcp",
    transport: "json-rpc over HTTP POST",
    auth: "Bearer MCP_TOKEN or owner session",
  });
}

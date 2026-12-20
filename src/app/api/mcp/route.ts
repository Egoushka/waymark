import { timingSafeEqual } from "node:crypto";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { parseCookieHeader } from "@/lib/cookies";
import { mcpToken, mcpWriteToken } from "@/lib/env";
import { handleMcpRequest, type JsonRpcRequest } from "@/lib/mcp";

export const runtime = "nodejs";

function tokenMatches(header: string, configured: string): boolean {
  if (!configured || !header.toLowerCase().startsWith("bearer ")) return false;
  const given = Buffer.from(header.slice(7).trim());
  const expected = Buffer.from(configured);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function authorization(request: Request): { canWrite: boolean } | null {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  if (isValidSession(cookies[SESSION_COOKIE])) return { canWrite: true };

  const header = request.headers.get("authorization") ?? "";
  if (tokenMatches(header, mcpWriteToken())) return { canWrite: true };
  if (tokenMatches(header, mcpToken())) return { canWrite: false };
  return null;
}

function rpcError(status: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message } }, { status });
}

export async function POST(request: Request) {
  const auth = authorization(request);
  if (!auth) {
    return rpcError(401, "Unauthorized. Send Authorization: Bearer <MCP_TOKEN> or <MCP_WRITE_TOKEN>, or sign in as owner.");
  }
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 65_536) return rpcError(413, "Payload too large.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return rpcError(400, "Invalid JSON.");
  }
  const result = await handleMcpRequest(body as JsonRpcRequest, { canWrite: auth.canWrite });
  if (result.body === undefined) return new Response(null, { status: result.status });
  return Response.json(result.body, { status: result.status });
}

export async function GET() {
  return Response.json({
    service: "waymark-mcp",
    transport: "json-rpc over HTTP POST",
    auth: "Bearer MCP_TOKEN (read), Bearer MCP_WRITE_TOKEN (read and guarded writes), or owner session",
  });
}

import { getBusinessOverview } from "./business";
import { getDb } from "./db";
import { siteRepoPath, sitePublicUrl } from "./env";
import { getEventSummary, getOverview, getPeople, getPerson } from "./queries";
import { checkSiteHealth, readContentInventory } from "./site";

type JsonRpcId = string | number | null;

export type JsonRpcRequest = {
  jsonrpc?: string;
  id?: JsonRpcId;
  method?: string;
  params?: Record<string, unknown>;
};

const TOOLS = [
  {
    name: "overview",
    description: "Site analytics overview: people, visits, pageviews, actions, bounce rate, top pages and sources.",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [7, 30, 90] } } },
  },
  {
    name: "list_people",
    description: "List tracked people, optionally filtered by email or id.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } } },
  },
  {
    name: "get_person",
    description: "One person's identities, devices, visits and recent event timeline.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "list_events",
    description: "Event counts and recent tracked actions.",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [7, 30, 90] } } },
  },
  {
    name: "business_overview",
    description: "Product waitlists, price answers, newsletter funnel and identified leads.",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [7, 30, 90] } } },
  },
  {
    name: "list_content",
    description: "Read the site content inventory: posts, drafts and docs.",
    inputSchema: {
      type: "object",
      properties: { kind: { type: "string", enum: ["post", "draft", "doc"] }, query: { type: "string" } },
    },
  },
  {
    name: "site_health",
    description: "Live checks of the public site, status feed, sitemap, feed, robots and search index.",
    inputSchema: { type: "object", properties: {} },
  },
] as const;

function daysFrom(value: unknown): number {
  const days = Number(value);
  return [7, 30, 90].includes(days) ? days : 30;
}

function textResult(value: unknown, isError = false) {
  return {
    content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

async function callTool(name: string, args: Record<string, unknown>) {
  const db = getDb();
  switch (name) {
    case "overview":
      return getOverview(db, daysFrom(args.days));
    case "list_people": {
      const query = typeof args.query === "string" ? args.query : "";
      const limit = Math.max(1, Math.min(100, Number(args.limit) || 50));
      return getPeople(db, query).slice(0, limit);
    }
    case "get_person": {
      const id = typeof args.id === "string" ? args.id : "";
      const person = id ? getPerson(db, id) : null;
      if (!person) return textResult(`Person ${id || "(missing id)"} not found.`, true);
      return person;
    }
    case "list_events": {
      const days = daysFrom(args.days);
      return getEventSummary(db, days);
    }
    case "business_overview":
      return getBusinessOverview(db, daysFrom(args.days));
    case "list_content": {
      const kind = args.kind === "post" || args.kind === "draft" || args.kind === "doc" ? args.kind : undefined;
      const query = typeof args.query === "string" ? args.query.toLowerCase() : "";
      const inventory = readContentInventory(siteRepoPath());
      const items = inventory.items
        .filter((item) => !kind || item.kind === kind)
        .filter((item) => !query || item.title.toLowerCase().includes(query) || item.slug.toLowerCase().includes(query));
      return { available: inventory.available, root: inventory.root, counts: inventory.counts, items };
    }
    case "site_health":
      return checkSiteHealth(sitePublicUrl());
    default:
      return textResult(`Unknown tool: ${name}`, true);
  }
}

export async function handleMcpRequest(request: JsonRpcRequest): Promise<{ status: number; body?: Record<string, unknown> }> {
  if (request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    return { status: 400, body: { jsonrpc: "2.0", id: request.id ?? null, error: { code: -32600, message: "Invalid Request" } } };
  }
  const isNotification = request.id === undefined;
  const reply = (result: unknown) => ({ status: 200, body: { jsonrpc: "2.0", id: request.id ?? null, result } });
  const fail = (code: number, message: string, status = 200) => ({
    status,
    body: { jsonrpc: "2.0", id: request.id ?? null, error: { code, message } },
  });

  if (request.method === "notifications/initialized") return { status: 202 };
  if (isNotification) return { status: 202 };

  if (request.method === "initialize") {
    const requested = typeof request.params?.protocolVersion === "string" ? request.params.protocolVersion : "";
    return reply({
      protocolVersion: requested || "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "waymark", version: "0.1.0" },
      instructions: "Read-only access to hrabovskyi.online analytics, people, leads, content inventory and site health.",
    });
  }
  if (request.method === "ping") return reply({});
  if (request.method === "tools/list") return reply({ tools: TOOLS });
  if (request.method === "tools/call") {
    const name = request.params?.name;
    const rawArgs = request.params?.arguments;
    if (typeof name !== "string") return fail(-32602, "Tool name is required.");
    const args = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? (rawArgs as Record<string, unknown>) : {};
    if (!TOOLS.some((tool) => tool.name === name)) return fail(-32602, `Unknown tool: ${name}`);
    try {
      const result = await callTool(name, args);
      if (result && typeof result === "object" && "content" in result && "isError" in result) return reply(result);
      return reply(textResult(result));
    } catch (error) {
      return reply(textResult(error instanceof Error ? error.message : "Tool failed.", true));
    }
  }
  return fail(-32601, `Method not found: ${request.method}`, 404);
}

import { getBusinessOverview } from "./business";
import { getDb } from "./db";
import { siteRepoPath, sitePublicUrl } from "./env";
import { getEventSummary, getOverview, getPeople, getPerson } from "./queries";
import { checkSiteHealth, readContentInventory } from "./site";
import { LEAD_STAGES, addPersonNote, createDraft, createGithubIssue, setLeadStage } from "./writes";

type JsonRpcId = string | number | null;

export type JsonRpcRequest = {
  jsonrpc?: string;
  id?: JsonRpcId;
  method?: string;
  params?: Record<string, unknown>;
};

export type McpOptions = {
  canWrite?: boolean;
};

const TOOLS = [
  {
    name: "overview",
    description: "Site analytics overview: people, visits, pageviews, actions, bounce rate, top pages and sources.",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [7, 30, 90] } } },
    readOnly: true,
  },
  {
    name: "list_people",
    description: "List tracked people, optionally filtered by email or id.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } } },
    readOnly: true,
  },
  {
    name: "get_person",
    description: "One person's stage, notes, identities, devices, visits and recent event timeline.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    readOnly: true,
  },
  {
    name: "list_events",
    description: "Event counts and recent tracked actions.",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [7, 30, 90] } } },
    readOnly: true,
  },
  {
    name: "business_overview",
    description: "Product waitlists, price answers, newsletter funnel and identified leads.",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [7, 30, 90] } } },
    readOnly: true,
  },
  {
    name: "list_content",
    description: "Read the site content inventory: posts, drafts and docs.",
    inputSchema: {
      type: "object",
      properties: { kind: { type: "string", enum: ["post", "draft", "doc"] }, query: { type: "string" } },
    },
    readOnly: true,
  },
  {
    name: "site_health",
    description: "Live checks of the public site, status feed, sitemap, feed, robots and search index.",
    inputSchema: { type: "object", properties: {} },
    readOnly: true,
  },
  {
    name: "add_person_note",
    description: "Add an internal note to a person's record. Needs write access and confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        personId: { type: "string" },
        note: { type: "string" },
        confirm: { type: "boolean", const: true, description: "Must be true to apply the write." },
      },
      required: ["personId", "note", "confirm"],
    },
    readOnly: false,
  },
  {
    name: "set_lead_stage",
    description: "Set a person's lead stage. Needs write access and confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        personId: { type: "string" },
        stage: { type: "string", enum: [...LEAD_STAGES] },
        confirm: { type: "boolean", const: true, description: "Must be true to apply the write." },
      },
      required: ["personId", "stage", "confirm"],
    },
    readOnly: false,
  },
  {
    name: "create_draft",
    description: "Create a new Markdown draft in the mounted site repo content/drafts folder. Never publishes. Needs write access and confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        body: { type: "string" },
        slug: { type: "string" },
        description: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD; defaults to today." },
        confirm: { type: "boolean", const: true, description: "Must be true to apply the write." },
      },
      required: ["title", "body", "confirm"],
    },
    readOnly: false,
  },
  {
    name: "create_github_issue",
    description: "Open a GitHub issue in GITHUB_REPO through ghgate. Needs write access and confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        body: { type: "string" },
        labels: { type: "array", items: { type: "string" } },
        confirm: { type: "boolean", const: true, description: "Must be true to apply the write." },
      },
      required: ["title", "body", "confirm"],
    },
    readOnly: false,
  },
] as const;

type Tool = (typeof TOOLS)[number];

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

function toolDescriptor(tool: Tool) {
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: { readOnlyHint: tool.readOnly },
  };
}

function stringArg(args: Record<string, unknown>, key: string): string {
  return typeof args[key] === "string" ? (args[key] as string) : "";
}

async function callTool(tool: Tool, args: Record<string, unknown>, canWrite: boolean) {
  if (!tool.readOnly) {
    if (!canWrite) return textResult("Write access denied: use MCP_WRITE_TOKEN or an owner session.", true);
    if (args.confirm !== true) return textResult("Confirmation required: pass confirm: true to apply this write.", true);
  }

  const db = getDb();
  switch (tool.name) {
    case "overview":
      return textResult(getOverview(db, daysFrom(args.days)));
    case "list_people": {
      const query = stringArg(args, "query");
      const limit = Math.max(1, Math.min(100, Number(args.limit) || 50));
      return textResult(getPeople(db, query).slice(0, limit));
    }
    case "get_person": {
      const id = stringArg(args, "id");
      const person = id ? getPerson(db, id) : null;
      if (!person) return textResult(`Person ${id || "(missing id)"} not found.`, true);
      return textResult(person);
    }
    case "list_events":
      return textResult(getEventSummary(db, daysFrom(args.days)));
    case "business_overview":
      return textResult(getBusinessOverview(db, daysFrom(args.days)));
    case "list_content": {
      const kind = args.kind === "post" || args.kind === "draft" || args.kind === "doc" ? args.kind : undefined;
      const query = stringArg(args, "query").toLowerCase();
      const inventory = readContentInventory(siteRepoPath());
      const items = inventory.items
        .filter((item) => !kind || item.kind === kind)
        .filter((item) => !query || item.title.toLowerCase().includes(query) || item.slug.toLowerCase().includes(query));
      return textResult({ available: inventory.available, root: inventory.root, counts: inventory.counts, items });
    }
    case "site_health":
      return textResult(await checkSiteHealth(sitePublicUrl()));
    case "add_person_note": {
      const personId = stringArg(args, "personId").trim();
      if (!personId) return textResult("personId is required.", true);
      return textResult(addPersonNote(db, personId, stringArg(args, "note")));
    }
    case "set_lead_stage": {
      const personId = stringArg(args, "personId").trim();
      if (!personId) return textResult("personId is required.", true);
      return textResult(setLeadStage(db, personId, stringArg(args, "stage")));
    }
    case "create_draft": {
      const result = createDraft(siteRepoPath(), {
        title: stringArg(args, "title"),
        body: stringArg(args, "body"),
        slug: stringArg(args, "slug") || undefined,
        description: stringArg(args, "description") || undefined,
        date: stringArg(args, "date") || undefined,
      });
      return textResult(result);
    }
    case "create_github_issue": {
      const labels = Array.isArray(args.labels) ? args.labels.filter((label): label is string => typeof label === "string") : undefined;
      const result = await createGithubIssue({
        title: stringArg(args, "title"),
        body: stringArg(args, "body"),
        labels,
      });
      return textResult(result);
    }
  }
}

export async function handleMcpRequest(
  request: JsonRpcRequest,
  options: McpOptions = {}
): Promise<{ status: number; body?: Record<string, unknown> }> {
  if (request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    return { status: 400, body: { jsonrpc: "2.0", id: request.id ?? null, error: { code: -32600, message: "Invalid Request" } } };
  }
  const canWrite = options.canWrite === true;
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
      instructions: canWrite
        ? "Read and guarded write access to hrabovskyi.online analytics, people, leads, content and site health. Write tools need confirm: true; create_github_issue writes through ghgate."
        : "Read-only access to hrabovskyi.online analytics, people, leads, content inventory and site health.",
    });
  }
  if (request.method === "ping") return reply({});
  if (request.method === "tools/list") {
    return reply({ tools: TOOLS.filter((tool) => tool.readOnly || canWrite).map(toolDescriptor) });
  }
  if (request.method === "tools/call") {
    const name = request.params?.name;
    const rawArgs = request.params?.arguments;
    if (typeof name !== "string") return fail(-32602, "Tool name is required.");
    const args = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? (rawArgs as Record<string, unknown>) : {};
    const tool = TOOLS.find((candidate) => candidate.name === name);
    if (!tool) return fail(-32602, `Unknown tool: ${name}`);
    try {
      const result = await callTool(tool, args, canWrite);
      return reply(result);
    } catch (error) {
      return reply(textResult(error instanceof Error ? error.message : "Tool failed.", true));
    }
  }
  return fail(-32601, `Method not found: ${request.method}`, 404);
}

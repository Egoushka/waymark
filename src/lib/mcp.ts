import {
  getBreakdowns,
  getEventDetail,
  getLiveSnapshot,
  getPageDetail,
  getPagesReport,
  getRange,
  getRecordingStatus,
  getVisitDetail,
  getVisits,
  parseDays,
  parseFilters,
  parseFunnelSteps,
  runFunnel,
  siteTimeZone,
  type AnalyticsFilters,
} from "./analytics";
import { getBusinessOverview } from "./business";
import { getDb } from "./db";
import { siteRepoPath, sitePublicUrl } from "./env";
import { getEventSummary, getOverview, getPeople, getPerson } from "./queries";
import { checkSiteHealth, readContentInventory } from "./site";
import { version } from "./version";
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

const FILTER_PROPERTIES = {
  path: { type: "string", description: "Exact page path, e.g. /postbox/" },
  source: { type: "string", description: "Referrer domain, or Direct" },
  device: { type: "string", description: "desktop, mobile, tablet or laptop" },
  browser: { type: "string" },
  os: { type: "string" },
  country: { type: "string", description: "Country code, e.g. UA" },
  event: { type: "string", description: "Tracked event name" },
  utm: { type: "string", description: "utm_source value" },
  identified: { type: "string", enum: ["yes", "no"], description: "Only people with or without an email" },
} as const;

const NON_PATH_FILTERS = {
  source: FILTER_PROPERTIES.source,
  device: FILTER_PROPERTIES.device,
  browser: FILTER_PROPERTIES.browser,
  os: FILTER_PROPERTIES.os,
  country: FILTER_PROPERTIES.country,
  event: FILTER_PROPERTIES.event,
  utm: FILTER_PROPERTIES.utm,
  identified: FILTER_PROPERTIES.identified,
} as const;

const DAYS_PROPERTY = { type: "number", enum: [1, 7, 30, 90, 365], description: "1 is today in SITE_TIMEZONE" } as const;

const TOOLS = [
  {
    name: "overview",
    description: "Site analytics overview: people, visits, pageviews, actions, bounce rate, top pages and sources, and the hits not counted (owner, bot, opted out).",
    inputSchema: { type: "object", properties: { days: { type: "number", enum: [1, 7, 30, 90, 365] } } },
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
    inputSchema: { type: "object", properties: { days: DAYS_PROPERTY } },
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
    name: "recording_status",
    description: "Whether ingest is recording: last event, events today and in the last 24h, active visitors.",
    inputSchema: { type: "object", properties: {} },
    readOnly: true,
  },
  {
    name: "breakdowns",
    description: "Analytics breakdowns for a period and optional filters: sources, pages, devices, browsers, OS, countries, entry/exit pages, campaigns and events.",
    inputSchema: { type: "object", properties: { days: DAYS_PROPERTY, ...FILTER_PROPERTIES } },
    readOnly: true,
  },
  {
    name: "list_pages",
    description: "Page report with views, people, entries, exits, actions and share.",
    inputSchema: { type: "object", properties: { days: DAYS_PROPERTY, ...FILTER_PROPERTIES } },
    readOnly: true,
  },
  {
    name: "page_detail",
    description: "One page's trend, breakdowns, actions, recent activity and top people.",
    inputSchema: { type: "object", properties: { path: { type: "string" }, days: DAYS_PROPERTY, ...NON_PATH_FILTERS }, required: ["path"] },
    readOnly: true,
  },
  {
    name: "list_visits",
    description: "Visit list: entry and exit path, duration, pageviews, actions, source, device, country and person.",
    inputSchema: {
      type: "object",
      properties: { days: DAYS_PROPERTY, limit: { type: "number" }, offset: { type: "number" }, ...FILTER_PROPERTIES },
    },
    readOnly: true,
  },
  {
    name: "get_visit",
    description: "One visit's ordered event timeline, visitor device, traits and person.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    readOnly: true,
  },
  {
    name: "get_event",
    description: "One tracked event's trend, property value breakdowns, pages, people and recent occurrences.",
    inputSchema: { type: "object", properties: { name: { type: "string" }, days: DAYS_PROPERTY, ...FILTER_PROPERTIES }, required: ["name"] },
    readOnly: true,
  },
  {
    name: "run_funnel",
    description: "Evaluate an ordered funnel of steps such as page:/postbox/ and event:waitlist-signup, with conversion rates and completed people.",
    inputSchema: {
      type: "object",
      properties: {
        steps: { type: "array", items: { type: "string" }, description: "Ordered steps: page:/path or event:name" },
        days: DAYS_PROPERTY,
        ...FILTER_PROPERTIES,
      },
      required: ["steps"],
    },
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
  return parseDays(value);
}

function filtersFromArgs(args: Record<string, unknown>): AnalyticsFilters {
  const params: Record<string, string> = {};
  for (const key of ["path", "source", "device", "browser", "os", "country", "event", "utm"] as const) {
    const value = stringArg(args, key);
    if (value) params[key] = value;
  }
  const identified = stringArg(args, "identified");
  if (identified === "yes" || identified === "no") params.identified = identified;
  return parseFilters(params);
}

function rangeFromArgs(args: Record<string, unknown>) {
  return getRange(parseDays(args.days), Date.now(), siteTimeZone());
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
    case "recording_status":
      return textResult({ recording: getRecordingStatus(db), live: getLiveSnapshot(db) });
    case "breakdowns": {
      const range = rangeFromArgs(args);
      const filters = filtersFromArgs(args);
      return textResult({
        range: { days: range.days, from: range.from, to: range.to, tz: range.tz, label: range.label },
        filters,
        breakdowns: getBreakdowns(db, range, filters),
      });
    }
    case "list_pages": {
      const range = rangeFromArgs(args);
      return textResult({ range: { days: range.days, from: range.from, to: range.to, tz: range.tz }, pages: getPagesReport(db, range, filtersFromArgs(args)) });
    }
    case "page_detail": {
      const path = stringArg(args, "path");
      if (!path) return textResult("path is required.", true);
      const range = rangeFromArgs(args);
      return textResult(getPageDetail(db, path, range, filtersFromArgs(args)));
    }
    case "list_visits": {
      const range = rangeFromArgs(args);
      const limit = Math.max(1, Math.min(500, Number(args.limit) || 50));
      const offset = Math.max(0, Number(args.offset) || 0);
      return textResult(getVisits(db, range, filtersFromArgs(args), limit, offset));
    }
    case "get_visit": {
      const id = stringArg(args, "id");
      const detail = id ? getVisitDetail(db, id) : null;
      if (!detail) return textResult(`Visit ${id || "(missing id)"} not found.`, true);
      return textResult(detail);
    }
    case "get_event": {
      const name = stringArg(args, "name");
      if (!name) return textResult("name is required.", true);
      return textResult(getEventDetail(db, name, rangeFromArgs(args), filtersFromArgs(args)));
    }
    case "run_funnel": {
      const rawSteps = Array.isArray(args.steps)
        ? args.steps.filter((step): step is string => typeof step === "string")
        : typeof args.steps === "string"
          ? [args.steps]
          : [];
      const steps = parseFunnelSteps(rawSteps);
      if (steps.length === 0) return textResult("steps must contain at least one page:/path or event:name step.", true);
      const range = rangeFromArgs(args);
      return textResult({ range: { days: range.days, from: range.from, to: range.to, tz: range.tz }, ...runFunnel(db, range, filtersFromArgs(args), steps) });
    }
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
      serverInfo: { name: "waymark", version },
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

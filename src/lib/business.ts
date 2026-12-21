import type { Db } from "./db";
import { parseProps } from "./queries";

export type FunnelStep = { key: string; label: string; people: number };
export type ProductFunnel = {
  key: string;
  name: string;
  path: string;
  steps: FunnelStep[];
  priceAnswers: string[];
};

export type BusinessLead = {
  personId: string;
  email: string;
  stage: string;
  source: string;
  lastEvent: string;
  lastSeen: number;
  visits: number;
};

export type BusinessOverview = {
  days: number;
  products: ProductFunnel[];
  newsletter: FunnelStep[];
  leads: BusinessLead[];
  totals: { identified: number; confirmed: number; priceAnswers: number };
};

type EventRow = {
  ts: number;
  kind: string;
  name: string;
  path: string;
  props: string;
  person_id: string;
  email: string;
};

const PRODUCTS = [
  {
    key: "postbox",
    name: "Postbox",
    path: "/postbox/",
    steps: [
      ["pageview", "Visited page"],
      ["waitlist-view", "Saw form"],
      ["waitlist-submit", "Clicked join"],
      ["waitlist-signup", "Signed up"],
      ["waitlist-pay", "Shared price"],
    ] as const,
  },
  {
    key: "cooking-journal",
    name: "Cooking journal",
    path: "/cooking-journal/",
    steps: [
      ["pageview", "Visited page"],
      ["waitlist-view", "Saw form"],
      ["waitlist-submit", "Clicked join"],
      ["waitlist-signup", "Signed up"],
      ["waitlist-pay", "Shared price"],
    ] as const,
  },
  {
    key: "oura",
    name: "Oura data you own",
    path: "/oura/",
    steps: [
      ["pageview", "Visited page"],
      ["waitlist-view", "Saw form"],
      ["waitlist-submit", "Clicked join"],
      ["waitlist-signup", "Signed up"],
      ["waitlist-pay", "Shared price"],
    ] as const,
  },
] as const;

const IDENTIFYING_EVENTS = new Set([
  "subscribe-sent",
  "waitlist-submit",
  "waitlist-signup",
  "mira-submit",
  "mira-sent",
  "partner-mail",
  "contact-mail",
]);

export function getBusinessOverview(db: Db, days = 30, now = Date.now()): BusinessOverview {
  const safeDays = [1, 7, 30, 90, 365].includes(days) ? days : 30;
  const since = now - safeDays * 24 * 60 * 60 * 1000;

  const rows = db.prepare(`
    SELECT e.ts AS ts, e.kind AS kind, e.name AS name, e.path AS path, e.props AS props,
           v.person_id AS person_id,
           COALESCE((SELECT value FROM identity i WHERE i.person_id = v.person_id AND i.kind = 'email' LIMIT 1), '') AS email
    FROM event e
    JOIN visitor v ON v.id = e.visitor_id
    WHERE e.ts >= ?
    ORDER BY e.ts DESC
  `).all(since) as unknown as EventRow[];

  const people = new Map<string, Set<string>>();
  const priceAnswersByProduct = new Map<string, Set<string>>();
  let priceAnswersTotal = 0;

  for (const row of rows) {
    if (row.kind !== "pageview" && !row.name) continue;
    const props = parseProps(row.props);
    const product = typeof props.product === "string" ? props.product : "";
    const key = row.kind === "pageview" ? `page:${row.path}` : `event:${row.name}:${product}`;
    if (!people.has(key)) people.set(key, new Set());
    people.get(key)!.add(row.person_id);

    if (row.name === "waitlist-pay") {
      const answer = typeof props.answer === "string" ? props.answer.trim() : "";
      priceAnswersTotal++;
      if (answer && product) {
        if (!priceAnswersByProduct.has(product)) priceAnswersByProduct.set(product, new Set());
        priceAnswersByProduct.get(product)!.add(answer);
      }
    }
  }

  const products: ProductFunnel[] = PRODUCTS.map((product) => ({
    key: product.key,
    name: product.name,
    path: product.path,
    steps: product.steps.map(([eventName, label]) => {
      const key = eventName === "pageview" ? `page:${product.path}` : `event:${eventName}:${product.key}`;
      const set = eventName === "pageview" ? pagePathPeople(rows, product.path) : people.get(key);
      return { key: `${product.key}:${eventName}`, label, people: set?.size ?? 0 };
    }),
    priceAnswers: [...(priceAnswersByProduct.get(product.key) ?? [])].slice(0, 6),
  }));

  const newsletter: FunnelStep[] = [
    {
      key: "newsletter:subscribe",
      label: "Clicked subscribe",
      people: people.get("event:subscribe:")?.size ?? 0,
    },
    {
      key: "newsletter:subscribe-sent",
      label: "Confirmation sent",
      people: people.get("event:subscribe-sent:")?.size ?? 0,
    },
  ];

  const leadMap = new Map<string, { personId: string; email: string; source: string; lastEvent: string; lastSeen: number }>();
  for (const row of rows) {
    if (!row.email) continue;
    if (!IDENTIFYING_EVENTS.has(row.name) && row.kind !== "identify") continue;
    const existing = leadMap.get(row.person_id);
    if (existing && existing.lastSeen >= row.ts) continue;
    const props = parseProps(row.props);
    const source = typeof props.product === "string" && props.product
      ? props.product
      : typeof props.from === "string" && props.from
        ? props.from
        : row.path;
    leadMap.set(row.person_id, {
      personId: row.person_id,
      email: row.email,
      source,
      lastEvent: row.name || row.kind,
      lastSeen: row.ts,
    });
  }

  const leads: BusinessLead[] = [...leadMap.values()].map((lead) => {
    const visitsRow = db
      .prepare("SELECT COUNT(DISTINCT s.id) AS visits FROM visit s JOIN visitor v ON v.id = s.visitor_id WHERE v.person_id = ?")
      .get(lead.personId) as { visits: number };
    const stageRow = db.prepare("SELECT stage FROM person WHERE id = ?").get(lead.personId) as { stage: string } | undefined;
    return { ...lead, stage: stageRow?.stage ?? "", visits: Number(visitsRow.visits) };
  }).sort((a, b) => b.lastSeen - a.lastSeen);

  return {
    days: safeDays,
    products,
    newsletter,
    leads,
    totals: {
      identified: leads.length,
      confirmed: new Set(rows.filter((row) => row.name === "waitlist-signup" || row.name === "subscribe-sent" || row.name === "mira-sent").map((row) => row.person_id)).size,
      priceAnswers: priceAnswersTotal,
    },
  };
}

function pagePathPeople(rows: EventRow[], path: string): Set<string> {
  const set = new Set<string>();
  for (const row of rows) {
    if (row.kind === "pageview" && row.path === path) set.add(row.person_id);
  }
  return set;
}

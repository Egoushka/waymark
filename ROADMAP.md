# Waymark roadmap

Waymark is the open-source site console for hrabovskyi.online. It replaces Umami and the private admin app with one self-hosted place for analytics, people, business signals, content and site checks.

Current: v0.2 adds the analytics workbench (timezone-aware ranges, filters, period comparison, heatmap, Pages, Visits, Funnels, Live, event detail, CSV export, recording status and expanded MCP read tools) and a dark/light console redesign documented in [DESIGN.md](DESIGN.md).

## What the site uses today

| Need | Today | Waymark slice |
|---|---|---|
| Analytics | Umami | **Built:** own script, `/api/track`, SQLite, Overview, Live, Pages, Visits, Funnels, Events, People, filters, comparison, heatmap, recording health, CSV export, owner exclusion |
| Forms and demand | Listmonk forms plus Umami events | **Built:** Business page and MCP tool read waitlist/newsletter/Mira events and price answers |
| Content | Markdown in `content/posts`, `content/drafts`, `content/docs` | **Built:** read-only Content inventory; edit and publish planned |
| Deploy and health | `/status.json`, sitemap, feed, robots, Pagefind | **Built:** Site page and MCP `site_health` |
| Search | Pagefind | Keep |
| Comments | Remark42 | Keep |
| Agent access | none | **Built:** read MCP plus guarded write tools at `/api/mcp`; GitHub writes go through ghgate |

## Why not reuse an existing analytics product

- **Umami**: cookieless monthly hashes duplicate returning visitors and the UI is too basic.
- **OpenPanel / PostHog / Rybbit**: good profiles and funnels, but ClickHouse/Kafka/Redis stacks are too heavy for one small box.
- **Matomo / Countly**: mature identity and funnels, but PHP/MariaDB or MongoDB plus old UI, with key features behind paid plugins or licences.

The data volume is small (tens of human visitors a week, one box). One SQLite file and a Node service cover it without cloud or ad-tech.

## Identity and privacy

- First-party only. No third-party scripts, no cloud, no raw IP addresses stored.
- No automatic analytics cookie: cookieless monthly HMAC by default; opt-in host `visitor-id` cookie is read when present.
- `wm_session`: signed owner session, dashboard host only.
- `wm_owner`: signed owner marker set at login; ingest drops events carrying it.
- Email links merge two browsers into one person only when a form calls `waymark.identify(email)`.
- Bots are dropped at ingest.
- Public privacy page must describe these cookies and identity links before the tracker replaces Umami.

## Slice order

1. **Core analytics** (built; v0.2 workbench): tracker, ingest, people, events, owner exclusion, timezone ranges, filters, comparison, heatmap, Pages, Visits, custom Funnels, Live, CSV export, recording status, expanded MCP reads and dark/light redesign.
2. **Business** (built): waitlist funnels by product, price answers, newsletter funnel, identified leads.
3. **Content inventory** (built): mounted site repo, posts/drafts/docs.
4. **Site operations** (built): live probes and deploy state.
5. **MCP** (built): read tools plus guarded writes: person notes, lead stage, local drafts and GitHub issues through ghgate. Separate write token and `confirm: true` for every write.
6. **Site integration**: send `/track.js` and `/api/track` from hrabovskyi.online, call `waymark.identify(email)` on form success, add visible Analytics entry to the footer, update privacy page, run beside Umami for a short window.
7. **Content editing**: Markdown editor with preview, validation and publish through a pull request. No direct write to the live tree.
8. **Publishing and outreach tools**: extend guarded MCP writes beyond drafts and issues; keep write tools opt-in and confirmed.
9. **Site redo**: rebuild hrabovskyi.online from the same content, with Waymark as the first-party data layer and the footer as a visible entrance.
10. **Retire Umami**: export/keep history if useful, then remove the Umami stack, reader secrets and old cockpit Umami source. History importer built (`scripts/import-umami.mjs`).

## Deploy shape

- Public app behind the owner login; optional Pocket ID in front on the lab host.
- Ingest must be same-origin through the main site, so `wm_owner` on the apex domain can exclude the owner from tracking.
- One persistent volume for `/data/waymark.db`; mount the site repo for Content, writable if `create_draft` should work.
- GitHub writes go through ghgate; no GitHub token in Waymark. Set `NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY` with the ghgate client token, `NODE_EXTRA_CA_CERTS` and `GHGATE_TOKEN`.
- No ClickHouse, Redis, Kafka or cloud dependency.

<picture>
  <source media="(max-width: 600px)" srcset=".github/readme/welcome-phone.svg">
  <img alt="A noir comic, the case of the two visitors. Two strangers walk onto a site, one on a laptop and one on an iPhone. Both sign in with the same email. Waymark joins them: 1 person, 2 devices, 2 visits." src=".github/readme/welcome.svg" width="100%">
</picture>

<p>
  <a href="https://github.com/Egoushka/waymark/actions/workflows/ci.yml"><img alt="ci" src="https://github.com/Egoushka/waymark/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Egoushka/waymark/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Egoushka/waymark?label=release"></a>
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-555"></a>
</p>

# waymark

Self-hosted web analytics that shows people, not only counts: a reader's laptop, phone and later visits become one person once they share an email.

It runs on your server and keeps everything in one SQLite file. No cloud and no third-party scripts. A dashboard shows visits, pages, funnels and people, and an MCP server lets an AI agent read the same data.

**Status:** v0.3.0, 2026-12-26. It runs one site per install, with one owner account. What comes next is in the [roadmap](ROADMAP.md).

## Quickstart

You need Node.js 24 or newer.

```sh
git clone https://github.com/Egoushka/waymark
cd waymark
npm install
cp .env.example .env
npm run hash-password -- 'your password'
```

In `.env`, put the printed line in `ADMIN_PASSWORD_HASH` and a long random text in `AUTH_SECRET`. Then:

```sh
npm run dev
```

Open <http://localhost:3000/login> and sign in with your password. Your own browser is now left out of the numbers, so test the tracking from another one.

## What it does

Most privacy-friendly analytics count visitors: the same reader on a laptop, a phone and a return visit is three rows. Waymark gives a visitor an id, joins devices when the reader shares an email in a form, and leaves out the owner's own browsers.

| Part | What | State |
|---|---|---|
| **Core analytics** | `/api/track`, `/track.js`, persistent visitor id, email identity merge, owner exclusion, sessions, Overview, People, person detail, Events | built |
| **Analytics workbench** | Timezone-aware ranges, filters, period comparison, heatmap, Pages and page detail, Visits and visit detail, custom Funnels, Live feed, Events and event detail, CSV export, recording health on Overview/Live and `/api/health` | built (v0.2) |
| **Business** | Waitlist funnels per product, price answers, newsletter funnel, identified leads, link to custom funnel | built from tracked events |
| **Content** | Read-only inventory of posts, drafts and docs from the mounted site repo | built |
| **Site operations** | Live checks for home, status feed, sitemap, feed, robots, search index; deploy state | built |
| **MCP** | JSON-RPC endpoint at `/api/mcp`: analytics read tools (`overview`, `recording_status`, `breakdowns`, `list_pages`, `page_detail`, `list_visits`, `get_visit`, `get_event`, `run_funnel`, `list_people`, `get_person`, `list_events`, `business_overview`, `list_content`, `site_health`); guarded write tools for notes, lead stage, drafts and GitHub issues via ghgate | built |
| **Write tools** | Guarded MCP writes with separate write token and `confirm: true`; read tools stay the default | built |

## Add the tracker to a site

Proxy `/api/track` and `/track.js` on the website's own origin to Waymark. Keep the tracker call first-party; third-party cookies are blocked by many browsers.

```html
<script src="/track.js" defer></script>
```

Automatic pageviews and SPA route changes are sent. Custom events use attributes or the JS API:

```html
<button data-wm-event="subscribe-sent" data-wm-from="post">Subscribe</button>
```

```js
window.waymark.track("download", { file: "/cv.pdf" });
window.waymark.identify(email); // after a form success; links the current visitor to this email
```

The tracker also records outbound/download clicks without query strings, copy, scroll depth, visible time, coarse first-page traits and script errors. It drops frames and browsers carrying `waymark-off=1` or `umami-off=1`. The legacy `data-umami-event` attributes are read alongside `data-wm-event`.

## Run with Docker

```bash
cp .env.example .env
# set AUTH_SECRET, ADMIN_PASSWORD_HASH (from `npm run hash-password`) and SITE_PUBLIC_URL; set COOKIE_DOMAIN=.yourdomain for owner exclusion on the apex site
docker compose up -d --build
```

The app listens on `127.0.0.1:3000` by default and keeps its SQLite file in the `waymark_data` volume at `/data`.

## Privacy

- First-party only. No third-party scripts, no cloud, no advertising cookies.
- Storage: one SQLite file. Raw IP addresses are not stored. Country comes from the CDN header when present. Browser and OS are parsed from the user agent and stored per device.
- **No cookie by default.** Cookieless visits use a monthly HMAC of the network address, browser and `AUTH_SECRET` (the raw address is discarded), so the visitor id changes every month.
- Opt-in identity: the host site's `visitor-id` cookie (13 months, first-party, set only when a visitor clicks “Remember me”) is read on ingest and HMAC-derived into a stable Waymark visitor id. Waymark never sets this cookie itself.
- Owner cookies (both `HttpOnly`, `SameSite=Lax`, first-party):
  - `wm_session`: signed owner session, 30 days, dashboard host only.
  - `wm_owner`: signed owner marker, 1 year, set on login (with `COOKIE_DOMAIN=.yourdomain`); the ingest endpoint drops events that carry it. A plain `waymark-off=1` (or legacy `umami-off=1`) cookie from the host site's opt-out route is also dropped.
- Identity links are created only when a visitor submits an email through a tracked form (`window.waymark.identify(email)`). The public privacy page must say this before deployment. `identify(uuid)` after setting the opt-in `visitor-id` cookie joins that browser's earlier cookieless visits to the remembered visitor.

## Import Umami history

A one-time importer copies one Umami website into Waymark. It reads Umami's PostgreSQL tables `session`, `website_event`, `event_data` and `session_data` (column names as in Umami's [Prisma schema](https://github.com/umami-software/umami/blob/master/prisma/schema.prisma)); MySQL, ClickHouse and Umami's UI export are not supported.

```sh
psql -qAtX -v website_id=<uuid> -f scripts/umami-export.sql "$UMAMI_DATABASE_URL" > umami.ndjson
# dry run: prints what would be added, writes nothing
docker exec -i waymark node scripts/import-umami.mjs - < umami.ndjson
# back up the database beside itself, then import in one transaction
docker exec -i waymark node scripts/import-umami.mjs - --apply < umami.ndjson
```

Outside Docker, run `node scripts/import-umami.mjs umami.ndjson --db data/waymark.db --site-host example.com` (Node 24 or newer). Start Waymark once first so the database exists. `--until <ISO time>` skips history from when both trackers were running, which would otherwise count twice.

| Umami | Waymark |
|---|---|
| session | one visitor; browser, OS, device, screen, language, country; `tz` session data becomes the time zone |
| `distinct_id` | an `umami_distinct_id` identity; sessions sharing it are one person, other sessions are one anonymous person each |
| `visit_id` | one visit, with referrer, UTM columns and session data as traits |
| `event_type` 1 / 2 | pageview / custom event with its event data as properties |

Not imported: other event types (performance metrics, links, pixels; counted in the report), revenue, reports and share links. Umami IDs are never matched to Waymark cookies, so a returning reader appears as a new person until identified, and owner exclusion does not apply to history.

Re-running is safe: IDs are derived from Umami's, events already stored are skipped, and people merged since the last run stay merged. The export and the `.pre-umami-*` backup hold visitor data; delete them once the import is checked.

## Configuration

| Variable | Meaning |
|---|---|
| `AUTH_SECRET` | Long random string; signs visitor, session and owner cookies |
| `ADMIN_PASSWORD_HASH` | Printed by `npm run hash-password` |
| `DATABASE_PATH` | SQLite file, default `./data/waymark.db` |
| `SITE_TIMEZONE` | IANA timezone for day buckets, "Today" ranges and report timestamps, default `UTC` |
| `SITE_ORIGIN` | Public origin of the site with the tracker, used for origin checks |
| `SITE_PUBLIC_URL` | Required. Live site checked by the Site slice, for example `https://<your-host>` |
| `SITE_REPO_PATH` | Mounted site repo for the Content inventory; writable to allow `create_draft` |
| `MCP_TOKEN` | Read-only bearer token for `/api/mcp` |
| `MCP_WRITE_TOKEN` | Read and guarded write bearer token for `/api/mcp`; keep distinct from `MCP_TOKEN` |
| `GITHUB_REPO` | `owner/name` target for `create_github_issue` |
| `GHGATE_URL`, `GHGATE_TOKEN` | Optional: proxy and client token for `create_github_issue`, from a [ghgate](https://github.com/Egoushka/ghgate) you run |
| `GHGATE_CA_URL` | Optional: where the container fetches that proxy's CA certificate at start |
| `COOKIE_DOMAIN` | Optional, e.g. `.example.com`; needed for the owner cookie to reach the tracker on the apex domain |

## Use it from an agent (MCP)

Connect an agent to `https://<your-host>/api/mcp` with `Authorization: Bearer $MCP_TOKEN` for read tools, or `Authorization: Bearer $MCP_WRITE_TOKEN` for read and write tools. A signed-in owner session can also call `/api/mcp`.

```bash
curl -s https://<your-host>/api/mcp \
  -H "Authorization: Bearer $MCP_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Read tools: `overview`, `recording_status`, `breakdowns`, `list_pages`, `page_detail`, `list_visits`, `get_visit`, `get_event`, `run_funnel`, `list_people`, `get_person`, `list_events`, `business_overview`, `list_content`, `site_health`.

Owner-only HTTP endpoints for automation and exports:

- `GET /api/health` returns ingest health and recording fields (`recording`, `lastEventAt`, `eventsToday`, `events24h`, `timezone`) without secrets.
- `GET /api/export?dataset=events|visits|pages|people&range=30` downloads CSV for the active range and filters (owner session required).

Write tools (listed and callable only with write auth, and each requires `confirm: true`):
- `add_person_note` adds an internal note to a person.
- `set_lead_stage` sets `new`, `contacted`, `qualified`, `waitlist`, `customer` or `dropped`.
- `create_draft` writes a Markdown file under `content/drafts` in `SITE_REPO_PATH`; it never publishes.
- `create_github_issue` opens an issue in `GITHUB_REPO` through ghgate.

GitHub writes go through a [ghgate](https://github.com/Egoushka/ghgate) proxy that you run, so no GitHub token is stored in Waymark or handed to the agent. Set `GHGATE_URL`, `GHGATE_CA_URL` and a `GHGATE_TOKEN` allowed to write the target repo; without them `create_github_issue` does not work. [.env.example](.env.example) shows the variables for running outside the container.

## Development

```bash
npm test         # unit tests
npm run typecheck
npm run build
npm run doctor   # check env and mounted paths
```

## What it does not do

- It does not recognise a person across devices on its own: the join needs the same email on both.
- Without the opt-in cookie a visitor's id changes every month, so a longer history starts anew.
- It has one owner login; there are no teams or roles.
- It does not import from any tool other than Umami on PostgreSQL.

## Help and feedback

Something broke or is unclear: [open an issue](https://github.com/Egoushka/waymark/issues). Changes are in the [changelog](CHANGELOG.md); the interface rules are in [DESIGN.md](DESIGN.md).

## Licence

MIT.

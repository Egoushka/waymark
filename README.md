# Waymark

Self-hosted, open-source **site console**: first-party analytics, visitor identity, site operations, content and business in one place.

No cloud, no ad-tech. Your analytics live in one SQLite file on your server. Your website's code stays public; your data stays yours.

## Status

Early build. v0.1 is the analytics core: first-party tracker, ingest, persistent visitor identity, owner exclusion, Overview, People, Events, plus Business, Content, Site and MCP slices. See [ROADMAP.md](ROADMAP.md) for the site audit and next slices.

## Why

Most privacy-friendly analytics tools count visitors but do not help you understand a person: the same human on a laptop, a phone and a return visit becomes three rows. The owner's own devices add more noise. Waymark keeps a persistent first-party visitor id, links email when a visitor chooses to share it, and excludes the owner's browsers from ingestion. The UI is a real console, not a basic counter.

## Slices

| Slice | What | State |
|---|---|---|
| **Core analytics** | `/api/track`, `/track.js`, persistent visitor id, email identity merge, owner exclusion, sessions, Overview, People, person detail, Events | built |
| **Business** | Waitlist funnels per product, price answers, newsletter funnel, identified leads | built from tracked events |
| **Content** | Read-only inventory of posts, drafts and docs from the mounted site repo | built |
| **Site operations** | Live checks for home, status feed, sitemap, feed, robots, search index; deploy state | built |
| **MCP** | Read-only JSON-RPC endpoint at `/api/mcp`: overview, people, person, events, business, content, site health | built |
| **Content editing** | Markdown editor, preview, drafting, validation, publish through a PR | planned |
| **Site redo** | Rebuild hrabovskyi.online from the same content and first-party data | planned |
| **Write tools** | Guarded MCP actions for replies, publishing and outreach with human approval | planned |

## Privacy

- First-party only. No third-party scripts, no cloud.
- Storage: one SQLite file. Raw IP addresses are not stored. Country comes from the CDN header when present. Browser and OS are parsed from the user agent and stored per device.
- Cookies (all first-party, `HttpOnly`, `SameSite=Lax`):
  - `wm_vid`: random visitor id, 13 months. Links visits and devices to one person when the visitor identifies by email.
  - `wm_session`: signed owner session, 30 days, dashboard host only.
  - `wm_owner`: signed owner marker, 1 year. Set on login; the ingest endpoint drops events that carry it.
- Identity links are created only when a visitor submits an email through a tracked form. The public privacy page must say this before deployment.

## Run locally

```bash
npm install
cp .env.example .env
npm run hash-password -- correct-horse-battery-staple
# put the printed scrypt value in ADMIN_PASSWORD_HASH and a random value in AUTH_SECRET
npm run dev
```

Open http://localhost:3000/login. Sign in with the password. The owner cookie is set, so demo visits are excluded. Use a different browser or clear the owner cookie to test tracking.

## Run with Docker

```bash
cp .env.example .env
# set AUTH_SECRET and ADMIN_PASSWORD_HASH; set COOKIE_DOMAIN=.yourdomain for owner exclusion on the apex site
docker compose up -d --build
```

The app listens on `127.0.0.1:3000` by default and keeps its SQLite file in the `waymark_data` volume at `/data`.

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
window.waymark.identify(email);
```

## Configuration

| Variable | Meaning |
|---|---|
| `AUTH_SECRET` | Long random string; signs visitor, session and owner cookies |
| `ADMIN_PASSWORD_HASH` | Printed by `npm run hash-password` |
| `DATABASE_PATH` | SQLite file, default `./data/waymark.db` |
| `SITE_ORIGIN` | Public origin of the site with the tracker, used for origin checks |
| `SITE_PUBLIC_URL` | Live site checked by the Site slice, default `https://hrabovskyi.online` |
| `SITE_REPO_PATH` | Mounted site repo for the read-only Content inventory |
| `MCP_TOKEN` | Bearer token for `/api/mcp`; empty allows only the signed-in owner |
| `COOKIE_DOMAIN` | Optional, e.g. `.example.com`; needed for the owner cookie to reach the tracker on the apex domain |

## MCP

Connect an agent to `https://analytics.hrabovskyi.online/api/mcp` with `Authorization: Bearer $MCP_TOKEN`. It speaks JSON-RPC 2.0 and is read-only in v0.1.

```bash
curl -s https://analytics.hrabovskyi.online/api/mcp \
  -H "Authorization: Bearer $MCP_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Tools: `overview`, `list_people`, `get_person`, `list_events`, `business_overview`, `list_content`, `site_health`.

## Development

```bash
npm test         # unit tests
npm run typecheck
npm run build
npm run doctor   # check env and mounted paths
```

## License

MIT.

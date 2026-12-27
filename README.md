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

It runs on your server and keeps everything in one SQLite file. No cloud and no third-party scripts. A dashboard shows visits, pages, funnels and people, and an MCP server (Model Context Protocol, the way AI assistants call tools) lets your assistant read the same data.

**Status:** v0.3.0, 2026-12-26. It runs one site per install, with one owner account.

## Follow one reader from first link to signup

- **See which link earned a signup, even when the reader signed up on another device.** A reader opens your post from Hacker News on a laptop, then joins your waitlist on a phone. When both browsers send the same email, the person page shows the Hacker News visit and the phone signup in one history. [The worked example](#worked-example-one-reader-a-laptop-and-a-phone) does exactly this.
- **Run a funnel that survives the device switch.** A funnel is an ordered list of steps, such as `page:/pricing/` then `event:waitlist-signup`. Waymark counts people, so one step on the laptop and the next on the phone is still one completion. Build it on the Funnels page or ask for it with the `run_funnel` tool.
- **Ask your assistant who signed up and where they came from.** `/api/mcp` gives an MCP client 15 read tools over people, visits, pages, events, funnels and site health.
- **Let the assistant follow up, on a short leash.** With a second token it can set a lead stage, add a note, write a Markdown draft into your site repository, or open a GitHub issue through a [ghgate](https://github.com/Egoushka/ghgate) proxy that you run. Each write needs `confirm: true`, the read token is refused, and a draft is never published.
- **Bring your Umami history along.** The [importer](docs/import-umami.md) is a dry run until you pass `--apply`, and running it again skips what is already there.
- **Count visitors with no analytics cookie, and keep yourself out of the numbers.** Signing in to the dashboard marks your browser, and its visits to your site are dropped.

## Worked example: one reader, a laptop and a phone

Do the [Quickstart](#quickstart) first. Then add two tokens to `.env` (use long random text on a real install) and restart `npm run dev`:

```text
MCP_TOKEN=local-read-token
MCP_WRITE_TOKEN=local-write-token
```

In a second terminal, from the `waymark` folder, send the visits of one invented reader. [The script](examples/two-devices.sh) posts to the same `/api/track` endpoint the tracker uses, first as a laptop and then as an iPhone:

```text
$ sh examples/two-devices.sh
sent {"t":"pageview","p":"/blog/why-sqlite/","r":"https://news.ycombinator.com/"}
sent {"t":"pageview","p":"/pricing/"}
sent {"t":"identify","email":"reader@example.com"}
sent {"t":"pageview","p":"/pricing/"}
sent {"t":"event","n":"waitlist-signup","p":"/pricing/"}
sent {"t":"identify","email":"Reader@Example.com"}
```

Now ask the questions your assistant would ask. This shell function calls one MCP tool:

```text
MCP_TOKEN=local-read-token   # the value you put in .env
ask() {
  curl -s http://localhost:3000/api/mcp -H "Authorization: Bearer $MCP_TOKEN" -H 'Content-Type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$1\",\"arguments\":$2}}"
  echo
}
```

Each reply is JSON-RPC, with the answer as text in `result.content[0].text`. The answers below are that text, trimmed.

**Who is this?** `ask list_people '{}'` returns one person, not two visitors:

```json
[{"id": "64ac1c4f-84a4-4f9e-a5e2-738942e00282", "email": "reader@example.com",
  "devices": 2, "visits": 2, "pageviews": 3, "events": 1}]
```

**Where did they come from?** `ask get_person '{"id":"<the id above>"}'` shows both browsers and both visits. The phone signup traces back to Hacker News on the laptop:

```json
{"visitors": [{"browser": "Safari", "os": "iOS", "device": "mobile"},
              {"browser": "Chrome", "os": "macOS", "device": "desktop"}],
 "visits": [{"entryPath": "/pricing/", "referrerDomain": "", "pageviews": 1, "events": 1},
            {"entryPath": "/blog/why-sqlite/", "referrerDomain": "news.ycombinator.com", "pageviews": 2, "events": 0}]}
```

**Did the post lead to a signup?** The first two steps happened on the laptop and the last one on the phone:

```text
ask run_funnel '{"steps":["page:/blog/why-sqlite/","page:/pricing/","event:waitlist-signup"]}'
```

```json
{"steps": [{"value": "/blog/why-sqlite/", "count": 1},
           {"value": "/pricing/", "count": 1},
           {"value": "waitlist-signup", "count": 1}],
 "overall": 100,
 "people": [{"email": "reader@example.com"}]}
```

**Can the assistant change anything?** Not with this token. `ask set_lead_stage '{"personId":"<the id above>","stage":"contacted","confirm":true}'` answers:

```text
Write access denied: use MCP_WRITE_TOKEN or an owner session.
```

After `MCP_TOKEN=local-write-token` in that shell, the same call succeeds, and without `confirm: true` it answers `Confirmation required: pass confirm: true to apply this write.`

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

Open <http://localhost:3000/login> and sign in with your password. Your own browser is now left out of the numbers, so test the tracking from another one. `.env.example` points `SITE_PUBLIC_URL` at localhost; set it to your site's address when you have one.

## What it does

The tracker gives each browser a visitor id. A form on your site hands Waymark the reader's email, and every browser that sent that email belongs to one person.

| Part | What |
|---|---|
| **Analytics** | Overview, Live, Pages, Visits, Events, People and custom Funnels, with date ranges in your time zone, filters, period comparison, a heatmap and CSV export |
| **Business** | Waitlist, price-answer, newsletter and identified-lead views built from tracked events |
| **Content** | A read-only list of the posts, drafts and docs in your site repository |
| **Site checks** | Home page, status feed, sitemap, RSS feed, robots and search index of your live site |
| **MCP** | 15 read tools, plus four write tools behind their own token |

### Add the tracker to a site

Proxy `/api/track` and `/track.js` on the website's own origin to Waymark. Keep the tracker call first-party; many browsers block third-party cookies.

```html
<script src="/track.js" defer></script>
```

It sends pageviews, including route changes in single-page apps. Custom events use attributes or the JavaScript API:

```html
<button data-wm-event="subscribe-sent" data-wm-from="post">Subscribe</button>
```

```js
window.waymark.track("download", { file: "/cv.pdf" });
window.waymark.identify(email); // after a form success; links the current visitor to this email
```

The tracker also records outbound and download clicks without query strings, copy, scroll depth, visible time, coarse first-page traits and script errors. It reads `data-umami-event` attributes alongside `data-wm-event`.

### Run with Docker

```bash
cp .env.example .env
# set AUTH_SECRET, ADMIN_PASSWORD_HASH (from `npm run hash-password`) and SITE_PUBLIC_URL; set COOKIE_DOMAIN=.yourdomain for owner exclusion on the apex site
docker compose up -d --build
```

The app listens on `127.0.0.1:3000` by default and keeps its SQLite file in the `waymark_data` volume at `/data`.

### Connect an assistant

Point your MCP client at `https://<your-host>/api/mcp` with `Authorization: Bearer $MCP_TOKEN` to read, or `Authorization: Bearer $MCP_WRITE_TOKEN` to read and write. A signed-in owner session can call it too.

Read tools: `overview`, `recording_status`, `breakdowns`, `list_pages`, `page_detail`, `list_visits`, `get_visit`, `get_event`, `run_funnel`, `list_people`, `get_person`, `list_events`, `business_overview`, `list_content`, `site_health`.

Write tools, listed only with write access:

- `add_person_note` adds an internal note to a person.
- `set_lead_stage` sets `new`, `contacted`, `qualified`, `waitlist`, `customer` or `dropped`.
- `create_draft` writes a Markdown file under `content/drafts` in `SITE_REPO_PATH`.
- `create_github_issue` opens an issue in `GITHUB_REPO` through ghgate, so no GitHub token is stored in Waymark or handed to the assistant. It needs a ghgate client token; see the [configuration reference](docs/configuration.md).

### Privacy

- First-party only: no third-party scripts, no cloud, no advertising cookies.
- No analytics cookie by default. A visitor id is a keyed hash of network address, browser and `AUTH_SECRET` that changes every month; raw IP addresses are not stored.
- Emails are stored when a visitor submits one through a form you wired to `identify`. Say so on your privacy page.

The [privacy notes](docs/privacy.md) list each cookie and what it holds. Every variable is in the [configuration reference](docs/configuration.md).

### Develop

```bash
npm test         # unit tests
npm run typecheck
npm run build
npm run doctor   # checks your shell's variables; for .env: node --env-file=.env scripts/doctor.mjs
```

## What it does not do

- It does not recognise a person across devices on its own: the join needs the same email on both.
- Without the opt-in cookie a visitor's id changes every month, so visits from different months are joined only through an email.
- It has one owner login and one site per install; there are no teams or roles.
- The three product funnels on the Business page are written into [the code](src/lib/business.ts) for the author's pages. For your own pages use a custom funnel.
- The site checks look for fixed paths: `/status.json`, `/sitemap.xml`, `/feed.xml`, `/robots.txt` and `/pagefind/pagefind.js`. A path your site lacks shows as failing.
- It imports from Umami on PostgreSQL and from no other tool.

## Where it is going

| Item | State |
|---|---|
| [Umami history import](docs/import-umami.md) | Works today |
| A Markdown editor with preview and validation that publishes through a pull request ([roadmap, slice 7](ROADMAP.md#slice-order)) | Planned |
| More guarded MCP write tools for publishing and outreach ([roadmap, slice 8](ROADMAP.md#slice-order)) | Planned |

## Help and feedback

Something broke or is unclear: [open an issue](https://github.com/Egoushka/waymark/issues). Changes are in the [changelog](CHANGELOG.md); the interface rules are in [DESIGN.md](DESIGN.md).

## Licence

MIT.

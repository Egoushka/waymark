# Configuration

Waymark reads these environment variables; [.env.example](../.env.example) lists them.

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

In Docker, `GHGATE_URL` and `GHGATE_TOKEN` are enough: the container builds `HTTPS_PROXY` from them. Outside Docker set `HTTPS_PROXY`, `NODE_USE_ENV_PROXY=1` and `GHGATE_TOKEN`.

## Owner endpoints

Owner-only HTTP endpoints for automation and exports:

- `GET /api/health` returns ingest health and recording fields (`recording`, `lastEventAt`, `eventsToday`, `events24h`, `timezone`) without secrets.
- `GET /api/export?dataset=events|visits|pages|people&range=30` downloads CSV for the active range and filters (owner session required).

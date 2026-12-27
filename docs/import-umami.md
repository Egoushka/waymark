# Import Umami history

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

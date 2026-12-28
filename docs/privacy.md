# Privacy

- First-party only. No third-party scripts, no cloud, no advertising cookies.
- Storage: one SQLite file. Raw IP addresses are not stored. Country comes from the CDN header when present. Browser and OS are parsed from the user agent and stored per device.
- **No cookie by default.** Cookieless visits use a monthly HMAC of the network address, browser and `AUTH_SECRET` (the raw address is discarded), so the visitor id changes every month.
- Opt-in identity: the host site's `visitor-id` cookie (13 months, first-party, set only when a visitor clicks “Remember me”) is read on ingest and HMAC-derived into a stable Waymark visitor id. Waymark never sets this cookie itself.
- Owner cookies (both `HttpOnly`, `SameSite=Lax`, first-party):
  - `wm_session`: signed owner session, 30 days, dashboard host only.
  - `wm_owner`: signed owner marker, 1 year, set on login (with `COOKIE_DOMAIN=.yourdomain`); the ingest endpoint drops events that carry it. A plain `waymark-off=1` (or legacy `umami-off=1`) cookie from the host site's opt-out route is also dropped.
- Discarded hits (your own, bots, opted out) are kept only as a count per UTC day and reason, with no visitor, IP address, user agent or path.
- Identity links are created only when a visitor submits an email through a tracked form (`window.waymark.identify(email)`). The public privacy page must say this before deployment. `identify(uuid)` after setting the opt-in `visitor-id` cookie joins that browser's earlier cookieless visits to the remembered visitor.

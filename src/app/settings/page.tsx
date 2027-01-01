import { CopySnippet } from "@/components/copy-snippet";
import { Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { adminPasswordHash, cookieDomain, databasePath, githubRepo, mcpToken, mcpWriteToken, siteOrigin, siteRepoPath } from "@/lib/env";
import { requireOwner } from "@/lib/session";
import { version } from "@/lib/version";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireOwner();

  return (
    <Shell current="/settings" title="Settings" subtitle="What this instance stores, its privacy rules, and how to connect a site or agent.">
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <Panel title="Install on your site" meta="first-party script" bodyClassName="p-4 sm:p-5">
          <p className="text-[13px] leading-6 text-muted-foreground">
            Proxy <code className="text-xs text-foreground">/track.js</code> and{" "}
            <code className="text-xs text-foreground">/api/track</code> on your website&apos;s own origin to this app. Keep the
            tracker first-party; third-party cookies are blocked by many browsers.
          </p>
          <div className="mt-4">
            <CopySnippet value={`<script src="/track.js" defer></script>`} />
          </div>
          <h3 className="mt-6 text-[13px] font-semibold text-foreground">Track an action</h3>
          <div className="mt-2">
            <CopySnippet value={`<button data-wm-event="subscribe-sent" data-wm-from="post">Subscribe</button>`} />
          </div>
          <div className="mt-2">
            <CopySnippet value={`window.waymark.track("download", { file: "/cv.pdf" })`} />
          </div>
          <h3 className="mt-6 text-[13px] font-semibold text-foreground">Link an email</h3>
          <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
            Call identify after an email form is submitted to merge that person&apos;s devices.
          </p>
          <div className="mt-2">
            <CopySnippet value={`window.waymark.identify("reader@example.com")`} />
          </div>
        </Panel>

        <Panel title="This instance" bodyClassName="p-4 sm:p-5">
          <dl className="space-y-3 text-[13px]">
            <Field label="Site origin" value={siteOrigin()} />
            <Field label="Database" value={databasePath()} />
            <Field label="Cookie domain" value={cookieDomain() || "host only"} />
            <Field label="Admin password" value={adminPasswordHash() ? "configured" : "missing"} />
            <Field label="Site repo" value={siteRepoPath() || "not mounted"} />
            <Field label="Timezone" value={process.env.SITE_TIMEZONE?.trim() || "UTC"} />
            <Field label="MCP read token" value={mcpToken() ? "configured" : "owner session only"} />
            <Field label="MCP write token" value={mcpWriteToken() ? "configured" : "writes need owner session"} />
            <Field label="GitHub writes" value={githubRepo() && process.env.GHGATE_TOKEN?.trim() ? `${githubRepo()} via ghgate` : "not configured"} />
            <Field label="Version" value={version} />
          </dl>
        </Panel>
      </div>

      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        <Panel title="MCP" bodyClassName="p-4 sm:p-5">
          <p className="text-[13px] leading-6 text-muted-foreground">
            Point an agent at <code className="text-xs text-foreground">/api/mcp</code> with{" "}
            <code className="text-xs text-foreground">Authorization: Bearer $MCP_TOKEN</code> for read tools, or{" "}
            <code className="text-xs text-foreground">Bearer $MCP_WRITE_TOKEN</code> for read and guarded write tools.
          </p>
          <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
            Read tools: <span className="text-xs text-foreground">overview</span>,{" "}
            <span className="text-xs text-foreground">recording_status</span>,{" "}
            <span className="text-xs text-foreground">breakdowns</span>,{" "}
            <span className="text-xs text-foreground">list_pages</span>,{" "}
            <span className="text-xs text-foreground">page_detail</span>,{" "}
            <span className="text-xs text-foreground">list_visits</span>,{" "}
            <span className="text-xs text-foreground">get_visit</span>,{" "}
            <span className="text-xs text-foreground">get_event</span>,{" "}
            <span className="text-xs text-foreground">run_funnel</span>,{" "}
            <span className="text-xs text-foreground">list_people</span>,{" "}
            <span className="text-xs text-foreground">get_person</span>,{" "}
            <span className="text-xs text-foreground">business_overview</span>,{" "}
            <span className="text-xs text-foreground">site_health</span>,{" "}
            <span className="text-xs text-foreground">list_events</span>.
          </p>
          <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
            Write tools: <span className="text-xs text-foreground">add_person_note</span>,{" "}
            <span className="text-xs text-foreground">set_lead_stage</span>,{" "}
            <span className="text-xs text-foreground">create_draft</span> (local draft only, never publishes) and{" "}
            <span className="text-xs text-foreground">create_github_issue</span> through ghgate. Every write requires{" "}
            <span className="text-xs text-foreground">confirm: true</span>.
          </p>
        </Panel>

        <div className="grid content-start gap-4">
          <Panel title="Owner exclusion" bodyClassName="p-4 sm:p-5">
            <p className="text-[13px] leading-6 text-muted-foreground">
              Signing in sets an HttpOnly <code className="text-xs text-foreground">wm_owner</code> cookie on the cookie domain. The
              ingest endpoint drops any request carrying it, plus trackers with{" "}
              <code className="text-xs text-foreground">waymark-off=1</code>. Set{" "}
              <code className="text-xs text-foreground">COOKIE_DOMAIN=.yourdomain</code> so the cookie reaches the tracker on the
              main site. Your own visits will not appear in reports; that is why a quiet day can show zero events even while recording works.
            </p>
          </Panel>
          <Panel title="Privacy" bodyClassName="p-4 sm:p-5">
            <p className="text-[13px] leading-6 text-muted-foreground">
              No raw IP addresses are stored. Cookies are first-party and HttpOnly. Update your public privacy page to say which cookies and
              identity links this instance uses.
            </p>
          </Panel>
        </div>
      </div>

      <Panel className="mt-4" title="Exports" bodyClassName="p-4 sm:p-5">
        <p className="text-[13px] leading-6 text-muted-foreground">
          CSV downloads are owner-only and respect the active date range, filters and timezone:{" "}
          <code className="text-xs text-foreground">/api/export?dataset=events|visits|pages|people&amp;range=30</code>.{" "}
          <span className="text-xs text-foreground">/api/health</span> returns non-secret ingest status: whether the database saw
          an event in the last 24h, last event time, counts today and in 24h.
        </p>
      </Panel>
    </Shell>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mt-0.5 break-all text-[13px] text-foreground">{value}</dd>
    </div>
  );
}

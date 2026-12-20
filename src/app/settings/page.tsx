import { CopySnippet } from "@/components/copy-snippet";
import { Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { adminPasswordHash, cookieDomain, databasePath, githubRepo, mcpToken, mcpWriteToken, siteOrigin, siteRepoPath } from "@/lib/env";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireOwner();

  return (
    <Shell current="/settings" title="Settings" subtitle="What this instance stores, and how to connect a site.">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <Panel title="Install on your site" meta="first-party script">
          <p className="text-sm leading-6 text-muted-foreground">
            Proxy <code className="font-mono text-xs text-foreground">/track.js</code> and{" "}
            <code className="font-mono text-xs text-foreground">/api/track</code> on your website's own origin to this app. Keep the tracker
            first-party; third-party cookies are blocked by many browsers.
          </p>
          <div className="mt-4">
            <CopySnippet value={`<script src="/track.js" defer></script>`} />
          </div>
          <h3 className="mt-6 text-sm font-medium text-foreground">Track an action</h3>
          <div className="mt-2">
            <CopySnippet value={`<button data-wm-event="subscribe-sent" data-wm-from="post">Subscribe</button>`} />
          </div>
          <div className="mt-2">
            <CopySnippet value={`window.waymark.track("download", { file: "/cv.pdf" })`} />
          </div>
          <h3 className="mt-6 text-sm font-medium text-foreground">Link an email</h3>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">Call identify after an email form is submitted to merge that person's devices.</p>
          <div className="mt-2">
            <CopySnippet value={`window.waymark.identify("reader@example.com")`} />
          </div>
        </Panel>

        <div className="grid gap-5">
          <Panel title="This instance">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Site origin</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-foreground">{siteOrigin()}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Database</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-foreground">{databasePath()}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Cookie domain</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-foreground">{cookieDomain() || "host only"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Admin password</dt>
                <dd className="mt-0.5 font-mono text-xs text-foreground">{adminPasswordHash() ? "configured" : "missing"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Site repo</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-foreground">{siteRepoPath() || "not mounted"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">MCP read token</dt>
                <dd className="mt-0.5 font-mono text-xs text-foreground">{mcpToken() ? "configured" : "owner session only"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">MCP write token</dt>
                <dd className="mt-0.5 font-mono text-xs text-foreground">{mcpWriteToken() ? "configured" : "writes need owner session"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">GitHub writes</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-foreground">
                  {githubRepo() && process.env.GHGATE_TOKEN?.trim() ? `${githubRepo()} via ghgate` : "not configured"}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel title="MCP">
            <p className="text-sm leading-6 text-muted-foreground">
              Point an agent at <code className="font-mono text-xs text-foreground">/api/mcp</code> with{" "}
              <code className="font-mono text-xs text-foreground">Authorization: Bearer $MCP_TOKEN</code> for read tools, or{" "}
              <code className="font-mono text-xs text-foreground">$MCP_WRITE_TOKEN</code> for read and guarded write tools. Write tools are{" "}
              <code className="font-mono text-xs text-foreground">add_person_note</code>,{" "}
              <code className="font-mono text-xs text-foreground">set_lead_stage</code>,{" "}
              <code className="font-mono text-xs text-foreground">create_draft</code> (local draft only, never publishes) and{" "}
              <code className="font-mono text-xs text-foreground">create_github_issue</code> through ghgate. Every write requires{" "}
              <code className="font-mono text-xs text-foreground">confirm: true</code>.
            </p>
          </Panel>

          <Panel title="Owner exclusion">
            <p className="text-sm leading-6 text-muted-foreground">
              Signing in sets an HttpOnly <code className="font-mono text-xs text-foreground">wm_owner</code> cookie on the cookie domain. The
              ingest endpoint drops any request carrying it. Set <code className="font-mono text-xs text-foreground">COOKIE_DOMAIN=.yourdomain</code>{" "}
              so the cookie reaches the tracker on the main site.
            </p>
          </Panel>

          <Panel title="Privacy">
            <p className="text-sm leading-6 text-muted-foreground">
              No raw IP addresses are stored. Cookies are first-party and HttpOnly. Update your public privacy page to say which cookies and
              identity links this instance uses.
            </p>
          </Panel>
        </div>
      </div>
    </Shell>
  );
}

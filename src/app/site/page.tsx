import { Chip, Panel, Stat } from "@/components/panel";
import { Shell } from "@/components/shell";
import { formatDateTime, formatRelative } from "@/lib/format";
import { checkSiteHealth, readContentInventory, type SiteHealth } from "@/lib/site";
import { sitePublicUrl, siteRepoPath } from "@/lib/env";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Site" };

export default async function SitePage() {
  await requireOwner();
  const [health, inventory]: [SiteHealth, ReturnType<typeof readContentInventory>] = await Promise.all([
    checkSiteHealth(sitePublicUrl()),
    Promise.resolve(readContentInventory(siteRepoPath())),
  ]);
  const passed = health.probes.filter((probe) => probe.ok).length;

  return (
    <Shell
      current="/site"
      title="Site"
      subtitle={`Live checks for ${health.url} and the content inventory on disk.`}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Checks passing" value={`${passed}/${health.probes.length}`} hint={`checked ${formatRelative(health.checkedAt)}`} />
        <Stat label="Sitemap URLs" value={health.sitemapUrls === undefined ? "—" : String(health.sitemapUrls)} hint="from /sitemap.xml" />
        <Stat label="Posts" value={inventory.available ? String(inventory.counts.post) : "—"} hint={inventory.available ? "content/posts" : "site repo not mounted"} />
        <Stat label="Drafts" value={inventory.available ? String(inventory.counts.draft) : "—"} hint={inventory.available ? "content/drafts" : "site repo not mounted"} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <Panel title="Live checks" meta={formatDateTime(health.checkedAt)} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="wm-table w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-5 py-2.5 font-medium">Check</th>
                  <th className="px-5 py-2.5 font-medium">Path</th>
                  <th className="px-5 py-2.5 text-right font-medium">Status</th>
                  <th className="px-5 py-2.5 text-right font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {health.probes.map((probe) => (
                  <tr key={probe.path}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2">
                        <span className={`size-1.5 rounded-full ${probe.ok ? "bg-success" : "bg-caution"}`} />
                        {probe.label}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{probe.path}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">{probe.status || probe.error || "—"}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">{probe.ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid gap-5">
          <Panel title="Deploy state" meta="from /status.json">
            {health.status.found ? (
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Generated</dt>
                  <dd className="font-mono text-xs text-foreground">{health.status.generated ? formatDateTime(Date.parse(health.status.generated)) : "—"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Freshness</dt>
                  <dd>{health.status.stale ? <Chip tone="neutral">stale</Chip> : <Chip tone="brand">fresh</Chip>}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Uptime</dt>
                  <dd className="font-mono text-xs text-foreground">{health.status.uptimeDays !== undefined ? `${health.status.uptimeDays}d` : "—"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Containers</dt>
                  <dd className="font-mono text-xs text-foreground">
                    {health.status.containers ?? "—"}
                    {health.status.unhealthy ? <span className="text-caution"> · {health.status.unhealthy} unhealthy</span> : null}
                  </dd>
                </div>
                {health.deploy ? (
                  <div className="border-t border-border pt-3">
                    <dt className="text-xs text-muted-foreground">Latest feed item</dt>
                    <dd className="mt-1">
                      <p className="text-xs text-foreground">{health.deploy.message}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {health.deploy.sha} · {health.deploy.at ? formatRelative(Date.parse(health.deploy.at)) : "—"}
                      </p>
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">No valid /status.json. The site may still be up; only the live feed is missing or stale.</p>
            )}
          </Panel>

          <Panel title="Site repo">
            <p className="text-sm leading-6 text-muted-foreground">
              {inventory.available
                ? `${inventory.root} is mounted. Content shows ${inventory.counts.post} posts, ${inventory.counts.draft} drafts and ${inventory.counts.doc} docs.`
                : "Not mounted. Set SITE_REPO_PATH to read the content inventory."}
            </p>
          </Panel>
        </div>
      </div>
    </Shell>
  );
}

import { Chip, MetricRail, Panel } from "@/components/panel";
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
      <MetricRail
        cols={4}
        items={[
          { label: "Checks passing", value: `${passed}/${health.probes.length}`, hint: `checked ${formatRelative(health.checkedAt)}` },
          { label: "Sitemap URLs", value: health.sitemapUrls === undefined ? "—" : String(health.sitemapUrls), hint: "from /sitemap.xml" },
          { label: "Posts", value: inventory.available ? String(inventory.counts.post) : "—", hint: inventory.available ? "content/posts" : "site repo not mounted" },
          { label: "Drafts", value: inventory.available ? String(inventory.counts.draft) : "—", hint: inventory.available ? "content/drafts" : "site repo not mounted" },
        ]}
      />

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
        <Panel title="Live checks" meta={formatDateTime(health.checkedAt)} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="wm-table w-full min-w-[520px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-4 py-3">Check</th>
                  <th className="px-4 py-3">Path</th>
                  <th className="px-4 py-3 text-right">Status</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {health.probes.map((probe) => (
                  <tr key={probe.path}>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className={`size-1.5 rounded-full ${probe.ok ? "bg-positive" : "bg-warning"}`} />
                        {probe.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{probe.path}</td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">{probe.status || probe.error || "—"}</td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">{probe.ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid content-start gap-4">
          <Panel title="Deploy state" meta="from /status.json">
            {health.status.found ? (
              <dl className="space-y-3 text-[13px]">
                <Row label="Generated">
                  <span className="text-xs">{health.status.generated ? formatDateTime(Date.parse(health.status.generated)) : "—"}</span>
                </Row>
                <Row label="Freshness">
                  {health.status.stale ? <Chip tone="warning">stale</Chip> : <Chip tone="positive">fresh</Chip>}
                </Row>
                <Row label="Uptime">
                  <span className="text-xs">{health.status.uptimeDays !== undefined ? `${health.status.uptimeDays}d` : "—"}</span>
                </Row>
                <Row label="Containers">
                  <span className="text-xs">
                    {health.status.containers ?? "—"}
                    {health.status.unhealthy ? <span className="text-negative">, {health.status.unhealthy} unhealthy</span> : null}
                  </span>
                </Row>
                {health.deploy ? (
                  <div className="border-t border-border pt-3">
                    <dt className="text-xs text-faint">Latest feed item</dt>
                    <dd className="mt-1">
                      <p className="text-xs text-foreground">{health.deploy.message}</p>
                      <p className="mt-0.5 text-xs text-faint">
                        {health.deploy.sha}, {health.deploy.at ? formatRelative(Date.parse(health.deploy.at)) : "—"}
                      </p>
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-[13px] leading-6 text-muted-foreground">
                No valid <span className="text-xs text-foreground">/status.json</span>. The site may still be up; only the live feed
                is missing or stale.
              </p>
            )}
          </Panel>

          <Panel title="Site repo">
            <p className="text-[13px] leading-6 text-muted-foreground">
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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

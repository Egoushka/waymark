import Link from "next/link";
import { TrafficChart } from "@/components/chart";
import { Icon } from "@/components/icon";
import { Chip, Panel, Stat } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import { formatNumber, formatRelative, identityLabel } from "@/lib/format";
import { getDb } from "@/lib/db";
import { getOverview, parseProps } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

function describeEvent(kind: string, name: string, props: string): string {
  if (kind === "pageview") return "viewed";
  const values = Object.entries(parseProps(props)).filter(([, value]) => value !== "" && value !== null);
  const detail = values.map(([key, value]) => `${key}=${String(value)}`).slice(0, 3).join(" · ");
  return detail ? `${name} · ${detail}` : name;
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireOwner();
  const { range } = await searchParams;
  const days = [7, 30, 90].includes(Number(range)) ? Number(range) : 30;
  const data = getOverview(getDb(), days);

  return (
    <Shell
      current="/"
      title="Overview"
      subtitle={`Last ${days} days of first-party activity. Owner devices are already excluded.`}
      actions={<RangeTabs days={days} />}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="People" value={formatNumber(data.totals.people)} hint="distinct people, not devices" icon={<Icon name="people" />} />
        <Stat label="Visits" value={formatNumber(data.totals.visits)} hint="30-minute sessions" icon={<Icon name="cursor" />} />
        <Stat label="Pageviews" value={formatNumber(data.totals.pageviews)} hint="pages opened" icon={<Icon name="eye" />} />
        <Stat label="Actions" value={formatNumber(data.totals.events)} hint="tracked events" icon={<Icon name="spark" />} />
        <Stat label="Bounce rate" value={`${data.totals.bounceRate}%`} hint="one pageview, no actions" icon={<Icon name="clock" />} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.85fr)]">
        <Panel title="Traffic" meta={`${data.live} live now`}>
          <div className="overflow-x-auto">
            <TrafficChart series={data.series} />
          </div>
        </Panel>

        <div className="grid gap-5">
          <Panel title="Top pages" meta="pageviews">
            {data.topPages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pageviews yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.topPages.map((row) => {
                  const share = data.topPages[0]?.views ? Math.round((row.views / data.topPages[0].views) * 100) : 0;
                  return (
                    <li key={row.path} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate font-mono text-xs text-foreground">{row.path}</span>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatNumber(row.views)}</span>
                      </div>
                      <div className="mt-2 h-1 rounded-full bg-muted">
                        <div className="wm-bar h-1 rounded-full bg-brand" style={{ ["--w" as string]: `${share}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Sources" meta="visits">
            {data.topSources.length === 0 ? (
              <p className="text-sm text-muted-foreground">No visits yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {data.topSources.map((row) => (
                  <li key={row.source} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate text-foreground">{row.source}</span>
                    <span className="font-mono text-xs text-muted-foreground">{row.visits}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel className="mt-5" title="Recent activity" meta="newest first" bodyClassName="p-0">
        {data.recent.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nothing tracked yet. Add the script to your site and open a page.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="wm-table w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-5 py-2.5 font-medium">Who</th>
                  <th className="px-5 py-2.5 font-medium">What</th>
                  <th className="px-5 py-2.5 font-medium">Path</th>
                  <th className="px-5 py-2.5 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recent.map((event) => (
                  <tr key={event.id}>
                    <td className="px-5 py-3">
                      <Link href={`/people/${event.personId}`} className="inline-flex items-center gap-2 text-foreground hover:text-brand-text">
                        {event.email || `Anonymous ${event.personId.slice(0, 6)}`}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      <Chip tone={event.kind === "event" ? "brand" : "muted"}>{event.kind === "event" ? "action" : "page"}</Chip>{" "}
                      {describeEvent(event.kind, event.name, event.props)}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{event.path}</td>
                    <td className="px-5 py-3 text-right text-xs text-muted-foreground">{formatRelative(event.ts)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="mt-5 text-xs text-muted-foreground">
        {identityLabel("email")} is stored only when a visitor shares it. Anonymous people are still one person per browser until they identify.
      </p>
    </Shell>
  );
}

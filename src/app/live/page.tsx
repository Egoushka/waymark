import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { TrendChart } from "@/components/chart";
import { ExportLinks } from "@/components/controls";
import { ActivityTable } from "@/components/data";
import { FilterBar } from "@/components/filters";
import { MetricRail, Panel } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { RecordingPanel } from "@/components/recording";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getFilterOptions,
  getLiveSnapshot,
  getOverviewAnalytics,
  getRange,
  parseDays,
  parseFilters,
  siteTimeZone,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { deltaPct, formatNumber } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Live" };

export default async function LivePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const now = Date.now();
  const tz = siteTimeZone();
  const range = getRange(days, now, tz);
  const db = getDb();
  const data = getOverviewAnalytics(db, range, filters, now);
  const live = getLiveSnapshot(db, now, tz, filters);
  const options = getFilterOptions(db);
  const current = data.totals.current;
  const previous = data.totals.previous;

  return (
    <Shell
      current="/live"
      title="Live"
      subtitle={`${range.label} compared with the previous period. Stream shows the last 30 minutes in ${tz}; refreshes every 15 seconds.`}
      actions={
        <>
          <RangeTabs days={days} basePath="/live" params={filterQuery(filters)} />
          <ExportLinks datasets={[{ dataset: "events", label: "Events" }]} params={{ range: days, ...filterQuery(filters) }} />
        </>
      }
    >
      <AutoRefresh seconds={15} />
      <FilterBar basePath="/live" days={days} filters={filters} options={options} />

      <div className="mt-4">
        <MetricRail
          items={[
            {
              label: "People",
              value: formatNumber(current.people),
              delta: deltaPct(current.people, previous.people),
              hint: `${formatNumber(current.newPeople)} new, ${formatNumber(current.returningPeople)} returning`,
            },
            {
              label: "Visits",
              value: formatNumber(current.visits),
              delta: deltaPct(current.visits, previous.visits),
              hint: `${current.pagesPerVisit} pages per visit`,
            },
            {
              label: "Pageviews",
              value: formatNumber(current.pageviews),
              delta: deltaPct(current.pageviews, previous.pageviews),
              hint: `vs previous ${days === 1 ? "day" : `${days} days`}`,
            },
            {
              label: "Actions",
              value: formatNumber(current.events),
              delta: deltaPct(current.events, previous.events),
              hint: "tracked events in range",
            },
            {
              label: "Active 5 min",
              value: formatNumber(live.active5m),
              hint: `${formatNumber(live.active30m)} ${live.active30m === 1 ? "person" : "people"} active in 30 min`,
            },
          ]}
        />
      </div>

      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        <RecordingPanel recording={live.recording} now={now} />
        <Panel title="What this means" bodyClassName="p-4 sm:p-5">
          <ul className="space-y-3 text-[13px] leading-5 text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">Quiet is not broken.</span> Low-traffic sites can go hours without a
              pageview; the last-event line above is the source of truth.
            </li>
            <li>
              <span className="font-medium text-foreground">You are excluded.</span> Requests with the owner cookie never enter the
              database, so your own visits do not appear here.
            </li>
            <li>
              <span className="font-medium text-foreground">Still nothing?</span> Check{" "}
              <Link href="/site" className="text-foreground underline decoration-border underline-offset-2 hover:text-brand-text">
                Site checks
              </Link>{" "}
              and confirm the tracker loads with <span className="text-foreground">/track.js</span>.
            </li>
          </ul>
          <p className="mt-4 border-t border-border pt-3 text-xs text-faint">
            {formatNumber(options.events.length)} distinct event names tracked. Metrics respect the selected range and filters; the
            stream below shows matching events from the last 30 minutes.
          </p>
        </Panel>
      </div>

      <Panel className="mt-4" title="Selected range trend" meta={`${tz}, solid current, dashed previous`} bodyClassName="p-4 sm:p-5">
        <TrendChart series={data.series} prevSeries={data.prevSeries} metric="people" label={`People for ${range.label.toLowerCase()} compared with previous period`} />
      </Panel>

      <Panel className="mt-4" title="Stream" meta="Last 30 minutes, newest first" bodyClassName="p-0">
        <ActivityTable rows={live.recent} tz={tz} now={now} />
      </Panel>
    </Shell>
  );
}

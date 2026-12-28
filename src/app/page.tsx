import Link from "next/link";
import { TrendChart, Heatmap, Sparkline, type TrendMetric } from "@/components/chart";
import { ExportLinks, Segmented } from "@/components/controls";
import { ActivityTable, BarList, BareList } from "@/components/data";
import { FilterBar } from "@/components/filters";
import { MetricRail, Panel } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { RecordingStrip } from "@/components/recording";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getFilterOptions,
  getOverviewAnalytics,
  getRange,
  parseDays,
  parseFilters,
  queryString,
  siteTimeZone,
  type AnalyticsFilters,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { deltaPct, formatNumber, formatSeconds, formatSigned } from "@/lib/format";
import { requireOwner } from "@/lib/session";
import { getDiscarded } from "@/lib/tracking";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

const METRICS: { key: TrendMetric; label: string }[] = [
  { key: "people", label: "People" },
  { key: "visits", label: "Visits" },
  { key: "pageviews", label: "Pageviews" },
  { key: "events", label: "Actions" },
];

export default async function OverviewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const metricParam = Array.isArray(params.metric) ? params.metric[0] : params.metric;
  const metric: TrendMetric = METRICS.some((item) => item.key === metricParam) ? (metricParam as TrendMetric) : "people";
  const tz = siteTimeZone();
  const now = Date.now();
  const range = getRange(days, now, tz);
  const db = getDb();
  const data = getOverviewAnalytics(db, range, filters, now);
  const options = getFilterOptions(db);
  const notCounted = getDiscarded(db, range.from, range.to);
  const notCountedNotes = [tz === "UTC" ? "" : "UTC days", Object.keys(filters).length ? "filters do not apply" : ""].filter(Boolean);
  const current = data.totals.current;
  const previous = data.totals.previous;
  const recent = data.recent.slice(0, 8);

  const linkParams = (overrides: Record<string, string | undefined> = {}) => {
    const base: Record<string, string | undefined> = {
      range: String(days),
      metric,
      ...filterQuery(filters),
      ...overrides,
    };
    return queryString(base);
  };
  const filterLink = (param: keyof AnalyticsFilters, value: string) => {
    const next: AnalyticsFilters = { ...filters, [param]: undefined };
    delete next[param];
    const params: Record<string, string | undefined> = { range: String(days), metric, ...filterQuery(next), [param]: value };
    return `/${queryString(params)}`;
  };

  return (
    <Shell
      current="/"
      title="Overview"
      subtitle={`${range.label}. Compared with the previous ${days === 1 ? "day" : `${days} days`}. Owner sessions excluded.`}
      meta={<RecordingStrip recording={data.recording} now={now} />}
      actions={
        <>
          <RangeTabs days={days} params={{ ...filterQuery(filters), metric }} />
          <ExportLinks
            datasets={[
              { dataset: "events", label: "Events" },
              { dataset: "visits", label: "Visits" },
              { dataset: "pages", label: "Pages" },
              { dataset: "people", label: "People" },
            ]}
            params={{ range: days, ...filterQuery(filters) }}
          />
        </>
      }
    >
      <FilterBar basePath="/" days={days} filters={filters} options={options} extra={{ metric }} />

      <div className="mt-4">
        <MetricRail
          items={[
            {
              label: "People",
              value: formatNumber(current.people),
              delta: deltaPct(current.people, previous.people),
              hint: `${formatSigned(current.people - previous.people)} vs prev, ${formatNumber(current.newPeople)} new`,
              spark: <Sparkline values={data.series.map((point) => point.people)} />,
            },
            {
              label: "Visits",
              value: formatNumber(current.visits),
              delta: deltaPct(current.visits, previous.visits),
              hint: `${current.pagesPerVisit} pages per visit, ${current.eventsPerVisit} actions per visit`,
              spark: <Sparkline values={data.series.map((point) => point.visits)} />,
            },
            {
              label: "Pageviews",
              value: formatNumber(current.pageviews),
              delta: deltaPct(current.pageviews, previous.pageviews),
              hint: `${formatSigned(current.pageviews - previous.pageviews)} vs prev`,
              spark: <Sparkline values={data.series.map((point) => point.pageviews)} />,
            },
            {
              label: "Actions",
              value: formatNumber(current.events),
              delta: deltaPct(current.events, previous.events),
              hint: `${formatSigned(current.events - previous.events)} vs prev`,
              spark: <Sparkline values={data.series.map((point) => point.events)} />,
            },
            {
              label: "Bounce rate",
              value: `${current.bounceRate}%`,
              delta: deltaPct(current.bounceRate, previous.bounceRate),
              invertDelta: true,
              hint: `${formatSeconds(current.avgVisitSeconds)} avg visit`,
            },
          ]}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Not counted: {formatNumber(notCounted.owner)} of your own, {formatNumber(notCounted.bot)} {notCounted.bot === 1 ? "bot" : "bots"},{" "}
          {formatNumber(notCounted.optedOut)} opted out{notCountedNotes.length ? ` (${notCountedNotes.join(", ")})` : ""}.
        </p>
      </div>

      <div className="mt-4">
        <Panel
          title="Traffic trend"
          meta={days === 1 ? `${tz} hourly` : `${tz} daily`}
          action={
            <Segmented
              items={METRICS.map((item) => ({
                label: item.label,
                href: `/${linkParams({ metric: item.key })}`,
                active: metric === item.key,
              }))}
            />
          }
        >
          <TrendChart
            series={data.series}
            prevSeries={data.prevSeries}
            metric={metric}
            label={`${METRICS.find((item) => item.key === metric)?.label} for ${range.label.toLowerCase()} compared with previous period`}
          />
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3 sm:grid-cols-4">
            <SmallStat label="New people" value={formatNumber(current.newPeople)} />
            <SmallStat label="Returning" value={formatNumber(current.returningPeople)} />
            <SmallStat label="Pages / visit" value={String(current.pagesPerVisit)} />
            <SmallStat label="Avg visit" value={formatSeconds(current.avgVisitSeconds)} />
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid items-stretch gap-4 md:grid-cols-2">
        <Panel title="Top pages" meta="Pageviews. Click a page for its report." bodyClassName="p-4 sm:p-5">
          <BarList
            rows={data.breakdowns.pages}
            limit={7}
            link={(path) => `/pages/detail${queryString({ path, range: days, ...filterQuery(filters) })}`}
          />
          <Link
            href={`/pages${queryString({ range: days, ...filterQuery(filters) })}`}
            prefetch={false}
            className="mt-4 inline-block text-[13px] font-medium text-foreground underline decoration-border underline-offset-2 hover:text-brand-text"
          >
            All pages report
          </Link>
        </Panel>
        <Panel title="Top actions" meta="tracked events" bodyClassName="p-4 sm:p-5">
          <BarList
            rows={data.breakdowns.events}
            limit={7}
            link={(name) => `/events/detail${queryString({ name, range: days, ...filterQuery(filters) })}`}
          />
          <Link
            href={`/events${queryString({ range: days, ...filterQuery(filters) })}`}
            prefetch={false}
            className="mt-4 inline-block text-[13px] font-medium text-foreground underline decoration-border underline-offset-2 hover:text-brand-text"
          >
            All events report
          </Link>
        </Panel>
      </div>

      <Panel className="mt-4" title="Activity by weekday and hour" meta="all events in range" bodyClassName="p-4 sm:p-5">
        <Heatmap matrix={data.heatmap.matrix} max={data.heatmap.max} tz={tz} />
      </Panel>

      <Panel className="mt-4" title="Sources, countries and landing pages" meta="visits" bodyClassName="p-4 sm:p-5">
        <div className="grid gap-x-8 gap-y-6 md:grid-cols-3">
          <div>
            <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">Referrers</h3>
            <BareList rows={data.breakdowns.sources} limit={6} link={(source) => filterLink("source", source)} />
          </div>
          <div>
            <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">UTM campaigns</h3>
            {data.breakdowns.campaigns.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">No UTM campaign values in this period.</p>
            ) : (
              <BareList rows={data.breakdowns.campaigns} limit={4} link={(utm) => filterLink("utm", utm)} />
            )}
          </div>
          <div>
            <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">Browsers</h3>
            <BareList rows={data.breakdowns.browsers} limit={4} link={(browser) => filterLink("browser", browser)} />
            <h3 className="mb-2 mt-5 text-[13px] font-medium text-muted-foreground">Operating systems</h3>
            <div className="flex flex-wrap gap-2">
              {data.breakdowns.os.slice(0, 5).map((row) => (
                <Link
                  key={row.key}
                  href={filterLink("os", row.key)}
                  prefetch={false}
                  className="inline-flex h-6 items-center gap-2 rounded-full border border-border bg-surface-2 px-3 text-xs text-muted-foreground hover:border-border-strong hover:text-foreground"
                >
                  {row.key} <span className="text-xs text-faint">{row.count}</span>
                </Link>
              ))}
            </div>
            <h3 className="mb-2 mt-5 text-[13px] font-medium text-muted-foreground">Devices</h3>
            <div className="flex flex-wrap gap-2">
              {data.breakdowns.devices.map((row) => (
                <Link
                  key={row.key}
                  href={filterLink("device", row.key)}
                  prefetch={false}
                  className="inline-flex h-6 items-center gap-2 rounded-full border border-border bg-surface-2 px-3 text-xs text-muted-foreground hover:border-border-strong hover:text-foreground"
                >
                  {row.key} <span className="text-xs text-faint">{row.count}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6 grid gap-x-8 gap-y-6 border-t border-border pt-6 md:grid-cols-3">
          <div>
            <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">Countries</h3>
            <BareList rows={data.breakdowns.countries} limit={7} link={(country) => filterLink("country", country)} />
          </div>
          <div>
            <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">Entry pages</h3>
            <BareList rows={data.breakdowns.entryPages} limit={7} link={(path) => filterLink("path", path)} />
          </div>
          <div>
            <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">Exit pages</h3>
            <BareList rows={data.breakdowns.exitPages} limit={7} link={(path) => filterLink("path", path)} />
          </div>
        </div>
      </Panel>

      <Panel
        className="mt-4"
        title="Recent activity"
        meta={`${recent.length} newest`}
        action={
          <Link href="/live" prefetch={false} className="text-xs font-medium text-foreground underline decoration-border underline-offset-2 hover:text-brand-text">
            Open live feed
          </Link>
        }
        bodyClassName="p-0"
      >
        <ActivityTable rows={recent} tz={tz} now={now} showProps={false} />
      </Panel>
    </Shell>
  );
}

function SmallStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-faint">{label}</p>
      <p className="mt-0.5 text-[17px] font-semibold leading-tight text-foreground tabular-nums">{value}</p>
    </div>
  );
}

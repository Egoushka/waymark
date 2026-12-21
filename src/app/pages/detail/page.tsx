import Link from "next/link";
import { TrendChart } from "@/components/chart";
import { ExportLinks } from "@/components/controls";
import { ActivityTable, BarList } from "@/components/data";
import { FilterBar } from "@/components/filters";
import { MetricRail, Panel } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getFilterOptions,
  getPageDetail,
  getRange,
  parseDays,
  parseFilters,
  queryString,
  siteTimeZone,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { formatNumber, formatRelative } from "@/lib/format";
import { requireOwner } from "@/lib/session";
import { Icon } from "@/components/icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Page" };

export default async function PageDetailPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const raw = Array.isArray(params.path) ? params.path[0] : params.path;
  const path = (raw ?? "").trim();
  if (!path) {
    return (
      <Shell current="/pages" title="Page report" subtitle="Choose a page from the report.">
        <Panel title="No page selected">
          <p className="text-[13px] text-muted-foreground">Open a path from the Pages report to see its trend and people.</p>
          <Link href="/pages" className="wm-button mt-4">
            Back to pages
          </Link>
        </Panel>
      </Shell>
    );
  }
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const tz = siteTimeZone();
  const now = Date.now();
  const range = getRange(days, now, tz);
  const db = getDb();
  const data = getPageDetail(db, path, range, filters);
  const options = getFilterOptions(db);
  const pageFilter = { ...filters, path };

  return (
    <Shell
      current="/pages"
      title={path}
      subtitle={`${range.label}. Page detail. Conditions from the page report apply on top of the page path.`}
      actions={
        <>
          <RangeTabs days={days} basePath="/pages/detail" params={{ path, ...filterQuery(filters) }} />
          <ExportLinks datasets={[{ dataset: "events", label: "Page events" }]} params={{ range: days, ...filterQuery(pageFilter) }} />
          <Link href={`/pages${queryString({ range: days, ...filterQuery(filters) })}`} className="wm-button">
            <Icon name="arrow-left" className="size-3.5" />
            Pages
          </Link>
        </>
      }
    >
      <FilterBar basePath="/pages/detail" days={days} filters={filters} options={options} extra={{ path }} />
      <div className="mt-4">
        <MetricRail
          cols={5}
          items={[
            { label: "Views", value: formatNumber(data.metrics.views), hint: "pageviews on this path" },
            { label: "People", value: formatNumber(data.metrics.people), hint: "distinct people" },
            { label: "Entries", value: formatNumber(data.metrics.entries), hint: "visit start page" },
            { label: "Exits", value: formatNumber(data.metrics.exits), hint: "visit end page" },
            { label: "Actions", value: formatNumber(data.metrics.events), hint: `${data.metrics.viewsPerPerson} views/person` },
          ]}
        />
      </div>

      <Panel className="mt-4" title="Views trend" meta={`${tz}, solid current, dashed previous`}>
        <TrendChart series={data.series} prevSeries={data.prevSeries} metric="pageviews" label={`Views on ${path}`} />
      </Panel>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <Panel title="Actions on this page" meta="tracked events">
          {data.topActions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No tracked actions fired on this page in range.</p>
          ) : (
            <BarList
              rows={data.topActions.map((row) => ({ key: row.name, count: row.count, people: row.people }))}
              link={(name) => `/events/detail${queryString({ name, path, range: days, ...filterQuery(filters) })}`}
            />
          )}
        </Panel>
        <Panel title="People who viewed" meta="newest first" bodyClassName="p-0">
          {data.people.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">No people in range.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.people.map((row) => (
                <li key={row.personId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <Link href={`/people/${row.personId}`} prefetch={false} className="min-w-0 truncate text-[13px] text-foreground hover:text-brand-text">
                    {row.email || <span className="text-muted-foreground">Anonymous {row.personId.slice(0, 8)}</span>}
                  </Link>
                  <span className="shrink-0 text-xs text-faint" title={`${row.interactions} interactions`}>
                    {row.interactions}×, {formatRelative(row.lastSeen, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          { title: "Sources", rows: data.breakdowns.sources },
          { title: "Devices", rows: data.breakdowns.devices },
          { title: "Countries", rows: data.breakdowns.countries },
          { title: "Browsers", rows: data.breakdowns.browsers },
        ].map((card) => (
          <section key={card.title} className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-3 text-[13px] font-semibold text-foreground">{card.title}</h3>
            <BarList rows={card.rows} limit={6} />
          </section>
        ))}
      </div>

      <Panel className="mt-4" title="Recent activity on this page" meta={`${data.recent.length} newest`} bodyClassName="p-0">
        <ActivityTable rows={data.recent} tz={tz} now={now} />
      </Panel>
    </Shell>
  );
}

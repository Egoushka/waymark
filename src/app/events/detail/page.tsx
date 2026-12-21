import Link from "next/link";
import { TrendChart } from "@/components/chart";
import { ExportLinks } from "@/components/controls";
import { ActivityTable, BarList } from "@/components/data";
import { Icon } from "@/components/icon";
import { EmptyState, MetricRail, Panel } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getEventDetail,
  getRange,
  parseDays,
  parseFilters,
  queryString,
  siteTimeZone,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event" };

export default async function EventDetailPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const raw = Array.isArray(params.name) ? params.name[0] : params.name;
  const name = (raw ?? "").trim();
  if (!name) {
    return (
      <Shell current="/events" title="Event detail" subtitle="Choose an event from the Events list.">
        <Panel title="No event selected">
          <p className="text-[13px] text-muted-foreground">Open an event name from Events to inspect its trend, properties and people.</p>
          <Link href="/events" className="wm-button mt-4">
            Back to events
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
  const data = getEventDetail(db, name, range, filters);

  return (
    <Shell
      current="/events"
      title={name}
      subtitle={`${range.label}. Tracked action detail. Event name is fixed on top of the other filters.`}
      actions={
        <>
          <RangeTabs days={days} basePath="/events/detail" params={{ name, ...filterQuery(filters) }} />
          <ExportLinks datasets={[{ dataset: "events", label: "Event occurrences" }]} params={{ range: days, event: name, ...filterQuery(filters) }} />
          <Link href={`/events${queryString({ range: days, ...filterQuery(filters) })}`} className="wm-button">
            <Icon name="arrow-left" className="size-3.5" />
            Events
          </Link>
        </>
      }
    >
      <MetricRail
        cols={5}
        items={[
          { label: "Occurrences", value: formatNumber(data.totals.events), hint: "times the action fired" },
          { label: "People", value: formatNumber(data.totals.people), hint: "distinct people firing it" },
          {
            label: "Visits",
            value: formatNumber(data.totals.visits),
            hint: `${formatNumber(data.totals.pageviews)} pageviews in same slice`,
          },
          {
            label: "First seen",
            value: data.firstSeen ? formatRelative(data.firstSeen, now) : "—",
            hint: data.firstSeen ? formatDateTime(data.firstSeen, tz) : "no occurrences in range",
          },
          {
            label: "Last seen",
            value: data.lastSeen ? formatRelative(data.lastSeen, now) : "—",
            hint: data.lastSeen ? formatDateTime(data.lastSeen, tz) : "no occurrences in range",
          },
        ]}
      />

      <Panel className="mt-4" title="Occurrences trend" meta={`${tz}, solid current, dashed previous`}>
        <TrendChart series={data.series} prevSeries={data.prevSeries} metric="events" label={`Occurrences of ${name}`} />
      </Panel>

      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        <Panel title="Property breakdown" meta="top values per property key" bodyClassName="p-4 sm:p-5">
          {data.properties.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">This event fired without extra properties in the selected slice.</p>
          ) : (
            <div className="space-y-5">
              {data.properties.map((property) => (
                <div key={property.key}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <h3 className="text-[13px] font-semibold text-foreground">{property.key}</h3>
                    <span className="text-xs text-faint">
                      {property.total} values, {property.distinct} distinct
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {property.values.map((value) => {
                      const share = property.total > 0 ? Math.round((value.count / property.total) * 1000) / 10 : 0;
                      return (
                        <li key={value.value}>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 break-words text-[13px] text-muted-foreground [overflow-wrap:anywhere]" title={value.value}>
                              {value.value}
                            </span>
                            <span className="shrink-0 text-[13px] tabular-nums text-foreground">
                              {value.count} <span className="text-faint">{share}%</span>
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                            <div className="wm-bar h-full rounded-full bg-series-2" style={{ ["--w" as string]: `${share}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {property.distinct > property.values.length ? (
                    <p className="mt-2 text-xs text-faint">+{property.distinct - property.values.length} more distinct values</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Pages where it fires" meta="occurrences" bodyClassName="p-4 sm:p-5">
          {data.pages.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">No page path recorded.</p>
          ) : (
            <BarList rows={data.pages.map((row) => ({ key: row.path, count: row.count, people: row.people }))} limit={10} />
          )}
        </Panel>
      </div>

      <Panel className="mt-4" title="People" meta="most occurrences first" bodyClassName="p-0">
        {data.people.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No people in range">
              Widen the date range or clear filters to see who triggered <span className="text-foreground">{name}</span>.
            </EmptyState>
          </div>
        ) : (
          <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
            {data.people.map((row) => (
              <li key={row.personId} className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:border-b-0">
                <Link href={`/people/${row.personId}`} prefetch={false} className="min-w-0 break-words text-[13px] text-foreground hover:text-brand-text [overflow-wrap:anywhere]">
                  {row.email || <span className="text-muted-foreground">Anonymous {row.personId.slice(0, 8)}</span>}
                </Link>
                <span className="shrink-0 text-xs text-faint">
                  {row.count}×, {formatRelative(row.lastSeen, now)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel className="mt-4" title="Recent occurrences" meta={`${data.recent.length} newest`} bodyClassName="p-0">
        <ActivityTable rows={data.recent} tz={tz} now={now} />
      </Panel>
    </Shell>
  );
}

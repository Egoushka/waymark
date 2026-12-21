import Link from "next/link";
import { ExportLinks } from "@/components/controls";
import { ActivityTable, BarList } from "@/components/data";
import { FilterBar } from "@/components/filters";
import { EmptyState, MetricRail, Panel } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getActivityRows,
  getBreakdowns,
  getFilterOptions,
  getRange,
  parseDays,
  parseFilters,
  queryString,
  siteTimeZone,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { formatNumber } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const tz = siteTimeZone();
  const now = Date.now();
  const range = getRange(days, now, tz);
  const db = getDb();
  const breakdowns = getBreakdowns(db, range, filters);
  const options = getFilterOptions(db);
  const recent = getActivityRows(db, range, filters, 250).filter((row) => row.kind === "event").slice(0, 30);
  const totalActions = breakdowns.events.reduce((sum, row) => sum + row.count, 0);
  const uniqueNames = breakdowns.events.length;

  return (
    <Shell
      current="/events"
      title="Events"
      subtitle={`${range.label}. Named actions from your site: form submits, scroll depth, outbound clicks, downloads and custom events.`}
      actions={
        <>
          <RangeTabs days={days} basePath="/events" params={filterQuery(filters)} />
          <ExportLinks datasets={[{ dataset: "events", label: "Events" }]} params={{ range: days, ...filterQuery(filters) }} />
        </>
      }
    >
      <FilterBar basePath="/events" days={days} filters={filters} options={options} />
      <div className="mt-4">
        <MetricRail
          cols={3}
          items={[
            { label: "Actions", value: formatNumber(totalActions), hint: "tracked events in range" },
            { label: "Event names", value: formatNumber(uniqueNames), hint: "distinct names seen" },
            { label: "Top event", value: breakdowns.events[0]?.key ?? "—", hint: breakdowns.events[0] ? `${breakdowns.events[0].count} times, ${breakdowns.events[0].people} people` : "none in range" },
          ]}
        />
      </div>

      <Panel title="Event names" meta="Click an event for its detail">
        {breakdowns.events.length === 0 ? (
          <EmptyState title="No tracked events match">
            Use <span className="text-foreground">data-wm-event=&quot;name&quot;</span> on an element or call{" "}
            <span className="text-foreground">window.waymark.track(&quot;name&quot;, props)</span> on your site.
          </EmptyState>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {breakdowns.events.map((row) => (
                <li key={row.key} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link
                      href={`/events/detail${queryString({ name: row.key, range: days, ...filterQuery(filters) })}`}
                      prefetch={false}
                      className="min-w-0 break-words text-[13px] font-medium text-foreground hover:text-brand-text [overflow-wrap:anywhere]"
                    >
                      {row.key}
                    </Link>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">{formatNumber(row.count)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{formatNumber(row.people)} people, {row.share}% of actions</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    <div className="wm-bar h-full rounded-full bg-series-2" style={{ ["--w" as string]: `${row.share}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
            <table className="wm-table w-full min-w-[460px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3 text-right">Count</th>
                  <th className="px-4 py-3 text-right">People</th>
                  <th className="px-4 py-3">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {breakdowns.events.map((row) => (
                  <tr key={row.key}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/events/detail${queryString({ name: row.key, range: days, ...filterQuery(filters) })}`}
                        prefetch={false}
                        className="text-[13px] font-medium text-foreground hover:text-brand-text"
                      >
                        {row.key}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] font-semibold tabular-nums text-foreground">{formatNumber(row.count)}</td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{formatNumber(row.people)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-2">
                          <div className="wm-bar h-full rounded-full bg-series-2" style={{ ["--w" as string]: `${row.share}%` }} />
                        </div>
                        <span className="text-xs text-faint">{row.share}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Panel>

      {breakdowns.events.length > 12 ? (
        <Panel className="mt-4" title="Least used / long tail" meta="names beyond top 12" bodyClassName="p-4 sm:p-5">
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {breakdowns.events.slice(12).map((row) => (
              <li key={row.key} className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
                <Link
                  href={`/events/detail${queryString({ name: row.key, range: days, ...filterQuery(filters) })}`}
                  prefetch={false}
                  className="min-w-0 break-words text-[13px] text-foreground hover:text-brand-text [overflow-wrap:anywhere]"
                >
                  {row.key}
                </Link>
                <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{formatNumber(row.count)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-border pt-3 text-xs leading-4 text-faint">
    Event properties such as URL, button label or scroll depth are aggregated on each event&apos;s detail page.
  </p>
        </Panel>
      ) : (
        <p className="mt-4 border-t border-border pt-3 text-xs leading-4 text-faint">
    Event properties such as URL, button label or scroll depth are aggregated on each event&apos;s detail page.
  </p>
      )}

      <Panel className="mt-4" title="Recent tracked actions" meta="Newest first, 30 shown" bodyClassName="p-0">
        <ActivityTable rows={recent} tz={tz} now={now} />
      </Panel>
    </Shell>
  );
}

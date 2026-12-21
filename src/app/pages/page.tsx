import Link from "next/link";
import { ExportLinks } from "@/components/controls";
import { FilterBar } from "@/components/filters";
import { MetricRail, Panel, ShareBar } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getFilterOptions,
  getPagesReport,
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
export const metadata = { title: "Pages" };

export default async function PagesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const tz = siteTimeZone();
  const range = getRange(days, Date.now(), tz);
  const db = getDb();
  const rows = getPagesReport(db, range, filters);
  const options = getFilterOptions(db);
  const totalViews = rows.reduce((sum, row) => sum + row.views, 0);
  const totalEntries = rows.reduce((sum, row) => sum + row.entries, 0);
  const totalExits = rows.reduce((sum, row) => sum + row.exits, 0);

  return (
    <Shell
      current="/pages"
      title="Pages"
      subtitle={`${range.label}. Every tracked path with views, people, entries, exits and actions.`}
      meta={<span className="text-xs text-faint">zone {tz}</span>}
      actions={
        <>
          <RangeTabs days={days} basePath="/pages" params={filterQuery(filters)} />
          <ExportLinks datasets={[{ dataset: "pages", label: "Pages" }]} params={{ range: days, ...filterQuery(filters) }} />
        </>
      }
    >
      <FilterBar basePath="/pages" days={days} filters={filters} options={options} />
      <div className="mt-4">
        <MetricRail
          cols={4}
          items={[
            { label: "Pages", value: formatNumber(rows.length), hint: "distinct paths with pageviews" },
            { label: "Pageviews", value: formatNumber(totalViews), hint: "all pages in range" },
            { label: "Entries", value: formatNumber(totalEntries), hint: "first page of a visit" },
            { label: "Exits", value: formatNumber(totalExits), hint: "last page of a visit" },
          ]}
        />
      </div>
      <Panel className="mt-4" title="All pages" meta={`${rows.length} shown. People counts are per page, not unique site-wide.`} bodyClassName="p-0">
        {rows.length === 0 ? (
          <p className="p-6 text-[13px] text-muted-foreground">No pageviews match these filters.</p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {rows.map((row) => (
                <li key={row.path} className="px-4 py-3">
                  <Link
                    href={`/pages/detail${queryString({ path: row.path, range: days, ...filterQuery(filters) })}`}
                    prefetch={false}
                    className="block whitespace-normal break-words text-[13px] font-medium text-foreground hover:text-brand-text [overflow-wrap:anywhere]"
                  >
                    {row.path}
                  </Link>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                    <span><span className="font-semibold text-foreground">{formatNumber(row.views)}</span> views</span>
                    <span>{row.share}%</span>
                    <span>{formatNumber(row.people)} people</span>
                    <span>{formatNumber(row.entries)} entries</span>
                    <span>{formatNumber(row.exits)} exits</span>
                    <span>{formatNumber(row.events)} actions</span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
            <table className="wm-table w-full min-w-[820px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-4 py-3">Page</th>
                  <th className="px-4 py-3 text-right">Views</th>
                  <th className="px-4 py-3">Share</th>
                  <th className="px-4 py-3 text-right">People</th>
                  <th className="px-4 py-3 text-right">Entries</th>
                  <th className="px-4 py-3 text-right">Exits</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.path}>
                    <td className="max-w-[360px] px-4 py-3">
                      <Link
                        href={`/pages/detail${queryString({ path: row.path, range: days, ...filterQuery(filters) })}`}
                        prefetch={false}
                        className="block truncate text-[13px] font-medium text-foreground hover:text-brand-text"
                        title={row.path}
                      >
                        {row.path}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] font-semibold tabular-nums text-foreground">{formatNumber(row.views)}</td>
                    <td className="w-32 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <ShareBar value={row.share} />
                        <span className="w-10 text-right text-[13px] text-muted-foreground">{row.share}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{formatNumber(row.people)}</td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{formatNumber(row.entries)}</td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{formatNumber(row.exits)}</td>
                    <td className="px-4 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{formatNumber(row.events)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Panel>
    </Shell>
  );
}

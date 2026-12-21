import Link from "next/link";
import { ExportLinks } from "@/components/controls";
import { FilterBar } from "@/components/filters";
import { Chip, Panel } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import {
  filterQuery,
  getFilterOptions,
  getRange,
  getVisits,
  parseDays,
  parseFilters,
  queryString,
  siteTimeZone,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { formatDateTime, formatNumber, formatRelative, formatSeconds } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visits" };

// derive: one visits table page; 50 rows covers a busy week while keeping the table scannable
const PAGE_SIZE = 50;

export default async function VisitsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const pageRaw = Number(Array.isArray(params.page) ? params.page[0] : params.page);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const tz = siteTimeZone();
  const now = Date.now();
  const range = getRange(days, now, tz);
  const db = getDb();
  const { total, rows } = getVisits(db, range, filters, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const options = getFilterOptions(db);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (next: number) => `/visits${queryString({ range: days, ...filterQuery(filters), page: next > 1 ? next : undefined })}`;

  return (
    <Shell
      current="/visits"
      title="Visits"
      subtitle={`${range.label}. 30-minute sessions with entry, exit, duration, source and person. Click a visit for its full timeline.`}
      actions={
        <>
          <RangeTabs days={days} basePath="/visits" params={filterQuery(filters)} />
          <ExportLinks datasets={[{ dataset: "visits", label: "Visits" }]} params={{ range: days, ...filterQuery(filters) }} />
        </>
      }
    >
      <FilterBar basePath="/visits" days={days} filters={filters} options={options} />
      <Panel
        className="mt-4"
        title="Sessions"
        meta={`Page ${page} of ${pages}, ${formatNumber(total)} matching`}
        action={
          pages > 1 ? (
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} prefetch={false} className="wm-button h-7 px-3 text-xs">
                  Prev
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={pageHref(page + 1)} prefetch={false} className="wm-button h-7 px-3 text-xs">
                  Next
                </Link>
              ) : null}
            </div>
          ) : null
        }
        bodyClassName="p-0"
      >
        {rows.length === 0 ? (
          <p className="p-6 text-[13px] text-muted-foreground">No visits match these filters in this range.</p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {rows.map((visit) => (
                <li key={visit.id} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/visits/${visit.id}`} prefetch={false} className="text-[13px] text-foreground hover:text-brand-text" title={formatDateTime(visit.startedAt, tz)}>
                      {formatRelative(visit.startedAt, now)}
                    </Link>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{formatSeconds(Math.round(visit.duration / 1000))}</span>
                  </div>
                  <Link href={`/people/${visit.personId}`} prefetch={false} className="mt-1 block whitespace-normal break-words text-[13px] text-foreground hover:text-brand-text [overflow-wrap:anywhere]">
                    {visit.email || <span className="text-muted-foreground">Anonymous {visit.personId.slice(0, 6)}</span>}
                  </Link>
                  <Link href={`/visits/${visit.id}`} prefetch={false} className="mt-1 block whitespace-normal break-words text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
                    <span className="text-foreground">{visit.entryPath || "/"}</span> to {visit.exitPath || "/"}
                  </Link>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{visit.pageviews} {visit.pageviews === 1 ? "view" : "views"}</span>
                    <span>{visit.events} actions</span>
                    <span className="break-words [overflow-wrap:anywhere]">{visit.referrerDomain || "Direct"}{visit.utmSource ? `, ${visit.utmSource}` : ""}</span>
                    <span>{[visit.browser, visit.device, visit.country].filter(Boolean).join(", ") || "unknown"}</span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
            <table className="wm-table w-full min-w-[960px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-2 py-3">Started</th>
                  <th className="px-2 py-3">Person</th>
                  <th className="px-2 py-3">Entry → exit</th>
                  <th className="px-2 py-3 text-right">Duration</th>
                  <th className="px-2 py-3 text-right">Views</th>
                  <th className="px-2 py-3 text-right">Actions</th>
                  <th className="px-2 py-3">Source</th>
                  <th className="px-2 py-3">Device</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((visit) => (
                  <tr key={visit.id}>
                    <td className="whitespace-nowrap px-2 py-3">
                      <Link href={`/visits/${visit.id}`} prefetch={false} className="text-[13px] text-foreground hover:text-brand-text" title={formatDateTime(visit.startedAt, tz)}>
                        {formatRelative(visit.startedAt, now)}
                      </Link>
                    </td>
                    <td className="px-2 py-3">
                      <Link href={`/people/${visit.personId}`} prefetch={false} className="break-words text-foreground hover:text-brand-text [overflow-wrap:anywhere]">
                        {visit.email || <span className="text-muted-foreground">Anonymous {visit.personId.slice(0, 6)}</span>}
                      </Link>
                      {visit.stage ? <span className="ml-2"><Chip tone="brand">{visit.stage}</Chip></span> : null}
                    </td>
                    <td className="max-w-[340px] px-2 py-3">
                      <Link href={`/visits/${visit.id}`} prefetch={false} className="block whitespace-normal break-words text-[13px] text-muted-foreground hover:text-foreground [overflow-wrap:anywhere]" title={`${visit.entryPath} to ${visit.exitPath}`}>
                        <span className="text-foreground">{visit.entryPath || "/"}</span>
                        <span className="mx-2 text-faint">to</span>
                        {visit.exitPath || "/"}
                      </Link>
                    </td>
                    <td className="px-2 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{formatSeconds(Math.round(visit.duration / 1000))}</td>
                    <td className="px-2 py-3 text-right text-[13px] tabular-nums text-foreground">{visit.pageviews}</td>
                    <td className="px-2 py-3 text-right text-[13px] tabular-nums text-muted-foreground">{visit.events}</td>
                    <td className="max-w-[180px] whitespace-normal break-words px-2 py-3 text-[13px] text-muted-foreground [overflow-wrap:anywhere]" title={visit.utmSource ? `${visit.referrerDomain || "Direct"}, utm ${visit.utmSource}` : visit.referrerDomain || "Direct"}>
                      {visit.referrerDomain || "Direct"}
                      {visit.utmSource ? <span className="text-faint">, {visit.utmSource}</span> : null}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3 text-[13px] text-muted-foreground">
                      {[visit.browser, visit.device, visit.country].filter(Boolean).join(", ") || "unknown"}
                    </td>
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

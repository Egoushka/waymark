import Link from "next/link";
import type { ActivityRow, BreakdownRow } from "@/lib/analytics";
import { parseProps } from "@/lib/queries";
import { formatClock, formatDateTime, formatNumber, formatRelative } from "@/lib/format";

export function BarList({
  rows,
  unit,
  // derive: ranked list default; eight bars fit the top-pages/actions panels without scroll
  limit = 8,
  link,
}: {
  rows: { key: string; count: number; people?: number; share?: number }[];
  unit?: string;
  limit?: number;
  link?: (key: string) => string;
}) {
  const visible = rows.slice(0, limit);
  if (visible.length === 0) return <p className="text-xs text-muted-foreground">No data in this period.</p>;
  const max = Math.max(1, ...visible.map((row) => row.count));
  return (
    <ul className="space-y-3">
      {visible.map((row) => {
        const labelContent = (
          <span className="block break-words text-[13px] text-foreground group-hover:text-brand-text [overflow-wrap:anywhere]" title={row.key}>
            {row.key}
          </span>
        );
        return (
          <li key={row.key}>
            <div className="flex items-baseline justify-between gap-3">
              {link ? (
                <Link href={link(row.key)} prefetch={false} className="group min-w-0 flex-1">
                  {labelContent}
                </Link>
              ) : (
                <span className="min-w-0 flex-1">{labelContent}</span>
              )}
              <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                <span className="font-semibold text-foreground">{formatNumber(row.count)}</span>
                {row.share !== undefined ? <span className="ml-2 text-faint">{row.share}%</span> : null}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div className="wm-bar h-full rounded-full bg-series-2" style={{ ["--w" as string]: `${Math.round((row.count / max) * 100)}%` }} />
            </div>
            {row.people !== undefined && unit !== "visits" ? (
              <p className="mt-1 text-[13px] text-muted-foreground">
                {formatNumber(row.people)} people{unit ? `, ${unit}` : ""}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function BareList({
  rows,
  // derive: secondary breakdown default; six rows match the three-column summary strip
  limit = 6,
  link,
  showShare = true,
}: {
  rows: { key: string; count: number; people?: number; share?: number }[];
  limit?: number;
  link?: (key: string) => string;
  showShare?: boolean;
}) {
  const visible = rows.slice(0, limit);
  if (visible.length === 0) return <p className="text-[13px] text-muted-foreground">No data in this period.</p>;
  return (
    <ul className="space-y-2">
      {visible.map((row) => {
        const label = (
          <span className="min-w-0 break-words text-[13px] text-foreground [overflow-wrap:anywhere]" title={row.key}>
            {row.key}
          </span>
        );
        return (
          <li key={row.key} className="flex items-baseline justify-between gap-3">
            {link ? (
              <Link href={link(row.key)} prefetch={false} className="min-w-0 hover:text-brand-text">
                {label}
              </Link>
            ) : (
              label
            )}
            <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">{formatNumber(row.count)}</span>
              {showShare && row.share !== undefined ? <span className="ml-2 text-xs text-faint">{row.share}%</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function ActivityTable({
  rows,
  tz,
  now = Date.now(),
  compact = false,
  showProps = true,
}: {
  rows: ActivityRow[];
  tz: string;
  now?: number;
  compact?: boolean;
  showProps?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">
        Nothing recorded in this slice. Try a wider date range or clear filters.
      </div>
    );
  }
  return (
    <>
      <div className="divide-y divide-border md:hidden">
        {rows.map((row) => {
          const props = Object.entries(parseProps(row.props)).filter(([, value]) => value !== "" && value !== null);
          return (
            <div key={row.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={`/visits/${row.visitId}`}
                  prefetch={false}
                  className="shrink-0 text-[13px] text-muted-foreground hover:text-foreground hover:underline"
                  title={formatDateTime(row.ts, tz)}
                >
                  {formatClock(row.ts, tz)}
                  <span className="ml-2 text-faint">{formatRelative(row.ts, now)}</span>
                </Link>
                <Link href={`/people/${row.personId}`} prefetch={false} className="min-w-0 truncate text-[13px] text-foreground hover:text-brand-text">
                  {row.email || <span className="text-muted-foreground">Anonymous {row.personId.slice(0, 6)}</span>}
                </Link>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="break-words text-[13px] font-medium text-foreground [overflow-wrap:anywhere]">
                  {row.kind === "event" ? row.name : "pageview"}
                </span>
                <span className="break-words text-[13px] text-muted-foreground [overflow-wrap:anywhere]" title={row.title || row.path}>
                  {row.path || "/"}
                </span>
              </div>
              {showProps && props.length > 0 ? (
                <p className="mt-1 whitespace-normal break-words text-[13px] text-faint">
                  {props.map(([key, value]) => `${key}=${String(value)}`).join(", ")}
                </p>
              ) : null}
              <p className="mt-1 whitespace-normal break-words text-[13px] text-faint">
                {row.source}, {[row.browser, row.os, row.country].filter(Boolean).join(" ") || "unknown"}
              </p>
              <Link
                href={`/visits/${row.visitId}`}
                prefetch={false}
                className="mt-1 inline-block text-[13px] text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground"
              >
                Visit {row.visitId.slice(0, 8)}
              </Link>
            </div>
          );
        })}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className={compact ? "wm-table w-full min-w-[480px] text-left text-[13px]" : "wm-table w-full min-w-[760px] text-left text-[13px]"}>
          <thead>
            <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Who</th>
              <th className="px-4 py-3 font-medium">Activity</th>
              {compact ? null : <th className="px-4 py-3 font-medium">Source / device</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const props = Object.entries(parseProps(row.props)).filter(([, value]) => value !== "" && value !== null);
              return (
                <tr key={row.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-[13px] text-muted-foreground" title={formatDateTime(row.ts, tz)}>
                    <Link href={`/visits/${row.visitId}`} prefetch={false} className="hover:text-foreground hover:underline">
                      {formatClock(row.ts, tz)}
                      <span className="ml-2 text-faint">{formatRelative(row.ts, now)}</span>
                    </Link>
                  </td>
                  <td className="max-w-[220px] px-4 py-3">
                    <Link href={`/people/${row.personId}`} prefetch={false} className="break-words text-[13px] text-foreground hover:text-brand-text [overflow-wrap:anywhere]">
                      {row.email || <span className="text-muted-foreground">Anonymous {row.personId.slice(0, 6)}</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="break-words text-[13px] font-medium text-foreground [overflow-wrap:anywhere]">
                        {row.kind === "event" ? row.name : "pageview"}
                      </span>
                      <span className="break-words text-[13px] text-muted-foreground [overflow-wrap:anywhere]" title={row.title || row.path}>
                        {row.path || "/"}
                      </span>
                    </div>
                    {showProps && props.length > 0 ? (
                      <p className="mt-1 whitespace-normal break-words text-[13px] text-faint">
                        {props.map(([key, value]) => `${key}=${String(value)}`).join(", ")}
                      </p>
                    ) : null}
                  </td>
                  {compact ? null : (
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-muted-foreground">
                      {row.source}
                      <span className="text-faint">, {[row.browser, row.os, row.country].filter(Boolean).join(" ") || "unknown"}</span>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function BreakdownGrid({
  breakdowns,
  basePath = "/",
  days,
  params,
}: {
  breakdowns: {
    sources: BreakdownRow[];
    devices: BreakdownRow[];
    countries: BreakdownRow[];
    browsers: BreakdownRow[];
    os: BreakdownRow[];
    entryPages: BreakdownRow[];
    exitPages: BreakdownRow[];
    campaigns: BreakdownRow[];
  };
  basePath?: string;
  days?: number;
  params?: Record<string, string | number | undefined>;
}) {
  const linkFor = (param: string) => (key: string) => {
    if (!days) return basePath;
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(params ?? {})) {
      if (value !== undefined && value !== "" && name !== param) search.set(name, String(value));
    }
    search.set("range", String(days));
    search.set(param, key);
    return `${basePath}?${search.toString()}`;
  };
  const cards: { title: string; rows: BreakdownRow[]; param: string; limit?: number }[] = [
    { title: "Traffic sources", rows: breakdowns.sources, param: "source" },
    { title: "Devices", rows: breakdowns.devices, param: "device" },
    { title: "Countries", rows: breakdowns.countries, param: "country" },
    { title: "Browsers", rows: breakdowns.browsers, param: "browser" },
    { title: "Entry pages", rows: breakdowns.entryPages, param: "path" },
    { title: "Exit pages", rows: breakdowns.exitPages, param: "path" },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => (
        <section key={card.title} className="rounded-lg border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-foreground">{card.title}</h3>
            <span className="text-xs text-faint">visits</span>
          </div>
          <BarList rows={card.rows} unit="visits" limit={card.limit ?? 7} link={linkFor(card.param)} />
        </section>
      ))}
    </div>
  );
}

import Link from "next/link";
import type { AnalyticsFilters, FilterOptions, RangeDays } from "@/lib/analytics";
import { filterQuery, queryString } from "@/lib/analytics";
import { FilterChip } from "./controls";

const FILTER_LABELS: Record<string, string> = {
  path: "page",
  source: "source",
  device: "device",
  browser: "browser",
  os: "OS",
  country: "country",
  event: "event",
  utm: "utm",
  identified: "person",
};

function buildHref(basePath: string, days: RangeDays, filters: AnalyticsFilters, extra: Record<string, string | undefined>, drop?: string) {
  const nextFilters: AnalyticsFilters = { ...filters };
  if (drop && drop in nextFilters) delete nextFilters[drop as keyof AnalyticsFilters];
  const params: Record<string, string | number | undefined> = { range: days, ...filterQuery(nextFilters) };
  for (const [key, value] of Object.entries(extra)) {
    if (value) params[key] = value;
  }
  return `${basePath}${queryString(params)}`;
}

function Select({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-faint">
      {label}
      <select name={name} defaultValue={value ?? ""} className="wm-control">
        <option value="">Any</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FilterBar({
  basePath,
  days,
  filters,
  options,
  extra = {},
}: {
  basePath: string;
  days: RangeDays;
  filters: AnalyticsFilters;
  options: FilterOptions;
  extra?: Record<string, string | undefined>;
}) {
  const active = Object.entries(filterQuery(filters));
  return (
    <div className="rounded-lg border border-border bg-card">
      <details open={active.length > 0} className="group">
        <summary className="flex h-10 cursor-pointer list-none items-center justify-between gap-3 px-4">
          <span className="inline-flex items-center gap-2 text-[13px] font-medium text-foreground">
            <FilterGlyph />
            Filters
            {active.length > 0 ? (
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-2 text-xs font-semibold text-brand-foreground">
                {active.length}
              </span>
            ) : null}
          </span>
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="group-open:hidden">Add filter</span>
            <span className="hidden group-open:inline">Hide filters</span>
            <svg viewBox="0 0 16 16" className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true">
              <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </summary>
        {active.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
            {active.map(([key, value]) => (
              <FilterChip
                key={key}
                label={FILTER_LABELS[key] ?? key}
                value={value}
                removeHref={buildHref(basePath, days, filters, extra, key)}
              />
            ))}
            <Link
              href={`${basePath}${queryString({ range: days, ...extra })}`}
              prefetch={false}
              className="ml-1 text-xs text-faint underline-offset-2 hover:text-foreground hover:underline"
            >
              Clear all
            </Link>
          </div>
        ) : null}
        <form action={basePath} method="get" className="border-t border-border p-4">
          <input type="hidden" name="range" value={days} />
          {Object.entries(extra).map(([key, value]) =>
            value ? <input key={key} type="hidden" name={key} value={value} /> : null
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <Select
              name="source"
              label="Source"
              value={filters.source}
              options={options.sources.map((value) => ({ value, label: value }))}
            />
            <Select
              name="device"
              label="Device"
              value={filters.device}
              options={options.devices.map((value) => ({ value, label: value }))}
            />
            <Select
              name="browser"
              label="Browser"
              value={filters.browser}
              options={options.browsers.map((value) => ({ value, label: value }))}
            />
            <Select
              name="os"
              label="OS"
              value={filters.os}
              options={options.os.map((value) => ({ value, label: value }))}
            />
            <Select
              name="country"
              label="Country"
              value={filters.country}
              options={options.countries.map((value) => ({ value, label: value }))}
            />
            <Select
              name="path"
              label="Page"
              value={filters.path}
              options={options.pages.map((page) => ({ value: page.path, label: page.path }))}
            />
            <Select
              name="event"
              label="Event"
              value={filters.event}
              options={options.events.map((event) => ({ value: event.name, label: event.name }))}
            />
            <Select
              name="identified"
              label="Person"
              value={filters.identified}
              options={[
                { value: "yes", label: "Identified (email)" },
                { value: "no", label: "Anonymous only" },
              ]}
            />
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
              <button type="submit" className="wm-button wm-button-primary">
                Apply filters
              </button>
              <Link href={`${basePath}${queryString({ range: days, ...extra })}`} prefetch={false} className="wm-button">
                Reset
              </Link>
            </div>
          </div>
        </form>
      </details>
    </div>
  );
}

function FilterGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" className="size-4 text-faint" aria-hidden="true">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}

import Link from "next/link";
import { ExportLinks, Segmented } from "@/components/controls";
import { FilterBar } from "@/components/filters";
import { Chip, EmptyState, Panel, ShareBar } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
import { Shell } from "@/components/shell";
import {
  encodeFunnelStep,
  filterQuery,
  getFilterOptions,
  getRange,
  parseDays,
  parseFilters,
  parseFunnelSteps,
  queryString,
  runFunnel,
  siteTimeZone,
  type SearchParams,
} from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { formatNumber, formatRelative, formatSeconds } from "@/lib/format";
import { requireOwner } from "@/lib/session";
import { Icon } from "@/components/icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Funnels" };

const PRESETS: { key: string; label: string; steps: string }[] = [
  {
    key: "waitlist",
    label: "Postbox waitlist",
    steps: "page:/postbox/,event:waitlist-view,event:waitlist-submit,event:waitlist-signup,event:waitlist-pay",
  },
  {
    key: "signup",
    label: "Any waitlist",
    steps: "event:waitlist-view,event:waitlist-submit,event:waitlist-signup",
  },
  {
    key: "read",
    label: "Post read depth",
    steps: "page:/blog/,event:scroll-50,event:scroll-90,event:time-60",
  },
  {
    key: "outbound",
    label: "Outbound click",
    steps: "page:/,event:outbound",
  },
];

export default async function FunnelsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireOwner();
  const params = await searchParams;
  const days = parseDays(params.range);
  const filters = parseFilters(params);
  const steps = parseFunnelSteps(params.steps);
  const tz = siteTimeZone();
  const now = Date.now();
  const range = getRange(days, now, tz);
  const db = getDb();
  const options = getFilterOptions(db);
  const result = steps.length > 0 ? runFunnel(db, range, filters, steps) : null;
  const stepsParam = steps.map(encodeFunnelStep).join(",");
  const stepSuggestions = [
    ...options.pages.slice(0, 60).map((page) => `page:${page.path}`),
    ...options.events.slice(0, 60).map((event) => `event:${event.name}`),
  ];
  const inputs = Array.from({ length: Math.max(5, steps.length) }, (_, index) => steps[index] ? encodeFunnelStep(steps[index]) : "");

  return (
    <Shell
      current="/funnels"
      title="Funnels"
      subtitle="Ordered steps per person inside the date range. Build any sequence of pageviews and tracked actions; steps must happen in order."
      actions={
        <>
          <RangeTabs days={days} basePath="/funnels" params={{ steps: stepsParam, ...filterQuery(filters) }} />
          <ExportLinks datasets={[{ dataset: "visits", label: "Visits" }]} params={{ range: days, ...filterQuery(filters) }} />
        </>
      }
    >
      <FilterBar basePath="/funnels" days={days} filters={filters} options={options} extra={{ steps: stepsParam }} />

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Panel title="Build a funnel" meta="up to 8 steps">
          <form action="/funnels" method="get" className="space-y-3">
            <input type="hidden" name="range" value={days} />
            {Object.entries(filterQuery(filters)).map(([key, value]) => (
              <input key={key} type="hidden" name={key} value={value} />
            ))}
            <div className="space-y-2">
              {inputs.map((value, index) => (
                <label key={index} className="flex items-center gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 text-xs text-faint">
                    {index + 1}
                  </span>
                  <input
                    name="steps"
                    list="funnel-steps"
                    defaultValue={value}
                    placeholder={index === 0 ? "page:/postbox/" : "event:waitlist-signup"}
                    className="wm-control text-xs"
                  />
                </label>
              ))}
            </div>
            <datalist id="funnel-steps">
              {stepSuggestions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="submit" className="wm-button wm-button-primary">
                Run funnel
              </button>
              <Link href={`/funnels${queryString({ range: days, ...filterQuery(filters) })}`} prefetch={false} className="wm-button">
                Clear steps
              </Link>
            </div>
            <p className="text-xs leading-4 text-faint">
              Format: <span className="text-muted-foreground">page:/path</span> or{" "}
              <span className="text-muted-foreground">event:name</span>. Empty rows are ignored. Conversion is counted once per
              person, in step order.
            </p>
          </form>
        </Panel>

        <Panel title="Presets" meta="one click to load">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const active = stepsParam === preset.steps;
              return (
                <Link
                  key={preset.key}
                  href={`/funnels${queryString({ range: days, steps: preset.steps, ...filterQuery(filters) })}`}
                  prefetch={false}
                  className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors ${
                    active ? "border-brand/50 bg-brand/12 text-brand-text" : "border-border bg-surface text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon name="funnels" className="size-3.5" />
                  {preset.label}
                </Link>
              );
            })}
          </div>
          <div className="mt-4 rounded-md border border-border bg-surface p-3">
            <p className="text-xs font-medium text-foreground">How to read it</p>
            <ul className="mt-2 space-y-1 text-xs leading-4 text-muted-foreground">
              <li>Step count is distinct people who reached that step after matching all earlier steps.</li>
              <li>Step-to-step % falls when people skip or take actions in a different order.</li>
              <li>Average time shows seconds from the previous step, not from the start.</li>
            </ul>
          </div>
          <p className="mt-3 text-xs text-faint">
            Ready-made business funnels live on{" "}
            <Link href="/business" className="text-foreground underline decoration-border underline-offset-2 hover:text-brand-text">
              Business
            </Link>
            . Counts come from tracked events, so visitors with JS blocked are absent.
          </p>
        </Panel>
      </div>

      {result ? (
        <>
          <div className="mt-4 grid gap-4">
            <Panel title="Funnel" meta={`${result.steps.length} steps, ${days === 1 ? "today" : `last ${days} days`}`}>
              <div className="mb-4 flex items-baseline gap-2">
                <span className="font-sans text-[28px] font-semibold leading-none tracking-tight text-foreground tabular-nums">
                  {result.overall}%
                </span>
                <span className="text-xs text-muted-foreground">overall conversion from step 1 to step {result.steps.length}</span>
              </div>
              <ol className="space-y-4">
                {result.steps.map((step, index) => {
                  const top = Math.max(1, result.steps[0]?.count ?? 1);
                  return (
                    <li key={`${step.kind}:${step.value}`}>
                      <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 text-xs text-faint">{index + 1}</span>
                          <Chip tone={step.kind === "page" ? "muted" : "info"}>{step.kind === "page" ? "page" : "event"}</Chip>
                          <span className="min-w-0 break-words text-xs font-medium text-foreground">{step.value}</span>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pl-5 text-xs tabular-nums sm:pl-0">
                          <span className="font-semibold text-foreground">{formatNumber(step.count)}</span>
                          <span className="text-muted-foreground">{step.fromStart}% of start</span>
                          {index > 0 ? (
                            <span className={step.fromPrev >= 60 ? "text-positive" : step.fromPrev < 30 ? "text-negative" : "text-muted-foreground"}>
                              {step.fromPrev}% from prev
                            </span>
                          ) : (
                            <span className="text-faint">entry</span>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <ShareBar value={Math.round((step.count / top) * 100)} className="h-2" />
                        <span className="w-20 shrink-0 text-right text-xs text-faint">
                          {index === 0 ? "entry step" : step.avgSecondsFromPrev !== null ? `avg ${formatSeconds(step.avgSecondsFromPrev)}` : "not timed"}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Panel>

            <Panel title="Completed" meta={`${result.people.length} people reached the last step`} bodyClassName="p-0">
              {result.people.length === 0 ? (
                <div className="p-4">
                  <EmptyState title="No one completed every step">
                    Loosen the funnel, widen the range, or check that the event names exist in Events. Order matters: each step must
                    happen after the previous one.
                  </EmptyState>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-border md:hidden">
                    {result.people.map((person) => (
                      <li key={person.personId} className="px-4 py-3">
                        <Link
                          href={`/people/${person.personId}`}
                          prefetch={false}
                          className="block break-words text-[13px] text-foreground hover:text-brand-text [overflow-wrap:anywhere]"
                        >
                          {person.email || <span className="text-muted-foreground">Anonymous {person.personId.slice(0, 8)}</span>}
                        </Link>
                        <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>Time in funnel {formatSeconds(person.seconds)}</span>
                          <span>Completed {formatRelative(person.completedAt, now)}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="hidden overflow-x-auto md:block">
                  <table className="wm-table w-full min-w-[360px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-border text-xs">
                        <th className="px-4 py-3">Person</th>
                        <th className="px-4 py-3 text-right">Time in funnel</th>
                        <th className="px-4 py-3 text-right">Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {result.people.map((person) => (
                        <tr key={person.personId}>
                          <td className="px-4 py-3">
                            <Link href={`/people/${person.personId}`} prefetch={false} className="text-foreground hover:text-brand-text">
                              {person.email || <span className="text-muted-foreground">Anonymous {person.personId.slice(0, 8)}</span>}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-muted-foreground">{formatSeconds(person.seconds)}</td>
                          <td className="px-4 py-3 text-right text-xs text-faint">{formatRelative(person.completedAt, now)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </>
              )}
            </Panel>
          </div>
        </>
      ) : (
        <div className="mt-4">
          <EmptyState
            title="Pick a preset or enter steps to run a funnel"
            action={
              <Link
                href={`/funnels${queryString({ range: days, steps: PRESETS[0].steps, ...filterQuery(filters) })}`}
                prefetch={false}
                className="wm-button wm-button-primary"
              >
                Run Postbox waitlist funnel
              </Link>
            }
          >
            A funnel shows how many distinct people move from one step to the next inside the selected period. Use{" "}
            <span className="text-foreground">page:/path</span> for a pageview and{" "}
            <span className="text-foreground">event:name</span> for a tracked action.
          </EmptyState>
        </div>
      )}
    </Shell>
  );
}

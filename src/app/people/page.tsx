import Link from "next/link";
import { ExportLinks, Segmented } from "@/components/controls";
import { Icon } from "@/components/icon";
import { Chip, MetricRail, Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { getDb } from "@/lib/db";
import { formatNumber, formatRelative } from "@/lib/format";
import { getPeople } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; stage?: string }>;
}) {
  await requireOwner();
  const params = await searchParams;
  const q = params.q ?? "";
  const stageFilter = (params.stage ?? "").trim();
  const all = getPeople(getDb(), q);
  const stages = [...new Set(all.map((person) => person.stage || "new"))].sort();
  const people = stageFilter ? all.filter((person) => (person.stage || "new") === stageFilter) : all;
  const known = all.filter((person) => person.email).length;
  const active7d = all.filter((person) => Date.now() - person.lastSeen < 7 * 24 * 60 * 60 * 1000).length;

  const stageHref = (stage: string) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (stage && stage !== "all") search.set("stage", stage);
    const text = search.toString();
    return text ? `/people?${text}` : "/people";
  };

  return (
    <Shell
      current="/people"
      title="People"
      subtitle="One row per person. An identified email links their browsers into one timeline; anonymous people stay one person per browser."
      actions={<ExportLinks datasets={[{ dataset: "people", label: "People" }]} params={{ q }} />}
    >
      <MetricRail
        cols={4}
        items={[
          { label: "People", value: formatNumber(all.length), hint: "capped at newest 200" },
          { label: "Identified", value: formatNumber(known), hint: "have an email on file" },
          { label: "Anonymous", value: formatNumber(all.length - known), hint: "browser-scoped identity only" },
          { label: "Active 7d", value: formatNumber(active7d), hint: "last seen in the last week" },
        ]}
      />

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <form action="/people" method="get" className="flex w-full gap-2 sm:max-w-md">
          {stageFilter ? <input type="hidden" name="stage" value={stageFilter} /> : null}
          <div className="relative min-w-0 flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              type="search"
              name="q"
              defaultValue={q}
              aria-label="Search people"
              placeholder="Search email or person id"
              className="wm-control wm-search"
            />
          </div>
          <button type="submit" className="wm-button">
            Search
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            items={[
              { label: "All stages", href: stageHref("all"), active: stageFilter === "", count: String(all.length) },
              ...stages.map((stage) => ({
                label: stage,
                href: stageHref(stage),
                active: stageFilter === stage,
                count: String(all.filter((person) => (person.stage || "new") === stage).length),
              })),
            ]}
          />
        </div>
      </div>

      <Panel className="mt-4" title="All people" meta={`${formatNumber(people.length)} shown, newest activity first`} bodyClassName="p-0">
        {people.length === 0 ? (
          <p className="p-6 text-[13px] text-muted-foreground">{q ? `No one matches "${q}".` : "No people tracked yet."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="wm-table w-full min-w-[860px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-4 py-3">Person</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Devices</th>
                  <th className="px-4 py-3 text-right">Visits</th>
                  <th className="px-4 py-3 text-right">Pageviews</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                  <th className="px-4 py-3">Country</th>
                  <th className="px-4 py-3 text-right">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {people.map((person) => (
                  <tr key={person.id}>
                    <td className="px-4 py-3">
                      <Link href={`/people/${person.id}`} prefetch={false} className="inline-flex items-center gap-2 font-medium text-foreground hover:text-brand-text">
                        {person.email || <span className="font-normal text-muted-foreground">Anonymous</span>}
                        <span className="text-xs font-normal text-faint">{person.id.slice(0, 8)}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Chip tone={person.stage ? "brand" : "muted"}>{person.stage || "new"}</Chip>
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">{person.devices}</td>
                    <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-foreground">{formatNumber(person.visits)}</td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">{formatNumber(person.pageviews)}</td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">{formatNumber(person.events)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{person.country || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted-foreground" title={new Date(person.lastSeen).toISOString()}>
                      {formatRelative(person.lastSeen)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Shell>
  );
}

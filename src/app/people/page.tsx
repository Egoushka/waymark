import Link from "next/link";
import { Icon } from "@/components/icon";
import { Chip, Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { formatNumber, formatRelative } from "@/lib/format";
import { getDb } from "@/lib/db";
import { getPeople } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireOwner();
  const { q = "" } = await searchParams;
  const people = getPeople(getDb(), q);
  const known = people.filter((person) => person.email).length;

  return (
    <Shell current="/people" title="People" subtitle="One row per person. An identified email links their browsers into one timeline.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <form action="/people" method="get" className="relative w-full sm:max-w-sm">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Search people"
            placeholder="Search email or id"
            className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-brand"
          />
        </form>
        <p className="font-mono text-xs text-muted-foreground">
          {formatNumber(people.length)} shown · {formatNumber(known)} identified
        </p>
      </div>

      <Panel className="mt-5" title="All people" meta="newest first" bodyClassName="p-0">
        {people.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">{q ? "No one matches that search." : "No people tracked yet."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="wm-table w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-5 py-2.5 font-medium">Person</th>
                  <th className="px-5 py-2.5 text-right font-medium">Devices</th>
                  <th className="px-5 py-2.5 text-right font-medium">Visits</th>
                  <th className="px-5 py-2.5 text-right font-medium">Pages</th>
                  <th className="px-5 py-2.5 text-right font-medium">Actions</th>
                  <th className="px-5 py-2.5 font-medium">Country</th>
                  <th className="px-5 py-2.5 text-right font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {people.map((person) => (
                  <tr key={person.id}>
                    <td className="px-5 py-3">
                      <Link href={`/people/${person.id}`} className="inline-flex items-center gap-2 font-medium text-foreground hover:text-brand-text">
                        {person.email || <span className="font-normal text-muted-foreground">Anonymous</span>}
                        <span className="font-mono text-[11px] text-muted-foreground">{person.id.slice(0, 8)}</span>
                        {person.stage ? <Chip tone="brand">{person.stage}</Chip> : null}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs">{person.devices}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs">{formatNumber(person.visits)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs">{formatNumber(person.pageviews)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs">{formatNumber(person.events)}</td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{person.country || "—"}</td>
                    <td className="px-5 py-3 text-right text-xs text-muted-foreground">{formatRelative(person.lastSeen)}</td>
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

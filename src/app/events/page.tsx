import Link from "next/link";
import { RangeTabs } from "@/components/range-tabs";
import { Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { formatDateTime, formatRelative } from "@/lib/format";
import { getDb } from "@/lib/db";
import { getEventSummary, parseProps } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Events" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireOwner();
  const { range } = await searchParams;
  const days = [7, 30, 90].includes(Number(range)) ? Number(range) : 30;
  const { summary, recent } = getEventSummary(getDb(), days);

  return (
    <Shell
      current="/events"
      title="Events"
      subtitle="Tracked actions from your site: form submits, filters, downloads, outbound clicks."
      actions={<RangeTabs days={days} basePath="/events" />}
    >
      <Panel title="Event names" meta={`last ${days} days`}>
        {summary.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events yet. Use data-wm-event on an element or window.waymark.track(name, props).</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {summary.map((event) => (
              <div key={event.name} className="rounded-md border border-border bg-background/40 p-4">
                <p className="truncate font-mono text-xs text-brand-text">{event.name}</p>
                <p className="mt-2 font-mono text-2xl font-semibold leading-none text-foreground">{event.count}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {event.people} people · last {formatRelative(event.lastSeen)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="mt-5" title="Recent events" meta="last 100" bodyClassName="p-0">
        {recent.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="wm-table w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs">
                  <th className="px-5 py-2.5 font-medium">Event</th>
                  <th className="px-5 py-2.5 font-medium">Person</th>
                  <th className="px-5 py-2.5 font-medium">Page</th>
                  <th className="px-5 py-2.5 font-medium">Props</th>
                  <th className="px-5 py-2.5 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recent.map((event) => {
                  const props = Object.entries(parseProps(event.props)).filter(([, value]) => value !== "" && value !== null);
                  return (
                    <tr key={event.id}>
                      <td className="px-5 py-3 font-mono text-xs text-foreground">{event.name}</td>
                      <td className="px-5 py-3">
                        <Link href={`/people/${event.personId}`} className="text-foreground hover:text-brand-text">
                          {event.email || `Anonymous ${event.personId.slice(0, 6)}`}
                        </Link>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{event.path}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-muted-foreground">
                        {props.length ? props.map(([key, value]) => `${key}=${String(value)}`).join(" · ") : "—"}
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-muted-foreground" title={formatDateTime(event.ts)}>
                        {formatRelative(event.ts)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Shell>
  );
}

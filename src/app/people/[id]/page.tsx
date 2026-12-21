import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { Chip, MetricRail, Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { getDb } from "@/lib/db";
import { formatDateTime, formatDuration, formatNumber, formatRelative, identityLabel } from "@/lib/format";
import { getPerson, parseProps, personLabel } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Person" };

function deviceIcon(device: string): "monitor" | "tablet" | "mobile" {
  if (device === "mobile") return "mobile";
  if (device === "tablet") return "tablet";
  return "monitor";
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const data = getPerson(getDb(), id);
  if (!data) notFound();

  const email = data.identities.find((identity) => identity.kind === "email")?.value ?? "";
  const pageviews = data.events.filter((event) => event.kind === "pageview").length;
  const actions = data.events.filter((event) => event.kind === "event").length;

  return (
    <Shell
      current="/people"
      title={personLabel(email, data.person.id)}
      titleClassName="text-[20px] sm:text-[28px]"
      subtitle={`${data.visitors.length} device${data.visitors.length === 1 ? "" : "s"}. First seen ${formatDateTime(data.person.firstSeen)}, last seen ${formatRelative(data.person.lastSeen)}.`}
      actions={
        <>
          <Link href="/people" className="wm-button">
            <Icon name="arrow-left" className="size-3.5" />
            People
          </Link>
        </>
      }
    >
      <MetricRail
        cols={5}
        items={[
          { label: "Devices", value: String(data.visitors.length), hint: "linked browsers" },
          { label: "Visits", value: formatNumber(data.visits.length), hint: "last 50 sessions" },
          { label: "Pageviews", value: formatNumber(pageviews), hint: "from last 200 events" },
          { label: "Actions", value: formatNumber(actions), hint: "tracked events" },
          { label: "Stage", value: data.person.stage || "new", hint: "set by write tools" },
        ]}
      />

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
        <Panel title="Activity" meta="Last 200 events, newest first" bodyClassName="p-0">
          {data.events.length === 0 ? (
            <p className="p-5 text-[13px] text-muted-foreground">No activity recorded for this person.</p>
          ) : (
            <ol className="divide-y divide-border">
              {data.events.map((event) => {
                const props = Object.entries(parseProps(event.props)).filter(([, value]) => value !== "" && value !== null);
                return (
                  <li key={event.id} className="flex gap-3 px-4 py-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 text-muted-foreground">
                      <Icon name={event.kind === "event" ? "spark" : "eye"} className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-[13px] text-foreground">
                          {event.kind === "event" ? (
                            <Link href={`/events/detail?name=${encodeURIComponent(event.name)}`} prefetch={false} className="font-medium hover:text-brand-text">
                              {event.name}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">Pageview</span>
                          )}{" "}
                          <span className="text-xs text-muted-foreground">{event.path || "/"}</span>
                        </p>
                        <span className="text-xs text-faint" title={formatDateTime(event.ts)}>
                          {formatRelative(event.ts)}
                        </span>
                      </div>
                      {event.title ? <p className="mt-0.5 truncate text-xs text-faint">{event.title}</p> : null}
                      {props.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {props.map(([key, value]) => (
                            <Chip key={key} tone="muted">
                              {key}: {typeof value === "object" ? JSON.stringify(value) : String(value)}
                            </Chip>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>

        <div className="grid content-start gap-4">
          <Panel title="Lead status" meta="notes from write tools">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-faint">Stage</span>
              <Chip tone={data.person.stage ? "brand" : "muted"}>{data.person.stage || "new"}</Chip>
            </div>
            <div className="mt-4 border-t border-border pt-3">
              <p className="text-xs text-faint">Notes</p>
              {data.notes.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted-foreground">No notes yet.</p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {data.notes.map((note) => (
                    <li key={note.id}>
                      <p className="whitespace-pre-wrap text-[13px] text-foreground">{note.body}</p>
                      <p className="mt-1 text-xs text-faint" title={formatDateTime(note.createdAt)}>
                        {formatRelative(note.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>

          <Panel title="Identity" meta="how rows merge">
            {data.identities.length === 0 ? (
              <p className="text-[13px] leading-5 text-muted-foreground">
                No email yet. Identify from a form or call <span className="text-xs text-foreground">waymark.identify(email)</span>.
              </p>
            ) : (
              <ul className="space-y-3">
                {data.identities.map((identity) => (
                  <li key={`${identity.kind}:${identity.value}`} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-faint">{identityLabel(identity.kind)}</p>
                      <p className="break-words text-[13px] text-foreground [overflow-wrap:anywhere]">{identity.value}</p>
                    </div>
                    <Chip tone="positive">linked</Chip>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 border-t border-border pt-3 text-xs text-faint">person {data.person.id}</p>
          </Panel>

          <Panel title="Visits" meta="click for timeline" bodyClassName="p-0">
            {data.visits.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No visits recorded.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.visits.map((visit) => (
                  <li key={visit.id} className="px-4 py-3">
                    <Link href={`/visits/${visit.id}`} prefetch={false} className="group block">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-xs text-foreground group-hover:text-brand-text">{visit.entryPath || "/"}</span>
                        <span className="shrink-0 text-xs text-faint">{formatRelative(visit.lastAt)}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDuration(visit.startedAt, visit.lastAt)}, {visit.pageviews} page{visit.pageviews === 1 ? "" : "s"}, {visit.events} action{visit.events === 1 ? "" : "s"}
                        {visit.referrerDomain ? `, from ${visit.referrerDomain}` : ""}
                        {visit.utmSource ? `, utm ${visit.utmSource}` : ""}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Devices" meta="linked browsers">
            <ul className="space-y-4">
              {data.visitors.map((visitor) => (
                <li key={visitor.id} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 text-muted-foreground">
                    <Icon name={deviceIcon(visitor.device)} className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-foreground">
                      {[visitor.browser, visitor.os].filter(Boolean).join(", ") || "unknown"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[visitor.screen, visitor.country, visitor.language, visitor.timezone].filter(Boolean).join(", ") || "no device details"}
                    </p>
                    <p className="mt-0.5 text-xs text-faint">
                      seen {formatRelative(visitor.lastSeen)} ({visitor.id.slice(0, 8)})
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </Shell>
  );
}

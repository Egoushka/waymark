import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { Chip, Panel, Stat } from "@/components/panel";
import { Shell } from "@/components/shell";
import { formatDateTime, formatDuration, formatNumber, formatRelative, identityLabel } from "@/lib/format";
import { getDb } from "@/lib/db";
import { getPerson, parseProps, personLabel } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Person" };

function deviceLabel(device: string): "monitor" | "tablet" | "mobile" {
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
      subtitle={`${data.visitors.length} device${data.visitors.length === 1 ? "" : "s"} · first seen ${formatDateTime(data.person.firstSeen)} · last seen ${formatRelative(data.person.lastSeen)}`}
      actions={
        <Link href="/people" className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground hover:text-foreground">
          <Icon name="arrow-left" className="size-4" />
          People
        </Link>
      }
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Devices" value={String(data.visitors.length)} />
        <Stat label="Visits" value={formatNumber(data.visits.length)} />
        <Stat label="Pageviews" value={formatNumber(pageviews)} />
        <Stat label="Actions" value={formatNumber(actions)} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.9fr)]">
        <Panel title="Activity" meta="last 200 events" bodyClassName="p-0">
          {data.events.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No activity.</p>
          ) : (
            <ol className="divide-y divide-border">
              {data.events.map((event) => {
                const props = Object.entries(parseProps(event.props)).filter(([, value]) => value !== "" && value !== null);
                return (
                  <li key={event.id} className="flex gap-3 px-5 py-3">
                    <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                      <Icon name={event.kind === "event" ? "spark" : "eye"} className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-sm text-foreground">
                          {event.kind === "event" ? <span className="font-medium">{event.name}</span> : <span className="text-muted-foreground">Pageview</span>}{" "}
                          <span className="font-mono text-xs text-muted-foreground">{event.path}</span>
                        </p>
                        <span className="text-xs text-muted-foreground" title={formatDateTime(event.ts)}>
                          {formatRelative(event.ts)}
                        </span>
                      </div>
                      {event.title ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{event.title}</p> : null}
                      {props.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {props.map(([key, value]) => (
                            <Chip key={key} tone="muted">
                              {key}: {String(value)}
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

        <div className="grid gap-5">
          <Panel title="Lead status" meta="set by write tools">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">Stage</span>
              <Chip tone={data.person.stage ? "brand" : "muted"}>{data.person.stage || "new"}</Chip>
            </div>
            <div className="mt-4 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">Notes</p>
              {data.notes.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No notes yet.</p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {data.notes.map((note) => (
                    <li key={note.id}>
                      <p className="whitespace-pre-wrap text-sm text-foreground">{note.body}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground" title={formatDateTime(note.createdAt)}>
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
              <p className="text-sm text-muted-foreground">No email yet. Identify from a form or call waymark.identify(email).</p>
            ) : (
              <ul className="space-y-3">
                {data.identities.map((identity) => (
                  <li key={`${identity.kind}:${identity.value}`} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{identityLabel(identity.kind)}</p>
                      <p className="truncate font-mono text-xs text-foreground">{identity.value}</p>
                    </div>
                    <Chip tone="brand">linked</Chip>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 border-t border-border pt-3 font-mono text-[11px] text-muted-foreground">person {data.person.id}</p>
          </Panel>

          <Panel title="Devices">
            <ul className="space-y-4">
              {data.visitors.map((visitor) => (
                <li key={visitor.id} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                    <Icon name={deviceLabel(visitor.device)} className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">
                      {visitor.browser} · {visitor.os}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[visitor.screen, visitor.country, visitor.language, visitor.timezone].filter(Boolean).join(" · ") || "no device details"}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      seen {formatRelative(visitor.lastSeen)} · {visitor.id.slice(0, 8)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Visits" meta="newest first" bodyClassName="p-0">
            <ul className="divide-y divide-border">
              {data.visits.map((visit) => (
                <li key={visit.id} className="px-5 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-mono text-xs text-foreground">{visit.entryPath}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(visit.lastAt)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDuration(visit.startedAt, visit.lastAt)} · {visit.pageviews} page{visit.pageviews === 1 ? "" : "s"} · {visit.events} action{visit.events === 1 ? "" : "s"}
                    {visit.referrerDomain ? ` · from ${visit.referrerDomain}` : ""}
                    {visit.utmSource ? ` · utm ${visit.utmSource}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </Shell>
  );
}

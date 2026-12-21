import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { Chip, Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { getVisitDetail, siteTimeZone } from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { formatClock, formatDateTime, formatRelative, formatSeconds } from "@/lib/format";
import { parseProps } from "@/lib/queries";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visit" };

export default async function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const data = getVisitDetail(getDb(), id);
  if (!data) notFound();
  const tz = siteTimeZone();
  const now = Date.now();
  const { visit, events, person, traits } = data;
  const traitEntries = Object.entries(traits).filter(([, value]) => value !== null && value !== "" && value !== undefined);
  const start = visit.startedAt;

  return (
    <Shell
      current="/visits"
      title={`Visit ${visit.id.slice(0, 8)}`}
      subtitle={`${formatDateTime(visit.startedAt, tz)}. ${formatSeconds(Math.round(visit.duration / 1000))} visit, ${visit.pageviews} pageviews, ${visit.events} actions.`}
      actions={
        <>
          <Link href={`/people/${person.id}`} prefetch={false} className="wm-button">
            <Icon name="people" className="size-3.5" />
            Person
          </Link>
          <Link href="/visits" className="wm-button">
            <Icon name="arrow-left" className="size-3.5" />
            Visits
          </Link>
        </>
      }
    >
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Panel title="Visitor" bodyClassName="p-4 sm:p-5">
          <dl className="space-y-3 text-[13px]">
            <Row label="Person">
              <Link href={`/people/${person.id}`} prefetch={false} className="text-foreground hover:text-brand-text">
                {visit.email || `Anonymous ${person.id.slice(0, 8)}`}
              </Link>
            </Row>
            <Row label="Stage">
              <Chip tone={person.stage ? "brand" : "muted"}>{person.stage || "new"}</Chip>
            </Row>
            <Row label="Device">{[visit.device, visit.browser, visit.os].filter(Boolean).join(", ") || "unknown"}</Row>
            <Row label="Screen">{visit.screen || "—"}</Row>
            <Row label="Country">{visit.country || "—"}</Row>
            <Row label="First seen">{formatRelative(person.firstSeen, now)}</Row>
            <Row label="Last seen">{formatRelative(person.lastSeen, now)}</Row>
          </dl>
          {traitEntries.length > 0 ? (
            <div className="mt-4 border-t border-border pt-3">
              <p className="text-xs text-faint">Traits collected on this visit</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {traitEntries.map(([key, value]) => (
                  <Chip key={key} tone="muted">
                    {key}: {typeof value === "object" ? JSON.stringify(value) : String(value)}
                  </Chip>
                ))}
              </div>
            </div>
          ) : null}
        </Panel>

        <Panel title="Attribution" bodyClassName="p-4 sm:p-5">
          <dl className="space-y-3 text-[13px]">
            <Row label="Referrer">{visit.referrerDomain || "Direct"}</Row>
            <Row label="Entry">{visit.entryPath || "/"}</Row>
            <Row label="Exit">{visit.exitPath || "/"}</Row>
            <Row label="UTM source">{visit.utmSource || "—"}</Row>
            <Row label="UTM medium">{visit.utmMedium || "—"}</Row>
            <Row label="UTM campaign">{visit.utmCampaign || "—"}</Row>
          </dl>
          <p className="mt-4 border-t border-border pt-3 break-all text-xs text-faint">{visit.id}</p>
        </Panel>
      </div>

      <Panel className="mt-4" title="Timeline" meta={`${events.length} events, offsets from visit start`} bodyClassName="p-0">
        <ol className="divide-y divide-border">
          {events.map((event, index) => {
            const props = Object.entries(parseProps(event.props)).filter(([, value]) => value !== "" && value !== null);
            const offset = Math.max(0, Math.round((event.ts - start) / 1000));
            return (
              <li key={event.id} className="flex gap-3 px-4 py-3">
                <div className="w-14 shrink-0 pt-0.5 text-right text-xs text-faint tabular-nums">+{offset}s</div>
                <div className="relative flex w-7 shrink-0 justify-center">
                  <span className="mt-0.5 flex size-6 items-center justify-center rounded-md border border-border bg-surface-2 text-muted-foreground">
                    <Icon name={event.kind === "event" ? "spark" : "eye"} className="size-3.5" />
                  </span>
                  {index < events.length - 1 ? <span className="absolute top-7 bottom-[-14px] w-px bg-border" aria-hidden="true" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 break-words text-[13px] text-foreground">
                      {event.kind === "event" ? (
                        <Link href={`/events/detail?name=${encodeURIComponent(event.name)}`} prefetch={false} className="font-medium hover:text-brand-text">
                          {event.name}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">Pageview</span>
                      )}{" "}
                      <span className="text-[13px] text-muted-foreground">{event.path || "/"}</span>
                    </p>
                    <span className="shrink-0 text-xs text-faint" title={formatDateTime(event.ts, tz)}>
                      {formatClock(event.ts, tz)}
                    </span>
                  </div>
                  {event.title ? <p className="mt-0.5 break-words text-xs text-faint">{event.title}</p> : null}
                  {event.referrer ? <p className="mt-0.5 break-words text-xs text-faint [overflow-wrap:anywhere]">from {event.referrer}</p> : null}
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
      </Panel>
    </Shell>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-xs text-faint">{label}</dt>
      <dd className="min-w-0 break-words text-right text-foreground [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

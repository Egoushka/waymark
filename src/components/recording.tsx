import Link from "next/link";
import type { RecordingStatus } from "@/lib/analytics";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { Chip, Panel } from "./panel";

export function RecordingStrip({ recording, now = Date.now() }: { recording: RecordingStatus; now?: number }) {
  const last = recording.lastEvent;
  const fresh = last !== null && now - last.ts < 60 * 60 * 1000;
  const quiet = last !== null && now - last.ts >= 24 * 60 * 60 * 1000;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Chip tone={recording.active ? "positive" : "warning"}>
        <span className="mr-2 inline-flex items-center">
          <span
            className={`inline-block size-1.5 rounded-full ${recording.active ? "bg-positive" : "bg-warning"} ${fresh ? "animate-pulse motion-reduce:animate-none" : ""}`}
          />
        </span>
        {recording.active ? "Recording" : "Quiet"}
      </Chip>
      {last ? (
        <span className="text-[13px] text-muted-foreground" title={formatDateTime(last.ts, recording.tz)}>
          Last event {formatRelative(last.ts, now)}:{" "}
          <span className="font-medium text-foreground">{last.kind === "pageview" ? "pageview" : last.name}</span> on{" "}
          <span className="text-foreground">{last.path || "/"}</span>
          {quiet ? " (site quiet over 24h)" : ""}
        </span>
      ) : (
        <span className="text-[13px] text-muted-foreground">No events recorded yet</span>
      )}
      <span className="text-[13px] text-muted-foreground">
        <span className="font-semibold text-foreground tabular-nums">{formatNumber(recording.eventsToday)}</span> events today
      </span>
    </div>
  );
}

export function RecordingPanel({ recording, now = Date.now() }: { recording: RecordingStatus; now?: number }) {
  const last = recording.lastEvent;
  return (
    <Panel title="Ingest" meta={<code>{recording.tz}</code>}>
      <RecordingStrip recording={recording} now={now} />
      <p className="mt-3 text-xs leading-5 text-faint">
        Owner sessions are excluded at ingest: the <code className="text-muted-foreground">wm_owner</code> cookie and
        {" "}<code className="text-muted-foreground">waymark-off=1</code> are dropped before storage. Low traffic can look like
        nothing is recording; this strip reads the database directly.
      </p>
      {last?.personId ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Latest:{" "}
          <Link href={`/people/${last.personId}`} className="font-medium text-foreground hover:text-brand-text">
            {last.email || `Anonymous ${last.personId.slice(0, 8)}`}
          </Link>{" "}
          on <code>{last.path || "/"}</code>
        </p>
      ) : null}
    </Panel>
  );
}

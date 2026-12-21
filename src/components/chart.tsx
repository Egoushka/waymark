import { cx } from "@/lib/cx";
import { ScrollEndX } from "./scroll-end";
import type { SeriesPoint } from "@/lib/analytics";

export type TrendMetric = "people" | "pageviews" | "visits" | "events";

const METRIC_LABEL: Record<TrendMetric, string> = {
  people: "People",
  pageviews: "Pageviews",
  visits: "Visits",
  events: "Actions",
};

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function TrendChart({
  series,
  prevSeries,
  metric,
  label,
  height = 260,
}: {
  series: SeriesPoint[];
  prevSeries?: SeriesPoint[];
  metric: TrendMetric;
  label?: string;
  height?: number;
}) {
  const width = 920;
  const pad = { left: 34, right: 12, top: 14, bottom: 26 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = series.map((point) => point[metric]);
  const prevValues = prevSeries?.map((point) => point[metric]) ?? [];
  const max = niceMax(Math.max(1, ...values, ...prevValues));
  const step = series.length <= 1 ? innerW : innerW / series.length;
  const x = (index: number) => pad.left + index * step + step / 2;
  const y = (value: number) => pad.top + innerH - (value / max) * innerH;
  const linePath = (list: number[]) =>
    list
      .map((value, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(value).toFixed(1)}`)
      .join(" ");
  const areaPath = `${linePath(values)} L ${x(values.length - 1).toFixed(1)} ${pad.top + innerH} L ${x(0).toFixed(1)} ${pad.top + innerH} Z`;
  const labelEvery = Math.max(1, Math.ceil(series.length / 7));
  const grid = [0, 0.5, 1];
  const hasPrev = prevSeries && prevSeries.length === series.length;

  return (
    <figure>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-1 w-4 rounded-full bg-series-1" />
            Current: {METRIC_LABEL[metric].toLowerCase()}
          </span>
          {hasPrev ? (
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-0 w-4 border-t-2 border-dashed border-series-2" />
              Previous period
            </span>
          ) : null}
        </div>
        <span className="text-xs text-faint">peak {Math.max(0, ...values)}</span>
      </div>
      <ScrollEndX className="mt-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={label ?? `${METRIC_LABEL[metric]} over ${series.length} buckets`}
          className="h-auto w-full min-w-[600px]"
        >
          {grid.map((ratio) => {
            const gy = pad.top + innerH - ratio * innerH;
            return (
              <g key={ratio}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={gy}
                  y2={gy}
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : "3 5"}
                />
                <text x={pad.left - 8} y={gy + 3.5} textAnchor="end" fill="var(--faint)" fontSize="13">
                  {Math.round(max * ratio)}
                </text>
              </g>
            );
          })}
          <path d={areaPath} fill="color-mix(in oklab, var(--series-1) 13%, transparent)" />
          <path d={linePath(values)} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {hasPrev ? (
            <path
              d={linePath(prevValues)}
              fill="none"
              stroke="var(--series-2)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity="0.85"
            />
          ) : null}
          {series.map((point, index) => (
            <g key={point.key}>
              {point[metric] > 0 ? (
                <circle
                  cx={x(index)}
                  cy={y(point[metric])}
                  r="3"
                  fill="var(--card)"
                  stroke="var(--series-1)"
                  strokeWidth="1.75"
                  data-point={`${point.label}: ${point[metric]} ${METRIC_LABEL[metric].toLowerCase()}${prevSeries?.[index] ? `, previous ${prevSeries[index][metric]}` : ""}`}
                />
              ) : null}
              {index % labelEvery === 0 || index === series.length - 1 ? (
                <text
                  x={x(index)}
                  y={height - 7}
                  textAnchor={index === 0 ? "start" : index === series.length - 1 ? "end" : "middle"}
                  fill="var(--muted-foreground)"
                  fontSize="13"
                >
                  {point.label}
                </text>
              ) : null}
            </g>
          ))}
        </svg>
      </ScrollEndX>
      <p className="mt-1 text-xs text-faint md:hidden">Scroll sideways to see the newest days.</p>
      <div className="sr-only">
        <table>
          <caption>{label ?? METRIC_LABEL[metric]}</caption>
          <thead>
            <tr>
              <th>Bucket</th>
              <th>{METRIC_LABEL[metric]}</th>
              {hasPrev ? <th>Previous</th> : null}
            </tr>
          </thead>
          <tbody>
            {series.map((point, index) => (
              <tr key={point.key}>
                <td>{point.label}</td>
                <td>{point[metric]}</td>
                {hasPrev ? <td>{prevSeries?.[index]?.[metric] ?? 0}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const width = 72;
  const height = 24;
  const max = Math.max(1, ...values);
  const step = values.length <= 1 ? width : width / (values.length - 1);
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${(height - (value / max) * (height - 4) - 2).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cx("h-6 w-[72px]", className)} aria-hidden="true">
      <polyline points={points} fill="none" stroke="var(--series-1)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Heatmap({ matrix, max, tz }: { matrix: number[][]; max: number; tz: string }) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const peak = Math.max(1, max);
  let peakDay = 0;
  let peakHour = 0;
  let peakCount = 0;
  matrix.forEach((row, dayIndex) =>
    row.forEach((count, hour) => {
      if (count > peakCount) {
        peakCount = count;
        peakDay = dayIndex;
        peakHour = hour;
      }
    })
  );
  return (
    <figure>
      <ScrollEndX className="overflow-x-auto">
        <div className="min-w-[520px]">
          <div className="grid grid-cols-[40px_repeat(24,minmax(0,1fr))] gap-1">
            <span />
            {Array.from({ length: 24 }, (_, hour) => (
              <span key={hour} className="text-center text-[13px] leading-5 text-muted-foreground tabular-nums">
                {hour % 6 === 0 ? String(hour).padStart(2, "0") : ""}
              </span>
            ))}
            {days.map((day, dayIndex) => (
              <div key={day} className="contents">
                <span className="pr-2 text-right text-[13px] leading-8 text-muted-foreground">{day}</span>
                {matrix[dayIndex].map((count, hour) => {
                  const intensity = count === 0 ? 0 : 0.22 + (count / peak) * 0.78;
                  return (
                    <span
                      key={hour}
                      title={`${day} ${String(hour).padStart(2, "0")}:00 ${tz}: ${count} events`}
                      className="block h-7 rounded-[4px] border border-border/70 sm:h-8"
                      style={{
                        background: count === 0 ? "var(--surface-2)" : `color-mix(in oklab, var(--series-2) ${Math.round(intensity * 100)}%, var(--surface-2))`,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </ScrollEndX>
      <p className="mt-1 text-xs text-faint md:hidden">Scroll sideways to see all 24 hours.</p>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span>
          Events by weekday and hour ({tz})
          {peakCount > 0 ? (
            <span className="text-faint">
              . Peak {days[peakDay]} {String(peakHour).padStart(2, "0")}:00 ({peakCount} events)
            </span>
          ) : null}
        </span>
        <span className="inline-flex items-center gap-2">
          less
          <span className="inline-flex gap-1">
            {[0.22, 0.45, 0.68, 0.86, 1].map((ratio) => (
              <span
                key={ratio}
                className="block size-3 rounded-[3px]"
                style={{ background: `color-mix(in oklab, var(--series-2) ${Math.round(ratio * 100)}%, var(--surface-2))` }}
              />
            ))}
          </span>
          more
        </span>
      </figcaption>
    </figure>
  );
}

export function MiniBars({ values, labels, className }: { values: number[]; labels?: string[]; className?: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className={cx("flex h-10 items-end gap-1", className)} aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          title={labels?.[index] ? `${labels[index]}: ${value}` : String(value)}
          className="min-w-[2px] flex-1 rounded-t-[2px] bg-series-2/80"
          style={{ height: `${Math.max(2, Math.round((value / max) * 100))}%` }}
        />
      ))}
    </div>
  );
}

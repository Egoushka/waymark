import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { formatPercent } from "@/lib/format";

export function Panel({
  title,
  meta,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("overflow-hidden rounded-lg border border-border bg-card", className)}>
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        <h2 className="text-[13px] font-semibold tracking-tight text-foreground">{title}</h2>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-xs text-faint">
          {meta ? <span>{meta}</span> : null}
          {action}
        </div>
      </header>
      <div className={bodyClassName ?? "p-4"}>{children}</div>
    </section>
  );
}

const CHIP_TONES = {
  neutral: "border-border bg-surface-2 text-muted-foreground",
  muted: "border-border bg-surface-2 text-muted-foreground",
  brand: "border-brand/35 bg-brand/12 text-brand-text",
  positive: "border-positive/35 bg-positive/12 text-positive",
  negative: "border-negative/35 bg-negative/12 text-negative",
  warning: "border-warning/35 bg-warning/12 text-warning",
  info: "border-info/35 bg-info/12 text-info",
} as const;

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof CHIP_TONES;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium leading-none",
        CHIP_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export type Metric = {
  label: string;
  value: string;
  hint?: string;
  delta?: number | null;
  deltaLabel?: string;
  invertDelta?: boolean;
  positive?: boolean;
  spark?: ReactNode;
  icon?: ReactNode;
};

function DeltaBadge({ delta, invert, deltaLabel }: { delta: number; invert?: boolean; deltaLabel?: string }) {
  const rounded = Math.round(delta);
  const flat = rounded === 0;
  const good = invert ? rounded < 0 : rounded > 0;
  return (
    <span
      className={cx(
        "inline-flex items-center text-xs font-medium tabular-nums",
        flat ? "text-faint" : good ? "text-positive" : "text-negative"
      )}
      title={deltaLabel ?? "vs previous period"}
    >
      {rounded > 0 ? "+" : ""}
      {rounded}%
    </span>
  );
}

function MetricCell({ metric, className }: { metric: Metric; className?: string }) {
  return (
    <div className={cx("bg-card p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{metric.label}</span>
        {metric.icon ? <span className="text-faint">{metric.icon}</span> : null}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <span className="font-sans text-[28px] font-semibold leading-none tracking-tight text-foreground tabular-nums">
          {metric.value}
        </span>
        {metric.spark ? <span className="shrink-0 opacity-90">{metric.spark}</span> : null}
      </div>
      {metric.delta !== undefined || metric.hint ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5 text-faint">
          {metric.delta !== undefined && metric.delta !== null ? (
            <DeltaBadge delta={metric.delta} invert={metric.invertDelta} deltaLabel={metric.deltaLabel} />
          ) : null}
          {metric.hint ? <span>{metric.hint}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

export function MetricRail({ items, cols = 5 }: { items: Metric[]; cols?: 2 | 3 | 4 | 5 }) {
  const grid =
    cols === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : cols === 3
        ? "grid-cols-1 sm:grid-cols-3"
        : cols === 4
          ? "grid-cols-2 xl:grid-cols-4"
          : "grid-cols-2 md:grid-cols-3 xl:grid-cols-5";
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-border">
      <div className={cx("grid gap-px", grid)}>
        {items.map((metric, index) => (
          <MetricCell
            key={metric.label}
            metric={metric}
            className={
              cols === 5 && items.length === 5 && index === items.length - 1
                ? "col-span-2 md:col-span-2 xl:col-span-1"
                : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  delta,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
  delta?: number | null;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {icon ? <span className="text-faint">{icon}</span> : null}
      </div>
      <div className="mt-3 font-sans text-[28px] font-semibold leading-none tracking-tight text-foreground tabular-nums">{value}</div>
      {delta !== undefined || hint ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-xs leading-5 text-faint">
          {delta !== undefined ? <DeltaBadge delta={delta ?? 0} /> : null}
          {hint ? <span>{hint}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface/40 px-6 py-10 text-center">
      <div className="flex size-9 items-center justify-center rounded-md border border-border bg-surface-2 text-faint">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-4">
          <path d="M4 18V8m5 10V5m5 13v-7m5 7V9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </div>
      <p className="mt-3 text-[13px] font-semibold text-foreground">{title}</p>
      {children ? <div className="mt-2 max-w-md text-xs leading-5 text-muted-foreground">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ShareBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-border", className)} aria-hidden="true">
      <div
        className="wm-bar h-full rounded-full bg-series-2"
        style={{ ["--w" as string]: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Percent({ value }: { value: number }) {
  return <span className="text-xs tabular-nums">{formatPercent(value, value % 1 === 0 ? 0 : 1)}</span>;
}

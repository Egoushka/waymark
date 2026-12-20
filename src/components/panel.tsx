import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Panel({
  title,
  meta,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("overflow-hidden rounded-lg border border-border bg-card", className)}>
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <h2 className="text-sm font-medium text-foreground">{title}</h2>
        {meta ? <div className="text-xs text-muted-foreground">{meta}</div> : null}
      </header>
      <div className={bodyClassName ?? "p-5"}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {icon ? <span className="text-muted-foreground">{icon}</span> : null}
      </div>
      <div className="mt-3 font-mono text-[30px] font-semibold leading-none tracking-tight text-foreground tabular-nums">{value}</div>
      {hint ? <p className="mt-2 text-xs text-muted-foreground">{hint}</p> : null}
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
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
        <IconMark />
      </div>
      <h2 className="mt-3 text-sm font-medium text-foreground">{title}</h2>
      {children ? <div className="mt-1.5 max-w-md text-sm text-muted-foreground">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

function IconMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" className="size-5">
      <path d="M4 19V5l16 7-16 7Z" strokeLinejoin="round" />
    </svg>
  );
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "muted" }) {
  const tones = {
    neutral: "border-border bg-muted text-foreground",
    brand: "border-brand/30 bg-brand/10 text-brand-text",
    muted: "border-transparent bg-muted/70 text-muted-foreground",
  };
  return <span className={cx("inline-flex h-6 items-center rounded-md border px-2 text-[11px] font-medium", tones[tone])}>{children}</span>;
}

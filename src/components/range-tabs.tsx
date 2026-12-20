import Link from "next/link";
import { cx } from "@/lib/cx";

const RANGES = [7, 30, 90] as const;

export function RangeTabs({ days, basePath = "/" }: { days: number; basePath?: string }) {
  return (
    <div className="inline-flex items-center rounded-md border border-border bg-card p-0.5" role="group" aria-label="Date range">
      {RANGES.map((value) => {
        const active = value === days;
        return (
          <Link
            key={value}
            href={`${basePath}?range=${value}`}
            prefetch={false}
            aria-current={active ? "true" : undefined}
            className={cx(
              "inline-flex h-7 items-center rounded-[5px] px-2.5 text-xs transition-colors",
              active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {value}d
          </Link>
        );
      })}
    </div>
  );
}

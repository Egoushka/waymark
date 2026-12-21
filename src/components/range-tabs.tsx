import Link from "next/link";
import { cx } from "@/lib/cx";

const RANGES: { value: number; label: string; title: string }[] = [
  { value: 1, label: "Today", title: "Today" },
  { value: 7, label: "7d", title: "Last 7 days" },
  { value: 30, label: "30d", title: "Last 30 days" },
  { value: 90, label: "90d", title: "Last 90 days" },
  { value: 365, label: "1y", title: "Last year" },
];

export function RangeTabs({
  days,
  basePath = "/",
  params,
}: {
  days: number;
  basePath?: string;
  params?: Record<string, string | undefined>;
}) {
  const build = (value: number) => {
    const search = new URLSearchParams();
    if (params) {
      for (const [key, item] of Object.entries(params)) {
        if (item) search.set(key, item);
      }
    }
    search.set("range", String(value));
    return `${basePath}?${search.toString()}`;
  };
  return (
    <div
      className="inline-flex items-center rounded-md border border-border bg-card p-0.5"
      role="group"
      aria-label="Date range"
    >
      {RANGES.map((range) => {
        const active = range.value === days;
        return (
          <Link
            key={range.value}
            href={build(range.value)}
            prefetch={false}
            title={range.title}
            aria-current={active ? "true" : undefined}
            className={cx(
              "inline-flex h-7 items-center rounded-[5px] px-3 text-xs font-medium transition-colors",
              active ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {range.label}
          </Link>
        );
      })}
    </div>
  );
}

import Link from "next/link";
import { cx } from "@/lib/cx";
import { Icon } from "./icon";

export function ExportLinks({
  base = "/api/export",
  datasets,
  params,
}: {
  base?: string;
  datasets: { dataset: string; label: string }[];
  params: Record<string, string | number | undefined | null>;
}) {
  const build = (dataset: string) => {
    const search = new URLSearchParams();
    search.set("dataset", dataset);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
    }
    return `${base}?${search.toString()}`;
  };
  return (
    <details className="relative">
      <summary className="wm-button list-none">
        <Icon name="download" className="size-3.5" />
        Export
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-md border border-border bg-card p-1 shadow-lg">
        {datasets.map((item) => (
          <a
            key={item.dataset}
            href={build(item.dataset)}
            className="flex h-8 items-center rounded px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {item.label} CSV
          </a>
        ))}
      </div>
    </details>
  );
}

export function RefreshLink({ href, label = "Refresh" }: { href: string; label?: string }) {
  return (
    <Link href={href} prefetch={false} className="wm-button">
      <Icon name="refresh" className="size-3.5" />
      {label}
    </Link>
  );
}

export function FilterChip({ label, value, removeHref }: { label: string; value: string; removeHref: string }) {
  return (
    <Link
      href={removeHref}
      prefetch={false}
      className="inline-flex h-6 items-center gap-2 rounded-full border border-brand/35 bg-brand/12 px-3 text-xs font-medium text-brand-text hover:border-brand"
      title={`Remove ${label} filter`}
    >
      <span className="text-faint">{label}</span>
      {value}
      <span aria-hidden="true" className="text-[13px] leading-none">×</span>
    </Link>
  );
}

export function Segmented({
  items,
}: {
  items: { label: string; href: string; active: boolean; count?: string }[];
}) {
  return (
    <div className="inline-flex max-w-full flex-wrap items-center rounded-md border border-border bg-card p-0.5" role="group">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          prefetch={false}
          aria-current={item.active ? "true" : undefined}
          className={cx(
            "inline-flex h-7 items-center gap-2 rounded-[5px] px-3 text-xs font-medium transition-colors",
            item.active ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {item.label}
          {item.count ? <span className="text-xs text-faint tabular-nums">{item.count}</span> : null}
        </Link>
      ))}
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon, Mark, type IconName } from "./icon";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Overview", icon: "overview" },
  { href: "/people", label: "People", icon: "people" },
  { href: "/events", label: "Events", icon: "events" },
  { href: "/business", label: "Business", icon: "business" },
  { href: "/content", label: "Content", icon: "content" },
  { href: "/site", label: "Site", icon: "site" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export function Shell({
  current,
  title,
  subtitle,
  actions,
  children,
}: {
  current: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[236px_minmax(0,1fr)]">
      <aside className="hidden border-r border-border bg-card/35 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="px-5 pb-5 pt-6">
          <Link href="/" className="inline-flex items-center gap-2.5 rounded-md text-foreground">
            <span className="flex size-8 items-center justify-center rounded-md bg-brand text-brand-foreground">
              <Mark className="size-4.5" />
            </span>
            <span className="font-display text-[21px] font-semibold leading-none tracking-tight">Waymark</span>
          </Link>
          <p className="mt-2 pl-[42px] text-[11px] text-muted-foreground">Site console</p>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Main">
          {NAV.map((item) => {
            const active = current === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex h-9 items-center gap-2.5 rounded-md px-3 text-sm transition-colors",
                  active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon name={item.icon} className={cx("size-4", active ? "text-brand-text" : "text-muted-foreground")} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border p-3">
          <form action="/api/logout" method="post">
            <button
              type="submit"
              className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Icon name="logout" className="size-4" />
              Sign out
            </button>
          </form>
          <p className="px-3 pt-2 text-[11px] text-muted-foreground">Open source · MIT</p>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-border bg-card/30 lg:hidden">
          <div className="flex items-center justify-between px-5 py-3">
            <Link href="/" className="inline-flex items-center gap-2 text-foreground">
              <span className="flex size-7 items-center justify-center rounded-md bg-brand text-brand-foreground">
                <Mark className="size-4" />
              </span>
              <span className="font-display text-[19px] font-semibold tracking-tight">Waymark</span>
            </Link>
            <form action="/api/logout" method="post">
              <button type="submit" aria-label="Sign out" className="flex size-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
                <Icon name="logout" className="size-4" />
              </button>
            </form>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4 pb-2.5" aria-label="Main mobile">
            {NAV.map((item) => {
              const active = current === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors",
                    active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <Icon name={item.icon} className="size-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1320px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight text-foreground sm:text-[34px]">{title}</h1>
              {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{subtitle}</p> : null}
            </div>
            {actions ? <div className="shrink-0">{actions}</div> : null}
          </div>
          <div className="mt-7">{children}</div>
        </main>
      </div>
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon, Mark, type IconName } from "./icon";
import { ScrollActiveNav } from "./scroll-active";

const NAV_GROUPS: { label: string; items: { href: string; label: string; icon: IconName }[] }[] = [
  {
    label: "Analyze",
    items: [
      { href: "/", label: "Overview", icon: "overview" },
      { href: "/live", label: "Live", icon: "live" },
      { href: "/pages", label: "Pages", icon: "pages" },
      { href: "/visits", label: "Visits", icon: "visits" },
      { href: "/funnels", label: "Funnels", icon: "funnels" },
      { href: "/events", label: "Events", icon: "events" },
      { href: "/people", label: "People", icon: "people" },
    ],
  },
  {
    label: "Operate",
    items: [
      { href: "/business", label: "Business", icon: "business" },
      { href: "/content", label: "Content", icon: "content" },
      { href: "/site", label: "Site", icon: "site" },
    ],
  },
];

const ALL_NAV = NAV_GROUPS.flatMap((group) => group.items);

export function Shell({
  current,
  title,
  titleClassName,
  subtitle,
  actions,
  meta,
  children,
}: {
  current: string;
  title: string;
  titleClassName?: string;
  subtitle?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[216px_minmax(0,1fr)]">
      <aside className="hidden border-r border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="px-4 pb-4 pt-5">
          <Link href="/" className="inline-flex items-center gap-3 rounded-md text-foreground">
            <span className="flex size-8 items-center justify-center rounded-md bg-brand text-brand-foreground shadow-[inset_0_1px_0_color-mix(in_oklab,white_30%,transparent)]">
              <Mark className="size-4.5" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[20px] font-semibold leading-none tracking-tight">Waymark</span>
              <span className="mt-1 block text-xs leading-none text-faint">Analytics workbench</span>
            </span>
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-1" aria-label="Main">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-4">
              <p className="px-3 pb-2 text-xs font-medium text-faint">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = current === item.href || (item.href !== "/" && current.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "relative flex h-8 items-center gap-3 rounded-md px-3 text-[13px] transition-colors",
                        active
                          ? "bg-accent font-medium text-foreground"
                          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                      )}
                    >
                      <Icon name={item.icon} className={cx("size-4", active ? "text-brand-text" : "text-faint")} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-border p-3">
          <Link
            href="/settings"
            prefetch={false}
            aria-current={current === "/settings" ? "page" : undefined}
            className={cx(
              "flex h-8 items-center gap-3 rounded-md px-3 text-[13px] transition-colors",
              current === "/settings" ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            )}
          >
            <Icon name="settings" className="size-4 text-faint" />
            Settings
          </Link>
          <form action="/api/logout" method="post">
            <button
              type="submit"
              className="flex h-8 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-[13px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
            >
              <Icon name="logout" className="size-4 text-faint" />
              Sign out
            </button>
          </form>
          <p className="px-3 pt-2 text-xs text-faint">MIT, first-party only</p>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-border bg-surface lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link href="/" className="inline-flex items-center gap-2 text-foreground">
              <span className="flex size-7 items-center justify-center rounded-md bg-brand text-brand-foreground">
                <Mark className="size-4" />
              </span>
              <span className="font-display text-[20px] font-semibold tracking-tight">Waymark</span>
            </Link>
            <form action="/api/logout" method="post">
              <button
                type="submit"
                aria-label="Sign out"
                className="flex size-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Icon name="logout" className="size-4" />
              </button>
            </form>
          </div>
          <ScrollActiveNav current={current} />
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3" aria-label="Main mobile">
            {ALL_NAV.concat({ href: "/settings", label: "Settings", icon: "settings" }).map((item) => {
              const active = current === item.href || (item.href !== "/" && current.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "inline-flex h-8 shrink-0 items-center gap-2 rounded-md px-3 text-xs transition-colors",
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

        <main id="main" className="min-w-0 w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h1 className={cx("break-words font-display font-semibold leading-tight tracking-tight text-foreground [overflow-wrap:anywhere]", titleClassName ?? "text-[28px]")}>{title}</h1>
              {subtitle ? <p className="mt-1 max-w-3xl text-[13px] leading-5 text-muted-foreground">{subtitle}</p> : null}
              {meta ? <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div> : null}
            </div>
            {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
          <div className="mt-5">{children}</div>
        </main>
      </div>
    </div>
  );
}

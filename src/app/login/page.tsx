import Link from "next/link";
import { redirect } from "next/navigation";
import { Mark, Icon } from "@/components/icon";
import { adminPasswordHash } from "@/lib/env";
import { isOwnerRequest } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await isOwnerRequest()) redirect("/");
  const { error } = await searchParams;
  const configured = adminPasswordHash().length > 0;

  return (
    <main id="main" className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      <section className="wm-grid relative hidden flex-col justify-between border-r border-border bg-card/40 p-10 lg:flex xl:p-14">
        <div className="inline-flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-md bg-brand text-brand-foreground">
            <Mark className="size-5" />
          </span>
          <span className="font-display text-[24px] font-semibold tracking-tight">Waymark</span>
        </div>
        <div className="max-w-[540px]">
          <p className="font-mono text-xs text-brand-text">site console</p>
          <h1 className="mt-4 font-display text-[46px] font-semibold leading-[1.05] tracking-tight">
            See who comes back.
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-6 text-muted-foreground">
            First-party analytics and site operations in one place. One file, no cloud, no third-party scripts.
          </p>
          <ul className="mt-9 space-y-4 border-t border-border pt-7 text-sm">
            <li className="flex items-start gap-3">
              <Icon name="people" className="mt-0.5 size-4 text-brand-text" />
              <span><span className="text-foreground">People, not device rows.</span> <span className="text-muted-foreground">Email links merge one person across browsers.</span></span>
            </li>
            <li className="flex items-start gap-3">
              <Icon name="shield" className="mt-0.5 size-4 text-brand-text" />
              <span><span className="text-foreground">Your own visits are dropped.</span> <span className="text-muted-foreground">The owner cookie is checked at ingest.</span></span>
            </li>
            <li className="flex items-start gap-3">
              <Icon name="code" className="mt-0.5 size-4 text-brand-text" />
              <span><span className="text-foreground">Open source, MIT.</span> <span className="text-muted-foreground">Run it on your own server.</span></span>
            </li>
          </ul>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">self-hosted · first-party · v0.1</p>
      </section>

      <section className="flex min-h-screen flex-col justify-center px-5 py-12 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-[360px]">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-8 items-center justify-center rounded-md bg-brand text-brand-foreground">
              <Mark className="size-4.5" />
            </span>
            <span className="font-display text-[22px] font-semibold tracking-tight">Waymark</span>
          </div>
          <h2 className="font-display text-[30px] font-semibold leading-tight tracking-tight">Sign in</h2>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">Owner access to this Waymark instance.</p>

          {error ? (
            <div role="alert" className="mt-5 rounded-md border border-caution/35 bg-caution/10 px-3.5 py-2.5 text-sm text-caution">
              {error === "2" ? "Too many attempts. Wait a minute and try again." : "Wrong password."}
            </div>
          ) : null}

          {!configured ? (
            <div className="mt-5 rounded-md border border-warning/35 bg-warning/10 px-3.5 py-3 text-xs leading-5 text-warning">
              No password is configured. Run <code className="font-mono">npm run hash-password -- &lt;password&gt;</code> and set <code className="font-mono">ADMIN_PASSWORD_HASH</code>.
            </div>
          ) : null}

          <form action="/api/login" method="post" className="mt-7 space-y-4">
            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoFocus
                autoComplete="current-password"
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-brand"
                placeholder="Your admin password"
              />
            </div>
            <button
              type="submit"
              disabled={!configured}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-md bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sign in
            </button>
          </form>

          <p className="mt-8 text-xs text-muted-foreground">
            <Link href="https://github.com/Egoushka/waymark" className="underline decoration-border underline-offset-4 hover:text-foreground">
              Open source
            </Link>
            {" · "}MIT{" · "}No cloud
          </p>
        </div>
      </section>
    </main>
  );
}

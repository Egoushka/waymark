import Link from "next/link";
import { Chip, Panel } from "@/components/panel";
import { Shell } from "@/components/shell";
import { siteRepoPath } from "@/lib/env";
import { formatNumber } from "@/lib/format";
import { readContentInventory, type ContentKind } from "@/lib/site";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content" };

const KINDS: ContentKind[] = ["post", "draft", "doc"];

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string }> }) {
  await requireOwner();
  const params = await searchParams;
  const kind = KINDS.includes(params.kind as ContentKind) ? (params.kind as ContentKind) : "post";
  const query = (params.q ?? "").trim().toLowerCase();
  const inventory = readContentInventory(siteRepoPath());
  const items = inventory.items
    .filter((item) => item.kind === kind)
    .filter((item) => !query || item.title.toLowerCase().includes(query) || item.slug.toLowerCase().includes(query) || item.description.toLowerCase().includes(query))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title));

  return (
    <Shell
      current="/content"
      title="Content"
      subtitle="Posts, drafts and docs read from the site repository on this server."
    >
      {!inventory.available ? (
        <Panel title="Not connected">
          <p className="text-sm leading-6 text-muted-foreground">
            Set <code className="font-mono text-xs text-foreground">SITE_REPO_PATH</code> to the mounted site repository, for example{" "}
            <code className="font-mono text-xs text-foreground">/site</code>, and restart Waymark. It reads{" "}
            <code className="font-mono text-xs text-foreground">content/posts</code>,{" "}
            <code className="font-mono text-xs text-foreground">content/drafts</code> and{" "}
            <code className="font-mono text-xs text-foreground">content/docs</code>; it does not write.
          </p>
        </Panel>
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex items-center rounded-md border border-border bg-card p-0.5" role="group" aria-label="Content kind">
              {KINDS.map((value) => {
                const active = value === kind;
                return (
                  <Link
                    key={value}
                    href={`/content?kind=${value}`}
                    prefetch={false}
                    aria-current={active ? "true" : undefined}
                    className={`inline-flex h-7 items-center rounded-[5px] px-2.5 text-xs capitalize transition-colors ${
                      active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {value}s <span className="ml-1.5 font-mono text-[10px] opacity-70">{inventory.counts[value]}</span>
                  </Link>
                );
              })}
            </div>
            <form action="/content" method="get" className="flex w-full gap-2 sm:max-w-sm">
              <input type="hidden" name="kind" value={kind} />
              <input
                type="search"
                name="q"
                defaultValue={params.q ?? ""}
                aria-label="Search content"
                placeholder="Filter by title or slug"
                className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-brand"
              />
              <button type="submit" className="h-9 shrink-0 cursor-pointer rounded-md border border-border bg-card px-3 text-sm text-muted-foreground hover:text-foreground">
                Filter
              </button>
            </form>
          </div>

          <Panel className="mt-5" title={`${kind}s`} meta={`${items.length} shown · ${formatNumber(inventory.items.length)} total`} bodyClassName="p-0">
            {items.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">Nothing matches.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="wm-table w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs">
                      <th className="px-5 py-2.5 font-medium">Title</th>
                      <th className="px-5 py-2.5 font-medium">Slug</th>
                      <th className="px-5 py-2.5 font-medium">Date</th>
                      <th className="px-5 py-2.5 text-right font-medium">Words</th>
                      <th className="px-5 py-2.5 font-medium">File</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((item) => (
                      <tr key={`${item.kind}:${item.path}`}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-foreground">{item.title}</p>
                          {item.description ? <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-muted-foreground">{item.description}</p> : null}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{item.slug}</td>
                        <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{item.date || "—"}</td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">{formatNumber(item.words)}</td>
                        <td className="px-5 py-3 font-mono text-[11px] text-muted-foreground">{item.path}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Chip tone="muted">read-only</Chip>
            <span>
              Redo plan: edit in short posts and docs, publish through a PR, and keep claims tied to evidence files. Waymark shows the inventory; editing is the next slice.
            </span>
          </div>
        </>
      )}
    </Shell>
  );
}

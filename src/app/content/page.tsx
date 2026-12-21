import Link from "next/link";
import { Segmented } from "@/components/controls";
import { Chip, MetricRail, Panel } from "@/components/panel";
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
      subtitle="Posts, drafts and docs read from the site repository on this server. Read-only inventory."
      actions={
        inventory.available ? (
          <form action="/content" method="get" className="flex gap-2">
            <input type="hidden" name="kind" value={kind} />
            <input
              type="search"
              name="q"
              defaultValue={params.q ?? ""}
              aria-label="Search content"
              placeholder="Filter title or slug"
              className="wm-control w-52"
            />
            <button type="submit" className="wm-button">
              Filter
            </button>
          </form>
        ) : null
      }
    >
      {!inventory.available ? (
        <Panel title="Not connected">
          <p className="text-[13px] leading-6 text-muted-foreground">
            Point the site repository path setting, <code className="text-xs text-foreground">site_repo_path</code>, at the mounted
            repository, for example <code className="text-xs text-foreground">/site</code>, and restart Waymark. It reads{" "}
            <code className="text-xs text-foreground">content/posts</code>,{" "}
            <code className="text-xs text-foreground">content/drafts</code> and{" "}
            <code className="text-xs text-foreground">content/docs</code>; it does not write.
          </p>
        </Panel>
      ) : (
        <>
          <MetricRail
            cols={4}
            items={[
              { label: "Posts", value: formatNumber(inventory.counts.post), hint: "content/posts" },
              { label: "Docs", value: formatNumber(inventory.counts.doc), hint: "content/docs" },
              { label: "Drafts", value: formatNumber(inventory.counts.draft), hint: "content/drafts (no evidence files)" },
              { label: "Total", value: formatNumber(inventory.items.length), hint: inventory.root },
            ]}
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Segmented
              items={KINDS.map((value) => ({
                label: `${value}s`,
                href: `/content?kind=${value}${query ? `&q=${encodeURIComponent(query)}` : ""}`,
                active: value === kind,
                count: String(inventory.counts[value]),
              }))}
            />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Chip tone="muted">read-only</Chip>
              <span>{items.length} shown of {formatNumber(inventory.items.length)} total</span>
            </div>
          </div>

          <Panel className="mt-4" title={`${kind}s`} meta={`${items.length} shown`} bodyClassName="p-0">
            {items.length === 0 ? (
              <p className="p-6 text-[13px] text-muted-foreground">Nothing matches this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="wm-table w-full min-w-[760px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-xs">
                      <th className="px-4 py-3">Title</th>
                      <th className="px-4 py-3">Slug</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Words</th>
                      <th className="px-4 py-3">File</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((item) => (
                      <tr key={`${item.kind}:${item.path}`}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">{item.title}</p>
                          {item.description ? <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-faint">{item.description}</p> : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{item.slug}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{item.date || "—"}</td>
                        <td className="px-4 py-3 text-right text-xs tabular-nums text-muted-foreground">{formatNumber(item.words)}</td>
                        <td className="px-4 py-3 text-xs text-faint">{item.path}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <p className="mt-4 text-xs leading-5 text-faint">
            Redo plan: edit in short posts and docs, publish through a PR, and keep claims tied to evidence files. Waymark shows the
            inventory; editing is the next slice.{" "}
            <Link href="/site" className="text-foreground underline decoration-border underline-offset-2 hover:text-brand-text">
              Site checks
            </Link>
          </p>
        </>
      )}
    </Shell>
  );
}

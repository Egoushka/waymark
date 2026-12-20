import Link from "next/link";
import { RangeTabs } from "@/components/range-tabs";
import { Chip, Panel, Stat } from "@/components/panel";
import { Shell } from "@/components/shell";
import { getBusinessOverview } from "@/lib/business";
import { getDb } from "@/lib/db";
import { formatNumber, formatRelative } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Business" };

export default async function BusinessPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireOwner();
  const { range } = await searchParams;
  const days = [7, 30, 90].includes(Number(range)) ? Number(range) : 30;
  const data = getBusinessOverview(getDb(), days);

  return (
    <Shell
      current="/business"
      title="Business"
      subtitle="Demand signals from the site: waitlists, price answers, newsletter and Mira forms, linked to people."
      actions={<RangeTabs days={days} basePath="/business" />}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Identified leads" value={formatNumber(data.totals.identified)} hint="people linked to an email by a form action" />
        <Stat label="Confirmed actions" value={formatNumber(data.totals.confirmed)} hint="waitlist, newsletter or Mira accepted" />
        <Stat label="Price answers" value={formatNumber(data.totals.priceAnswers)} hint="optional what-would-you-pay replies" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        {data.products.map((product) => (
          <Panel key={product.key} title={product.name} meta={<span className="font-mono">{product.path}</span>}>
            <ol className="space-y-3">
              {product.steps.map((step, index) => {
                const top = Math.max(1, product.steps[0]?.people ?? 1);
                const width = Math.round((step.people / top) * 100);
                return (
                  <li key={step.key}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-foreground">
                        <span className="mr-2 font-mono text-[11px] text-muted-foreground">{index + 1}</span>
                        {step.label}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">{step.people} people</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                      <div className="wm-bar h-1.5 rounded-full bg-brand" style={{ ["--w" as string]: `${width}%` }} />
                    </div>
                  </li>
                );
              })}
            </ol>
            {product.priceAnswers.length > 0 ? (
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-xs text-muted-foreground">Price answers</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.priceAnswers.map((answer) => (
                    <Chip key={answer} tone="muted">{answer}</Chip>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="mt-4 text-xs text-muted-foreground">
              Counts are tracked events, so a visitor with JS blocked will not appear. Listmonk remains the source for confirmed subscribers.
            </p>
          </Panel>
        ))}
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Panel title="Newsletter">
          <ol className="space-y-4">
            {data.newsletter.map((step) => (
              <li key={step.key} className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-foreground">{step.label}</span>
                <span className="font-mono text-xs text-muted-foreground">{step.people} people</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            Subscribe forms should also call <code className="font-mono text-foreground">waymark.identify(email)</code> after a successful submit. Without it the funnel counts actions but cannot link them to a person.
          </p>
        </Panel>

        <Panel title="Recent leads" meta="identified people with a form action" bodyClassName="p-0">
          {data.leads.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No identified leads yet. Link an email from a form to see people here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="wm-table w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs">
                    <th className="px-5 py-2.5 font-medium">Email</th>
                    <th className="px-5 py-2.5 font-medium">Stage</th>
                    <th className="px-5 py-2.5 font-medium">Last action</th>
                    <th className="px-5 py-2.5 font-medium">Source</th>
                    <th className="px-5 py-2.5 text-right font-medium">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.leads.map((lead) => (
                    <tr key={lead.personId}>
                      <td className="px-5 py-3">
                        <Link href={`/people/${lead.personId}`} className="text-foreground hover:text-brand-text">{lead.email}</Link>
                      </td>
                      <td className="px-5 py-3 text-xs text-muted-foreground">{lead.stage || "new"}</td>
                      <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{lead.lastEvent}</td>
                      <td className="px-5 py-3 text-xs text-muted-foreground">{lead.source}</td>
                      <td className="px-5 py-3 text-right text-xs text-muted-foreground">{formatRelative(lead.lastSeen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </Shell>
  );
}

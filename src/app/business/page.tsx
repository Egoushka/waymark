import Link from "next/link";
import { ExportLinks } from "@/components/controls";
import { Chip, EmptyState, MetricRail, Panel, ShareBar } from "@/components/panel";
import { RangeTabs } from "@/components/range-tabs";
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
  const days = [1, 7, 30, 90, 365].includes(Number(range)) ? Number(range) : 30;
  const data = getBusinessOverview(getDb(), days);

  return (
    <Shell
      current="/business"
      title="Business"
      subtitle="Demand signals from the site: waitlists, price answers, newsletter and Mira forms, linked to people."
      actions={
        <>
          <RangeTabs days={days} basePath="/business" />
          <Link href="/funnels" prefetch={false} className="wm-button">
            Custom funnels
          </Link>
          <ExportLinks datasets={[{ dataset: "events", label: "Events" }]} params={{ range: days }} />
        </>
      }
    >
      <MetricRail
        cols={3}
        items={[
          { label: "Identified leads", value: formatNumber(data.totals.identified), hint: "people linked to an email by a form action" },
          { label: "Confirmed actions", value: formatNumber(data.totals.confirmed), hint: "waitlist, newsletter or Mira accepted" },
          { label: "Price answers", value: formatNumber(data.totals.priceAnswers), hint: "optional what-would-you-pay replies" },
        ]}
      />

      <div className="mt-4 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.products.map((product) => {
          const top = Math.max(1, product.steps[0]?.people ?? 1);
          const first = product.steps[0]?.people ?? 0;
          return (
            <Panel key={product.key} title={product.name} meta={<code>{product.path}</code>}>
              <ol className="space-y-4">
                {product.steps.map((step, index) => {
                  const width = Math.round((step.people / top) * 100);
                  const fromPrev = index === 0 ? null : product.steps[index - 1].people > 0 ? Math.round((step.people / product.steps[index - 1].people) * 1000) / 10 : 0;
                  return (
                    <li key={step.key}>
                      <div className="flex items-baseline justify-between gap-3 text-[13px]">
                        <span className="text-foreground">
                          <span className="mr-2 text-xs text-faint">{index + 1}</span>
                          {step.label}
                        </span>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          <span className="font-semibold text-foreground">{step.people}</span> people
                          {fromPrev !== null ? <span className="ml-2 text-faint">{fromPrev}% of prev</span> : null}
                        </span>
                      </div>
                      <ShareBar value={width} className="mt-2" />
                    </li>
                  );
                })}
              </ol>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <p className="text-xs text-faint">
                  {first > 0 ? `${Math.round(((product.steps[product.steps.length - 1]?.people ?? 0) / first) * 1000) / 10}% from first step to last` : "No entries in range"}
                </p>
                <Link
                  href={`/funnels?steps=${encodeURIComponent(`page:${product.path},event:waitlist-view,event:waitlist-submit,event:waitlist-signup,event:waitlist-pay`)}&range=${days}`}
                  prefetch={false}
                  className="text-xs font-medium text-foreground underline decoration-border underline-offset-2 hover:text-brand-text"
                >
                  Open as custom funnel
                </Link>
              </div>
              {product.priceAnswers.length > 0 ? (
                <div className="mt-3 border-t border-border pt-3">
                  <p className="text-xs text-faint">Price answers</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.priceAnswers.map((answer) => (
                      <Chip key={answer} tone="muted">{answer}</Chip>
                    ))}
                  </div>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-4" title="Newsletter" meta="subscribe to confirmed" bodyClassName="p-4 sm:p-5">
        <ol className="grid gap-3 sm:grid-cols-2">
          {data.newsletter.map((step, index) => (
            <li key={step.key} className="rounded-md border border-border bg-surface p-3">
              <p className="text-xs text-faint">Step {index + 1}</p>
              <p className="mt-1 text-[13px] font-medium text-foreground">{step.label}</p>
              <p className="mt-2 text-[17px] font-semibold tabular-nums text-foreground">{step.people}</p>
              <p className="text-xs text-muted-foreground">people</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 border-t border-border pt-3 text-xs leading-5 text-faint">
          Subscribe forms should also call <code className="text-muted-foreground">waymark.identify(email)</code> after a
          successful submit. Without it the funnel counts actions but cannot link them to a person. Listmonk remains the source for
          confirmed subscribers.
        </p>
      </Panel>

      <Panel className="mt-4" title="Recent leads" meta="identified people with a form action" bodyClassName="p-0">
        {data.leads.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No identified leads yet">
              Link an email from a form with <span className="text-foreground">waymark.identify(email)</span> to see people
              here with their source and last action.
            </EmptyState>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {data.leads.map((lead) => (
                <li key={lead.personId} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/people/${lead.personId}`}
                      prefetch={false}
                      className="min-w-0 break-words text-[13px] text-foreground hover:text-brand-text [overflow-wrap:anywhere]"
                    >
                      {lead.email}
                    </Link>
                    <Chip tone={lead.stage ? "brand" : "muted"}>{lead.stage || "new"}</Chip>
                  </div>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{lead.lastEvent}</span>
                    <span className="break-words [overflow-wrap:anywhere]">{lead.source}</span>
                    <span>{formatRelative(lead.lastSeen)}</span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="wm-table w-full min-w-[560px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border text-xs">
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Last action</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-right">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.leads.map((lead) => (
                    <tr key={lead.personId}>
                      <td className="px-4 py-3">
                        <Link href={`/people/${lead.personId}`} prefetch={false} className="text-foreground hover:text-brand-text">
                          {lead.email}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Chip tone={lead.stage ? "brand" : "muted"}>{lead.stage || "new"}</Chip>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-muted-foreground">{lead.lastEvent}</td>
                      <td className="px-4 py-3 text-[13px] text-muted-foreground">{lead.source}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-[13px] text-faint">{formatRelative(lead.lastSeen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </Shell>
  );
}

import Link from "next/link"
import { notFound } from "next/navigation"
import { venueContext } from "@/lib/auth"
import { getWeek } from "@/lib/db"
import { loadVenueAnalysis } from "@/lib/queries"
import { categoryRank, formatMoney, formatQty, formatSignedMoney, formatUkDate } from "@/lib/format"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export default async function VariancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ category?: string; flagged?: string }>
}) {
  const { id } = await params
  const query = await searchParams
  const { venue } = await venueContext()
  const week = await getWeek(Number(id))
  if (!week || week.venueId !== venue.id) notFound()
  const { analysis } = await loadVenueAnalysis(venue.id)
  const analysed = analysis.weeks.find((item) => item.id === week.id)
  if (!analysed) notFound()
  const categories = [...new Set(analysed.items.map((item) => item.category))].sort(
    (a, b) => categoryRank(a) - categoryRank(b),
  )
  const flaggedOnly = query.flagged !== "0"
  const items = analysed.items
    .filter((item) => (query.category ? item.category === query.category : true))
    .filter((item) => (flaggedOnly ? item.flagged : true))
    .sort((a, b) => Math.abs(b.varianceValue ?? 0) - Math.abs(a.varianceValue ?? 0))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{venue.name}</p>
          <h1 className="font-heading text-3xl tracking-tight">Variance · {formatUkDate(week.weekEnding)}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Expected stock is opening plus deliveries, minus what the till says was used, minus wastage written down.
            Short means the shelf has less than that.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" render={<Link href={`/weeks/${week.id}/recount`} />}>
            Recount checklist
          </Button>
          <Button variant="outline" render={<Link href={`/weeks/${week.id}/report`} />}>
            Weekly report
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <figure className="rounded-xl border bg-card p-4">
          <figcaption className="text-sm text-muted-foreground">Net</figcaption>
          <p className={`font-heading text-3xl tabular-nums ${analysed.totals.netValue < 0 ? "text-destructive" : "text-gain"}`}>
            {formatSignedMoney(analysed.totals.netValue)}
          </p>
        </figure>
        <figure className="rounded-xl border bg-card p-4">
          <figcaption className="text-sm text-muted-foreground">Shortages</figcaption>
          <p className="font-heading text-3xl tabular-nums">{formatMoney(analysed.totals.shortageValue)}</p>
        </figure>
        <figure className="rounded-xl border bg-card p-4">
          <figcaption className="text-sm text-muted-foreground">Surpluses</figcaption>
          <p className="font-heading text-3xl tabular-nums">{formatMoney(analysed.totals.surplusValue)}</p>
        </figure>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Filter href={`/weeks/${week.id}/variance?flagged=${flaggedOnly ? "1" : "0"}`} active={!query.category}>
          All categories
        </Filter>
        {categories.map((category) => (
          <Filter
            key={category}
            href={`/weeks/${week.id}/variance?category=${encodeURIComponent(category)}&flagged=${flaggedOnly ? "1" : "0"}`}
            active={query.category === category}
          >
            {category}
          </Filter>
        ))}
        <Filter href={`/weeks/${week.id}/variance?flagged=${flaggedOnly ? "0" : "1"}${query.category ? `&category=${encodeURIComponent(query.category)}` : ""}`} active={false}>
          {flaggedOnly ? "Show everything" : "Flagged only"}
        </Filter>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          {analysed.totals.counted === 0
            ? "Nothing has been counted for this week yet."
            : "Nothing in this view is outside the tolerance."}
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article key={item.productId} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-medium">{item.name}</h2>
                  <p className="text-xs text-muted-foreground">{item.category}</p>
                </div>
                <p className={`text-lg tabular-nums ${!item.counted ? "" : (item.varianceValue ?? 0) < 0 ? "text-destructive" : (item.varianceValue ?? 0) > 0 ? "text-gain" : ""}`}>
                  {!item.counted ? "Not counted" : formatSignedMoney(item.varianceValue ?? 0)}
                </p>
              </div>
              {item.counted ? (
                <p className="mt-2 text-sm">
                  {(item.stockVariance ?? 0) < -0.05 ? "Short" : (item.stockVariance ?? 0) > 0.05 ? "Over" : "Level"}{" "}
                  {formatQty(Math.abs(item.stockVariance ?? 0), item.unit)}
                  {item.variancePct != null ? ` · ${Math.abs(item.variancePct).toFixed(1)}%` : ""}
                  {" · "}till used {formatQty(item.theoretical, item.unit)}
                </p>
              ) : null}
              {item.baseline ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.baseline.unusual
                    ? `Unusual against the recent run (usually ${item.baseline.meanPct.toFixed(0)}%).`
                    : `In line with recent weeks (usually ${item.baseline.meanPct.toFixed(0)}%).`}
                </p>
              ) : null}
              {item.reasons.length ? (
                <div className="mt-3 space-y-2">
                  {item.reasons.map((reason) => (
                    <details key={reason.code} open={reason === item.reasons[0]} className="rounded-lg bg-muted/60 px-3 py-2">
                      <summary className="cursor-pointer text-sm font-medium">
                        {reason.likelihoodLabel} · {reason.title}
                      </summary>
                      <p className="mt-2 text-sm">{reason.explanation}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{reason.evidence}</p>
                    </details>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

function Filter({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`shrink-0 rounded-full border px-3 py-2 text-sm ${active ? "bg-primary text-primary-foreground" : "bg-card"}`}
    >
      {children}
    </Link>
  )
}

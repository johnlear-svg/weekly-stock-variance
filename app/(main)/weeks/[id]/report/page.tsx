import Link from "next/link"
import { notFound } from "next/navigation"
import { venueContext } from "@/lib/auth"
import { getWeek } from "@/lib/db"
import { enrichNarrative } from "@/lib/narrative"
import { loadVenueAnalysis } from "@/lib/queries"
import { weeklyNarrative } from "@/lib/analysis"
import { formatMoney, formatQty, formatSignedMoney, formatUkDate } from "@/lib/format"
import { PrintButton } from "@/components/print-button"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { user, venue } = await venueContext()
  const week = await getWeek(Number(id))
  if (!week || week.venueId !== venue.id) notFound()
  const { analysis } = await loadVenueAnalysis(venue.id)
  const index = analysis.weeks.findIndex((item) => item.id === week.id)
  const analysed = analysis.weeks[index]
  if (!analysed) notFound()
  const previous = [...analysis.weeks.slice(0, index)].reverse().find((item) => item.status === "submitted" && item.totals.counted > 0)
  const narrative = weeklyNarrative({
    venueName: venue.name,
    week: analysed,
    previousNet: previous?.totals.netValue ?? null,
    patterns: analysis.patterns,
  })
  const written = await enrichNarrative(narrative)
  const problems = analysed.items
    .filter((item) => item.flagged)
    .sort((a, b) => Math.abs(b.varianceValue ?? 0) - Math.abs(a.varianceValue ?? 0))

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <div className="no-print flex flex-wrap gap-2">
        <PrintButton />
        <Button variant="outline" className="h-11" render={<Link href={`/weeks/${week.id}/export`} />}>
          Download CSV
        </Button>
      </div>
      <header className="border-b pb-4">
        <p className="text-sm uppercase tracking-[0.16em] text-copper">Cellar Book</p>
        <h1 className="mt-2 font-heading text-4xl tracking-tight">{venue.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Week ending {formatUkDate(week.weekEnding)} · prepared for {user.name}
          {venue.code ? ` · ${venue.code}` : ""}
        </p>
      </header>
      <section className="grid grid-cols-3 gap-3">
        <Stat label="Net variance" value={formatSignedMoney(analysed.totals.netValue)} />
        <Stat label="Shortages" value={formatMoney(analysed.totals.shortageValue)} />
        <Stat label="Surpluses" value={formatMoney(analysed.totals.surplusValue)} />
      </section>
      <section className="space-y-3 text-[15px] leading-relaxed whitespace-pre-wrap">{written.text}</section>
      <p className="text-xs text-muted-foreground">
        {written.source === "model"
          ? "The wording above was rewritten with the configured language model. The figures come from the count."
          : "Explanations come from Cellar Book’s checks. Set OPENAI_API_KEY if you want a model to rewrite the note. No key is required."}
      </p>
      {week.notes ? (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm">
          <span className="font-medium">Note from the count. </span>
          {week.notes}
        </p>
      ) : null}
      <section>
        <h2 className="font-heading text-2xl">By category</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 font-medium">Category</th>
              <th className="py-2 text-right font-medium">Net</th>
              <th className="py-2 text-right font-medium">Flagged</th>
            </tr>
          </thead>
          <tbody>
            {analysed.categories.map((category) => (
              <tr key={category.category} className="border-b">
                <td className="py-2">{category.category}</td>
                <td className="py-2 text-right tabular-nums">{formatSignedMoney(category.varianceValue)}</td>
                <td className="py-2 text-right tabular-nums">{category.flagged}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="space-y-4">
        <h2 className="font-heading text-2xl">Items outside tolerance</h2>
        {problems.length === 0 ? <p className="text-sm text-muted-foreground">None this week.</p> : null}
        {problems.map((item) => (
          <div key={item.productId} className="border-b pb-3">
            <div className="flex justify-between gap-3">
              <h3 className="font-medium">{item.name}</h3>
              <p className="tabular-nums">{formatSignedMoney(item.varianceValue ?? 0)}</p>
            </div>
            <p className="text-sm text-muted-foreground">
              {(item.stockVariance ?? 0) < 0 ? "Short" : "Over"} {formatQty(Math.abs(item.stockVariance ?? 0), item.unit)}
              {item.variancePct != null ? ` · ${Math.abs(item.variancePct).toFixed(1)}%` : ""}
            </p>
            {item.reasons[0] ? <p className="mt-1 text-sm">{item.reasons[0].explanation}</p> : null}
          </div>
        ))}
      </section>
      <footer className="border-t pt-3 text-xs text-muted-foreground">
        Values use the current unit cost on each product. Tolerance is {venue.tolerancePct}% or {formatMoney(venue.toleranceValue)}, whichever the item hits.
        Expected stock = opening + deliveries − till usage − recorded wastage.
      </footer>
    </article>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-heading text-2xl tabular-nums">{value}</p>
    </div>
  )
}

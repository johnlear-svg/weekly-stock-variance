import Link from "next/link"
import { notFound } from "next/navigation"
import { importStockHolding, setWeekStatus } from "@/lib/actions"
import { venueContext } from "@/lib/auth"
import { getWeek } from "@/lib/db"
import { loadRecountRecommendations } from "@/lib/recount-query"
import { formatMoney, formatQty, formatUkDate } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const dynamic = "force-dynamic"

const REASON_LABEL: Record<string, string> = {
  opening_mismatch: "Opening vs last week",
  large_qty_swing: "Large movement",
  high_value_swing: "High value",
  theo_gap: "Away from theo",
  odd_consumed: "Odd usage",
  missing_from_count: "Missing from count",
  new_on_count: "New line",
  unit_changed: "Unit changed",
  not_scanned: "Not scanned",
}

export default async function RecountPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { venue } = await venueContext()
  const week = await getWeek(Number(id))
  if (!week || week.venueId !== venue.id) notFound()
  const finalised = week.status === "submitted"
  const { prior, recommendations, currentCount, priorCount } = await loadRecountRecommendations(venue.id, week)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{venue.name}</p>
          <h1 className="font-heading text-3xl tracking-tight">
            {finalised ? "Week finalised" : "Recount before finalising"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Week ending {formatUkDate(week.weekEnding)}
            {prior ? ` · prior stock report WE ${formatUkDate(prior.weekEnding)}` : ""}
            . {currentCount} lines on this count
            {prior ? `, ${priorCount} on last week` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" render={<Link href={`/weeks/${week.id}`} />}>
            Count sheet
          </Button>
          <Button variant="outline" render={<Link href={`/weeks/${week.id}/variance`} />}>
            Variance
          </Button>
        </div>
      </div>

      {finalised ? (
        <section className="space-y-3 rounded-xl border border-gain/30 bg-gain/10 p-4 text-sm">
          <p className="font-medium text-foreground">This week’s count is finalised (submitted).</p>
          <p className="text-muted-foreground">
            The recount checklist applied to the earlier <span className="text-foreground">Not Accepted</span> draft.
            After you import the <span className="text-foreground">Accepted</span> PDF, Cellar Book replaces that draft
            and the actionable recount list no longer applies — use Variance for the accepted figures.
          </p>
          {week.notes ? <p className="text-muted-foreground">{week.notes}</p> : null}
          <Button className="h-11" render={<Link href={`/weeks/${week.id}/variance`} />}>
            Open variance
          </Button>
        </section>
      ) : (
        <>
          <section className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
            Walk these lines in the cellar before you accept the week. They are ordered for a practical check: mistyped
            openings, big or valuable swings, theo gaps, missing/new products, and not-scanned rows. When recounts are
            done, import the Accepted Stock Holding PDF to replace this draft and finalise the week.
          </section>

          <form action={importStockHolding} className="space-y-3 rounded-xl border bg-card p-4">
            <input type="hidden" name="weekId" value={week.id} />
            <h2 className="font-medium">Import the final (Accepted) count</h2>
            <p className="text-sm text-muted-foreground">
              Replaces this draft with the Accepted print for the same week ending, then marks the week submitted.
            </p>
            <Input name="file" type="file" accept=".pdf,.xlsx,.xlsm,application/pdf" required className="h-11 max-w-lg" />
            <Button type="submit" className="h-11">
              Replace draft with final count
            </Button>
          </form>

          {recommendations.length === 0 ? (
            <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
              Nothing looks urgent against last week. Still scan a few high-value spirits and draught lines before you
              submit.
            </p>
          ) : (
            <div className="space-y-3">
              {recommendations.map((item) => (
                <article key={`${item.priority}-${item.name}`} className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        #{item.priority} · {item.category}
                      </p>
                      <h2 className="font-medium">{item.name}</h2>
                      <p className="text-xs text-muted-foreground">
                        {formatMoney(item.unitCost)} per {item.unit}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {item.reasons.map((reason) => (
                        <span key={reason.code} className="rounded-md bg-copper/15 px-2 py-1 text-xs text-copper">
                          {REASON_LABEL[reason.code] ?? reason.code}
                        </span>
                      ))}
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <Stat label="Last close" value={item.priorClosing} unit={item.unit} />
                    <Stat label="Opening" value={item.opening} unit={item.unit} />
                    <Stat label="This count" value={item.closing} unit={item.unit} />
                    <Stat label="Theo" value={item.theo} unit={item.unit} />
                  </dl>
                  <ul className="mt-3 space-y-1 text-sm">
                    {item.reasons.map((reason) => (
                      <li key={reason.code + reason.detail}>{reason.detail}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}

          <div className="sticky bottom-16 z-10 flex flex-wrap gap-2 rounded-xl border bg-card p-3 md:static">
            <form action={setWeekStatus}>
              <input type="hidden" name="weekId" value={week.id} />
              <input type="hidden" name="status" value="submitted" />
              <Button type="submit" variant="secondary" className="h-11">
                Mark submitted without new file
              </Button>
            </form>
            <Button variant="outline" className="h-11" render={<Link href={`/weeks/${week.id}`} />}>
              Edit counts
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, unit }: { label: string; value: number | null; unit: string }) {
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value == null ? "—" : formatQty(value, unit)}</dd>
    </div>
  )
}

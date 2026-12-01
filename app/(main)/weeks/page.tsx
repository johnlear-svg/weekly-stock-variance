import Link from "next/link"
import { createWeek, importStockHolding } from "@/lib/actions"
import { venueContext } from "@/lib/auth"
import { loadVenueAnalysis } from "@/lib/queries"
import { formatSignedMoney, formatUkDate } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const dynamic = "force-dynamic"

export default async function WeeksPage() {
  const { venue } = await venueContext()
  const { analysis } = await loadVenueAnalysis(venue.id)
  const weeks = [...analysis.weeks].reverse()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl tracking-tight">Weeks</h1>
          <p className="mt-1 text-sm text-muted-foreground">{venue.name}. Each Sunday closes a week.</p>
        </div>
        <form action={createWeek}>
          <Button type="submit" className="h-11">
            Start the next week
          </Button>
        </form>
      </div>
      <form action={importStockHolding} className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-medium">Import a stock holding week</h2>
        <p className="text-sm text-muted-foreground">
          Upload a Luna Springs Stock Holding workbook (we 1st, 8th or 15th), a draft count PDF (week ending 22), or a
          Wet Result report. The week ending date in the file becomes a week here; products, movements and theo usage
          are filled in. Not Accepted PDFs stay draft and open the recount checklist.
        </p>
        <Input name="file" type="file" accept=".xlsx,.xlsm,.csv,.pdf,text/csv,application/pdf" required className="h-11 max-w-lg" />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="h-11">
            Import stock holding
          </Button>
          <Button type="button" variant="ghost" className="h-11" render={<a href="/samples/luna-springs-stock-holding-we-1st.xlsx" />}>
            Sample (we 1st)
          </Button>
          <Button type="button" variant="ghost" className="h-11" render={<a href="/samples/luna-springs-stock-holding-we-22.xlsx" />}>
            Sample (we 22)
          </Button>
        </div>
      </form>
      <div className="space-y-3">
        {weeks.map((week) => (
          <article key={week.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-medium">Week ending {formatUkDate(week.weekEnding)}</h2>
              <p className={week.totals.netValue < 0 ? "text-destructive" : "text-gain"}>
                {week.totals.counted ? formatSignedMoney(week.totals.netValue) : "Not counted"}
              </p>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {week.status === "submitted" ? "Submitted" : "Open"} · {week.totals.flaggedCount} outside tolerance
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" render={<Link href={`/weeks/${week.id}`} />}>
                Count
              </Button>
              <Button variant="outline" size="sm" render={<Link href={`/weeks/${week.id}/variance`} />}>
                Variance
              </Button>
              <Button variant="outline" size="sm" render={<Link href={`/weeks/${week.id}/report`} />}>
                Report
              </Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

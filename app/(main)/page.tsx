import Link from "next/link"
import { venueContext } from "@/lib/auth"
import { loadVenueAnalysis } from "@/lib/queries"
import { formatMoney, formatQty, formatSignedMoney, formatUkDate } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const dynamic = "force-dynamic"

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

export default async function DashboardPage() {
  const { user, venue } = await venueContext()
  const { analysis } = await loadVenueAnalysis(venue.id)
  const submitted = analysis.weeks.filter((week) => week.status === "submitted")
  const latest = submitted[submitted.length - 1]
  const draft = [...analysis.weeks].reverse().find((week) => week.status === "draft")
  const problems = latest
    ? latest.items
        .filter((item) => item.flagged)
        .sort((a, b) => Math.abs(b.varianceValue ?? 0) - Math.abs(a.varianceValue ?? 0))
        .slice(0, 4)
    : []

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{venue.name}</p>
        <h1 className="font-heading text-4xl tracking-tight">
          {greeting()}, {user.name.split(" ")[0]}
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          {latest
            ? `Last submitted count is the week ending ${formatUkDate(latest.weekEnding)}.`
            : "No submitted count yet. Import a Stock Holding workbook from Weeks, or start a blank week."}
        </p>
      </div>

      {draft ? (
        <Card className="border-copper/40">
          <CardHeader>
            <CardTitle>Open count · week ending {formatUkDate(draft.weekEnding)}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm">
            <p className="text-muted-foreground">
              {draft.totals.counted} of {draft.totals.products} items counted. Opening stock has been carried forward.
            </p>
            <Button className="h-11" render={<Link href={`/weeks/${draft.id}`} />}>
              Continue the count
            </Button>
            <Button variant="outline" className="h-11" render={<Link href={`/weeks/${draft.id}/sales`} />}>
              Import the till report
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {latest ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi label="Net variance" value={formatSignedMoney(latest.totals.netValue)} detail="Counted stock versus the paperwork" negative={latest.totals.netValue < 0} />
            <Kpi label="Shortages" value={formatMoney(latest.totals.shortageValue)} detail="Stock missing against the till" />
            <Kpi label="Outside tolerance" value={String(latest.totals.flaggedCount)} detail={`${latest.totals.counted} items counted`} />
          </div>

          <section className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
            <Card>
              <CardHeader>
                <CardTitle>Where to look first</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {problems.length === 0 ? <p>Nothing outside tolerance on that week.</p> : null}
                {problems.map((item) => (
                  <div key={item.productId} className="border-b pb-3 last:border-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-medium">{item.name}</p>
                      <p className={item.varianceValue != null && item.varianceValue < 0 ? "text-destructive" : "text-gain"}>
                        {formatSignedMoney(item.varianceValue ?? 0)}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {(item.stockVariance ?? 0) < 0 ? "Short" : "Over"} {formatQty(Math.abs(item.stockVariance ?? 0), item.unit)}
                      {item.reasons[0] ? ` · ${item.reasons[0].title}` : ""}
                    </p>
                  </div>
                ))}
                <Button variant="outline" render={<Link href={`/weeks/${latest.id}/variance`} />}>
                  Open the full variance
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>What keeps happening</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {analysis.patterns.length === 0 ? <p className="text-sm text-muted-foreground">Not enough weeks yet to see a pattern.</p> : null}
                {analysis.patterns.slice(0, 4).map((pattern) => (
                  <div key={pattern.id}>
                    <p className="text-sm font-medium">{pattern.title}</p>
                    <p className="text-sm text-muted-foreground">{pattern.detail}</p>
                  </div>
                ))}
                <Button variant="ghost" render={<Link href="/trends" />}>
                  See the trends
                </Button>
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  )
}

function Kpi({ label, value, detail, negative }: { label: string; value: string; detail: string; negative?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <p className="text-sm text-muted-foreground">{label}</p>
        <CardTitle className={`font-heading text-3xl tabular-nums ${negative ? "text-destructive" : ""}`}>{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  )
}

import Link from "next/link"
import { venueContext } from "@/lib/auth"
import { loadVenueAnalysis } from "@/lib/queries"
import { formatQty, formatSignedMoney, formatUkDate } from "@/lib/format"
import { TrendChart } from "@/components/trend-chart"

export const dynamic = "force-dynamic"

export default async function TrendsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>
}) {
  const { product: productQuery } = await searchParams
  const { venue } = await venueContext()
  const { analysis } = await loadVenueAnalysis(venue.id)
  const submitted = analysis.weeks.filter((week) => week.status === "submitted")
  const productId = Number(productQuery) || submitted[0]?.items.find((item) => item.flagged)?.productId || submitted[0]?.items[0]?.productId
  const points = submitted.map((week) => {
    const item = week.items.find((row) => row.productId === productId)
    return {
      weekEnding: week.weekEnding,
      varianceValue: item?.varianceValue ?? null,
      variancePct: item?.variancePct ?? null,
      theoretical: item?.theoretical ?? 0,
      closing: item?.closing,
      unit: item?.unit ?? "",
      name: item?.name ?? "",
    }
  })
  const name = points.find((point) => point.name)?.name ?? "Item"
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl tracking-tight">Trends</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Copper bars are the variance in pounds. The line is the percentage. A week that reverses the one before is usually a miscount. A flat gap every week is usually the recipe.
        </p>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(submitted[0]?.items ?? []).map((item) => (
          <Link
            key={item.productId}
            href={`/trends?product=${item.productId}`}
            className={`shrink-0 rounded-full border px-3 py-2 text-sm ${item.productId === productId ? "bg-primary text-primary-foreground" : "bg-card"}`}
          >
            {item.name}
          </Link>
        ))}
      </div>
      <section className="rounded-xl border bg-card p-4">
        <h2 className="font-heading text-2xl">{name}</h2>
        <TrendChart points={points} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 font-medium">Week</th>
                <th className="py-2 text-right font-medium">Till usage</th>
                <th className="py-2 text-right font-medium">Variance</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.weekEnding} className="border-b">
                  <td className="py-2">{formatUkDate(point.weekEnding)}</td>
                  <td className="py-2 text-right tabular-nums">{formatQty(point.theoretical, point.unit)}</td>
                  <td className="py-2 text-right tabular-nums">{point.varianceValue == null ? "—" : formatSignedMoney(point.varianceValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-2xl">Patterns</h2>
        {analysis.patterns.length === 0 ? <p className="text-sm text-muted-foreground">A pattern needs a few counted weeks.</p> : null}
        {analysis.patterns.map((pattern) => (
          <article key={pattern.id} className="rounded-xl border bg-card p-4">
            <h3 className="font-medium">{pattern.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{pattern.detail}</p>
          </article>
        ))}
      </section>
    </div>
  )
}

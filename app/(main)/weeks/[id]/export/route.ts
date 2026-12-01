import { NextResponse } from "next/server"
import { venueContext } from "@/lib/auth"
import { getWeek } from "@/lib/db"
import { loadVenueAnalysis } from "@/lib/queries"

export const dynamic = "force-dynamic"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const { venue } = await venueContext()
  const week = await getWeek(Number(id))
  if (!week || week.venueId !== venue.id) return new NextResponse("Not found", { status: 404 })
  const { analysis } = await loadVenueAnalysis(venue.id)
  const analysed = analysis.weeks.find((item) => item.id === week.id)
  if (!analysed) return new NextResponse("Not found", { status: 404 })
  const header = ["Product", "Category", "Unit", "Opening", "Deliveries", "Wastage", "Till usage", "Expected", "Count", "Variance qty", "Variance GBP", "Variance %", "Top reason"]
  const lines = analysed.items.map((item) =>
    [
      item.name,
      item.category,
      item.unit,
      item.opening,
      item.deliveries,
      item.wastage,
      item.theoretical,
      item.expectedClosing ?? "",
      item.closing ?? "",
      item.stockVariance ?? "",
      item.varianceValue == null ? "" : item.varianceValue.toFixed(2),
      item.variancePct == null ? "" : item.variancePct.toFixed(1),
      item.reasons[0]?.title ?? "",
    ]
      .map((value) => `"${String(value).replace(/"/g, '""')}"`)
      .join(","),
  )
  const body = [header.join(","), ...lines].join("\n")
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="variance-${week.weekEnding}.csv"`,
    },
  })
}

import { notFound } from "next/navigation"
import { venueContext } from "@/lib/auth"
import { getWeek, listSales } from "@/lib/db"
import { loadVenueAnalysis } from "@/lib/queries"
import { StockTake } from "@/components/stock-take"

export const dynamic = "force-dynamic"

export default async function StockTakePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { venue } = await venueContext()
  const week = await getWeek(Number(id))
  if (!week || week.venueId !== venue.id) notFound()
  const { analysis, products } = await loadVenueAnalysis(venue.id)
  const analysed = analysis.weeks.find((item) => item.id === week.id)
  if (!analysed) notFound()
  const active = new Set(products.filter((product) => product.active).map((product) => product.id))
  const lines = analysed.items
    .filter((item) => active.has(item.productId) || item.counted)
    .map((item) => ({
      productId: item.productId,
      name: item.name,
      category: item.category,
      unit: item.unit,
      unitCost: item.unitCost,
      parLevel: item.parLevel,
      opening: item.opening,
      delivery: item.deliveries,
      wastage: item.wastage,
      theoretical: item.theoretical,
      closing: item.closing,
    }))
  return (
    <StockTake
      weekId={week.id}
      weekEnding={week.weekEnding}
      status={week.status}
      notes={week.notes}
      salesImported={(await listSales(week.id)).length > 0}
      lines={lines}
    />
  )
}

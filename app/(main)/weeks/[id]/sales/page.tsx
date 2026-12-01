import { notFound } from "next/navigation"
import { venueContext } from "@/lib/auth"
import { getWeek } from "@/lib/db"
import { loadVenueAnalysis } from "@/lib/queries"
import { formatUkDate } from "@/lib/format"
import { SalesImport } from "@/components/sales-import"

export const dynamic = "force-dynamic"

export default async function SalesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { venue } = await venueContext()
  const week = await getWeek(Number(id))
  if (!week || week.venueId !== venue.id) notFound()
  const { products, recipes, columnMap } = await loadVenueAnalysis(venue.id)
  const names = new Map(products.map((product) => [product.id, product]))
  return (
    <SalesImport
      weekId={week.id}
      weekLabel={formatUkDate(week.weekEnding)}
      venueCode={venue.code}
      savedMap={columnMap}
      products={products.filter((product) => product.active).map((product) => ({ id: product.id, name: product.name, unit: product.unit }))}
      recipes={recipes.map((recipe) => ({
        menuItem: recipe.menuItem,
        productId: recipe.productId,
        portion: recipe.portion,
        productName: names.get(recipe.productId)?.name ?? "Item",
        unit: names.get(recipe.productId)?.unit ?? "",
      }))}
    />
  )
}

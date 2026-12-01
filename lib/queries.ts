import "server-only"
import { assembleAnalysis, type Analysis } from "@/lib/analysis"
import {
  getColumnMap,
  getVenue,
  listMovements,
  listProducts,
  listRecipes,
  listSales,
  listWeeks,
  type Product,
  type Recipe,
  type Venue,
} from "@/lib/db"

export async function loadVenueAnalysis(venueId: number): Promise<{
  venue: Venue
  products: Product[]
  recipes: Recipe[]
  analysis: Analysis
  columnMap: { item: string; qty: string; revenue: string | null } | null
}> {
  const venue = await getVenue(venueId)
  if (!venue) throw new Error("Venue not found")
  const products = await listProducts(venueId)
  const recipes = await listRecipes(venueId)
  const weekRows = await listWeeks(venueId)
  const weeks = []
  for (const week of weekRows) {
    const movements = await listMovements(week.id)
    const sales = (await listSales(week.id)).map((sale) => ({ menuItem: sale.menuItem, qty: sale.qty }))
    weeks.push({
      id: week.id,
      weekEnding: week.weekEnding,
      status: week.status,
      notes: week.notes,
      movements,
      sales,
    })
  }
  const used = new Set(weeks.flatMap((week) => week.movements.map((movement) => movement.productId)))
  const visible = products.filter((product) => product.active || used.has(product.id))
  return {
    venue,
    products,
    recipes,
    columnMap: await getColumnMap(venueId),
    analysis: assembleAnalysis(
      visible.map((product) => ({
        id: product.id,
        name: product.name,
        category: product.category,
        unit: product.unit,
        unitCost: product.unitCost,
        parLevel: product.parLevel,
      })),
      recipes.map((recipe) => ({
        menuItem: recipe.menuItem,
        productId: recipe.productId,
        portion: recipe.portion,
      })),
      weeks,
      venue.tolerancePct,
      venue.toleranceValue,
    ),
  }
}

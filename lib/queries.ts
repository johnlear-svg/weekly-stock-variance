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

export function loadVenueAnalysis(venueId: number): {
  venue: Venue
  products: Product[]
  recipes: Recipe[]
  analysis: Analysis
  columnMap: { item: string; qty: string; revenue: string | null } | null
} {
  const venue = getVenue(venueId)
  if (!venue) throw new Error("Venue not found")
  const products = listProducts(venueId)
  const recipes = listRecipes(venueId)
  const weeks = listWeeks(venueId).map((week) => ({
    id: week.id,
    weekEnding: week.weekEnding,
    status: week.status,
    notes: week.notes,
    movements: listMovements(week.id),
    sales: listSales(week.id).map((sale) => ({ menuItem: sale.menuItem, qty: sale.qty })),
  }))
  const used = new Set(weeks.flatMap((week) => week.movements.map((movement) => movement.productId)))
  const visible = products.filter((product) => product.active || used.has(product.id))
  return {
    venue,
    products,
    recipes,
    columnMap: getColumnMap(venueId),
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

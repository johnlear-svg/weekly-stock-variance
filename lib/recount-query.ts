import "server-only"
import { theoreticalUsage } from "@/lib/analysis"
import { listMovements, listProducts, listRecipes, listSales, listWeeks, type Week } from "@/lib/db"
import { recommendRecounts, type RecountLine, type RecountRecommendation } from "@/lib/recount"

function weekLines(week: Week, venueId: number): RecountLine[] {
  const products = new Map(listProducts(venueId).map((product) => [product.id, product]))
  const recipes = listRecipes(venueId)
  const sales = listSales(week.id).map((sale) => ({ menuItem: sale.menuItem, qty: sale.qty }))
  const movements = listMovements(week.id)
  return movements
    .map((movement) => {
      const product = products.get(movement.productId)
      if (!product) return null
      const theo = theoreticalUsage(
        product.id,
        sales,
        recipes.map((recipe) => ({
          menuItem: recipe.menuItem,
          productId: recipe.productId,
          portion: recipe.portion,
        })),
      )
      return {
        name: product.name,
        category: product.category,
        unit: product.unit,
        unitCost: product.unitCost,
        opening: movement.opening,
        deliveries: movement.deliveries,
        wastage: movement.wastage,
        closing: movement.closing ?? 0,
        theo,
      } satisfies RecountLine
    })
    .filter((line): line is RecountLine => line != null)
}

export function loadRecountRecommendations(
  venueId: number,
  week: Week,
): {
  prior: Week | null
  recommendations: RecountRecommendation[]
  currentCount: number
  priorCount: number
} {
  const weeks = listWeeks(venueId)
  const prior =
    [...weeks].reverse().find((item) => item.weekEnding < week.weekEnding) ??
    null
  const current = weekLines(week, venueId)
  const previous = prior ? weekLines(prior, venueId) : null
  return {
    prior,
    recommendations: recommendRecounts(current, previous),
    currentCount: current.length,
    priorCount: previous?.length ?? 0,
  }
}

import "server-only"
import { theoreticalUsage } from "@/lib/analysis"
import { listMovements, listProducts, listRecipes, listSales, listWeeks, type Week } from "@/lib/db"
import { recommendRecounts, type RecountLine, type RecountRecommendation } from "@/lib/recount"

async function weekLines(week: Week, venueId: number): Promise<RecountLine[]> {
  const products = new Map((await listProducts(venueId)).map((product) => [product.id, product]))
  const recipes = await listRecipes(venueId)
  const sales = (await listSales(week.id)).map((sale) => ({ menuItem: sale.menuItem, qty: sale.qty }))
  const movements = await listMovements(week.id)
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

export async function loadRecountRecommendations(
  venueId: number,
  week: Week,
): Promise<{
  prior: Week | null
  recommendations: RecountRecommendation[]
  currentCount: number
  priorCount: number
}> {
  const weeks = await listWeeks(venueId)
  const prior = [...weeks].reverse().find((item) => item.weekEnding < week.weekEnding) ?? null
  const current = await weekLines(week, venueId)
  const previous = prior ? await weekLines(prior, venueId) : null
  return {
    prior,
    recommendations: recommendRecounts(current, previous),
    currentCount: current.length,
    priorCount: previous?.length ?? 0,
  }
}

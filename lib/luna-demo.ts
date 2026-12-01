import catalogue from "@/lib/luna-catalogue.json"
import { weekEndings, type DemoBook, type DemoProduct, type DemoRecipe } from "@/lib/demo-ledger"

function keyFor(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
}

function hash(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function fakeUnitCost(name: string, unit: string, category: string): number {
  const base = hash(`${name}|${unit}|${category}`) % 10_000
  if (/Litre|50 Litre|30 Litre|12L|10L/i.test(unit)) return Math.round((8 + (base % 1800) / 100) * 100) / 100
  if (/70cl|75cl|Litre|50cl/i.test(unit)) return Math.round((6 + (base % 3200) / 100) * 100) / 100
  if (/ml/i.test(unit) && !/330|200|250|440/i.test(unit)) return Math.round((0.008 + (base % 400) / 100_000) * 10000) / 10000
  if (/330ml|200ml|250ml|440ml/i.test(unit)) return Math.round((0.45 + (base % 180) / 100) * 100) / 100
  return Math.round((1.2 + (base % 900) / 100) * 100) / 100
}

function fakePar(unit: string, category: string, name: string): { par: number; pack: number } {
  const salt = (hash(name) % 7) + 1
  if (/50 Litre|30 Litre/i.test(unit)) return { par: 2 + salt * 0.5, pack: 1 }
  if (/12L|10L/i.test(unit)) return { par: 2 + salt * 0.3, pack: 1 }
  if (/70cl|75cl|50cl/i.test(unit)) return { par: 4 + salt, pack: 1 }
  if (/Litre/i.test(unit)) return { par: 3 + salt * 0.5, pack: 1 }
  if (/ml/i.test(unit) && category === "Food") return { par: 2000 + salt * 500, pack: 1000 }
  if (/330ml|200ml|250ml|440ml/i.test(unit)) return { par: 24 + salt * 12, pack: 24 }
  return { par: 12 + salt * 4, pack: 6 }
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

/** Demo stock book for Luna Springs: real product names, invented figures, 10 weeks. */
export function lunaBook(): DemoBook {
  const products: DemoProduct[] = catalogue.map((row) => {
    const { par, pack } = fakePar(row.unit, row.category, row.name)
    return {
      key: keyFor(row.name),
      name: row.name,
      category: row.category,
      unit: row.unit,
      unitCost: fakeUnitCost(row.name, row.unit, row.category),
      par,
      pack,
    }
  })

  // 1:1 theo recipes — menu item mirrors product for stock-holding-style usage.
  const recipes: DemoRecipe[] = products.map((product) => ({
    menuItem: `Theo · ${product.name}`,
    productKey: product.key,
    portion: 1,
    grossPrice: Math.max(3, Math.round(product.unitCost * 2.4 * 10) / 10),
  }))

  const dates = weekEndings("2026-11-22", 10)
  const state = new Map(products.map((product) => [product.key, product.par * (0.85 + (hash(product.key) % 40) / 100)]))

  const weeks = dates.map((weekEnding, weekIndex) => {
    const draft = weekIndex === dates.length - 1
    const lines = []
    const sales = []
    for (const product of products) {
      const opening = state.get(product.key) ?? product.par
      const season = 0.85 + 0.2 * Math.sin((weekIndex + hash(product.key)) / 2)
      let theo = round4(Math.max(0, product.par * 0.08 * season * (0.6 + (hash(`${product.key}:${weekIndex}`) % 80) / 100)))
      // Keep many slow movers quiet.
      if (hash(product.name) % 5 === 0) theo = round4(theo * 0.15)
      if (hash(product.name) % 11 === 0) theo = 0

      let delivery = 0
      if (opening - theo < product.par * 0.45) {
        delivery = product.pack * (1 + (hash(`${product.key}-d-${weekIndex}`) % 2))
      }
      // Occasional delivery weeks for busy lines
      if (hash(`${product.key}-buy-${weekIndex}`) % 9 === 0) delivery = Math.max(delivery, product.pack)

      let wastage = 0
      if (hash(`${product.key}-w-${weekIndex}`) % 17 === 0) wastage = round4(product.pack * 0.05)

      // Inject a few readable demo patterns on well-known lines (fake magnitudes).
      let bias = 0
      if (product.name === "Madri Draught" && weekIndex >= 2) bias = -0.15 // steady short
      if (product.name === "Tito's Vodka" && weekIndex >= 1) bias = -0.4
      if (product.name === "Spumante" && weekIndex === 6) bias = -8
      if (product.name === "Beefeater - House Gin" && weekIndex % 3 === 1) bias = -0.2
      if (product.name === "Red Bull 250ml" && weekIndex === 4) bias = 12 // over after miscount
      if (product.name === "Red Bull 250ml" && weekIndex === 5) bias = -12
      if (product.name === "Aspall Draught" && weekIndex === 3) {
        delivery = 0
        bias = 1 // delivery arrived, not booked
      }

      const closing = round4(opening + delivery - theo - wastage + bias)
      const safeClose = Math.max(0, closing)
      lines.push({
        productKey: product.key,
        opening: round4(opening),
        delivery: round4(delivery),
        wastage: round4(wastage),
        closing: draft ? null : safeClose,
        count: safeClose,
        wastageReason: wastage > 0 ? "Demo wastage" : null,
      })
      if (theo > 0) {
        sales.push({
          menuItem: `Theo · ${product.name}`,
          qty: theo,
          net: Math.round(theo * product.unitCost * 1.8 * 100) / 100,
        })
      }
      state.set(product.key, draft ? opening : safeClose)
    }
    return {
      weekEnding,
      status: draft ? ("draft" as const) : ("submitted" as const),
      sales: draft ? [] : sales,
      lines,
    }
  })

  return { products, recipes, weeks }
}

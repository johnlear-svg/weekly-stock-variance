export type DemoProduct = {
  key: string
  name: string
  category: string
  unit: string
  unitCost: number
  par: number
  pack: number
}

export type DemoRecipe = {
  menuItem: string
  productKey: string
  portion: number
  grossPrice: number
}

export type DemoLine = {
  productKey: string
  opening: number
  delivery: number
  wastage: number
  closing: number | null
  count: number
  wastageReason: string | null
}

export type DemoWeek = {
  weekEnding: string
  status: "draft" | "submitted"
  sales: { menuItem: string; qty: number; net: number }[]
  lines: DemoLine[]
}

export type DemoBook = {
  products: DemoProduct[]
  recipes: DemoRecipe[]
  weeks: DemoWeek[]
}

const CROWN_SALES: Record<string, number[]> = {
  "Gordon's & tonic": [120, 130, 110, 150, 160, 125, 140, 170, 155],
  "Grey Goose vodka": [16, 14, 18, 12, 20, 15, 14, 17, 16],
  "Havana Club & coke": [40, 36, 44, 42, 48, 38, 41, 46, 43],
  "Famous Grouse": [60, 55, 64, 58, 70, 52, 61, 66, 60],
  "Malbec 175ml": [12, 14, 11, 15, 13, 10, 12, 16, 14],
  "Malbec bottle": [2, 2, 1, 3, 2, 2, 2, 3, 2],
  "Picpoul 175ml": [16, 18, 14, 20, 17, 15, 19, 22, 18],
  "Prosecco 125ml": [20, 24, 28, 36, 48, 60, 90, 78, 70],
  Peroni: [32, 36, 30, 40, 42, 34, 38, 44, 36],
  "Camden Hells pint": [82, 88, 76, 96, 90, 84, 86, 102, 94],
  "Guinness pint": [64, 70, 60, 78, 72, 66, 68, 80, 74],
  Ribeye: [16, 18, 14, 20, 17, 15, 19, 22, 18],
  "Fish and chips": [38, 42, 36, 44, 40, 35, 39, 46, 41],
  Fries: [55, 60, 52, 64, 58, 50, 57, 66, 60],
  "Fever-Tree tonic": [4, 3, 5, 4, 6, 3, 4, 5, 4],
}

const HARBOUR_SALES: Record<string, number[]> = {
  "House gin and tonic": [40, 46, 38, 52, 44],
  "Sauvignon 175ml": [18, 22, 16, 24, 20],
  "Lager pint": [50, 58, 48, 62, 55],
  Burger: [14, 16, 12, 18, 15],
}

export function weekEndings(last: string, count: number): string[] {
  const end = new Date(`${last}T00:00:00Z`)
  const dates: string[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(end)
    date.setUTCDate(date.getUTCDate() - index * 7)
    dates.push(date.toISOString().slice(0, 10))
  }
  return dates
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

function replenish(opening: number, outgoing: number, par: number, pack: number): number {
  let delivery = 0
  const left = opening - outgoing
  if (left < par * 0.5) {
    const need = par - left
    delivery = Math.max(pack, Math.ceil(need / pack) * pack)
  }
  while (opening + delivery - outgoing < 0) delivery += pack
  return delivery
}

type Adjust = {
  out: number
  waste: number
  bias: number
  wasteReason: string | null
  physicalDelivery?: number
  recordedDelivery?: number
}

function crownAdjust(key: string, week: number, theoretical: number, sold: Record<string, number>): Adjust {
  const noise = 1 + 0.004 * Math.sin(week + key.length)
  if (key === "gordons") return { out: theoretical * 1.08, waste: 0, bias: 0, wasteReason: null }
  if (key === "goose") return { out: theoretical + 400, waste: 0, bias: 0, wasteReason: null }
  if (key === "picpoul") {
    return { out: (sold["Picpoul 175ml"] ?? 0) * 175, waste: 0, bias: 0, wasteReason: null }
  }
  if (key === "prosecco") {
    return { out: theoretical * (week === 6 ? 1.12 : 1.04), waste: 0, bias: 0, wasteReason: null }
  }
  if (key === "hells") return { out: theoretical + (week === 3 ? 18 : 0), waste: 0, bias: 0, wasteReason: null }
  if (key === "guinness") return { out: theoretical - (week === 3 ? 18 : 0), waste: 0, bias: 0, wasteReason: null }
  if (key === "malbec") return { out: theoretical, waste: 0, bias: week === 5 ? -2250 : 0, wasteReason: null }
  if (key === "peroni") {
    return { out: theoretical, waste: 0, bias: 0, wasteReason: null, recordedDelivery: week === 2 ? 24 : undefined }
  }
  if (key === "grouse" && week === 4) {
    return { out: theoretical, waste: 0, bias: 0, wasteReason: null, physicalDelivery: 2100, recordedDelivery: 0 }
  }
  if (key === "ribeye" && [1, 4, 6].includes(week)) {
    return { out: theoretical + 4, waste: 0, bias: 0, wasteReason: null }
  }
  if (key === "fish" && [2, 5].includes(week)) {
    return { out: theoretical + 2, waste: 2, bias: 0, wasteReason: "Quality / staff meal" }
  }
  if (key === "havana" || key === "fries") {
    return { out: theoretical * noise, waste: 0, bias: 0, wasteReason: null }
  }
  return { out: theoretical, waste: 0, bias: 0, wasteReason: null }
}

function harbourAdjust(key: string, theoretical: number): Adjust {
  if (key === "gin") return { out: theoretical * 1.07, waste: 0, bias: 0, wasteReason: null }
  return { out: theoretical, waste: 0, bias: 0, wasteReason: null }
}

function simulate(
  products: DemoProduct[],
  recipes: DemoRecipe[],
  salesByMenu: Record<string, number[]>,
  dates: string[],
  adjust: (key: string, week: number, theoretical: number, sold: Record<string, number>) => Adjust,
): DemoWeek[] {
  const state = new Map(products.map((product) => [product.key, { physical: product.par, book: product.par }]))
  return dates.map((weekEnding, week) => {
    const sold: Record<string, number> = {}
    for (const [menu, series] of Object.entries(salesByMenu)) sold[menu] = series[week] ?? 0
    const theoretical = new Map<string, number>()
    for (const product of products) {
      let usage = 0
      for (const recipe of recipes) {
        if (recipe.productKey !== product.key) continue
        usage += (sold[recipe.menuItem] ?? 0) * recipe.portion
      }
      theoretical.set(product.key, usage)
    }
    const lines: DemoLine[] = []
    for (const product of products) {
      const current = state.get(product.key)!
      const theo = theoretical.get(product.key) ?? 0
      const change = adjust(product.key, week, theo, sold)
      let physicalDelivery = replenish(current.physical, change.out, product.par, product.pack)
      if (change.physicalDelivery != null) physicalDelivery = Math.max(physicalDelivery, change.physicalDelivery)
      let recordedDelivery = physicalDelivery
      if (change.recordedDelivery != null) {
        recordedDelivery = change.recordedDelivery === 24 && change.physicalDelivery == null
          ? physicalDelivery + change.recordedDelivery
          : change.recordedDelivery
      }
      if (change.recordedDelivery === 24) recordedDelivery = physicalDelivery + 24
      const physicalClose = current.physical + physicalDelivery - change.out
      const recordedClose = physicalClose + change.bias
      const draft = week === dates.length - 1
      lines.push({
        productKey: product.key,
        opening: round4(current.book),
        delivery: round4(recordedDelivery),
        wastage: round4(change.waste),
        closing: draft ? null : round4(recordedClose),
        count: round4(recordedClose),
        wastageReason: change.wasteReason,
      })
      current.physical = physicalClose
      if (!draft) current.book = recordedClose
    }
    const sales = recipes
      .filter((recipe, index, list) => list.findIndex((item) => item.menuItem === recipe.menuItem) === index)
      .map((recipe) => {
        const qty = sold[recipe.menuItem] ?? 0
        return {
          menuItem: recipe.menuItem,
          qty,
          net: Math.round((qty * recipe.grossPrice) / 1.2 * 100) / 100,
        }
      })
      .filter((sale) => sale.qty > 0)
    return {
      weekEnding,
      status: week === dates.length - 1 ? "draft" : "submitted",
      sales,
      lines,
    }
  })
}

export function crownBook(): DemoBook {
  const products: DemoProduct[] = [
    { key: "gordons", name: "Gordon's London Dry Gin", category: "Spirits", unit: "ml", unitCost: 0.018, par: 5000, pack: 700 },
    { key: "goose", name: "Grey Goose Vodka", category: "Spirits", unit: "ml", unitCost: 0.046, par: 3500, pack: 700 },
    { key: "havana", name: "Havana Club 3 Year", category: "Spirits", unit: "ml", unitCost: 0.023, par: 3500, pack: 700 },
    { key: "grouse", name: "The Famous Grouse", category: "Spirits", unit: "ml", unitCost: 0.016, par: 4200, pack: 700 },
    { key: "malbec", name: "House Malbec", category: "Wine", unit: "ml", unitCost: 0.012, par: 12000, pack: 750 },
    { key: "picpoul", name: "House Picpoul", category: "Wine", unit: "ml", unitCost: 0.011, par: 9000, pack: 750 },
    { key: "prosecco", name: "Prosecco", category: "Wine", unit: "ml", unitCost: 0.015, par: 12000, pack: 750 },
    { key: "peroni", name: "Peroni Nastro Azzurro", category: "Beer", unit: "bottle", unitCost: 1.15, par: 72, pack: 24 },
    { key: "hells", name: "Camden Hells (draught)", category: "Beer", unit: "pint", unitCost: 1.45, par: 120, pack: 88 },
    { key: "guinness", name: "Guinness (draught)", category: "Beer", unit: "pint", unitCost: 1.6, par: 100, pack: 88 },
    { key: "coke", name: "Coca-Cola 330ml", category: "Soft drinks", unit: "bottle", unitCost: 0.62, par: 72, pack: 24 },
    { key: "tonic", name: "Fever-Tree Indian Tonic", category: "Soft drinks", unit: "bottle", unitCost: 0.82, par: 72, pack: 24 },
    { key: "ribeye", name: "Ribeye steak", category: "Food", unit: "portion", unitCost: 6.8, par: 28, pack: 8 },
    { key: "fish", name: "Fish and chips", category: "Food", unit: "portion", unitCost: 3.1, par: 40, pack: 10 },
    { key: "fries", name: "Fries", category: "Food", unit: "portion", unitCost: 0.42, par: 50, pack: 20 },
  ]
  const recipes: DemoRecipe[] = [
    { menuItem: "Gordon's & tonic", productKey: "gordons", portion: 25, grossPrice: 8.5 },
    { menuItem: "Gordon's & tonic", productKey: "tonic", portion: 1, grossPrice: 8.5 },
    { menuItem: "Grey Goose vodka", productKey: "goose", portion: 50, grossPrice: 9 },
    { menuItem: "Havana Club & coke", productKey: "havana", portion: 25, grossPrice: 8 },
    { menuItem: "Havana Club & coke", productKey: "coke", portion: 1, grossPrice: 8 },
    { menuItem: "Famous Grouse", productKey: "grouse", portion: 25, grossPrice: 6.5 },
    { menuItem: "Malbec 175ml", productKey: "malbec", portion: 175, grossPrice: 7 },
    { menuItem: "Malbec bottle", productKey: "malbec", portion: 750, grossPrice: 24 },
    { menuItem: "Picpoul 175ml", productKey: "picpoul", portion: 250, grossPrice: 7.5 },
    { menuItem: "Prosecco 125ml", productKey: "prosecco", portion: 125, grossPrice: 8 },
    { menuItem: "Peroni", productKey: "peroni", portion: 1, grossPrice: 5.5 },
    { menuItem: "Camden Hells pint", productKey: "hells", portion: 1, grossPrice: 5.8 },
    { menuItem: "Guinness pint", productKey: "guinness", portion: 1, grossPrice: 6.2 },
    { menuItem: "Ribeye", productKey: "ribeye", portion: 1, grossPrice: 28 },
    { menuItem: "Fish and chips", productKey: "fish", portion: 1, grossPrice: 16 },
    { menuItem: "Fries", productKey: "fries", portion: 1, grossPrice: 4.5 },
    { menuItem: "Fever-Tree tonic", productKey: "tonic", portion: 1, grossPrice: 3 },
  ]
  return {
    products,
    recipes,
    weeks: simulate(products, recipes, CROWN_SALES, weekEndings("2026-11-22", 9), crownAdjust),
  }
}

export function harbourBook(): DemoBook {
  const products: DemoProduct[] = [
    { key: "gin", name: "House gin", category: "Spirits", unit: "ml", unitCost: 0.015, par: 3000, pack: 700 },
    { key: "sauvignon", name: "House Sauvignon", category: "Wine", unit: "ml", unitCost: 0.01, par: 6000, pack: 750 },
    { key: "lager", name: "Lager (draught)", category: "Beer", unit: "pint", unitCost: 1.2, par: 80, pack: 88 },
    { key: "burger", name: "Beef burger", category: "Food", unit: "portion", unitCost: 3.4, par: 24, pack: 6 },
  ]
  const recipes: DemoRecipe[] = [
    { menuItem: "House gin and tonic", productKey: "gin", portion: 25, grossPrice: 7.5 },
    { menuItem: "Sauvignon 175ml", productKey: "sauvignon", portion: 175, grossPrice: 6.5 },
    { menuItem: "Lager pint", productKey: "lager", portion: 1, grossPrice: 5.2 },
    { menuItem: "Burger", productKey: "burger", portion: 1, grossPrice: 15 },
  ]
  return {
    products,
    recipes,
    weeks: simulate(products, recipes, HARBOUR_SALES, weekEndings("2026-11-22", 5), (key, _week, theoretical) =>
      harbourAdjust(key, theoretical),
    ),
  }
}

export function toPlain(book: DemoBook) {
  const products = book.products.map((product, index) => ({
    id: index + 1,
    name: product.name,
    category: product.category,
    unit: product.unit,
    unitCost: product.unitCost,
    parLevel: product.par,
    key: product.key,
  }))
  const idByKey = new Map(products.map((product) => [product.key, product.id]))
  const recipes = book.recipes.map((recipe) => ({
    menuItem: recipe.menuItem,
    productId: idByKey.get(recipe.productKey) ?? 0,
    portion: recipe.portion,
  }))
  const weeks = book.weeks.map((week, index) => ({
    id: index + 1,
    weekEnding: week.weekEnding,
    status: week.status,
    notes: "",
    movements: week.lines.map((line) => ({
      productId: idByKey.get(line.productKey) ?? 0,
      opening: line.opening,
      deliveries: line.delivery,
      wastage: line.wastage,
      closing: line.closing,
    })),
    sales: week.status === "draft" ? [] : week.sales.map((sale) => ({ menuItem: sale.menuItem, qty: sale.qty })),
  }))
  return { products, recipes, weeks }
}

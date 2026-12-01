import { isTotalLabel, normaliseName, parseNumber } from "@/lib/sheet-map"

export type StockHoldingLine = {
  name: string
  category: string
  unit: string
  unitCost: number
  opening: number
  deliveries: number
  wastage: number
  closing: number
  theo: number
}

export type StockHoldingReport = {
  kind: "luna-stock-holding" | "wet-result"
  site: string | null
  weekEnding: string | null
  periodStart: string | null
  lines: StockHoldingLine[]
  warnings: string[]
  /** PDF / print acceptance. null when the source does not say (xlsx). */
  acceptance?: "draft" | "accepted" | null
}

function ukToIso(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/)
  if (!match) return null
  const day = match[1].padStart(2, "0")
  const month = match[2].padStart(2, "0")
  let year = match[3]
  if (year.length === 2) year = `20${year}`
  return `${year}-${month}-${day}`
}

function mapCategory(raw: string): string {
  const text = raw.toLowerCase().replace(/^\.+/, "")
  if (text.includes("beer") || text.includes("cider") || text.includes("alcopop")) return "Beer"
  if (text.includes("wine") || text.includes("prosecco") || text.includes("sparkling")) return "Wine"
  if (text.includes("soft") || text.includes("mineral") || text.includes("juice") || text.includes("postmix")) {
    return "Soft drinks"
  }
  if (
    text.includes("spirit") ||
    text.includes("liqueur") ||
    text.includes("whiskey") ||
    text.includes("whisky") ||
    text.includes("vodka") ||
    text.includes("gin") ||
    text.includes("rum") ||
    text.includes("agave") ||
    text.includes("shot") ||
    text.includes("fortified")
  ) {
    return "Spirits"
  }
  if (text.includes("prep") || text.includes("cocktail") || text.includes("ingred") || text.includes("food")) {
    return "Food"
  }
  return "Food"
}

function flattenHeaders(top: string[], bottom: string[]): string[] {
  return top.map((cell, index) => {
    const a = cell.trim()
    const b = (bottom[index] ?? "").trim()
    if (a && b && normaliseName(a) !== normaliseName(b)) return `${a} ${b}`.trim()
    return a || b || `Column ${index + 1}`
  })
}

function findColumn(headers: string[], aliases: string[]): number {
  let best = -1
  let score = 0
  headers.forEach((header, index) => {
    const name = normaliseName(header)
    aliases.forEach((alias, aliasIndex) => {
      const weight = aliases.length - aliasIndex
      if (name === alias && weight + 10 > score) {
        best = index
        score = weight + 10
      } else if (name.includes(alias) && weight + 4 > score) {
        best = index
        score = weight + 4
      }
    })
  })
  return best
}

function preambleText(matrix: string[][], rows: number): string {
  return matrix
    .slice(0, rows)
    .map((row) => row.filter(Boolean).join(" "))
    .join("\n")
}

function extractSiteAndDates(text: string): {
  site: string | null
  periodStart: string | null
  weekEnding: string | null
} {
  const site =
    text.match(/(?:site|location|venue|branch)\s*[:\-]\s*([^\n]+)/i)?.[1]?.trim().replace(/\s+/g, " ") ??
    text.match(/report\s+for\s+([^,\n]+)/i)?.[1]?.trim().replace(/\s+/g, " ") ??
    null
  const range = text.match(
    /(?:from|period)?\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\s*(?:to|[-–])\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
  )
  return {
    site,
    periodStart: range ? ukToIso(range[1]) : null,
    weekEnding: range ? ukToIso(range[2]) : null,
  }
}

function unitCostFrom(closing: number, stockValue: number | null, theo: number, consumptionCost: number | null): number {
  if (closing > 0.0001 && stockValue != null && stockValue > 0) return stockValue / closing
  if (theo > 0.0001 && consumptionCost != null && consumptionCost > 0) return consumptionCost / theo
  return 0
}

function isSectionOrTotal(name: string, category: string): boolean {
  if (!name) return true
  if (isTotalLabel(name)) return true
  if (normaliseName(name) === normaliseName(category) && !/\d/.test(name)) return true
  return false
}

export function detectStockHolding(matrix: string[][]): "luna-stock-holding" | "wet-result" | null {
  const head = preambleText(matrix, 14).toLowerCase()
  if (head.includes("stock holding") && head.includes("purchase name")) return "luna-stock-holding"
  if (head.includes("purchase name") && head.includes("opening stock") && head.includes("closing stock")) {
    return "luna-stock-holding"
  }
  if (head.includes("wet result") || (head.includes("description") && head.includes("open") && head.includes("close"))) {
    if (head.includes("wet") || head.includes("managers count") || head.includes("stock code")) return "wet-result"
  }
  const joined = matrix.slice(0, 20).flat().map((cell) => cell.toLowerCase()).join(" ")
  if (joined.includes("purchase name") && joined.includes("opening stock")) return "luna-stock-holding"
  if (joined.includes("description") && joined.includes("open") && joined.includes("sales") && joined.includes("waste")) {
    return "wet-result"
  }
  return null
}

function parseLuna(matrix: string[][]): StockHoldingReport {
  const warnings: string[] = []
  let headerTop = -1
  for (let index = 0; index < Math.min(matrix.length, 30); index += 1) {
    const row = matrix[index].map((cell) => normaliseName(cell))
    if (row.includes("purchase name") && row.some((cell) => cell.includes("opening"))) {
      headerTop = index
      break
    }
  }
  if (headerTop < 0) {
    return {
      kind: "luna-stock-holding",
      site: null,
      weekEnding: null,
      periodStart: null,
      lines: [],
      acceptance: null,
      warnings: ["Could not find the Purchase Name heading in this Stock Holding file."],
    }
  }
  const bottom = matrix[headerTop + 1] ?? []
  const looksLikeSecond =
    bottom.some((cell) => /stock|cost|value/i.test(cell)) &&
    !bottom.some((cell) => /purchase name/i.test(cell) && matrix[headerTop].some((cell) => /purchase name/i.test(cell)))
  const headers = looksLikeSecond
    ? flattenHeaders(matrix[headerTop], bottom)
    : matrix[headerTop].map((cell, index) => cell.trim() || `Column ${index + 1}`)
  const dataStart = looksLikeSecond ? headerTop + 2 : headerTop + 1
  const meta = extractSiteAndDates(preambleText(matrix, headerTop))

  const nameAt = findColumn(headers, ["purchase name", "product name", "description", "item", "name"])
  const unitAt = findColumn(headers, ["unit", "size", "uom"])
  const categoryAt = findColumn(headers, ["sub category", "category", "group"])
  const openingAt = findColumn(headers, ["opening stock", "open", "opening"])
  const purchaseAt = findColumn(headers, ["purchase stock", "purchases", "goods in", "in"])
  const wastageAt = findColumn(headers, ["wastage stock", "waste", "wastage"])
  const closingAt = findColumn(headers, ["closing stock", "close", "closing", "count"])
  const theoAt = findColumn(headers, ["theo reduction", "theoretical", "theo", "sales"])
  const stockValueAt = findColumn(headers, ["stock value"])
  const consumptionCostAt = findColumn(headers, ["consumption cost"])

  if (nameAt < 0 || openingAt < 0 || closingAt < 0) {
    warnings.push("This Stock Holding file is missing Purchase Name, Opening Stock or Closing Stock.")
  }

  const lines: StockHoldingLine[] = []
  for (let index = dataStart; index < matrix.length; index += 1) {
    const row = matrix[index] ?? []
    const name = (row[nameAt] ?? "").trim()
    const categoryRaw = categoryAt >= 0 ? (row[categoryAt] ?? "").trim() : ""
    if (isSectionOrTotal(name, categoryRaw)) continue
    const opening = parseNumber(row[openingAt] ?? "") ?? 0
    const deliveries = purchaseAt >= 0 ? parseNumber(row[purchaseAt] ?? "") ?? 0 : 0
    const wastage = wastageAt >= 0 ? parseNumber(row[wastageAt] ?? "") ?? 0 : 0
    const closing = parseNumber(row[closingAt] ?? "")
    if (closing == null) continue
    const theo = theoAt >= 0 ? parseNumber(row[theoAt] ?? "") ?? 0 : 0
    const stockValue = stockValueAt >= 0 ? parseNumber(row[stockValueAt] ?? "") : null
    const consumptionCost = consumptionCostAt >= 0 ? parseNumber(row[consumptionCostAt] ?? "") : null
    lines.push({
      name,
      category: mapCategory(categoryRaw || "Food"),
      unit: unitAt >= 0 ? (row[unitAt] ?? "").trim() || "each" : "each",
      unitCost: Math.round(unitCostFrom(closing, stockValue, theo, consumptionCost) * 10000) / 10000,
      opening,
      deliveries,
      wastage,
      closing,
      theo: Math.max(theo, 0),
    })
  }

  if (!lines.length) warnings.push("No stock lines were found under the headings.")
  return {
    kind: "luna-stock-holding",
    site: meta.site,
    weekEnding: meta.weekEnding,
    periodStart: meta.periodStart,
    lines,
    acceptance: null,
    warnings,
  }
}

function parseWetResult(matrix: string[][]): StockHoldingReport {
  const warnings: string[] = []
  let headerIndex = -1
  for (let index = 0; index < Math.min(matrix.length, 30); index += 1) {
    const row = matrix[index].map((cell) => normaliseName(cell))
    if (row.includes("description") && row.includes("open") && (row.includes("close") || row.includes("sales"))) {
      headerIndex = index
      break
    }
  }
  if (headerIndex < 0) {
    return {
      kind: "wet-result",
      site: null,
      weekEnding: null,
      periodStart: null,
      lines: [],
      acceptance: null,
      warnings: ["Could not find the Description / Open / Close headings in this Wet Result file."],
    }
  }
  const headers = matrix[headerIndex].map((cell, index) => cell.trim() || `Column ${index + 1}`)
  const meta = extractSiteAndDates(preambleText(matrix, headerIndex))
  const nameAt = findColumn(headers, ["description", "product", "item", "name"])
  const unitAt = findColumn(headers, ["size", "unit"])
  const costAt = findColumn(headers, ["cost", "unit cost"])
  const openingAt = findColumn(headers, ["open", "opening"])
  const deliveryAt = findColumn(headers, ["in", "goods", "delivery", "purchases"])
  // Wet Result often has two "In" columns (Goods / Moves). Prefer the first In after Open.
  let deliveryColumn = deliveryAt
  if (deliveryColumn < 0) {
    deliveryColumn = headers.findIndex((header, index) => index > openingAt && normaliseName(header) === "in")
  }
  const wastageAt = findColumn(headers, ["waste", "wastage"])
  const closingAt = findColumn(headers, ["close", "closing", "count"])
  const theoAt = findColumn(headers, ["sales", "usage", "theo"])

  let currentCategory = "Food"
  const lines: StockHoldingLine[] = []
  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const row = matrix[index] ?? []
    const filled = row.map((cell) => cell.trim()).filter(Boolean)
    if (!filled.length) continue
    const name = (row[nameAt] ?? "").trim()
    const allSame = filled.length >= 3 && filled.every((cell) => normaliseName(cell) === normaliseName(filled[0]))
    if (allSame || (!name && filled[0])) {
      const label = name || filled[0]
      if (!isTotalLabel(label)) currentCategory = mapCategory(label)
      continue
    }
    if (isTotalLabel(name) || !name) continue
    const opening = parseNumber(row[openingAt] ?? "") ?? 0
    const deliveries = deliveryColumn >= 0 ? parseNumber(row[deliveryColumn] ?? "") ?? 0 : 0
    const wastage = wastageAt >= 0 ? parseNumber(row[wastageAt] ?? "") ?? 0 : 0
    const closing = parseNumber(row[closingAt] ?? "")
    if (closing == null) continue
    const theo = theoAt >= 0 ? parseNumber(row[theoAt] ?? "") ?? 0 : 0
    const unitCost = costAt >= 0 ? parseNumber(row[costAt] ?? "") ?? 0 : 0
    lines.push({
      name,
      category: currentCategory,
      unit: unitAt >= 0 ? (row[unitAt] ?? "").trim() || "each" : "each",
      unitCost,
      opening,
      deliveries,
      wastage,
      closing,
      theo: Math.max(theo, 0),
    })
  }

  if (!lines.length) warnings.push("No stock lines were found in this Wet Result file.")
  return {
    kind: "wet-result",
    site: meta.site,
    weekEnding: meta.weekEnding,
    periodStart: meta.periodStart,
    lines,
    acceptance: null,
    warnings,
  }
}

export function parseStockHoldingMatrix(matrix: string[][]): StockHoldingReport | null {
  const kind = detectStockHolding(matrix)
  if (!kind) return null
  return kind === "luna-stock-holding" ? parseLuna(matrix) : parseWetResult(matrix)
}

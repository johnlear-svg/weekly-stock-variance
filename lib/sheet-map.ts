export type ColumnSuggestion = {
  item: string | null
  qty: string | null
  revenue: string | null
}

export type AggregatedSale = {
  menuItem: string
  qty: number
  net: number | null
}

const ITEM_ALIASES = [
  "product name",
  "product description",
  "menu item",
  "item name",
  "plu name",
  "description",
  "product",
  "item",
  "name",
]

const QTY_ALIASES = [
  "qty sold",
  "quantity sold",
  "sales qty",
  "sold qty",
  "units sold",
  "quantity",
  "qty",
  "units",
  "volume",
  "count",
]

const REVENUE_ALIASES = [
  "net sales",
  "net amount",
  "net value",
  "sales value",
  "net",
  "gross sales",
  "gross",
  "revenue",
  "value",
  "total sales",
  "sales",
]

export function normaliseName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
}

export function parseNumber(raw: string): number | null {
  let text = raw.trim()
  if (!text || text === "-" || text === "–") return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  text = text.replace(/£/g, "").replace(/,/g, "").replace(/%/g, "").trim()
  if (!text) return null
  const value = Number(text)
  if (!Number.isFinite(value)) return null
  return negative ? -value : value
}

export function isTotalLabel(name: string): boolean {
  const text = name.trim()
  return /^(grand\s+)?total\b/i.test(text) || /\btotal$/i.test(text) || /^sub\s*total\b/i.test(text)
}

function aliasScore(header: string, aliases: string[]): number {
  const name = normaliseName(header)
  let best = 0
  aliases.forEach((alias, index) => {
    const weight = aliases.length - index
    if (name === alias) best = Math.max(best, 10 + weight)
    else if (name.includes(alias)) best = Math.max(best, 4 + weight)
  })
  return best
}

export function suggestColumns(headers: string[]): ColumnSuggestion {
  let item: { name: string; score: number } | null = null
  let qty: { name: string; score: number } | null = null
  let revenue: { name: string; score: number } | null = null
  for (const header of headers) {
    const itemScore = aliasScore(header, ITEM_ALIASES)
    const qtyScore = aliasScore(header, QTY_ALIASES)
    const revenueScore = aliasScore(header, REVENUE_ALIASES)
    if (itemScore > (item?.score ?? 0)) item = { name: header, score: itemScore }
    if (qtyScore > (qty?.score ?? 0)) qty = { name: header, score: qtyScore }
    if (revenueScore > (revenue?.score ?? 0)) revenue = { name: header, score: revenueScore }
  }
  return {
    item: item && item.score >= 4 ? item.name : null,
    qty: qty && qty.score >= 4 ? qty.name : null,
    revenue: revenue && revenue.score >= 4 ? revenue.name : null,
  }
}

export function findHeaderRow(matrix: string[][]): number {
  let bestIndex = 0
  let bestScore = -1
  const limit = Math.min(matrix.length, 40)
  for (let index = 0; index < limit; index += 1) {
    const headers = matrix[index].map((cell) => cell.trim()).filter(Boolean)
    if (headers.length < 2) continue
    const suggestion = suggestColumns(matrix[index].map((cell) => cell.trim()))
    let score = 0
    if (suggestion.item) score += 5
    if (suggestion.qty) score += 5
    if (suggestion.revenue) score += 2
    score += Math.min(headers.length, 6)
    if (score > bestScore) {
      bestScore = score
      bestIndex = index
    }
  }
  return bestScore >= 10 ? bestIndex : 0
}

export function rowRecords(matrix: string[][], headerIndex: number): {
  headers: string[]
  rows: Record<string, string>[]
} {
  const rawHeaders = matrix[headerIndex] ?? []
  const headers: string[] = []
  const seen = new Map<string, number>()
  rawHeaders.forEach((cell, index) => {
    const base = cell.trim() || `Column ${index + 1}`
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    headers.push(count === 0 ? base : `${base} (${count + 1})`)
  })
  const rows: Record<string, string>[] = []
  for (let index = headerIndex + 1; index < matrix.length; index += 1) {
    const line = matrix[index] ?? []
    if (line.every((cell) => !cell.trim())) continue
    const record: Record<string, string> = {}
    headers.forEach((header, cellIndex) => {
      record[header] = (line[cellIndex] ?? "").trim()
    })
    rows.push(record)
  }
  return { headers, rows }
}

export function extractMeta(preamble: string[]): { site: string | null; dates: string[] } {
  const text = preamble.join(" \n ")
  const siteMatch = text.match(/(?:site|location|venue|branch|outlet)\s*[:\-]\s*([A-Za-z0-9_-]+)/i)
  const dates = text.match(/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/g) ?? []
  return { site: siteMatch?.[1] ?? null, dates }
}

export function aggregateRows(
  rows: Record<string, string>[],
  itemColumn: string,
  qtyColumn: string,
  revenueColumn: string | null,
): AggregatedSale[] {
  const grouped = new Map<string, AggregatedSale>()
  for (const row of rows) {
    const menuItem = (row[itemColumn] ?? "").trim()
    if (!menuItem || isTotalLabel(menuItem)) continue
    const qty = parseNumber(row[qtyColumn] ?? "")
    if (qty == null || qty === 0) continue
    const net = revenueColumn ? parseNumber(row[revenueColumn] ?? "") : null
    const key = normaliseName(menuItem)
    const existing = grouped.get(key)
    if (existing) {
      existing.qty += qty
      if (net != null) existing.net = (existing.net ?? 0) + net
    } else {
      grouped.set(key, { menuItem, qty, net })
    }
  }
  return [...grouped.values()].sort((a, b) => b.qty - a.qty)
}

export function looksLikeNonStock(name: string): boolean {
  return /service charge|gratuity|deposit|voucher|gift card|discount|tip\b|tab deposit/i.test(name)
}

export type SimpleQtyRow = {
  name: string
  qty: number
  note: string | null
}

export function parseSimpleQtyRows(matrix: string[][]): {
  rows: SimpleQtyRow[]
  headers: string[]
  warning: string | null
} {
  if (!matrix.length) return { rows: [], headers: [], warning: "The file is empty." }
  const headerIndex = findHeaderRow(matrix)
  const { headers, rows } = rowRecords(matrix, headerIndex)
  const suggestion = suggestColumns(headers)
  const noteHeader =
    headers.find((header) => /reason|note|reference|invoice|comment/i.test(header)) ?? null
  if (!suggestion.item || !suggestion.qty) {
    return {
      rows: [],
      headers,
      warning: "Could not see a product column and a quantity column. Check the headings.",
    }
  }
  const parsed: SimpleQtyRow[] = []
  for (const row of rows) {
    const name = (row[suggestion.item] ?? "").trim()
    if (!name || isTotalLabel(name)) continue
    const qty = parseNumber(row[suggestion.qty] ?? "")
    if (qty == null) continue
    parsed.push({ name, qty, note: noteHeader ? row[noteHeader] || null : null })
  }
  return { rows: parsed, headers, warning: parsed.length ? null : "No quantity rows were found." }
}

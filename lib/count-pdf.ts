import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { isTotalLabel, normaliseName, parseNumber } from "@/lib/sheet-map"
import type { StockHoldingLine, StockHoldingReport } from "@/lib/stock-holding"

type TextItem = { str: string; x: number; y: number }

const COL = {
  nameEnd: 150,
  unitEnd: 200,
  openingEnd: 240,
  purchaseEnd: 280,
  wastageEnd: 320,
  closingEnd: 360,
  consumedEnd: 410,
  theoStart: 520,
  theoEnd: 565,
  stockValueStart: 650,
  stockValueEnd: 705,
}

function moneyOrNumber(raw: string): number | null {
  const cleaned = raw.replace(/£/g, "").replace(/,/g, "").trim()
  if (!cleaned || cleaned === "-------" || /^--/.test(cleaned)) return null
  return parseNumber(cleaned)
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

function groupRows(items: TextItem[]): TextItem[][] {
  const buckets = new Map<number, TextItem[]>()
  for (const item of items) {
    const key = Math.round(item.y)
    const list = buckets.get(key) ?? []
    list.push(item)
    buckets.set(key, list)
  }
  return [...buckets.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, row]) => row.sort((a, b) => a.x - b.x))
}

function cellIn(row: TextItem[], start: number, end: number): string {
  return row
    .filter((item) => item.x >= start && item.x < end)
    .map((item) => item.str)
    .join(" ")
    .trim()
}

function isSectionHeader(row: TextItem[]): boolean {
  const text = row.map((item) => item.str).join(" ")
  if (/TOTALS/i.test(text)) return false
  if (row.length <= 3 && row.every((item) => item.x < 200)) {
    const label = text.trim()
    if (!label) return false
    if (/purchase name|opening stock|header:|stock holding|from:|page \d/i.test(label)) return false
    if (/beer|cider|soft|spirit|wine|prep|fortified|liqueur|shot|juice|postmix|packaged|draught/i.test(label)) {
      return true
    }
  }
  return false
}

function parseProductRow(row: TextItem[], category: string): StockHoldingLine | null {
  const rawName = cellIn(row, 0, COL.nameEnd)
  if (!rawName || isTotalLabel(rawName) || /^totals\b/i.test(rawName)) return null
  if (/purchase name|opening stock|stock holding/i.test(rawName)) return null
  const unit = cellIn(row, COL.nameEnd, COL.unitEnd) || "each"
  const opening = moneyOrNumber(cellIn(row, COL.unitEnd, COL.openingEnd)) ?? 0
  const purchaseRaw = cellIn(row, COL.openingEnd, COL.purchaseEnd)
  const deliveries = moneyOrNumber(purchaseRaw) ?? 0
  const wastage = moneyOrNumber(cellIn(row, COL.purchaseEnd, COL.wastageEnd)) ?? 0
  const closing = moneyOrNumber(cellIn(row, COL.wastageEnd, COL.closingEnd))
  if (closing == null) return null
  const theo = moneyOrNumber(cellIn(row, COL.theoStart, COL.theoEnd)) ?? 0
  const stockValue = moneyOrNumber(cellIn(row, COL.stockValueStart, COL.stockValueEnd))
  const unitCost =
    closing > 0.0001 && stockValue != null && stockValue > 0
      ? Math.round((stockValue / closing) * 10000) / 10000
      : 0
  const rowText = row.map((item) => item.str).join(" ")
  const notScanned = /Ing\s*NS\s*\*/i.test(rowText)
  const name = rawName.replace(/\s+/g, " ").trim()
  return {
    name: notScanned && !/^Ing\s+NS/i.test(name) ? `Ing NS *${name}` : name,
    category: mapCategory(category),
    unit,
    unitCost,
    opening,
    deliveries,
    wastage,
    closing,
    theo: Math.max(theo, 0),
  }
}

export async function parseStockHoldingPdf(data: Buffer): Promise<StockHoldingReport | null> {
  const pdf = await getDocument({ data: new Uint8Array(data), useSystemFonts: true, isEvalSupported: false }).promise
  const warnings: string[] = []
  const lines: StockHoldingLine[] = []
  let site: string | null = null
  let periodStart: string | null = null
  let weekEnding: string | null = null
  let accepted = true
  let currentCategory = "Food"

  for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex += 1) {
    const page = await pdf.getPage(pageIndex)
    const content = await page.getTextContent()
    const items: TextItem[] = []
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue
      items.push({ str: item.str.trim(), x: item.transform[4], y: item.transform[5] })
    }
    const pageText = items.map((item) => item.str).join(" ")
    if (/Not Accepted/i.test(pageText)) accepted = false
    else if (/Accepted Date/i.test(pageText)) accepted = true
    if (!site) {
      const siteItem = items.find((item) => /Luna Springs/i.test(item.str))
      if (siteItem) site = siteItem.str
      else {
        const match = pageText.match(/Site Name:\s*([A-Za-z][A-Za-z0-9 '&-]*)/i)
        if (match) site = match[1].trim()
      }
    }
    if (!weekEnding) {
      const from = pageText.match(/From:\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i)?.[1]
      const to = pageText.match(/To:\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i)?.[1]
      if (from) periodStart = ukToIso(from)
      if (to) weekEnding = ukToIso(to)
    }

    for (const row of groupRows(items)) {
      const joined = row.map((item) => item.str).join(" ")
      if (/TOTALS/i.test(joined)) continue
      if (isSectionHeader(row)) {
        currentCategory = row.map((item) => item.str).join(" ")
        continue
      }
      if (!row.some((item) => item.x >= COL.unitEnd && item.x < COL.closingEnd)) continue
      const line = parseProductRow(row, currentCategory)
      if (line) lines.push(line)
    }
  }

  if (!lines.length) {
    warnings.push("No product lines could be read from this stock count PDF.")
    return null
  }

  return {
    kind: "luna-stock-holding",
    site,
    weekEnding,
    periodStart,
    lines,
    acceptance: accepted ? "accepted" : "draft",
    warnings: accepted
      ? warnings
      : [...warnings, "This print says Not Accepted — treat it as a draft count before finalising."],
  }
}

export function looksLikeStockHoldingPdf(filename: string, data: Buffer): boolean {
  const lower = filename.toLowerCase()
  if (!lower.endsWith(".pdf")) return false
  const head = data.subarray(0, Math.min(data.length, 64_000)).toString("latin1")
  return /Stock Holding|Purchase Name|Theo/i.test(head) || true
}

export function stripCountDecorators(name: string): string {
  return name.replace(/^Ing\s+NS\s*\*\s*/i, "").replace(/\s+/g, " ").trim()
}

export function countMatchKey(name: string): string {
  return normaliseName(stripCountDecorators(name))
}

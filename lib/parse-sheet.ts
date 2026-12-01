import ExcelJS from "exceljs"
import Papa from "papaparse"
import { extractMeta, findHeaderRow, rowRecords, suggestColumns, type ColumnSuggestion } from "@/lib/sheet-map"
import { parseStockHoldingPdf } from "@/lib/count-pdf"
import { parseStockHoldingMatrix, type StockHoldingReport } from "@/lib/stock-holding"

export type ParsedSheet = {
  sheetName: string
  preamble: string[]
  site: string | null
  dates: string[]
  headers: string[]
  rows: Record<string, string>[]
  suggested: ColumnSuggestion
  warnings: string[]
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return ""
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value)
  if (value instanceof Date) {
    const day = String(value.getDate()).padStart(2, "0")
    const month = String(value.getMonth() + 1).padStart(2, "0")
    return `${day}/${month}/${value.getFullYear()}`
  }
  if (typeof value === "object") {
    if ("result" in value && value.result != null) return cellText(value.result as ExcelJS.CellValue)
    if ("richText" in value && Array.isArray(value.richText)) return value.richText.map((part) => part.text).join("")
    if ("text" in value && typeof value.text === "string") return value.text
    if ("sharedFormula" in value || "formula" in value) return ""
  }
  return ""
}

export function matrixFromCsv(text: string): string[][] {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false })
  return parsed.data.map((row) => row.map((cell) => String(cell ?? "").trim()))
}

export async function matrixFromXlsx(data: Buffer): Promise<{ name: string; matrix: string[][] }> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(data as unknown as ExcelJS.Buffer)
  let best: { name: string; matrix: string[][] } | null = null
  workbook.eachSheet((sheet) => {
    const matrix: string[][] = []
    sheet.eachRow({ includeEmpty: true }, (row) => {
      const values: string[] = []
      const width = Math.max(sheet.columnCount, row.cellCount)
      for (let column = 1; column <= width; column += 1) {
        values.push(cellText(row.getCell(column).value))
      }
      matrix.push(values)
    })
    const density = matrix.reduce((sum, row) => sum + row.filter(Boolean).length, 0)
    if (!best || density > best.matrix.reduce((sum, row) => sum + row.filter(Boolean).length, 0)) {
      best = { name: sheet.name, matrix }
    }
  })
  return best ?? { name: "Sheet1", matrix: [] }
}

export function interpretMatrix(matrix: string[][], sheetName: string): ParsedSheet {
  const warnings: string[] = []
  if (!matrix.length) warnings.push("The file has no rows.")
  const headerIndex = findHeaderRow(matrix)
  const preamble = matrix.slice(0, headerIndex).map((row) => row.filter(Boolean).join(" · ")).filter(Boolean)
  const meta = extractMeta(preamble)
  const { headers, rows } = rowRecords(matrix, headerIndex)
  const suggested = suggestColumns(headers)
  if (!suggested.item || !suggested.qty) {
    warnings.push("Pick the product column and the quantity column. The headings were not obvious.")
  }
  if (headerIndex > 0) {
    warnings.push("Title rows above the headings were skipped. Check the columns before importing.")
  }
  return { sheetName, preamble, site: meta.site, dates: meta.dates, headers, rows, suggested, warnings }
}

export async function parseSalesFile(filename: string, data: Buffer): Promise<ParsedSheet> {
  const lower = filename.toLowerCase()
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) {
    const sheet = await matrixFromXlsx(data)
    return interpretMatrix(sheet.matrix, sheet.name)
  }
  const text = data.toString("utf8")
  return interpretMatrix(matrixFromCsv(text), "CSV")
}

export async function parseWorkbookMatrix(filename: string, data: Buffer): Promise<{ name: string; matrix: string[][] }> {
  const lower = filename.toLowerCase()
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) {
    return matrixFromXlsx(data)
  }
  return { name: "CSV", matrix: matrixFromCsv(data.toString("utf8")) }
}

export async function parseStockHoldingFile(filename: string, data: Buffer): Promise<StockHoldingReport | null> {
  const lower = filename.toLowerCase()
  if (lower.endsWith(".pdf")) {
    return parseStockHoldingPdf(data)
  }
  const sheet = await parseWorkbookMatrix(filename, data)
  return parseStockHoldingMatrix(sheet.matrix)
}

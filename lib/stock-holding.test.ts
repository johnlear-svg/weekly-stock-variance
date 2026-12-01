import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { detectStockHolding, parseStockHoldingMatrix } from "@/lib/stock-holding"
import { matrixFromXlsx, parseStockHoldingFile } from "@/lib/parse-sheet"

const sampleDir = join(process.cwd(), "public/samples")

test("demo Stock Holding we 1st maps site, dates and product names", async () => {
  const report = await parseStockHoldingFile(
    "Stock Holding we 1st.xlsx",
    readFileSync(join(sampleDir, "luna-springs-stock-holding-we-1st.xlsx")),
  )
  assert.ok(report)
  assert.equal(report.kind, "luna-stock-holding")
  assert.match(report.site ?? "", /Luna Springs/)
  assert.equal(report.periodStart, "2026-10-26")
  assert.equal(report.weekEnding, "2026-11-01")
  assert.ok(report.lines.length >= 150)
  const madri = report.lines.find((line) => line.name === "Madri Draught")
  assert.ok(madri)
  assert.equal(madri.category, "Beer")
})

test("demo we 8th and we 15 parse consecutive week endings", async () => {
  const eighth = await parseStockHoldingFile(
    "we 8th.xlsx",
    readFileSync(join(sampleDir, "luna-springs-stock-holding-we-8th.xlsx")),
  )
  const fifteenth = await parseStockHoldingFile(
    "we 15.xlsx",
    readFileSync(join(sampleDir, "luna-springs-stock-holding-we-15.xlsx")),
  )
  assert.equal(eighth?.weekEnding, "2026-11-08")
  assert.equal(fifteenth?.weekEnding, "2026-11-15")
  assert.ok((eighth?.lines.length ?? 0) > 150)
  assert.ok((fifteenth?.lines.length ?? 0) > 150)
})

test("Wet Result (Week 41 style) remains a secondary format", () => {
  const matrix = [
    ["Wet Result Report"],
    ["Site: Demo Bar"],
    ["From: 06/10/2025 to 12/10/2025"],
    [],
    ["Description", "Size", "Cost", "Open", "In", "Waste", "Close", "Sales"],
    ["Spirits", "Spirits", "Spirits", "Spirits", "Spirits", "Spirits", "Spirits", "Spirits"],
    ["Gordon's Gin", "70cl", "12.5", "2", "1", "0", "2.2", "0.8"],
    ["Beer", "Beer", "Beer", "Beer", "Beer", "Beer", "Beer", "Beer"],
    ["Peroni", "330ml", "1.1", "48", "24", "2", "40", "30"],
    ["Total", "", "", "50", "25", "2", "42.2", "30.8"],
  ]
  assert.equal(detectStockHolding(matrix), "wet-result")
  const report = parseStockHoldingMatrix(matrix)
  assert.ok(report)
  assert.equal(report.kind, "wet-result")
  assert.equal(report.site, "Demo Bar")
  assert.equal(report.weekEnding, "2025-10-12")
  assert.equal(report.lines.length, 2)
})

test("xlsx matrix reader keeps Stock Value numeric for unit cost", async () => {
  const sheet = await matrixFromXlsx(readFileSync(join(sampleDir, "luna-springs-stock-holding-we-1st.xlsx")))
  const header = sheet.matrix[10]
  assert.ok(header.some((cell) => /stock value/i.test(cell)))
  const madri = sheet.matrix.find((row) => row[1] === "Madri Draught")
  assert.ok(madri)
  assert.ok(!madri.some((cell) => cell.includes("[object Object]")))
})

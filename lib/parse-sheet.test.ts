import assert from "node:assert/strict"
import test from "node:test"
import ExcelJS from "exceljs"
import { aggregateRows } from "@/lib/sheet-map"
import { interpretMatrix, matrixFromCsv, matrixFromXlsx } from "@/lib/parse-sheet"

const SAMPLE = `Product Sales
Site: CRU2
From: 16/11/2026 To: 22/11/2026

Major Group,Product Group,Product,Qty,Gross,Net,VAT
Spirits,Gin,Gordon's & tonic,10,85,70.83,14.17
Spirits,Vodka,Grey Goose vodka,4,36,30,6
,,Total,14,121,100.83,20.17
`

test("a till export with a title block maps product, quantity and net", () => {
  const parsed = interpretMatrix(matrixFromCsv(SAMPLE), "CSV")
  assert.equal(parsed.site, "CRU2")
  assert.deepEqual(parsed.dates, ["16/11/2026", "22/11/2026"])
  assert.equal(parsed.suggested.item, "Product")
  assert.equal(parsed.suggested.qty, "Qty")
  assert.equal(parsed.suggested.revenue, "Net")
  const sales = aggregateRows(parsed.rows, parsed.suggested.item!, parsed.suggested.qty!, parsed.suggested.revenue)
  assert.equal(sales.length, 2)
  assert.equal(sales.find((row) => row.menuItem.includes("Gordon"))?.qty, 10)
  assert.ok(!sales.some((row) => /total/i.test(row.menuItem)))
})

test("excel product sales workbook uses the same mapping", async () => {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("Product Sales")
  sheet.addRow(["Product Sales"])
  sheet.addRow(["Site: CRU2"])
  sheet.addRow(["Week: 09"])
  sheet.addRow([])
  sheet.addRow(["Product", "Qty", "Net"])
  sheet.addRow(["Peroni", 12, 55])
  sheet.addRow(["Total", 12, 55])
  const data = Buffer.from(await workbook.xlsx.writeBuffer())
  const matrix = await matrixFromXlsx(data)
  const parsed = interpretMatrix(matrix.matrix, matrix.name)
  assert.equal(parsed.site, "CRU2")
  const sales = aggregateRows(parsed.rows, "Product", "Qty", "Net")
  assert.equal(sales.length, 1)
  assert.equal(sales[0].menuItem, "Peroni")
  assert.equal(sales[0].qty, 12)
})

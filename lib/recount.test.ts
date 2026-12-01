import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { parseStockHoldingFile } from "@/lib/parse-sheet"
import { recommendRecounts } from "@/lib/recount"
import { lunaBook } from "@/lib/luna-demo"

const sampleDir = join(process.cwd(), "public/samples")

test("demo Stock Holding we 22 parses Luna Springs Demo site and dates", async () => {
  const report = await parseStockHoldingFile(
    "we22.xlsx",
    readFileSync(join(sampleDir, "luna-springs-stock-holding-we-22.xlsx")),
  )
  assert.ok(report)
  assert.equal(report.kind, "luna-stock-holding")
  assert.match(report.site ?? "", /Luna Springs/i)
  assert.equal(report.weekEnding, "2026-11-22")
  assert.ok(report.lines.length >= 150)
  assert.ok(report.lines.some((line) => line.name === "Madri Draught"))
})

test("recount checklist ranks large swings against prior demo week", async () => {
  const current = await parseStockHoldingFile(
    "we22.xlsx",
    readFileSync(join(sampleDir, "luna-springs-stock-holding-we-22.xlsx")),
  )
  const prior = await parseStockHoldingFile(
    "we15.xlsx",
    readFileSync(join(sampleDir, "luna-springs-stock-holding-we-15.xlsx")),
  )
  assert.ok(current && prior)
  const recommendations = recommendRecounts(current.lines, prior.lines)
  assert.ok(recommendations.length >= 5)
  assert.ok(recommendations[0].score >= recommendations[1].score)
})

test("luna demo seed has 10 weeks and real product names with invented figures", () => {
  const book = lunaBook()
  assert.equal(book.weeks.length, 10)
  assert.equal(book.weeks.filter((week) => week.status === "submitted").length, 9)
  assert.equal(book.weeks[9].status, "draft")
  assert.ok(book.products.some((product) => product.name === "Madri Draught"))
  assert.ok(book.products.some((product) => product.name === "Tito's Vodka"))
  assert.ok(book.products.length >= 150)
  // Invented costs: Madri unit cost must not match the live ~142.96 figure.
  const madri = book.products.find((product) => product.name === "Madri Draught")
  assert.ok(madri)
  assert.notEqual(madri.unitCost, 142.96)
})

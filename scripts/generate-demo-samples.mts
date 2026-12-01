/**
 * Builds public demo Stock Holding workbooks with real product names and invented figures.
 * Safe to ship in a public repo.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import ExcelJS from "exceljs"
import catalogue from "../lib/luna-catalogue.json"

const root = join(import.meta.dirname, "..")

function hash(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

async function writeWeek(filename: string, from: string, to: string, weekSalt: number) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("Stock Holding")
  sheet.addRow(["Stock Holding"])
  sheet.addRow(["Area : Demo Group"])
  sheet.addRow(["Site : Luna Springs Demo"])
  sheet.addRow(["Manager : Demo Manager"])
  sheet.addRow([`From : ${from} to ${to}`])
  sheet.addRow(["Division and Thread : Wet - Wet Manager"])
  sheet.addRow(["Stock Type : Regular"])
  sheet.addRow(["Period Length : 7 Days"])
  sheet.addRow(["Stock Taker : demo"])
  sheet.addRow(["Accepted Date : demo"])
  sheet.addRow([
    "Sub category",
    "Purchase Name",
    "Unit",
    "Opening Stock",
    "Purchase Stock",
    "Wastage Stock",
    "Closing Stock",
    "Consumed Stock",
    "Variance",
    "",
    "",
    "Consumption Value",
    "Theo Reduction",
    "Consumption Cost",
    "On Hand Days",
    "Stock Value",
  ])
  sheet.addRow(["", "", "", "", "", "", "", "", "Stock", "Cost", "Value", "", "", "", "", ""])

  for (const product of catalogue) {
    const seed = hash(`${product.name}:${weekSalt}`)
    const opening = Math.round(((seed % 500) / 10 + 2) * 100) / 100
    const purchase = seed % 7 === 0 ? Math.round((seed % 20) / 4) : 0
    const wastage = seed % 11 === 0 ? 0.1 : 0
    const theo = Math.round(((seed % 80) / 10) * 100) / 100
    const closing = Math.max(0, Math.round((opening + purchase - wastage - theo * 0.9) * 100) / 100)
    const unitCost = 1 + (seed % 200) / 100
    sheet.addRow([
      product.category,
      product.name,
      product.unit,
      opening,
      purchase,
      wastage,
      closing,
      Math.max(0, opening + purchase - wastage - closing),
      0,
      0,
      0,
      0,
      theo,
      theo * unitCost,
      7,
      closing * unitCost,
    ])
  }

  const target = join(root, "public/samples", filename)
  await workbook.xlsx.writeFile(target)
  console.log("wrote", filename)
}

await writeWeek("luna-springs-stock-holding-we-1st.xlsx", "26/10/2026", "01/11/2026", 1)
await writeWeek("luna-springs-stock-holding-we-8th.xlsx", "02/11/2026", "08/11/2026", 2)
await writeWeek("luna-springs-stock-holding-we-15.xlsx", "09/11/2026", "15/11/2026", 3)
await writeWeek("luna-springs-stock-holding-we-22.xlsx", "16/11/2026", "22/11/2026", 4)

// Remove real count PDFs from the public tree (real figures). Keep importer covered by xlsx + unit tests.
for (const name of ["luna-springs-week-ending-22.pdf", "luna-springs-week-ending-22-final.pdf"]) {
  try {
    const { unlinkSync } = await import("node:fs")
    unlinkSync(join(root, "public/samples", name))
    console.log("removed", name)
  } catch {
    // already gone
  }
}

writeFileSync(
  join(root, "public/samples/README.md"),
  `# Demo samples

These Stock Holding workbooks use **real Luna Springs product names** with **invented quantities and values** for a public demo. They are not live venue figures.
`,
)
console.log("done")

import fs from "node:fs"
import path from "node:path"
import ExcelJS from "exceljs"
import type { DemoBook } from "@/lib/demo-ledger"
import { crownBook } from "@/lib/demo-ledger"
import { formatUkDate } from "@/lib/format"

function csvEscape(value: string | number): string {
  const text = String(value)
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

export async function writeDemoFiles(book: DemoBook = crownBook()): Promise<void> {
  const directory = path.join(process.cwd(), "public", "samples")
  fs.mkdirSync(directory, { recursive: true })
  const draft = book.weeks[book.weeks.length - 1]
  const productByKey = new Map(book.products.map((product) => [product.key, product]))

  const catalogue = ["name,category,unit,unit_cost,par_level"]
  for (const product of book.products) {
    catalogue.push(
      [product.name, product.category, product.unit, product.unitCost, product.par]
        .map(csvEscape)
        .join(","),
    )
  }
  fs.writeFileSync(path.join(directory, "crown-catalogue.csv"), `${catalogue.join("\n")}\n`)

  const counts = ["Product,Count"]
  const deliveries = ["Product,Quantity,Reference"]
  for (const line of draft.lines) {
    const product = productByKey.get(line.productKey)
    if (!product) continue
    counts.push([product.name, line.count].map(csvEscape).join(","))
    if (line.delivery > 0) {
      deliveries.push([product.name, line.delivery, "Week 09 delivery"].map(csvEscape).join(","))
    }
  }
  fs.writeFileSync(path.join(directory, "crown-counts.csv"), `${counts.join("\n")}\n`)
  fs.writeFileSync(path.join(directory, "crown-deliveries.csv"), `${deliveries.join("\n")}\n`)
  fs.writeFileSync(
    path.join(directory, "crown-wastage.csv"),
    "Product,Quantity,Reason\nRibeye steak,2,Overcooked on Saturday\n",
  )

  const salesHeader = ["Major Group", "Product Group", "Product", "Qty", "Gross", "Net", "VAT"]
  const salesRows = draft.sales.map((sale) => {
    const gross = Math.round(sale.net * 1.2 * 100) / 100
    const vat = Math.round((gross - sale.net) * 100) / 100
    const recipe = book.recipes.find((item) => item.menuItem === sale.menuItem)
    const product = recipe ? productByKey.get(recipe.productKey) : undefined
    return [product?.category ?? "", product?.category ?? "", sale.menuItem, sale.qty, gross, sale.net, vat]
  })
  const preamble = [
    ["Product Sales"],
    ["Site: CRU2"],
    ["Week: 09"],
    [`From: 16/11/2026 To: ${formatUkDate(draft.weekEnding)}`],
    [],
  ]
  const csvLines = [...preamble.map((row) => row.join(",")), salesHeader.join(","), ...salesRows.map((row) => row.map(csvEscape).join(",")), `,,Total,${draft.sales.reduce((sum, sale) => sum + sale.qty, 0)}`]
  fs.writeFileSync(path.join(directory, "product-sales-cru2-09.csv"), `${csvLines.join("\n")}\n`)

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("Product Sales")
  for (const row of preamble) sheet.addRow(row)
  sheet.addRow(salesHeader)
  for (const row of salesRows) sheet.addRow(row)
  sheet.addRow(["", "", "Total", draft.sales.reduce((sum, sale) => sum + sale.qty, 0)])
  sheet.getRow(6).font = { bold: true }
  await workbook.xlsx.writeFile(path.join(directory, "product-sales-cru2-09.xlsx"))
}

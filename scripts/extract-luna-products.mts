import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parseStockHoldingFile } from "../lib/parse-sheet.ts"
import { stripCountDecorators } from "../lib/count-pdf.ts"

const root = join(import.meta.dirname, "..")
const files = [
  "public/samples/luna-springs-stock-holding-we-1st.xlsx",
  "public/samples/luna-springs-stock-holding-we-8th.xlsx",
  "public/samples/luna-springs-stock-holding-we-15.xlsx",
  "public/samples/luna-springs-week-ending-22-final.pdf",
]

const byName = new Map<string, { name: string; category: string; unit: string }>()
for (const relative of files) {
  const report = await parseStockHoldingFile(relative, readFileSync(join(root, relative)))
  if (!report) continue
  for (const line of report.lines) {
    const name = stripCountDecorators(line.name)
    if (!byName.has(name)) byName.set(name, { name, category: line.category, unit: line.unit })
  }
}

const products = [...byName.values()].sort(
  (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
)
writeFileSync(join(root, "lib/luna-catalogue.json"), JSON.stringify(products, null, 2) + "\n")
console.log(`Wrote ${products.length} products`)

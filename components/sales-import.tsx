"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { applySales, previewSales, type RecipeDraft, type SaleApplyLine } from "@/lib/actions"
import { formatQty } from "@/lib/format"
import type { ParsedSheet } from "@/lib/parse-sheet"
import { aggregateRows, looksLikeNonStock, normaliseName } from "@/lib/sheet-map"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type ProductOption = { id: number; name: string; unit: string }
type RecipeOption = { menuItem: string; productId: number; portion: number; productName: string; unit: string }

export function SalesImport({
  weekId,
  weekLabel,
  products,
  recipes,
  venueCode,
  savedMap,
}: {
  weekId: number
  weekLabel: string
  products: ProductOption[]
  recipes: RecipeOption[]
  venueCode: string
  savedMap: { item: string; qty: string; revenue: string | null } | null
}) {
  const [parsed, setParsed] = useState<ParsedSheet | null>(null)
  const [itemCol, setItemCol] = useState<string | null>(savedMap?.item ?? null)
  const [qtyCol, setQtyCol] = useState<string | null>(savedMap?.qty ?? null)
  const [revCol, setRevCol] = useState<string | null>(savedMap?.revenue ?? null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [choices, setChoices] = useState<Record<string, { productId: string; portion: string; skip: boolean }>>({})

  const sales = useMemo(() => {
    if (!parsed || !itemCol || !qtyCol) return []
    return aggregateRows(parsed.rows, itemCol, qtyCol, revCol)
  }, [parsed, itemCol, qtyCol, revCol])

  const rows = sales.map((sale) => {
    const matched = recipes.filter((recipe) => normaliseName(recipe.menuItem) === normaliseName(sale.menuItem))
    return { ...sale, matched, choice: choices[sale.menuItem] }
  })

  function onFile(formData: FormData) {
    setError(null)
    start(async () => {
      const result = await previewSales(formData)
      if (result.error || !result.parsed) {
        setError(result.error ?? "Could not read that file.")
        return
      }
      setParsed(result.parsed)
      setItemCol(result.parsed.suggested.item ?? savedMap?.item ?? null)
      setQtyCol(result.parsed.suggested.qty ?? savedMap?.qty ?? null)
      setRevCol(result.parsed.suggested.revenue ?? savedMap?.revenue ?? null)
    })
  }

  function commit() {
    if (!itemCol || !qtyCol) {
      setError("Choose the product column and the quantity column.")
      return
    }
    const lines: SaleApplyLine[] = []
    const recipesToSave: RecipeDraft[] = []
    const missing: string[] = []
    for (const row of rows) {
      lines.push({ menuItem: row.menuItem, qty: row.qty, net: row.net })
      if (row.matched.length) continue
      const choice = choices[row.menuItem]
      if (choice?.skip || looksLikeNonStock(row.menuItem)) continue
      const productId = Number(choice?.productId)
      const portion = Number(choice?.portion)
      if (!productId || !(portion > 0)) {
        missing.push(row.menuItem)
        continue
      }
      recipesToSave.push({ menuItem: row.menuItem, productId, portion })
    }
    if (missing.length) {
      setError(`Still needs a recipe or “not stock”: ${missing.slice(0, 4).join(", ")}.`)
      return
    }
    setError(null)
    start(() => applySales(weekId, lines, recipesToSave, { item: itemCol, qty: qtyCol, revenue: revCol }))
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">Week ending {weekLabel}</p>
        <h1 className="font-heading text-3xl tracking-tight">Till report</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Upload the product sales file from the till. Cellar Book skips the title rows, then asks which column is the
          drink and which is the quantity, so a different EPOS export still works.
        </p>
      </div>

      <div className="rounded-xl border bg-card p-4 text-sm">
        <p className="font-medium">Try the sample for this open week</p>
        <p className="mt-1 text-muted-foreground">
          Named like a real export: Product Sales, site {venueCode || "CRU2"}, week 09. Upload it, confirm the columns, then import.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" render={<a href="/samples/product-sales-cru2-09.xlsx" />}>
            Excel sample
          </Button>
          <Button variant="outline" render={<a href="/samples/product-sales-cru2-09.csv" />}>
            CSV sample
          </Button>
        </div>
      </div>

      <form action={onFile} className="space-y-3 rounded-xl border bg-card p-4">
        <Label htmlFor="file">Sales file</Label>
        <Input id="file" name="file" type="file" accept=".csv,.xlsx,.xlsm,text/csv" required className="h-11" />
        <Button type="submit" disabled={pending} className="h-11">
          {pending && !parsed ? "Reading…" : "Read file"}
        </Button>
      </form>

      {error ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}

      {parsed ? (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-4 text-sm">
            <p>
              Sheet “{parsed.sheetName}”. {parsed.site ? `Site ${parsed.site}. ` : ""}
              {parsed.dates.length ? `Dates seen: ${parsed.dates.join(", ")}.` : ""}
            </p>
            {parsed.site && venueCode && parsed.site.toLowerCase() !== venueCode.toLowerCase() ? (
              <p className="mt-2 text-copper">
                This file is labelled {parsed.site}. The venue you have open is {venueCode}. Check you are in the right place before importing.
              </p>
            ) : null}
            {parsed.warnings.map((warning) => (
              <p key={warning} className="mt-2 text-muted-foreground">
                {warning}
              </p>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <ColumnSelect label="Product name" headers={parsed.headers} value={itemCol} onChange={setItemCol} />
            <ColumnSelect label="Quantity sold" headers={parsed.headers} value={qtyCol} onChange={setQtyCol} />
            <ColumnSelect label="Net sales (optional)" headers={parsed.headers} value={revCol} onChange={(value) => setRevCol(value || null)} />
          </div>

          <div className="space-y-3">
            <h2 className="font-heading text-xl">{rows.length} sold items</h2>
            {rows.map((row) => {
              const ready = row.matched.length > 0 || row.choice?.skip || looksLikeNonStock(row.menuItem)
              return (
                <article key={row.menuItem} className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-medium">{row.menuItem}</h3>
                    <p className="text-sm tabular-nums text-muted-foreground">
                      Sold {row.qty}
                      {row.net != null ? ` · net £${row.net.toFixed(2)}` : ""}
                    </p>
                  </div>
                  {row.matched.length ? (
                    <ul className="mt-2 text-sm text-muted-foreground">
                      {row.matched.map((recipe) => (
                        <li key={`${recipe.productId}-${recipe.portion}`}>
                          Uses {formatQty(recipe.portion * row.qty, recipe.unit)} of {recipe.productName} ({formatQty(recipe.portion, recipe.unit)} each)
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-3 grid gap-3 md:grid-cols-[1fr_8rem_auto] md:items-end">
                      <div className="space-y-1">
                        <Label>Stock item</Label>
                        <Select
                          items={products.map((product) => ({ value: String(product.id), label: product.name }))}
                          value={row.choice?.productId || null}
                          onValueChange={(value) =>
                            setChoices((current) => ({
                              ...current,
                              [row.menuItem]: { productId: value ?? "", portion: current[row.menuItem]?.portion ?? "", skip: false },
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Choose an item" />
                          </SelectTrigger>
                          <SelectContent>
                            {products.map((product) => (
                              <SelectItem key={product.id} value={String(product.id)}>
                                {product.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Each sale uses</Label>
                        <Input
                          inputMode="decimal"
                          className="h-11"
                          placeholder="25"
                          value={row.choice?.portion ?? ""}
                          onChange={(event) =>
                            setChoices((current) => ({
                              ...current,
                              [row.menuItem]: {
                                productId: current[row.menuItem]?.productId ?? "",
                                portion: event.target.value,
                                skip: false,
                              },
                            }))
                          }
                        />
                      </div>
                      <label className="flex items-center gap-2 pb-3 text-sm">
                        <input
                          type="checkbox"
                          checked={Boolean(row.choice?.skip) || (!row.choice && looksLikeNonStock(row.menuItem))}
                          onChange={(event) =>
                            setChoices((current) => ({
                              ...current,
                              [row.menuItem]: {
                                productId: current[row.menuItem]?.productId ?? "",
                                portion: current[row.menuItem]?.portion ?? "",
                                skip: event.target.checked,
                              },
                            }))
                          }
                        />
                        Not stock
                      </label>
                      {!ready ? <p className="text-xs text-copper md:col-span-3">Map this button, or tick “not stock”.</p> : null}
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" className="h-11" disabled={pending} onClick={commit}>
              {pending ? "Importing…" : "Import sales"}
            </Button>
            <Button variant="outline" className="h-11" render={<Link href={`/weeks/${weekId}`} />}>
              Back to the count
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ColumnSelect({
  label,
  headers,
  value,
  onChange,
}: {
  label: string
  headers: string[]
  value: string | null
  onChange: (value: string) => void
}) {
  const options = headers.filter((header, index) => header && headers.indexOf(header) === index)
  const items = options.map((header) => ({ value: header, label: header || "None" }))
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Select items={items} value={value || null} onValueChange={(next) => onChange(next ?? "")}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Choose a column" />
        </SelectTrigger>
        <SelectContent>
          {options.map((header) => (
            <SelectItem key={header} value={header}>
              {header}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

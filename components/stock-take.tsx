"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  importCounts,
  importDeliveries,
  importStockHolding,
  importWastage,
  saveStockTake,
  setWeekStatus,
} from "@/lib/actions"
import { formatMoney, formatQty, formatUkDate } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export type StockLine = {
  productId: number
  name: string
  category: string
  unit: string
  unitCost: number
  parLevel: number | null
  opening: number
  delivery: number
  wastage: number
  theoretical: number
  closing: number | null
}

function parseField(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const number = Number(trimmed.replace(/,/g, ""))
  return Number.isFinite(number) ? number : null
}

export function StockTake({
  weekId,
  weekEnding,
  status,
  notes,
  salesImported,
  lines,
}: {
  weekId: number
  weekEnding: string
  status: "draft" | "submitted"
  notes: string
  salesImported: boolean
  lines: StockLine[]
}) {
  const [rows, setRows] = useState(lines)
  const [note, setNote] = useState(notes)
  const [pending, start] = useTransition()
  const counted = rows.filter((row) => row.closing != null).length
  const grouped = useMemo(() => {
    const map = new Map<string, StockLine[]>()
    for (const row of rows) {
      const list = map.get(row.category) ?? []
      list.push(row)
      map.set(row.category, list)
    }
    return [...map.entries()]
  }, [rows])

  function update(productId: number, patch: Partial<StockLine>) {
    setRows((current) => current.map((row) => (row.productId === productId ? { ...row, ...patch } : row)))
  }

  function save() {
    start(async () => {
      await saveStockTake(
        weekId,
        note,
        rows.map((row) => ({
          productId: row.productId,
          opening: row.opening,
          delivery: row.delivery,
          wastage: row.wastage,
          closing: row.closing,
        })),
      )
      toast.success("Count saved")
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Week ending {formatUkDate(weekEnding)}</p>
          <h1 className="font-heading text-3xl tracking-tight">Stock take</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {counted} of {rows.length} counted
            {status === "submitted" ? " · submitted" : " · still open"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" render={<Link href={`/weeks/${weekId}/sales`} />}>
            Till report
          </Button>
          <Button type="button" variant="outline" render={<Link href={`/weeks/${weekId}/recount`} />}>
            Recounts
          </Button>
          <Button type="button" variant="outline" render={<Link href={`/weeks/${weekId}/variance`} />}>
            Variance
          </Button>
        </div>
      </div>

      {!salesImported ? (
        <div className="rounded-xl border border-copper/40 bg-copper/10 px-4 py-3 text-sm">
          The till report is not in yet, so expected stock cannot be worked out.{" "}
          <Link href={`/weeks/${weekId}/sales`} className="font-medium underline">
            Import it
          </Link>{" "}
          or use the sample file on that page.
        </div>
      ) : null}

      <details className="rounded-xl border bg-card px-4 py-3" open>
        <summary className="cursor-pointer text-sm font-medium">Import a stock holding report</summary>
        <form action={importStockHolding} className="mt-4 space-y-3">
          <input type="hidden" name="weekId" value={weekId} />
          <p className="text-sm text-muted-foreground">
            Drop a Luna Springs <span className="text-foreground">Stock Holding</span> workbook, a draft count PDF, or a
            Week 41-style Wet Result. Cellar Book reads the week dates, creates or updates that week, brings in opening,
            purchases, wastage and count, and uses Theo Reduction as till usage. Draft / Not Accepted PDFs open the
            recount checklist against last week.
          </p>
          <Input name="file" type="file" accept=".xlsx,.xlsm,.csv,.pdf,text/csv,application/pdf" required className="h-11" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11">
              Import stock holding
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              render={<a href="/samples/luna-springs-stock-holding-we-1st.xlsx" />}
            >
              Sample (we 1st)
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              render={<a href="/samples/luna-springs-stock-holding-we-22.xlsx" />}
            >
              Sample (we 22)
            </Button>
          </div>
        </form>
      </details>

      <details className="rounded-xl border bg-card px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">Upload counts, deliveries or wastage alone</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <UploadForm weekId={weekId} action={importCounts} label="Counts" hint="Product, Count" href="/samples/crown-counts.csv" />
          <UploadForm weekId={weekId} action={importDeliveries} label="Deliveries" hint="Product, Quantity" href="/samples/crown-deliveries.csv" />
          <UploadForm weekId={weekId} action={importWastage} label="Wastage" hint="Product, Quantity, Reason" href="/samples/crown-wastage.csv" />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          A file replaces the figure for products it names. Other products stay as they are. Sample files match this open
          week at The Crown. Full stock holding workbooks should use the import above, not these one-column uploads.
        </p>
      </details>

      {grouped.map(([category, items]) => (
        <section key={category} className="space-y-3">
          <h2 className="font-heading text-xl">{category}</h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {items.map((item) => {
              const expected = salesImported ? item.opening + item.delivery - item.theoretical - item.wastage : null
              const variance = item.closing != null && expected != null ? item.closing - expected : null
              return (
                <article key={item.productId} className="rounded-xl border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-medium">{item.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        {formatMoney(item.unitCost)} per {item.unit}
                        {item.parLevel != null ? ` · par ${formatQty(item.parLevel, item.unit)}` : ""}
                      </p>
                    </div>
                    {item.closing != null && item.parLevel != null && item.closing < item.parLevel ? (
                      <span className="rounded-full bg-copper/15 px-2 py-1 text-xs text-copper">Below par</span>
                    ) : null}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field label="Opening" value={item.opening} onChange={(opening) => update(item.productId, { opening: opening ?? 0 })} />
                    <Field label="Delivered" value={item.delivery} onChange={(delivery) => update(item.productId, { delivery: delivery ?? 0 })} />
                    <Field label="Wastage" value={item.wastage} onChange={(wastage) => update(item.productId, { wastage: wastage ?? 0 })} />
                    <Field label="Count" value={item.closing} onChange={(closing) => update(item.productId, { closing })} placeholder="Not counted" />
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {salesImported ? (
                      <>
                        Till used {formatQty(item.theoretical, item.unit)}. Expected left {formatQty(expected ?? 0, item.unit)}.
                        {variance != null ? (
                          <span className={variance < -0.05 ? " text-destructive" : variance > 0.05 ? " text-gain" : ""}>
                            {" "}
                            {variance < -0.05 ? "Short" : variance > 0.05 ? "Over" : "Level"} {formatQty(Math.abs(variance), item.unit)}.
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "Expected stock appears once the till report is imported."
                    )}
                  </p>
                </article>
              )
            })}
          </div>
        </section>
      ))}

      <div className="space-y-2">
        <Label htmlFor="notes">Notes for this week</Label>
        <Textarea id="notes" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Busy Saturday, new bartender on the gin station…" />
      </div>

      <div className="no-print sticky bottom-16 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 md:static">
        <Button type="button" className="h-11" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save count"}
        </Button>
        {status === "draft" ? (
          <form action={setWeekStatus}>
            <input type="hidden" name="weekId" value={weekId} />
            <input type="hidden" name="status" value="submitted" />
            <Button type="submit" variant="secondary" className="h-11">
              Submit week
            </Button>
          </form>
        ) : (
          <form action={setWeekStatus}>
            <input type="hidden" name="weekId" value={weekId} />
            <input type="hidden" name="status" value="draft" />
            <Button type="submit" variant="outline" className="h-11">
              Reopen week
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  placeholder?: string
}) {
  return (
    <label className="space-y-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Input
        inputMode="decimal"
        className="h-11 tabular-nums"
        placeholder={placeholder}
        value={value == null ? "" : String(value)}
        onChange={(event) => onChange(parseField(event.target.value))}
      />
    </label>
  )
}

function UploadForm({
  weekId,
  action,
  label,
  hint,
  href,
}: {
  weekId: number
  action: (formData: FormData) => void
  label: string
  hint: string
  href: string
}) {
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="weekId" value={weekId} />
      <Label>{label}</Label>
      <Input name="file" type="file" accept=".csv,.xlsx,.xlsm,text/csv" required className="h-11" />
      <p className="text-xs text-muted-foreground">{hint}</p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="secondary">
          Upload
        </Button>
        <Button type="button" size="sm" variant="ghost" render={<a href={href} />}>
          Sample
        </Button>
      </div>
    </form>
  )
}

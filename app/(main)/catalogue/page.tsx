import { archiveProduct, importCatalogue, saveProduct } from "@/lib/actions"
import { venueContext } from "@/lib/auth"
import { listProducts } from "@/lib/db"
import { CATEGORIES, formatMoney } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const dynamic = "force-dynamic"

export default async function CataloguePage() {
  const { venue } = await venueContext()
  const products = await listProducts(venue.id)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl tracking-tight">Catalogue</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Everything you count at {venue.name}. Cost is what one unit costs the business, in pounds, because variance is valued at cost.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={saveProduct} className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-medium">Add a product</h2>
          <Field name="name" label="Name" />
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm">
              <span>Category</span>
              <select name="category" className="h-11 w-full rounded-lg border bg-transparent px-3" required defaultValue="Spirits">
                {CATEGORIES.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span>Unit</span>
              <select name="unit" className="h-11 w-full rounded-lg border bg-transparent px-3" required defaultValue="ml">
                {["ml", "bottle", "pint", "portion", "each", "kg"].map((unit) => (
                  <option key={unit}>{unit}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field name="unitCost" label="Cost per unit (£)" type="number" step="0.001" />
            <Field name="parLevel" label="Par level (optional)" type="number" step="1" required={false} />
          </div>
          <Button type="submit" className="h-11">
            Save product
          </Button>
        </form>
        <form action={importCatalogue} className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-medium">Import a CSV</h2>
          <p className="text-sm text-muted-foreground">Columns: name, category, unit, unit_cost, par_level.</p>
          <Input name="file" type="file" accept=".csv,text/csv" required className="h-11" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" className="h-11">
              Import
            </Button>
            <Button variant="outline" className="h-11" render={<a href="/samples/crown-catalogue.csv" />}>
              Sample file
            </Button>
          </div>
        </form>
      </div>
      <div className="space-y-2">
        {products.length === 0 ? <p className="text-sm text-muted-foreground">No products yet.</p> : null}
        {products.map((product) => (
          <details key={product.id} className="rounded-xl border bg-card px-4 py-3">
            <summary className="cursor-pointer">
              <span className="font-medium">{product.name}</span>
              <span className="ml-2 text-sm text-muted-foreground">
                {product.category} · {formatMoney(product.unitCost)} / {product.unit}
                {!product.active ? " · archived" : ""}
              </span>
            </summary>
            <form action={saveProduct} className="mt-3 grid gap-3 md:grid-cols-2">
              <input type="hidden" name="id" value={product.id} />
              <Field name="name" label="Name" defaultValue={product.name} />
              <Field name="category" label="Category" defaultValue={product.category} />
              <Field name="unit" label="Unit" defaultValue={product.unit} />
              <Field name="unitCost" label="Cost per unit (£)" defaultValue={String(product.unitCost)} />
              <Field name="parLevel" label="Par" defaultValue={product.parLevel == null ? "" : String(product.parLevel)} required={false} />
              <div className="flex items-end gap-2">
                <Button type="submit">Update</Button>
              </div>
            </form>
            {product.active ? (
              <form action={archiveProduct} className="mt-2">
                <input type="hidden" name="id" value={product.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Archive
                </Button>
              </form>
            ) : null}
          </details>
        ))}
      </div>
    </div>
  )
}

function Field({
  name,
  label,
  defaultValue,
  type = "text",
  step,
  required = true,
}: {
  name: string
  label: string
  defaultValue?: string
  type?: string
  step?: string
  required?: boolean
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={`${name}-${defaultValue ?? "new"}`}>{label}</Label>
      <Input id={`${name}-${defaultValue ?? "new"}`} name={name} type={type} step={step} required={required} defaultValue={defaultValue} className="h-11" />
    </div>
  )
}

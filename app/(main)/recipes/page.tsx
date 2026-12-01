import { deleteRecipe, saveRecipe } from "@/lib/actions"
import { venueContext } from "@/lib/auth"
import { listProducts, listRecipes } from "@/lib/db"
import { formatQty } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export const dynamic = "force-dynamic"

export default async function RecipesPage() {
  const { venue } = await venueContext()
  const products = (await listProducts(venue.id)).filter((product) => product.active)
  const recipes = await listRecipes(venue.id)
  const names = new Map(products.map((product) => [product.id, product]))
  const groups = new Map<string, typeof recipes>()
  for (const recipe of recipes) {
    const list = groups.get(recipe.menuItem) ?? []
    list.push(recipe)
    groups.set(recipe.menuItem, list)
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl tracking-tight">Recipes</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Tell Cellar Book what one till button uses. A Gordon’s and tonic might be 25 ml of gin and 1 bottle of tonic. Add a line for each ingredient. A wrong portion shows up as the same gap every week.
        </p>
      </div>
      <form action={saveRecipe} className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-[1fr_1fr_8rem_auto] md:items-end">
        <div className="space-y-1">
          <Label htmlFor="menuItem">Till button</Label>
          <Input id="menuItem" name="menuItem" required placeholder="Gordon's & tonic" className="h-11" />
        </div>
        <div className="space-y-1">
          <Label>Stock item</Label>
          <Select
            name="productId"
            required
            items={products.map((product) => ({ value: String(product.id), label: product.name }))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose" />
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
          <Label htmlFor="portion">Each sale uses</Label>
          <Input id="portion" name="portion" type="number" step="0.001" min="0" required placeholder="25" className="h-11" />
        </div>
        <Button type="submit" className="h-11">
          Save
        </Button>
      </form>
      <div className="space-y-3">
        {[...groups.entries()].map(([menu, lines]) => (
          <article key={menu} className="rounded-xl border bg-card p-4">
            <h2 className="font-medium">{menu}</h2>
            <ul className="mt-2 space-y-2">
              {lines.map((line) => {
                const product = names.get(line.productId)
                return (
                  <li key={line.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      {product?.name ?? "Archived item"} · {formatQty(line.portion, product?.unit ?? "")}
                    </span>
                    <form action={deleteRecipe}>
                      <input type="hidden" name="id" value={line.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        Remove
                      </Button>
                    </form>
                  </li>
                )
              })}
            </ul>
          </article>
        ))}
      </div>
    </div>
  )
}

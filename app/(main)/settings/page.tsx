import { createManager, createVenue, saveTolerance } from "@/lib/actions"
import { venueContext } from "@/lib/auth"
import { listUsers } from "@/lib/db"
import { formatMoney } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const dynamic = "force-dynamic"

export default async function SettingsPage() {
  const { user, venue, venues } = await venueContext()
  const people = user.role === "owner" ? await listUsers() : []
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          An item is flagged when the gap is at least {venue.tolerancePct}% of till usage, or at least {formatMoney(venue.toleranceValue)}.
        </p>
      </div>
      <form action={saveTolerance} className="grid max-w-lg gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-medium">Tolerance for {venue.name}</h2>
        <div className="space-y-1">
          <Label htmlFor="tolerancePct">Percentage</Label>
          <Input id="tolerancePct" name="tolerancePct" type="number" step="0.5" min="0" defaultValue={venue.tolerancePct} className="h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="toleranceValue">Or pounds</Label>
          <Input id="toleranceValue" name="toleranceValue" type="number" step="1" min="0" defaultValue={venue.toleranceValue} className="h-11" />
        </div>
        <Button type="submit" className="h-11">
          Save tolerance
        </Button>
      </form>
      <section className="max-w-lg rounded-xl border bg-card p-4 text-sm">
        <h2 className="font-medium">Written explanations</h2>
        <p className="mt-2 text-muted-foreground">
          Every flagged item already gets a plain-English reason from the figures: pouring, wastage, deliveries, miscounts, recipe portions, a busy week, or an unexplained loss. If the server has an OPENAI_API_KEY, the weekly report is rewritten in the same facts. Nothing is sent anywhere without that key.
        </p>
      </section>
      {user.role === "owner" ? (
        <>
          <form action={createVenue} className="grid max-w-lg gap-3 rounded-xl border bg-card p-4">
            <h2 className="font-medium">Add a venue</h2>
            <Field name="name" label="Name" />
            <Field name="address" label="Address" required={false} />
            <Field name="code" label="Site code, if the till uses one" required={false} />
            <Button type="submit" className="h-11">
              Add venue
            </Button>
          </form>
          <form action={createManager} className="grid max-w-lg gap-3 rounded-xl border bg-card p-4">
            <h2 className="font-medium">Add a manager</h2>
            <Field name="name" label="Name" />
            <Field name="email" label="Email" type="email" />
            <Field name="password" label="Password" type="password" />
            <label className="space-y-1 text-sm">
              <span>Venue</span>
              <select name="venueId" className="h-11 w-full rounded-lg border bg-transparent px-3">
                {venues.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" className="h-11">
              Add manager
            </Button>
          </form>
          <section className="max-w-lg space-y-2">
            <h2 className="font-medium">People</h2>
            {people.map((person) => (
              <p key={person.id} className="text-sm">
                {person.name} · {person.email} · {person.role}
                {person.venueId ? ` · ${venues.find((item) => item.id === person.venueId)?.name ?? ""}` : " · all venues"}
              </p>
            ))}
          </section>
        </>
      ) : null}
    </div>
  )
}

function Field({ name, label, type = "text", required = true }: { name: string; label: string; type?: string; required?: boolean }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required={required} className="h-11" />
    </div>
  )
}

import { login } from "@/lib/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <section className="flex flex-col justify-between bg-sidebar px-6 py-8 text-sidebar-foreground md:px-12 md:py-12">
        <div>
          <p className="font-heading text-4xl tracking-tight">Cellar Book</p>
          <p className="mt-4 max-w-sm text-lg text-sidebar-foreground/80">
            The weekly count, the till report, and a plain explanation of where the stock went.
          </p>
        </div>
        <p className="mt-10 text-sm text-sidebar-foreground/70">
          Built for pubs, bars and hotel venues. Figures in pounds. Weeks end on Sunday.
        </p>
      </section>
      <section className="flex items-center px-6 py-10 md:px-12">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="font-heading text-3xl tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Managers see their own venue. The owner can switch between venues.
          </p>
          {params.error ? (
            <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              That email or password was not recognised.
            </p>
          ) : null}
          <form action={login} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11" />
            </div>
            <Button type="submit" className="h-11 w-full">
              Sign in
            </Button>
          </form>
          <div className="mt-8 space-y-2">
            <p className="text-sm font-medium">Demo sign-in, password cellar</p>
            <DemoButton email="eleanor@thecrown.example" label="Eleanor Hart, owner" />
            <DemoButton email="dan@thecrown.example" label="Dan Okonkwo, Crown & Anchor" />
            <DemoButton email="priya@theharbour.example" label="Priya Shah, Harbour Rooms" />
            <DemoButton email="michael@lunasprings.example" label="Michael Scott, Luna Springs Demo" />
          </div>
        </div>
      </section>
    </div>
  )
}

function DemoButton({ email, label }: { email: string; label: string }) {
  return (
    <form action={login}>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="password" value="cellar" />
      <Button type="submit" variant="outline" className="h-11 w-full justify-start">
        {label}
      </Button>
    </form>
  )
}

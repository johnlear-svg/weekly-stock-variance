import { createFirstOwner, login } from "@/lib/actions"
import { ensureDb, sql } from "@/lib/sql"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; setup?: string }>
}) {
  const params = await searchParams
  await ensureDb()
  const users = await sql<{ n: number }>("SELECT COUNT(*)::int AS n FROM users")
  const needsSetup = (users[0]?.n ?? 0) === 0
  const localDemo = !process.env.DATABASE_URL?.trim() && process.env.NODE_ENV !== "production"

  if (needsSetup) {
    return (
      <Shell>
        <h1 className="font-heading text-3xl tracking-tight">Create the owner account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sample venues and fake stock weeks are already loaded. Choose a password only you know — there is no default
          login on this host.
        </p>
        {params.error === "setup" ? (
          <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Enter a name, email, and a password of at least 8 characters.
          </p>
        ) : null}
        <form action={createFirstOwner} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required className="h-11" autoComplete="name" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required className="h-11" autoComplete="username" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              className="h-11"
              autoComplete="new-password"
            />
          </div>
          <Button type="submit" className="h-11 w-full">
            Create owner and sign in
          </Button>
        </form>
      </Shell>
    )
  }

  return (
    <Shell>
      <h1 className="font-heading text-3xl tracking-tight">Sign in</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Managers see their own venue. The owner can switch between venues.
      </p>
      {params.error && params.error !== "setup" ? (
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
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-11"
          />
        </div>
        <Button type="submit" className="h-11 w-full">
          Sign in
        </Button>
      </form>
      {localDemo ? (
        <div className="mt-8 space-y-2 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Local demo accounts</p>
          <p>Use the password from START.md with eleanor@thecrown.example or michael@lunasprings.example.</p>
        </div>
      ) : null}
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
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
        <div className="mx-auto w-full max-w-sm">{children}</div>
      </section>
    </div>
  )
}

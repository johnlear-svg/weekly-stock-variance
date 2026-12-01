"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { BookOpenText, ClipboardList, House, LineChart, LogOut, Menu, Scale } from "lucide-react"
import { logout } from "@/lib/actions"
import { Notice } from "@/components/notice"
import { VenueSwitch } from "@/components/venue-switch"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { cn } from "cn"

type LinkItem = { href: string; label: string }

export function Shell({
  name,
  role,
  browseOnly = false,
  venues,
  activeVenueId,
  countHref,
  varianceHref,
  reportHref,
  children,
}: {
  name: string
  role: string
  browseOnly?: boolean
  venues: { id: number; name: string }[]
  activeVenueId: number
  countHref: string
  varianceHref: string
  reportHref: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const main: { href: string; label: string; icon: typeof House; match: (path: string) => boolean }[] = [
    { href: "/", label: "Today", icon: House, match: (path) => path === "/" },
    {
      href: countHref,
      label: "Count",
      icon: ClipboardList,
      match: (path) =>
        path.startsWith("/weeks/") &&
        !path.includes("/variance") &&
        !path.includes("/report") &&
        !path.includes("/sales") &&
        !path.includes("/recount"),
    },
    {
      href: varianceHref,
      label: "Variance",
      icon: Scale,
      match: (path) => path.includes("/variance") || path.includes("/sales") || path.includes("/recount"),
    },
    { href: reportHref, label: "Report", icon: BookOpenText, match: (path) => path.includes("/report") },
  ]
  const more: LinkItem[] = [
    { href: "/trends", label: "Trends" },
    { href: "/catalogue", label: "Catalogue" },
    { href: "/recipes", label: "Recipes" },
    { href: "/weeks", label: "All weeks" },
    { href: "/settings", label: "Settings" },
  ]

  return (
    <div className="min-h-screen md:pl-60">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="px-5 pt-6 pb-4">
          <p className="font-heading text-2xl tracking-tight">Cellar Book</p>
          <p className="mt-1 text-sm text-sidebar-foreground/70">Weekly stock, in plain figures</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {main.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
                item.match(pathname) ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
          <div className="my-3 h-px bg-sidebar-border" />
          {more.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-lg px-3 py-2 text-sm",
                pathname === item.href ? "bg-sidebar-accent" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="px-4 py-4 text-sm">
          <p className="font-medium">{name}</p>
          <p className="text-sidebar-foreground/70 capitalize">{browseOnly ? "browse-only demo" : role}</p>
          {browseOnly ? (
            <p className="mt-3 text-xs text-sidebar-foreground/70">Shared sample data — view only.</p>
          ) : (
            <form action={logout} className="mt-3">
              <Button
                type="submit"
                variant="secondary"
                className="w-full bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-accent/80"
              >
                <LogOut />
                Sign out
              </Button>
            </form>
          )}
        </div>
      </aside>

      <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur md:px-8">
        <Sheet>
          <SheetTrigger
            className="inline-flex size-11 items-center justify-center rounded-lg border md:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </SheetTrigger>
          <SheetContent side="left" className="bg-sidebar text-sidebar-foreground">
            <SheetHeader>
              <SheetTitle className="font-heading text-2xl text-sidebar-foreground">Cellar Book</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-1 px-4">
              {[...main.map((item) => ({ href: item.href, label: item.label })), ...more].map((item) => (
                <Link key={item.label} href={item.href} className="rounded-lg px-3 py-3 text-base hover:bg-sidebar-accent">
                  {item.label}
                </Link>
              ))}
              {browseOnly ? (
                <p className="mt-4 text-sm text-sidebar-foreground/70">Browse-only public demo.</p>
              ) : (
                <form action={logout}>
                  <Button type="submit" variant="secondary" className="mt-4 w-full">
                    Sign out
                  </Button>
                </form>
              )}
            </div>
          </SheetContent>
        </Sheet>
        <div className="min-w-0 flex-1 md:max-w-xs">
          <VenueSwitch venues={venues} activeId={activeVenueId} />
        </div>
        <p className="hidden text-sm text-muted-foreground sm:block">{name}</p>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-5 pb-28 md:px-8 md:pb-12">
        <Suspense fallback={null}>
          <Notice />
        </Suspense>
        {children}
      </main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-card md:hidden">
        {main.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={cn(
              "flex flex-col items-center gap-1 px-1 py-2 text-[11px]",
              item.match(pathname) ? "text-primary" : "text-muted-foreground",
            )}
          >
            <item.icon className="size-5" />
            {item.label}
          </Link>
        ))}
        <Link
          href="/trends"
          className={cn(
            "flex flex-col items-center gap-1 px-1 py-2 text-[11px]",
            pathname === "/trends" ? "text-primary" : "text-muted-foreground",
          )}
        >
          <LineChart className="size-5" />
          Trends
        </Link>
      </nav>
    </div>
  )
}

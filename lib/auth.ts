import "server-only"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getUserById, listVenues, type User, type Venue } from "@/lib/db"
import { readSession, sessionCookieName, signSession } from "@/lib/session"

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(sessionCookieName())?.value
  const userId = await readSession(token)
  if (!userId) return null
  return (await getUserById(userId)) ?? null
}

export async function requireUser(): Promise<User> {
  const user = await currentUser()
  if (!user) redirect("/login")
  return user
}

export async function venueContext(): Promise<{ user: User; venue: Venue; venues: Venue[] }> {
  const user = await requireUser()
  const allVenues = await listVenues()
  const venues = user.role === "owner" ? allVenues : allVenues.filter((venue) => venue.id === user.venueId)
  const selected = (await cookies()).get("cellar_venue")?.value
  const venue = venues.find((item) => String(item.id) === selected) ?? venues[0]
  if (!venue) redirect("/login")
  return { user, venue, venues }
}

function cookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production"
}

export async function startSession(userId: number, venueId: number | null): Promise<void> {
  const jar = await cookies()
  jar.set(sessionCookieName(), await signSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: cookieSecure(),
  })
  if (venueId) {
    jar.set("cellar_venue", String(venueId), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      secure: cookieSecure(),
    })
  }
}

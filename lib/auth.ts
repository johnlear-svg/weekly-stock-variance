import "server-only"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getUserById, listVenues, type User, type Venue } from "@/lib/db"
import { ensureDb } from "@/lib/sql"
import { readSession, sessionCookieName, signSession } from "@/lib/session"

/** Open browse/try mode: no sign-in wall. Set PUBLIC_DEMO=0 to require real accounts. */
export function isPublicDemo(): boolean {
  const flag = process.env.PUBLIC_DEMO?.trim().toLowerCase()
  if (flag === "0" || flag === "false" || flag === "off") return false
  return true
}

const DEMO_GUEST: User = {
  id: -1,
  email: "demo@cellar.local",
  name: "Demo visitor",
  passwordHash: "",
  role: "manager",
  venueId: null,
}

export function isDemoGuest(user: User): boolean {
  return user.id < 0
}

export async function currentUser(): Promise<User | null> {
  // Public browse-only demo ignores cookies so a prior login cannot unlock writes.
  if (isPublicDemo()) return null
  const token = (await cookies()).get(sessionCookieName())?.value
  const userId = await readSession(token)
  if (!userId) return null
  return (await getUserById(userId)) ?? null
}

export async function requireUser(): Promise<User> {
  const user = await currentUser()
  if (user) return user
  if (isPublicDemo()) {
    await ensureDb()
    const venues = await listVenues()
    const luna = venues.find((venue) => venue.code === "LUNA") ?? venues[0]
    return { ...DEMO_GUEST, venueId: luna?.id ?? null }
  }
  redirect("/login")
}

export async function venueContext(): Promise<{ user: User; venue: Venue; venues: Venue[] }> {
  await ensureDb()
  const user = await requireUser()
  const allVenues = await listVenues()
  const venues =
    user.role === "owner" ? allVenues : allVenues.filter((venue) => venue.id === user.venueId)
  const selected = (await cookies()).get("cellar_venue")?.value
  let venue = venues.find((item) => String(item.id) === selected) ?? venues[0]
  if (!venue && isPublicDemo()) {
    venue = allVenues.find((item) => item.code === "LUNA") ?? allVenues[0]
  }
  if (!venue) redirect(isPublicDemo() ? "/" : "/login")
  return { user, venue, venues: venues.length ? venues : [venue] }
}

function cookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production"
}

export async function startSession(userId: number, venueId: number | null): Promise<void> {
  if (isPublicDemo()) {
    throw new Error("Sign-in is disabled while PUBLIC_DEMO is enabled")
  }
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

import { randomBytes } from "node:crypto"
import { SignJWT, jwtVerify } from "jose"

const COOKIE = "cellar_session"

export function sessionCookieName(): string {
  return COOKIE
}

const globalForSecret = globalThis as unknown as { cellarEphemeralSecret?: string }

function isHosted(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim()) || process.env.NODE_ENV === "production"
}

function secret(): Uint8Array {
  const fromEnv = process.env.SESSION_SECRET?.trim()
  if (fromEnv) return new TextEncoder().encode(fromEnv)
  if (isHosted()) {
    throw new Error("SESSION_SECRET must be set in the hosting environment")
  }
  // Local-only: ephemeral per process, never a fixed string in source.
  globalForSecret.cellarEphemeralSecret ??= randomBytes(32).toString("hex")
  return new TextEncoder().encode(globalForSecret.cellarEphemeralSecret)
}

export async function signSession(userId: number): Promise<string> {
  return new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret())
}

export async function readSession(token: string | undefined): Promise<number | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret())
    const userId = Number(payload.uid)
    return Number.isFinite(userId) ? userId : null
  } catch {
    return null
  }
}

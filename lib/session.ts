import { SignJWT, jwtVerify } from "jose"

const COOKIE = "cellar_session"

export function sessionCookieName(): string {
  return COOKIE
}

function secret(): Uint8Array {
  return new TextEncoder().encode(process.env.SESSION_SECRET || "cellar-book-demo-secret-please-change")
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

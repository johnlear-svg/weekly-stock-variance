import { NextResponse, type NextRequest } from "next/server"
import { readSession, sessionCookieName } from "@/lib/session"

function publicDemoEnabled(): boolean {
  const flag = process.env.PUBLIC_DEMO?.trim().toLowerCase()
  if (flag === "0" || flag === "false" || flag === "off") return false
  return true
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/samples") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.svg"
  ) {
    return NextResponse.next()
  }

  if (publicDemoEnabled()) {
    if (pathname === "/login") {
      return NextResponse.redirect(new URL("/", request.url))
    }
    return NextResponse.next()
  }

  const userId = await readSession(request.cookies.get(sessionCookieName())?.value)
  if (pathname === "/login") {
    if (userId) return NextResponse.redirect(new URL("/", request.url))
    return NextResponse.next()
  }
  if (!userId) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.png$).*)"],
}

"use client"

import { useSearchParams } from "next/navigation"

export function Notice() {
  const notice = useSearchParams().get("notice")
  if (!notice) return null
  return (
    <p className="mb-4 rounded-xl border border-copper/30 bg-copper/10 px-4 py-3 text-sm text-foreground">
      {notice}
    </p>
  )
}

"use client"

import { useTransition } from "react"
import { setVenue } from "@/lib/actions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export function VenueSwitch({
  venues,
  activeId,
}: {
  venues: { id: number; name: string }[]
  activeId: number
}) {
  const [pending, start] = useTransition()
  const items = venues.map((venue) => ({ value: String(venue.id), label: venue.name }))
  if (venues.length < 2) {
    return <p className="truncate text-sm text-muted-foreground">{venues[0]?.name}</p>
  }
  return (
    <Select
      items={items}
      value={String(activeId)}
      disabled={pending}
      onValueChange={(value) => {
        if (!value) return
        const data = new FormData()
        data.set("venueId", value)
        start(() => setVenue(data))
      }}
    >
      <SelectTrigger className="w-full max-w-56 bg-card" aria-label="Venue">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {venues.map((venue) => (
          <SelectItem key={venue.id} value={String(venue.id)}>
            {venue.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

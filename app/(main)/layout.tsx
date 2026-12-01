import { isDemoGuest, venueContext } from "@/lib/auth"
import { loadVenueAnalysis } from "@/lib/queries"
import { Shell } from "@/components/shell"

export const dynamic = "force-dynamic"

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, venue, venues } = await venueContext()
  const { analysis } = await loadVenueAnalysis(venue.id)
  const draft = [...analysis.weeks].reverse().find((week) => week.status === "draft")
  const latest = [...analysis.weeks].reverse().find((week) => week.status === "submitted")
  const focus = draft ?? latest
  return (
    <Shell
      name={user.name}
      role={user.role}
      browseOnly={isDemoGuest(user)}
      venues={venues.map((item) => ({ id: item.id, name: item.name }))}
      activeVenueId={venue.id}
      countHref={focus ? `/weeks/${focus.id}` : "/weeks"}
      varianceHref={focus ? `/weeks/${focus.id}/variance` : "/weeks"}
      reportHref={latest ? `/weeks/${latest.id}/report` : "/weeks"}
    >
      {children}
    </Shell>
  )
}

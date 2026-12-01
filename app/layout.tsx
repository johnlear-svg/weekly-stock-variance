import type { Metadata } from "next"
import { Figtree, Fraunces } from "next/font/google"
import { Providers } from "@/components/providers"
import "./globals.css"

const sans = Figtree({
  subsets: ["latin"],
  variable: "--font-sans",
})

const heading = Fraunces({
  subsets: ["latin"],
  variable: "--font-heading",
})

export const metadata: Metadata = {
  title: {
    default: "Cellar Book",
    template: "%s · Cellar Book",
  },
  description: "Weekly stock takes and variance for pubs, bars and hotels.",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${heading.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

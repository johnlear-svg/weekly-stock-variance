export function formatMoney(value: number): string {
  const formatted = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(Math.abs(value))
  if (value < -0.004) return `−${formatted}`
  return formatted
}

export function formatSignedMoney(value: number): string {
  const formatted = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(Math.abs(value))
  if (value < -0.004) return `−${formatted}`
  if (value > 0.004) return `+${formatted}`
  return formatted
}

function pluralUnit(unit: string, value: number): string {
  if (unit === "ml") return unit
  const singular = Math.abs(Math.abs(value) - 1) < 0.05
  if (singular) return unit
  if (unit === "bottle") return "bottles"
  if (unit === "pint") return "pints"
  if (unit === "portion") return "portions"
  if (unit.endsWith("s")) return unit
  return `${unit}s`
}

export function formatQty(value: number, unit: string): string {
  const abs = Math.abs(value)
  const whole = Math.abs(abs - Math.round(abs)) < 0.05 || abs >= 100
  const digits = whole ? 0 : 1
  const rounded = digits === 0 ? Math.round(value) : Math.round(value * 10) / 10
  const num = new Intl.NumberFormat("en-GB", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(rounded)
  return `${num} ${pluralUnit(unit, rounded)}`
}

export function formatUkDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-")
  if (!year || !month || !day) return iso
  return `${day}/${month}/${year}`
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat("en-GB", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value)
}

export const CATEGORIES = ["Spirits", "Beer", "Wine", "Soft drinks", "Food"] as const

export function categoryRank(category: string): number {
  const index = CATEGORIES.indexOf(category as (typeof CATEGORIES)[number])
  return index === -1 ? CATEGORIES.length : index
}

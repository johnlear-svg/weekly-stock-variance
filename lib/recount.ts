import { countMatchKey, stripCountDecorators } from "@/lib/count-pdf"

export type RecountLine = {
  name: string
  category: string
  unit: string
  unitCost: number
  opening: number
  deliveries: number
  wastage: number
  closing: number
  theo: number
}

export type RecountReasonCode =
  | "opening_mismatch"
  | "large_qty_swing"
  | "high_value_swing"
  | "theo_gap"
  | "odd_consumed"
  | "missing_from_count"
  | "new_on_count"
  | "unit_changed"
  | "not_scanned"

export type RecountRecommendation = {
  name: string
  category: string
  unit: string
  priorClosing: number | null
  opening: number | null
  closing: number | null
  deliveries: number | null
  wastage: number | null
  theo: number | null
  unitCost: number
  priority: number
  score: number
  reasons: { code: RecountReasonCode; detail: string }[]
}

function abs(n: number): number {
  return Math.abs(n)
}

function moneyImpact(qty: number, unitCost: number): number {
  return abs(qty) * Math.max(unitCost, 0)
}

/** Practical cellar-check recommendations before accepting this week's count. */
export function recommendRecounts(
  current: RecountLine[],
  prior: RecountLine[] | null,
  options?: { limit?: number },
): RecountRecommendation[] {
  const limit = options?.limit ?? 25
  const priorByKey = new Map<string, RecountLine>()
  for (const line of prior ?? []) priorByKey.set(countMatchKey(line.name), line)

  const currentKeys = new Set(current.map((line) => countMatchKey(line.name)))
  const results: RecountRecommendation[] = []

  for (const line of current) {
    const key = countMatchKey(line.name)
    const previous = priorByKey.get(key)
    const reasons: RecountRecommendation["reasons"] = []
    let score = 0
    const cost = line.unitCost || previous?.unitCost || 0
    const consumed = line.opening + line.deliveries - line.wastage - line.closing
    const valueMove = moneyImpact(line.closing - line.opening, cost)

    if (/^Ing\s+NS\s*\*/i.test(line.name)) {
      reasons.push({
        code: "not_scanned",
        detail: "Marked Ing NS on the count sheet — confirm the shelf figure was typed in, not skipped.",
      })
      score += 35 + Math.min(valueMove / 5, 40)
    }

    if (previous && normaliseUnit(previous.unit) !== normaliseUnit(line.unit)) {
      reasons.push({
        code: "unit_changed",
        detail: `Unit changed from ${previous.unit} last week to ${line.unit} this week.`,
      })
      score += 50
    }

    if (previous && previous.closing != null) {
      const drift = line.opening - previous.closing
      if (abs(drift) > 0.05) {
        const value = moneyImpact(drift, cost)
        reasons.push({
          code: "opening_mismatch",
          detail: `Opening ${fmt(line.opening)} does not match last week's closing ${fmt(previous.closing)} (gap ${fmt(drift)}).`,
        })
        score += 40 + Math.min(value / 4, 50)
      }
    }

    const qtySwing = abs(line.closing - line.opening)
    const swingVsStock = line.opening > 0.05 ? qtySwing / line.opening : qtySwing
    if (qtySwing >= 1 && (swingVsStock >= 0.25 || qtySwing >= 10) && moneyImpact(qtySwing, cost) >= 15) {
      reasons.push({
        code: "large_qty_swing",
        detail: `Count moved ${fmt(line.opening)} → ${fmt(line.closing)} (${fmt(line.closing - line.opening)}) with purchases ${fmt(line.deliveries)} and wastage ${fmt(line.wastage)}.`,
      })
      score += 25 + Math.min(moneyImpact(qtySwing, cost) / 8, 45)
    }

    if (valueMove >= 40 && qtySwing >= 0.5) {
      reasons.push({
        code: "high_value_swing",
        detail: `About £${valueMove.toFixed(0)} of stock moved on the count — worth a second look on the shelf.`,
      })
      score += 20 + Math.min(valueMove / 10, 40)
    }

    if (line.theo > 0.05) {
      const gap = abs(consumed - line.theo)
      const pct = gap / line.theo
      if ((pct >= 0.35 && moneyImpact(gap, cost) >= 12) || moneyImpact(gap, cost) >= 40) {
        reasons.push({
          code: "theo_gap",
          detail: `Shelf usage ${fmt(consumed)} is well away from theo ${fmt(line.theo)} (gap ${fmt(gap)}).`,
        })
        score += 30 + Math.min(moneyImpact(gap, cost) / 6, 40)
      }
    } else if (abs(consumed) >= 1 && moneyImpact(consumed, cost) >= 25) {
      reasons.push({
        code: "theo_gap",
        detail: `No theo reduction, but the count implies usage of ${fmt(consumed)}.`,
      })
      score += 22
    }

    if (consumed < -0.05 || line.closing < -0.0001) {
      reasons.push({
        code: "odd_consumed",
        detail:
          consumed < -0.05
            ? `Implied usage is negative (${fmt(consumed)}) — often a mistyped closing or prep transfer.`
            : "Closing stock is negative.",
      })
      score += 45 + Math.min(moneyImpact(consumed, cost) / 5, 35)
    }

    if (!previous && (line.closing > 0.05 || line.opening > 0.05)) {
      reasons.push({
        code: "new_on_count",
        detail: "Not on last week's stock report — confirm it is a real line and the unit is right.",
      })
      score += 18 + Math.min(moneyImpact(line.closing, cost) / 10, 25)
    }

    if (!reasons.length) continue
    results.push({
      name: stripCountDecorators(line.name),
      category: line.category,
      unit: line.unit,
      priorClosing: previous?.closing ?? null,
      opening: line.opening,
      closing: line.closing,
      deliveries: line.deliveries,
      wastage: line.wastage,
      theo: line.theo,
      unitCost: cost,
      priority: 0,
      score,
      reasons,
    })
  }

  if (prior) {
    for (const previous of prior) {
      const key = countMatchKey(previous.name)
      if (currentKeys.has(key)) continue
      if (previous.closing <= 0.05) continue
      const cost = previous.unitCost
      results.push({
        name: previous.name,
        category: previous.category,
        unit: previous.unit,
        priorClosing: previous.closing,
        opening: null,
        closing: null,
        deliveries: null,
        wastage: null,
        theo: null,
        unitCost: cost,
        priority: 0,
        score: 55 + Math.min(moneyImpact(previous.closing, cost) / 5, 45),
        reasons: [
          {
            code: "missing_from_count",
            detail: `On last week's report at ${fmt(previous.closing)} ${previous.unit}, but missing from this week's count.`,
          },
        ],
      })
    }
  }

  results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  return results.slice(0, limit).map((item, index) => ({ ...item, priority: index + 1 }))
}

function normaliseUnit(unit: string): string {
  return unit.toLowerCase().replace(/\s+/g, "")
}

function fmt(value: number): string {
  const absValue = Math.abs(value)
  const digits = absValue >= 100 ? 0 : absValue >= 10 ? 1 : 2
  return value.toLocaleString("en-GB", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })
}

import { formatMoney, formatQty, formatSignedMoney, formatUkDate } from "@/lib/format"

export type SeriesPoint = {
  weekEnding: string
  theoretical: number
  wastage: number
  deliveries: number
  opening: number
  closing: number | null
  expectedClosing: number | null
  stockVariance: number | null
  usageVariance: number | null
  variancePct: number | null
  varianceValue: number | null
  actualUsage: number | null
}

export type Reason = {
  code: string
  title: string
  likelihood: number
  likelihoodLabel: string
  explanation: string
  evidence: string
}

export type Baseline = {
  meanPct: number
  sdPct: number
  z: number | null
  unusual: boolean
}

export type Peer = {
  name: string
  category: string
  unit: string
  stockVariance: number | null
  varianceValue: number | null
  persistent: boolean
}

export type PlainProduct = {
  id: number
  name: string
  category: string
  unit: string
  unitCost: number
  parLevel: number | null
}

export type PlainRecipe = {
  menuItem: string
  productId: number
  portion: number
}

export type PlainMovement = {
  productId: number
  opening: number
  deliveries: number
  wastage: number
  closing: number | null
}

export type PlainWeek = {
  id: number
  weekEnding: string
  status: "draft" | "submitted"
  notes: string
  movements: PlainMovement[]
  sales: { menuItem: string; qty: number }[]
}

export type AnalysedItem = {
  productId: number
  name: string
  category: string
  unit: string
  unitCost: number
  parLevel: number | null
  opening: number
  deliveries: number
  wastage: number
  theoretical: number
  expectedClosing: number | null
  closing: number | null
  stockVariance: number | null
  usageVariance: number | null
  variancePct: number | null
  varianceValue: number | null
  actualUsage: number | null
  counted: boolean
  flagged: boolean
  belowPar: boolean
  reasons: Reason[]
  baseline: Baseline | null
  portions: number[]
}

export type CategoryRollup = {
  category: string
  varianceValue: number
  shortageValue: number
  surplusValue: number
  flagged: number
}

export type WeekTotals = {
  shortageValue: number
  surplusValue: number
  netValue: number
  theoreticalValue: number
  flaggedCount: number
  counted: number
  products: number
}

export type AnalysedWeek = {
  id: number
  weekEnding: string
  status: "draft" | "submitted"
  notes: string
  items: AnalysedItem[]
  totals: WeekTotals
  categories: CategoryRollup[]
}

export type Pattern = {
  id: string
  tone: "bad" | "watch" | "info"
  title: string
  detail: string
  productId?: number
}

export type Analysis = {
  weeks: AnalysedWeek[]
  patterns: Pattern[]
}

export function normaliseMenu(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
}

export function theoreticalUsage(
  productId: number,
  sales: { menuItem: string; qty: number }[],
  recipes: PlainRecipe[],
): number {
  const byMenu = new Map<string, number>()
  for (const sale of sales) {
    const key = normaliseMenu(sale.menuItem)
    byMenu.set(key, (byMenu.get(key) ?? 0) + sale.qty)
  }
  let total = 0
  for (const recipe of recipes) {
    if (recipe.productId !== productId) continue
    total += (byMenu.get(normaliseMenu(recipe.menuItem)) ?? 0) * recipe.portion
  }
  return total
}

export function movementFigures(input: {
  opening: number
  deliveries: number
  wastage: number
  theoretical: number
  closing: number | null
  unitCost: number
}): Omit<SeriesPoint, "weekEnding"> {
  const expectedClosing = input.opening + input.deliveries - input.theoretical - input.wastage
  if (input.closing == null) {
    return {
      theoretical: input.theoretical,
      wastage: input.wastage,
      deliveries: input.deliveries,
      opening: input.opening,
      closing: null,
      expectedClosing,
      stockVariance: null,
      usageVariance: null,
      variancePct: null,
      varianceValue: null,
      actualUsage: null,
    }
  }
  const stockVariance = input.closing - expectedClosing
  const actualUsage = input.opening + input.deliveries - input.closing
  const usageVariance = actualUsage - (input.theoretical + input.wastage)
  const varianceValue = stockVariance * input.unitCost
  const variancePct =
    input.theoretical > 0.0001 ? (usageVariance / input.theoretical) * 100 : null
  return {
    theoretical: input.theoretical,
    wastage: input.wastage,
    deliveries: input.deliveries,
    opening: input.opening,
    closing: input.closing,
    expectedClosing,
    stockVariance,
    usageVariance,
    variancePct,
    varianceValue,
    actualUsage,
  }
}

export function inferPack(unit: string, category: string): number | null {
  if (unit === "ml" && category === "Wine") return 750
  if (unit === "ml") return 700
  if (unit === "bottle") return 24
  return null
}

function mean(values: number[]): number {
  if (!values.length) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0
  const mid = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mid) ** 2, 0) / (values.length - 1))
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function closeEnough(a: number, b: number, tolerance = 0.25): boolean {
  const scale = Math.max(Math.abs(a), Math.abs(b), 0.0001)
  return Math.abs(a - b) / scale <= tolerance
}

function likelihoodLabel(score: number): string {
  if (score >= 80) return "Very likely"
  if (score >= 60) return "Likely"
  return "Possible"
}

function reason(input: Omit<Reason, "likelihoodLabel">): Reason {
  return { ...input, likelihoodLabel: likelihoodLabel(input.likelihood) }
}

function packPhrase(qty: number, unit: string, pack: number | null): string {
  const base = formatQty(Math.abs(qty), unit)
  if (!pack || pack <= 0) return base
  const packs = Math.abs(qty) / pack
  const nearest = Math.round(packs)
  if (nearest < 1 || Math.abs(packs - nearest) / nearest > 0.12) return base
  const noun =
    unit === "ml" && pack >= 500 ? "bottle" : unit === "bottle" && pack >= 12 ? "case" : "pack"
  const plural = nearest === 1 ? noun : `${noun}s`
  return `${base} (about ${nearest} ${plural})`
}

function isShort(point: SeriesPoint): boolean {
  return (point.stockVariance ?? 0) < -0.05
}

function isOver(point: SeriesPoint): boolean {
  return (point.stockVariance ?? 0) > 0.05
}

export function explainItem(input: {
  name: string
  category: string
  unit: string
  unitCost: number
  portions: number[]
  tolerancePct: number
  toleranceValue: number
  index: number
  series: SeriesPoint[]
  peers: Peer[]
}): Reason[] {
  const current = input.series[input.index]
  if (!current || current.stockVariance == null || current.varianceValue == null) return []
  const pack = inferPack(input.unit, input.category)
  const absValue = Math.abs(current.varianceValue)
  const absPct = current.variancePct == null ? null : Math.abs(current.variancePct)
  const material =
    absValue >= input.toleranceValue ||
    (absPct != null && absPct >= input.tolerancePct && absValue >= 1) ||
    (current.theoretical <= 0.0001 && absValue >= input.toleranceValue)
  if (!material) return []

  const counted = input.series.filter((point) => point.stockVariance != null && point.variancePct != null)
  const prior = input.series.slice(0, input.index).filter((point) => point.stockVariance != null)
  const next = input.series[input.index + 1]
  const previous = input.series[indexOr(input.index - 1)]
  const reasons: Reason[] = []
  const short = isShort(current)
  const over = isOver(current)
  const gap = Math.abs(current.stockVariance)

  const countedPct = counted
    .map((point) => point.variancePct)
    .filter((value): value is number => value != null)
  const meanPct = mean(countedPct)
  const sdPct = stdev(countedPct)
  const shortWeeks = counted.filter((point) => (point.variancePct ?? 0) >= input.tolerancePct).length
  const overWeeks = counted.filter((point) => (point.variancePct ?? 0) <= -input.tolerancePct).length

  const otherDeliveries = prior.map((point) => point.deliveries).filter((value) => value > 0)
  const typicalDelivery = median(otherDeliveries)

  if (current.theoretical <= 0.0001 && (current.actualUsage ?? 0) > 0.05 && short) {
    reasons.push(
      reason({
        code: "no_sales_link",
        title: "Sales are not linked to this item",
        likelihood: 76,
        explanation: `${input.name} fell by ${formatQty(current.actualUsage ?? 0, input.unit)}, but nothing on the till is set up to use it. Either those sales are rung on a button with no recipe, or stock left without a sale.`,
        evidence: "Theoretical usage from the till is zero for this week.",
      }),
    )
  }

  const reversal = describeReversal(current, previous, next, input)
  if (reversal) reasons.push(reversal)

  const partner = input.peers
    .filter(
      (peer) =>
        peer.name !== input.name &&
        !peer.persistent &&
        peer.category === input.category &&
        peer.unit === input.unit &&
        peer.stockVariance != null &&
        current.stockVariance != null &&
        peer.stockVariance * current.stockVariance < 0 &&
        Math.abs(peer.stockVariance) > 0.5,
    )
    .sort(
      (a, b) =>
        Math.abs(Math.abs(a.stockVariance ?? 0) - gap) - Math.abs(Math.abs(b.stockVariance ?? 0) - gap),
    )[0]

  if (partner && partner.stockVariance != null && closeEnough(gap, Math.abs(partner.stockVariance), 0.3)) {
    const tight = closeEnough(gap, Math.abs(partner.stockVariance), 0.15)
    reasons.push(
      reason({
        code: "misring",
        title: "Wrong button on the till",
        likelihood: tight ? 88 : 74,
        explanation: `${input.name} is ${short ? "short" : "over"} by ${formatQty(gap, input.unit)} and ${partner.name} is ${short ? "over" : "short"} by ${formatQty(Math.abs(partner.stockVariance), input.unit)} in the same week. That is what you see when one product is poured and a similar one is rung up.`,
        evidence: `The two gaps are ${tight ? "almost the same size" : "a similar size"} and they point in opposite directions.`,
      }),
    )
  }

  if (
    over &&
    current.deliveries <= Math.max(typicalDelivery * 0.3, 0.001) &&
    (otherDeliveries.length === 0 || current.deliveries < typicalDelivery)
  ) {
    const matchesTypical = typicalDelivery > 0 && closeEnough(gap, typicalDelivery, 0.3)
    const matchesPack = pack != null && closeEnough(gap, Math.round(gap / pack) * pack, 0.12) && gap / pack >= 0.8
    if (matchesTypical || matchesPack) {
      reasons.push(
        reason({
          code: "delivery_missing",
          title: "A delivery was received but not entered",
          likelihood: matchesTypical ? 86 : 80,
          explanation: `The count is over by ${packPhrase(gap, input.unit, pack)} and ${current.deliveries <= 0.001 ? "no delivery was entered" : "almost no delivery was entered"} this week. The stock is on the shelf; the paperwork has not caught up.`,
          evidence:
            typicalDelivery > 0
              ? `A usual delivery is about ${formatQty(typicalDelivery, input.unit)}.`
              : `The surplus is a round number of ${input.unit === "ml" ? "bottles" : "packs"}.`,
        }),
      )
    }
  }

  if (short && current.deliveries > 0.5) {
    const extra = current.deliveries - typicalDelivery
    const wholeDeliveryMissing =
      closeEnough(gap, current.deliveries, 0.15) && gap > Math.max(typicalDelivery * 0.2, 1)
    const extraMissing =
      extra > 0.5 && current.deliveries > Math.max(typicalDelivery, 0) * 1.15 && closeEnough(gap, extra, 0.25)
    if (wholeDeliveryMissing || extraMissing) {
      reasons.push(
        reason({
          code: "delivery_phantom",
          title: "A delivery was entered but is not on the shelf",
          likelihood: 84,
          explanation: wholeDeliveryMissing
            ? `The count is short by ${packPhrase(gap, input.unit, pack)}, the same size as the delivery entered this week. Those goods were booked in, but they are not in the count — not delivered, booked to the wrong product, or missed when the shelves were counted.`
            : `The count is short by ${packPhrase(gap, input.unit, pack)}, and the delivery keyed this week is ${formatQty(extra, input.unit)} higher than usual. The extra line may have been booked and not received.`,
          evidence: `Deliveries entered: ${formatQty(current.deliveries, input.unit)}. A typical delivery is ${formatQty(typicalDelivery, input.unit)}.`,
        }),
      )
    }
  }

  const mildWeeks = counted.filter((point) => {
    const pct = point.variancePct ?? 0
    return pct >= 3 && pct <= 16
  }).length
  if (
    short &&
    current.variancePct != null &&
    current.variancePct >= 3 &&
    current.variancePct <= 16 &&
    ["Spirits", "Wine", "Beer"].includes(input.category) &&
    counted.length >= 4 &&
    meanPct >= 6 &&
    meanPct <= 15 &&
    shortWeeks >= Math.ceil(counted.length * 0.5)
  ) {
    reasons.push(
      reason({
        code: "overpour",
        title: "Over-pouring or loose portions",
        likelihood: Math.min(92, 68 + mildWeeks * 3),
        explanation: `${input.name} has been a little short in the same way for most recent weeks, by about ${Math.abs(meanPct).toFixed(0)}%. That is the size of a long pour, not a missing bottle.`,
        evidence: `Short in ${shortWeeks} of ${counted.length} counts, with an average gap of ${meanPct.toFixed(1)}%. Deliveries do not explain it.`,
      }),
    )
  } else if (
    short &&
    current.variancePct != null &&
    current.variancePct > input.tolerancePct &&
    current.variancePct <= 16 &&
    ["Spirits", "Wine", "Beer"].includes(input.category)
  ) {
    reasons.push(
      reason({
        code: "overpour",
        title: "A long pour this week",
        likelihood: 58,
        explanation: `${input.name} is short by ${current.variancePct.toFixed(1)}%. On spirits, wine and draught, a gap of this size in a single week is often a heavy pour or a busy service, rather than missing stock.`,
        evidence: `Gap of ${formatQty(gap, input.unit)} (${formatMoney(absValue)}).`,
      }),
    )
  }

  if (counted.length >= 4 && sdPct < 4.5 && Math.abs(meanPct) > 12 && (shortWeeks === counted.length || overWeeks === counted.length)) {
    const ratio = 1 + meanPct / 100
    const hint = portionHint(input.portions, ratio, input.unit)
    reasons.push(
      reason({
        code: "recipe_portion",
        title: "The recipe portion looks wrong",
        likelihood: 86,
        explanation: over
          ? `${input.name} is over by almost the same percentage every week (about ${Math.abs(meanPct).toFixed(0)}%). A gap that steady usually means the till is deducting more than the team pours. ${hint ?? "Check the portion size on the recipe."}`
          : `${input.name} is short by almost the same percentage every week (about ${Math.abs(meanPct).toFixed(0)}%). A gap that steady often means the recipe portion is smaller than the real pour. ${hint ?? "Check the portion size on the recipe."}`,
        evidence: `Average gap ${meanPct.toFixed(1)}% across ${counted.length} weeks, varying by only ${sdPct.toFixed(1)} points.`,
      }),
    )
  }

  if (
    short &&
    (current.wastage <= 0.001 || current.wastage < gap * 0.25) &&
    ["Food", "Beer", "Soft drinks"].includes(input.category) &&
    shortWeeks < counted.length * 0.8
  ) {
    const wholePortions = input.unit === "portion" && Math.abs(gap - Math.round(gap)) < 0.15
    reasons.push(
      reason({
        code: "unrecorded_waste",
        title: "Wastage or comps not written down",
        likelihood: input.category === "Food" ? (wholePortions ? 80 : 70) : 62,
        explanation:
          input.category === "Food"
            ? `${input.name} is short by ${formatQty(gap, input.unit)} and ${current.wastage <= 0.001 ? "no wastage was entered" : "very little wastage was entered"}. In the kitchen that is often a spoiled plate, a comp or a staff meal that never reached the wastage sheet.`
            : `${input.name} is short by ${formatQty(gap, input.unit)} without enough wastage written down. Draught and soft drinks lose stock to line cleaning, fob and breakage that often is not recorded.`,
        evidence: `Recorded wastage: ${formatQty(current.wastage, input.unit)}. Shortage: ${formatQty(gap, input.unit)} (${formatMoney(absValue)}).`,
      }),
    )
  }

  if (short && pack && closeEnough(gap, Math.round(gap / pack) * pack, 0.12) && gap >= pack * 0.85 && shortWeeks <= Math.max(2, counted.length * 0.35)) {
    reasons.push(
      reason({
        code: "breakage",
        title: "A whole pack missing from the paperwork",
        likelihood: 60,
        explanation: `The shortage is ${packPhrase(gap, input.unit, pack)}. A one-off gap of a whole bottle, case or pack is often breakage, a comp or a delivery problem that was not written down.`,
        evidence: "It has not been short like this most weeks, so it does not look like a habit.",
      }),
    )
  }

  const priorTheo = prior.map((point) => point.theoretical).filter((value) => value > 0)
  const priorPct = prior.map((point) => point.variancePct).filter((value): value is number => value != null)
  if (
    short &&
    current.variancePct != null &&
    priorTheo.length >= 3 &&
    current.theoretical > mean(priorTheo) * 1.35 &&
    current.variancePct > mean(priorPct) + 4 &&
    current.variancePct > input.tolerancePct
  ) {
    reasons.push(
      reason({
        code: "busy_week",
        title: "Busier week, looser portions",
        likelihood: 72,
        explanation: `${input.name} sold much more than usual, and the gap widened with it (short ${current.variancePct.toFixed(1)}%, against about ${mean(priorPct).toFixed(0)}% in quieter weeks). Portion control often slips when the pass or the bar is under pressure.`,
        evidence: `Till usage ${formatQty(current.theoretical, input.unit)} versus a recent average of ${formatQty(mean(priorTheo), input.unit)}.`,
      }),
    )
  }

  if (
    short &&
    counted.length >= 5 &&
    shortWeeks >= Math.ceil(counted.length * 0.7) &&
    meanPct >= 15 &&
    mean(counted.map((point) => Math.abs(Math.min(point.varianceValue ?? 0, 0)))) >= Math.max(12, input.toleranceValue)
  ) {
    reasons.push(
      reason({
        code: "unexplained_loss",
        title: "Unexplained loss, worth a closer look",
        likelihood: 66,
        explanation: `${input.name} has been short most weeks, by more than a long pour usually explains, and the deliveries and wastage do not account for it. It is worth checking who can get to it, and that the count is done the same way each week. Treat this as unexplained loss, not as proof that someone is taking it.`,
        evidence: `Short in ${shortWeeks} of ${counted.length} weeks, averaging ${meanPct.toFixed(0)}% (${formatMoney(mean(counted.map((point) => point.varianceValue ?? 0)))} a week).`,
      }),
    )
  }

  const hasStrong = reasons.some((item) =>
    ["count_reversal", "misring", "delivery_missing", "delivery_phantom", "recipe_portion"].includes(item.code) &&
    item.likelihood >= 78,
  )
  const filtered = hasStrong
    ? reasons.filter((item) => !["breakage", "unrecorded_waste", "unexplained_loss", "overpour"].includes(item.code) || item.likelihood >= 80)
    : reasons

  if (!filtered.length) {
    filtered.push(
      reason({
        code: "generic",
        title: "The count and the paperwork disagree",
        likelihood: 48,
        explanation: `${input.name} ${short ? "is short" : "is over"} by ${formatQty(gap, input.unit)} (${formatMoney(absValue)}). None of the usual patterns is strong enough to name one cause. Re-count it, then check the delivery note and the till button.`,
        evidence: current.variancePct == null ? "There is no till usage to compare with." : `Gap of ${current.variancePct.toFixed(1)}% versus the till.`,
      }),
    )
  }

  return filtered.sort((a, b) => b.likelihood - a.likelihood).slice(0, 3)
}

function indexOr(index: number): number {
  return index
}

function describeReversal(
  current: SeriesPoint,
  previous: SeriesPoint | undefined,
  next: SeriesPoint | undefined,
  input: { name: string; unit: string; toleranceValue: number },
): Reason | null {
  const pair = (other: SeriesPoint | undefined, direction: "next" | "previous") => {
    if (!other || other.stockVariance == null || current.stockVariance == null || other.varianceValue == null) {
      return null
    }
    if (other.stockVariance * current.stockVariance >= 0) return null
    if (!closeEnough(Math.abs(current.stockVariance), Math.abs(other.stockVariance), 0.25)) return null
    if (Math.abs(current.varianceValue ?? 0) < input.toleranceValue * 0.8) return null
    const when = formatUkDate(other.weekEnding)
    if (direction === "next") {
      return reason({
        code: "count_reversal",
        title: "This count was probably light",
        likelihood: 88,
        explanation: `${input.name} is short by ${formatQty(Math.abs(current.stockVariance), input.unit)} and the next count, week ending ${when}, is over by almost the same amount. The stock usually did not leave and come back. The first count missed it.`,
        evidence: `This week ${formatMoney(current.varianceValue ?? 0)}, following week ${formatMoney(other.varianceValue)}.`,
      })
    }
    return reason({
      code: "count_reversal",
      title: "This puts last week's count right",
      likelihood: 86,
      explanation: `${input.name} is over by ${formatQty(Math.abs(current.stockVariance), input.unit)}, almost exactly the shortage from the week ending ${when}. The earlier count was light and this one has corrected it.`,
      evidence: `Previous week ${formatMoney(other.varianceValue)}, this week ${formatMoney(current.varianceValue ?? 0)}.`,
    })
  }
  return pair(next, "next") ?? pair(previous, "previous")
}

function portionHint(portions: number[], ratio: number, unit: string): string | null {
  if (unit !== "ml" || ratio <= 0.3 || ratio >= 1.7) return null
  const common = [25, 35, 50, 125, 175, 250]
  for (const portion of portions) {
    const implied = portion * ratio
    const nearest = common.reduce((best, size) =>
      Math.abs(size - implied) < Math.abs(best - implied) ? size : best,
    )
    if (Math.abs(nearest - implied) / nearest < 0.08 && Math.abs(nearest - portion) / portion > 0.1) {
      return `The recipe deducts ${formatQty(portion, unit)}; the stock behaves as if the pour is ${formatQty(nearest, unit)}.`
    }
  }
  return null
}

function isPersistent(series: SeriesPoint[], index: number): boolean {
  const current = series[index]
  if (!current?.stockVariance) return false
  const direction = current.stockVariance < 0 ? 1 : -1
  const same = series.filter((point, pointIndex) => {
    if (pointIndex === index || point.variancePct == null) return false
    return point.variancePct * direction >= 5
  }).length
  return same >= 3
}

export function baselineFor(series: SeriesPoint[], index: number): Baseline | null {
  const prior = series
    .slice(0, index)
    .map((point) => point.variancePct)
    .filter((value): value is number => value != null)
  if (prior.length < 3) return null
  const meanPct = mean(prior)
  const sdPct = stdev(prior)
  const current = series[index]?.variancePct
  if (current == null) return { meanPct, sdPct, z: null, unusual: false }
  const z = sdPct > 0.8 ? (current - meanPct) / sdPct : null
  return { meanPct, sdPct, z, unusual: z != null && Math.abs(z) >= 1.75 }
}

export function isFlagged(
  point: { varianceValue: number | null; variancePct: number | null; stockVariance: number | null; theoretical: number },
  tolerancePct: number,
  toleranceValue: number,
): boolean {
  if (point.stockVariance == null || point.varianceValue == null) return false
  const absValue = Math.abs(point.varianceValue)
  if (absValue < 0.5 && Math.abs(point.stockVariance) < 0.05) return false
  if (absValue >= toleranceValue) return true
  if (point.variancePct != null && Math.abs(point.variancePct) >= tolerancePct && absValue >= 1) return true
  return false
}

export function assembleAnalysis(
  products: PlainProduct[],
  recipes: PlainRecipe[],
  weeks: PlainWeek[],
  tolerancePct: number,
  toleranceValue: number,
): Analysis {
  const portionsByProduct = new Map<number, number[]>()
  for (const recipe of recipes) {
    const list = portionsByProduct.get(recipe.productId) ?? []
    list.push(recipe.portion)
    portionsByProduct.set(recipe.productId, list)
  }

  const seriesByProduct = new Map<number, SeriesPoint[]>()
  for (const product of products) {
    seriesByProduct.set(
      product.id,
      weeks.map((week) => {
        const movement = week.movements.find((row) => row.productId === product.id)
        const theoretical = theoreticalUsage(product.id, week.sales, recipes)
        const figures = movementFigures({
          opening: movement?.opening ?? 0,
          deliveries: movement?.deliveries ?? 0,
          wastage: movement?.wastage ?? 0,
          theoretical,
          closing: movement ? movement.closing : null,
          unitCost: product.unitCost,
        })
        return { weekEnding: week.weekEnding, ...figures }
      }),
    )
  }

  const analysedWeeks: AnalysedWeek[] = weeks.map((week, index) => {
    const items: AnalysedItem[] = products.map((product) => {
      const series = seriesByProduct.get(product.id) ?? []
      const point = series[index]
      const counted = point.closing != null
      const flagged = isFlagged(point, tolerancePct, toleranceValue)
      return {
        productId: product.id,
        name: product.name,
        category: product.category,
        unit: product.unit,
        unitCost: product.unitCost,
        parLevel: product.parLevel,
        opening: point.opening,
        deliveries: point.deliveries,
        wastage: point.wastage,
        theoretical: point.theoretical,
        expectedClosing: point.expectedClosing,
        closing: point.closing,
        stockVariance: point.stockVariance,
        usageVariance: point.usageVariance,
        variancePct: point.variancePct,
        varianceValue: point.varianceValue,
        actualUsage: point.actualUsage,
        counted,
        flagged,
        belowPar: product.parLevel != null && point.closing != null && point.closing < product.parLevel,
        reasons: [],
        baseline: baselineFor(series, index),
        portions: portionsByProduct.get(product.id) ?? [],
      }
    })

    for (const item of items) {
      const peers: Peer[] = items.map((peer) => ({
        name: peer.name,
        category: peer.category,
        unit: peer.unit,
        stockVariance: peer.stockVariance,
        varianceValue: peer.varianceValue,
        persistent: isPersistent(seriesByProduct.get(peer.productId) ?? [], index),
      }))
      item.reasons = explainItem({
        name: item.name,
        category: item.category,
        unit: item.unit,
        unitCost: item.unitCost,
        portions: item.portions,
        tolerancePct,
        toleranceValue,
        index,
        series: seriesByProduct.get(item.productId) ?? [],
        peers,
      })
    }

    const countedItems = items.filter((item) => item.counted && item.varianceValue != null)
    const totals: WeekTotals = {
      shortageValue: countedItems.reduce((sum, item) => sum + Math.max(-(item.varianceValue ?? 0), 0), 0),
      surplusValue: countedItems.reduce((sum, item) => sum + Math.max(item.varianceValue ?? 0, 0), 0),
      netValue: countedItems.reduce((sum, item) => sum + (item.varianceValue ?? 0), 0),
      theoreticalValue: items.reduce((sum, item) => sum + item.theoretical * item.unitCost, 0),
      flaggedCount: items.filter((item) => item.flagged).length,
      counted: items.filter((item) => item.counted).length,
      products: items.length,
    }
    const categories = rollup(items)
    return {
      id: week.id,
      weekEnding: week.weekEnding,
      status: week.status,
      notes: week.notes,
      items,
      totals,
      categories,
    }
  })

  return { weeks: analysedWeeks, patterns: detectPatterns(analysedWeeks, tolerancePct, toleranceValue) }
}

function rollup(items: AnalysedItem[]): CategoryRollup[] {
  const map = new Map<string, CategoryRollup>()
  for (const item of items) {
    if (!item.counted || item.varianceValue == null) continue
    const current = map.get(item.category) ?? {
      category: item.category,
      varianceValue: 0,
      shortageValue: 0,
      surplusValue: 0,
      flagged: 0,
    }
    current.varianceValue += item.varianceValue
    current.shortageValue += Math.max(-item.varianceValue, 0)
    current.surplusValue += Math.max(item.varianceValue, 0)
    if (item.flagged) current.flagged += 1
    map.set(item.category, current)
  }
  return [...map.values()]
}

export function detectPatterns(
  weeks: AnalysedWeek[],
  tolerancePct: number,
  toleranceValue: number,
): Pattern[] {
  const submitted = weeks.filter((week) => week.status === "submitted")
  const patterns: Pattern[] = []
  if (!submitted.length) return patterns
  const productIds = submitted[0].items.map((item) => item.productId)

  for (const productId of productIds) {
    const points = submitted.map((week) => week.items.find((item) => item.productId === productId)).filter((item): item is AnalysedItem => Boolean(item && item.counted))
    if (points.length < 4) continue
    const name = points[0].name
    const pcts = points.map((item) => item.variancePct).filter((value): value is number => value != null)
    const meanPct = mean(pcts)
    const shortWeeks = points.filter((item) => (item.variancePct ?? 0) >= tolerancePct).length
    const overWeeks = points.filter((item) => (item.variancePct ?? 0) <= -tolerancePct).length
    const avgValue = mean(points.map((item) => item.varianceValue ?? 0))

    if (shortWeeks >= Math.ceil(points.length * 0.6) && meanPct > tolerancePct) {
      patterns.push({
        id: `short-${productId}`,
        tone: meanPct >= 15 ? "bad" : "watch",
        title: `${name} is short most weeks`,
        detail: `Short in ${shortWeeks} of ${points.length} counts, averaging ${meanPct.toFixed(0)}% (${formatMoney(avgValue)} a week).`,
        productId,
      })
    } else if (overWeeks >= Math.ceil(points.length * 0.6) && meanPct < -tolerancePct) {
      patterns.push({
        id: `over-${productId}`,
        tone: "watch",
        title: `${name} is over most weeks`,
        detail: `Over in ${overWeeks} of ${points.length} counts, averaging ${Math.abs(meanPct).toFixed(0)}% (${formatMoney(avgValue)} a week). A steady surplus often means the recipe portion is too big.`,
        productId,
      })
    }

    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1]
      const current = points[index]
      if (
        previous.stockVariance != null &&
        current.stockVariance != null &&
        previous.varianceValue != null &&
        current.varianceValue != null &&
        previous.stockVariance * current.stockVariance < 0 &&
        closeEnough(Math.abs(previous.stockVariance), Math.abs(current.stockVariance), 0.25) &&
        Math.abs(current.varianceValue) >= toleranceValue * 0.8
      ) {
        patterns.push({
          id: `reversal-${productId}-${current.productId}-${index}`,
          tone: "info",
          title: `${name} reversed the following week`,
          detail: `Week ending ${formatUkDate(previousLabel(submitted, previous))} was ${formatMoney(previous.varianceValue)} and the next count was ${formatMoney(current.varianceValue)}. That pair usually means a miscount, not missing stock.`,
          productId,
        })
        break
      }
    }

    if (pcts.length >= 5) {
      pcts.forEach((pct, index) => {
        const others = pcts.filter((_, other) => other !== index)
        const sd = stdev(others)
        const mid = mean(others)
        if (sd < 0.8) return
        const z = (pct - mid) / sd
        const value = points[index].varianceValue ?? 0
        if (Math.abs(z) >= 2 && Math.abs(value) >= toleranceValue) {
          patterns.push({
            id: `spike-${productId}-${index}`,
            tone: "watch",
            title: `${name} spiked on ${formatUkDate(previousLabel(submitted, points[index]))}`,
            detail: `That week was ${pct.toFixed(0)}% out, against a usual ${mid.toFixed(0)}%. Worth reading alongside how busy the venue was.`,
            productId,
          })
        }
      })
    }

    if (points.length >= 8) {
      const half = Math.floor(points.length / 2)
      const earlier = mean(points.slice(0, half).map((item) => item.theoretical))
      const later = mean(points.slice(half).map((item) => item.theoretical))
      if (earlier > 0 && later > earlier * 1.4) {
        patterns.push({
          id: `season-${productId}`,
          tone: "info",
          title: `${name} sales have picked up`,
          detail: `Average till usage rose from ${formatQty(earlier, points[0].unit)} to ${formatQty(later, points[0].unit)} a week. The later weeks are the fairer baseline.`,
          productId,
        })
      }
    }
  }

  const rank = { bad: 0, watch: 1, info: 2 }
  return patterns
    .sort((a, b) => rank[a.tone] - rank[b.tone])
    .slice(0, 8)
}

function previousLabel(weeks: AnalysedWeek[], item: AnalysedItem): string {
  const week = weeks.find((candidate) => candidate.items.some((row) => row === item))
  return week?.weekEnding ?? ""
}

export function weeklyNarrative(input: {
  venueName: string
  week: AnalysedWeek
  previousNet: number | null
  patterns: Pattern[]
}): string {
  const { week, venueName } = input
  const net = week.totals.netValue
  const date = formatUkDate(week.weekEnding)
  const direction =
    net < -0.5
      ? `short by ${formatMoney(Math.abs(net))} overall`
      : net > 0.5
        ? `over by ${formatMoney(net)} overall`
        : "about level overall"
  const lines = [
    `For the week ending ${date}, ${venueName} is ${direction}. Shortages add up to ${formatMoney(week.totals.shortageValue)} and surpluses to ${formatMoney(week.totals.surplusValue)}. ${week.totals.counted} of ${week.totals.products} items were counted.`,
  ]
  const problems = week.items
    .filter((item) => item.flagged)
    .sort((a, b) => Math.abs(b.varianceValue ?? 0) - Math.abs(a.varianceValue ?? 0))
    .slice(0, 3)
  if (!problems.length) {
    lines.push("Nothing sits outside the tolerance you set. The count agrees with the till, the deliveries and the wastage.")
  } else {
    for (const item of problems) {
      const top = item.reasons[0]
      const way = (item.stockVariance ?? 0) < 0 ? "short" : "over"
      lines.push(
        `${item.name} is ${way} by ${formatQty(Math.abs(item.stockVariance ?? 0), item.unit)} (${formatMoney(Math.abs(item.varianceValue ?? 0))}). ${top ? `${top.likelihoodLabel}: ${top.explanation}` : ""}`,
      )
    }
  }
  if (input.previousNet != null && week.totals.counted > 0) {
    const change = net - input.previousNet
    lines.push(
      `The previous counted week was ${formatMoney(input.previousNet)}. This week's net figure moved by ${formatSignedMoney(change)}.`,
    )
  }
  const related = input.patterns.filter((pattern) => problems.some((item) => item.productId === pattern.productId)).slice(0, 2)
  if (related.length) {
    lines.push(`Looking across the last few weeks: ${related.map((pattern) => pattern.detail).join(" ")}`)
  }
  return lines.join("\n\n")
}

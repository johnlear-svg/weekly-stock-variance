import assert from "node:assert/strict"
import test from "node:test"
import { assembleAnalysis, movementFigures } from "@/lib/analysis"
import { crownBook, toPlain } from "@/lib/demo-ledger"

test("expected closing uses opening, deliveries, sales and wastage", () => {
  const figures = movementFigures({
    opening: 100,
    deliveries: 40,
    wastage: 5,
    theoretical: 30,
    closing: 100,
    unitCost: 2,
  })
  assert.equal(figures.expectedClosing, 105)
  assert.equal(figures.stockVariance, -5)
  assert.equal(figures.varianceValue, -10)
  assert.equal(figures.usageVariance, 5)
})

function crown() {
  const plain = toPlain(crownBook())
  return assembleAnalysis(plain.products, plain.recipes, plain.weeks, 5, 10)
}

test("seeded patterns name the right cause", () => {
  const analysis = crown()
  const submitted = analysis.weeks.filter((week) => week.status === "submitted")
  const latest = submitted[submitted.length - 1]
  const find = (weekIndex: number, name: string) =>
    analysis.weeks[weekIndex].items.find((item) => item.name === name)

  const gin = latest.items.find((item) => item.name.includes("Gordon's"))
  assert.ok(gin?.flagged)
  assert.equal(gin?.reasons[0]?.code, "overpour")

  const goose = latest.items.find((item) => item.name.includes("Grey Goose"))
  assert.equal(goose?.reasons[0]?.code, "unexplained_loss")

  const picpoul = latest.items.find((item) => item.name.includes("Picpoul"))
  assert.equal(picpoul?.reasons[0]?.code, "recipe_portion")
  assert.match(picpoul?.reasons[0]?.explanation ?? "", /175/)

  const malbecShort = find(5, "House Malbec")
  assert.equal(malbecShort?.reasons[0]?.code, "count_reversal")
  const malbecBack = find(6, "House Malbec")
  assert.equal(malbecBack?.reasons[0]?.code, "count_reversal")

  const grouse = find(4, "The Famous Grouse")
  assert.equal(grouse?.reasons[0]?.code, "delivery_missing")

  const peroni = find(2, "Peroni Nastro Azzurro")
  assert.equal(peroni?.reasons[0]?.code, "delivery_phantom")

  const hells = find(3, "Camden Hells (draught)")
  const guinness = find(3, "Guinness (draught)")
  assert.equal(hells?.reasons[0]?.code, "misring")
  assert.equal(guinness?.reasons[0]?.code, "misring")

  const ribeye = find(4, "Ribeye steak")
  assert.equal(ribeye?.reasons[0]?.code, "unrecorded_waste")

  const prosecco = find(6, "Prosecco")
  assert.equal(prosecco?.reasons[0]?.code, "busy_week")

  const coke = latest.items.find((item) => item.name.includes("Coca-Cola"))
  assert.equal(coke?.flagged, false)

  assert.ok(analysis.patterns.some((pattern) => pattern.title.includes("Grey Goose")))
  assert.ok(analysis.patterns.some((pattern) => pattern.title.includes("Picpoul")))
  assert.ok(analysis.patterns.some((pattern) => /picked up|spiked/i.test(pattern.title) && pattern.title.includes("Prosecco")))
})

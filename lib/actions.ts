"use server"

import { compareSync, hashSync } from "bcryptjs"
import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { venueContext } from "@/lib/auth"
import { startSession } from "@/lib/auth"
import { getDb, getUserByEmail, getWeek, listProducts, listSales, listWeeks } from "@/lib/db"
import { matrixFromCsv, parseSalesFile, parseStockHoldingFile, parseWorkbookMatrix } from "@/lib/parse-sheet"
import { normaliseName, parseSimpleQtyRows } from "@/lib/sheet-map"
import { stripCountDecorators } from "@/lib/count-pdf"
import { parseStockHoldingMatrix } from "@/lib/stock-holding"

export type SaleApplyLine = {
  menuItem: string
  qty: number
  net: number | null
}

export type RecipeDraft = {
  menuItem: string
  productId: number
  portion: number
}

function refresh() {
  revalidatePath("/", "layout")
}

async function scope() {
  return venueContext()
}

function ownWeek(weekId: number, venueId: number) {
  const week = getWeek(weekId)
  if (!week || week.venueId !== venueId) throw new Error("That week is not on this venue.")
  return week
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase()
  const password = String(formData.get("password") ?? "")
  const user = getUserByEmail(email)
  if (!user || !compareSync(password, user.passwordHash)) redirect("/login?error=1")
  await startSession(user.id, user.venueId)
  redirect("/")
}

export async function logout() {
  const jar = await cookies()
  jar.delete("cellar_session")
  jar.delete("cellar_venue")
  redirect("/login")
}

export async function setVenue(formData: FormData) {
  const { user, venues } = await scope()
  if (user.role !== "owner") redirect("/")
  const venueId = Number(formData.get("venueId"))
  if (!venues.some((venue) => venue.id === venueId)) redirect("/")
  const jar = await cookies()
  jar.set("cellar_venue", String(venueId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.COOKIE_SECURE === "true",
  })
  refresh()
  redirect("/")
}

export async function saveProduct(formData: FormData) {
  const { venue } = await scope()
  const id = Number(formData.get("id") || 0)
  const name = String(formData.get("name") ?? "").trim()
  const category = String(formData.get("category") ?? "").trim()
  const unit = String(formData.get("unit") ?? "").trim()
  const unitCost = Number(formData.get("unitCost"))
  const parRaw = String(formData.get("parLevel") ?? "").trim()
  const parLevel = parRaw ? Number(parRaw) : null
  if (!name || !category || !unit || !Number.isFinite(unitCost) || unitCost < 0) {
    redirect("/catalogue?notice=Enter a name, category, unit and cost.")
  }
  const db = getDb()
  if (id) {
    const existing = db.prepare("SELECT venue_id FROM products WHERE id = ?").get(id) as { venue_id: number } | undefined
    if (!existing || existing.venue_id !== venue.id) redirect("/catalogue")
    db.prepare(
      `UPDATE products SET name = ?, category = ?, unit = ?, unit_cost = ?, par_level = ? WHERE id = ?`,
    ).run(name, category, unit, unitCost, parLevel, id)
  } else {
    db.prepare(
      `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active) VALUES (?, ?, ?, ?, ?, ?, 1)`,
    ).run(venue.id, name, category, unit, unitCost, parLevel)
  }
  refresh()
  redirect("/catalogue?notice=Product saved.")
}

export async function archiveProduct(formData: FormData) {
  const { venue } = await scope()
  const id = Number(formData.get("id"))
  getDb().prepare("UPDATE products SET active = 0 WHERE id = ? AND venue_id = ?").run(id, venue.id)
  refresh()
  redirect("/catalogue?notice=Product archived. Old weeks still include it.")
}

export async function importCatalogue(formData: FormData) {
  const { venue } = await scope()
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) redirect("/catalogue?notice=Choose a CSV file first.")
  const matrix = matrixFromCsv(Buffer.from(await file.arrayBuffer()).toString("utf8"))
  const header = matrix[0]?.map((cell) => cell.trim().toLowerCase()) ?? []
  const index = (names: string[]) => header.findIndex((cell) => names.includes(cell))
  const nameAt = index(["name", "product", "item"])
  const categoryAt = index(["category", "group"])
  const unitAt = index(["unit", "uom", "unit of measure"])
  const costAt = index(["unit_cost", "cost", "unit cost"])
  const parAt = index(["par_level", "par", "par level"])
  if (nameAt < 0 || categoryAt < 0 || unitAt < 0 || costAt < 0) {
    redirect("/catalogue?notice=The CSV needs columns for name, category, unit and unit_cost.")
  }
  const db = getDb()
  let saved = 0
  const insert = db.prepare(
    `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active)
     VALUES (?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(venue_id, name) DO UPDATE SET
       category = excluded.category, unit = excluded.unit, unit_cost = excluded.unit_cost,
       par_level = excluded.par_level, active = 1`,
  )
  for (const row of matrix.slice(1)) {
    const name = row[nameAt]?.trim()
    const category = row[categoryAt]?.trim()
    const unit = row[unitAt]?.trim()
    const cost = Number(String(row[costAt] ?? "").replace(/£/g, ""))
    if (!name || !category || !unit || !Number.isFinite(cost)) continue
    const parRaw = parAt >= 0 ? row[parAt]?.trim() : ""
    insert.run(venue.id, name, category, unit, cost, parRaw ? Number(parRaw) : null)
    saved += 1
  }
  refresh()
  redirect(`/catalogue?notice=Imported ${saved} products.`)
}

export async function saveRecipe(formData: FormData) {
  const { venue } = await scope()
  const menuItem = String(formData.get("menuItem") ?? "").trim()
  const productId = Number(formData.get("productId"))
  const portion = Number(formData.get("portion"))
  if (!menuItem || !productId || !Number.isFinite(portion) || portion <= 0) {
    redirect("/recipes?notice=Enter the till button, the stock item and how much one sale uses.")
  }
  const product = listProducts(venue.id).find((item) => item.id === productId)
  if (!product) redirect("/recipes")
  getDb()
    .prepare(
      `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES (?, ?, ?, ?)
       ON CONFLICT(venue_id, menu_item, product_id) DO UPDATE SET portion = excluded.portion`,
    )
    .run(venue.id, menuItem, productId, portion)
  refresh()
  redirect("/recipes?notice=Recipe saved. Past weeks use this portion too.")
}

export async function deleteRecipe(formData: FormData) {
  const { venue } = await scope()
  getDb().prepare("DELETE FROM recipes WHERE id = ? AND venue_id = ?").run(Number(formData.get("id")), venue.id)
  refresh()
  redirect("/recipes?notice=Recipe removed.")
}

function nextSunday(fromIso: string): string {
  const date = new Date(`${fromIso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 7)
  return date.toISOString().slice(0, 10)
}

export async function createWeek() {
  const { venue } = await scope()
  const weeks = listWeeks(venue.id)
  const draft = [...weeks].reverse().find((week) => week.status === "draft")
  if (draft) redirect(`/weeks/${draft.id}`)
  const latest = weeks[weeks.length - 1]
  const weekEnding = latest ? nextSunday(latest.weekEnding) : new Date().toISOString().slice(0, 10)
  const db = getDb()
  const weekId = Number(
    db.prepare("INSERT INTO weeks (venue_id, week_ending, status, notes) VALUES (?, ?, 'draft', '')").run(venue.id, weekEnding)
      .lastInsertRowid,
  )
  const previous = latest ? listWeeks(venue.id) : []
  const priorMovements = latest
    ? new Map(
        db
          .prepare("SELECT product_id, closing_qty FROM movements WHERE week_id = ?")
          .all(latest.id)
          .map((row) => {
            const record = row as { product_id: number; closing_qty: number | null }
            return [Number(record.product_id), record.closing_qty == null ? 0 : Number(record.closing_qty)] as const
          }),
      )
    : new Map<number, number>()
  void previous
  const insert = db.prepare(
    `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
     VALUES (?, ?, ?, 0, 0, NULL)`,
  )
  for (const product of listProducts(venue.id).filter((item) => item.active)) {
    insert.run(weekId, product.id, priorMovements.get(product.id) ?? 0)
  }
  refresh()
  redirect(`/weeks/${weekId}`)
}

export async function saveStockTake(weekId: number, notes: string, lines: {
  productId: number
  opening: number
  delivery: number
  wastage: number
  closing: number | null
}[]) {
  const { venue } = await scope()
  ownWeek(weekId, venue.id)
  const db = getDb()
  const update = db.prepare(
    `UPDATE movements SET opening_qty = ?, delivery_qty = ?, wastage_qty = ?, closing_qty = ?
     WHERE week_id = ? AND product_id = ?`,
  )
  const insert = db.prepare(
    `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
  db.exec("BEGIN")
  try {
    db.prepare("UPDATE weeks SET notes = ? WHERE id = ?").run(notes, weekId)
    for (const line of lines) {
      const closing = line.closing == null || Number.isNaN(line.closing) ? null : line.closing
      const changed = update.run(line.opening, line.delivery, line.wastage, closing, weekId, line.productId)
      if (changed.changes === 0) {
        insert.run(weekId, line.productId, line.opening, line.delivery, line.wastage, closing)
      }
    }
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
  refresh()
}

export async function setWeekStatus(formData: FormData) {
  const weekId = Number(formData.get("weekId"))
  const status = formData.get("status") === "submitted" ? "submitted" : "draft"
  const { venue } = await scope()
  const week = ownWeek(weekId, venue.id)
  if (status === "submitted") {
    const products = listProducts(venue.id).filter((product) => product.active)
    const movements = new Map(
      getDb()
        .prepare("SELECT product_id, closing_qty FROM movements WHERE week_id = ?")
        .all(week.id)
        .map((row) => {
          const record = row as { product_id: number; closing_qty: number | null }
          return [Number(record.product_id), record.closing_qty] as const
        }),
    )
    const missing = products.filter((product) => movements.get(product.id) == null)
    if (missing.length) {
      redirect(`/weeks/${weekId}?notice=Count every item before submitting. ${missing.length} still blank.`)
    }
    if (!listSales(weekId).length) {
      redirect(`/weeks/${weekId}?notice=Import the till report before submitting, or the variance will treat every pour as unexplained.`)
    }
  }
  getDb().prepare("UPDATE weeks SET status = ? WHERE id = ?").run(status, weekId)
  refresh()
  redirect(status === "submitted" ? `/weeks/${weekId}/report` : `/weeks/${weekId}?notice=Week reopened.`)
}

async function applyQtyFile(weekId: number, file: File, field: "closing_qty" | "delivery_qty" | "wastage_qty") {
  const { venue } = await scope()
  ownWeek(weekId, venue.id)
  const sheet = await parseWorkbookMatrix(file.name, Buffer.from(await file.arrayBuffer()))
  const holding = parseStockHoldingMatrix(sheet.matrix)
  if (holding && holding.lines.length) {
    redirect(`/weeks/${weekId}?notice=${encodeURIComponent("That looks like a Stock Holding / Wet Result report. Use “Import stock holding report” so opening, purchases, wastage, count and till usage all come in together.")}`)
  }
  const parsed = parseSimpleQtyRows(sheet.matrix)
  if (parsed.warning && !parsed.rows.length) {
    redirect(`/weeks/${weekId}?notice=${encodeURIComponent(parsed.warning)}`)
  }
  const products = listProducts(venue.id)
  const db = getDb()
  let matched = 0
  const missed: string[] = []
  for (const row of parsed.rows) {
    const product = products.find((item) => normaliseName(item.name) === normaliseName(row.name))
    if (!product) {
      missed.push(row.name)
      continue
    }
    const existing = db.prepare("SELECT id FROM movements WHERE week_id = ? AND product_id = ?").get(weekId, product.id)
    if (existing) {
      db.prepare(`UPDATE movements SET ${field} = ? WHERE week_id = ? AND product_id = ?`).run(row.qty, weekId, product.id)
    } else {
      const opening = 0
      const delivery = field === "delivery_qty" ? row.qty : 0
      const wastage = field === "wastage_qty" ? row.qty : 0
      const closing = field === "closing_qty" ? row.qty : null
      db.prepare(
        `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(weekId, product.id, opening, delivery, wastage, closing)
    }
    matched += 1
  }
  refresh()
  const note = missed.length
    ? `Updated ${matched}. Not recognised: ${missed.slice(0, 4).join(", ")}.`
    : `Updated ${matched} lines.`
  redirect(`/weeks/${weekId}?notice=${encodeURIComponent(note)}`)
}

export async function importCounts(formData: FormData) {
  const file = formData.get("file")
  const weekId = Number(formData.get("weekId"))
  if (!(file instanceof File)) redirect(`/weeks/${weekId}`)
  await applyQtyFile(weekId, file, "closing_qty")
}

export async function importDeliveries(formData: FormData) {
  const file = formData.get("file")
  const weekId = Number(formData.get("weekId"))
  if (!(file instanceof File)) redirect(`/weeks/${weekId}`)
  await applyQtyFile(weekId, file, "delivery_qty")
}

export async function importWastage(formData: FormData) {
  const file = formData.get("file")
  const weekId = Number(formData.get("weekId"))
  if (!(file instanceof File)) redirect(`/weeks/${weekId}`)
  await applyQtyFile(weekId, file, "wastage_qty")
}

export async function importStockHolding(formData: FormData) {
  const { venue } = await scope()
  const weekIdRaw = Number(formData.get("weekId") || 0)
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) {
    redirect(weekIdRaw ? `/weeks/${weekIdRaw}?notice=Choose a Stock Holding spreadsheet first.` : "/weeks?notice=Choose a Stock Holding spreadsheet first.")
  }
  const report = await parseStockHoldingFile(file.name, Buffer.from(await file.arrayBuffer()))
  if (!report || !report.lines.length) {
    const message = report?.warnings[0] ?? "That file did not look like a Stock Holding or Wet Result report."
    redirect(weekIdRaw ? `/weeks/${weekIdRaw}?notice=${encodeURIComponent(message)}` : `/weeks?notice=${encodeURIComponent(message)}`)
  }

  const db = getDb()
  const weekEnding = report.weekEnding
  if (!weekEnding) {
    redirect(weekIdRaw ? `/weeks/${weekIdRaw}?notice=Could not read the week ending date from the file.` : "/weeks?notice=Could not read the week ending date from the file.")
  }

  const existing = listWeeks(venue.id).find((item) => item.weekEnding === weekEnding)
  const replacing = Boolean(existing)
  const wasDraft = existing?.status === "draft"
  let week = existing
  if (!week) {
    const weekId = Number(
      db.prepare("INSERT INTO weeks (venue_id, week_ending, status, notes) VALUES (?, ?, 'draft', ?)").run(
        venue.id,
        weekEnding,
        report.kind === "luna-stock-holding"
          ? `Imported from Luna Springs Stock Holding (${report.periodStart ?? "?"} to ${weekEnding}).`
          : `Imported from Wet Result Report (${report.periodStart ?? "?"} to ${weekEnding}).`,
      ).lastInsertRowid,
    )
    week = getWeek(weekId)!
  } else if (weekIdRaw && week.id !== weekIdRaw) {
    // Prefer the file's week; still fine if the user started from another week page.
  }

  const priorMovements = replacing
    ? new Map(
        (
          db
            .prepare(
              `SELECT p.name AS name, m.opening_qty AS opening, m.delivery_qty AS deliveries,
                      m.wastage_qty AS wastage, m.closing_qty AS closing
               FROM movements m JOIN products p ON p.id = m.product_id
               WHERE m.week_id = ?`,
            )
            .all(week.id) as { name: string; opening: number; deliveries: number; wastage: number; closing: number | null }[]
        ).map((row) => [
          stripCountDecorators(row.name).toLowerCase(),
          {
            opening: Number(row.opening),
            deliveries: Number(row.deliveries),
            wastage: Number(row.wastage),
            closing: row.closing == null ? null : Number(row.closing),
          },
        ]),
      )
    : new Map<string, { opening: number; deliveries: number; wastage: number; closing: number | null }>()

  const insertProduct = db.prepare(
    `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active)
     VALUES (?, ?, ?, ?, ?, NULL, 1)
     ON CONFLICT(venue_id, name) DO UPDATE SET
       category = excluded.category,
       unit = excluded.unit,
       unit_cost = CASE WHEN excluded.unit_cost > 0 THEN excluded.unit_cost ELSE products.unit_cost END,
       active = 1`,
  )
  const selectProduct = db.prepare("SELECT id FROM products WHERE venue_id = ? AND name = ?")
  const upsertMovement = db.prepare(
    `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(week_id, product_id) DO UPDATE SET
       opening_qty = excluded.opening_qty,
       delivery_qty = excluded.delivery_qty,
       wastage_qty = excluded.wastage_qty,
       closing_qty = excluded.closing_qty`,
  )
  const upsertRecipe = db.prepare(
    `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES (?, ?, ?, 1)
     ON CONFLICT(venue_id, menu_item, product_id) DO UPDATE SET portion = 1`,
  )
  const deleteTheoSales = db.prepare("DELETE FROM sales_lines WHERE week_id = ? AND menu_item LIKE 'Theo · %'")
  const insertSale = db.prepare(
    `INSERT INTO sales_lines (week_id, menu_item, qty, net_sales) VALUES (?, ?, ?, NULL)
     ON CONFLICT(week_id, menu_item) DO UPDATE SET qty = excluded.qty`,
  )

  const draftCount =
    report.acceptance === "draft" ||
    report.warnings.some((warning) => /not accepted|draft count/i.test(warning))
  let matched = 0
  let changedFromDraft = 0
  db.exec("BEGIN")
  try {
    deleteTheoSales.run(week.id)
    for (const line of report.lines) {
      const productName = stripCountDecorators(line.name)
      insertProduct.run(venue.id, productName, line.category, line.unit, line.unitCost)
      const product = selectProduct.get(venue.id, productName) as { id: number }
      upsertMovement.run(week.id, product.id, line.opening, line.deliveries, line.wastage, line.closing)
      const menuItem = `Theo · ${productName}`
      upsertRecipe.run(venue.id, menuItem, product.id)
      if (line.theo > 0) insertSale.run(week.id, menuItem, line.theo)
      const previous = priorMovements.get(productName.toLowerCase())
      if (
        previous &&
        (previous.opening !== line.opening ||
          previous.deliveries !== line.deliveries ||
          previous.wastage !== line.wastage ||
          previous.closing !== line.closing)
      ) {
        changedFromDraft += 1
      }
      matched += 1
    }
    const siteBit = report.site ? ` for ${report.site}` : ""
    const note = draftCount
      ? `Draft count import${siteBit}, week ending ${weekEnding}. Not Accepted — recount before finalising.`
      : replacing && wasDraft
        ? `Final accepted count replaced the draft${siteBit}, week ending ${weekEnding}.${changedFromDraft ? ` ${changedFromDraft} line(s) changed from the draft.` : ""}`
        : `Final stock holding import${siteBit}, week ending ${weekEnding}.`
    db.prepare("UPDATE weeks SET status = ?, notes = ? WHERE id = ?").run(
      draftCount ? "draft" : "submitted",
      note,
      week.id,
    )
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
  refresh()
  const siteNote = report.site ? ` Site ${report.site}.` : ""
  if (draftCount) {
    redirect(
      `/weeks/${week.id}/recount?notice=${encodeURIComponent(`Imported draft count for week ending ${weekEnding} (${matched} lines).${siteNote} Check the recount list before finalising.`)}`,
    )
  }
  const replaceNote =
    replacing && wasDraft
      ? ` Replaced the draft${changedFromDraft ? ` — ${changedFromDraft} line(s) changed after recounts` : " — figures matched the draft"}.`
      : ""
  redirect(
    `/weeks/${week.id}/variance?notice=${encodeURIComponent(`Finalised week ending ${weekEnding} (${matched} lines).${replaceNote}${siteNote}`)}`,
  )
}

export async function previewSales(formData: FormData) {
  await scope()
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV or Excel file from the till." }
  }
  const parsed = await parseSalesFile(file.name, Buffer.from(await file.arrayBuffer()))
  if (parsed.rows.length > 4000) parsed.rows = parsed.rows.slice(0, 4000)
  return { error: null, parsed }
}

export async function applySales(
  weekId: number,
  lines: SaleApplyLine[],
  recipesToSave: RecipeDraft[],
  mapping: { item: string; qty: string; revenue: string | null },
) {
  const { venue } = await scope()
  ownWeek(weekId, venue.id)
  const db = getDb()
  db.exec("BEGIN")
  try {
    db.prepare("DELETE FROM sales_lines WHERE week_id = ?").run(weekId)
    const insertSale = db.prepare(
      `INSERT INTO sales_lines (week_id, menu_item, qty, net_sales) VALUES (?, ?, ?, ?)`,
    )
    for (const line of lines) {
      if (!line.menuItem || !Number.isFinite(line.qty) || line.qty === 0) continue
      insertSale.run(weekId, line.menuItem.trim(), line.qty, line.net)
    }
    const insertRecipe = db.prepare(
      `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES (?, ?, ?, ?)
       ON CONFLICT(venue_id, menu_item, product_id) DO UPDATE SET portion = excluded.portion`,
    )
    for (const recipe of recipesToSave) {
      if (!recipe.menuItem || !recipe.productId || !(recipe.portion > 0)) continue
      insertRecipe.run(venue.id, recipe.menuItem.trim(), recipe.productId, recipe.portion)
    }
    db.prepare(
      `INSERT INTO column_maps (venue_id, item_column, qty_column, revenue_column) VALUES (?, ?, ?, ?)
       ON CONFLICT(venue_id) DO UPDATE SET item_column = excluded.item_column, qty_column = excluded.qty_column, revenue_column = excluded.revenue_column`,
    ).run(venue.id, mapping.item, mapping.qty, mapping.revenue)
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
  refresh()
  redirect(`/weeks/${weekId}/variance?notice=Till report imported.`)
}

export async function saveTolerance(formData: FormData) {
  const { venue } = await scope()
  const tolerancePct = Number(formData.get("tolerancePct"))
  const toleranceValue = Number(formData.get("toleranceValue"))
  if (!Number.isFinite(tolerancePct) || !Number.isFinite(toleranceValue) || tolerancePct < 0 || toleranceValue < 0) {
    redirect("/settings?notice=Enter a percentage and a pound amount.")
  }
  getDb().prepare("UPDATE venues SET tolerance_pct = ?, tolerance_value = ? WHERE id = ?").run(tolerancePct, toleranceValue, venue.id)
  refresh()
  redirect("/settings?notice=Tolerance saved.")
}

export async function createVenue(formData: FormData) {
  const { user } = await scope()
  if (user.role !== "owner") redirect("/settings")
  const name = String(formData.get("name") ?? "").trim()
  const address = String(formData.get("address") ?? "").trim()
  const code = String(formData.get("code") ?? "").trim()
  if (!name) redirect("/settings?notice=A venue needs a name.")
  const id = Number(
    getDb()
      .prepare("INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value) VALUES (?, ?, ?, 5, 10)")
      .run(name, address, code).lastInsertRowid,
  )
  const jar = await cookies()
  jar.set("cellar_venue", String(id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 })
  refresh()
  redirect("/catalogue?notice=Venue added. Add its products next.")
}

export async function createManager(formData: FormData) {
  const { user, venues } = await scope()
  if (user.role !== "owner") redirect("/settings")
  const name = String(formData.get("name") ?? "").trim()
  const email = String(formData.get("email") ?? "").trim().toLowerCase()
  const password = String(formData.get("password") ?? "")
  const venueId = Number(formData.get("venueId"))
  if (!name || !email || password.length < 6 || !venues.some((venue) => venue.id === venueId)) {
    redirect("/settings?notice=Name, email, a password of at least 6 characters, and a venue are required.")
  }
  try {
    getDb()
      .prepare("INSERT INTO users (email, name, password_hash, role, venue_id) VALUES (?, ?, ?, 'manager', ?)")
      .run(email, name, hashSync(password, 8), venueId)
  } catch {
    redirect("/settings?notice=That email is already in use.")
  }
  refresh()
  redirect("/settings?notice=Manager added.")
}

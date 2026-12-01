"use server"

import { compareSync, hashSync } from "bcryptjs"
import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { venueContext } from "@/lib/auth"
import { startSession } from "@/lib/auth"
import { getUserByEmail, getWeek, listProducts, listSales, listWeeks } from "@/lib/db"
import { BCRYPT_ROUNDS } from "@/lib/password"
import { ensureDb, sql, withTransaction } from "@/lib/sql"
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

async function ownWeek(weekId: number, venueId: number) {
  const week = await getWeek(weekId)
  if (!week || week.venueId !== venueId) throw new Error("That week is not on this venue.")
  return week
}

function cookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production"
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase()
  const password = String(formData.get("password") ?? "")
  const user = await getUserByEmail(email)
  if (!user || !compareSync(password, user.passwordHash)) redirect("/login?error=1")
  await startSession(user.id, user.venueId)
  redirect("/")
}

export async function createFirstOwner(formData: FormData) {
  await ensureDb()
  const existing = await sql<{ n: number }>("SELECT COUNT(*)::int AS n FROM users")
  if ((existing[0]?.n ?? 0) > 0) redirect("/login")
  const name = String(formData.get("name") ?? "").trim()
  const email = String(formData.get("email") ?? "").trim().toLowerCase()
  const password = String(formData.get("password") ?? "")
  if (!name || !email || password.length < 8) {
    redirect("/login?setup=1&error=setup")
  }
  const rows = await sql<{ id: number }>(
    `INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, 'owner', NULL) RETURNING id`,
    [email, name, hashSync(password, BCRYPT_ROUNDS)],
  )
  await startSession(Number(rows[0].id), null)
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
    secure: cookieSecure(),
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
  await ensureDb()
  if (id) {
    const existing = (await sql<{ venue_id: number }>("SELECT venue_id FROM products WHERE id = $1", [id]))[0]
    if (!existing || existing.venue_id !== venue.id) redirect("/catalogue")
    await sql(
      `UPDATE products SET name = $1, category = $2, unit = $3, unit_cost = $4, par_level = $5 WHERE id = $6`,
      [name, category, unit, unitCost, parLevel, id],
    )
  } else {
    await sql(
      `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active) VALUES ($1, $2, $3, $4, $5, $6, 1)`,
      [venue.id, name, category, unit, unitCost, parLevel],
    )
  }
  refresh()
  redirect("/catalogue?notice=Product saved.")
}

export async function archiveProduct(formData: FormData) {
  const { venue } = await scope()
  const id = Number(formData.get("id"))
  await ensureDb()
  await sql("UPDATE products SET active = 0 WHERE id = $1 AND venue_id = $2", [id, venue.id])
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
  await ensureDb()
  let saved = 0
  for (const row of matrix.slice(1)) {
    const name = row[nameAt]?.trim()
    const category = row[categoryAt]?.trim()
    const unit = row[unitAt]?.trim()
    const cost = Number(String(row[costAt] ?? "").replace(/£/g, ""))
    if (!name || !category || !unit || !Number.isFinite(cost)) continue
    const parRaw = parAt >= 0 ? row[parAt]?.trim() : ""
    await sql(
      `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active)
       VALUES ($1, $2, $3, $4, $5, $6, 1)
       ON CONFLICT (venue_id, name) DO UPDATE SET
         category = EXCLUDED.category, unit = EXCLUDED.unit, unit_cost = EXCLUDED.unit_cost,
         par_level = EXCLUDED.par_level, active = 1`,
      [venue.id, name, category, unit, cost, parRaw ? Number(parRaw) : null],
    )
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
  const product = (await listProducts(venue.id)).find((item) => item.id === productId)
  if (!product) redirect("/recipes")
  await ensureDb()
  await sql(
    `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES ($1, $2, $3, $4)
     ON CONFLICT (venue_id, menu_item, product_id) DO UPDATE SET portion = EXCLUDED.portion`,
    [venue.id, menuItem, productId, portion],
  )
  refresh()
  redirect("/recipes?notice=Recipe saved. Past weeks use this portion too.")
}

export async function deleteRecipe(formData: FormData) {
  const { venue } = await scope()
  await ensureDb()
  await sql("DELETE FROM recipes WHERE id = $1 AND venue_id = $2", [Number(formData.get("id")), venue.id])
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
  const weeks = await listWeeks(venue.id)
  const draft = [...weeks].reverse().find((week) => week.status === "draft")
  if (draft) redirect(`/weeks/${draft.id}`)
  const latest = weeks[weeks.length - 1]
  const weekEnding = latest ? nextSunday(latest.weekEnding) : new Date().toISOString().slice(0, 10)
  await ensureDb()
  const weekId = Number(
    (
      await sql<{ id: number }>(
        "INSERT INTO weeks (venue_id, week_ending, status, notes) VALUES ($1, $2, 'draft', '') RETURNING id",
        [venue.id, weekEnding],
      )
    )[0].id,
  )
  const priorMovements = latest
    ? new Map(
        (
          await sql<{ product_id: number; closing_qty: number | null }>(
            "SELECT product_id, closing_qty FROM movements WHERE week_id = $1",
            [latest.id],
          )
        ).map((row) => [Number(row.product_id), row.closing_qty == null ? 0 : Number(row.closing_qty)] as const),
      )
    : new Map<number, number>()
  for (const product of (await listProducts(venue.id)).filter((item) => item.active)) {
    await sql(
      `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
       VALUES ($1, $2, $3, 0, 0, NULL)`,
      [weekId, product.id, priorMovements.get(product.id) ?? 0],
    )
  }
  refresh()
  redirect(`/weeks/${weekId}`)
}

export async function saveStockTake(
  weekId: number,
  notes: string,
  lines: {
    productId: number
    opening: number
    delivery: number
    wastage: number
    closing: number | null
  }[],
) {
  const { venue } = await scope()
  await ownWeek(weekId, venue.id)
  await withTransaction(async (query) => {
    await query("UPDATE weeks SET notes = $1 WHERE id = $2", [notes, weekId])
    for (const line of lines) {
      const closing = line.closing == null || Number.isNaN(line.closing) ? null : line.closing
      const updated = await query(
        `UPDATE movements SET opening_qty = $1, delivery_qty = $2, wastage_qty = $3, closing_qty = $4
         WHERE week_id = $5 AND product_id = $6 RETURNING id`,
        [line.opening, line.delivery, line.wastage, closing, weekId, line.productId],
      )
      if (updated.length === 0) {
        await query(
          `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [weekId, line.productId, line.opening, line.delivery, line.wastage, closing],
        )
      }
    }
  })
  refresh()
}

export async function setWeekStatus(formData: FormData) {
  const weekId = Number(formData.get("weekId"))
  const status = formData.get("status") === "submitted" ? "submitted" : "draft"
  const { venue } = await scope()
  const week = await ownWeek(weekId, venue.id)
  if (status === "submitted") {
    const products = (await listProducts(venue.id)).filter((product) => product.active)
    await ensureDb()
    const movements = new Map(
      (
        await sql<{ product_id: number; closing_qty: number | null }>(
          "SELECT product_id, closing_qty FROM movements WHERE week_id = $1",
          [week.id],
        )
      ).map((row) => [Number(row.product_id), row.closing_qty] as const),
    )
    const missing = products.filter((product) => movements.get(product.id) == null)
    if (missing.length) {
      redirect(`/weeks/${weekId}?notice=Count every item before submitting. ${missing.length} still blank.`)
    }
    if (!(await listSales(weekId)).length) {
      redirect(
        `/weeks/${weekId}?notice=Import the till report before submitting, or the variance will treat every pour as unexplained.`,
      )
    }
  }
  await ensureDb()
  await sql("UPDATE weeks SET status = $1 WHERE id = $2", [status, weekId])
  refresh()
  redirect(status === "submitted" ? `/weeks/${weekId}/report` : `/weeks/${weekId}?notice=Week reopened.`)
}

async function applyQtyFile(weekId: number, file: File, field: "closing_qty" | "delivery_qty" | "wastage_qty") {
  const { venue } = await scope()
  await ownWeek(weekId, venue.id)
  const sheet = await parseWorkbookMatrix(file.name, Buffer.from(await file.arrayBuffer()))
  const holding = parseStockHoldingMatrix(sheet.matrix)
  if (holding && holding.lines.length) {
    redirect(
      `/weeks/${weekId}?notice=${encodeURIComponent("That looks like a Stock Holding / Wet Result report. Use “Import stock holding report” so opening, purchases, wastage, count and till usage all come in together.")}`,
    )
  }
  const parsed = parseSimpleQtyRows(sheet.matrix)
  if (parsed.warning && !parsed.rows.length) {
    redirect(`/weeks/${weekId}?notice=${encodeURIComponent(parsed.warning)}`)
  }
  const products = await listProducts(venue.id)
  await ensureDb()
  let matched = 0
  const missed: string[] = []
  for (const row of parsed.rows) {
    const product = products.find((item) => normaliseName(item.name) === normaliseName(row.name))
    if (!product) {
      missed.push(row.name)
      continue
    }
    const existing = (await sql("SELECT id FROM movements WHERE week_id = $1 AND product_id = $2", [weekId, product.id]))[0]
    if (existing) {
      await sql(`UPDATE movements SET ${field} = $1 WHERE week_id = $2 AND product_id = $3`, [row.qty, weekId, product.id])
    } else {
      const opening = 0
      const delivery = field === "delivery_qty" ? row.qty : 0
      const wastage = field === "wastage_qty" ? row.qty : 0
      const closing = field === "closing_qty" ? row.qty : null
      await sql(
        `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [weekId, product.id, opening, delivery, wastage, closing],
      )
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
    redirect(
      weekIdRaw
        ? `/weeks/${weekIdRaw}?notice=Choose a Stock Holding spreadsheet first.`
        : "/weeks?notice=Choose a Stock Holding spreadsheet first.",
    )
  }
  const report = await parseStockHoldingFile(file.name, Buffer.from(await file.arrayBuffer()))
  if (!report || !report.lines.length) {
    const message = report?.warnings[0] ?? "That file did not look like a Stock Holding or Wet Result report."
    redirect(
      weekIdRaw ? `/weeks/${weekIdRaw}?notice=${encodeURIComponent(message)}` : `/weeks?notice=${encodeURIComponent(message)}`,
    )
  }

  await ensureDb()
  const weekEnding = report.weekEnding
  if (!weekEnding) {
    redirect(
      weekIdRaw
        ? `/weeks/${weekIdRaw}?notice=Could not read the week ending date from the file.`
        : "/weeks?notice=Could not read the week ending date from the file.",
    )
  }

  const existing = (await listWeeks(venue.id)).find((item) => item.weekEnding === weekEnding)
  const replacing = Boolean(existing)
  const wasDraft = existing?.status === "draft"
  let week = existing
  if (!week) {
    const weekId = Number(
      (
        await sql<{ id: number }>(
          "INSERT INTO weeks (venue_id, week_ending, status, notes) VALUES ($1, $2, 'draft', $3) RETURNING id",
          [
            venue.id,
            weekEnding,
            report.kind === "luna-stock-holding"
              ? `Imported from Luna Springs Stock Holding (${report.periodStart ?? "?"} to ${weekEnding}).`
              : `Imported from Wet Result Report (${report.periodStart ?? "?"} to ${weekEnding}).`,
          ],
        )
      )[0].id,
    )
    week = (await getWeek(weekId))!
  }

  const priorMovements = replacing
    ? new Map(
        (
          await sql<{
            name: string
            opening: number
            deliveries: number
            wastage: number
            closing: number | null
          }>(
            `SELECT p.name AS name, m.opening_qty AS opening, m.delivery_qty AS deliveries,
                    m.wastage_qty AS wastage, m.closing_qty AS closing
             FROM movements m JOIN products p ON p.id = m.product_id
             WHERE m.week_id = $1`,
            [week.id],
          )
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

  const draftCount =
    report.acceptance === "draft" || report.warnings.some((warning) => /not accepted|draft count/i.test(warning))
  let matched = 0
  let changedFromDraft = 0
  const weekId = week.id
  await withTransaction(async (query) => {
    await query("DELETE FROM sales_lines WHERE week_id = $1 AND menu_item LIKE 'Theo · %'", [weekId])
    for (const line of report.lines) {
      const productName = stripCountDecorators(line.name)
      await query(
        `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active)
         VALUES ($1, $2, $3, $4, $5, NULL, 1)
         ON CONFLICT (venue_id, name) DO UPDATE SET
           category = EXCLUDED.category,
           unit = EXCLUDED.unit,
           unit_cost = CASE WHEN EXCLUDED.unit_cost > 0 THEN EXCLUDED.unit_cost ELSE products.unit_cost END,
           active = 1`,
        [venue.id, productName, line.category, line.unit, line.unitCost],
      )
      const product = (
        await query<{ id: number }>("SELECT id FROM products WHERE venue_id = $1 AND name = $2", [venue.id, productName])
      )[0]
      await query(
        `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (week_id, product_id) DO UPDATE SET
           opening_qty = EXCLUDED.opening_qty,
           delivery_qty = EXCLUDED.delivery_qty,
           wastage_qty = EXCLUDED.wastage_qty,
           closing_qty = EXCLUDED.closing_qty`,
        [weekId, product.id, line.opening, line.deliveries, line.wastage, line.closing],
      )
      const menuItem = `Theo · ${productName}`
      await query(
        `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES ($1, $2, $3, 1)
         ON CONFLICT (venue_id, menu_item, product_id) DO UPDATE SET portion = 1`,
        [venue.id, menuItem, product.id],
      )
      if (line.theo > 0) {
        await query(
          `INSERT INTO sales_lines (week_id, menu_item, qty, net_sales) VALUES ($1, $2, $3, NULL)
           ON CONFLICT (week_id, menu_item) DO UPDATE SET qty = EXCLUDED.qty`,
          [weekId, menuItem, line.theo],
        )
      }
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
    await query("UPDATE weeks SET status = $1, notes = $2 WHERE id = $3", [
      draftCount ? "draft" : "submitted",
      note,
      weekId,
    ])
  })
  refresh()
  const siteNote = report.site ? ` Site ${report.site}.` : ""
  if (draftCount) {
    redirect(
      `/weeks/${weekId}/recount?notice=${encodeURIComponent(`Imported draft count for week ending ${weekEnding} (${matched} lines).${siteNote} Check the recount list before finalising.`)}`,
    )
  }
  const replaceNote =
    replacing && wasDraft
      ? ` Replaced the draft${changedFromDraft ? ` — ${changedFromDraft} line(s) changed after recounts` : " — figures matched the draft"}.`
      : ""
  redirect(
    `/weeks/${weekId}/variance?notice=${encodeURIComponent(`Finalised week ending ${weekEnding} (${matched} lines).${replaceNote}${siteNote}`)}`,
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
  await ownWeek(weekId, venue.id)
  await withTransaction(async (query) => {
    await query("DELETE FROM sales_lines WHERE week_id = $1", [weekId])
    for (const line of lines) {
      if (!line.menuItem || !Number.isFinite(line.qty) || line.qty === 0) continue
      await query(`INSERT INTO sales_lines (week_id, menu_item, qty, net_sales) VALUES ($1, $2, $3, $4)`, [
        weekId,
        line.menuItem.trim(),
        line.qty,
        line.net,
      ])
    }
    for (const recipe of recipesToSave) {
      if (!recipe.menuItem || !recipe.productId || !(recipe.portion > 0)) continue
      await query(
        `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES ($1, $2, $3, $4)
         ON CONFLICT (venue_id, menu_item, product_id) DO UPDATE SET portion = EXCLUDED.portion`,
        [venue.id, recipe.menuItem.trim(), recipe.productId, recipe.portion],
      )
    }
    await query(
      `INSERT INTO column_maps (venue_id, item_column, qty_column, revenue_column) VALUES ($1, $2, $3, $4)
       ON CONFLICT (venue_id) DO UPDATE SET item_column = EXCLUDED.item_column, qty_column = EXCLUDED.qty_column, revenue_column = EXCLUDED.revenue_column`,
      [venue.id, mapping.item, mapping.qty, mapping.revenue],
    )
  })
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
  await ensureDb()
  await sql("UPDATE venues SET tolerance_pct = $1, tolerance_value = $2 WHERE id = $3", [
    tolerancePct,
    toleranceValue,
    venue.id,
  ])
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
  await ensureDb()
  const id = Number(
    (
      await sql<{ id: number }>(
        "INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value) VALUES ($1, $2, $3, 5, 10) RETURNING id",
        [name, address, code],
      )
    )[0].id,
  )
  const jar = await cookies()
  jar.set("cellar_venue", String(id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: cookieSecure(),
  })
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
  await ensureDb()
  try {
    await sql(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, 'manager', $4)`, [
      email,
      name,
      hashSync(password, BCRYPT_ROUNDS),
      venueId,
    ])
  } catch {
    redirect("/settings?notice=That email is already in use.")
  }
  refresh()
  redirect("/settings?notice=Manager added.")
}

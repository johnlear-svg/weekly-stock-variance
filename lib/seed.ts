import { hashSync } from "bcryptjs"
import { crownBook, harbourBook, type DemoBook } from "@/lib/demo-ledger"
import { lunaBook } from "@/lib/luna-demo"
import { writeDemoFiles } from "@/lib/demo-files"
import { BCRYPT_ROUNDS } from "@/lib/password"
import { sql, withTransaction, type SqlFn } from "@/lib/sql"

async function insertBook(query: SqlFn, venueId: number, book: DemoBook): Promise<void> {
  const productIds = new Map<string, number>()
  for (const product of book.products) {
    const rows = await query<{ id: number }>(
      `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active)
       VALUES ($1, $2, $3, $4, $5, $6, 1) RETURNING id`,
      [venueId, product.name, product.category, product.unit, product.unitCost, product.par],
    )
    productIds.set(product.key, Number(rows[0].id))
  }
  for (const recipe of book.recipes) {
    const productId = productIds.get(recipe.productKey)
    if (productId == null) throw new Error(`Missing product ${recipe.productKey}`)
    await query(`INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES ($1, $2, $3, $4)`, [
      venueId,
      recipe.menuItem,
      productId,
      recipe.portion,
    ])
  }
  for (const week of book.weeks) {
    const weekRows = await query<{ id: number }>(
      `INSERT INTO weeks (venue_id, week_ending, status, notes) VALUES ($1, $2, $3, '') RETURNING id`,
      [venueId, week.weekEnding, week.status],
    )
    const weekId = Number(weekRows[0].id)
    for (const line of week.lines) {
      const productId = productIds.get(line.productKey)
      if (productId == null) throw new Error(`Missing product ${line.productKey}`)
      await query(
        `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [weekId, productId, line.opening, line.delivery, line.wastage, line.closing],
      )
    }
    if (week.status === "submitted") {
      for (const sale of week.sales) {
        await query(`INSERT INTO sales_lines (week_id, menu_item, qty, net_sales) VALUES ($1, $2, $3, $4)`, [
          weekId,
          sale.menuItem,
          sale.qty,
          sale.net,
        ])
      }
    }
  }
}

function demoLoginPassword(): string | null {
  const fromEnv = process.env.DEMO_PASSWORD?.trim()
  if (fromEnv) return fromEnv
  // Hosted / production: never install well-known demo logins unless DEMO_PASSWORD is set.
  if (process.env.DATABASE_URL?.trim() || process.env.NODE_ENV === "production") return null
  // Local Mac / PGlite only — password documented in START.md, not embedded in the login page.
  return "cellar"
}

export async function seedDatabase(): Promise<void> {
  const demoPassword = demoLoginPassword()
  await withTransaction(async (query) => {
    const crownId = Number(
      (
        await query<{ id: number }>(
          `INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value)
           VALUES ($1, $2, $3, 5, 10) RETURNING id`,
          ["The Crown & Anchor", "14 Harbour Lane, Whitstable, CT5 1AB", "CRU2"],
        )
      )[0].id,
    )
    const harbourId = Number(
      (
        await query<{ id: number }>(
          `INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value)
           VALUES ($1, $2, $3, 5, 10) RETURNING id`,
          ["The Harbour Rooms", "2 Marine Parade, Whitstable, CT5 2BB", "HR1"],
        )
      )[0].id,
    )
    const lunaId = Number(
      (
        await query<{ id: number }>(
          `INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value)
           VALUES ($1, $2, $3, 5, 10) RETURNING id`,
          ["Luna Springs Demo", "Demo venue · fictional stock figures", "LUNA"],
        )
      )[0].id,
    )

    if (demoPassword) {
      const password = hashSync(demoPassword, BCRYPT_ROUNDS)
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "eleanor@thecrown.example",
        "Eleanor Hart",
        password,
        "owner",
        null,
      ])
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "dan@thecrown.example",
        "Dan Okonkwo",
        password,
        "manager",
        crownId,
      ])
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "priya@theharbour.example",
        "Priya Shah",
        password,
        "manager",
        harbourId,
      ])
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "michael@lunasprings.example",
        "Michael Scott",
        password,
        "manager",
        lunaId,
      ])
    }

    await insertBook(query, crownId, crownBook())
    await insertBook(query, harbourId, harbourBook())
    await insertBook(query, lunaId, lunaBook())
  })
  void sql
  void writeDemoFiles().catch(() => {
    // Sample files are a convenience. The database seed still stands if the disk write fails.
  })
}

/**
 * Pre-provision logins from host secrets only — never from an unauthenticated web form.
 * Call after venues exist. No-op when users already exist or required secrets are missing.
 */
export async function provisionAccountsFromEnv(): Promise<void> {
  await withTransaction(async (query) => {
    const existing = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM users")
    if ((existing[0]?.n ?? 0) > 0) return

    const venues = await query<{ id: number; code: string }>("SELECT id, code FROM venues")
    if (venues.length === 0) return
    const byCode = new Map(venues.map((row) => [row.code, Number(row.id)]))

    const demoPassword = process.env.DEMO_PASSWORD?.trim()
    if (demoPassword) {
      const password = hashSync(demoPassword, BCRYPT_ROUNDS)
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "eleanor@thecrown.example",
        "Eleanor Hart",
        password,
        "owner",
        null,
      ])
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "dan@thecrown.example",
        "Dan Okonkwo",
        password,
        "manager",
        byCode.get("CRU2") ?? null,
      ])
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "priya@theharbour.example",
        "Priya Shah",
        password,
        "manager",
        byCode.get("HR1") ?? null,
      ])
      await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, $4, $5)`, [
        "michael@lunasprings.example",
        "Michael Scott",
        password,
        "manager",
        byCode.get("LUNA") ?? null,
      ])
      return
    }

    const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase()
    const ownerPassword = process.env.OWNER_PASSWORD?.trim()
    const ownerName = process.env.OWNER_NAME?.trim() || "Owner"
    if (!ownerEmail || !ownerPassword || ownerPassword.length < 8) return

    await query(`INSERT INTO users (email, name, password_hash, role, venue_id) VALUES ($1, $2, $3, 'owner', NULL)`, [
      ownerEmail,
      ownerName,
      hashSync(ownerPassword, BCRYPT_ROUNDS),
    ])
  })
}

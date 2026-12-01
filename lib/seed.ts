import { hashSync } from "bcryptjs"
import type { DatabaseSync } from "node:sqlite"
import { crownBook, harbourBook, type DemoBook } from "@/lib/demo-ledger"
import { lunaBook } from "@/lib/luna-demo"
import { writeDemoFiles } from "@/lib/demo-files"

function insertBook(db: DatabaseSync, venueId: number, book: DemoBook): void {
  const productIds = new Map<string, number>()
  const insertProduct = db.prepare(
    `INSERT INTO products (venue_id, name, category, unit, unit_cost, par_level, active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
  )
  for (const product of book.products) {
    const result = insertProduct.run(venueId, product.name, product.category, product.unit, product.unitCost, product.par)
    productIds.set(product.key, Number(result.lastInsertRowid))
  }
  const insertRecipe = db.prepare(
    `INSERT INTO recipes (venue_id, menu_item, product_id, portion) VALUES (?, ?, ?, ?)`,
  )
  for (const recipe of book.recipes) {
    const productId = productIds.get(recipe.productKey)
    if (productId == null) throw new Error(`Missing product ${recipe.productKey}`)
    insertRecipe.run(venueId, recipe.menuItem, productId, recipe.portion)
  }
  const insertWeek = db.prepare(
    `INSERT INTO weeks (venue_id, week_ending, status, notes) VALUES (?, ?, ?, '')`,
  )
  const insertMovement = db.prepare(
    `INSERT INTO movements (week_id, product_id, opening_qty, delivery_qty, wastage_qty, closing_qty)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
  const insertSale = db.prepare(
    `INSERT INTO sales_lines (week_id, menu_item, qty, net_sales) VALUES (?, ?, ?, ?)`,
  )
  for (const week of book.weeks) {
    const weekId = Number(insertWeek.run(venueId, week.weekEnding, week.status).lastInsertRowid)
    for (const line of week.lines) {
      const productId = productIds.get(line.productKey)
      if (productId == null) throw new Error(`Missing product ${line.productKey}`)
      insertMovement.run(weekId, productId, line.opening, line.delivery, line.wastage, line.closing)
    }
    if (week.status === "submitted") {
      for (const sale of week.sales) insertSale.run(weekId, sale.menuItem, sale.qty, sale.net)
    }
  }
}

export function seedDatabase(db: DatabaseSync): void {
  const password = hashSync("cellar", 8)
  db.exec("BEGIN")
  try {
    const crownId = Number(
      db
        .prepare(
          `INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value)
           VALUES (?, ?, ?, 5, 10)`,
        )
        .run("The Crown & Anchor", "14 Harbour Lane, Whitstable, CT5 1AB", "CRU2").lastInsertRowid,
    )
    const harbourId = Number(
      db
        .prepare(
          `INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value)
           VALUES (?, ?, ?, 5, 10)`,
        )
        .run("The Harbour Rooms", "2 Marine Parade, Whitstable, CT5 2BB", "HR1").lastInsertRowid,
    )
    const lunaId = Number(
      db
        .prepare(
          `INSERT INTO venues (name, address, code, tolerance_pct, tolerance_value)
           VALUES (?, ?, ?, 5, 10)`,
        )
        .run("Luna Springs Demo", "Demo venue · fictional stock figures", "LUNA").lastInsertRowid,
    )
    const insertUser = db.prepare(
      `INSERT INTO users (email, name, password_hash, role, venue_id) VALUES (?, ?, ?, ?, ?)`,
    )
    insertUser.run("eleanor@thecrown.example", "Eleanor Hart", password, "owner", null)
    insertUser.run("dan@thecrown.example", "Dan Okonkwo", password, "manager", crownId)
    insertUser.run("priya@theharbour.example", "Priya Shah", password, "manager", harbourId)
    insertUser.run("michael@lunasprings.example", "Michael Scott", password, "manager", lunaId)
    insertBook(db, crownId, crownBook())
    insertBook(db, harbourId, harbourBook())
    insertBook(db, lunaId, lunaBook())
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
  void writeDemoFiles().catch(() => {
    // Sample files are a convenience. The database seed still stands if the disk write fails.
  })
}

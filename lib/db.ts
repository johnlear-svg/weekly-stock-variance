import "server-only"
import { ensureDb, sql } from "@/lib/sql"

export type Venue = {
  id: number
  name: string
  address: string
  code: string
  tolerancePct: number
  toleranceValue: number
}

export type User = {
  id: number
  email: string
  name: string
  passwordHash: string
  role: "owner" | "manager"
  venueId: number | null
}

export type Product = {
  id: number
  venueId: number
  name: string
  category: string
  unit: string
  unitCost: number
  parLevel: number | null
  active: boolean
}

export type Recipe = {
  id: number
  venueId: number
  menuItem: string
  productId: number
  portion: number
}

export type Week = {
  id: number
  venueId: number
  weekEnding: string
  status: "draft" | "submitted"
  notes: string
}

export type Movement = {
  productId: number
  opening: number
  deliveries: number
  wastage: number
  closing: number | null
}

export type Sale = {
  menuItem: string
  qty: number
  net: number | null
}

function mapVenue(row: Record<string, unknown>): Venue {
  return {
    id: Number(row.id),
    name: String(row.name),
    address: String(row.address ?? ""),
    code: String(row.code ?? ""),
    tolerancePct: Number(row.tolerance_pct),
    toleranceValue: Number(row.tolerance_value),
  }
}

function mapWeek(row: Record<string, unknown>): Week {
  return {
    id: Number(row.id),
    venueId: Number(row.venue_id),
    weekEnding: String(row.week_ending),
    status: row.status === "submitted" ? "submitted" : "draft",
    notes: String(row.notes ?? ""),
  }
}

export async function listVenues(): Promise<Venue[]> {
  await ensureDb()
  return (await sql("SELECT * FROM venues ORDER BY name")).map(mapVenue)
}

export async function getVenue(id: number): Promise<Venue | undefined> {
  await ensureDb()
  const row = (await sql("SELECT * FROM venues WHERE id = $1", [id]))[0]
  return row ? mapVenue(row) : undefined
}

export async function listUsers(): Promise<User[]> {
  await ensureDb()
  return (await sql("SELECT * FROM users ORDER BY name")).map((row) => ({
    id: Number(row.id),
    email: String(row.email),
    name: String(row.name),
    passwordHash: String(row.password_hash),
    role: row.role === "owner" ? "owner" : "manager",
    venueId: row.venue_id == null ? null : Number(row.venue_id),
  }))
}

export async function getUserByEmail(email: string): Promise<User | undefined> {
  return (await listUsers()).find((user) => user.email === email)
}

export async function getUserById(id: number): Promise<User | undefined> {
  return (await listUsers()).find((user) => user.id === id)
}

export async function listProducts(venueId: number): Promise<Product[]> {
  await ensureDb()
  return (
    await sql("SELECT * FROM products WHERE venue_id = $1 ORDER BY category, name", [venueId])
  ).map((row) => ({
    id: Number(row.id),
    venueId: Number(row.venue_id),
    name: String(row.name),
    category: String(row.category),
    unit: String(row.unit),
    unitCost: Number(row.unit_cost),
    parLevel: row.par_level == null ? null : Number(row.par_level),
    active: Number(row.active) === 1,
  }))
}

export async function listRecipes(venueId: number): Promise<Recipe[]> {
  await ensureDb()
  return (await sql("SELECT * FROM recipes WHERE venue_id = $1 ORDER BY menu_item", [venueId])).map((row) => ({
    id: Number(row.id),
    venueId: Number(row.venue_id),
    menuItem: String(row.menu_item),
    productId: Number(row.product_id),
    portion: Number(row.portion),
  }))
}

export async function listWeeks(venueId: number): Promise<Week[]> {
  await ensureDb()
  return (await sql("SELECT * FROM weeks WHERE venue_id = $1 ORDER BY week_ending", [venueId])).map(mapWeek)
}

export async function getWeek(id: number): Promise<Week | undefined> {
  await ensureDb()
  const row = (await sql("SELECT * FROM weeks WHERE id = $1", [id]))[0]
  return row ? mapWeek(row) : undefined
}

export async function listMovements(weekId: number): Promise<Movement[]> {
  await ensureDb()
  return (await sql("SELECT * FROM movements WHERE week_id = $1", [weekId])).map((row) => ({
    productId: Number(row.product_id),
    opening: Number(row.opening_qty),
    deliveries: Number(row.delivery_qty),
    wastage: Number(row.wastage_qty),
    closing: row.closing_qty == null ? null : Number(row.closing_qty),
  }))
}

export async function listSales(weekId: number): Promise<Sale[]> {
  await ensureDb()
  return (await sql("SELECT * FROM sales_lines WHERE week_id = $1 ORDER BY menu_item", [weekId])).map((row) => ({
    menuItem: String(row.menu_item),
    qty: Number(row.qty),
    net: row.net_sales == null ? null : Number(row.net_sales),
  }))
}

export async function getColumnMap(
  venueId: number,
): Promise<{ item: string; qty: string; revenue: string | null } | null> {
  await ensureDb()
  const row = (await sql("SELECT * FROM column_maps WHERE venue_id = $1", [venueId]))[0]
  if (!row) return null
  return {
    item: String(row.item_column),
    qty: String(row.qty_column),
    revenue: row.revenue_column == null ? null : String(row.revenue_column),
  }
}

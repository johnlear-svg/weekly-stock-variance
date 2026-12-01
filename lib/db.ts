import "server-only"
import fs from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { seedDatabase } from "@/lib/seed"

const globalForDb = globalThis as unknown as { cellarDb?: DatabaseSync }

function openDatabase(): DatabaseSync {
  const directory = path.join(process.cwd(), "data")
  fs.mkdirSync(directory, { recursive: true })
  const db = new DatabaseSync(path.join(directory, "cellar.sqlite"))
  db.exec("PRAGMA journal_mode = WAL")
  db.exec("PRAGMA foreign_keys = ON")
  db.exec(`
    CREATE TABLE IF NOT EXISTS venues (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      code TEXT NOT NULL DEFAULT '',
      tolerance_pct REAL NOT NULL DEFAULT 5,
      tolerance_value REAL NOT NULL DEFAULT 10
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      venue_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      venue_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      unit_cost REAL NOT NULL,
      par_level REAL,
      active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(venue_id, name)
    );
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY,
      venue_id INTEGER NOT NULL,
      menu_item TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      portion REAL NOT NULL,
      UNIQUE(venue_id, menu_item, product_id)
    );
    CREATE TABLE IF NOT EXISTS weeks (
      id INTEGER PRIMARY KEY,
      venue_id INTEGER NOT NULL,
      week_ending TEXT NOT NULL,
      status TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(venue_id, week_ending)
    );
    CREATE TABLE IF NOT EXISTS movements (
      id INTEGER PRIMARY KEY,
      week_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      opening_qty REAL NOT NULL,
      delivery_qty REAL NOT NULL,
      wastage_qty REAL NOT NULL,
      closing_qty REAL,
      UNIQUE(week_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS sales_lines (
      id INTEGER PRIMARY KEY,
      week_id INTEGER NOT NULL,
      menu_item TEXT NOT NULL,
      qty REAL NOT NULL,
      net_sales REAL,
      UNIQUE(week_id, menu_item)
    );
    CREATE TABLE IF NOT EXISTS column_maps (
      venue_id INTEGER PRIMARY KEY,
      item_column TEXT NOT NULL,
      qty_column TEXT NOT NULL,
      revenue_column TEXT
    );
  `)
  return db
}

export function getDb(): DatabaseSync {
  if (!globalForDb.cellarDb) {
    const db = openDatabase()
    const row = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }
    if (row.n === 0) seedDatabase(db)
    globalForDb.cellarDb = db
  }
  return globalForDb.cellarDb
}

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

export function listVenues(): Venue[] {
  return (getDb().prepare("SELECT * FROM venues ORDER BY name").all() as Record<string, unknown>[]).map(mapVenue)
}

export function getVenue(id: number): Venue | undefined {
  const row = getDb().prepare("SELECT * FROM venues WHERE id = ?").get(id) as Record<string, unknown> | undefined
  return row ? mapVenue(row) : undefined
}

export function listUsers(): User[] {
  return (getDb().prepare("SELECT * FROM users ORDER BY name").all() as Record<string, unknown>[]).map((row) => ({
    id: Number(row.id),
    email: String(row.email),
    name: String(row.name),
    passwordHash: String(row.password_hash),
    role: row.role === "owner" ? "owner" : "manager",
    venueId: row.venue_id == null ? null : Number(row.venue_id),
  }))
}

export function getUserByEmail(email: string): User | undefined {
  return listUsers().find((user) => user.email === email)
}

export function getUserById(id: number): User | undefined {
  return listUsers().find((user) => user.id === id)
}

export function listProducts(venueId: number): Product[] {
  return (
    getDb().prepare("SELECT * FROM products WHERE venue_id = ? ORDER BY category, name").all(venueId) as Record<
      string,
      unknown
    >[]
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

export function listRecipes(venueId: number): Recipe[] {
  return (
    getDb().prepare("SELECT * FROM recipes WHERE venue_id = ? ORDER BY menu_item").all(venueId) as Record<
      string,
      unknown
    >[]
  ).map((row) => ({
    id: Number(row.id),
    venueId: Number(row.venue_id),
    menuItem: String(row.menu_item),
    productId: Number(row.product_id),
    portion: Number(row.portion),
  }))
}

export function listWeeks(venueId: number): Week[] {
  return (
    getDb().prepare("SELECT * FROM weeks WHERE venue_id = ? ORDER BY week_ending").all(venueId) as Record<
      string,
      unknown
    >[]
  ).map(mapWeek)
}

export function getWeek(id: number): Week | undefined {
  const row = getDb().prepare("SELECT * FROM weeks WHERE id = ?").get(id) as Record<string, unknown> | undefined
  return row ? mapWeek(row) : undefined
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

export function listMovements(weekId: number): Movement[] {
  return (
    getDb().prepare("SELECT * FROM movements WHERE week_id = ?").all(weekId) as Record<string, unknown>[]
  ).map((row) => ({
    productId: Number(row.product_id),
    opening: Number(row.opening_qty),
    deliveries: Number(row.delivery_qty),
    wastage: Number(row.wastage_qty),
    closing: row.closing_qty == null ? null : Number(row.closing_qty),
  }))
}

export function listSales(weekId: number): Sale[] {
  return (
    getDb().prepare("SELECT * FROM sales_lines WHERE week_id = ? ORDER BY menu_item").all(weekId) as Record<
      string,
      unknown
    >[]
  ).map((row) => ({
    menuItem: String(row.menu_item),
    qty: Number(row.qty),
    net: row.net_sales == null ? null : Number(row.net_sales),
  }))
}

export function getColumnMap(venueId: number): { item: string; qty: string; revenue: string | null } | null {
  const row = getDb().prepare("SELECT * FROM column_maps WHERE venue_id = ?").get(venueId) as
    | Record<string, unknown>
    | undefined
  if (!row) return null
  return {
    item: String(row.item_column),
    qty: String(row.qty_column),
    revenue: row.revenue_column == null ? null : String(row.revenue_column),
  }
}

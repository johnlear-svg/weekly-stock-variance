import "server-only"
import { readdir, readFile } from "node:fs/promises"
import { PGlite } from "@electric-sql/pglite"
import pg from "pg"

const databaseUrl = process.env.DATABASE_URL?.trim() ?? ""
let pool: pg.Pool | undefined
let local: Promise<PGlite> | undefined

export type SqlFn = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>

export const sql: SqlFn = async <T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> => {
  if (databaseUrl !== "") {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
    return (await pool.query(text, params)).rows as T[]
  }
  local ??= startLocal().catch((error: unknown) => {
    local = undefined
    throw error
  })
  return (await (await local).query<T>(text, params)).rows
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite()
  const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort()
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"))
  }
  return db
}

export async function withTransaction<T>(fn: (query: SqlFn) => Promise<T>): Promise<T> {
  if (databaseUrl !== "") {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
    const client = await pool.connect()
    const query: SqlFn = async <R = Record<string, unknown>>(text: string, params: unknown[] = []) =>
      (await client.query(text, params)).rows as R[]
    try {
      await client.query("BEGIN")
      const result = await fn(query)
      await client.query("COMMIT")
      return result
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
  }

  await sql("BEGIN")
  try {
    const result = await fn(sql)
    await sql("COMMIT")
    return result
  } catch (error) {
    await sql("ROLLBACK")
    throw error
  }
}

let ready: Promise<void> | undefined

export async function ensureDb(): Promise<void> {
  ready ??= (async () => {
    // Touch the connection so local PGlite applies migrations.
    await sql("SELECT 1")
    // Seed catalogue when empty; accounts come only from local demo seed or host secrets.
    const rows = await sql<{ n: number }>("SELECT COUNT(*)::int AS n FROM venues")
    if ((rows[0]?.n ?? 0) === 0) {
      const { seedDatabase } = await import("@/lib/seed")
      await seedDatabase()
    }
    const { provisionAccountsFromEnv } = await import("@/lib/seed")
    await provisionAccountsFromEnv()
  })().catch((error: unknown) => {
    ready = undefined
    throw error
  })
  await ready
}

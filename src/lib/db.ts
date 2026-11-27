import { Pool, type PoolClient } from "pg"

let _pool: Pool | null = null

export function getPool(): Pool {
  if (!_pool) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error("DATABASE_URL is not set")
    _pool = new Pool({ connectionString: url })
  }
  return _pool
}

                                                                           
export async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = getPool()
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const result = await fn(client)
    await client.query("COMMIT")
    return result
  } catch (err) {
    await client.query("ROLLBACK")
    throw err
  } finally {
    client.release()
  }
}

                                                                    
export async function query<T extends object = Record<string, unknown>>(
  sql: string,
  values?: unknown[],
): Promise<T[]> {
  const pool = getPool()
  const result = await pool.query<T>(sql, values)
  return result.rows
}

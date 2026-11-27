import { readFile, readdir } from "node:fs/promises"
import { resolve } from "node:path"
import pg from "pg"

const [login, repository, legacyRepo, ...flags] = process.argv.slice(2)
if (!login || !repository || !["frontend", "backend"].includes(legacyRepo) || flags.some((flag) => !["--include-shared-todos", "--include-test-evidence"].includes(flag))) {
  console.error("Usage: npm run import:legacy -- <github-login> <owner/repo> <frontend|backend> [--include-shared-todos] [--include-test-evidence]")
  process.exit(1)
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required")
const reviews = JSON.parse(await readFile(resolve(".data/.kugelblitz/data", legacyRepo, "howismycommit.json"), "utf8"))
const todos = flags.includes("--include-shared-todos") ? JSON.parse(await readFile(resolve(".data/.kugelblitz/data/todos.json"), "utf8")) : []
if (!Array.isArray(reviews) || !Array.isArray(todos)) throw new Error("Expected arrays in legacy data")
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const client = await pool.connect()
try {
  await client.query("BEGIN")
  const result = await client.query("SELECT r.id FROM repositories r JOIN users u ON u.id = r.user_id WHERE lower(u.github_login) = lower($1) AND lower(r.full_name) = lower($2) AND r.disconnected_at IS NULL", [login, repository])
  if (result.rows.length !== 1) throw new Error("Connect the repository to this account before importing")
  const repoId = result.rows[0].id
  for (const [kind, items, prefix] of [["review", reviews, legacyRepo], ["todo", todos, "shared"]]) {
    for (const [index, item] of items.entries()) {
      const key = `${prefix}:${String(item.id ?? index)}`
      await client.query("INSERT INTO repository_records (repository_id, kind, source_key, payload) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (repository_id, kind, source_key) DO NOTHING", [repoId, kind, key, JSON.stringify(item)])
    }
  }
  let evidenceCount = 0
  if (flags.includes("--include-test-evidence")) {
    for (const folder of ["screenshots", "responses", "data"]) {
      const directory = resolve(".data/testing/test-evidence", folder)
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (!entry.isFile()) continue
        const content = await readFile(resolve(directory, entry.name))
        await client.query("INSERT INTO repository_evidence (repository_id, folder, name, content) VALUES ($1, $2, $3, $4) ON CONFLICT (repository_id, folder, name) DO NOTHING", [repoId, folder, entry.name, content])
        evidenceCount++
      }
    }
  }
  await client.query("COMMIT")
  console.log(`Imported ${reviews.length} reviews, ${todos.length} shared todos and ${evidenceCount} evidence files into ${repository}; existing imported records were preserved.`)
} catch (error) {
  await client.query("ROLLBACK")
  throw error
} finally {
  client.release()
  await pool.end()
}

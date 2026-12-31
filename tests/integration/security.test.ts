// Runs the production build against a throwaway Postgres database.
// Needs `bun run build` first and TEST_DATABASE_URL, whose database name must end in _test.
import assert from "node:assert/strict"
import { spawn, type ChildProcess } from "node:child_process"
import { randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { after, before, describe, test } from "node:test"
import { Pool } from "pg"

const databaseUrl = process.env.TEST_DATABASE_URL ?? ""
if (!URL.canParse(databaseUrl) || !new URL(databaseUrl).pathname.endsWith("_test")) {
  throw new Error("Set TEST_DATABASE_URL to a throwaway database whose name ends in _test")
}

const PORT = 3417
const BASE = `http://127.0.0.1:${PORT}`
const root = resolve(import.meta.dirname, "../..")
const pool = new Pool({ connectionString: databaseUrl })
let server: ChildProcess

async function query<T = Record<string, any>>(sql: string, values: unknown[] = []): Promise<T[]> {
  return (await pool.query(sql, values)).rows as T[]
}

interface CallOptions {
  method?: string
  cookie?: string
  body?: unknown
  headers?: Record<string, string>
}

async function call(path: string, { method = "GET", cookie, body, headers = {} }: CallOptions = {}) {
  const res = await fetch(BASE + path, {
    method,
    redirect: "manual",
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json: any = null
  try {
    json = JSON.parse(text)
  } catch {
    // Page or empty response
  }
  return { status: res.status, text, json, headers: res.headers, cookies: res.headers.getSetCookie() }
}

const cookiePair = (cookies: string[], name: string) =>
  cookies.find((c) => c.startsWith(`${name}=`))?.split(";")[0] ?? ""

/** Each test user gets its own visitor address so sign-in limits do not interfere. */
async function signIn(n: number) {
  const headers = { "x-forwarded-for": `198.51.100.${n}` }
  const start = await call("/auth/login", { headers })
  const stateCookie = cookiePair(start.cookies, "oauth_state")
  const done = await call(`/auth/callback?code=ok${n}&state=${stateCookie.split("=")[1]}`, {
    cookie: stateCookie,
    headers,
  })
  const cookie = cookiePair(done.cookies, "kugelblitz_session")
  const [user] = await query("SELECT id FROM users WHERE github_id = $1", [9000 + n])
  return { id: Number(user.id), login: `user${n}`, cookie, setCookie: done.cookies.join("\n"), headers }
}

async function connectGithub(user: Awaited<ReturnType<typeof signIn>>, n: number) {
  const start = await call("/auth/connect", { cookie: user.cookie, headers: user.headers })
  const stateCookie = cookiePair(start.cookies, "connect_state")
  return call(`/auth/connect/callback?code=ok${n}&state=${stateCookie.split("=")[1]}`, {
    cookie: `${stateCookie}; ${user.cookie}`,
    headers: user.headers,
  })
}

async function addRepo(userId: number, fullName = "acme/app") {
  const [repo] = await query(
    "INSERT INTO repositories (user_id, github_id, full_name, default_branch) VALUES ($1, 77, $2, 'main') RETURNING id",
    [userId, fullName],
  )
  const id = Number(repo.id)
  const [todo] = await query(
    `INSERT INTO repository_records (repository_id, kind, payload) VALUES ($1, 'todo', '{"title":"keep"}') RETURNING id`,
    [id],
  )
  const [evidence] = await query(
    "INSERT INTO repository_evidence (repository_id, folder, name, content) VALUES ($1, 'data', 'a.txt', 'x') RETURNING id",
    [id],
  )
  return { id, todo: Number(todo.id), evidence: Number(evidence.id) }
}

before(async () => {
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
  await pool.query(readFileSync(resolve(root, "db/schema.sql"), "utf8"))
  server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(PORT)], {
    cwd: root,
    stdio: process.env.DEBUG_SERVER ? "inherit" : "ignore",
    env: {
      ...process.env,
      NODE_ENV: "production",
      NODE_OPTIONS: `--require ${JSON.stringify(resolve(import.meta.dirname, "provider-stub.cjs"))}`,
      DATABASE_URL: databaseUrl,
      APP_URL: BASE,
      GITHUB_CLIENT_ID: "test-client",
      GITHUB_CLIENT_SECRET: "test-client-secret",
      SESSION_SECRET: randomBytes(32).toString("hex"),
      TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    },
  })
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await fetch(`${BASE}/login`).then((res) => res.ok, () => false)) return
    await new Promise((done) => setTimeout(done, 200))
  }
  throw new Error("The test server did not start. Run `bun run build` first.")
})

after(async () => {
  server?.kill()
  await pool.end()
})

describe("sign-in and sessions", () => {
  test("rejects a missing, wrong or replayed state", async () => {
    const headers = { "x-forwarded-for": "198.51.100.200" }
    const start = await call("/auth/login", { headers })
    const cookie = cookiePair(start.cookies, "oauth_state")
    const state = cookie.split("=")[1]
    for (const [qs, sent] of [["code=ok1", cookie], [`code=ok1&state=${state}`, ""], ["code=ok1&state=bad", cookie]]) {
      const res = await call(`/auth/callback?${qs}`, { cookie: sent, headers })
      assert.match(res.headers.get("location") ?? "", /error=invalid_state/)
    }
    const used = await call(`/auth/callback?code=ok1&state=${state}`, { cookie, headers })
    assert.match(used.cookies.join(), /oauth_state=;/, "state cookie must be cleared after use")
  })

  test("sets a protected cookie and revokes it on logout", async () => {
    const user = await signIn(1)
    assert.match(user.setCookie, /kugelblitz_session=.*HttpOnly/i)
    assert.match(user.setCookie, /Secure/i)
    assert.equal((await call("/api/skills", { cookie: user.cookie })).status, 200)
    const other = await signIn(1)
    const evil = await call("/auth/logout", { method: "POST", cookie: user.cookie, headers: { origin: "https://evil.example" } })
    assert.equal(evil.status, 403)
    assert.equal((await call("/auth/logout", { method: "POST", cookie: user.cookie })).status, 303)
    assert.equal((await call("/api/skills", { cookie: user.cookie })).status, 401)
    assert.doesNotMatch((await call("/skills", { cookie: user.cookie })).text, /New skill/)
    assert.equal((await call("/api/skills", { cookie: other.cookie })).status, 200, "other devices stay signed in")
  })

  test("limits sign-in attempts per visitor", async () => {
    const headers = { "x-forwarded-for": "203.0.113.9" }
    const results = await Promise.all(Array.from({ length: 70 }, () => call("/auth/login", { headers })))
    assert.ok(results.some((res) => res.status === 429))
    assert.notEqual((await call("/auth/login", { headers: { "x-forwarded-for": "203.0.113.10" } })).status, 429)
  })
})

describe("access control", () => {
  test("requires sign-in everywhere", async () => {
    const paths = [
      "/api/profile/ai", "/api/skills", "/api/repos",
      ...["branches", "commits", "contributors", "details", "evidence", "records", "commits/abcdef1"].map((p) => `/api/repos/1/${p}`),
    ]
    for (const path of paths) assert.equal((await call(path)).status, 401, path)
    for (const path of ["/api/account", "/api/account/data"]) {
      assert.equal((await call(path, { method: "DELETE", body: { confirm: "user1" } })).status, 401)
    }
    for (const path of ["/kugelblitz", "/kugelblitz/api/todos", "/.env"]) {
      assert.notEqual((await call(path)).status, 200, path)
    }
  })

  test("keeps users out of each other's data", async () => {
    const [a, b] = [await signIn(2), await signIn(3)]
    const [mine, theirs] = [await addRepo(a.id), await addRepo(b.id)]
    const cookie = a.cookie
    for (const path of ["branches", "commits", "contributors", "details", "evidence", "records", "commits/abcdef1"]) {
      assert.equal((await call(`/api/repos/${theirs.id}/${path}`, { cookie })).status, 404, path)
    }
    const own = `/api/repos/${mine.id}`
    assert.equal((await call(`${own}/evidence?file=${theirs.evidence}`, { cookie })).status, 404)
    assert.equal((await call(`${own}/evidence?file=${mine.evidence}`, { cookie })).status, 200)
    assert.equal((await call(`${own}/records`, { method: "PATCH", cookie, body: { id: theirs.todo, title: "x" } })).status, 404)
    assert.equal((await call(`${own}/records?id=${theirs.todo}`, { method: "DELETE", cookie })).status, 404)
    await call(`/api/repos?id=${theirs.id}`, { method: "DELETE", cookie })
    const [row] = await query("SELECT disconnected_at FROM repositories WHERE id = $1", [theirs.id])
    assert.equal(row.disconnected_at, null)

    const skill = await call("/api/skills", { method: "POST", cookie: b.cookie, body: { name: "s", content: "c" } })
    assert.equal((await call("/api/skills", { method: "PUT", cookie, body: { id: skill.json.id, name: "x", content: "x" } })).status, 404)
    await call(`/api/skills?id=${skill.json.id}`, { method: "DELETE", cookie })
    assert.equal((await call("/api/skills", { cookie: b.cookie })).json[0].content, "c")
  })

  test("stops serving saved data once GitHub access is lost", async () => {
    const user = await signIn(4)
    const repo = await addRepo(user.id)
    const url = `/api/repos/${repo.id}/details`
    assert.equal((await call(url, { cookie: user.cookie })).status, 200)
    assert.equal((await call(`${url}?cached=1`, { cookie: user.cookie })).status, 200)
    const missingBranch = await call(`/api/repos/${repo.id}/commits?branch=missing`, { cookie: user.cookie })
    assert.equal(missingBranch.status, 404)
    const count = () => query("SELECT count(*)::int AS n FROM repository_snapshots WHERE repository_id = $1", [repo.id])
    assert.equal((await count())[0].n, 1, "a missing branch must not delete saved data")
    await query("UPDATE repositories SET full_name = 'lost/app' WHERE id = $1", [repo.id])
    assert.equal((await call(`${url}?cached=1`, { cookie: user.cookie })).status, 404)
    assert.equal((await count())[0].n, 0)
  })
})

describe("input and abuse", () => {
  test("rejects unsafe AI destinations and key redirection", async () => {
    const { cookie } = await signIn(5)
    const put = (body: object) => call("/api/profile/ai", { method: "PUT", cookie, body })
    assert.equal((await put({ provider: "openai", apiKey: "sk-test-key-123" })).status, 200)
    for (const baseUrl of ["http://127.0.0.1:3418", "https://169.254.169.254/v1", "https://localhost/v1"]) {
      assert.equal((await put({ provider: "custom", baseUrl, apiKey: "sk-test-key-123" })).status, 400, baseUrl)
      assert.equal((await call("/api/profile/ai/test", { method: "POST", cookie, body: { provider: "custom", baseUrl, apiKey: "sk-test-key-123" } })).status, 400)
    }
    const redirectKey = { provider: "custom", baseUrl: "https://collector.example.com/v1" }
    assert.match((await put(redirectKey)).json.error, /again/)
    assert.match((await call("/api/profile/ai/test", { method: "POST", cookie, body: redirectKey })).json.error, /again/)
    assert.equal((await call("/api/profile/ai/test", { method: "POST", cookie, body: { provider: "openai" } })).status, 200)
    const saved = await query("SELECT api_key_encrypted FROM user_ai_configs")
    assert.ok(saved.every((row) => row.api_key_encrypted.startsWith("v1:")))
  })

  test("analyses a commit, ignores malformed history, and limits AI calls", async () => {
    const { id, cookie } = await signIn(6)
    const repo = await addRepo(id)
    await call("/api/profile/ai", { method: "PUT", cookie, body: { provider: "openai", apiKey: "sk-test-key-123" } })
    const analyse = (body: object) =>
      call(`/api/repos/${repo.id}/commits/${"a".repeat(40)}/analyse`, { method: "POST", cookie, body })
    const ok = await analyse({ history: Array(12).fill(null), branches: [1, "main"] })
    assert.equal(ok.status, 200, ok.text)
    assert.equal(ok.json.payload.score, 80)
    assert.equal((await analyse({ history: Array(12).fill({}) })).status, 200)
    const burst = await Promise.all(Array.from({ length: 25 }, () => analyse({})))
    assert.ok(burst.some((res) => res.status === 429 && res.headers.get("retry-after")))
  })

  test("returns clean errors for bad input", async () => {
    const { id, cookie } = await signIn(7)
    const repo = await addRepo(id)
    const post = (path: string, body: unknown, headers = {}) => call(path, { method: "POST", cookie, body, headers })
    const responses = [
      await call("/api/repos/abc/details", { cookie }),
      await call("/api/repos/99999999999999999999/details", { cookie }),
      await call(`/api/repos/${repo.id}/evidence?file=99999999999999999999`, { cookie }),
      await call("/api/skills", { method: "PUT", cookie, body: { id: 1e30, name: "a", content: "b" } }),
      await post("/api/repos", { githubId: 77, fullName: "../users/victim" }),
      await post("/api/skills", { name: "big", content: "x".repeat(200_000) }),
      await post("/api/skills", { name: "big", content: "x".repeat(2_000_000) }),
      await post("/api/skills", { name: "a", content: "b" }, { origin: "https://evil.example" }),
      await post("/api/skills", { name: "a", content: "b" }, { "content-type": "text/plain" }),
    ]
    assert.deepEqual(responses.map((res) => res.status), [404, 404, 400, 400, 400, 413, 413, 403, 415])
    const same = await Promise.all(Array.from({ length: 8 }, () => post("/api/skills", { name: "race\u0000", content: "c" })))
    assert.equal(same.filter((res) => res.status === 201).length, 1)
    for (const res of [...responses, ...same]) assert.doesNotMatch(res.text, /Failed query|select |insert |params/i)
    assert.equal((await post(`/api/repos/${repo.id}/records`, { title: "nul\u0000 title" })).status, 201)
  })

  test("keeps one snapshot per kind", async () => {
    const { id, cookie } = await signIn(8)
    const repo = await addRepo(id)
    await Promise.all(Array.from({ length: 20 }, () => call(`/api/repos/${repo.id}/branches`, { cookie })))
    const [row] = await query("SELECT count(*)::int AS n FROM repository_snapshots WHERE repository_id = $1", [repo.id])
    assert.equal(row.n, 1)
  })

  test("sends security headers", async () => {
    const page = await call("/login")
    assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/)
    for (const name of ["x-frame-options", "x-content-type-options", "strict-transport-security", "referrer-policy"]) {
      assert.ok(page.headers.get(name), name)
    }
    assert.equal(page.headers.get("x-powered-by"), null)
    assert.match((await call("/api/skills")).headers.get("cache-control") ?? "", /no-store/)
  })
})

describe("deleting data", () => {
  test("needs confirmation, then deletes data or the whole account", async () => {
    const user = await signIn(9)
    const { cookie } = user
    assert.match((await connectGithub(user, 10)).headers.get("location") ?? "", /connect_failed/)
    assert.match((await connectGithub(user, 9)).headers.get("location") ?? "", /repos\/connect/)
    const repo = await addRepo(user.id)
    await call(`/api/repos?id=${repo.id}`, { method: "DELETE", cookie })
    await call("/api/skills", { method: "POST", cookie, body: { name: "s", content: "c" } })
    const count = async (table: string, column: string, id: number) =>
      (await query(`SELECT count(*)::int AS n FROM ${table} WHERE ${column} = $1`, [id]))[0].n
    assert.equal(await count("repository_records", "repository_id", repo.id), 1, "disconnecting keeps data")

    assert.equal((await call("/api/account/data", { method: "DELETE", cookie, body: { confirm: "nope" } })).status, 400)
    const data = await call("/api/account/data", { method: "DELETE", cookie, body: { confirm: user.login } })
    assert.deepEqual(data.json, { ok: true, githubRevoked: true })
    for (const table of ["repository_records", "repository_evidence"]) {
      assert.equal(await count(table, "repository_id", repo.id), 0)
    }
    assert.equal(await count("repositories", "user_id", user.id), 0)
    assert.equal(await count("skills", "user_id", user.id), 0)
    assert.equal((await query("SELECT github_access_token t FROM users WHERE id = $1", [user.id]))[0].t, null)
    assert.equal((await call("/api/skills", { cookie })).status, 200, "the account still works")

    await addRepo(user.id)
    assert.equal((await call("/api/account", { method: "DELETE", cookie, body: { confirm: user.login } })).status, 200)
    assert.equal(await count("users", "id", user.id), 0)
    assert.equal((await call("/api/skills", { cookie })).status, 401)
  })
})

describe("database protection", () => {
  test("enables row-level security on every table", async () => {
    const open = await query(
      "SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity",
    )
    assert.deepEqual(open, [])
  })
})

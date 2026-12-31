// Loaded into the test server only. Answers GitHub and OpenAI calls locally, so the
// tests need no accounts and send nothing out. The code "ok7" signs in as user 9007.
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

const commit = (n) => ({
  sha: String(n).padStart(40, "a"),
  html_url: "https://github.com/x",
  commit: { message: `commit ${n}`, author: { name: "n", date: "2026-01-01T00:00:00Z" } },
  author: { login: "n", avatar_url: "" },
  parents: [],
})

const realFetch = globalThis.fetch

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const auth = new Headers(init.headers).get("authorization") ?? ""

  if (url.hostname === "github.com") {
    const { code } = JSON.parse(init.body)
    return /^ok\d+$/.test(code) ? json({ access_token: `gho_${code}` }) : json({ error: "bad_verification_code" })
  }

  if (url.hostname === "api.openai.com") {
    if (auth !== "Bearer sk-test-key-123") return json({ error: { message: "bad key" } }, 401)
    const finding = { severity: "P1", title: "Bug", problem: "p" }
    return json({ choices: [{ message: { content: JSON.stringify({ findings: [finding] }) } }] })
  }

  if (url.hostname === "api.github.com") {
    const path = url.pathname
    if (init.method === "DELETE" && path.endsWith("/grant")) return new Response(null, { status: 204 })
    if (path === "/user") {
      const n = Number(auth.match(/ok(\d+)$/)?.[1])
      return json({ id: 9000 + n, login: `user${n}`, avatar_url: "" })
    }
    const repo = (fullName) => ({
      id: 77, full_name: fullName, default_branch: "main", private: true,
      html_url: "https://github.com/x", description: "d", language: "TS", stargazers_count: 1, forks_count: 0,
      created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", pushed_at: "2026-01-01T00:00:00Z",
    })
    if (path === "/user/repos") return json([repo("acme/app")])
    if (path.startsWith("/repos/lost/")) return json({ message: "Not Found" }, 404)
    if (url.searchParams.get("sha") === "missing") return json({ message: "Not Found" }, 404)
    if (/\/commits\/[0-9a-f]+$/.test(path)) return json({ ...commit(0), files: [] })
    if (path.endsWith("/commits")) return json(Array.from({ length: 12 }, (_, n) => commit(n)))
    if (path.endsWith("/branches")) return json([{ name: "main", commit: { sha: commit(0).sha } }])
    if (path.endsWith("/contributors")) return json([{ id: 1, login: "n", avatar_url: "", contributions: 3 }])
    return json(repo(path.replace("/repos/", "")))
  }

  return realFetch(input, init)
}

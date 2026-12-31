import assert from "node:assert/strict"
import { beforeEach, describe, test } from "node:test"
import { canReuseStoredKey, normalizeBaseUrl } from "@/lib/ai-config"
import { isPublicAddress, parsePublicUrl, publicLookup } from "@/lib/public-http"
import { assertSameOrigin, parseId, readJsonObject } from "@/lib/request-guards"
import { signSessionToken, verifySessionToken } from "@/lib/session"

const env = process.env as Record<string, string | undefined>
const SECRET = "3f9c1b7ae2d84056b1c7f0e95a6d28437bc1e0f4925a8d6370be14cf29a7d583"

beforeEach(() => {
  env.NODE_ENV = "production"
  env.SESSION_SECRET = SECRET
  env.APP_URL = "https://app.example.com"
})

describe("outbound requests", () => {
  test("blocks private and reserved addresses", () => {
    for (const address of [
      "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1",
      "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fc00::1", "fe80::1",
      "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "not-an-ip",
    ]) {
      assert.equal(isPublicAddress(address), false, address)
    }
    for (const address of ["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111"]) {
      assert.equal(isPublicAddress(address), true, address)
    }
  })

  test("accepts only plain public https URLs", () => {
    for (const url of [
      "http://api.groq.com/v1", "https://localhost/v1", "https://127.0.0.1/v1", "https://2130706433/",
      "https://0x7f.1/", "https://[::1]/v1", "https://[::ffff:7f00:1]/", "https://db.internal/",
      "https://user:pw@api.groq.com/", "https://api.groq.com:8443/", "https://api.groq.com/?x=",
      "https://api.groq.com/#x", "https://redis/", "file:///etc/passwd", "nonsense",
    ]) {
      assert.equal(parsePublicUrl(url), null, url)
    }
    assert.equal(normalizeBaseUrl("custom", "https://api.groq.com/openai/v1/"), "https://api.groq.com/openai/v1")
    assert.throws(() => normalizeBaseUrl("custom", "http://169.254.169.254/latest"))
  })

  test("blocks hostnames that resolve to a private address", async () => {
    const error = await new Promise<NodeJS.ErrnoException | null>((resolve) =>
      publicLookup("localhost", {}, (err) => resolve(err)),
    )
    assert.equal(error?.code, "EBLOCKED")
  })

  test("never sends a stored key to a new destination", () => {
    const stored = { provider: "custom", baseUrl: "https://a.example/v1" } as const
    assert.equal(canReuseStoredKey(stored, { ...stored }), true)
    assert.equal(canReuseStoredKey(stored, { provider: "custom", baseUrl: "https://b.example/v1" }), false)
    assert.equal(canReuseStoredKey({ provider: "openai", baseUrl: null }, stored), false)
  })
})

describe("session tokens", () => {
  const input = { sessionId: crypto.randomUUID(), userId: 1, githubId: 2 }

  test("round-trips and rejects tampering", async () => {
    const token = await signSessionToken(input)
    assert.equal((await verifySessionToken(token))?.sessionId, input.sessionId)
    const [payload, signature] = token.split(".")
    const forged = Buffer.from(payload, "base64url").toString().replace('"userId":1', '"userId":9')
    assert.equal(await verifySessionToken(`${Buffer.from(forged).toString("base64url")}.${signature}`), null)
    assert.equal(await verifySessionToken(`${payload}.`), null)
    env.SESSION_SECRET = SECRET.split("").reverse().join("")
    assert.equal(await verifySessionToken(token), null)
  })

  test("refuses weak or example secrets", async () => {
    for (const secret of [undefined, "short", "replace-with-random-secret", "replace-with-random-secret-now-please", "a".repeat(64)]) {
      env.SESSION_SECRET = secret
      await assert.rejects(signSessionToken(input))
    }
  })
})

describe("request guards", () => {
  const post = (headers: Record<string, string>, body = "{}") =>
    new Request("http://internal/api", { method: "POST", headers, body })

  test("blocks cross-origin writes", () => {
    for (const origin of ["https://evil.example", "https://app.example.com.evil.example", "null"]) {
      assert.throws(() => assertSameOrigin(post({ origin })), origin)
    }
    assert.throws(() => assertSameOrigin(post({ "sec-fetch-site": "cross-site" })))
    assertSameOrigin(post({ origin: "https://app.example.com" }))
  })

  test("limits body type and size", async () => {
    const json = { "content-type": "application/json" }
    assert.deepEqual(await readJsonObject(post(json, '{"a":1}')), { a: 1 })
    await assert.rejects(readJsonObject(post({ "content-type": "text/plain" })))
    await assert.rejects(readJsonObject(post(json, `{"a":"${"x".repeat(100)}"}`), 50))
    for (const body of ["[]", "null", "{", "1"]) await assert.rejects(readJsonObject(post(json, body)))
  })

  test("parses only positive safe integer ids", () => {
    for (const id of ["abc", "0", "-1", "1.5", "1e3", "99999999999999999999", "", null, undefined, {}]) {
      assert.equal(parseId(id), null)
    }
    assert.equal(parseId("42"), 42)
  })
})

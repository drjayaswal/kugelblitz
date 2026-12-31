import { lookup as dnsLookup } from "node:dns"
import { request as httpRequest } from "node:http"
import { request as httpsRequest } from "node:https"
import { BlockList, isIP, type LookupFunction } from "node:net"

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024

const blockedV4 = new BlockList()
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  blockedV4.addSubnet(network, prefix, "ipv4")
}

// Only global unicast IPv6 is public, minus the ranges that embed or tunnel other addresses.
const globalV6 = new BlockList()
globalV6.addSubnet("2000::", 3, "ipv6")
const blockedV6 = new BlockList()
for (const [network, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) {
  blockedV6.addSubnet(network, prefix, "ipv6")
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) return !blockedV4.check(address, "ipv4")
  if (family === 6) return globalV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6")
  return false
}

/** Local model servers such as Ollama stay usable while developing. */
const allowPrivateHosts = () => process.env.NODE_ENV !== "production"

const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, "")

/** Parses a user-supplied URL, or returns null when the server must not call it. */
export function parsePublicUrl(raw: string): URL | null {
  if (!URL.canParse(raw)) return null
  const url = new URL(raw)
  if (url.username || url.password || url.search || url.hash) return null
  if (allowPrivateHosts()) return /^https?:$/.test(url.protocol) ? url : null
  if (url.protocol !== "https:" || url.port) return null
  const host = hostOf(url)
  if (isIP(host) && !isPublicAddress(host)) return null
  if (!isIP(host) && (!host.includes(".") || /(^|\.)(localhost|local|internal)\.?$/i.test(host))) return null
  return url
}

/**
 * Checks the addresses that the connection will actually use, so a hostname cannot
 * pass validation and then resolve to a private address.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0)
    if (addresses.length === 0 || addresses.some((entry) => !isPublicAddress(entry.address))) {
      return callback(Object.assign(new Error("Address is not public"), { code: "EBLOCKED" }), "", 0)
    }
    if (options.all) return callback(null, addresses)
    callback(null, addresses[0].address, addresses[0].family)
  })
}

/** POSTs JSON to a user-supplied URL. Redirects are returned, never followed. */
export function postJsonToPublicUrl(
  rawUrl: string,
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
): Promise<{ status: number; data: unknown }> {
  const url = parsePublicUrl(rawUrl)
  if (!url) return Promise.reject(new Error("URL is not allowed"))

  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest
    const req = send(
      url,
      {
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body) },
        signal: AbortSignal.timeout(timeoutMs),
        ...(allowPrivateHosts() ? {} : { lookup: publicLookup }),
      },
      (res) => {
        const chunks: Buffer[] = []
        let size = 0
        res.on("data", (chunk: Buffer) => {
          size += chunk.length
          if (size > MAX_RESPONSE_BYTES) return void req.destroy(new Error("Response is too large"))
          chunks.push(chunk)
        })
        res.on("error", reject)
        res.on("end", () => {
          let data: unknown = null
          try {
            data = JSON.parse(Buffer.concat(chunks).toString("utf8"))
          } catch {
            // Not JSON: the caller reports the status instead
          }
          resolve({ status: res.statusCode ?? 0, data })
        })
      },
    )
    req.on("error", reject)
    req.end(body)
  })
}

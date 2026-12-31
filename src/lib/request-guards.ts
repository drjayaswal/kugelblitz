import { HttpError } from "./http-error"

const DEFAULT_BODY_BYTES = 64 * 1024

/** Rejects browser writes that come from another origin. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin")
  if (origin === null) {
    const site = request.headers.get("sec-fetch-site")
    if (site && site !== "same-origin" && site !== "none") {
      throw new HttpError(403, "Cross-origin request blocked")
    }
    return
  }

  let originHost: string
  try {
    originHost = new URL(origin).host
  } catch {
    throw new HttpError(403, "Cross-origin request blocked")
  }
  const allowed = new Set([request.headers.get("host")])
  if (process.env.APP_URL && URL.canParse(process.env.APP_URL)) {
    allowed.add(new URL(process.env.APP_URL).host)
  }
  if (!allowed.has(originHost)) throw new HttpError(403, "Cross-origin request blocked")
}

/** Reads a JSON object body, stopping as soon as it exceeds the size limit. */
export async function readJsonObject(
  request: Request,
  maxBytes = DEFAULT_BODY_BYTES,
): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    throw new HttpError(415, "Send the request as application/json")
  }

  const chunks: Uint8Array[] = []
  let size = 0
  const reader = request.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new HttpError(413, "Request is too large")
    }
    chunks.push(value)
  }

  let body: unknown
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    throw new HttpError(400, "Invalid request payload")
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid request payload")
  }
  return body as Record<string, unknown>
}

/** Parses a positive integer id, or returns null when it is not one. */
export function parseId(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null
  if (!/^[1-9]\d*$/.test(String(value))) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

/** Postgres text and jsonb cannot store NUL characters. */
export function cleanText(value: string): string {
  return value.replaceAll("\u0000", "")
}

import { createHash } from "node:crypto"
import { getPool } from "./db"
import { HttpError } from "./http-error"

export interface RateLimit {
  name: string
  max: number
  windowSeconds: number
}

export const LIMITS = {
  auth: { name: "auth", max: 30, windowSeconds: 60 },
  read: { name: "read", max: 300, windowSeconds: 60 },
  write: { name: "write", max: 60, windowSeconds: 60 },
  github: { name: "github", max: 240, windowSeconds: 60 },
  ai: { name: "ai", max: 10, windowSeconds: 60 },
  aiDaily: { name: "ai-day", max: 200, windowSeconds: 86_400 },
  destroy: { name: "destroy", max: 5, windowSeconds: 60 },
} satisfies Record<string, RateLimit>

/** Counts a hit in a shared Postgres window, so limits hold across server instances. */
export async function enforceRateLimit(subject: string, limit: RateLimit): Promise<void> {
  const { rows } = await getPool().query<{ hits: number; retry_after: number }>(
    `INSERT INTO rate_limits AS r (key, window_start, hits)
     VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / $2::int) * $2::int), 1)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN r.window_start = EXCLUDED.window_start THEN r.hits + 1 ELSE 1 END,
       window_start = EXCLUDED.window_start
     RETURNING hits,
       ceil(extract(epoch FROM window_start) + $2::int - extract(epoch FROM now()))::int AS retry_after`,
    [`${subject}:${limit.name}`, limit.windowSeconds],
  )

  if (Math.random() < 0.01) {
    await getPool().query("DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'")
  }

  if (rows[0].hits > limit.max) {
    throw new HttpError(429, "Too many requests. Wait a moment and try again.", "RATE_LIMITED", {
      "Retry-After": String(Math.max(1, rows[0].retry_after)),
    })
  }
}

export const userSubject = (userId: number) => `user:${userId}`

/**
 * Identifies an anonymous visitor. The last X-Forwarded-For entry is the one added
 * by the nearest proxy, so a visitor cannot choose it by sending the header.
 */
export function visitorSubject(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
  return `ip:${createHash("sha256").update(forwarded || "unknown").digest("hex").slice(0, 32)}`
}

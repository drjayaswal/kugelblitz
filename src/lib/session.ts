export const SESSION_COOKIE_NAME = "kugelblitz_session"
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7 // 7 days

export interface SessionPayload {
  /** Id of the user_sessions row, so a session can be revoked on the server */
  sessionId: string
  userId: number
  githubId: number
  exp: number
}

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const encoder = new TextEncoder()
const decoder = new TextDecoder()

/** Rejects missing, short, or example secrets, which would let anyone forge a session. */
function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET ?? ""
  if (secret.length < 32 || /replace|change-?me|your-/i.test(secret) || new Set(secret).size < 8) {
    throw new Error("SESSION_SECRET must be a random value of at least 32 characters")
  }
  return secret
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  )
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: SESSION_MAX_AGE,
    path: "/",
  }
}

export async function signSessionToken(input: {
  sessionId: string
  userId: number
  githubId: number
}): Promise<string> {
  const secret = getSessionSecret()
  const payload: SessionPayload = {
    sessionId: input.sessionId,
    userId: input.userId,
    githubId: input.githubId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE,
  }
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)))
  const key = await importHmacKey(secret)
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(encodedPayload))
  return `${encodedPayload}.${toBase64Url(new Uint8Array(signature))}`
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null
  let secret: string
  try {
    secret = getSessionSecret()
  } catch {
    return null
  }

  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [encodedPayload, encodedSig] = parts
  if (!encodedPayload || !encodedSig) return null

  const sigBytes = fromBase64Url(encodedSig)
  if (!sigBytes) return null

  const key = await importHmacKey(secret)
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes.buffer as ArrayBuffer,
    encoder.encode(encodedPayload),
  )
  if (!valid) return null

  const payloadBytes = fromBase64Url(encodedPayload)
  if (!payloadBytes) return null

  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<SessionPayload>
    if (
      typeof parsed.sessionId !== "string" ||
      !UUID_PATTERN.test(parsed.sessionId) ||
      typeof parsed.userId !== "number" ||
      typeof parsed.githubId !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      return null
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null
    }
    return {
      sessionId: parsed.sessionId,
      userId: parsed.userId,
      githubId: parsed.githubId,
      exp: parsed.exp,
    }
  } catch {
    return null
  }
}

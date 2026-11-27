import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { query } from "./db"

function key() {
  const value = process.env.TOKEN_ENCRYPTION_KEY ?? ""
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes in hex")
  return Buffer.from(value, "hex")
}

export async function storeGithubToken(userId: number, token: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()])
  const value = ["v1", iv.toString("hex"), cipher.getAuthTag().toString("hex"), encrypted.toString("hex")].join(":")
  await query("UPDATE users SET github_access_token = $1, updated_at = now() WHERE id = $2", [value, userId])
}

export async function getGithubToken(userId: number): Promise<string | null> {
  const rows = await query<{ github_access_token: string | null }>("SELECT github_access_token FROM users WHERE id = $1", [userId])
  const value = rows[0]?.github_access_token
  if (!value) return null
  const [version, iv, tag, encrypted] = value.split(":")
  if (version !== "v1" || !iv || !tag || !encrypted) throw new Error("Stored GitHub token is not encrypted; reconnect your account")
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "hex"))
  decipher.setAuthTag(Buffer.from(tag, "hex"))
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "hex")), decipher.final()]).toString("utf8")
}

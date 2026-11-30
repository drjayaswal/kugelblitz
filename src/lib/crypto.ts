import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

function encryptionKey(): Buffer {
  const value = process.env.TOKEN_ENCRYPTION_KEY ?? ""
  if (!/^[0-9a-f]{64}$/i.test(value)) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes in hex")
  }
  return Buffer.from(value, "hex")
}

/** Encrypts a sensitive string using AES-256-GCM with the v1 envelope format. */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  return [
    "v1",
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    encrypted.toString("hex"),
  ].join(":")
}

/** Decrypts a v1 AES-256-GCM envelope string. */
export function decryptSecret(envelope: string): string {
  const [version, iv, tag, encrypted] = envelope.split(":")
  if (version !== "v1" || !iv || !tag || !encrypted) {
    throw new Error("Stored credential is malformed or not encrypted")
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "hex"))
  decipher.setAuthTag(Buffer.from(tag, "hex"))
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "hex")),
    decipher.final(),
  ]).toString("utf8")
}

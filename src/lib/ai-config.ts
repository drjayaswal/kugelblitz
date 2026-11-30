import { getPool } from "./db"
import { decryptSecret, encryptSecret } from "./crypto"
import { AI_PROVIDERS, isAiProvider, type AiConfigPublic, type AiProvider } from "./ai-providers"

let ensureTablePromise: Promise<void> | null = null

/** Ensures `user_ai_configs` exists even if schema.sql was not manually re-applied. */
async function ensureAiConfigTable(): Promise<void> {
  if (!ensureTablePromise) {
    ensureTablePromise = getPool()
      .query(`
        CREATE TABLE IF NOT EXISTS user_ai_configs (
          id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id           BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
          provider          TEXT   NOT NULL CHECK (provider IN ('openai', 'anthropic', 'gemini', 'custom')),
          model             TEXT   NOT NULL,
          base_url          TEXT,
          api_key_encrypted TEXT   NOT NULL,
          key_last4         TEXT   NOT NULL,
          created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `)
      .then(() => undefined)
      .catch((err) => {
        ensureTablePromise = null
        throw err
      })
  }
  return ensureTablePromise
}

export interface AiConfigSecret {
  provider: AiProvider
  model: string
  baseUrl: string | null
  apiKey: string
}

/** Validates custom OpenAI-compatible base URLs to allow only HTTP(S) destinations. */
export function normalizeBaseUrl(provider: AiProvider, raw?: string | null): string | null {
  if (provider !== "custom") return null
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "")
  if (!trimmed) {
    throw new Error("A Base URL is required for custom OpenAI-compatible providers")
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error("Base URL must be a valid URL (e.g. https://api.groq.com/openai/v1)")
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Base URL must start with https:// or http://")
  }
  return parsed.toString().replace(/\/+$/, "")
}

export async function getUserAiConfigPublic(userId: number): Promise<AiConfigPublic> {
  await ensureAiConfigTable()
  const { rows } = await getPool().query<{
    provider: AiProvider
    model: string
    base_url: string | null
    key_last4: string
    updated_at: Date | string
  }>(
    `SELECT provider, model, base_url, key_last4, updated_at
     FROM user_ai_configs
     WHERE user_id = $1
     LIMIT 1`,
    [userId],
  )

  const row = rows[0]
  if (!row) return { configured: false }
  return {
    configured: true,
    provider: row.provider,
    model: row.model,
    baseUrl: row.base_url,
    keyLast4: row.key_last4,
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  }
}

export async function getUserAiConfigSecret(userId: number): Promise<AiConfigSecret | null> {
  await ensureAiConfigTable()
  const { rows } = await getPool().query<{
    provider: AiProvider
    model: string
    base_url: string | null
    api_key_encrypted: string
  }>(
    `SELECT provider, model, base_url, api_key_encrypted
     FROM user_ai_configs
     WHERE user_id = $1
     LIMIT 1`,
    [userId],
  )

  const row = rows[0]
  if (!row) return null
  return {
    provider: row.provider,
    model: row.model,
    baseUrl: row.base_url,
    apiKey: decryptSecret(row.api_key_encrypted),
  }
}

export async function saveUserAiConfig(
  userId: number,
  input: {
    provider: unknown
    model?: unknown
    baseUrl?: unknown
    apiKey?: unknown
  },
): Promise<AiConfigPublic> {
  await ensureAiConfigTable()
  if (!isAiProvider(input.provider)) {
    throw new Error("Unsupported AI provider")
  }
  const provider = input.provider
  const model =
    typeof input.model === "string" && input.model.trim()
      ? input.model.trim()
      : AI_PROVIDERS[provider].defaultModel
  const baseUrl = normalizeBaseUrl(
    provider,
    typeof input.baseUrl === "string" ? input.baseUrl : null,
  )

  const existingResult = await getPool().query<{
    api_key_encrypted: string
    key_last4: string
  }>(
    `SELECT api_key_encrypted, key_last4
     FROM user_ai_configs
     WHERE user_id = $1
     LIMIT 1`,
    [userId],
  )
  const existing = existingResult.rows[0]

  const rawKey = typeof input.apiKey === "string" ? input.apiKey.trim() : ""
  let apiKeyEncrypted: string
  let keyLast4: string

  if (rawKey) {
    if (rawKey.length < 8) {
      throw new Error("API key looks too short")
    }
    apiKeyEncrypted = encryptSecret(rawKey)
    keyLast4 = rawKey.slice(-4)
  } else if (existing) {
    apiKeyEncrypted = existing.api_key_encrypted
    keyLast4 = existing.key_last4
  } else {
    throw new Error("API key is required")
  }

  const savedResult = await getPool().query<{
    provider: AiProvider
    model: string
    base_url: string | null
    key_last4: string
    updated_at: Date | string
  }>(
    `INSERT INTO user_ai_configs (user_id, provider, model, base_url, api_key_encrypted, key_last4)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (user_id) DO UPDATE SET
       provider = EXCLUDED.provider,
       model = EXCLUDED.model,
       base_url = EXCLUDED.base_url,
       api_key_encrypted = EXCLUDED.api_key_encrypted,
       key_last4 = EXCLUDED.key_last4,
       updated_at = now()
     RETURNING provider, model, base_url, key_last4, updated_at`,
    [userId, provider, model, baseUrl, apiKeyEncrypted, keyLast4],
  )

  const saved = savedResult.rows[0]
  return {
    configured: true,
    provider: saved.provider,
    model: saved.model,
    baseUrl: saved.base_url,
    keyLast4: saved.key_last4,
    updatedAt:
      saved.updated_at instanceof Date ? saved.updated_at.toISOString() : String(saved.updated_at),
  }
}

export async function deleteUserAiConfig(userId: number): Promise<void> {
  await ensureAiConfigTable()
  await getPool().query(`DELETE FROM user_ai_configs WHERE user_id = $1`, [userId])
}

interface AiCompletionArgs {
  provider: AiProvider
  model: string
  baseUrl?: string | null
  apiKey: string
  systemPrompt: string
  userPrompt: string
  maxTokens?: number
  jsonMode?: boolean
}

function extractErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const err = (body as { error?: unknown }).error
    if (typeof err === "string") return err
    if (err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string") {
      return (err as { message: string }).message
    }
    if (typeof (body as { message?: unknown }).message === "string") {
      return (body as { message: string }).message
    }
  }
  return fallback
}

/** Invokes the configured AI provider and returns the raw assistant text response. */
export async function callAiCompletion({
  provider,
  model,
  baseUrl,
  apiKey,
  systemPrompt,
  userPrompt,
  maxTokens = 3200,
  jsonMode = true,
}: AiCompletionArgs): Promise<string> {
  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: 0.2,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(extractErrorMessage(data, `Anthropic error (${res.status})`))
    }
    const blocks = (data as { content?: Array<{ type?: string; text?: string }> })?.content ?? []
    const text = blocks
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n")
    if (!text) throw new Error("Anthropic returned an empty response")
    return text
  }

  if (provider === "gemini") {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: maxTokens,
          ...(jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(extractErrorMessage(data, `Gemini error (${res.status})`))
    }
    const candidates = (data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    })?.candidates
    const text = candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim()
    if (!text) throw new Error("Gemini returned an empty response")
    return text
  }

  // OpenAI or OpenAI-compatible custom endpoint
  const root =
    provider === "custom"
      ? (normalizeBaseUrl("custom", baseUrl) ?? "https://api.openai.com/v1")
      : "https://api.openai.com/v1"
  const url = root.endsWith("/chat/completions") ? root : `${root}/chat/completions`

  const sendOpenAi = async (withJsonFormat: boolean) => {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        ...(withJsonFormat ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    })
    const data = await res.json().catch(() => null)
    return { res, data }
  }

  let { res, data } = await sendOpenAi(jsonMode)
  if (!res.ok && jsonMode) {
    const errMsg = extractErrorMessage(data, "")
    if (/json|response_format|failed_generation/i.test(errMsg)) {
      ;({ res, data } = await sendOpenAi(false))
    }
  }

  if (!res.ok) {
    throw new Error(extractErrorMessage(data, `Provider error (${res.status})`))
  }
  const choice = (data as {
    choices?: Array<{ message?: { content?: string | null; reasoning?: string | null } }>
  })?.choices?.[0]
  const text = (choice?.message?.content ?? choice?.message?.reasoning ?? "").trim()
  if (!text) throw new Error("AI provider returned an empty response")
  return text
}

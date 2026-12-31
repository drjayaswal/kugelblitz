import { getPool } from "./db"
import { decryptSecret, encryptSecret } from "./crypto"
import { HttpError } from "./http-error"
import { parsePublicUrl, postJsonToPublicUrl } from "./public-http"
import { AI_PROVIDERS, isAiProvider, type AiConfigPublic, type AiProvider } from "./ai-providers"

const MAX_MODEL_LENGTH = 200
const MAX_KEY_LENGTH = 1000
const MAX_URL_LENGTH = 500

export interface AiConfigSecret {
  provider: AiProvider
  model: string
  baseUrl: string | null
  apiKey: string
}

/** Validates a custom OpenAI-compatible base URL: a public HTTPS address in production. */
export function normalizeBaseUrl(provider: AiProvider, raw?: unknown): string | null {
  if (provider !== "custom") return null
  const trimmed = typeof raw === "string" ? raw.trim().replace(/\/+$/, "") : ""
  if (!trimmed) {
    throw new HttpError(400, "A Base URL is required for custom OpenAI-compatible providers")
  }
  const url = trimmed.length <= MAX_URL_LENGTH ? parsePublicUrl(trimmed) : null
  if (!url) {
    throw new HttpError(400, "Base URL must be a public https:// address (e.g. https://api.groq.com/openai/v1)")
  }
  return url.toString().replace(/\/+$/, "")
}

/** Trims and validates the model and API key sent by the browser. */
export function parseAiCredentials(provider: AiProvider, input: { model?: unknown; apiKey?: unknown }) {
  const model =
    (typeof input.model === "string" && input.model.trim()) || AI_PROVIDERS[provider].defaultModel
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : ""
  if (model.length > MAX_MODEL_LENGTH || /[^\x20-\x7e]/.test(model)) {
    throw new HttpError(400, "Model name is not valid")
  }
  if (apiKey && (apiKey.length < 8 || apiKey.length > MAX_KEY_LENGTH || /[^\x21-\x7e]/.test(apiKey))) {
    throw new HttpError(400, "API key is not valid")
  }
  return { model, apiKey }
}

/**
 * A stored key may only go to the destination it was saved for. Otherwise anyone
 * holding a session could point the app at their own server and collect the key.
 */
export function canReuseStoredKey(
  stored: { provider: AiProvider; baseUrl: string | null },
  next: { provider: AiProvider; baseUrl: string | null },
): boolean {
  return stored.provider === next.provider && stored.baseUrl === next.baseUrl
}

export const REENTER_KEY_MESSAGE = "Enter the API key again when changing the provider or Base URL"

export async function getUserAiConfigPublic(userId: number): Promise<AiConfigPublic> {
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
  if (!isAiProvider(input.provider)) {
    throw new HttpError(400, "Unsupported AI provider")
  }
  const provider = input.provider
  const { model, apiKey } = parseAiCredentials(provider, input)
  const baseUrl = normalizeBaseUrl(provider, input.baseUrl)

  const existingResult = await getPool().query<{
    provider: AiProvider
    base_url: string | null
    api_key_encrypted: string
    key_last4: string
  }>(
    `SELECT provider, base_url, api_key_encrypted, key_last4
     FROM user_ai_configs
     WHERE user_id = $1
     LIMIT 1`,
    [userId],
  )
  const existing = existingResult.rows[0]

  let apiKeyEncrypted: string
  let keyLast4: string

  if (apiKey) {
    apiKeyEncrypted = encryptSecret(apiKey)
    keyLast4 = apiKey.slice(-4)
  } else if (!existing) {
    throw new HttpError(400, "API key is required")
  } else if (canReuseStoredKey({ provider: existing.provider, baseUrl: existing.base_url }, { provider, baseUrl })) {
    apiKeyEncrypted = existing.api_key_encrypted
    keyLast4 = existing.key_last4
  } else {
    throw new HttpError(400, REENTER_KEY_MESSAGE)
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
  timeoutMs?: number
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

interface ProviderRequest {
  /** True when the user chose the address, so its responses must not be shown back */
  custom: boolean
  url: string
  headers: Record<string, string>
  body: object
  timeoutMs: number
}

async function postToProvider({ custom, url, headers, body, timeoutMs }: ProviderRequest) {
  const allHeaders = { "Content-Type": "application/json", ...headers }
  try {
    if (custom) return await postJsonToPublicUrl(url, allHeaders, JSON.stringify(body), timeoutMs)
    const res = await fetch(url, {
      method: "POST",
      headers: allHeaders,
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    })
    return { status: res.status, data: (await res.json().catch(() => null)) as unknown }
  } catch (error) {
    const { code, name } = error as NodeJS.ErrnoException
    console.error("AI provider request failed:", code ?? name)
    throw new HttpError(502, "Could not reach the AI provider, or it took too long to answer")
  }
}

const isOk = (status: number) => status >= 200 && status < 300

function providerError(label: string, status: number, data: unknown): HttpError {
  return new HttpError(502, extractErrorMessage(data, `${label} error (${status})`).slice(0, 300))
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
  timeoutMs = 120_000,
  jsonMode = true,
}: AiCompletionArgs): Promise<string> {
  if (provider === "anthropic") {
    const { status, data } = await postToProvider({
      custom: false,
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: {
        model,
        max_tokens: maxTokens,
        temperature: 0.2,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      },
      timeoutMs,
    })
    if (!isOk(status)) throw providerError("Anthropic", status, data)
    const blocks = (data as { content?: Array<{ type?: string; text?: string }> })?.content ?? []
    const text = blocks
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n")
    if (!text) throw new HttpError(502, "Anthropic returned an empty response")
    return text
  }

  if (provider === "gemini") {
    const { status, data } = await postToProvider({
      custom: false,
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      headers: { "x-goog-api-key": apiKey },
      body: {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: maxTokens,
          ...(jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      },
      timeoutMs,
    })
    if (!isOk(status)) throw providerError("Gemini", status, data)
    const candidates = (data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    })?.candidates
    const text = candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim()
    if (!text) throw new HttpError(502, "Gemini returned an empty response")
    return text
  }

  // OpenAI or OpenAI-compatible custom endpoint
  const custom = provider === "custom"
  const root = normalizeBaseUrl(provider, baseUrl) ?? "https://api.openai.com/v1"
  const url = root.endsWith("/chat/completions") ? root : `${root}/chat/completions`

  const sendOpenAi = (withJsonFormat: boolean) =>
    postToProvider({
      custom,
      url,
      headers: { Authorization: `Bearer ${apiKey}` },
      body: {
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        ...(withJsonFormat ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      },
      timeoutMs,
    })

  let { status, data } = await sendOpenAi(jsonMode)
  if (!isOk(status) && jsonMode) {
    const errMsg = extractErrorMessage(data, "")
    if (/json|response_format|failed_generation/i.test(errMsg)) {
      ;({ status, data } = await sendOpenAi(false))
    }
  }

  if (!isOk(status)) throw providerError("Provider", status, custom ? null : data)
  const choice = (data as {
    choices?: Array<{ message?: { content?: string | null; reasoning?: string | null } }>
  })?.choices?.[0]
  const text = String(choice?.message?.content ?? choice?.message?.reasoning ?? "").trim()
  if (!text) throw new HttpError(502, "AI provider returned an empty response")
  return text
}

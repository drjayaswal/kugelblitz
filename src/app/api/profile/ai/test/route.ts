import { NextResponse } from "next/server"
import {
  callAiCompletion,
  canReuseStoredKey,
  getUserAiConfigSecret,
  normalizeBaseUrl,
  parseAiCredentials,
  REENTER_KEY_MESSAGE,
} from "@/lib/ai-config"
import { isAiProvider } from "@/lib/ai-providers"
import { userRoute } from "@/lib/api"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { readJsonObject } from "@/lib/request-guards"

const TEST_TIMEOUT_MS = 20_000

export const POST = userRoute([LIMITS.ai, LIMITS.aiDaily], async ({ request, user }) => {
  const body = await readJsonObject(request)
  if (!isAiProvider(body.provider)) throw new HttpError(400, "Select an AI provider first")
  const provider = body.provider
  const { model, apiKey: typedKey } = parseAiCredentials(provider, body)
  const baseUrl = normalizeBaseUrl(provider, body.baseUrl)

  let apiKey = typedKey
  if (!apiKey) {
    const stored = await getUserAiConfigSecret(user.id)
    if (!stored) throw new HttpError(400, "Enter an API key to test")
    if (!canReuseStoredKey(stored, { provider, baseUrl })) throw new HttpError(400, REENTER_KEY_MESSAGE)
    apiKey = stored.apiKey
  }

  await callAiCompletion({
    provider,
    model,
    baseUrl,
    apiKey,
    systemPrompt: "You are a health check responder.",
    userPrompt: "Reply with OK.",
    maxTokens: 256,
    timeoutMs: TEST_TIMEOUT_MS,
    jsonMode: false,
  })
  return NextResponse.json({ ok: true, provider, model })
})

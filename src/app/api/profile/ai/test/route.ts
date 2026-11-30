import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import {
  callAiCompletion,
  getUserAiConfigSecret,
  normalizeBaseUrl,
} from "@/lib/ai-config"
import { AI_PROVIDERS, isAiProvider, type AiProvider } from "@/lib/ai-providers"

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await request.json().catch(() => null)
  const stored = await getUserAiConfigSecret(session.id)

  const provider: AiProvider | undefined = isAiProvider(body?.provider)
    ? body.provider
    : stored?.provider
  if (!provider) {
    return NextResponse.json({ error: "Select an AI provider first" }, { status: 400 })
  }

  const model =
    typeof body?.model === "string" && body.model.trim()
      ? body.model.trim()
      : stored?.model ?? AI_PROVIDERS[provider].defaultModel

  const typedKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : ""
  const apiKey = typedKey || stored?.apiKey || ""
  if (!apiKey) {
    return NextResponse.json({ error: "Enter an API key to test" }, { status: 400 })
  }

  let baseUrl: string | null = null
  try {
    baseUrl = normalizeBaseUrl(
      provider,
      typeof body?.baseUrl === "string" ? body.baseUrl : stored?.baseUrl,
    )
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid Base URL" },
      { status: 400 },
    )
  }

  try {
    await callAiCompletion({
      provider,
      model,
      baseUrl,
      apiKey,
      systemPrompt: "You are a health check responder.",
      userPrompt: "Reply with OK.",
      maxTokens: 256,
      jsonMode: false,
    })
    return NextResponse.json({ ok: true, provider, model })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Connection test failed" },
      { status: 400 },
    )
  }
}

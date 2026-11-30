import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import {
  deleteUserAiConfig,
  getUserAiConfigPublic,
  saveUserAiConfig,
} from "@/lib/ai-config"

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const config = await getUserAiConfigPublic(session.id)
    return NextResponse.json(config)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load AI configuration" },
      { status: 500 },
    )
  }
}

export async function PUT(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 })
  }

  try {
    const saved = await saveUserAiConfig(session.id, {
      provider: body.provider,
      model: body.model,
      baseUrl: body.baseUrl,
      apiKey: body.apiKey,
    })
    return NextResponse.json(saved)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not save AI configuration" },
      { status: 400 },
    )
  }
}

export async function DELETE() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    await deleteUserAiConfig(session.id)
    return NextResponse.json({ configured: false })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not remove AI configuration" },
      { status: 500 },
    )
  }
}

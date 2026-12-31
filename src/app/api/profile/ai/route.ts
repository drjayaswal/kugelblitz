import { NextResponse } from "next/server"
import { deleteUserAiConfig, getUserAiConfigPublic, saveUserAiConfig } from "@/lib/ai-config"
import { userRoute } from "@/lib/api"
import { LIMITS } from "@/lib/rate-limit"
import { readJsonObject } from "@/lib/request-guards"

export const GET = userRoute(LIMITS.read, async ({ user }) =>
  NextResponse.json(await getUserAiConfigPublic(user.id)),
)

export const PUT = userRoute(LIMITS.write, async ({ request, user }) => {
  const { provider, model, baseUrl, apiKey } = await readJsonObject(request)
  return NextResponse.json(await saveUserAiConfig(user.id, { provider, model, baseUrl, apiKey }))
})

export const DELETE = userRoute(LIMITS.write, async ({ user }) => {
  await deleteUserAiConfig(user.id)
  return NextResponse.json({ configured: false })
})

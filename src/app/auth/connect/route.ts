import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"
import { limitSignIn } from "@/lib/api"
import { getSession } from "@/lib/auth"

/**
 * Initiates GitHub OAuth to request `repo` access for repository analysis.
 * This is separate from sign-in OAuth — it stores a GitHub access token with
 * repository permissions so we can read commit data etc.
 */
export async function GET(request: Request) {
  const limited = await limitSignIn(request)
  if (limited) return limited

  const session = await getSession()
  if (!session) {
    const appUrl = process.env.APP_URL ?? "http://localhost:3000"
    return NextResponse.redirect(`${appUrl}/login`)
  }

  const state = randomBytes(16).toString("hex")
  const clientId = process.env.GITHUB_CLIENT_ID
  if (!clientId) {
    return NextResponse.json({ error: "GITHUB_CLIENT_ID not configured" }, { status: 500 })
  }

  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${appUrl}/auth/connect/callback`,
    scope: "repo read:user",
    state,
  })

  const response = NextResponse.redirect(`https://github.com/login/oauth/authorize?${params}`)
  response.cookies.set("connect_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  })
  return response
}

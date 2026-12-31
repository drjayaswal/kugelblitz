import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { limitSignIn } from "@/lib/api"
import { getGithubAuthUrl } from "@/lib/github"

/**
 * Initiates direct GitHub OAuth sign-in using our configured GitHub OAuth app.
 */
export async function GET(request: Request) {
  const limited = await limitSignIn(request)
  if (limited) return limited

  const appUrl = process.env.APP_URL ?? "http://localhost:3000"

  try {
    const state = randomBytes(16).toString("hex")
    const authUrl = getGithubAuthUrl(state, ["read:user"])
    const response = NextResponse.redirect(authUrl)
    response.cookies.set("oauth_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    })
    return response
  } catch (error) {
    console.error("OAuth init error:", error)
    return NextResponse.redirect(`${appUrl}/login?error=oauth_init_failed`)
  }
}

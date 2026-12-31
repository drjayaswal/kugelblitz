import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { limitSignIn } from "@/lib/api"
import { createSessionToken, upsertGithubUser } from "@/lib/auth"
import { exchangeCode, getGithubUser } from "@/lib/github"
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/session"

/**
 * Handles the GitHub OAuth sign-in callback, upserts the user in Postgres,
 * and sets an HMAC-signed HttpOnly session cookie.
 */
export async function GET(request: Request) {
  const limited = await limitSignIn(request)
  if (limited) return limited

  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const state = searchParams.get("state")
  const error = searchParams.get("error")

  if (error) {
    console.error("OAuth callback error from provider:", error, searchParams.get("error_description"))
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`)
  }

  const cookieStore = await cookies()
  const savedState = cookieStore.get("oauth_state")?.value
  cookieStore.delete("oauth_state")

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${appUrl}/login?error=invalid_state`)
  }

  try {
    const accessToken = await exchangeCode(code)
    const githubUser = await getGithubUser(accessToken)
    const user = await upsertGithubUser(githubUser)
    const token = await createSessionToken(user)

    const response = NextResponse.redirect(`${appUrl}/`)
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions())
    return response
  } catch (err) {
    console.error("OAuth callback error:", err)
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`)
  }
}

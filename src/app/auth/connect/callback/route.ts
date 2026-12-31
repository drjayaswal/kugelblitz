import { NextResponse } from "next/server"
import { exchangeCode, getGithubUser } from "@/lib/github"
import { limitSignIn } from "@/lib/api"
import { getSession } from "@/lib/auth"
import { cookies } from "next/headers"
import { storeGithubToken } from "@/lib/github-token"

/**
 * Handles the callback for the GitHub *repository* OAuth flow (separate from
 * sign-in). Stores the access token with `repo` scope so we can read commits.
 */
export async function GET(request: Request) {
  const limited = await limitSignIn(request)
  if (limited) return limited

  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const state = searchParams.get("state")

  const cookieStore = await cookies()
  const savedState = cookieStore.get("connect_state")?.value

  cookieStore.delete("connect_state")

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${appUrl}/?error=invalid_state`)
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.redirect(`${appUrl}/login`)
  }

  try {
    const accessToken = await exchangeCode(code)
    const githubUser = await getGithubUser(accessToken)
    if (String(githubUser.id) !== String(session.githubId))
      throw new Error("GitHub account does not match the signed-in user")
    await storeGithubToken(session.id, accessToken)
    return NextResponse.redirect(`${appUrl}/repos/connect`)
  } catch (err) {
    console.error("Connect callback error:", err)
    return NextResponse.redirect(`${appUrl}/?error=connect_failed`)
  }
}

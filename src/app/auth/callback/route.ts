import { NextResponse } from "next/server"
import { exchangeCode, getGithubUser } from "@/lib/github"
import { upsertUser, createSession, setSessionCookie } from "@/lib/auth"
import { cookies } from "next/headers"
import { GET as connectCallback } from "../connect/callback/route"

export async function GET(request: Request) {
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const state = searchParams.get("state")

  const cookieStore = await cookies()
  if (state && state === cookieStore.get("connect_state")?.value) return connectCallback(request)
  const savedState = cookieStore.get("oauth_state")?.value

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${appUrl}/login?error=invalid_state`)
  }

  cookieStore.delete("oauth_state")

  try {
    const accessToken = await exchangeCode(code)
    const githubUser = await getGithubUser(accessToken)
    const userId = await upsertUser(githubUser.id, githubUser.login, githubUser.avatar_url)
    const token = await createSession(userId)
    await setSessionCookie(token)
    return NextResponse.redirect(`${appUrl}/`)
  } catch (err) {
    console.error("OAuth callback error:", err)
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`)
  }
}

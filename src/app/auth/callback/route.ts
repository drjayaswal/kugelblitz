import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

/**
 * Supabase Auth callback — exchanges the OAuth code for a session.
 * Supabase handles PKCE verification and cookie setup automatically.
 * After this, getSession() / supabase.auth.getUser() will work everywhere.
 */
export async function GET(request: Request) {
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const error = searchParams.get("error")

  if (error) {
    console.error("OAuth callback error from provider:", error, searchParams.get("error_description"))
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`)
  }

  if (!code) {
    return NextResponse.redirect(`${appUrl}/login?error=invalid_state`)
  }

  const supabase = await createClient()
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

  if (exchangeError) {
    console.error("Code exchange error:", exchangeError)
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`)
  }

  return NextResponse.redirect(`${appUrl}/`)
}

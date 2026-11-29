import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

/**
 * Initiates GitHub OAuth via Supabase Auth.
 * Supabase handles state generation, PKCE, and cookie management automatically.
 */
export async function GET() {
  const supabase = await createClient()
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: `${appUrl}/auth/callback`,
      scopes: "read:user user:email",
    },
  })

  if (error || !data.url) {
    console.error("OAuth init error:", error)
    return NextResponse.redirect(`${appUrl}/login?error=oauth_init_failed`)
  }

  return NextResponse.redirect(data.url)
}

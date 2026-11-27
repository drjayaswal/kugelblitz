import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"
import { getSession } from "@/lib/auth"

                                                                                      
export async function GET() {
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
    redirect_uri: `${appUrl}/auth/callback`,
                                                             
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

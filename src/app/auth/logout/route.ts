import { signOut } from "@/lib/auth"
import { HttpError } from "@/lib/http-error"
import { assertSameOrigin } from "@/lib/request-guards"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  await signOut()
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  return NextResponse.redirect(`${appUrl}/login`, 303)
}

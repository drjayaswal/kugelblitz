import { signOut } from "@/lib/auth"
import { NextResponse } from "next/server"

export async function POST() {
  await signOut()
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  return NextResponse.redirect(`${appUrl}/login`, 303)
}

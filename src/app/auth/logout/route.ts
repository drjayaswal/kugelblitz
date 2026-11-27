import { NextResponse } from "next/server"
import { deleteSession } from "@/lib/auth"

export async function POST() {
  await deleteSession()
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  return NextResponse.redirect(`${appUrl}/login`, 303)
}

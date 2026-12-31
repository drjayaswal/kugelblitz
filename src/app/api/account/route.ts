import { NextResponse } from "next/server"
import { assertDeleteConfirmed, deleteUserAccount } from "@/lib/account"
import { userRoute } from "@/lib/api"
import { LIMITS } from "@/lib/rate-limit"
import { readJsonObject } from "@/lib/request-guards"
import { SESSION_COOKIE_NAME } from "@/lib/session"

export const DELETE = userRoute(LIMITS.destroy, async ({ request, user }) => {
  assertDeleteConfirmed(user, (await readJsonObject(request)).confirm)
  const result = await deleteUserAccount(user.id)
  const response = NextResponse.json({ ok: true, ...result })
  response.cookies.delete(SESSION_COOKIE_NAME)
  return response
})

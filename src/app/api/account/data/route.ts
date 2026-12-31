import { NextResponse } from "next/server"
import { assertDeleteConfirmed, deleteUserData } from "@/lib/account"
import { userRoute } from "@/lib/api"
import { LIMITS } from "@/lib/rate-limit"
import { readJsonObject } from "@/lib/request-guards"

export const DELETE = userRoute(LIMITS.destroy, async ({ request, user }) => {
  assertDeleteConfirmed(user, (await readJsonObject(request)).confirm)
  return NextResponse.json({ ok: true, ...(await deleteUserData(user.id)) })
})

import { NextResponse } from "next/server"
import { userRoute } from "@/lib/api"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { cleanText, parseId, readJsonObject } from "@/lib/request-guards"
import { createSkill, deleteSkill, getUserSkills, updateSkill } from "@/lib/skills-db"

const MAX_NAME_LENGTH = 120
const MAX_CONTENT_LENGTH = 100_000
const MAX_BODY_BYTES = 640 * 1024

async function readSkill(request: Request) {
  const body = await readJsonObject(request, MAX_BODY_BYTES)
  const name = typeof body.name === "string" ? cleanText(body.name).trim() : ""
  const content = typeof body.content === "string" ? cleanText(body.content) : ""
  if (!name || !content) throw new HttpError(400, "name and content are required")
  if (name.length > MAX_NAME_LENGTH) {
    throw new HttpError(400, `Skill names can have up to ${MAX_NAME_LENGTH} characters`)
  }
  if (content.length > MAX_CONTENT_LENGTH) {
    throw new HttpError(413, "Skills can have up to 100,000 characters")
  }
  return { id: parseId(body.id), name, content }
}

export const GET = userRoute(LIMITS.read, async ({ user }) =>
  NextResponse.json(await getUserSkills(user.id)),
)

export const POST = userRoute(LIMITS.write, async ({ request, user }) => {
  const { name, content } = await readSkill(request)
  return NextResponse.json(await createSkill(user.id, name, content), { status: 201 })
})

export const PUT = userRoute(LIMITS.write, async ({ request, user }) => {
  const { id, name, content } = await readSkill(request)
  if (!id) throw new HttpError(400, "A valid id is required")
  return NextResponse.json(await updateSkill(user.id, id, name, content))
})

export const DELETE = userRoute(LIMITS.write, async ({ request, user }) => {
  const id = parseId(new URL(request.url).searchParams.get("id"))
  if (!id) throw new HttpError(400, "id is required")
  await deleteSkill(user.id, id)
  return NextResponse.json({ ok: true })
})

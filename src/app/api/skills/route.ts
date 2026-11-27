import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getUserSkills, createSkill, updateSkill, deleteSkill } from "@/lib/skills-db"

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const skills = await getUserSkills(session.id)
    return NextResponse.json(skills)
  } catch {
    return NextResponse.json({ error: "Failed to fetch skills" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await request.json().catch(() => null)
  if (!body?.name || !body?.content) {
    return NextResponse.json({ error: "name and content are required" }, { status: 400 })
  }

  try {
    const skill = await createSkill(session.id, String(body.name).trim(), String(body.content))
    return NextResponse.json(skill, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create skill"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function PUT(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await request.json().catch(() => null)
  if (!body?.id || !body?.name || !body?.content) {
    return NextResponse.json({ error: "id, name, and content are required" }, { status: 400 })
  }

  try {
    const skill = await updateSkill(session.id, Number(body.id), String(body.name).trim(), String(body.content))
    return NextResponse.json(skill)
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update skill"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const skillId = Number(searchParams.get("id"))
  if (!skillId) return NextResponse.json({ error: "id is required" }, { status: 400 })

  try {
    await deleteSkill(session.id, skillId)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete skill" }, { status: 500 })
  }
}

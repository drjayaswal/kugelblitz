import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getUserSkills } from "@/lib/skills-db"
import { Nav } from "@/components/nav"
import { SkillsClient } from "./skills-client"
import type { Metadata } from "next"
import { Suspense } from "react"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"

export const metadata: Metadata = { title: "Skills – Kugelblitz" }

export default function SkillsPage() {
  return <Suspense fallback={<LoadingIndicatorView />}><SkillsContent /></Suspense>
}

async function SkillsContent() {
  const session = await getSession()
  if (!session) redirect("/login")

  const skills = await getUserSkills(session.id)

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={session} />
      <div className="flex-1 overflow-y-auto pt-20">
        <div className="mx-auto max-w-4xl space-y-6 p-6">
          <div>
            <h1 className="text-xl font-normal">Skills</h1>
            <p className="text-sm text-muted-foreground">
              Markdown notes and playbooks you can reference or export.
            </p>
          </div>
          <SkillsClient initialSkills={skills} />
        </div>
      </div>
    </div>
  )
}

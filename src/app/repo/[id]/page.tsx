import { Suspense } from "react"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { getUserAiConfigPublic } from "@/lib/ai-config"
import { redirect, notFound } from "next/navigation"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"
import { RepoView } from "./_components/repo-view"
import type { Metadata } from "next"

interface Props {
  params: Promise<{ id: string }>
}

export const metadata: Metadata = { title: "Repository – Kugelblitz" }

export default function RepoPage({ params }: Props) {
  return (
    <Suspense fallback={<LoadingIndicatorView />}>
      <RepoContent params={params} />
    </Suspense>
  )
}

async function RepoContent({ params }: Props) {
  const session = await getSession()
  if (!session) redirect("/login")

  const { id } = await params
  const repoId = Number(id)
  if (isNaN(repoId)) notFound()

  const [repo, aiConfig] = await Promise.all([
    getRepository(session.id, repoId),
    getUserAiConfigPublic(session.id),
  ])
  if (!repo) notFound()

  return <RepoView repo={repo} user={session} hasAiKey={aiConfig.configured} />
}

import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { redirect, notFound } from "next/navigation"
import { RepoView } from "./_components/repo-view"
import type { Metadata } from "next"

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Repository – Kugelblitz" }
}

export default async function RepoPage({ params }: Props) {
  const session = await getSession()
  if (!session) redirect("/login")

  const { id } = await params
  const repoId = Number(id)
  if (isNaN(repoId)) notFound()

  const repo = await getRepository(session.id, repoId)
  if (!repo) notFound()

  return <RepoView repo={repo} user={session} />
}

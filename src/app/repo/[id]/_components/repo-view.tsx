"use client"

import type { Repository } from "@/lib/repositories"
import type { SessionUser } from "@/lib/auth"
import { Nav } from "@/components/nav"
import { RepoTabsWrapper } from "./repo-tabs-wrapper"
import { RepositoryRecords } from "./repository-records"

interface RepoViewProps {
  repo: Repository
  user: SessionUser
  hasAiKey?: boolean
}

export function RepoView({ repo, user, hasAiKey = false }: RepoViewProps) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={user} currentRepo={repo} />
      <RepoTabsWrapper
        repo={repo}
        initialHasAiKey={hasAiKey}
        footer={<RepositoryRecords repoId={repo.id} />}
      />
    </div>
  )
}

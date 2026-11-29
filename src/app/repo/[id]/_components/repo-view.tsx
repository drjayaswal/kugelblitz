"use client"

import type { Repository } from "@/lib/repositories"
import type { SessionUser } from "@/lib/auth"
import { Nav } from "@/components/nav"
import { RepoTabsWrapper } from "./repo-tabs-wrapper"
import { RepositoryRecords } from "./repository-records"

interface RepoViewProps {
  repo: Repository
  user: SessionUser
}

export function RepoView({ repo, user }: RepoViewProps) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={user} currentRepo={repo} />
      <RepoTabsWrapper repo={repo} footer={<RepositoryRecords repoId={repo.id} />} />
    </div>
  )
}

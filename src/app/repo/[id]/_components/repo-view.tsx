"use client"

import { useSyncExternalStore } from "react"
import type { Repository } from "@/lib/repositories"
import type { SessionUser } from "@/lib/auth"
import { Nav } from "@/components/nav"
import { RepoSkeleton, RepoTabsWrapper } from "./repo-tabs-wrapper"
import { RepositoryRecords } from "./repository-records"

interface RepoViewProps {
  repo: Repository
  user: SessionUser
  hasAiKey?: boolean
}

const subscribe = () => () => undefined

/** False on the server and while hydrating, so both render the same markup. */
const useHydrated = () => useSyncExternalStore(subscribe, () => true, () => false)

export function RepoView({ repo, user, hasAiKey = false }: RepoViewProps) {
  // Repository data can be restored from the browser cache before hydration finishes
  const hydrated = useHydrated()

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={user} currentRepo={repo} />
      {hydrated ? (
        <RepoTabsWrapper
          repo={repo}
          initialHasAiKey={hasAiKey}
          footer={<RepositoryRecords repoId={repo.id} />}
        />
      ) : (
        <RepoSkeleton />
      )}
    </div>
  )
}

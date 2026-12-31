import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { listUserRepos } from "@/lib/github"
import { getGithubToken } from "@/lib/github-token"
import { ConnectReposClient } from "./connect-client"
import type { Metadata } from "next"
import Link from "next/link"
import { Nav } from "@/components/nav"
import { Suspense } from "react"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"

export const metadata: Metadata = { title: "Connect Repository – Kugelblitz" }

export default function ConnectRepoPage() {
  return <Suspense fallback={<LoadingIndicatorView />}><ConnectRepoContent /></Suspense>
}

async function ConnectRepoContent() {
  const session = await getSession()
  if (!session) redirect("/login")

  const accessToken = await getGithubToken(session.id)
  if (!accessToken) {
                                     
    redirect("/auth/connect")
  }

  const repos = await listUserRepos(accessToken)

  return (
    <div className="h-dvh overflow-y-auto">
      <Nav user={session} />
      <div className="w-full space-y-4 p-3.5 pt-16 sm:space-y-6 sm:p-6 sm:pt-24">
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h1 className="text-lg font-normal sm:text-xl">Choose a repository</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Select a GitHub repository to connect to Kugelblitz.
          </p>
        </div>
        <Link
          href="/repos"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-dashed px-3 py-1.5 text-xs transition-colors sm:px-4 sm:py-2 sm:text-sm"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back
        </Link>
      </div>

      <ConnectReposClient repos={repos} />
      </div>
    </div>
  )
}

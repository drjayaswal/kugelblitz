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
      <div className="mx-auto max-w-3xl space-y-6 p-6 pt-24">
      <div className="flex items-center gap-3">
        <Link
          href="/repos"
          className="flex size-8 items-center justify-center rounded-lg border text-muted-foreground hover:bg-accent"
          aria-label="Back"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div>
          <h1 className="text-xl font-normal">Choose a repository</h1>
          <p className="text-sm text-muted-foreground">
            Select a GitHub repository to connect to Kugelblitz.
          </p>
        </div>
      </div>

      <ConnectReposClient repos={repos} />
      </div>
    </div>
  )
}

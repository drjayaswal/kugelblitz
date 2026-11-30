import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getUserRepositories } from "@/lib/repositories"
import { Nav } from "@/components/nav"
import type { Metadata } from "next"
import { Suspense } from "react"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"
import { EmptyState } from "@/components/empty-state"
import { RepoCardLink } from "./_components/repo-card-link"

export const metadata: Metadata = { title: "Repositories – Kugelblitz" }

export default function ReposPage() {
  return <Suspense fallback={<LoadingIndicatorView />}><ReposContent /></Suspense>
}

async function ReposContent() {
  const session = await getSession()
  if (!session) redirect("/login")

  const repos = await getUserRepositories(session.id)

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={session} />
      <div className="flex-1 overflow-y-auto pt-20">
        <div className="mx-auto max-w-4xl space-y-6 p-6">
          <div>
            <div>
              <h1 className="text-xl font-normal">Connected Repositories</h1>
              <p className="text-sm text-muted-foreground">
                Repositories you have linked to your Kugelblitz account.
              </p>
            </div>
          </div>
            <a
              href="/repos/connect"
              className="flex w-fit items-center justify-start gap-2 rounded-xl border border-dashed bg-background px-4 py-2 text-sm font-normal text-foreground"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                <path d="M12 5v14M5 12h14" />
              </svg>
              Connect repository
            </a>
          {repos.length === 0 ? (
            <EmptyState title="No repositories yet" description="Connect a GitHub repository to explore its activity." />
          ) : (
            <ul className="space-y-3">
              {repos.map((repo) => (
                <li key={repo.id}>
                  <RepoCardLink repo={repo} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

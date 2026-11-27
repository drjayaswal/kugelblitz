import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getUserRepositories } from "@/lib/repositories"
import { Nav } from "@/components/nav"
import Link from "next/link"
import type { Metadata } from "next"
import { Suspense } from "react"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"
import { EmptyState } from "@/components/empty-state"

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
      <div className="flex-1 overflow-y-auto">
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
              className="flex w-full items-center justify-start gap-2 rounded-xl border border-dashed bg-background px-4 py-2 text-sm font-normal text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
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
                  <Link
                    href={`/repo/${repo.id}`}
                    className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:bg-accent/30"
                  >
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                        <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-normal">{repo.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {repo.defaultBranch ? `Branch: ${repo.defaultBranch}` : ""}
                        {repo.defaultBranch ? " · " : ""}
                        Connected {new Date(repo.connectedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-muted-foreground" aria-hidden>
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

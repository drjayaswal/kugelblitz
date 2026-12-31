import Link from "next/link"
import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getUserRepositoriesWithStats } from "@/lib/repositories"
import { Nav } from "@/components/nav"
import type { Metadata } from "next"
import { Suspense } from "react"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"
import { EmptyState } from "@/components/empty-state"
import { ReposTable } from "./_components/repo-card-link"

export const metadata: Metadata = { title: "Repositories – Kugelblitz" }

export default function ReposPage() {
  return (
    <Suspense fallback={<LoadingIndicatorView />}>
      <ReposContent />
    </Suspense>
  )
}

async function ReposContent() {
  const session = await getSession()
  if (!session) redirect("/login")

  const repos = await getUserRepositoriesWithStats(session.id)

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={session} />
      <div className="flex-1 overflow-y-auto overflow-x-hidden pt-16 sm:pt-20">
        <div className="w-full space-y-4 px-3.5 py-4 sm:space-y-6 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div>
              <div className="flex items-center gap-2 sm:gap-2.5">
                <h1 className="text-lg font-normal sm:text-xl">Connected Repositories</h1>
                <span className="rounded-full border border-dashed px-2 py-0.5 font-mono text-[10px] text-muted-foreground sm:px-2.5 sm:text-[11px]">
                  {repos.length}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
                Repositories you have linked to your Kugelblitz account.
              </p>
            </div>
            <Link
              href="/repos/connect"
              className="inline-flex w-fit cursor-pointer items-center justify-start gap-1.5 rounded-xl border border-dashed bg-background px-3 py-1.5 text-xs font-normal text-foreground sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                className="sm:size-4"
                aria-hidden
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              Connect repository
            </Link>
          </div>

          {repos.length === 0 ? (
            <EmptyState
              title="No repositories yet"
              description="Connect a GitHub repository to explore its activity."
            />
          ) : (
            <ReposTable repos={repos} />
          )}
        </div>
      </div>
    </div>
  )
}

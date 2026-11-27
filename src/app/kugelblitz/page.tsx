import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { KugelblitzTabs } from "./_components/kugelblitz-tabs"
import {
  getRepoInfo,
  getReviewedCommits,
  getReviews,
  isLocalOnly,
} from "./_lib/kugelblitz.server"

export default function KugelblitzPage() {
  if (!isLocalOnly()) notFound()

  return (
    <div className="mx-5 h-dvh overflow-y-auto scroll-smooth border-x border-black/15 bg-white shadow-2xl dark:border-white/15 dark:bg-background">
      <div className="mx-auto w-full space-y-4 p-4 md:p-10">
        <Suspense fallback={<LoadingIndicatorView />}>
          <KugelblitzData />
        </Suspense>
      </div>
    </div>
  )
}

async function loadKugelblitzData() {
  const [reviews, frontend, backend] = await Promise.all([
    getReviews(),
    getRepoInfo("frontend"),
    getRepoInfo("backend"),
  ])
  const reviewedCommits = await getReviewedCommits(reviews)
  return {
    reviews,
    reviewedCommits,
    repos: { frontend, backend },
  }
}

async function KugelblitzData() {
  await connection()

  let data: Awaited<ReturnType<typeof loadKugelblitzData>>
  try {
    data = await loadKugelblitzData()
  } catch (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load data</AlertTitle>
        <AlertDescription>
          {error instanceof Error ? error.message : "Unknown error"}
        </AlertDescription>
      </Alert>
    )
  }

  return <KugelblitzTabs {...data} />
}

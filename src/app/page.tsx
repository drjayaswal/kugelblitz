import { Suspense } from "react"
import { getSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"

export default function Home() {
  return (
    <Suspense fallback={<LoadingIndicatorView />}>
      <HomeRedirect />
    </Suspense>
  )
}

async function HomeRedirect() {
  const session = await getSession()
  if (!session) return redirect("/login")
  return redirect("/repos")
}

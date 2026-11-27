"use client"

import { useEffect, useState } from "react"

export function AuthError({ error }: { error: string }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false)
      const url = new URL(window.location.href)
      url.searchParams.delete("error")
      window.history.replaceState(window.history.state, "", url)
    }, 7000)
    return () => window.clearTimeout(timer)
  }, [error])

  if (!visible) return null
  return <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
    {error === "invalid_state" ? "Authentication state mismatch. Please try again." : error === "oauth_failed" ? "GitHub authentication failed. Please try again." : "Something went wrong. Please try again."}
  </div>
}

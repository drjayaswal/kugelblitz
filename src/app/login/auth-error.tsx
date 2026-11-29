"use client"

import { useEffect, useState } from "react"

const ERROR_MESSAGES: Record<string, string> = {
  invalid_state: "Authentication state mismatch. Please try again.",
  oauth_failed: "GitHub authentication failed. Please try again.",
  oauth_init_failed: "Could not start GitHub login. Please try again.",
  connect_failed: "Failed to connect GitHub account. Please try again.",
}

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
  const message = ERROR_MESSAGES[error] ?? "Something went wrong. Please try again."
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
      {message}
    </div>
  )
}

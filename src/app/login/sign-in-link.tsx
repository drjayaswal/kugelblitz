"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Spinner } from "@/components/ui/spinner"

export function SignInLink({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(false)
  useEffect(() => {
    const reset = () => setPending(false)
    window.addEventListener("pageshow", reset)
    return () => window.removeEventListener("pageshow", reset)
  }, [])

  return (
    <a href="/auth/login" aria-busy={pending}
      onClick={(event) => {
        if (pending) { event.preventDefault(); return }
        if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) setPending(true)
      }}
      className="flex w-full items-center justify-center gap-3 border-t border-dashed px-6 py-4 text-sm text-foreground transition-colors hover:bg-muted/60 active:bg-muted aria-busy:cursor-wait">
      {pending ? <span aria-hidden="true"><Spinner /></span> : children}
      <span>{pending ? "Connecting to GitHub…" : "Continue with GitHub"}</span>
    </a>
  )
}

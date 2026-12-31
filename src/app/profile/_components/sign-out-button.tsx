"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { clearClientData } from "@/lib/client-data"

export function SignOutButton() {
  const formRef = useRef<HTMLFormElement>(null)
  const queryClient = useQueryClient()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (signingOut) return
    setSigningOut(true)
    try {
      queryClient.clear()
      await clearClientData()
    } finally {
      formRef.current?.submit()
    }
  }

  return (
    <form ref={formRef} action="/auth/logout" method="post" onSubmit={handleSubmit}>
      <button
        type="submit"
        disabled={signingOut}
        className="cursor-pointer rounded-xl border border-dashed px-3 py-1.5 text-xs disabled:opacity-50 sm:px-4 sm:py-2 sm:text-sm"
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </form>
  )
}

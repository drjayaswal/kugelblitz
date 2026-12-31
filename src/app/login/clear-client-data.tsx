"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { clearClientData } from "@/lib/client-data"

/** Reaching the sign-in page means the session ended, so remove its cached data. */
export function ClearClientData() {
  const queryClient = useQueryClient()
  useEffect(() => {
    queryClient.clear()
    void clearClientData()
  }, [queryClient])
  return null
}

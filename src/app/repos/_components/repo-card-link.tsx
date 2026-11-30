"use client"

import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import type { Repository } from "@/lib/repositories"

async function prefetchJson(url: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Prefetch failed: ${url}`)
  return res.json()
}

export function RepoCardLink({ repo }: { repo: Repository }) {
  const queryClient = useQueryClient()

  const prefetchRepo = () => {
    void queryClient.prefetchQuery({
      queryKey: ["repo-details", repo.id],
      queryFn: () => prefetchJson(`/api/repos/${repo.id}/details`),
      staleTime: 60_000,
    })
    void queryClient.prefetchQuery({
      queryKey: ["repo-branches", repo.id],
      queryFn: () => prefetchJson(`/api/repos/${repo.id}/branches`),
      staleTime: 60_000,
    })
    void queryClient.prefetchQuery({
      queryKey: ["records", repo.id],
      queryFn: () => prefetchJson(`/api/repos/${repo.id}/records`),
      staleTime: 30_000,
    })
  }

  return (
    <Link
      href={`/repo/${repo.id}`}
      onMouseEnter={prefetchRepo}
      onFocus={prefetchRepo}
      className="flex items-center gap-4 rounded-3xl border bg-card p-4 transition-colors hover:border-foreground/25 hover:bg-accent/20"
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 shadow-inner">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden
        >
          <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
        </svg>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-normal">{repo.fullName}</p>
        <p className="text-xs text-muted-foreground">
          Connected {new Date(repo.connectedAt).toLocaleDateString()}
        </p>
      </div>
    </Link>
  )
}

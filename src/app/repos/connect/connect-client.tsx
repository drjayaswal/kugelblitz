"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import type { GithubRepo } from "@/lib/github"

interface ConnectReposClientProps {
  repos: GithubRepo[]
}

export function ConnectReposClient({ repos }: ConnectReposClientProps) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const [connecting, setConnecting] = useState<number | null>(null)

  const filtered = query.trim()
    ? repos.filter((r) => r.full_name.toLowerCase().includes(query.toLowerCase()))
    : repos

  async function connect(repo: GithubRepo) {
    setConnecting(repo.id)
    try {
      const res = await fetch("/api/repos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          githubId: repo.id,
          fullName: repo.full_name,
          defaultBranch: repo.default_branch,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error ?? "Failed to connect repository")
      }
      toast.success(`Connected ${repo.full_name}`)
      startTransition(() => router.push("/repos"))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setConnecting(null)
    }
  }

  return (
    <div className="space-y-4">
      <input
        type="search"
        placeholder="Search repositories…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full rounded-xl border bg-card px-4 py-2.5 text-sm outline-none"
      />

      {filtered.length === 0 && (
        <div className="flex min-h-[60vh] items-center justify-center rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">No repositories found.</div>
      )}

      <ul className="space-y-2">
        {filtered.map((repo) => (
          <li
            key={repo.id}
            className="flex items-center gap-4 rounded-xl border bg-card px-4 py-3"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{repo.full_name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {repo.description ?? "No description"}
                {repo.language ? ` · ${repo.language}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {repo.private && (
                <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                  Private
                </span>
              )}
              <button
                type="button"
                onClick={() => connect(repo)}
                disabled={connecting === repo.id || pending}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {connecting === repo.id ? "Connecting…" : "Connect"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

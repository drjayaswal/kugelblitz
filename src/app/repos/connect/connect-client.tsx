"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import {
  Code2Icon,
  GitBranchIcon,
  GitForkIcon,
  LockIcon,
  SearchIcon,
  StarIcon,
} from "lucide-react"
import { toast } from "sonner"
import type { GithubRepo } from "@/lib/github"
import { GithubRepoIcon } from "../_components/repo-card-link"

interface ConnectReposClientProps {
  repos: GithubRepo[]
}

function repoActivityDate(repo: GithubRepo): Date | null {
  const d = new Date(repo.pushed_at ?? repo.updated_at)
  return Number.isNaN(d.getTime()) ? null : d
}

function splitFullName(fullName: string) {
  const slashIdx = fullName.indexOf("/")
  return {
    owner: slashIdx > 0 ? fullName.slice(0, slashIdx) : "",
    name: slashIdx > 0 ? fullName.slice(slashIdx + 1) : fullName,
  }
}

export function ConnectReposClient({ repos }: ConnectReposClientProps) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const [connecting, setConnecting] = useState<number | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? repos.filter(
          (r) =>
            r.full_name.toLowerCase().includes(q) ||
            (r.description ?? "").toLowerCase().includes(q) ||
            (r.language ?? "").toLowerCase().includes(q) ||
            (r.default_branch ?? "").toLowerCase().includes(q),
        )
      : repos
    return [...list].sort(
      (a, b) =>
        (repoActivityDate(b)?.getTime() ?? 0) -
        (repoActivityDate(a)?.getTime() ?? 0),
    )
  }, [repos, query])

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
    <div className="space-y-4 sm:space-y-5">
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground sm:left-3.5 sm:size-4"
        />
        <input
          type="search"
          aria-label="Search repositories"
          placeholder="Search repositories…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-xl border bg-card py-2 pl-9 pr-3 text-xs outline-none transition-colors focus:border-primary/50 sm:py-2.5 sm:pl-10 sm:pr-4 sm:text-sm"
        />
      </div>

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5 text-[11px] text-muted-foreground sm:gap-2 sm:px-1 sm:text-xs">
          <span>
            {query.trim()
              ? `${filtered.length} of ${repos.length} repositories`
              : `${filtered.length} ${filtered.length === 1 ? "repository" : "repositories"}`}
          </span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="flex min-h-[40vh] items-center justify-center rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground sm:min-h-[50vh] sm:p-10 sm:text-sm">
          No repositories found.
        </div>
      ) : (
        <div className="w-full overflow-hidden rounded-2xl border bg-card">
          {/* Small screens: compact stacked list with zero horizontal scroll */}
          <ul className="divide-y divide-dashed sm:hidden">
            {filtered.map((repo) => {
              const { owner, name } = splitFullName(repo.full_name)
              const lastActivity = repoActivityDate(repo)
              const isConnecting = connecting === repo.id

              return (
                <li key={repo.id} className="space-y-2 px-3 py-3">
                  <div className="flex items-start gap-2.5">
                    <GithubRepoIcon />
                    <div className="min-w-0 flex-1">
                      {owner && (
                        <p className="truncate font-mono text-[10px] text-muted-foreground">
                          {owner} /
                        </p>
                      )}
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-normal text-foreground">
                          {name}
                        </p>
                        {repo.private && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            <LockIcon className="size-2.5" aria-hidden />
                            Private
                          </span>
                        )}
                      </div>
                      {repo.description && (
                        <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
                          {repo.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => connect(repo)}
                      disabled={connecting !== null || pending}
                      aria-label={`Connect ${repo.full_name}`}
                      className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-normal text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                    >
                      {isConnecting ? "Connecting…" : "Connect"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pl-9 text-[10px] text-muted-foreground">
                    {repo.default_branch && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-1.5 py-0.5 font-mono">
                        <GitBranchIcon className="size-2.5" aria-hidden />
                        {repo.default_branch}
                      </span>
                    )}
                    {repo.language && (
                      <span className="inline-flex items-center gap-1 px-1 py-0.5">
                        <Code2Icon className="size-2.5" aria-hidden />
                        {repo.language}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-1 py-0.5">
                      <StarIcon className="size-2.5" aria-hidden />
                      {repo.stargazers_count.toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1 px-1 py-0.5">
                      <GitForkIcon className="size-2.5" aria-hidden />
                      {repo.forks_count.toLocaleString()}
                    </span>
                    {lastActivity && (
                      <span className="ml-auto" suppressHydrationWarning>
                        {format(lastActivity, "MMM d, yyyy")}
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Tablet & desktop: full-width table */}
          <div
            role="region"
            aria-label="Available GitHub repositories"
            tabIndex={0}
            className="hidden overflow-x-auto sm:block"
          >
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Available GitHub repositories</caption>
              <thead>
                <tr className="border-b border-dashed text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="px-5 py-3 font-normal">
                    Repository
                  </th>
                  <th scope="col" className="px-4 py-3 font-normal">
                    Branch
                  </th>
                  <th scope="col" className="px-4 py-3 font-normal">
                    Language
                  </th>
                  <th scope="col" className="px-4 py-3 font-normal">
                    Activity
                  </th>
                  <th scope="col" className="px-4 py-3 font-normal">
                    Updated
                  </th>
                  <th scope="col" className="w-28 px-4 py-3 text-right font-normal">
                    <span className="sr-only">Connect</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed">
                {filtered.map((repo) => {
                  const { owner, name } = splitFullName(repo.full_name)
                  const lastActivity = repoActivityDate(repo)
                  const isConnecting = connecting === repo.id

                  return (
                    <tr
                      key={repo.id}
                      className="group transition-colors hover:bg-accent/30"
                    >
                      <th scope="row" className="max-w-xs px-5 py-3.5 font-normal lg:max-w-md">
                        <div className="flex min-w-0 items-center gap-3">
                          <GithubRepoIcon />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-normal text-foreground">
                                {owner && (
                                  <span className="font-mono text-xs text-muted-foreground">
                                    {owner} /{" "}
                                  </span>
                                )}
                                {name}
                              </span>
                              {repo.private && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                                  <LockIcon className="size-2.5" aria-hidden />
                                  Private
                                </span>
                              )}
                            </div>
                            {repo.description && (
                              <p className="truncate text-xs text-muted-foreground">
                                {repo.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </th>

                      <td className="px-4 py-3.5">
                        {repo.default_branch ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                            <GitBranchIcon className="size-3" aria-hidden />
                            {repo.default_branch}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5">
                        {repo.language ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Code2Icon className="size-3.5" aria-hidden />
                            {repo.language}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span
                            className="inline-flex items-center gap-1"
                            aria-label={`${repo.stargazers_count.toLocaleString()} stars`}
                          >
                            <StarIcon className="size-3.5" aria-hidden />
                            {repo.stargazers_count.toLocaleString()}
                          </span>
                          <span
                            className="inline-flex items-center gap-1"
                            aria-label={`${repo.forks_count.toLocaleString()} forks`}
                          >
                            <GitForkIcon className="size-3.5" aria-hidden />
                            {repo.forks_count.toLocaleString()}
                          </span>
                        </div>
                      </td>

                      <td
                        className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground"
                        suppressHydrationWarning
                      >
                        {lastActivity ? format(lastActivity, "MMM d, yyyy") : "—"}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => connect(repo)}
                          disabled={connecting !== null || pending}
                          aria-label={`Connect ${repo.full_name}`}
                          className="shrink-0 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-normal text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                        >
                          {isConnecting ? "Connecting…" : "Connect"}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

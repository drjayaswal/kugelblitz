"use client"

import Image from "next/image"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { useQueryState } from "nuqs"
import { toast } from "sonner"
import type { Repository } from "@/lib/repositories"
import type { AiConfigPublic } from "@/lib/ai-providers"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { dayLabel } from "@/app/kugelblitz/_lib/day-label"
import {
  colorForBranch,
  registerBranchColors,
} from "@/app/kugelblitz/_lib/graph-layout"
import { Collapse } from "@/app/kugelblitz/_components/collapse"
import { Highlight, SearchHighlightProvider } from "@/app/kugelblitz/_components/highlight"
import { NextTabs } from "@/app/kugelblitz/_components/kugelblitz-tabs"
import { CommitAnalysisPanel, ScorePill } from "./commit-analysis-card"
import { RepoFlowTimeline, type MergedCommitEntry } from "./repo-flow-timeline"
import { recordsQueryKey, useOptimisticRecords, useRepoRecords } from "./use-optimistic-records"
import type {
  FindingItem,
  GithubBranch,
  GithubCommitsPage,
  GithubContributor,
  GithubRepoDetails,
  RepoRecordItem,
} from "./types"
import {
  AsteriskIcon,
  CalendarIcon,
  ChevronRightIcon,
  Code2Icon,
  ExternalLinkIcon,
  GitBranchIcon,
  GitForkIcon,
  LockIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
  WorkflowIcon,
  ListIcon,
  ArrowRightLeftIcon,
  ArrowUpDownIcon,
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"

class ApiFetchError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  const body = (await res.json().catch(() => null)) as {
    error?: string
    code?: string
  } | null
  if (!res.ok) {
    throw new ApiFetchError(
      body?.error ?? `Failed to fetch ${url}`,
      res.status,
      body?.code,
    )
  }
  return body as T
}

interface RepoTabsWrapperProps {
  repo: Repository
  initialHasAiKey?: boolean
  footer?: ReactNode
}

export function RepoSkeleton() {
  return (
    <div className="flex-1 overflow-y-auto pt-20">
      <div className="w-full space-y-6 p-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <div className="flex gap-3 pt-1">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-3xl" />
          ))}
        </div>
      </div>
    </div>
  )
}

export function RepoTabsWrapper({
  repo,
  initialHasAiKey = false,
  footer,
}: RepoTabsWrapperProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const searchInputRef = useRef<HTMLInputElement>(null)

  const [viewMode, setViewMode] = useQueryState("view", { defaultValue: "flow" })
  const [flowDir, setFlowDir] = useQueryState("dir", { defaultValue: "vertical" })
  const [searchQuery, setSearchQuery] = useQueryState("q", { defaultValue: "" })

  const [selectedBranches, setSelectedBranches] = useState<string[] | null>(null)
  const [selectedAuthors, setSelectedAuthors] = useState<string[] | null>(null)
  const [isolateAuthors, setIsolateAuthors] = useState(false)
  const [branchPages, setBranchPages] = useState<Record<string, number>>({})
  const [openSha, setOpenSha] = useState<string | null>(null)
  const [analysingShas, setAnalysingShas] = useState<Set<string>>(() => new Set())

  const aiConfigQuery = useQuery<AiConfigPublic>({
    queryKey: ["profile-ai-config"],
    queryFn: () => fetchJson<AiConfigPublic>("/api/profile/ai"),
    initialData: initialHasAiKey ? { configured: true } : { configured: false },
    staleTime: 60_000,
  })
  const hasAiKey = aiConfigQuery.data?.configured ?? initialHasAiKey

  const recordsQuery = useRepoRecords(repo.id)
  const { failedRecordId, createTodo, updateFinding } = useOptimisticRecords(repo.id)

  const repoQuery = useQuery({
    queryKey: ["repo-details", repo.id],
    queryFn: () => fetchJson<GithubRepoDetails>(`/api/repos/${repo.id}/details`),
  })

  const branchesQuery = useQuery({
    queryKey: ["repo-branches", repo.id],
    queryFn: () => fetchJson<GithubBranch[]>(`/api/repos/${repo.id}/branches`),
  })

  const contributorsQuery = useQuery({
    queryKey: ["repo-contributors", repo.id],
    queryFn: () => fetchJson<GithubContributor[]>(`/api/repos/${repo.id}/contributors`),
  })

  const branches = useMemo(() => branchesQuery.data ?? [], [branchesQuery.data])
  const contributors = useMemo(() => contributorsQuery.data ?? [], [contributorsQuery.data])

  const activeBranches = useMemo(() => {
    if (selectedBranches !== null) {
      const valid = new Set(branches.map((b) => b.name))
      return selectedBranches.filter((name) => valid.has(name))
    }
    if (repo.defaultBranch && branches.some((b) => b.name === repo.defaultBranch)) {
      return [repo.defaultBranch]
    }
    return branches[0] ? [branches[0].name] : []
  }, [selectedBranches, branches, repo.defaultBranch])

  const activeAuthors = useMemo(() => {
    if (selectedAuthors !== null) {
      const valid = new Set(contributors.map((c) => c.login))
      return selectedAuthors.filter((login) => valid.has(login))
    }
    return contributors.map((c) => c.login)
  }, [selectedAuthors, contributors])

  const branchColors = useMemo(() => {
    registerBranchColors(branches.map((b) => b.name))
    const map = new Map<string, string>()
    for (const b of branches) {
      map.set(b.name, colorForBranch(b.name))
    }
    return map
  }, [branches])

  const authorColors = useMemo(() => {
    registerBranchColors(contributors.map((c) => `author:${c.login}`))
    const map = new Map<string, string>()
    for (const c of contributors) {
      map.set(c.login, colorForBranch(`author:${c.login}`))
    }
    return map
  }, [contributors])

  const branchPagePairs = useMemo(() => {
    const pairs: Array<{ branch: string; page: number }> = []
    for (const branch of activeBranches) {
      const count = branchPages[branch] ?? 1
      for (let page = 1; page <= count; page++) {
        pairs.push({ branch, page })
      }
    }
    return pairs
  }, [activeBranches, branchPages])

  const commitQueries = useQueries({
    queries: branchPagePairs.map(({ branch, page }) => ({
      queryKey: ["repo-commits", repo.id, branch, page],
      queryFn: () =>
        fetchJson<GithubCommitsPage>(
          `/api/repos/${repo.id}/commits?branch=${encodeURIComponent(branch)}&page=${page}&per_page=100`,
        ),
      enabled: !branchesQuery.isLoading,
    })),
  })

  const commitsLoading =
    commitQueries.length > 0 && commitQueries.every((q) => q.isLoading)
  const commitsFetchingMore =
    !commitsLoading && commitQueries.some((q) => q.isFetching)
  const commitsError = commitQueries.some((q) => q.isError)

  const hasMoreHistory = useMemo(() => {
    const lastPageByBranch = new Map<string, GithubCommitsPage | undefined>()
    branchPagePairs.forEach((pair, idx) => {
      lastPageByBranch.set(pair.branch, commitQueries[idx]?.data)
    })
    for (const branch of activeBranches) {
      if (lastPageByBranch.get(branch)?.hasMore) return true
    }
    return false
  }, [activeBranches, branchPagePairs, commitQueries])

  const loadMoreHistory = () => {
    const nextPages = { ...branchPages }
    const lastPageByBranch = new Map<string, GithubCommitsPage | undefined>()
    branchPagePairs.forEach((pair, idx) => {
      lastPageByBranch.set(pair.branch, commitQueries[idx]?.data)
    })
    for (const branch of activeBranches) {
      if (lastPageByBranch.get(branch)?.hasMore) {
        nextPages[branch] = (nextPages[branch] ?? 1) + 1
      }
    }
    setBranchPages(nextPages)
  }

  const mergedCommits = useMemo<MergedCommitEntry[]>(() => {
    const bySha = new Map<string, MergedCommitEntry>()
    branchPagePairs.forEach(({ branch }, idx) => {
      const list = commitQueries[idx]?.data?.commits ?? []
      for (const commit of list) {
        const existing = bySha.get(commit.sha)
        if (existing) {
          if (!existing.branches.includes(branch)) existing.branches.push(branch)
        } else {
          bySha.set(commit.sha, { commit, branches: [branch] })
        }
      }
    })
    return [...bySha.values()].sort(
      (a, b) =>
        new Date(b.commit.commit.author.date).getTime() -
        new Date(a.commit.commit.author.date).getTime(),
    )
  }, [branchPagePairs, commitQueries])

  const filteredCommits = useMemo(() => {
    const authorSet = new Set(activeAuthors)
    const q = searchQuery.trim().toLowerCase()
    return mergedCommits.filter(({ commit, branches: cBranches }) => {
      if (contributors.length > 0) {
        if (authorSet.size === 0) return false
        const login = commit.author?.login
        if (login && !authorSet.has(login)) return false
      }
      if (!q) return true
      const text = [
        commit.sha,
        commit.commit.message,
        commit.author?.login ?? commit.commit.author.name,
        ...cBranches,
      ]
        .join(" ")
        .toLowerCase()
      return text.includes(q)
    })
  }, [mergedCommits, activeAuthors, contributors.length, searchQuery])

  const commitDays = useMemo(() => {
    const byDay = new Map<string, MergedCommitEntry[]>()
    for (const entry of filteredCommits) {
      const day = dayLabel(entry.commit.commit.author.date)
      byDay.set(day, [...(byDay.get(day) ?? []), entry])
    }
    return [...byDay.entries()].map(([day, items]) => ({ day, commits: items }))
  }, [filteredCommits])

  const reviewsBySha = useMemo(() => {
    const map = new Map<string, RepoRecordItem>()
    for (const rec of recordsQuery.data ?? []) {
      if (rec.kind !== "review") continue
      const sha = rec.sourceKey ?? rec.payload.target?.commit
      if (sha && !map.has(sha)) map.set(sha, rec)
    }
    return map
  }, [recordsQuery.data])

  // Keyboard shortcuts: `/` or `Cmd/Ctrl+K` focuses search, `Escape` closes expanded commit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if (!typing && e.key === "/") {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if (e.key === "Escape" && openSha) {
        setOpenSha(null)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [openSha])

  const showConnectToast = () => {
    toast("Configure an AI API key to analyse commits", {
      description: "Add your OpenAI, Anthropic, Gemini, or custom API key in your profile.",
      action: {
        label: "Connect",
        onClick: () => router.push("/profile"),
      },
    })
  }

  const runAnalyse = async (entry: MergedCommitEntry) => {
    const sha = entry.commit.sha
    setOpenSha(sha)
    setAnalysingShas((prev) => new Set(prev).add(sha))

    const historyPayload = mergedCommits.slice(0, 45).map((item) => ({
      sha: item.commit.sha,
      subject: item.commit.commit.message.split("\n")[0] ?? "",
      author: item.commit.author?.login ?? item.commit.commit.author.name,
      date: item.commit.commit.author.date,
      branches: item.branches,
    }))

    try {
      const res = await fetch(`/api/repos/${repo.id}/commits/${sha}/analyse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branches: entry.branches,
          history: historyPayload,
        }),
      })
      const data = await res.json().catch(() => null)
      if (res.status === 412 || data?.code === "AI_NOT_CONFIGURED") {
        queryClient.setQueryData<AiConfigPublic>(["profile-ai-config"], { configured: false })
        showConnectToast()
        return
      }
      if (res.status === 401 || data?.code === "GITHUB_RECONNECT_REQUIRED") {
        toast.error("GitHub token expired", {
          description: "Reconnect your GitHub account to analyse this commit.",
          action: {
            label: "Reconnect",
            onClick: () => {
              // Full navigation required because /auth/connect redirects to github.com
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.href = "/auth/connect"
            },
          },
        })
        return
      }
      if (!res.ok) {
        throw new Error(data?.error ?? "AI commit analysis failed")
      }
      const saved = data as RepoRecordItem
      queryClient.setQueryData<RepoRecordItem[]>(recordsQueryKey(repo.id), (curr = []) => {
        const filtered = curr.filter(
          (r) => !(r.kind === "review" && (r.sourceKey === sha || r.payload.target?.commit === sha)),
        )
        return [saved, ...filtered]
      })
      const findingCount = saved.payload.findings?.length ?? 0
      if (findingCount > 0) {
        void queryClient.invalidateQueries({ queryKey: recordsQueryKey(repo.id) })
      }
      toast.success(`Analysed ${sha.slice(0, 7)}`, {
        description:
          findingCount > 0
            ? `Score ${saved.payload.score ?? "-"}/100 · ${findingCount} ${findingCount === 1 ? "finding added to Todos" : "findings added to Todos"}`
            : `Score ${saved.payload.score ?? "-"}/100 · 0 findings`,
      })
    } catch (err) {
      toast.error("Could not analyse commit", {
        description: err instanceof Error ? err.message : "Unexpected error",
        action: {
          label: "Retry",
          onClick: () => void runAnalyse(entry),
        },
      })
    } finally {
      setAnalysingShas((prev) => {
        const next = new Set(prev)
        next.delete(sha)
        return next
      })
    }
  }

  const handleAnalyse = async (entry: MergedCommitEntry) => {
    if (!hasAiKey) {
      showConnectToast()
      return
    }
    if (reviewsBySha.has(entry.commit.sha)) {
      toast(`Are you sure?`, {
        description: "This will use your credits",
        action: {
          label: "Re-analyse",
          onClick: () => void runAnalyse(entry),
        },
        cancel: {
          label: "Cancel",
          onClick: () => {},
        },
      })
      return
    }
    await runAnalyse(entry)
  }

  const handleCreateTodoFromFinding = (entry: MergedCommitEntry, finding: FindingItem) => {
    const severityPriority =
      finding.severity === "P0"
        ? "urgent"
        : finding.severity === "P1"
          ? "high"
          : finding.severity === "P2"
            ? "medium"
            : "low"
    const descParts = [
      finding.location ? `Location: ${finding.location}` : "",
      finding.problem ? `Problem: ${finding.problem}` : "",
      finding.fix ? `Suggested fix: ${finding.fix}` : "",
    ].filter(Boolean)

    createTodo.mutate({
      title: finding.title ?? `Resolve finding from ${entry.commit.sha.slice(0, 7)}`,
      description: descParts.join("\n"),
      status: "todo",
      priority: severityPriority,
      tags: ["ai-finding", ...(finding.severity ? [finding.severity.toLowerCase()] : [])],
      linkedCommit: {
        sha: entry.commit.sha,
        subject: entry.commit.commit.message.split("\n")[0],
        branch: entry.branches[0],
      },
    })
    toast.success("Added finding to Todos")
  }

  const toggleBranch = (name: string) => {
    const current = activeBranches
    if (current.includes(name)) {
      setSelectedBranches(current.filter((b) => b !== name))
    } else {
      setSelectedBranches([...current, name])
    }
  }

  const toggleAuthor = (login: string) => {
    const current = activeAuthors
    if (current.includes(login)) {
      setSelectedAuthors(current.filter((a) => a !== login))
    } else {
      setSelectedAuthors([...current, login])
    }
  }

  const isInitialLoading = repoQuery.isLoading || branchesQuery.isLoading

  if (isInitialLoading) {
    return <RepoSkeleton />
  }

  if (repoQuery.isError || branchesQuery.isError) {
    const primaryError = repoQuery.error ?? branchesQuery.error
    const isReconnect =
      primaryError instanceof ApiFetchError &&
      (primaryError.code === "GITHUB_RECONNECT_REQUIRED" || primaryError.status === 401)
    const errorMessage =
      primaryError instanceof Error
        ? primaryError.message
        : "Could not load all GitHub data. Check repository access and try again."

    return (
      <div className="flex-1 overflow-y-auto pt-20">
        <div
          role="alert"
          className="mx-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-sm"
        >
          <div className="space-y-1">
            <p className="font-normal text-foreground">
              {isReconnect
                ? "GitHub repository access expired or was revoked."
                : "Could not load all GitHub data."}
            </p>
            <p className="text-xs text-muted-foreground">{errorMessage}</p>
          </div>
          <div className="flex items-center gap-2">
            {isReconnect && (
              <a
                href="/auth/connect"
                className="inline-flex h-8 items-center rounded-md bg-blue-600 px-3 text-xs font-normal text-white transition-colors hover:bg-blue-700"
              >
                Reconnect GitHub
              </a>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void repoQuery.refetch()
                void branchesQuery.refetch()
                void contributorsQuery.refetch()
              }}
            >
              Retry
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const details = repoQuery.data
  const normalizedView = viewMode === "timeline" ? "timeline" : "flow"
  const normalizedDir = flowDir === "horizontal" ? "horizontal" : "vertical"

  // Order active branches first for instant visual clarity
  const orderedBranches = [...branches].sort(
    (a, b) =>
      Number(activeBranches.includes(b.name)) - Number(activeBranches.includes(a.name)),
  )

  return (
    <div className="flex-1 overflow-y-auto pt-16 sm:pt-20">
      <div className="w-full space-y-4 p-3.5 sm:space-y-6 sm:p-6">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-normal sm:text-2xl">{repo.fullName}</h1>
            {details?.description && (
              <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">{details.description}</p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground sm:mt-2 sm:gap-3 sm:text-xs">
              {details?.language && (
                <span className="inline-flex items-center gap-1">
                  <Code2Icon className="size-3.5" />
                  {details.language}
                </span>
              )}
              {details && (
                <span className="inline-flex items-center gap-1">
                  <StarIcon className="size-3.5" />
                  {details.stargazers_count.toLocaleString()}
                </span>
              )}
              {details && (
                <span className="inline-flex items-center gap-1">
                  <GitForkIcon className="size-3.5" />
                  {details.forks_count.toLocaleString()}
                </span>
              )}
              {details?.updated_at && (
                <span className="inline-flex items-center gap-1">
                  <CalendarIcon className="size-3.5" />
                  Updated{" "}
                  {formatDistanceToNow(new Date(details.updated_at), {
                    addSuffix: true,
                  })}
                </span>
              )}
              {details?.private && (
                <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5">
                  <LockIcon className="size-3" />
                  Private
                </span>
              )}
            </div>
          </div>
          {details && (
            <a
              href={details.html_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-dashed px-3 py-1.5 text-xs font-normal transition-colors sm:px-4 sm:py-2 sm:text-sm"
            >
              <ExternalLinkIcon className="size-3.5" />
              Open on GitHub
            </a>
          )}
        </div>

        <Section
          title={`Branches (${branches.length})`}
          action={
            branches.length > 1 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setSelectedBranches(branches.slice(0, 24).map((b) => b.name))}
                  className="hover:text-foreground"
                >
                  All
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setSelectedBranches(null)}
                  className="hover:text-foreground"
                >
                  Default
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setSelectedBranches([])}
                  className="hover:text-foreground"
                >
                  None
                </button>
              </div>
            )
          }
        >
          {branches.length === 0 ? (
            <p className="text-sm text-muted-foreground">No branches found.</p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {orderedBranches.slice(0, 24).map((branch) => {
                  const on = activeBranches.includes(branch.name)
                  const color = branchColors.get(branch.name) ?? colorForBranch(branch.name)
                  return (
                    <DashedToggle
                      key={branch.name}
                      on={on}
                      color={color}
                      title={on ? `Hide ${branch.name}` : `Show ${branch.name}`}
                      onClick={() => toggleBranch(branch.name)}
                      leading={
                        <GitBranchIcon
                          className="size-3 shrink-0"
                          style={on ? { color } : undefined}
                        />
                      }
                      label={<span className="font-mono">{branch.name}</span>}
                      badge={
                        <>
                          {branch.name === repo.defaultBranch && (
                            <AsteriskIcon className="size-4 stroke-green-600" />
                          )}
                          {branch.protected && (
                            <LockIcon className="size-4 stroke-amber-600" />
                          )}
                        </>
                      }
                    />
                  )
                })}
              </div>
              {branches.length > 24 && (
                <p className="pt-1 text-center text-xs text-muted-foreground">
                  +{branches.length - 24} more branches
                </p>
              )}
            </div>
          )}
        </Section>

        <Section
          title={`Contributors (${contributors.length})`}
          action={
            contributors.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {normalizedView === "flow" && (
                  <button
                    type="button"
                    onClick={() => setIsolateAuthors((v) => !v)}
                    className={cn(
                      "rounded-full border border-dashed px-2.5 py-0.5 text-[11px] transition-colors",
                      isolateAuthors
                        ? "border-primary/60 bg-primary/10 text-foreground"
                        : "hover:text-foreground",
                    )}
                    title="Toggle between highlighting authors in the full branch graph or isolating only their commits"
                  >
                    {isolateAuthors ? "Mode: Isolate authors" : "Mode: Highlight in flow"}
                  </button>
                )}
                {contributors.length > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAuthors(contributors.map((c) => c.login))}
                      className="hover:text-foreground"
                    >
                      All
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedAuthors([])}
                      className="hover:text-foreground"
                    >
                      None
                    </button>
                  </div>
                )}
              </div>
            )
          }
        >
          {contributors.length === 0 ? (
            <p className="text-sm text-muted-foreground">No contributors found.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {contributors.slice(0, 24).map((c) => {
                const on = activeAuthors.includes(c.login)
                const aColor = authorColors.get(c.login) ?? "#16a34a"
                return (
                  <DashedToggle
                    key={c.login}
                    on={on}
                    color={aColor}
                    title={
                      on ? `Hide commits by ${c.login}` : `Show commits by ${c.login}`
                    }
                    onClick={() => toggleAuthor(c.login)}
                    leading={
                      <Image
                        unoptimized
                        src={c.avatar_url}
                        alt={c.login}
                        width={16}
                        height={16}
                        className="size-4 shrink-0 rounded-full"
                      />
                    }
                    label={c.login}
                    badge={
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {c.contributions}
                      </span>
                    }
                  />
                )
              })}
            </div>
          )}
        </Section>

        <Section
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>
                Repository Timeline ({commitsLoading ? "…" : filteredCommits.length}
                {hasMoreHistory ? "+" : ""})
              </span>
              {activeBranches.map((branch) => {
                const color = branchColors.get(branch) ?? colorForBranch(branch)
                return (
                  <span
                    key={branch}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs"
                    style={{ color, background: `${color}1f` }}
                  >
                    <GitBranchIcon className="size-3" />
                    {branch}
                  </span>
                )
              })}
            </span>
          }
          action={
            <div className="inline-flex items-center rounded-xl bg-foreground/5 p-1 shadow-inner">
              <div
                className={cn(
                  "flex items-center overflow-hidden transition-all duration-300 ease-out",
                  normalizedView === "flow"
                    ? "mr-1 max-w-12 opacity-100"
                    : "pointer-events-none mr-0 max-w-0 opacity-0",
                )}
              >
                <button
                  type="button"
                  tabIndex={normalizedView === "flow" ? 0 : -1}
                  aria-label={
                    normalizedDir === "vertical"
                      ? "Switch flow to horizontal"
                      : "Switch flow to vertical"
                  }
                  title={
                    normalizedDir === "vertical"
                      ? "Switch flow to horizontal"
                      : "Switch flow to vertical"
                  }
                  onClick={() =>
                    void setFlowDir(
                      normalizedDir === "vertical" ? "horizontal" : "vertical",
                    )
                  }
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-muted-foreground transition-colors hover:text-foreground sm:size-8"
                >
                  {normalizedDir === "vertical" ? (
                    <ArrowUpDownIcon className="size-3.5" />
                  ) : (
                    <ArrowRightLeftIcon className="size-3.5" />
                  )}
                </button>
              </div>
              <NextTabs
                value={normalizedView}
                onValueChange={(next) => void setViewMode(next)}
                shouldPersist={false}
                delayTabs={false}
                tabsClassNames={{
                  base: "flex-none p-0",
                  tabList: "rounded-xl bg-transparent p-0 shadow-none",
                  cursor: "rounded-[10px]",
                  tab: "h-7 rounded-[10px] px-3 text-xs sm:h-8 sm:px-3.5 sm:text-sm",
                  panel: "hidden",
                }}
                tabs={[
                  {
                    value: "flow",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <WorkflowIcon className="size-3.5" />
                        <span>Flow</span>
                      </span>
                    ),
                    component: null,
                  },
                  {
                    value: "timeline",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <ListIcon className="size-3.5" />
                        <span>Timeline</span>
                      </span>
                    ),
                    component: null,
                  },
                ]}
              />
            </div>
          }
        >
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => void setSearchQuery(e.target.value)}
              placeholder="Search commits by SHA, message, author, or branch…"
              className="w-full rounded-xl border bg-card py-1.5 pl-8 pr-3 text-[11px] outline-none transition-colors focus:border-primary/50 sm:py-2 sm:pl-9 sm:text-xs"
            />
          </div>

          <SearchHighlightProvider query={searchQuery}>
            {activeBranches.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                Select at least one branch above to explore the repository timeline.
              </p>
            ) : commitsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-3xl" />
                ))}
              </div>
            ) : commitsError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
              >
                <span>Could not load commits for the selected branches.</span>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => commitQueries.forEach((q) => void q.refetch())}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <div
                key={`${normalizedView}-${normalizedView === "flow" ? normalizedDir : "list"}`}
                className="duration-300 animate-in fade-in-0 slide-in-from-bottom-1"
              >
                {normalizedView === "flow" ? (
                  <RepoFlowTimeline
                    repoId={repo.id}
                    entries={mergedCommits}
                    branches={branches}
                    activeBranches={activeBranches}
                    activeAuthors={activeAuthors}
                    isolateAuthors={isolateAuthors}
                    authorColors={authorColors}
                    searchQuery={searchQuery}
                    orientation={normalizedDir}
                    defaultBranch={repo.defaultBranch}
                    openSha={openSha}
                    onToggleOpen={setOpenSha}
                    reviewsBySha={reviewsBySha}
                    analysingShas={analysingShas}
                    onAnalyse={(entry) => void handleAnalyse(entry)}
                    onUpdateFinding={(input) => updateFinding.mutate(input)}
                    onCreateTodoFromFinding={handleCreateTodoFromFinding}
                    failedId={failedRecordId}
                  />
                ) : commitDays.length === 0 ? (
                  <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                    {contributors.length > 0 && activeAuthors.length === 0
                      ? "Select at least one contributor to view commits."
                      : "No commits found for the selected filters."}
                  </p>
                ) : (
                  <ol>
                {commitDays.map((day, dayIndex) => (
                  <li
                    key={day.day}
                    className={cn(
                      "relative grid gap-x-4 md:grid-cols-[9rem_1fr]",
                      dayIndex > 0 &&
                        "before:absolute before:inset-x-0 before:-top-3 before:border-t before:border-dashed before:border-border dark:before:border-white/50",
                    )}
                  >
                    <div className="pb-2 md:sticky md:top-20 md:self-start md:pb-0 md:pt-2.5 md:text-right">
                      <h3 className="text-xs font-normal text-black/50 dark:text-white/50">
                        {day.day}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {day.commits.length}{" "}
                        {day.commits.length === 1 ? "commit" : "commits"}
                      </p>
                    </div>
                    <div className="relative pb-6">
                      <ol className="space-y-3">
                        {day.commits.map((entry, commitIndex) => {
                          const { commit, branches: commitBranches } = entry
                          const isFirst = dayIndex === 0 && commitIndex === 0
                          const isLast =
                            dayIndex === commitDays.length - 1 &&
                            commitIndex === day.commits.length - 1
                          const endsDay = commitIndex === day.commits.length - 1
                          const [subject, ...bodyLines] = commit.commit.message.split("\n")
                          const body = bodyLines.join("\n").trim()
                          const primaryBranch =
                            commitBranches[0] ?? activeBranches[0] ?? "main"
                          const dotColor =
                            branchColors.get(primaryBranch) ?? colorForBranch(primaryBranch)
                          const isOpen = openSha === commit.sha
                          const review = reviewsBySha.get(commit.sha)
                          const isAnalysing = analysingShas.has(commit.sha)

                          return (
                            <li
                              key={commit.sha}
                              className="relative pl-6 sm:pl-8"
                              style={{
                                animation: `heat-card-in 320ms ${Math.min(commitIndex, 12) * 20}ms ease-out both`,
                              }}
                            >
                              {!(isFirst && isLast) && (
                                <span
                                  aria-hidden
                                  className={cn(
                                    "absolute left-2 border-l border-dashed border-border dark:border-white/50 sm:left-3",
                                    isLast
                                      ? "top-0 h-5"
                                      : cn(
                                          isFirst ? "top-5" : "top-0",
                                          endsDay ? "-bottom-6" : "-bottom-3",
                                        ),
                                  )}
                                />
                              )}
                              <span
                                aria-hidden
                                className="absolute left-[3.5px] top-4 size-2.5 rounded-full border border-background p-1 dark:border-background sm:left-[6.75px]"
                                style={{ backgroundColor: dotColor }}
                              />
                              <div className="overflow-hidden rounded-2xl border bg-card transition-colors sm:rounded-3xl">
                                <div
                                  onClick={() => setOpenSha(isOpen ? null : commit.sha)}
                                  className="flex cursor-pointer flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:gap-3 sm:px-4 sm:py-3"
                                >
                                  <div className="flex min-w-0 flex-1 items-start gap-2 sm:gap-3">
                                    <ChevronRightIcon
                                      className={cn(
                                        "mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 sm:mt-1 sm:size-4",
                                        isOpen && "rotate-90",
                                      )}
                                    />
                                    {commit.author && (
                                      <Image
                                        unoptimized
                                        src={commit.author.avatar_url}
                                        alt={commit.author.login}
                                        width={28}
                                        height={28}
                                        className="mt-0.5 size-6 shrink-0 rounded-full sm:size-7"
                                      />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-xs font-normal sm:text-sm">
                                        <Highlight text={subject} />
                                      </p>
                                      {body && (
                                        <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground sm:text-xs">
                                          {body}
                                        </p>
                                      )}
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground sm:gap-2 sm:text-xs">
                                        <span>
                                          <Highlight
                                            text={
                                              commit.author?.login ?? commit.commit.author.name
                                            }
                                          />
                                          {" · "}
                                          {formatDistanceToNow(
                                            new Date(commit.commit.author.date),
                                            { addSuffix: true },
                                          )}
                                        </span>
                                        {commitBranches.map((b) => {
                                          const bColor =
                                            branchColors.get(b) ?? colorForBranch(b)
                                          return (
                                            <span
                                              key={b}
                                              className="rounded-full px-1.5 py-px font-mono text-[10px]"
                                              style={{
                                                color: bColor,
                                                background: `${bColor}1f`,
                                              }}
                                            >
                                              <Highlight text={b} />
                                            </span>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 pl-6 sm:gap-2 sm:pl-0">
                                    {review && (
                                      <ScorePill
                                        score={review.payload.score}
                                        verdict={review.payload.verdict}
                                      />
                                    )}
                                    <span className="font-mono text-[11px] text-muted-foreground sm:text-xs">
                                      <Highlight text={commit.sha.slice(0, 7)} />
                                    </span>
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant={review ? "outline" : "secondary"}
                                      loading={isAnalysing}
                                      disabled={isAnalysing}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        void handleAnalyse(entry)
                                      }}
                                    >
                                      <SparklesIcon className="size-3.5 text-transparent fill-blue-600" />
                                      {review ? "Re-analyse" : "Analyse"}
                                    </Button>
                                  </div>
                                </div>
                                <Collapse open={isOpen}>
                                  <div className="px-3 pb-3 sm:px-4 sm:pb-4">
                                    <CommitAnalysisPanel
                                      repoId={repo.id}
                                      sha={commit.sha}
                                      commitSubject={subject}
                                      branch={commitBranches[0]}
                                      review={review}
                                      isAnalysing={isAnalysing}
                                      onAnalyse={() => void handleAnalyse(entry)}
                                      onUpdateFinding={(input) =>
                                        updateFinding.mutate(input)
                                      }
                                      onCreateTodoFromFinding={(finding) =>
                                        handleCreateTodoFromFinding(entry, finding)
                                      }
                                      failedId={failedRecordId}
                                    />
                                  </div>
                                </Collapse>
                              </div>
                            </li>
                          )
                        })}
                      </ol>
                    </div>
                  </li>
                ))}
              </ol>
                )}
              </div>
            )}

            {!commitsLoading && hasMoreHistory && (
              <div className="flex items-center justify-center pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={commitsFetchingMore}
                  disabled={commitsFetchingMore}
                  onClick={loadMoreHistory}
                >
                  Load more commit history
                </Button>
              </div>
            )}
          </SearchHighlightProvider>
        </Section>
      </div>
      {footer}
    </div>
  )
}

function DashedToggle({
  on,
  color,
  title,
  onClick,
  leading,
  label,
  badge,
}: {
  on: boolean
  color: string
  title: string
  onClick: () => void
  leading: ReactNode
  label: ReactNode
  badge?: ReactNode
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 w-full shrink-0 items-center justify-between gap-2 rounded-lg border border-dashed bg-card px-2 text-[11px] font-normal transition-all duration-200 sm:h-9 sm:px-2.5 sm:text-xs",
        on && "border-foreground/30",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {leading}
        <span className={cn("truncate", on ? "text-foreground" : "text-foreground/55")}>
          {label}
        </span>
        {badge}
      </span>
      <span
        className="relative inline-block h-4 w-7 shrink-0 rounded-full transition-colors duration-300 ease-out"
        style={{
          background: on ? color : "hsl(var(--muted-foreground) / 0.35)",
        }}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 size-3 rounded-full bg-white shadow-sm transition-transform duration-300 ease-out",
            on && "translate-x-3",
          )}
        />
      </span>
    </button>
  )
}

function Section({
  title,
  action,
  children,
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="space-y-2 sm:space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-normal sm:text-sm">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  )
}

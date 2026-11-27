"use client"
import Image from "next/image"

import { useQuery } from "@tanstack/react-query"
import type { Repository } from "@/lib/repositories"
import { LoadingIndicatorView } from "@/components/loading-indicator-view"
import { Card } from "@/components/ui/card"
import { GitBranchIcon, GitCommitHorizontalIcon, UsersIcon, CalendarIcon, ExternalLinkIcon } from "lucide-react"
import { formatDistanceToNow } from "date-fns"

interface GithubRepoDetails {
  full_name: string
  description: string | null
  default_branch: string
  html_url: string
  language: string | null
  stargazers_count: number
  forks_count: number
  updated_at: string
  private: boolean
  open_issues_count: number
}

interface GithubBranch {
  name: string
  commit: { sha: string }
  protected: boolean
}

interface GithubCommit {
  sha: string
  commit: {
    message: string
    author: {
      name: string
      date: string
    }
  }
  author: { login: string; avatar_url: string } | null
}

interface GithubContributor {
  login: string
  avatar_url: string
  contributions: number
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to fetch ${url}`)
  return res.json()
}

interface RepoTabsWrapperProps {
  repo: Repository
}

export function RepoTabsWrapper({ repo }: RepoTabsWrapperProps) {

  const repoQuery = useQuery({
    queryKey: ["repo-details", repo.id],
    queryFn: () =>
      fetchJson<GithubRepoDetails>(`/api/repos/${repo.id}/details`),
  })

  const branchesQuery = useQuery({
    queryKey: ["repo-branches", repo.id],
    queryFn: () => fetchJson<GithubBranch[]>(`/api/repos/${repo.id}/branches`),
  })

  const commitsQuery = useQuery({
    queryKey: ["repo-commits", repo.id],
    queryFn: () => fetchJson<GithubCommit[]>(`/api/repos/${repo.id}/commits`),
  })

  const contributorsQuery = useQuery({
    queryKey: ["repo-contributors", repo.id],
    queryFn: () => fetchJson<GithubContributor[]>(`/api/repos/${repo.id}/contributors`),
  })

  const isLoading =
    repoQuery.isLoading ||
    branchesQuery.isLoading ||
    commitsQuery.isLoading ||
    contributorsQuery.isLoading

  if (isLoading) return <LoadingIndicatorView />

  if (repoQuery.isError || branchesQuery.isError || commitsQuery.isError || contributorsQuery.isError) {
    return <div role="alert" className="mx-auto max-w-5xl p-6 text-sm">Could not load all GitHub data. Check repository access and try again.</div>
  }

  const details = repoQuery.data
  const branches = branchesQuery.data ?? []
  const commits = commitsQuery.data ?? []
  const contributors = contributorsQuery.data ?? []

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
                    
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-normal">{repo.fullName}</h1>
          {details?.description && (
            <p className="mt-1 text-sm text-muted-foreground">{details.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {details?.language && <span className="flex items-center gap-1">● {details.language}</span>}
            {details && <span>⭐ {details.stargazers_count.toLocaleString()}</span>}
            {details && <span>🍴 {details.forks_count.toLocaleString()}</span>}
            {details?.private && (
              <span className="rounded-full border px-2 py-0.5">Private</span>
            )}
          </div>
        </div>
        {details && (
          <a
            href={details.html_url}
            target="_blank"
            rel="noreferrer"
            className="flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-normal hover:bg-accent"
          >
            <ExternalLinkIcon className="size-3.5" />
            Open on GitHub
          </a>
        )}
      </div>

                   
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={<GitBranchIcon className="size-4" />}
          label="Branches"
          value={branches.length}
        />
        <StatCard
          icon={<GitCommitHorizontalIcon className="size-4" />}
          label="Recent commits"
          value={commits.length}
        />
        <StatCard
          icon={<UsersIcon className="size-4" />}
          label="Contributors"
          value={contributors.length}
        />
        <StatCard
          icon={<CalendarIcon className="size-4" />}
          label="Last updated"
          value={
            details?.updated_at
              ? formatDistanceToNow(new Date(details.updated_at), { addSuffix: true })
              : "—"
          }
        />
      </div>

                      
      <Section title={`Branches (${branches.length})`}>
        {branches.length === 0 ? (
          <p className="text-sm text-muted-foreground">No branches found.</p>
        ) : (
          <div className="space-y-1">
            {branches.slice(0, 20).map((branch) => (
              <div
                key={branch.name}
                className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-accent/30"
              >
                <GitBranchIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="font-mono text-sm">{branch.name}</span>
                {branch.name === repo.defaultBranch && (
                  <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-xs">default</span>
                )}
                {branch.protected && (
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-600 dark:text-amber-400">
                    protected
                  </span>
                )}
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                  {branch.commit.sha.slice(0, 7)}
                </span>
              </div>
            ))}
            {branches.length > 20 && (
              <p className="pt-1 text-center text-xs text-muted-foreground">
                +{branches.length - 20} more branches
              </p>
            )}
          </div>
        )}
      </Section>

                            
      <Section title="Recent Commits">
        {commits.length === 0 ? (
          <p className="text-sm text-muted-foreground">No commits found.</p>
        ) : (
          <ol className="space-y-2">
            {commits.slice(0, 30).map((commit) => {
              const [subject, ...bodyLines] = commit.commit.message.split("\n")
              const body = bodyLines.join("\n").trim()
              return (
                <li
                  key={commit.sha}
                  className="flex items-start gap-3 rounded-xl border bg-card px-4 py-3"
                >
                  {commit.author && (
                    <Image
                      unoptimized
                      src={commit.author.avatar_url}
                      alt={commit.author.login}
                      width={28}
                      height={28}
                      className="mt-0.5 shrink-0 rounded-full"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-normal">{subject}</p>
                    {body && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{body}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {commit.author?.login ?? commit.commit.author.name}
                      {" · "}
                      {formatDistanceToNow(new Date(commit.commit.author.date), { addSuffix: true })}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {commit.sha.slice(0, 7)}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </Section>

                          
      <Section title={`Contributors (${contributors.length})`}>
        {contributors.length === 0 ? (
          <p className="text-sm text-muted-foreground">No contributors found.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {contributors.slice(0, 20).map((c) => (
              <div key={c.login} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
                <Image
                  unoptimized
                  src={c.avatar_url}
                  alt={c.login}
                  width={32}
                  height={32}
                  className="shrink-0 rounded-full"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-normal">{c.login}</p>
                  <p className="text-xs text-muted-foreground">{c.contributions} commits</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string | number
}) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="text-2xl font-normal">{value}</p>
    </Card>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h2 className="text-sm font-normal">{title}</h2>
      {children}
    </div>
  )
}

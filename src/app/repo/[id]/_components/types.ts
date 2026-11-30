export interface GithubRepoDetails {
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

export interface GithubBranch {
  name: string
  commit: { sha: string }
  protected: boolean
}

export interface GithubCommit {
  sha: string
  commit: {
    message: string
    author: {
      name: string
      date: string
    }
  }
  author: { login: string; avatar_url: string } | null
  parents?: Array<{ sha: string }>
}

export interface GithubCommitsPage {
  commits: GithubCommit[]
  hasMore: boolean
  nextPage: number | null
  cached?: boolean
}

export interface GithubContributor {
  login: string
  avatar_url: string
  contributions: number
}

export interface GithubCommitFile {
  filename: string
  status: string
  additions: number
  deletions: number
  changes: number
  patch?: string
}

export interface GithubCommitDetail extends GithubCommit {
  html_url?: string
  stats?: { total: number; additions: number; deletions: number }
  files?: GithubCommitFile[]
}

export type TodoStatus = "todo" | "in_progress" | "done" | "future"
export type TodoPriority = "low" | "medium" | "high" | "urgent"

export interface LinkedCommitRef {
  sha: string
  subject?: string
  branch?: string
}

export interface FindingItem {
  id?: string
  title?: string
  severity?: "P0" | "P1" | "P2" | "P3" | string
  location?: string
  problem?: string
  impact?: string
  fix?: string
  status?: "open" | "resolved" | string
  future?: boolean
  resolvedAt?: string | null
}

export interface RecordPayload {
  title?: string
  text?: string
  description?: string
  status?: TodoStatus | string
  priority?: TodoPriority
  tags?: string[]
  linkedCommit?: LinkedCommitRef
  createdAt?: string
  updatedAt?: string
  doneAt?: string | null
  generatedAt?: string
  author?: string
  provider?: string
  model?: string
  verdict?: "looks-good" | "review-with-caution" | "request-changes" | string
  score?: number
  quality?: "excellent" | "good" | "fair" | "poor" | string
  before?: string
  after?: string
  effects?: string[]
  branches?: string[]
  stats?: { filesChanged?: number; additions?: number; deletions?: number }
  target?: { kind?: string; title?: string; commit?: string }
  findings?: FindingItem[]
}

export interface RepoRecordItem {
  id: number | string
  kind: "review" | "todo"
  sourceKey?: string | null
  payload: RecordPayload
  createdAt?: string
  updatedAt?: string
  /** Client-only flag while an optimistic mutation is in-flight */
  _optimistic?: boolean
}

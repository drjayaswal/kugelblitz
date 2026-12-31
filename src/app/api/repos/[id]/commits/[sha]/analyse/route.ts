import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { repoRoute } from "@/lib/api"
import { getGithubToken } from "@/lib/github-token"
import { HttpError } from "@/lib/http-error"
import { LIMITS } from "@/lib/rate-limit"
import { readRepoFromGithub } from "@/lib/repo-github"
import { cleanText, readJsonObject } from "@/lib/request-guards"
import { callAiCompletion, getUserAiConfigSecret } from "@/lib/ai-config"
import { db } from "@/lib/db"
import { repositoryRecords } from "@/db/schema"

interface GithubCommitFile {
  filename: string
  status: string
  additions: number
  deletions: number
  changes: number
  patch?: string
}

interface GithubCommitDetail {
  sha: string
  html_url?: string
  commit: {
    message: string
    author: { name: string; email?: string; date: string }
  }
  author: { login: string; avatar_url: string } | null
  parents: Array<{ sha: string }>
  stats?: { total: number; additions: number; deletions: number }
  files?: GithubCommitFile[]
}

interface HistoryEntry {
  sha: string
  subject: string
  author: string
  date: string
  branches?: string[]
}

const SKIP_PATCH_PATTERN =
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|Gemfile\.lock|composer\.lock)$|\.(min\.(js|css)|map|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf|zip)$/i

function truncatePatch(patch: string, maxLines = 320, maxChars = 9000): string {
  const lines = patch.split("\n")
  let slice = lines.slice(0, maxLines).join("\n")
  if (slice.length > maxChars) {
    slice = slice.slice(0, maxChars)
  }
  if (lines.length > maxLines || patch.length > maxChars) {
    return `${slice}\n... [diff truncated for token budget]`
  }
  return slice
}

function buildDiffContext(files: GithubCommitFile[]): string {
  if (files.length === 0) return "No changed files reported."
  const totalBudget = 36_000
  let used = 0
  const chunks: string[] = []

  for (const file of files) {
    const header = `### ${file.filename} (${file.status}, +${file.additions} / -${file.deletions})`
    if (SKIP_PATCH_PATTERN.test(file.filename) || !file.patch) {
      chunks.push(`${header}\n[patch omitted: generated/lock/binary file]`)
      continue
    }
    if (used >= totalBudget) {
      chunks.push(`${header}\n[patch omitted: prompt budget reached]`)
      continue
    }
    const patch = truncatePatch(file.patch, 320, Math.min(9000, totalBudget - used))
    used += patch.length
    chunks.push(`${header}\n\`\`\`diff\n${patch}\n\`\`\``)
  }

  return chunks.join("\n\n")
}

function parseAiJson(raw: string): Record<string, unknown> {
  const trimmed = cleanText(raw).trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : trimmed
  const attempts = [candidate, candidate.slice(candidate.indexOf("{"), candidate.lastIndexOf("}") + 1)]
  for (const text of attempts) {
    try {
      const parsed: unknown = JSON.parse(text, (_key, value) =>
        typeof value === "string" ? cleanText(value).slice(0, 5000) : value,
      )
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>
    } catch {
      // Try the next candidate
    }
  }
  throw new HttpError(502, "AI response was not valid JSON")
}

const SEVERITY_PENALTY: Record<"P0" | "P1" | "P2" | "P3", number> = {
  P0: 35,
  P1: 20,
  P2: 10,
  P3: 4,
}

function normalizeReviewPayload(
  raw: Record<string, unknown>,
  detail: GithubCommitDetail,
  branches: string[],
  provider: string,
  model: string,
) {
  const validSeverity = ["P0", "P1", "P2", "P3"] as const
  const findingsInput = Array.isArray(raw.findings) ? raw.findings : []
  const shortSha = detail.sha.slice(0, 7)

  const findings = findingsInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .slice(0, 15)
    .map((f, index) => {
      const severity =
        typeof f.severity === "string" &&
        (validSeverity as readonly string[]).includes(f.severity)
          ? (f.severity as "P0" | "P1" | "P2" | "P3")
          : "P2"
      return {
        id: typeof f.id === "string" && f.id.trim() ? f.id.trim() : `${shortSha}-f-${index + 1}`,
        severity,
        title: typeof f.title === "string" && f.title.trim() ? f.title.trim() : "Code finding",
        location: typeof f.location === "string" ? f.location.trim() : "",
        problem: typeof f.problem === "string" ? f.problem.trim() : "",
        impact: typeof f.impact === "string" ? f.impact.trim() : "",
        fix: typeof f.fix === "string" ? f.fix.trim() : "",
        status: "open",
        future: false,
      }
    })

  // Deterministic marking scheme computed strictly from evidence-backed findings:
  // Start at 100 and deduct P0: -35, P1: -20, P2: -10, P3: -4 (clamped 0..100).
  const penalty = findings.reduce((sum, f) => sum + SEVERITY_PENALTY[f.severity], 0)
  const score = Math.max(0, Math.min(100, 100 - penalty))

  const hasP0 = findings.some((f) => f.severity === "P0")
  const hasP1 = findings.some((f) => f.severity === "P1")
  const verdict =
    hasP0 || score < 60
      ? "request-changes"
      : hasP1 || score < 85
        ? "review-with-caution"
        : "looks-good"

  const quality =
    score >= 92 ? "excellent" : score >= 75 ? "good" : score >= 55 ? "fair" : "poor"

  const effects = Array.isArray(raw.effects)
    ? raw.effects.filter((e): e is string => typeof e === "string" && e.trim().length > 0).slice(0, 10)
    : []

  const [subject] = detail.commit.message.split("\n")

  return {
    generatedAt: new Date().toISOString(),
    author: detail.author?.login ?? detail.commit.author.name,
    provider,
    model,
    verdict,
    score,
    quality,
    before: typeof raw.before === "string" ? raw.before.trim() : "",
    after: typeof raw.after === "string" ? raw.after.trim() : "",
    effects,
    branches,
    stats: {
      filesChanged: detail.files?.length ?? 0,
      additions: detail.stats?.additions ?? 0,
      deletions: detail.stats?.deletions ?? 0,
    },
    target: {
      kind: "commit",
      commit: detail.sha,
      title: subject,
    },
    findings,
  }
}

const shortText = (value: unknown, max: number) =>
  typeof value === "string" ? cleanText(value).slice(0, max) : ""

const branchNames = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((name) => shortText(name, 255)).filter(Boolean).slice(0, 50) : []

/** Keeps only well-formed history entries sent by the browser. */
function parseHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 50).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return []
    const sha = shortText(entry.sha, 40)
    if (!/^[0-9a-f]{7,40}$/i.test(sha)) return []
    return {
      sha,
      subject: shortText(entry.subject, 300),
      author: shortText(entry.author, 100),
      date: shortText(entry.date, 40),
      branches: branchNames(entry.branches),
    }
  })
}

type Params = { id: string; sha: string }

export const POST = repoRoute<Params>([LIMITS.ai, LIMITS.aiDaily], async ({ request, user, params, repo }) => {
  const { sha } = params
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) throw new HttpError(400, "Invalid commit SHA")
  const body = await readJsonObject(request, 512 * 1024)

  const aiConfig = await getUserAiConfigSecret(user.id)
  if (!aiConfig) {
    throw new HttpError(412, "Configure an AI API key on your profile first", "AI_NOT_CONFIGURED")
  }

  const token = await getGithubToken(user.id)

  // 1. Fetch target commit with full file diffs (falls back anonymously on 401 for public repos)
  const detailRes = await readRepoFromGithub(repo, `/commits/${sha}`, token)
  const detail = (await detailRes.json()) as GithubCommitDetail

  // 2. Gather ancestor/repo commit history lineage (compact 1-liners)
  let history = parseHistory(body.history)
  if (history.length < 10) {
    const list = await readRepoFromGithub(repo, `/commits?sha=${sha}&per_page=40`, token)
      .then((res) => res.json() as Promise<GithubCommitDetail[]>)
      .catch(() => null)
    if (list) {
      history = list.map((c) => ({
        sha: c.sha,
        subject: c.commit.message.split("\n")[0] ?? "",
        author: c.author?.login ?? c.commit.author.name,
        date: c.commit.author.date,
      }))
    }
  }

  // 3. Gather recent saved findings in this repository for continuity
  const priorReviews = await db
    .select({ payload: repositoryRecords.payload })
    .from(repositoryRecords)
    .where(and(eq(repositoryRecords.repositoryId, repo.id), eq(repositoryRecords.kind, "review")))
    .orderBy(desc(repositoryRecords.updatedAt))
    .limit(5)

  const priorSummary = priorReviews
    .map((r) => {
      const p = r.payload as {
        target?: { commit?: string; title?: string }
        verdict?: string
        findings?: Array<{ severity?: string; title?: string; status?: string }>
      }
      const openFindings = (p.findings ?? [])
        .filter((f) => f.status !== "resolved")
        .slice(0, 4)
        .map((f) => `${f.severity ?? "P2"}: ${f.title ?? ""}`)
        .join("; ")
      return `- ${p.target?.commit?.slice(0, 7) ?? "?"} (${p.verdict ?? "review"}): ${p.target?.title ?? ""} ${openFindings ? `[Open: ${openFindings}]` : ""}`
    })
    .join("\n")

  const branches = branchNames(body.branches)

  const historyText =
    history.length > 0
      ? history
          .map(
            (h) =>
              `- ${h.sha.slice(0, 7)} | ${h.date.slice(0, 10)} | ${h.author} | ${h.subject}${h.branches?.length ? ` [${h.branches.join(", ")}]` : ""}`,
          )
          .join("\n")
      : "No surrounding commit history provided."

  const systemPrompt = `You are an unbiased senior principal engineer acting as a devil's advocate reviewing a git commit in repository context.
Your job is to stress-test the commit objectively — try hard to break its assumptions, while staying strictly grounded in evidence from the actual diff and commit history.

Return ONLY valid JSON with this exact shape:
{
  "before": "1-2 sentences describing what existed or how behavior worked before this commit",
  "after": "1-2 sentences describing what changed and how it behaves now",
  "effects": ["concrete architectural, UX, performance, data, or security side-effects"],
  "findings": [
    {
      "severity": "P0" | "P1" | "P2" | "P3",
      "title": "short finding title",
      "location": "path/to/file.ts:line or symbol",
      "problem": "concrete evidence-backed flaw, citing the exact diff line/behavior",
      "impact": "realistic user, security, reliability, or maintenance impact",
      "fix": "specific actionable fix"
    }
  ]
}

Severity rubric (the server computes the score deterministically: start at 100, deduct per finding):
- P0 (-35): Critical defect — exploitable security vulnerability (auth bypass, SSRF, injection, secret leak), data loss/corruption, or guaranteed production outage/crash.
- P1 (-20): Serious defect — real logic bug, broken invariant, missing authorization/ownership check, race condition, or major regression affecting normal users.
- P2 (-10): Moderate defect — unhandled edge case, missing validation/error handling, performance regression, or misleading/contradictory behavior relative to the commit message or history.
- P3 (-4): Minor risk — concrete maintainability hazard, misleading name/comment, dead code introduced, or small hygiene issue with real downstream friction (NOT style taste).

Devil's advocate & anti-bias rules:
- Challenge every claim: compare what the commit message says vs. what the diff actually changes.
- Probe failure modes: null/empty/malformed inputs, concurrency, partial failures, auth boundaries, backwards compatibility, and conflicts with recent commits in the history.
- Do NOT flatter the author, and do NOT invent problems to look thorough.
- Every finding MUST cite concrete evidence from the diff or history. Never flag hypothetical speculation, formatting preferences, or harmless doc/copy edits (like adding a line to a text file or missing EOF newline unless it actually breaks a tool/parser).
- If the commit survives devil's advocate scrutiny with zero evidence-backed defects, return "findings": [] (which awards 100/100).`

  const userPrompt = [
    `Repository: ${repo.fullName} (default branch: ${repo.defaultBranch ?? "main"})`,
    `Target Commit: ${detail.sha}`,
    `Author: ${detail.author?.login ?? detail.commit.author.name}`,
    `Date: ${detail.commit.author.date}`,
    `Branches: ${branches.length ? branches.join(", ") : "unknown"}`,
    `Parents: ${detail.parents.map((p) => p.sha.slice(0, 7)).join(", ") || "root"}`,
    `Stats: ${detail.files?.length ?? 0} files, +${detail.stats?.additions ?? 0} / -${detail.stats?.deletions ?? 0}`,
    "",
    "Commit Message:",
    detail.commit.message,
    "",
    "Surrounding Commit History (newest first):",
    historyText,
    ...(priorSummary ? ["", "Recent Repo Findings Context:", priorSummary] : []),
    "",
    "Target Commit File Diffs:",
    buildDiffContext(detail.files ?? []),
  ].join("\n")

  const rawText = await callAiCompletion({
    provider: aiConfig.provider,
    model: aiConfig.model,
    baseUrl: aiConfig.baseUrl,
    apiKey: aiConfig.apiKey,
    systemPrompt,
    userPrompt,
    maxTokens: 4000,
  })

  const parsed = parseAiJson(rawText)
  const normalized = normalizeReviewPayload(
    parsed,
    detail,
    branches,
    aiConfig.provider,
    aiConfig.model,
  )

  const [saved] = await db
    .insert(repositoryRecords)
    .values({
      repositoryId: repo.id,
      kind: "review",
      sourceKey: detail.sha,
      payload: normalized,
    })
    .onConflictDoUpdate({
      target: [repositoryRecords.repositoryId, repositoryRecords.kind, repositoryRecords.sourceKey],
      set: {
        payload: normalized,
        updatedAt: sql`now()`,
      },
    })
    .returning({
      id: repositoryRecords.id,
      kind: repositoryRecords.kind,
      sourceKey: repositoryRecords.sourceKey,
      payload: repositoryRecords.payload,
    })

  // Automatically add every finding to Todos (deduplicated via unique sourceKey)
  if (normalized.findings.length > 0) {
    const now = new Date().toISOString()
    const [subject] = detail.commit.message.split("\n")
    const severityToPriority = {
      P0: "urgent",
      P1: "high",
      P2: "medium",
      P3: "low",
    } as const

    await db
      .insert(repositoryRecords)
      .values(
        normalized.findings.map((finding) => {
          const descParts = [
            finding.location ? `Location: ${finding.location}` : "",
            finding.problem ? `Problem: ${finding.problem}` : "",
            finding.impact ? `Impact: ${finding.impact}` : "",
            finding.fix ? `Suggested fix: ${finding.fix}` : "",
          ].filter(Boolean)

          return {
            repositoryId: repo.id,
            kind: "todo" as const,
            sourceKey: `finding:${detail.sha}:${finding.id}`,
            payload: {
              title: finding.title,
              text: finding.title,
              description: descParts.join("\n"),
              status: "todo",
              priority: severityToPriority[finding.severity],
              tags: ["ai-finding", finding.severity.toLowerCase()],
              linkedCommit: {
                sha: detail.sha,
                subject: subject?.slice(0, 200),
                branch: branches[0]?.slice(0, 120),
              },
              createdAt: now,
              updatedAt: now,
            },
          }
        }),
      )
      .onConflictDoNothing({
        target: [
          repositoryRecords.repositoryId,
          repositoryRecords.kind,
          repositoryRecords.sourceKey,
        ],
      })
  }

  return NextResponse.json(saved)
})

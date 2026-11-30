import { NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { getSession } from "@/lib/auth"
import { getRepository } from "@/lib/repositories"
import { getGithubToken } from "@/lib/github-token"
import { callAiCompletion, getUserAiConfigSecret } from "@/lib/ai-config"
import { db } from "@/lib/db"
import { repositoryRecords } from "@/db/schema"

type Params = { params: Promise<{ id: string; sha: string }> }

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
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : trimmed
  try {
    return JSON.parse(candidate) as Record<string, unknown>
  } catch {
    const start = candidate.indexOf("{")
    const end = candidate.lastIndexOf("}")
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>
    }
    throw new Error("AI response was not valid JSON")
  }
}

function normalizeReviewPayload(
  raw: Record<string, unknown>,
  detail: GithubCommitDetail,
  branches: string[],
  provider: string,
  model: string,
) {
  const validVerdict = ["looks-good", "review-with-caution", "request-changes"]
  const validQuality = ["excellent", "good", "fair", "poor"]
  const validSeverity = ["P0", "P1", "P2", "P3"]

  const scoreRaw = Number(raw.score)
  const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : 75

  const verdict =
    typeof raw.verdict === "string" && validVerdict.includes(raw.verdict)
      ? raw.verdict
      : score >= 85
        ? "looks-good"
        : score >= 60
          ? "review-with-caution"
          : "request-changes"

  const quality =
    typeof raw.quality === "string" && validQuality.includes(raw.quality)
      ? raw.quality
      : score >= 90
        ? "excellent"
        : score >= 75
          ? "good"
          : score >= 55
            ? "fair"
            : "poor"

  const findingsInput = Array.isArray(raw.findings) ? raw.findings : []
  const shortSha = detail.sha.slice(0, 7)

  const findings = findingsInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .slice(0, 15)
    .map((f, index) => ({
      id: typeof f.id === "string" && f.id.trim() ? f.id.trim() : `${shortSha}-f-${index + 1}`,
      severity:
        typeof f.severity === "string" && validSeverity.includes(f.severity) ? f.severity : "P2",
      title: typeof f.title === "string" && f.title.trim() ? f.title.trim() : "Code finding",
      location: typeof f.location === "string" ? f.location.trim() : "",
      problem: typeof f.problem === "string" ? f.problem.trim() : "",
      impact: typeof f.impact === "string" ? f.impact.trim() : "",
      fix: typeof f.fix === "string" ? f.fix.trim() : "",
      status: "open",
      future: false,
    }))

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

export async function POST(request: Request, { params }: Params) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id, sha } = await params
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) {
    return NextResponse.json({ error: "Invalid commit SHA" }, { status: 400 })
  }

  const repo = await getRepository(session.id, Number(id))
  if (!repo) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const aiConfig = await getUserAiConfigSecret(session.id)
  if (!aiConfig) {
    return NextResponse.json(
      { error: "Configure an AI API key on your profile first", code: "AI_NOT_CONFIGURED" },
      { status: 412 },
    )
  }

  const body = (await request.json().catch(() => null)) as {
    branches?: string[]
    history?: HistoryEntry[]
  } | null

  const token = await getGithubToken(session.id)
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" }
  if (token) headers.Authorization = `Bearer ${token}`

  // 1. Fetch target commit with full file diffs
  const detailRes = await fetch(
    `https://api.github.com/repos/${repo.fullName}/commits/${sha}`,
    { headers },
  )
  if (!detailRes.ok) {
    return NextResponse.json(
      { error: `Could not fetch commit from GitHub (${detailRes.status})` },
      { status: detailRes.status },
    )
  }
  const detail = (await detailRes.json()) as GithubCommitDetail

  // 2. Gather ancestor/repo commit history lineage (compact 1-liners)
  let history: HistoryEntry[] = Array.isArray(body?.history) ? body.history.slice(0, 50) : []
  if (history.length < 10) {
    const histRes = await fetch(
      `https://api.github.com/repos/${repo.fullName}/commits?sha=${sha}&per_page=40`,
      { headers },
    )
    if (histRes.ok) {
      const list = (await histRes.json()) as GithubCommitDetail[]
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

  const branches = Array.isArray(body?.branches) ? body.branches : []

  const historyText =
    history.length > 0
      ? history
          .map(
            (h) =>
              `- ${h.sha.slice(0, 7)} | ${h.date.slice(0, 10)} | ${h.author} | ${h.subject}${h.branches?.length ? ` [${h.branches.join(", ")}]` : ""}`,
          )
          .join("\n")
      : "No surrounding commit history provided."

  const systemPrompt = `You are a senior principal engineer performing a rigorous code review of a git commit inside repository context.
Return ONLY valid JSON with this exact shape:
{
  "verdict": "looks-good" | "review-with-caution" | "request-changes",
  "score": number (0-100),
  "quality": "excellent" | "good" | "fair" | "poor",
  "before": "1-2 sentences describing what existed or how behavior worked before this commit",
  "after": "1-2 sentences describing what changed and how it behaves now",
  "effects": ["concrete architectural, UX, performance, or security side-effects"],
  "findings": [
    {
      "severity": "P0" | "P1" | "P2" | "P3",
      "title": "short finding title",
      "location": "path/to/file.ts:line or symbol",
      "problem": "what is wrong or risky",
      "impact": "user or system impact",
      "fix": "specific actionable fix"
    }
  ]
}
Guidelines:
- Focus on real bugs, security/auth issues, race conditions, error handling gaps, performance regressions, and broken invariants.
- Use commit history lineage to spot whether this commit fixes, extends, or conflicts with recent changes.
- If the commit is clean and low-risk, return findings: [] and a high score (90+). Do not invent nitpicks.`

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

  try {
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

    return NextResponse.json(saved)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI analysis failed" },
      { status: 502 },
    )
  }
}

"use client"

import Image from "next/image"
import { useMemo, useState } from "react"
import { format } from "date-fns"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  colorForBranch,
  layoutGraph,
  type GraphRow,
} from "@/app/kugelblitz/_lib/graph-layout"
import type { BranchInfo, GraphCommit } from "@/app/kugelblitz/_lib/types"
import { Highlight } from "@/app/kugelblitz/_components/highlight"
import { Collapse } from "@/app/kugelblitz/_components/collapse"
import { CommitAnalysisPanel, ScorePill } from "./commit-analysis-card"
import type { FindingItem, GithubBranch, GithubCommit, RepoRecordItem } from "./types"
import { GitBranchIcon, SparklesIcon, XIcon } from "lucide-react"

const ROW_H = 44
const COL_W = 24
const DATE_W = 88

const HCOL_W = 136
const HLANE_H = 112
const HTOP = 38
const HDOT = 14

function edgePath(
  fromRow: number,
  fromCol: number,
  toRow: number,
  toCol: number,
  kind: string,
  horizontal = false,
) {
  const rowSpan = horizontal ? HCOL_W : ROW_H
  const at = (row: number, col: number): [number, number] =>
    horizontal
      ? [row * HCOL_W + HCOL_W / 2, HTOP + col * HLANE_H + HDOT]
      : [col * COL_W + COL_W / 2, row * ROW_H + ROW_H / 2]
  const [x1, y1] = at(fromRow, fromCol)
  const [x2, y2] = at(toRow, toCol)
  const [L1, R1] = horizontal ? [y1, x1] : [x1, y1]
  const [L2, R2] = horizontal ? [y2, x2] : [x2, y2]
  const P = (l: number, r: number) => (horizontal ? `${r},${l}` : `${l},${r}`)
  if (kind === "straight" || kind === "open" || L1 === L2) return `M${P(L1, R1)}L${P(L2, R2)}`
  if (kind === "fork") {
    const bend = R2 - rowSpan
    return `M${P(L1, R1)}L${P(L1, bend)}C${P(L1, bend + rowSpan / 2)} ${P(L2, bend + rowSpan / 2)} ${P(L2, R2)}`
  }
  const bend = R1 + rowSpan
  return `M${P(L1, R1)}C${P(L1, R1 + rowSpan / 2)} ${P(L2, R1 + rowSpan / 2)} ${P(L2, bend)}L${P(L2, R2)}`
}

export interface MergedCommitEntry {
  commit: GithubCommit
  branches: string[]
}

interface RepoFlowTimelineProps {
  repoId: number
  entries: MergedCommitEntry[]
  branches: GithubBranch[]
  activeBranches: string[]
  activeAuthors: string[]
  isolateAuthors: boolean
  authorColors: Map<string, string>
  searchQuery: string
  orientation: "vertical" | "horizontal"
  defaultBranch: string | null
  openSha: string | null
  onToggleOpen: (sha: string | null) => void
  reviewsBySha: Map<string, RepoRecordItem>
  analysingShas: Set<string>
  onAnalyse: (entry: MergedCommitEntry) => void
  onUpdateFinding: (input: {
    id: number | string
    findingId: string
    status: "open" | "resolved" | "future"
  }) => void
  onCreateTodoFromFinding: (entry: MergedCommitEntry, finding: FindingItem) => void
  failedId: string | number | null
}

export function RepoFlowTimeline({
  repoId,
  entries,
  branches,
  activeBranches,
  activeAuthors,
  isolateAuthors,
  authorColors,
  searchQuery,
  orientation,
  defaultBranch,
  openSha,
  onToggleOpen,
  reviewsBySha,
  analysingShas,
  onAnalyse,
  onUpdateFinding,
  onCreateTodoFromFinding,
  failedId,
}: RepoFlowTimelineProps) {
  const [selectedLaneColor, setSelectedLaneColor] = useState<string | null>(null)

  const entryBySha = useMemo(() => {
    const map = new Map<string, MergedCommitEntry>()
    for (const e of entries) map.set(e.commit.sha, e)
    return map
  }, [entries])

  const layout = useMemo(() => {
    const authorSet = new Set(activeAuthors)
    const sourceEntries =
      isolateAuthors && activeAuthors.length > 0
        ? entries.filter(({ commit }) => {
            const login = commit.author?.login ?? commit.commit.author.name
            return authorSet.has(login)
          })
        : entries

    const graphCommits: GraphCommit[] = sourceEntries.map(({ commit }) => ({
      hash: commit.sha,
      parents: (commit.parents ?? []).map((p) => p.sha),
      author: commit.author?.login ?? commit.commit.author.name,
      date: commit.commit.author.date,
      subject: commit.commit.message.split("\n")[0] ?? "(no subject)",
    }))

    const activeSet = new Set(activeBranches)
    const branchInfos: BranchInfo[] = branches
      .filter((b) => activeSet.has(b.name))
      .map((b) => ({
        name: b.name,
        remote: false,
        hash: b.commit.sha,
        date: "",
        subject: "",
        current: b.name === defaultBranch,
      }))

    return layoutGraph(graphCommits, branchInfos)
  }, [entries, branches, activeBranches, activeAuthors, isolateAuthors, defaultBranch])

  const matches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const authorSet = new Set(activeAuthors)
    const filteringAuthors = !isolateAuthors && activeAuthors.length > 0
    if (!q && !filteringAuthors) return null

    const set = new Set<number>()
    layout.rows.forEach((row, i) => {
      const entry = entryBySha.get(row.commit.hash)
      const login = entry?.commit.author?.login ?? row.commit.author
      if (filteringAuthors && !authorSet.has(login)) return
      if (!q) {
        set.add(i)
        return
      }
      const haystack = [
        row.commit.hash,
        row.commit.subject,
        row.commit.author,
        row.lane ?? "",
        ...row.tips.map((t) => t.name),
      ]
        .join(" ")
        .toLowerCase()
      if (haystack.includes(q)) set.add(i)
    })
    return set
  }, [layout.rows, searchQuery, activeAuthors, isolateAuthors, entryBySha])

  const dim = (color: string) => selectedLaneColor !== null && selectedLaneColor !== color
  const delay = (row: number) => Math.min(row, 40) * 14

  if (layout.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
        No commits match the selected branches and author filters.
      </div>
    )
  }

  const openEntry = openSha ? entryBySha.get(openSha) ?? null : null

  if (orientation === "horizontal") {
    const width = Math.max(layout.rows.length * HCOL_W, 400)
    const height = HTOP + layout.columns * HLANE_H + 48
    const shownEdges = layout.edges.filter((edge) => edge.fromRow < layout.rows.length)

    return (
      <div className="space-y-3">
        <div className="overflow-x-auto rounded-2xl border bg-card p-3">
          <div className="relative" style={{ width, height }}>
            <svg width={width} height={height} className="absolute left-0 top-0 overflow-visible" aria-hidden>
              {shownEdges.map((edge, i) => (
                <path
                  key={`${edge.fromRow}-${edge.toRow}-${i}`}
                  d={edgePath(edge.fromRow, edge.fromCol, edge.toRow, edge.toCol, edge.kind, true)}
                  stroke={edge.color}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={edge.kind === "open" ? undefined : 1}
                  strokeDasharray={edge.kind === "open" ? "3 5" : 1}
                  fill="none"
                  className="transition-opacity duration-300"
                  style={{
                    opacity: dim(edge.color) ? 0.14 : edge.kind === "open" ? 0.35 : 0.9,
                    animation:
                      edge.kind === "open"
                        ? undefined
                        : `flow-draw 650ms ${delay(edge.fromRow)}ms ease-out both`,
                  }}
                />
              ))}
              {layout.rows.map((row, i) => {
                const cx = i * HCOL_W + HCOL_W / 2
                const cy = HTOP + row.col * HLANE_H + HDOT
                const faded = (matches && !matches.has(i)) || dim(row.color)
                const isSelected = openSha === row.commit.hash
                return (
                  <g
                    key={row.commit.hash}
                    className="transition-opacity duration-300"
                    style={{
                      opacity: faded ? 0.2 : 1,
                      transformBox: "fill-box",
                      transformOrigin: "center",
                      animation: `heat-in 420ms ${delay(i)}ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                    }}
                  >
                    {(row.tips.length > 0 || isSelected) && (
                      <circle cx={cx} cy={cy} r={isSelected ? 12 : 10} fill={row.color} opacity={0.22} />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={row.tips.length > 0 || isSelected ? 6 : 4.5}
                      fill={row.tips.length > 0 || isSelected ? row.color : "hsl(var(--card))"}
                      stroke={row.color}
                      strokeWidth={2.25}
                    />
                  </g>
                )
              })}
            </svg>

            {layout.rows.map((row: GraphRow, i) => {
              const entry = entryBySha.get(row.commit.hash)
              const date = new Date(row.commit.date)
              const faded = (matches && !matches.has(i)) || dim(row.color)
              const isSelected = openSha === row.commit.hash
              const review = reviewsBySha.get(row.commit.hash)

              return (
                <div
                  key={row.commit.hash}
                  onClick={() => onToggleOpen(isSelected ? null : row.commit.hash)}
                  className={cn(
                    "absolute cursor-pointer space-y-1 rounded-lg px-1.5 py-1 transition-all duration-200",
                    faded && "opacity-25",
                    isSelected && "bg-accent/60 ring-1 ring-primary/40",
                  )}
                  style={{
                    left: i * HCOL_W + 4,
                    top: HTOP + row.col * HLANE_H + HDOT + 10,
                    width: HCOL_W - 8,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="text-muted-foreground">{format(date, "dd MMM")}</span>
                    <span className="font-mono" style={{ color: row.color }}>
                      {row.commit.hash.slice(0, 7)}
                    </span>
                  </div>
                  <p className="truncate text-[11px] font-normal">{row.commit.subject}</p>
                  <div className="flex items-center gap-1">
                    {entry?.commit.author && (
                      <Image
                        unoptimized
                        src={entry.commit.author.avatar_url}
                        alt={entry.commit.author.login}
                        width={14}
                        height={14}
                        className="size-3.5 rounded-full"
                      />
                    )}
                    <span className="truncate text-[10px] text-muted-foreground">
                      {row.commit.author}
                    </span>
                  </div>
                  {row.tips.slice(0, 1).map((tip) => (
                    <span
                      key={tip.name}
                      className="block truncate rounded-full px-1.5 py-px font-mono text-[9px]"
                      style={{
                        color: colorForBranch(tip.name),
                        background: `${colorForBranch(tip.name)}1f`,
                      }}
                    >
                      {tip.name}
                    </span>
                  ))}
                  {review && (
                    <span className="inline-block rounded-full bg-green-600/10 px-1.5 py-px font-mono text-[9px] text-green-600">
                      AI {review.payload.score ?? "✓"}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {openEntry && (
          <div className="rounded-2xl border bg-card p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-accent px-1.5 py-0.5 font-mono text-xs">
                    {openEntry.commit.sha.slice(0, 7)}
                  </code>
                  {openEntry.branches.map((b) => (
                    <span
                      key={b}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]"
                      style={{
                        color: colorForBranch(b),
                        background: `${colorForBranch(b)}1f`,
                      }}
                    >
                      <GitBranchIcon className="size-2.5" />
                      {b}
                    </span>
                  ))}
                  <ScorePill
                    score={reviewsBySha.get(openEntry.commit.sha)?.payload.score}
                    verdict={reviewsBySha.get(openEntry.commit.sha)?.payload.verdict}
                  />
                </div>
                <p className="text-sm font-normal">
                  {openEntry.commit.commit.message.split("\n")[0]}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="default"
                  loading={analysingShas.has(openEntry.commit.sha)}
                  onClick={() => onAnalyse(openEntry)}
                >
                  <SparklesIcon className="size-3.5 text-transparent fill-blue-600" />
                  Analyse
                </Button>
                <button
                  type="button"
                  aria-label="Close commit panel"
                  onClick={() => onToggleOpen(null)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            </div>
            <CommitAnalysisPanel
              repoId={repoId}
              sha={openEntry.commit.sha}
              commitSubject={openEntry.commit.commit.message.split("\n")[0] ?? ""}
              branch={openEntry.branches[0]}
              review={reviewsBySha.get(openEntry.commit.sha)}
              isAnalysing={analysingShas.has(openEntry.commit.sha)}
              onAnalyse={() => onAnalyse(openEntry)}
              onUpdateFinding={onUpdateFinding}
              onCreateTodoFromFinding={(finding) => onCreateTodoFromFinding(openEntry, finding)}
              failedId={failedId}
            />
          </div>
        )}
      </div>
    )
  }

  const graphWidth = layout.columns * COL_W
  const graphHeight = layout.rows.length * ROW_H
  const left = DATE_W + 8

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-2xl border bg-card p-3">
        <div className="relative" style={{ minHeight: graphHeight, minWidth: left + graphWidth + 560 }}>
          <svg
            width={graphWidth}
            height={graphHeight}
            className="pointer-events-none absolute top-0 overflow-visible"
            style={{ left }}
            aria-hidden
          >
            {layout.edges.map((edge, i) => (
              <path
                key={`${edge.fromRow}-${edge.toRow}-${i}`}
                d={edgePath(edge.fromRow, edge.fromCol, edge.toRow, edge.toCol, edge.kind)}
                stroke={edge.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={edge.kind === "open" ? undefined : 1}
                strokeDasharray={edge.kind === "open" ? "3 5" : 1}
                fill="none"
                className="transition-opacity duration-300"
                style={{
                  opacity: dim(edge.color) ? 0.14 : edge.kind === "open" ? 0.35 : 0.9,
                  animation:
                    edge.kind === "open"
                      ? undefined
                      : `flow-draw 650ms ${delay(edge.fromRow)}ms ease-out both`,
                }}
              />
            ))}
            {layout.rows.map((row, i) => {
              const cx = row.col * COL_W + COL_W / 2
              const cy = i * ROW_H + ROW_H / 2
              const faded = (matches && !matches.has(i)) || dim(row.color)
              const isOpen = openSha === row.commit.hash
              return (
                <g
                  key={row.commit.hash}
                  className="transition-opacity duration-300"
                  style={{
                    opacity: faded ? 0.2 : 1,
                    transformBox: "fill-box",
                    transformOrigin: "center",
                    animation: `heat-in 420ms ${delay(i)}ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                  }}
                >
                  {(row.tips.length > 0 || isOpen) && (
                    <circle cx={cx} cy={cy} r={isOpen ? 11 : 9.5} fill={row.color} opacity={0.2} />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={row.tips.length > 0 || isOpen ? 6 : 4.5}
                    fill={row.tips.length > 0 || isOpen ? row.color : "hsl(var(--card))"}
                    stroke={row.color}
                    strokeWidth={2.25}
                  />
                </g>
              )
            })}
          </svg>

          <ol className="relative select-none">
            {layout.rows.map((row, i) => {
              const entry = entryBySha.get(row.commit.hash)
              const date = new Date(row.commit.date)
              const day = format(date, "dd MMM")
              const newDay =
                i === 0 || format(new Date(layout.rows[i - 1].commit.date), "dd MMM") !== day
              const faded = (matches && !matches.has(i)) || dim(row.color)
              const isOpen = openSha === row.commit.hash
              const review = reviewsBySha.get(row.commit.hash)
              const isAnalysing = analysingShas.has(row.commit.hash)
              const authorLogin = entry?.commit.author?.login ?? row.commit.author
              const authorColor = authorColors.get(authorLogin) ?? row.color

              return (
                <li key={row.commit.hash}>
                  <div
                    onClick={() => onToggleOpen(isOpen ? null : row.commit.hash)}
                    onDoubleClick={() =>
                      setSelectedLaneColor((curr) => (curr === row.color ? null : row.color))
                    }
                    className={cn(
                      "flex cursor-pointer items-center border border-transparent whitespace-nowrap rounded-xl pr-2 transition-[opacity,background-color] duration-200",
                      faded && "opacity-25",
                      isOpen && "border-dashed border-border",
                    )}
                    style={{ height: ROW_H }}
                  >
                    <div
                      className="flex shrink-0 flex-col justify-center pr-1 text-right leading-tight"
                      style={{ width: DATE_W }}
                    >
                      {newDay && (
                        <span className="text-xs font-normal text-foreground/75">{day}</span>
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        {format(date, "HH:mm")}
                      </span>
                    </div>

                    <div
                      className="flex min-w-0 flex-1 items-center gap-2"
                      style={{ paddingLeft: graphWidth + 18 }}
                    >
                      <code
                        className="shrink-0 rounded px-1 font-mono text-xs"
                        style={{ color: row.color }}
                      >
                        <Highlight text={row.commit.hash.slice(0, 7)} />
                      </code>

                      {row.tips.map((tip) => (
                        <span
                          key={tip.name}
                          className="shrink-0 rounded-full px-2 py-px font-mono text-[10px]"
                          style={{
                            color: colorForBranch(tip.name),
                            background: `${colorForBranch(tip.name)}1f`,
                          }}
                        >
                          <Highlight text={tip.name} />
                        </span>
                      ))}

                      <span className="min-w-0 flex-1 truncate text-xs font-normal">
                        <Highlight text={row.commit.subject} />
                      </span>

                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground">
                        {entry?.commit.author ? (
                          <Image
                            unoptimized
                            src={entry.commit.author.avatar_url}
                            alt={entry.commit.author.login}
                            width={14}
                            height={14}
                            className="size-3.5 rounded-full"
                          />
                        ) : (
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: authorColor }}
                          />
                        )}
                        <Highlight text={authorLogin} />
                      </span>

                      {review && (
                        <ScorePill
                          score={review.payload.score}
                          verdict={review.payload.verdict}
                        />
                      )}

                      {entry && (
                        <Button
                          type="button"
                          size="xs"
                          variant={review ? "outline" : "default"}
                          loading={isAnalysing}
                          disabled={isAnalysing}
                          onClick={(e) => {
                            e.stopPropagation()
                            onAnalyse(entry)
                          }}
                        >
                          <SparklesIcon className="size-3.5 text-transparent fill-blue-600" />
                          {review ? "Re-analyse" : "Analyse"}
                        </Button>
                      )}
                    </div>
                  </div>

                  <Collapse open={isOpen}>
                    {entry && (
                      <div
                        className="my-2 rounded-2xl border bg-background/80 p-4"
                        style={{ marginLeft: left + graphWidth + 16 }}
                      >
                        <CommitAnalysisPanel
                          repoId={repoId}
                          sha={entry.commit.sha}
                          commitSubject={entry.commit.commit.message.split("\n")[0] ?? ""}
                          branch={entry.branches[0]}
                          review={review}
                          isAnalysing={isAnalysing}
                          onAnalyse={() => onAnalyse(entry)}
                          onUpdateFinding={onUpdateFinding}
                          onCreateTodoFromFinding={(finding) =>
                            onCreateTodoFromFinding(entry, finding)
                          }
                          failedId={failedId}
                        />
                      </div>
                    )}
                  </Collapse>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Tip: Click any commit row to inspect diffs &amp; AI analysis. Double-click a row to isolate
        its branch lane.
      </p>
    </div>
  )
}

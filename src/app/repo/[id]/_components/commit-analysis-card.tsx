"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapse } from "@/app/kugelblitz/_components/collapse";
import type { FindingItem, GithubCommitDetail, RepoRecordItem } from "./types";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  FileDiffIcon,
  ListPlusIcon,
  SparklesIcon,
} from "lucide-react";

const SEVERITY_STYLE: Record<string, string> = {
  P0: "bg-red-600/15 text-red-600 border-red-600/30",
  P1: "bg-red-500/10 text-red-500 border-red-500/30",
  P2: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  P3: "bg-blue-500/10 text-blue-600 border-blue-500/30",
};

const VERDICT_STYLE: Record<string, { label: string; cls: string }> = {
  "looks-good": {
    label: "Looks good",
    cls: "bg-green-600/10 text-green-600 border-green-600/30",
  },
  "review-with-caution": {
    label: "Review with caution",
    cls: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  },
  "request-changes": {
    label: "Request changes",
    cls: "bg-red-600/10 text-red-600 border-red-600/30",
  },
};

export function ScorePill({
  score,
  verdict,
}: {
  score?: number;
  verdict?: string;
}) {
  if (score === undefined && !verdict) return null;
  const v = verdict ? VERDICT_STYLE[verdict] : undefined;
  const scoreColor =
    score === undefined
      ? ""
      : score >= 85
        ? "text-green-600"
        : score >= 60
          ? "text-amber-600"
          : "text-red-600";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-normal",
        v?.cls ?? "border-border bg-accent/40 text-foreground",
      )}
    >
      {score !== undefined && (
        <span className={cn("font-mono", scoreColor)}>{score}/100</span>
      )}
      {v && <span>{v.label}</span>}
    </span>
  );
}

export function CommitAnalysisPanel({
  repoId,
  sha,
  commitSubject,
  branch,
  review,
  isAnalysing,
  onAnalyse,
  onUpdateFinding,
  onCreateTodoFromFinding,
  failedId,
}: {
  repoId: number;
  sha: string;
  commitSubject: string;
  branch?: string;
  review?: RepoRecordItem;
  isAnalysing: boolean;
  onAnalyse: () => void;
  onUpdateFinding: (input: {
    id: number | string;
    findingId: string;
    status: "open" | "resolved" | "future";
  }) => void;
  onCreateTodoFromFinding: (finding: FindingItem) => void;
  failedId: string | number | null;
}) {
  const [showFiles, setShowFiles] = useState(false);
  const [openFile, setOpenFile] = useState<string | null>(null);

  const detailQuery = useQuery<GithubCommitDetail>({
    queryKey: ["repo-commit-detail", repoId, sha],
    enabled: showFiles,
    queryFn: async () => {
      const res = await fetch(`/api/repos/${repoId}/commits/${sha}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Could not load commit diff");
      return data;
    },
  });

  const payload = review?.payload;
  const findings = payload?.findings ?? [];

  return (
    <div className="space-y-3 border-t border-dashed pt-3">
      {isAnalysing ? (
        <div className="space-y-2 rounded-xl border border-dashed bg-accent/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <SparklesIcon className="size-3.5 animate-pulse text-transparent fill-blue-600" />
            <span>Analysing commit diff and repository history…</span>
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : review && payload ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <ScorePill score={payload.score} verdict={payload.verdict} />
              {payload.provider && payload.model && (
                <span className="rounded-md bg-accent/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {payload.provider} · {payload.model}
                </span>
              )}
              {payload.stats && (
                <span className="text-[11px] text-muted-foreground">
                  {payload.stats.filesChanged ?? 0} files ·{" "}
                  <span className="text-green-600">
                    +{payload.stats.additions ?? 0}
                  </span>{" "}
                  <span className="text-red-600">
                    -{payload.stats.deletions ?? 0}
                  </span>
                </span>
              )}
            </div>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={onAnalyse}
              disabled={isAnalysing}
            >
              <SparklesIcon className="size-3.5 text-transparent fill-blue-600" />
              Re-analyse
            </Button>
          </div>

          {(payload.before || payload.after) && (
            <div className="grid gap-2 sm:grid-cols-2">
              {payload.before && (
                <div className="rounded-xl border border-dashed border-amber-600/40 bg-amber-500/5 p-3 text-xs">
                  <p className="pb-1 text-[10px] uppercase tracking-wide text-amber-600">
                    Before
                  </p>
                  <p className="leading-relaxed text-foreground/90">
                    {payload.before}
                  </p>
                </div>
              )}
              {payload.after && (
                <div className="rounded-xl border border-dashed border-blue-600/40 bg-blue-500/5 p-3 text-xs">
                  <p className="pb-1 text-[10px] uppercase tracking-wide text-blue-600">
                    After
                  </p>
                  <p className="leading-relaxed text-foreground/90">
                    {payload.after}
                  </p>
                </div>
              )}
            </div>
          )}

          {payload.effects && payload.effects.length > 0 && (
            <div className="rounded-xl border border-dashed border-purple-600/40 bg-purple-500/5 p-3 text-xs">
              <p className="pb-1 text-[10px] uppercase tracking-wide text-purple-600">
                Effects & Side-Effects
              </p>
              <ul className="list-disc space-y-1 pl-4 text-foreground/90">
                {payload.effects.map((effect, idx) => (
                  <li key={idx}>{effect}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-normal text-muted-foreground">
              Findings ({findings.length})
            </p>
            {findings.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-dashed p-3 text-xs text-green-600">
                <CheckCircle2Icon className="size-4 shrink-0" />
                <span>
                  No blocking issues or regressions detected in this commit.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {findings.map((finding, idx) => {
                  const findingId = finding.id ?? `f-${idx}`;
                  const statusValue = finding.future
                    ? "future"
                    : finding.status === "resolved"
                      ? "resolved"
                      : "open";
                  const isFailed = failedId === findingId;
                  return (
                    <div
                      key={findingId}
                      className={cn(
                        "space-y-1.5 rounded-xl border bg-background/70 p-3 text-xs transition-colors",
                        statusValue === "resolved" && "opacity-65",
                        isFailed && "animate-shake-error border-destructive",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={cn(
                              "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                              SEVERITY_STYLE[finding.severity ?? "P2"] ??
                                SEVERITY_STYLE.P2,
                            )}
                          >
                            {finding.severity ?? "P2"}
                          </span>
                          <span className="font-normal text-foreground">
                            {finding.title ?? "Finding"}
                          </span>
                          {finding.location && (
                            <code className="truncate rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {finding.location}
                            </code>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Add finding to Todos"
                            onClick={() => onCreateTodoFromFinding(finding)}
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          >
                            <ListPlusIcon className="size-3" />
                            Todo
                          </button>
                          {finding.id && (
                            <select
                              aria-label={`Status of ${finding.title ?? "finding"}`}
                              className="rounded-md border bg-background px-2 py-0.5 text-[11px]"
                              value={statusValue}
                              onChange={(e) =>
                                onUpdateFinding({
                                  id: review.id,
                                  findingId: finding.id!,
                                  status: e.target.value as
                                    | "open"
                                    | "resolved"
                                    | "future",
                                })
                              }
                            >
                              <option value="open">Open</option>
                              <option value="resolved">Resolved</option>
                              <option value="future">Future</option>
                            </select>
                          )}
                        </div>
                      </div>
                      {finding.problem && (
                        <p className="text-foreground/90">{finding.problem}</p>
                      )}
                      {finding.impact && (
                        <p className="text-muted-foreground">
                          <span className="text-foreground/80">Impact:</span>{" "}
                          {finding.impact}
                        </p>
                      )}
                      {finding.fix && (
                        <p className="text-muted-foreground">
                          <span className="text-foreground/80">Fix:</span>{" "}
                          {finding.fix}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
          <span>
            Not analysed yet for{" "}
            <code className="font-mono text-foreground">
              {commitSubject.slice(0, 48)}
            </code>
            {branch ? ` on ${branch}` : ""}.
          </span>
          <Button
            type="button"
            size="xs"
            className="bg-transparent border border-dashed"
            onClick={onAnalyse}
          >
            Analyse
          </Button>
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={() => setShowFiles((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronRightIcon
            className={cn(
              "size-3.5 transition-transform duration-200",
              showFiles && "rotate-90",
            )}
          />
          <FileDiffIcon className="size-3.5" />
          <span>
            {showFiles ? "Hide changed files" : "Inspect changed files & patch"}
          </span>
        </button>
        <Collapse open={showFiles}>
          <div className="mt-2 space-y-1.5">
            {detailQuery.isLoading && (
              <div className="space-y-1.5">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            )}
            {detailQuery.isError && (
              <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangleIcon className="size-3.5" />
                  {detailQuery.error instanceof Error
                    ? detailQuery.error.message
                    : "Could not load changed files"}
                </span>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => detailQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            )}
            {detailQuery.data?.files?.map((file) => {
              const isOpen = openFile === file.filename;
              return (
                <div
                  key={file.filename}
                  className="overflow-hidden rounded-lg border bg-background/60"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFile(isOpen ? null : file.filename)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-accent/30"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ChevronRightIcon
                        className={cn(
                          "size-3 shrink-0 transition-transform duration-200",
                          isOpen && "rotate-90",
                        )}
                      />
                      <span className="truncate font-mono">
                        {file.filename}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                      <span className="text-muted-foreground">
                        {file.status}
                      </span>
                      <span className="text-green-600">+{file.additions}</span>
                      <span className="text-red-600">-{file.deletions}</span>
                    </span>
                  </button>
                  <Collapse open={isOpen}>
                    {file.patch ? (
                      <pre className="max-h-72 overflow-auto border-t bg-muted/30 p-2.5 font-mono text-[11px] leading-relaxed">
                        {file.patch}
                      </pre>
                    ) : (
                      <p className="border-t p-2 text-xs text-muted-foreground">
                        Patch unavailable (binary or large file).
                      </p>
                    )}
                  </Collapse>
                </div>
              );
            })}
          </div>
        </Collapse>
      </div>
    </div>
  );
}

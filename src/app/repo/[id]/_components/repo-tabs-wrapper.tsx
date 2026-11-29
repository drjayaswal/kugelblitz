"use client";

import Image from "next/image";
import { useMemo, useState, type ReactNode } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { Repository } from "@/lib/repositories";
import { LoadingIndicatorView } from "@/components/loading-indicator-view";
import { cn } from "@/lib/utils";
import { dayLabel } from "@/app/kugelblitz/_lib/day-label";
import {
  colorForBranch,
  registerBranchColors,
} from "@/app/kugelblitz/_lib/graph-layout";
import {
  GitBranchIcon,
  GitForkIcon,
  StarIcon,
  CalendarIcon,
  ExternalLinkIcon,
  LockIcon,
  Code2Icon,
  AsteriskIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface GithubRepoDetails {
  full_name: string;
  description: string | null;
  default_branch: string;
  html_url: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  updated_at: string;
  private: boolean;
  open_issues_count: number;
}

interface GithubBranch {
  name: string;
  commit: { sha: string };
  protected: boolean;
}

interface GithubCommit {
  sha: string;
  commit: {
    message: string;
    author: {
      name: string;
      date: string;
    };
  };
  author: { login: string; avatar_url: string } | null;
}

interface GithubContributor {
  login: string;
  avatar_url: string;
  contributions: number;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}`);
  return res.json();
}

interface RepoTabsWrapperProps {
  repo: Repository;
  footer?: ReactNode;
}

export function RepoTabsWrapper({ repo, footer }: RepoTabsWrapperProps) {
  const [selectedBranches, setSelectedBranches] = useState<string[] | null>(
    null,
  );
  const [selectedAuthors, setSelectedAuthors] = useState<string[] | null>(null);

  const repoQuery = useQuery({
    queryKey: ["repo-details", repo.id],
    queryFn: () =>
      fetchJson<GithubRepoDetails>(`/api/repos/${repo.id}/details`),
  });

  const branchesQuery = useQuery({
    queryKey: ["repo-branches", repo.id],
    queryFn: () => fetchJson<GithubBranch[]>(`/api/repos/${repo.id}/branches`),
  });

  const contributorsQuery = useQuery({
    queryKey: ["repo-contributors", repo.id],
    queryFn: () =>
      fetchJson<GithubContributor[]>(`/api/repos/${repo.id}/contributors`),
  });

  const branches = useMemo(
    () => branchesQuery.data ?? [],
    [branchesQuery.data],
  );
  const contributors = useMemo(
    () => contributorsQuery.data ?? [],
    [contributorsQuery.data],
  );

  const activeBranches = useMemo(() => {
    if (selectedBranches !== null) {
      const valid = new Set(branches.map((b) => b.name));
      return selectedBranches.filter((name) => valid.has(name));
    }
    if (
      repo.defaultBranch &&
      branches.some((b) => b.name === repo.defaultBranch)
    ) {
      return [repo.defaultBranch];
    }
    return branches[0] ? [branches[0].name] : [];
  }, [selectedBranches, branches, repo.defaultBranch]);

  const activeAuthors = useMemo(() => {
    if (selectedAuthors !== null) {
      const valid = new Set(contributors.map((c) => c.login));
      return selectedAuthors.filter((login) => valid.has(login));
    }
    return contributors.map((c) => c.login);
  }, [selectedAuthors, contributors]);

  const branchColors = useMemo(() => {
    registerBranchColors(branches.map((b) => b.name));
    const map = new Map<string, string>();
    for (const b of branches) {
      map.set(b.name, colorForBranch(b.name));
    }
    return map;
  }, [branches]);

  const authorColors = useMemo(() => {
    registerBranchColors(contributors.map((c) => `author:${c.login}`));
    const map = new Map<string, string>();
    for (const c of contributors) {
      map.set(c.login, colorForBranch(`author:${c.login}`));
    }
    return map;
  }, [contributors]);

  const commitQueries = useQueries({
    queries: activeBranches.map((branch) => ({
      queryKey: ["repo-commits", repo.id, branch],
      queryFn: () =>
        fetchJson<GithubCommit[]>(
          `/api/repos/${repo.id}/commits?branch=${encodeURIComponent(branch)}`,
        ),
      enabled: !branchesQuery.isLoading,
    })),
  });

  const commitsLoading = commitQueries.some((q) => q.isLoading);
  const commitsError = commitQueries.some((q) => q.isError);

  const mergedCommits = useMemo(() => {
    const bySha = new Map<
      string,
      { commit: GithubCommit; branches: string[] }
    >();
    activeBranches.forEach((branch, idx) => {
      const list = commitQueries[idx]?.data ?? [];
      for (const commit of list) {
        const existing = bySha.get(commit.sha);
        if (existing) {
          if (!existing.branches.includes(branch))
            existing.branches.push(branch);
        } else {
          bySha.set(commit.sha, { commit, branches: [branch] });
        }
      }
    });
    return [...bySha.values()].sort(
      (a, b) =>
        new Date(b.commit.commit.author.date).getTime() -
        new Date(a.commit.commit.author.date).getTime(),
    );
  }, [activeBranches, commitQueries]);

  const filteredCommits = useMemo(() => {
    const authorSet = new Set(activeAuthors);
    if (contributors.length === 0) return mergedCommits;
    if (authorSet.size === 0) return [];
    return mergedCommits.filter(({ commit }) => {
      const login = commit.author?.login;
      if (login) return authorSet.has(login);
      return true;
    });
  }, [mergedCommits, activeAuthors, contributors.length]);

  const commitDays = useMemo(() => {
    const byDay = new Map<
      string,
      { commit: GithubCommit; branches: string[] }[]
    >();
    for (const entry of filteredCommits.slice(0, 40)) {
      const day = dayLabel(entry.commit.commit.author.date);
      byDay.set(day, [...(byDay.get(day) ?? []), entry]);
    }
    return [...byDay.entries()].map(([day, items]) => ({
      day,
      commits: items,
    }));
  }, [filteredCommits]);

  const toggleBranch = (name: string) => {
    const current = activeBranches;
    if (current.includes(name)) {
      setSelectedBranches(current.filter((b) => b !== name));
    } else {
      setSelectedBranches([...current, name]);
    }
  };

  const toggleAuthor = (login: string) => {
    const current = activeAuthors;
    if (current.includes(login)) {
      setSelectedAuthors(current.filter((a) => a !== login));
    } else {
      setSelectedAuthors([...current, login]);
    }
  };

  const isInitialLoading =
    repoQuery.isLoading ||
    branchesQuery.isLoading ||
    contributorsQuery.isLoading;

  if (isInitialLoading) {
    return (
      <div className="flex flex-1 overflow-hidden">
        <LoadingIndicatorView className="min-h-0 flex-1" />
      </div>
    );
  }

  if (repoQuery.isError || branchesQuery.isError || contributorsQuery.isError) {
    return (
      <div className="flex-1 overflow-y-auto pt-20">
        <div role="alert" className="mx-auto max-w-5xl p-6 text-sm">
          Could not load all GitHub data. Check repository access and try again.
        </div>
      </div>
    );
  }

  const details = repoQuery.data;

  return (
    <div className="flex-1 overflow-y-auto pt-20">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-normal">{repo.fullName}</h1>
            {details?.description && (
              <p className="mt-1 text-sm text-muted-foreground">
                {details.description}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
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
              className="flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-normal hover:text-blue-600"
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
                  onClick={() =>
                    setSelectedBranches(
                      branches.slice(0, 24).map((b) => b.name),
                    )
                  }
                  className="hover:text-foreground"
                >
                  All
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
                {branches.slice(0, 24).map((branch) => {
                  const on = activeBranches.includes(branch.name);
                  const color =
                    branchColors.get(branch.name) ??
                    colorForBranch(branch.name);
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
                            <AsteriskIcon className="stroke-green-600 size-4" />
                          )}
                          {branch.protected && (
                            <LockIcon className="stroke-amber-600 size-4" />
                          )}
                        </>
                      }
                    />
                  );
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
            contributors.length > 1 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAuthors(contributors.map((c) => c.login))
                  }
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
            )
          }
        >
          {contributors.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No contributors found.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {contributors.slice(0, 24).map((c) => {
                const on = activeAuthors.includes(c.login);
                return (
                  <DashedToggle
                    key={c.login}
                    on={on}
                    color="green"
                    title={
                      on
                        ? `Hide commits by ${c.login}`
                        : `Show commits by ${c.login}`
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
                );
              })}
            </div>
          )}
        </Section>

        <Section
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>
                Commits Timeline (
                {commitsLoading ? "…" : filteredCommits.length})
              </span>
              {activeBranches.map((branch) => {
                const color =
                  branchColors.get(branch) ?? colorForBranch(branch);
                return (
                  <span
                    key={branch}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs"
                    style={{
                      color,
                      background: `${color}1f`,
                    }}
                  >
                    <GitBranchIcon className="size-3" />
                    {branch}
                  </span>
                );
              })}
            </span>
          }
        >
          {activeBranches.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Select at least one branch to view commits.
            </p>
          ) : commitsLoading ? (
            <LoadingIndicatorView className="min-h-32" />
          ) : commitsError ? (
            <div
              role="alert"
              className="rounded-3xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            >
              Could not load commits for the selected branches.
            </div>
          ) : commitDays.length === 0 ? (
            <p className="text-sm text-muted-foreground">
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
                      {day.commits.map(
                        ({ commit, branches: commitBranches }, commitIndex) => {
                          const isFirst = dayIndex === 0 && commitIndex === 0;
                          const isLast =
                            dayIndex === commitDays.length - 1 &&
                            commitIndex === day.commits.length - 1;
                          const endsDay =
                            commitIndex === day.commits.length - 1;
                          const [subject, ...bodyLines] =
                            commit.commit.message.split("\n");
                          const body = bodyLines.join("\n").trim();
                          const primaryBranch =
                            commitBranches[0] ?? activeBranches[0] ?? "main";
                          const dotColor =
                            branchColors.get(primaryBranch) ??
                            colorForBranch(primaryBranch);

                          return (
                            <li key={commit.sha} className="relative pl-8">
                              {!(isFirst && isLast) && (
                                <span
                                  aria-hidden
                                  className={cn(
                                    "absolute left-3 border-l border-dashed border-border dark:border-white/50",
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
                                className="absolute left-[6.75px] top-4 size-2.5 rounded-full border border-background p-1 dark:border-background"
                                style={{ backgroundColor: dotColor }}
                              />
                              <div className="flex items-start gap-3 rounded-3xl border bg-card px-4 pr-6 py-3">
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
                                  <p className="truncate text-sm font-normal">
                                    {subject}
                                  </p>
                                  {body && (
                                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                                      {body}
                                    </p>
                                  )}
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <span>
                                      {commit.author?.login ??
                                        commit.commit.author.name}
                                      {" · "}
                                      {formatDistanceToNow(
                                        new Date(commit.commit.author.date),
                                        {
                                          addSuffix: true,
                                        },
                                      )}
                                    </span>
                                    {activeBranches.length > 1 &&
                                      commitBranches.map((b) => {
                                        const bColor =
                                          branchColors.get(b) ??
                                          colorForBranch(b);
                                        return (
                                          <span
                                            key={b}
                                            className="rounded-full px-1.5 py-px font-mono text-[10px]"
                                            style={{
                                              color: bColor,
                                              background: `${bColor}1f`,
                                            }}
                                          >
                                            {b}
                                          </span>
                                        );
                                      })}
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                                  {commit.sha.slice(0, 7)}
                                </span>
                              </div>
                            </li>
                          );
                        },
                      )}
                    </ol>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
      {footer}
    </div>
  );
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
  on: boolean;
  color: string;
  title: string;
  onClick: () => void;
  leading: ReactNode;
  label: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 w-full shrink-0 items-center justify-between gap-2 rounded-lg border border-dashed bg-card px-2.5 text-xs font-normal",
        on && "border-foreground/30",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {leading}
        <span
          className={cn(
            "truncate",
            on ? "text-foreground" : "text-foreground/55",
          )}
          >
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
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-normal">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

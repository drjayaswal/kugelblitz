"use client";

import Link from "next/link";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CircleDashedIcon,
  GitBranchIcon,
  SparklesIcon,
} from "lucide-react";
import type { RepositoryWithStats } from "@/lib/repositories";

async function prefetchJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Prefetch failed: ${url}`);
  return res.json();
}

export function GithubRepoIcon() {
  return (
    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-foreground/80 sm:size-8">
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        className="sm:size-4"
        aria-hidden
      >
        <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
      </svg>
    </div>
  );
}

export function ReposTable({ repos }: { repos: RepositoryWithStats[] }) {
  const queryClient = useQueryClient();

  const prefetchRepo = (repoId: number) => {
    void queryClient.prefetchQuery({
      queryKey: ["repo-details", repoId],
      queryFn: () => prefetchJson(`/api/repos/${repoId}/details`),
      staleTime: 60_000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["repo-branches", repoId],
      queryFn: () => prefetchJson(`/api/repos/${repoId}/branches`),
      staleTime: 60_000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["records", repoId],
      queryFn: () => prefetchJson(`/api/repos/${repoId}/records`),
      staleTime: 30_000,
    });
  };

  return (
    <div className="w-full overflow-hidden rounded-2xl border bg-card">
      {/* Small screens: compact stacked list with zero horizontal scroll */}
      <ul className="divide-y divide-dashed sm:hidden">
        {repos.map((repo) => {
          const slashIdx = repo.fullName.indexOf("/");
          const owner = slashIdx > 0 ? repo.fullName.slice(0, slashIdx) : "";
          const name =
            slashIdx > 0 ? repo.fullName.slice(slashIdx + 1) : repo.fullName;

          return (
            <li key={repo.id}>
              <Link
                href={`/repo/${repo.id}`}
                onFocus={() => prefetchRepo(repo.id)}
                onClick={() => prefetchRepo(repo.id)}
                className="block space-y-2 px-3 py-3 active:bg-accent/30"
              >
                <div className="flex items-center gap-2.5">
                  <GithubRepoIcon />
                  <div className="min-w-0 flex-1">
                    {owner && (
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {owner} /
                      </p>
                    )}
                    <p className="truncate text-xs font-normal text-foreground">
                      {name}
                    </p>
                  </div>
                  <ArrowUpRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pl-9 text-[10px]">
                  {repo.defaultBranch && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-1.5 py-0.5 font-mono text-muted-foreground">
                      <GitBranchIcon className="size-2.5" />
                      {repo.defaultBranch}
                    </span>
                  )}
                  {repo.reviewCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-blue-600">
                      <SparklesIcon className="size-4 text-transparent fill-blue-600" />
                      {repo.reviewCount}
                    </span>
                  )}
                  {repo.openTodos > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-amber-500">
                      <CircleDashedIcon className="size-4" />
                      {repo.openTodos} open
                    </span>
                  )}
                  {repo.doneTodos > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-green-600">
                      <CheckIcon className="size-4" />
                      {repo.doneTodos} done
                    </span>
                  )}
                  <span className="ml-auto text-muted-foreground" suppressHydrationWarning>
                    {format(new Date(repo.connectedAt), "MMM d, yyyy")}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Tablet & desktop: full-width table */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-dashed text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-5 py-3 font-normal">Repository</th>
              <th className="px-4 py-3 font-normal">Branch</th>
              <th className="px-4 py-3 font-normal">Reviews</th>
              <th className="px-4 py-3 font-normal">Todos</th>
              <th className="px-4 py-3 font-normal">Connected</th>
              <th className="w-12 px-4 py-3 text-right font-normal">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed">
            {repos.map((repo) => {
              const slashIdx = repo.fullName.indexOf("/");
              const owner =
                slashIdx > 0 ? repo.fullName.slice(0, slashIdx) : "";
              const name =
                slashIdx > 0
                  ? repo.fullName.slice(slashIdx + 1)
                  : repo.fullName;

              return (
                <tr
                  key={repo.id}
                  onMouseEnter={() => prefetchRepo(repo.id)}
                  className="group transition-colors hover:bg-accent/30"
                >
                  <td className="px-5 py-3.5">
                    <Link
                      href={`/repo/${repo.id}`}
                      onFocus={() => prefetchRepo(repo.id)}
                      className="flex min-w-0 items-center gap-3 outline-none"
                    >
                      <GithubRepoIcon />
                      <span className="truncate font-normal text-foreground">
                        {owner && (
                          <span className="font-mono text-xs text-muted-foreground">
                            {owner} /{" "}
                          </span>
                        )}
                        {name}
                      </span>
                    </Link>
                  </td>

                  <td className="px-4 py-3.5">
                    {repo.defaultBranch ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        <GitBranchIcon className="size-3" />
                        {repo.defaultBranch}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5">
                    {repo.reviewCount > 0 ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-xs text-blue-600">
                        <SparklesIcon className="size-4 text-transparent fill-blue-600" />
                        {repo.reviewCount}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5">
                    {repo.openTodos === 0 && repo.doneTodos === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {repo.openTodos > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-amber-500">
                            <CircleDashedIcon className="size-4" />
                            {repo.openTodos} open
                          </span>
                        )}
                        {repo.doneTodos > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-green-600">
                            <CheckIcon className="size-4" />
                            {repo.doneTodos} done
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground" suppressHydrationWarning>
                    {format(new Date(repo.connectedAt), "MMM d, yyyy")}
                  </td>

                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/repo/${repo.id}`}
                      aria-label={`Open ${repo.fullName}`}
                      className="inline-flex items-center justify-center rounded-lg p-1.5 text-muted-foreground transition-colors group-hover:text-foreground"
                    >
                      <ArrowUpRightIcon className="size-4 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

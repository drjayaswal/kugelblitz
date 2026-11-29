"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

type Finding = {
  id?: string;
  title?: string;
  severity?: string;
  problem?: string;
  impact?: string;
  fix?: string;
  status?: string;
  future?: boolean;
};
type RecordItem = {
  id: string;
  kind: "review" | "todo";
  payload: {
    text?: string;
    status?: string;
    generatedAt?: string;
    author?: string;
    verdict?: string;
    score?: number;
    before?: string;
    after?: string;
    target?: { kind?: string; title?: string; commit?: string };
    findings?: Finding[];
  };
};
type Evidence = { id: string; folder: string; name: string; size: number };

export function RepositoryRecords({ repoId }: { repoId: number }) {
  const url = `/api/repos/${repoId}/records`;
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [tab, setTab] = useState<"reviews" | "testing" | "todos">("reviews");
  const key = ["records", repoId];
  const records = useQuery<RecordItem[]>({
    queryKey: key,
    queryFn: async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Unable to load repository records");
      return res.json();
    },
  });
  const evidence = useQuery<Evidence[]>({
    queryKey: ["evidence", repoId],
    enabled: tab === "testing",
    queryFn: async () => {
      const res = await fetch(`/api/repos/${repoId}/evidence`);
      if (!res.ok) throw new Error("Unable to load evidence");
      return res.json();
    },
  });
  const change = useMutation({
    mutationFn: async ({ method, body }: { method: string; body: object }) => {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Unable to save changes");
    },
    onSuccess: () => {
      setText("");
      client.invalidateQueries({ queryKey: key });
    },
  });
  const shown = (records.data ?? []).filter((item) =>
    tab === "todos"
      ? item.kind === "todo"
      : item.kind === "review" &&
        (tab === "testing"
          ? item.payload.target?.kind === "test-run"
          : item.payload.target?.kind !== "test-run"),
  );
  return (
    <section className="mx-auto max-w-6xl space-y-4 p-6">
      <h2 className="text-xl font-normal">Repository workspace</h2>
      <div className="flex gap-2">
        {(["reviews", "testing", "todos"] as const).map((name) => (
          <button
            key={name}
            onClick={() => setTab(name)}
            className={`rounded-lg border px-3 py-2 text-sm capitalize ${tab === name ? "bg-accent font-normal" : ""}`}
          >
            {name === "reviews" ? "Reviews & findings" : name}
          </button>
        ))}
      </div>
      {tab === "todos" && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) change.mutate({ method: "POST", body: { text } });
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Add a todo"
          />
          <button
            className="rounded-lg bg-foreground px-4 text-background"
            disabled={change.isPending}
          >
            Add
          </button>
        </form>
      )}
      {records.isError && <p role="alert">Could not load records.</p>}
      {change.isError && <p role="alert">Could not save changes.</p>}
      {records.isLoading && <p>Loading records…</p>}
      {!records.isLoading && !records.isError && shown.length === 0 && (
        <div className="flex min-h-[60vh] items-center justify-center rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No {tab} yet.
        </div>
      )}
      <ul className="space-y-3">
        {shown.map(({ id, kind, payload }) => (
          <li key={id} className="rounded-xl border bg-card p-4">
            {kind === "todo" ? (
              <label className="flex gap-3">
                <input
                  type="checkbox"
                  checked={payload.status === "done"}
                  onChange={(event) =>
                    change.mutate({
                      method: "PATCH",
                      body: {
                        id,
                        status: event.target.checked ? "done" : "todo",
                      },
                    })
                  }
                />
                <span>{payload.text}</span>
              </label>
            ) : (
              <div className="space-y-2">
                <h3 className="font-normal">
                  {payload.target?.title ?? payload.target?.commit ?? "Review"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {[
                    payload.author,
                    payload.generatedAt,
                    payload.verdict,
                    payload.score != null ? `Score ${payload.score}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {payload.before && (
                  <p className="text-sm">
                    <strong>Before:</strong> {payload.before}
                  </p>
                )}
                {payload.after && (
                  <p className="text-sm">
                    <strong>After:</strong> {payload.after}
                  </p>
                )}
                {payload.findings?.map((finding, index) => (
                  <div
                    key={finding.id ?? index}
                    className="space-y-1 rounded-lg border p-2 text-sm"
                  >
                    <strong>
                      {finding.severity} {finding.title}
                    </strong>
                    {finding.problem && <p>{finding.problem}</p>}
                    {finding.impact && <p>Impact: {finding.impact}</p>}
                    {finding.fix && <p>Fix: {finding.fix}</p>}
                    {finding.id && (
                      <select
                        aria-label={`Status of ${finding.title ?? "finding"}`}
                        className="rounded border bg-background p-1"
                        value={
                          finding.future
                            ? "future"
                            : finding.status === "resolved"
                              ? "resolved"
                              : "open"
                        }
                        onChange={(event) =>
                          change.mutate({
                            method: "PATCH",
                            body: {
                              kind: "finding",
                              id,
                              findingId: finding.id,
                              status: event.target.value,
                            },
                          })
                        }
                      >
                        <option value="open">Open</option>
                        <option value="resolved">Resolved</option>
                        <option value="future">Future</option>
                      </select>
                    )}
                  </div>
                ))}
                <details className="text-xs">
                  <summary>Full record</summary>
                  <pre className="overflow-auto whitespace-pre-wrap">
                    {JSON.stringify(payload, null, 2)}
                  </pre>
                </details>
              </div>
            )}
          </li>
        ))}
      </ul>
      {tab === "testing" && (
        <div className="space-y-2">
          <h3 className="font-normal">Test evidence</h3>
          {evidence.isError && <p role="alert">Could not load evidence.</p>}
          {evidence.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No evidence imported.
            </p>
          )}
          <ul className="space-y-1">
            {evidence.data?.map((file) => (
              <li key={file.id}>
                <a
                  className="text-sm underline"
                  href={`/api/repos/${repoId}/evidence?file=${file.id}`}
                >
                  {file.folder}/{file.name}
                </a>{" "}
                <span className="text-xs text-muted-foreground">
                  ({Math.ceil(file.size / 1024)} KB)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type {
  LinkedCommitRef,
  RepoRecordItem,
  TodoPriority,
  TodoStatus,
} from "./types"

export const recordsQueryKey = (repoId: number) => ["records", repoId] as const

export interface CreateTodoInput {
  title: string
  description?: string
  status?: TodoStatus
  priority?: TodoPriority
  tags?: string[]
  linkedCommit?: LinkedCommitRef
}

export interface UpdateTodoInput {
  id: number | string
  title?: string
  description?: string
  status?: TodoStatus
  priority?: TodoPriority
  tags?: string[]
}

export function useRepoRecords(repoId: number) {
  return useQuery<RepoRecordItem[]>({
    queryKey: recordsQueryKey(repoId),
    queryFn: async () => {
      const res = await fetch(`/api/repos/${repoId}/records`)
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Unable to load repository records")
      return data
    },
  })
}

export function useOptimisticRecords(repoId: number) {
  const client = useQueryClient()
  const key = recordsQueryKey(repoId)
  const url = `/api/repos/${repoId}/records`
  const [failedRecordId, setFailedRecordId] = useState<string | number | null>(null)
  const [syncNotice, setSyncNotice] = useState<"idle" | "saving" | "saved">("idle")

  const markFailed = (id: string | number) => {
    setFailedRecordId(id)
    setTimeout(() => setFailedRecordId((curr) => (curr === id ? null : curr)), 600)
  }

  const flashSaved = () => {
    setSyncNotice("saved")
    setTimeout(() => setSyncNotice((curr) => (curr === "saved" ? "idle" : curr)), 1600)
  }

  const createTodo = useMutation({
    mutationFn: async (input: CreateTodoInput) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not save todo")
      return data as RepoRecordItem
    },
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<RepoRecordItem[]>(key) ?? []
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const now = new Date().toISOString()
      const optimisticItem: RepoRecordItem = {
        id: tempId,
        kind: "todo",
        _optimistic: true,
        createdAt: now,
        updatedAt: now,
        payload: {
          title: input.title.trim(),
          text: input.title.trim(),
          description: input.description?.trim() ?? "",
          status: input.status ?? "todo",
          priority: input.priority ?? "medium",
          tags: input.tags ?? [],
          linkedCommit: input.linkedCommit,
          createdAt: now,
          updatedAt: now,
          doneAt: input.status === "done" ? now : null,
        },
      }
      setSyncNotice("saving")
      client.setQueryData<RepoRecordItem[]>(key, [optimisticItem, ...previous])
      return { previous, tempId }
    },
    onSuccess: (saved, _input, ctx) => {
      client.setQueryData<RepoRecordItem[]>(key, (curr = []) =>
        curr.map((item) => (item.id === ctx?.tempId ? saved : item)),
      )
      flashSaved()
    },
    onError: (err, input, ctx) => {
      if (ctx?.previous) {
        client.setQueryData<RepoRecordItem[]>(key, ctx.previous)
      }
      setSyncNotice("idle")
      toast.error("Could not create todo — reverted", {
        description: err instanceof Error ? err.message : "Database save failed",
        action: {
          label: "Retry",
          onClick: () => createTodo.mutate(input),
        },
      })
    },
  })

  const updateTodo = useMutation({
    mutationFn: async (input: UpdateTodoInput) => {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not update todo")
      return data as RepoRecordItem
    },
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<RepoRecordItem[]>(key) ?? []
      const now = new Date().toISOString()
      setSyncNotice("saving")
      client.setQueryData<RepoRecordItem[]>(key, (curr = []) =>
        curr.map((item) => {
          if (item.id !== input.id) return item
          return {
            ...item,
            _optimistic: true,
            updatedAt: now,
            payload: {
              ...item.payload,
              ...(input.title !== undefined
                ? { title: input.title, text: input.title }
                : {}),
              ...(input.description !== undefined
                ? { description: input.description }
                : {}),
              ...(input.status !== undefined
                ? {
                    status: input.status,
                    doneAt: input.status === "done" ? now : null,
                  }
                : {}),
              ...(input.priority !== undefined ? { priority: input.priority } : {}),
              ...(input.tags !== undefined ? { tags: input.tags } : {}),
              updatedAt: now,
            },
          }
        }),
      )
      return { previous }
    },
    onSuccess: (saved) => {
      client.setQueryData<RepoRecordItem[]>(key, (curr = []) =>
        curr.map((item) => (item.id === saved.id ? saved : item)),
      )
      flashSaved()
    },
    onError: (err, input, ctx) => {
      if (ctx?.previous) {
        client.setQueryData<RepoRecordItem[]>(key, ctx.previous)
      }
      setSyncNotice("idle")
      markFailed(input.id)
      toast.error("Could not save change — reverted", {
        description: err instanceof Error ? err.message : "Database update failed",
        action: {
          label: "Retry",
          onClick: () => updateTodo.mutate(input),
        },
      })
    },
  })

  const deleteTodo = useMutation({
    mutationFn: async (item: RepoRecordItem) => {
      const res = await fetch(`${url}?id=${encodeURIComponent(String(item.id))}`, {
        method: "DELETE",
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not delete todo")
      return item
    },
    onMutate: async (item) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<RepoRecordItem[]>(key) ?? []
      setSyncNotice("saving")
      client.setQueryData<RepoRecordItem[]>(key, (curr = []) =>
        curr.filter((entry) => entry.id !== item.id),
      )
      return { previous }
    },
    onSuccess: (deleted) => {
      flashSaved()
      toast("Todo deleted", {
        description: deleted.payload.title ?? deleted.payload.text ?? "",
        action: {
          label: "Undo",
          onClick: () =>
            createTodo.mutate({
              title: deleted.payload.title ?? deleted.payload.text ?? "Restored todo",
              description: deleted.payload.description,
              status: (deleted.payload.status as TodoStatus) ?? "todo",
              priority: deleted.payload.priority ?? "medium",
              tags: deleted.payload.tags ?? [],
              linkedCommit: deleted.payload.linkedCommit,
            }),
        },
      })
    },
    onError: (err, item, ctx) => {
      if (ctx?.previous) {
        client.setQueryData<RepoRecordItem[]>(key, ctx.previous)
      }
      setSyncNotice("idle")
      markFailed(item.id)
      toast.error("Could not delete todo — restored", {
        description: err instanceof Error ? err.message : undefined,
        action: {
          label: "Retry",
          onClick: () => deleteTodo.mutate(item),
        },
      })
    },
  })

  const updateFinding = useMutation({
    mutationFn: async (input: {
      id: number | string
      findingId: string
      status: "open" | "resolved" | "future"
    }) => {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "finding", ...input }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not update finding status")
      return input
    },
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<RepoRecordItem[]>(key) ?? []
      setSyncNotice("saving")
      client.setQueryData<RepoRecordItem[]>(key, (curr = []) =>
        curr.map((record) => {
          if (record.id !== input.id) return record
          return {
            ...record,
            payload: {
              ...record.payload,
              findings: (record.payload.findings ?? []).map((f) =>
                String(f.id) === input.findingId
                  ? {
                      ...f,
                      status: input.status === "resolved" ? "resolved" : "open",
                      future: input.status === "future",
                      resolvedAt:
                        input.status === "resolved" ? new Date().toISOString() : null,
                    }
                  : f,
              ),
            },
          }
        }),
      )
      return { previous }
    },
    onSuccess: () => {
      flashSaved()
    },
    onError: (err, input, ctx) => {
      if (ctx?.previous) {
        client.setQueryData<RepoRecordItem[]>(key, ctx.previous)
      }
      setSyncNotice("idle")
      markFailed(input.findingId)
      toast.error("Could not update finding — reverted", {
        description: err instanceof Error ? err.message : undefined,
        action: {
          label: "Retry",
          onClick: () => updateFinding.mutate(input),
        },
      })
    },
  })

  return {
    failedRecordId,
    syncNotice,
    createTodo,
    updateTodo,
    deleteTodo,
    updateFinding,
  }
}

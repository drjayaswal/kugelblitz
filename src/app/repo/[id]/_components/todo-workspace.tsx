"use client"

import { useEffect, useMemo, useState } from "react"
import { formatDistanceToNow } from "date-fns"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Collapse } from "@/app/kugelblitz/_components/collapse"
import type { CreateTodoInput, UpdateTodoInput } from "./use-optimistic-records"
import type { RepoRecordItem, TodoPriority, TodoStatus } from "./types"
import {
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  GitCommitHorizontalIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

const STATUS_META: Record<
  TodoStatus,
  { label: string; dot: string; badge: string }
> = {
  todo: {
    label: "Todo",
    dot: "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  },
  in_progress: {
    label: "In Progress",
    dot: "bg-purple-500",
    badge: "bg-purple-500/10 text-purple-600 border-purple-500/30",
  },
  done: {
    label: "Done",
    dot: "bg-green-600",
    badge: "bg-green-600/10 text-green-600 border-green-600/30",
  },
  future: {
    label: "Future",
    dot: "bg-blue-600",
    badge: "bg-blue-600/10 text-blue-600 border-blue-600/30",
  },
}

const PRIORITY_META: Record<TodoPriority, { label: string; badge: string }> = {
  urgent: {
    label: "Urgent",
    badge: "bg-red-600/15 text-red-600 border-red-600/30",
  },
  high: {
    label: "High",
    badge: "bg-orange-500/15 text-orange-600 border-orange-500/30",
  },
  medium: {
    label: "Medium",
    badge: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  },
  low: {
    label: "Low",
    badge: "bg-muted text-muted-foreground border-border",
  },
}

const STATUS_OPTIONS: TodoStatus[] = ["todo", "in_progress", "done", "future"]
const PRIORITY_OPTIONS: TodoPriority[] = ["urgent", "high", "medium", "low"]

function normalizeStatus(raw?: string): TodoStatus {
  if (raw === "in_progress" || raw === "done" || raw === "future") return raw
  return "todo"
}

function normalizePriority(raw?: string): TodoPriority {
  if (raw === "urgent" || raw === "high" || raw === "low") return raw
  return "medium"
}

interface TodoCardProps {
  item: RepoRecordItem
  failed: boolean
  onUpdate: (input: UpdateTodoInput) => void
  onDelete: (item: RepoRecordItem) => void
}

function RichTodoCard({ item, failed, onUpdate, onDelete }: TodoCardProps) {
  const status = normalizeStatus(item.payload.status)
  const priority = normalizePriority(item.payload.priority)
  const title = item.payload.title ?? item.payload.text ?? ""
  const description = item.payload.description ?? ""
  const tags = item.payload.tags ?? []
  const done = status === "done"

  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(title)
  const [draftDesc, setDraftDesc] = useState(description)
  const [draftPriority, setDraftPriority] = useState<TodoPriority>(priority)
  const [draftTags, setDraftTags] = useState(tags.join(", "))

  const startEditing = () => {
    setDraftTitle(title)
    setDraftDesc(description)
    setDraftPriority(priority)
    setDraftTags(tags.join(", "))
    setExpanded(true)
    setEditing(true)
  }

  const saveEdit = () => {
    const cleanTitle = draftTitle.trim()
    if (!cleanTitle) return
    const parsedTags = draftTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8)
    setEditing(false)
    onUpdate({
      id: item.id,
      title: cleanTitle,
      description: draftDesc.trim(),
      priority: draftPriority,
      tags: parsedTags,
    })
  }

  const toggleDone = () => {
    onUpdate({
      id: item.id,
      status: done ? "todo" : "done",
    })
  }

  return (
    <li
      className={cn(
        "overflow-hidden rounded-2xl border bg-card transition-all duration-200",
        done && "bg-card/60",
        failed && "animate-shake-error border-destructive",
      )}
    >
      <div className="flex items-start gap-3 px-4 py-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Mark "${title}" as todo` : `Mark "${title}" as done`}
          onClick={toggleDone}
          className={cn(
            "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-all duration-200",
            done
              ? "animate-pop-check border-green-600 bg-green-600 text-white"
              : "border-foreground/25 bg-background hover:border-primary",
          )}
        >
          {done && <CheckIcon className="size-3.5 stroke-[2.5]" />}
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <ChevronRightIcon
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
                  expanded && "rotate-90",
                )}
              />
              <span
                className={cn(
                  "truncate text-sm font-normal transition-colors",
                  done && "text-muted-foreground line-through",
                )}
              >
                {title}
              </span>
            </button>

            {item._optimistic && (
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <Loader2Icon className="size-2.5 animate-spin" />
                Syncing
              </span>
            )}
          </div>

          {!expanded && description && (
            <p className="line-clamp-1 pl-5 text-xs text-muted-foreground">
              {description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pl-5 text-[11px]">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                STATUS_META[status].badge,
              )}
            >
              <span className={cn("size-1.5 rounded-full", STATUS_META[status].dot)} />
              {STATUS_META[status].label}
            </span>

            <span
              className={cn(
                "rounded-full border px-2 py-0.5",
                PRIORITY_META[priority].badge,
              )}
            >
              {PRIORITY_META[priority].label}
            </span>

            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-muted-foreground"
              >
                <TagIcon className="size-2.5" />
                {tag}
              </span>
            ))}

            {item.payload.linkedCommit?.sha && (
              <span
                title={item.payload.linkedCommit.subject ?? item.payload.linkedCommit.sha}
                className="inline-flex items-center gap-1 rounded-full bg-accent/60 px-2 py-0.5 font-mono text-[10px] text-foreground/80"
              >
                <GitCommitHorizontalIcon className="size-3" />
                {item.payload.linkedCommit.sha.slice(0, 7)}
              </span>
            )}

            {item.payload.createdAt && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <ClockIcon className="size-3" />
                {formatDistanceToNow(new Date(item.payload.createdAt), { addSuffix: true })}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <select
            aria-label={`Change status for ${title}`}
            value={status}
            onChange={(e) =>
              onUpdate({
                id: item.id,
                status: e.target.value as TodoStatus,
              })
            }
            className="rounded-lg border bg-background px-2 py-1 text-[11px] text-foreground transition-colors hover:bg-accent/40"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {STATUS_META[opt].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            title="Edit todo"
            aria-label="Edit todo"
            onClick={() => (editing ? setEditing(false) : startEditing())}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <PencilIcon className="size-3.5" />
          </button>

          <button
            type="button"
            title="Delete todo"
            aria-label="Delete todo"
            onClick={() => onDelete(item)}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2Icon className="size-3.5" />
          </button>
        </div>
      </div>

      <Collapse open={expanded}>
        <div className="border-t border-dashed bg-muted/20 px-4 py-3 pl-12 text-xs">
          {editing ? (
            <div className="space-y-2.5">
              <Input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Todo title"
                className="text-xs"
              />
              <Textarea
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveEdit()
                }}
                placeholder="Add implementation notes, acceptance criteria, or context…"
                rows={3}
                className="text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Priority"
                  value={draftPriority}
                  onChange={(e) => setDraftPriority(e.target.value as TodoPriority)}
                  className="rounded-lg border bg-background px-2.5 py-1 text-xs"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      Priority: {PRIORITY_META[p].label}
                    </option>
                  ))}
                </select>
                <Input
                  value={draftTags}
                  onChange={(e) => setDraftTags(e.target.value)}
                  placeholder="Tags (comma-separated, e.g. bug, auth)"
                  className="min-w-44 flex-1 text-xs"
                />
                <div className="ml-auto flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="button" size="xs" onClick={saveEdit}>
                    Save changes
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {description ? (
                <p className="whitespace-pre-wrap leading-relaxed text-foreground/90">
                  {description}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={startEditing}
                  className="text-muted-foreground hover:text-foreground"
                >
                  + Add description or notes…
                </button>
              )}
              {item.payload.doneAt && done && (
                <p className="text-[11px] text-green-600">
                  Completed {formatDistanceToNow(new Date(item.payload.doneAt), { addSuffix: true })}
                </p>
              )}
            </div>
          )}
        </div>
      </Collapse>
    </li>
  )
}

function readTodoDraft(draftKey: string): {
  title: string
  description: string
  priority: TodoPriority
  tagsText: string
  hasExtra: boolean
} {
  if (typeof window === "undefined") {
    return { title: "", description: "", priority: "medium", tagsText: "", hasExtra: false }
  }
  try {
    const raw = localStorage.getItem(draftKey)
    if (!raw) {
      return { title: "", description: "", priority: "medium", tagsText: "", hasExtra: false }
    }
    const parsed = JSON.parse(raw) as {
      title?: string
      description?: string
      priority?: TodoPriority
      tagsText?: string
    }
    return {
      title: parsed.title ?? "",
      description: parsed.description ?? "",
      priority: parsed.priority ?? "medium",
      tagsText: parsed.tagsText ?? "",
      hasExtra: Boolean(parsed.description || parsed.tagsText),
    }
  } catch {
    return { title: "", description: "", priority: "medium", tagsText: "", hasExtra: false }
  }
}

export function TodoWorkspace({
  repoId,
  todos,
  failedRecordId,
  onCreate,
  onUpdate,
  onDelete,
}: {
  repoId: number
  todos: RepoRecordItem[]
  failedRecordId: string | number | null
  onCreate: (input: CreateTodoInput) => void
  onUpdate: (input: UpdateTodoInput) => void
  onDelete: (item: RepoRecordItem) => void
}) {
  const draftKey = `kugelblitz:todo-draft:${repoId}`

  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [priority, setPriority] = useState<TodoPriority>("medium")
  const [status, setStatus] = useState<TodoStatus>("todo")
  const [tagsText, setTagsText] = useState("")
  const [showOptions, setShowOptions] = useState(false)

  const [filterStatus, setFilterStatus] = useState<TodoStatus | "all">("all")
  const [filterPriority, setFilterPriority] = useState<TodoPriority | "all">("all")
  const [search, setSearch] = useState("")

  // Restore draft after hydration so SSR and initial client render always match
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const draft = readTodoDraft(draftKey)
      if (draft.title) setTitle(draft.title)
      if (draft.description) setDescription(draft.description)
      if (draft.priority !== "medium") setPriority(draft.priority)
      if (draft.tagsText) setTagsText(draft.tagsText)
      if (draft.hasExtra) setShowOptions(true)
    })
    return () => cancelAnimationFrame(raf)
  }, [draftKey])

  // Persist composer draft automatically
  useEffect(() => {
    try {
      if (!title.trim() && !description.trim() && !tagsText.trim()) {
        localStorage.removeItem(draftKey)
      } else {
        localStorage.setItem(
          draftKey,
          JSON.stringify({ title, description, priority, tagsText }),
        )
      }
    } catch {
      // ignore
    }
  }, [draftKey, title, description, priority, tagsText])

  const counts = useMemo(() => {
    const map: Record<TodoStatus | "all", number> = {
      all: todos.length,
      todo: 0,
      in_progress: 0,
      done: 0,
      future: 0,
    }
    for (const item of todos) {
      map[normalizeStatus(item.payload.status)]++
    }
    return map
  }, [todos])

  const visibleTodos = useMemo(() => {
    const q = search.trim().toLowerCase()
    return todos.filter((item) => {
      const s = normalizeStatus(item.payload.status)
      const p = normalizePriority(item.payload.priority)
      if (filterStatus !== "all" && s !== filterStatus) return false
      if (filterPriority !== "all" && p !== filterPriority) return false
      if (!q) return true
      const text = [
        item.payload.title ?? item.payload.text ?? "",
        item.payload.description ?? "",
        ...(item.payload.tags ?? []),
        item.payload.linkedCommit?.sha ?? "",
      ]
        .join(" ")
        .toLowerCase()
      return text.includes(q)
    })
  }, [todos, filterStatus, filterPriority, search])

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!title.trim()) return
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8)
    onCreate({
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      tags,
    })
    setTitle("")
    setDescription("")
    setTagsText("")
    setPriority("medium")
    setStatus("todo")
    try {
      localStorage.removeItem(draftKey)
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={submit}
        className="space-y-3 rounded-2xl border bg-card p-3.5 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a todo… (Enter to save instantly)"
            className="min-w-52 flex-1"
          />
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed px-3 text-xs transition-colors",
              showOptions
                ? "border-primary/60 bg-primary/5 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <SlidersHorizontalIcon className="size-3.5" />
            Details
          </button>
          <Button type="submit" size="sm" disabled={!title.trim()}>
            <PlusIcon className="size-3.5" />
            Add todo
          </Button>
        </div>

        <Collapse open={showOptions}>
          <div className="space-y-2.5 border-t border-dashed pt-3">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit()
              }}
              placeholder="Optional description, implementation notes, or acceptance criteria… (⌘/Ctrl+Enter to submit)"
              rows={2}
              className="text-xs"
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {PRIORITY_OPTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                      priority === p
                        ? PRIORITY_META[p].badge
                        : "border-dashed text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {PRIORITY_META[p].label}
                  </button>
                ))}
              </div>
              <select
                aria-label="Initial status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TodoStatus)}
                className="rounded-lg border bg-background px-2.5 py-1 text-xs"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    Status: {STATUS_META[s].label}
                  </option>
                ))}
              </select>
              <Input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags (comma-separated, e.g. bug, ux)"
                className="min-w-44 flex-1 text-xs"
              />
            </div>
          </div>
        </Collapse>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border bg-card p-1 text-xs">
          {(["all", ...STATUS_OPTIONS] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setFilterStatus(opt)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors",
                filterStatus === opt
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {opt !== "all" && (
                <span className={cn("size-1.5 rounded-full", STATUS_META[opt].dot)} />
              )}
              <span>{opt === "all" ? "All" : STATUS_META[opt].label}</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {counts[opt]}
              </span>
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by priority"
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value as TodoPriority | "all")}
          className="h-8 rounded-xl border bg-card px-2.5 text-xs"
        >
          <option value="all">All priorities</option>
          {PRIORITY_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </select>

        <div className="relative min-w-48 flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter todos…"
            className="h-8 w-full rounded-xl border bg-card pl-8 pr-3 text-xs outline-none focus:border-primary/50"
          />
        </div>
      </div>

      {visibleTodos.length === 0 ? (
        <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          <SparklesIcon className="size-5 text-muted-foreground/60" />
          <p>
            {todos.length === 0
              ? "No todos yet. Add one above or create one directly from an AI commit finding."
              : "No todos match the current filters."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visibleTodos.map((item) => (
            <RichTodoCard
              key={String(item.id)}
              item={item}
              failed={failedRecordId === item.id}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { Skill } from "@/lib/skills-db"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/empty-state"
import { DownloadIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon, CheckIcon } from "lucide-react"
import { formatDistanceToNow } from "date-fns"

interface SkillsClientProps {
  initialSkills: Skill[]
}

async function apiSkills(method: string, body?: object, qs?: string) {
  const res = await fetch(`/api/skills${qs ? `?${qs}` : ""}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? "Request failed")
  return data
}

function exportMarkdown(skill: Skill) {
  const blob = new Blob([skill.content], { type: "text/markdown" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${skill.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`
  a.click()
  URL.revokeObjectURL(url)
}

interface SkillEditorProps {
  skill?: Skill
  onSave: (name: string, content: string) => void
  onCancel: () => void
  saving?: boolean
}

function SkillEditor({ skill, onSave, onCancel, saving }: SkillEditorProps) {
  const [name, setName] = useState(skill?.name ?? "")
  const [content, setContent] = useState(skill?.content ?? "")

  return (
    <Card className="p-4 space-y-3">
      <input
        type="text"
        placeholder="Skill name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-normal outline-none"
      />
      <Textarea
        placeholder="Skill content (Markdown supported)"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={12}
        className="font-mono text-xs"
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onCancel} disabled={saving}>
          <XIcon className="size-3.5" />
          Cancel
        </Button>
        <Button
          size="sm"
          className="bg-green-600 text-white hover:bg-green-700"
          onClick={() => onSave(name.trim(), content)}
          disabled={!name.trim() || !content.trim() || saving}
        >
          <CheckIcon className="size-3.5" />
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </Card>
  )
}

export function SkillsClient({ initialSkills }: SkillsClientProps) {
  const qc = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const { data: skills = initialSkills } = useQuery({
    queryKey: ["skills"],
    queryFn: () => apiSkills("GET"),
    initialData: initialSkills,
  })

  const createMutation = useMutation({
    mutationFn: ({ name, content }: { name: string; content: string }) =>
      apiSkills("POST", { name, content }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["skills"] })
      setCreating(false)
      toast.success("Skill created")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, name, content }: { id: number; name: string; content: string }) =>
      apiSkills("PUT", { id, name, content }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["skills"] })
      setEditingId(null)
      toast.success("Skill updated")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiSkills("DELETE", undefined, `id=${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["skills"] })
      toast.success("Skill deleted")
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <div className="space-y-4">
                       
      {creating ? (
        <SkillEditor
          onSave={(name, content) => createMutation.mutate({ name, content })}
          onCancel={() => setCreating(false)}
          saving={createMutation.isPending}
        />
      ) : (
        <Button
          variant="outline"
          onClick={() => setCreating(true)}
          className="w-fit justify-start gap-2 rounded-xl border-dashed hover:bg-background"
        >
          <PlusIcon className="size-4" />
          New skill
        </Button>
      )}

                        
      {skills.length === 0 && !creating && (
        <EmptyState title="No skills yet" description="Create a skill to save a Markdown note or playbook." />
      )}

      <ul className="space-y-3">
        {skills.map((skill: Skill) =>
          editingId === skill.id ? (
            <li key={skill.id}>
              <SkillEditor
                skill={skill}
                onSave={(name, content) => updateMutation.mutate({ id: skill.id, name, content })}
                onCancel={() => setEditingId(null)}
                saving={updateMutation.isPending}
              />
            </li>
          ) : (
            <li key={skill.id}>
              <Card className="p-4">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-normal">{skill.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      Updated {formatDistanceToNow(new Date(skill.updatedAt), { addSuffix: true })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      title="Export as Markdown"
                      onClick={() => exportMarkdown(skill)}
                      className="flex items-center gap-1 rounded-lg p-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <DownloadIcon className="size-3.5" />
                      Export
                    </button>
                    <button
                      type="button"
                      title="Edit"
                      onClick={() => setEditingId(skill.id)}
                      className="flex items-center gap-1 rounded-lg p-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <PencilIcon className="size-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      title="Delete"
                      onClick={() => {
                        if (confirm(`Delete "${skill.name}"?`)) deleteMutation.mutate(skill.id)
                      }}
                      className="flex items-center gap-1 rounded-lg p-1.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2Icon className="size-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-muted-foreground">
                  {skill.content}
                </pre>
              </Card>
            </li>
          ),
        )}
      </ul>
    </div>
  )
}

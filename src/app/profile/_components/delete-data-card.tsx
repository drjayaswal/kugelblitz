"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { clearClientData } from "@/lib/client-data"

const ACTIONS = {
  data: {
    label: "Delete data",
    endpoint: "/api/account/data",
    description:
      "Deletes your repositories (including disconnected ones), reviews, todos, evidence, skills and AI key, and withdraws GitHub access. Your account stays.",
  },
  account: {
    label: "Delete account",
    endpoint: "/api/account",
    description: "Deletes your account and everything listed above, and signs you out everywhere.",
  },
} as const

type Action = keyof typeof ACTIONS

export function DeleteDataCard({ githubLogin }: { githubLogin: string }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [action, setAction] = useState<Action | null>(null)
  const [confirm, setConfirm] = useState("")
  const [pending, setPending] = useState(false)

  const choose = (next: Action | null) => {
    setAction(next)
    setConfirm("")
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!action || pending) return
    setPending(true)
    try {
      const res = await fetch(ACTIONS[action].endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not delete. Please try again.")

      queryClient.clear()
      await clearClientData()
      toast.success(action === "account" ? "Account deleted" : "Data deleted")
      if (!data?.githubRevoked) {
        toast.warning("GitHub access could not be withdrawn", {
          description: "Remove Kugelblitz in GitHub under Settings → Applications.",
          duration: 15_000,
        })
      }
      choose(null)
      if (action === "account") router.replace("/login")
      router.refresh()
    } catch (error) {
      toast.error(`Could not ${ACTIONS[action].label.toLowerCase()}`, {
        description: error instanceof Error ? error.message : undefined,
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="rounded-2xl border bg-card p-3.5 sm:p-5">
      <h2 className="text-sm font-normal sm:text-base">Your data</h2>
      <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">
        Disconnecting a repository keeps its saved data so you can reconnect later. Deleting is
        permanent and cannot be undone.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(ACTIONS) as Action[]).map((key) => (
          <Button
            key={key}
            size="sm"
            variant="outline"
            aria-pressed={action === key}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={pending}
            onClick={() => choose(action === key ? null : key)}
          >
            {ACTIONS[key].label}
          </Button>
        ))}
      </div>

      {action && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t border-dashed pt-4">
          <p className="text-xs text-muted-foreground">{ACTIONS[action].description}</p>
          <label htmlFor="delete-confirm" className="block text-xs">
            Type <strong className="font-mono">{githubLogin}</strong> to confirm
          </label>
          <Input
            id="delete-confirm"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="off"
            className="max-w-xs font-mono text-xs"
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              variant="destructive"
              loading={pending}
              disabled={confirm.trim().toLowerCase() !== githubLogin.toLowerCase()}
            >
              {ACTIONS[action].label} permanently
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => choose(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}

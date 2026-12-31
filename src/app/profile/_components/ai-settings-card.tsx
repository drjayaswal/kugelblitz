"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  AI_PROVIDERS,
  AI_PROVIDER_LIST,
  type AiConfigPublic,
  type AiProvider,
} from "@/lib/ai-providers"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Collapse } from "@/app/kugelblitz/_components/collapse"
import { cn } from "@/lib/utils"
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  CpuIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  PlugZapIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"

const CUSTOM_MODEL_VALUE = "__custom__"

const PROVIDER_BRAND_STYLE: Record<
  AiProvider,
  { activeCard: string; inactiveCard: string }
> = {
  openai: {
    activeCard:
      "border-[#10A37F] bg-[#10A37F]/10 text-[#0D7A5F] dark:text-[#34D399]",
    inactiveCard:
      "border-dashed text-muted-foreground hover:border-[#10A37F]/40 hover:text-foreground",
  },
  anthropic: {
    activeCard:
      "border-[#D97757] bg-[#D97757]/10 text-[#C25E3E] dark:text-[#EE8E6E]",
    inactiveCard:
      "border-dashed text-muted-foreground hover:border-[#D97757]/40 hover:text-foreground",
  },
  gemini: {
    activeCard:
      "border-[#4285F4] bg-[#4285F4]/10 text-[#1A73E8] dark:text-[#8AB4F8]",
    inactiveCard:
      "border-dashed text-muted-foreground hover:border-[#4285F4]/40 hover:text-foreground",
  },
  custom: {
    activeCard:
      "border-blue-600 bg-blue-600/10 text-blue-600 dark:text-blue-400",
    inactiveCard:
      "border-dashed text-muted-foreground hover:border-blue-600/40 hover:text-foreground",
  },
}

function ProviderLogo({
  provider,
  active,
  className,
}: {
  provider: AiProvider
  active?: boolean
  className?: string
}) {
  if (provider === "openai") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden
        className={cn(
          "size-4 shrink-0 transition-colors",
          active ? "text-[#10A37F]" : "text-[#10A37F]/75",
          className,
        )}
      >
        <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
      </svg>
    )
  }

  if (provider === "anthropic") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden
        className={cn(
          "size-4 shrink-0 transition-colors",
          active ? "text-[#D97757]" : "text-[#D97757]/75",
          className,
        )}
      >
        <path d="M13.827 3.52h3.603L24 20h-3.603l-6.57-16.48zm-7.258 0h3.767L16.906 20h-3.674l-1.343-3.461H5.017L3.674 20H0L6.57 3.52zm4.132 9.959L8.453 7.687 6.205 13.48h4.496z" />
      </svg>
    )
  }

  if (provider === "gemini") {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className={cn("size-4 shrink-0 transition-opacity", !active && "opacity-80", className)}
      >
        <defs>
          <linearGradient id="gemini-google-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="38%" stopColor="#9B72CB" />
            <stop offset="72%" stopColor="#D96570" />
            <stop offset="100%" stopColor="#F4B400" />
          </linearGradient>
        </defs>
        <path
          fill="url(#gemini-google-grad)"
          d="M12 1C12 7.075 16.925 12 23 12C16.925 12 12 16.925 12 23C12 16.925 7.075 12 1 12C7.075 12 12 7.075 12 1Z"
        />
      </svg>
    )
  }

  return (
    <CpuIcon
      className={cn(
        "size-4 shrink-0 transition-colors",
        active ? "text-blue-600 dark:text-blue-400" : "text-blue-600/75",
        className,
      )}
    />
  )
}

async function fetchAiConfig(): Promise<AiConfigPublic> {
  const res = await fetch("/api/profile/ai")
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? "Failed to load AI configuration")
  return data
}

export function AiSettingsCard({ initialConfig }: { initialConfig: AiConfigPublic }) {
  const queryClient = useQueryClient()

  const { data: config = initialConfig } = useQuery({
    queryKey: ["profile-ai-config"],
    queryFn: fetchAiConfig,
    initialData: initialConfig,
  })

  const [provider, setProvider] = useState<AiProvider>(config.provider ?? "openai")
  const [model, setModel] = useState(
    config.model ?? AI_PROVIDERS[config.provider ?? "openai"].defaultModel,
  )
  const [useCustomModel, setUseCustomModel] = useState(() => {
    const initialProvider = config.provider ?? "openai"
    const initialModel = config.model ?? AI_PROVIDERS[initialProvider].defaultModel
    return !AI_PROVIDERS[initialProvider].suggestedModels.includes(initialModel)
  })
  const [baseUrl, setBaseUrl] = useState(config.baseUrl ?? "https://api.groq.com/openai/v1")
  const [apiKey, setApiKey] = useState("")
  const [showKey, setShowKey] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [syncLabel, setSyncLabel] = useState<"idle" | "saving" | "saved">("idle")

  // The server only reuses a stored key for the destination it was saved for
  const canKeepKey =
    config.configured &&
    provider === config.provider &&
    (provider !== "custom" || baseUrl.trim().replace(/\/+$/, "") === (config.baseUrl ?? ""))

  const isExpanded = !config.configured || detailsOpen

  const providerMeta = AI_PROVIDERS[provider]

  const modelOptions = [
    ...providerMeta.suggestedModels.map((m) => ({
      value: m,
      label: m,
    })),
    {
      value: CUSTOM_MODEL_VALUE,
      label: "Custom model ID…",
    },
  ]

  const selectProvider = (next: AiProvider) => {
    setProvider(next)
    setModel(AI_PROVIDERS[next].defaultModel)
    setUseCustomModel(false)
    if (next !== "custom") setBaseUrl("")
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      provider: AiProvider
      model: string
      baseUrl: string | null
      apiKey?: string
    }) => {
      const res = await fetch("/api/profile/ai", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not save AI key")
      return data as AiConfigPublic
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ["profile-ai-config"] })
      const previous = queryClient.getQueryData<AiConfigPublic>(["profile-ai-config"])
      setSyncLabel("saving")
      const optimisticLast4 = payload.apiKey?.trim()
        ? payload.apiKey.trim().slice(-4)
        : previous?.keyLast4 ?? "••••"
      queryClient.setQueryData<AiConfigPublic>(["profile-ai-config"], {
        configured: true,
        provider: payload.provider,
        model: payload.model,
        baseUrl: payload.baseUrl,
        keyLast4: optimisticLast4,
        updatedAt: new Date().toISOString(),
      })
      return { previous }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["profile-ai-config"], saved)
      setApiKey("")
      setDetailsOpen(false)
      setSyncLabel("saved")
      toast.success("AI configuration saved")
      setTimeout(() => setSyncLabel("idle"), 2000)
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(["profile-ai-config"], ctx.previous)
      }
      setSyncLabel("idle")
      toast.error("Could not save AI configuration", {
        description: err instanceof Error ? err.message : "Try again",
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/profile/ai", { method: "DELETE" })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Could not remove AI key")
      return data as AiConfigPublic
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["profile-ai-config"] })
      const previous = queryClient.getQueryData<AiConfigPublic>(["profile-ai-config"])
      queryClient.setQueryData<AiConfigPublic>(["profile-ai-config"], { configured: false })
      return { previous }
    },
    onSuccess: () => {
      setApiKey("")
      toast.success("AI key removed")
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(["profile-ai-config"], ctx.previous)
      }
      toast.error("Could not remove AI key", {
        description: err instanceof Error ? err.message : undefined,
      })
    },
  })

  const testMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/profile/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model: model.trim() || providerMeta.defaultModel,
          baseUrl: provider === "custom" ? baseUrl.trim() : null,
          apiKey: apiKey.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error ?? "Connection test failed")
      return data as { ok: true; provider: AiProvider; model: string }
    },
    onSuccess: (res) => {
      toast.success(`Connected to ${AI_PROVIDERS[res.provider].label}`, {
        description: `Verified model ${res.model}`,
      })
    },
    onError: (err) => {
      toast.error("Connection test failed", {
        description: err instanceof Error ? err.message : undefined,
      })
    },
  })

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canKeepKey && !apiKey.trim()) {
      toast.error(config.configured ? "Enter the API key for this provider" : "Enter an API key first")
      return
    }
    saveMutation.mutate({
      provider,
      model: model.trim() || providerMeta.defaultModel,
      baseUrl: provider === "custom" ? baseUrl.trim() : null,
      apiKey: apiKey.trim() || undefined,
    })
  }

  return (
    <section className="rounded-2xl border bg-card p-3.5 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2.5 sm:gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <SparklesIcon className="size-3.5 text-transparent fill-blue-600 sm:size-4" />
            <h2 className="text-sm font-normal sm:text-base">AI Commit Analysis</h2>
          </div>
          <p className="text-[11px] text-muted-foreground sm:text-xs">
            Connect your own API key to analyse commits with full diff context and commit history.
            <br className="hidden sm:inline" />{" "}
            Keys are encrypted at rest with AES-256-GCM and never exposed back to the browser.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {syncLabel === "saving" && (
            <span className="text-xs text-muted-foreground">Saving…</span>
          )}
          {syncLabel === "saved" && (
            <span className="inline-flex items-center gap-1 text-xs text-green-600">
              <CheckCircle2Icon className="size-3.5" />
              Saved
            </span>
          )}
          {config.configured ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-green-600/10 px-2.5 py-1 text-xs text-green-600">
                <span className="size-1.5 rounded-full bg-green-600" />
                Connected · ••••{config.keyLast4}
              </span>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setDetailsOpen((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-dashed px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>{detailsOpen ? "Hide" : "Configure"}</span>
                <ChevronDownIcon
                  className={cn(
                    "size-3.5 transition-transform duration-300 ease-out",
                    detailsOpen && "rotate-180",
                  )}
                />
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1 text-xs text-muted-foreground">
              Not connected
            </span>
          )}
        </div>
      </div>

      <Collapse open={isExpanded}>
        <form onSubmit={handleSave} className="space-y-4 pt-5">
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Provider</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {AI_PROVIDER_LIST.map((item) => {
              const active = provider === item.id
              const brand = PROVIDER_BRAND_STYLE[item.id]
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectProvider(item.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all duration-200",
                    active ? brand.activeCard : brand.inactiveCard,
                  )}
                >
                  <ProviderLogo provider={item.id} active={active} />
                  <span className="truncate font-normal">{item.label}</span>
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">{providerMeta.docsHint}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="ai-model-select" className="text-xs text-muted-foreground">
              Model
            </label>
            <Select
              inputId="ai-model-select"
              options={modelOptions}
              value={useCustomModel ? CUSTOM_MODEL_VALUE : model}
              isClearable={false}
              isSearchable
              placeholder="Select a model…"
              classNames={{
                singleValue: () => "font-mono text-xs text-foreground",
              }}
              onChange={(nextVal: string | null) => {
                if (!nextVal) return
                if (nextVal === CUSTOM_MODEL_VALUE) {
                  setUseCustomModel(true)
                } else {
                  setUseCustomModel(false)
                  setModel(nextVal)
                }
              }}
            />
            {useCustomModel && (
              <Input
                id="ai-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={providerMeta.defaultModel}
                className="mt-1.5 font-mono text-xs"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ai-api-key" className="text-xs text-muted-foreground">
              API Key{" "}
              {canKeepKey && (
                <span className="text-[11px] text-muted-foreground">
                  (leave blank to keep ••••{config.keyLast4})
                </span>
              )}
            </label>
            <div className="relative">
              <KeyRoundIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="ai-api-key"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  canKeepKey
                    ? `Stored key ending in ${config.keyLast4}`
                    : providerMeta.placeholderKey
                }
                autoComplete="off"
                className="pl-8 pr-9 font-mono text-xs"
              />
              <button
                type="button"
                aria-label={showKey ? "Hide API key" : "Show API key"}
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {provider === "custom" && (
          <div className="space-y-1.5">
            <label htmlFor="ai-base-url" className="text-xs text-muted-foreground">
              Base URL
            </label>
            <Input
              id="ai-base-url"
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.groq.com/openai/v1"
              className="font-mono text-xs"
            />
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          When you choose Analyse, that commit&apos;s code changes and recent commit history are sent
          to this provider. Only connect a provider you are allowed to share your code with.{" "}
          <a href="/privacy" className="underline underline-offset-2">Privacy</a>
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed pt-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={testMutation.isPending}
              disabled={(!canKeepKey && !apiKey.trim()) || testMutation.isPending}
              onClick={() => testMutation.mutate()}
            >
              <PlugZapIcon className="size-3.5" />
              Test connection
            </Button>
            {config.configured && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                <Trash2Icon className="size-3.5" />
                Remove key
              </Button>
            )}
          </div>
          <Button
            type="submit"
            className="bg-blue-600 text-white hover:text-white"
            size="sm"
            loading={saveMutation.isPending}
          >
            {config.configured ? "Update configuration" : "Save & Connect"}
          </Button>
        </div>
      </form>
      </Collapse>
    </section>
  )
}

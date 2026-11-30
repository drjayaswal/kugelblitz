export type AiProvider = "openai" | "anthropic" | "gemini" | "custom"

export interface AiConfigPublic {
  configured: boolean
  provider?: AiProvider
  model?: string
  baseUrl?: string | null
  keyLast4?: string
  updatedAt?: string
}

export interface AiProviderMeta {
  id: AiProvider
  label: string
  defaultModel: string
  suggestedModels: string[]
  placeholderKey: string
  docsHint: string
}

export const AI_PROVIDERS: Record<AiProvider, AiProviderMeta> = {
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-4.1-mini",
    suggestedModels: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o", "o4-mini"],
    placeholderKey: "sk-proj-...",
    docsHint: "Uses OpenAI Chat Completions API",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    defaultModel: "claude-sonnet-4-20250514",
    suggestedModels: ["claude-sonnet-4-20250514", "claude-3-7-sonnet-latest", "claude-3-5-haiku-latest"],
    placeholderKey: "sk-ant-...",
    docsHint: "Uses Anthropic Messages API",
  },
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    placeholderKey: "AIza...",
    docsHint: "Uses Google Generative Language API",
  },
  custom: {
    id: "custom",
    label: "Custom",
    defaultModel: "openai/gpt-oss-120b",
    suggestedModels: [
      "openai/gpt-oss-120b",
      "llama-3.3-70b-versatile",
      "openai/gpt-oss-20b",
      "deepseek-chat",
      "qwen-2.5-coder-32b",
    ],
    placeholderKey: "sk-...",
    docsHint: "Any OpenAI-compatible /v1/chat/completions endpoint (Groq, Together, OpenRouter, Ollama, etc.)",
  },
}

export const AI_PROVIDER_LIST: AiProviderMeta[] = [
  AI_PROVIDERS.openai,
  AI_PROVIDERS.anthropic,
  AI_PROVIDERS.gemini,
  AI_PROVIDERS.custom,
]

export function isAiProvider(value: unknown): value is AiProvider {
  return value === "openai" || value === "anthropic" || value === "gemini" || value === "custom"
}

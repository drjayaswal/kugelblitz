import type { ReactNode } from "react"

export function MessagePage({ title, description, children }: {
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <div>
        <h1 className="text-lg font-normal sm:text-xl">{title}</h1>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{description}</p>
      </div>
      {children}
    </main>
  )
}

export const messageActionClass =
  "cursor-pointer rounded-xl border border-dashed px-4 py-2 text-xs sm:text-sm"

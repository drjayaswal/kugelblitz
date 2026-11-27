export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center" style={{ minHeight: "60vh" }}>
      <p className="text-sm font-normal">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
    </div>
  )
}

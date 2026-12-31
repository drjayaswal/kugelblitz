import Link from "next/link"

export interface LegalSection {
  heading: string
  body: string[]
}

export function LegalPage({ title, sections }: { title: string; sections: LegalSection[] }) {
  return (
    <main className="h-dvh overflow-y-auto bg-background">
      <div className="mx-auto max-w-2xl space-y-6 p-6 py-12 text-sm">
        <Link href="/login" className="text-xs text-muted-foreground underline underline-offset-2">Back</Link>
        <h1 className="text-xl font-normal">{title}</h1>
        {sections.map((section) => (
          <section key={section.heading} className="space-y-2">
            <h2 className="text-base font-normal">{section.heading}</h2>
            {section.body.map((text) => (
              <p key={text} className="text-muted-foreground">{text}</p>
            ))}
          </section>
        ))}
      </div>
    </main>
  )
}

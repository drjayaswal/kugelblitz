import "@/app/globals.css"
import { Toaster } from "@/components/ui/sonner"
import ReactQueryProvider from "@/providers/react-query.provider"
import { ThemeProvider } from "@/providers/theme.provider"
import { clsx } from "clsx"
import { Lexend } from "next/font/google"
import type { Metadata } from "next"
import { Suspense } from "react"
import { NuqsAdapter } from "nuqs/adapters/next/app"

const lexend = Lexend({ subsets: ["latin"], display: "swap" })

export const metadata: Metadata = {
  title: "Kugelblitz",
  description: "A workspace for exploring repository activity.",
  icons: {
    icon: [
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
                                                                               
    <html lang="en" className="color-purple" suppressHydrationWarning>
      <body
        className={clsx(
          lexend.className,
          "root h-full overflow-hidden bg-background text-foreground selection:bg-foreground/70 selection:text-background",
        )}>
        <NuqsAdapter>
          <ThemeProvider>
            <ReactQueryProvider>
              <Suspense fallback={null}>{children}</Suspense>
              <Toaster position="bottom-right" />
            </ReactQueryProvider>
          </ThemeProvider>
        </NuqsAdapter>
      </body>
    </html>
  )
}

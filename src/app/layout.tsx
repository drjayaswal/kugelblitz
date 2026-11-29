import "@/app/globals.css"
import { Toaster } from "@/components/ui/sonner"
import ReactQueryProvider from "@/providers/react-query.provider"
import { ThemeProvider } from "@/providers/theme.provider"
import { clsx } from "clsx"
import { Lexend, Geist } from "next/font/google"
import type { Metadata } from "next"
import { Suspense } from "react"
import { NuqsAdapter } from "nuqs/adapters/next/app"
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

const lexend = Lexend({ subsets: ["latin"], display: "swap" })

export const metadata: Metadata = {
  title: "Kugelblitz",
  description: "A workspace for exploring repository activity.",
  manifest: "/favicons/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicons/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicons/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicons/favicon.ico",
    apple: "/favicons/apple-touch-icon.png",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
                                                                               
    <html lang="en" className={cn("color-purple", "font-sans", geist.variable)} suppressHydrationWarning>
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

"use client"

import "@/app/globals.css"
import { MessagePage, messageActionClass } from "@/components/message-page"

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong – Kugelblitz</title>
        <MessagePage title="Something went wrong" description="Your data is safe. Please try again.">
          <button type="button" onClick={reset} className={messageActionClass}>Try again</button>
        </MessagePage>
      </body>
    </html>
  )
}

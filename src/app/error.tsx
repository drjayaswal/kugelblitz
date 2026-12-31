"use client"

import { MessagePage, messageActionClass } from "@/components/message-page"

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <MessagePage title="Something went wrong" description="Your data is safe. Please try again.">
      <button type="button" onClick={reset} className={messageActionClass}>Try again</button>
    </MessagePage>
  )
}

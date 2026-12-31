import Link from "next/link"
import { MessagePage, messageActionClass } from "@/components/message-page"

export default function NotFound() {
  return (
    <MessagePage title="Page not found" description="This page does not exist, or you do not have access to it.">
      <Link href="/repos" className={messageActionClass}>Go to your repositories</Link>
    </MessagePage>
  )
}

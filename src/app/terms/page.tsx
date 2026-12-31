import type { Metadata } from "next"
import { LegalPage, type LegalSection } from "@/components/legal-page"

export const metadata: Metadata = { title: "Terms – Kugelblitz" }

// DRAFT: the owner must approve this wording and add the company name, contact
// address, liability terms and governing law before launch.
const SECTIONS: LegalSection[] = [
  {
    heading: "Using Kugelblitz",
    body: [
      "Connect only repositories that you are allowed to access, and keep your GitHub account secure.",
      "Do not use Kugelblitz to break the law, attack other systems, or get around its limits.",
    ],
  },
  {
    heading: "AI analysis",
    body: [
      "Analysis runs with your own AI provider account, and that provider may charge you.",
      "AI results can be wrong or incomplete. Check them before you rely on them.",
    ],
  },
  {
    heading: "Your content",
    body: ["Your code and notes remain yours. You can delete them from your profile at any time."],
  },
]

export default function TermsPage() {
  return <LegalPage title="Terms" sections={SECTIONS} />
}

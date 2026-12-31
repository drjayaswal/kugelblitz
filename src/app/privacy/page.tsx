import type { Metadata } from "next"
import { LegalPage, type LegalSection } from "@/components/legal-page"

export const metadata: Metadata = { title: "Privacy – Kugelblitz" }

// DRAFT: describes what the code does today. The owner must approve this wording and
// add the company name, contact address and governing law before launch.
const SECTIONS: LegalSection[] = [
  {
    heading: "What we store",
    body: [
      "Your GitHub user id, username and avatar address, and a GitHub access token once you grant repository access.",
      "For each repository you connect: its details, branches, contributors and recent commits, plus the reviews, todos and evidence saved in Kugelblitz.",
      "The skills you write, and your AI provider settings including your API key.",
      "GitHub tokens and AI keys are encrypted before they are stored.",
    ],
  },
  {
    heading: "What is sent to AI providers",
    body: [
      "Only when you choose Analyse, we send that commit's code changes, its message, author names, recent commit history and earlier findings to the AI provider you configured, using your own API key.",
      "That provider handles this data under its own terms. Do not analyse code that you are not allowed to share with it.",
    ],
  },
  {
    heading: "Cookies and browser storage",
    body: [
      "We use one cookie to keep you signed in for up to 7 days, and short-lived cookies while you sign in with GitHub. We do not use advertising or analytics cookies.",
      "Your browser keeps a copy of recent repository data and unsent todo drafts to load pages faster. It is removed when you sign out.",
    ],
  },
  {
    heading: "Keeping and deleting data",
    body: [
      "Disconnecting a repository keeps its saved data so that you can reconnect it.",
      "On your profile, Delete data removes everything you stored and Delete account also removes your account. Both withdraw our access to your GitHub account. Database backups may keep copies until they expire.",
    ],
  },
]

export default function PrivacyPage() {
  return <LegalPage title="Privacy" sections={SECTIONS} />
}

"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { UserAvatar } from "@/components/user-avatar"
import type { SessionUser } from "@/lib/auth"
import type { Repository } from "@/lib/repositories"

export function Nav({ user, currentRepo }: { user: SessionUser; currentRepo?: Repository | null }) {
  const pathname = usePathname()
  const reposActive = pathname === "/repos" || pathname.startsWith("/repos/") || pathname.startsWith("/repo/")
  const skillsActive = pathname === "/skills" || pathname.startsWith("/skills/")
  return <>
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center bg-transparent pt-4">
      <div className="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border border-border/70 bg-background/95 px-3 py-2 shadow-lg backdrop-blur">
        <Link href="/repos" aria-label="Kugelblitz repositories" className="shrink-0">
          <Image src="/kugelblitz.png" alt="" width={32} height={32} className="size-8 object-contain" />
        </Link>
        <nav className="flex items-center gap-1" aria-label="Main navigation">
          <Link href="/repos" aria-current={reposActive ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-sm hover:bg-accent hover:text-foreground ${reposActive ? "font-normal text-black" : "text-muted-foreground"}`}>Repos</Link>
          <Link href="/skills" aria-current={skillsActive ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-sm hover:bg-accent hover:text-foreground ${skillsActive ? "font-normal text-black" : "text-muted-foreground"}`}>Skills</Link>
        </nav>
        {currentRepo && (
          <span
            className="hidden max-w-40 truncate border-l border-border pl-3 pr-2 text-xs text-muted-foreground lg:inline"
            title={currentRepo.fullName}
          >
            {currentRepo.fullName}
          </span>
        )}
        <Link href="/profile" aria-label="Your profile" className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-accent">
          <UserAvatar githubId={user.githubId} size={28} />
        </Link>
      </div>
    </header>
    <Link href="/repos" aria-label="Kugelblitz repositories" className="fixed bottom-4 left-4 z-30">
      <Image src="/kugelblitz.png" alt="" width={36} height={36} className="size-9 object-contain" />
    </Link>
  </>
}

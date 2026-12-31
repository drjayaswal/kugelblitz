"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { claimClientData, clearClientData } from "@/lib/client-data"
import { UserAvatar } from "@/components/user-avatar"
import type { SessionUser } from "@/lib/auth"
import type { Repository } from "@/lib/repositories"

export function Nav({ user, currentRepo }: { user: SessionUser; currentRepo?: Repository | null }) {
  const pathname = usePathname()
  const queryClient = useQueryClient()

  // Another account used this browser before: drop what it left behind
  useEffect(() => {
    if (claimClientData(user.id)) return
    void clearClientData().then(() => {
      claimClientData(user.id)
      return queryClient.resetQueries()
    })
  }, [user.id, queryClient])

  const reposActive = pathname === "/repos" || pathname.startsWith("/repos/") || pathname.startsWith("/repo/")
  const skillsActive = pathname === "/skills" || pathname.startsWith("/skills/")
  return <>
    <header className="pointer-events-none fixed left-1/2 top-0 z-40 w-fit max-w-[calc(100vw-1rem)] -translate-x-1/2 bg-transparent pt-2.5 sm:max-w-[calc(100vw-2rem)] sm:pt-4">
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-border/70 bg-background/95 px-2.5 py-1.5 shadow-lg backdrop-blur sm:gap-2 sm:px-3 sm:py-2">
        <Link href="/repos" aria-label="Kugelblitz repositories" className="shrink-0">
          <Image src="/kugelblitz.png" alt="" width={32} height={32} className="size-7 object-contain sm:size-8" />
        </Link>
        <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Main navigation">
          <Link href="/repos" aria-current={reposActive ? "page" : undefined} className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-1 text-xs hover:text-foreground sm:px-3 sm:py-1.5 sm:text-sm ${reposActive ? "font-normal text-foreground" : "text-muted-foreground"}`}>Repos</Link>
          <Link href="/skills" aria-current={skillsActive ? "page" : undefined} className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-1 text-xs hover:text-foreground sm:px-3 sm:py-1.5 sm:text-sm ${skillsActive ? "font-normal text-foreground" : "text-muted-foreground"}`}>Skills</Link>
        </nav>
        {currentRepo && (
          <span
            className="hidden max-w-40 truncate border-l border-border pl-3 pr-2 text-xs text-muted-foreground lg:inline"
            title={currentRepo.fullName}
          >
            {currentRepo.fullName}
          </span>
        )}
        <Link href="/profile" aria-label="Your profile" className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full sm:size-8">
          <UserAvatar githubId={user.githubId} size={26} />
        </Link>
      </div>
    </header>
    <Link href="/repos" aria-label="Kugelblitz repositories" className="fixed bottom-4 left-4 z-30 hidden sm:block">
      <Image src="/kugelblitz.png" alt="" width={36} height={36} className="size-9 object-contain" />
    </Link>
  </>
}

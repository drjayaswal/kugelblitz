import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Nav } from "@/components/nav";
import { LoadingIndicatorView } from "@/components/loading-indicator-view";
import { getSession } from "@/lib/auth";
import { getUserAiConfigPublic } from "@/lib/ai-config";
import { UserAvatar } from "@/components/user-avatar";
import { AiSettingsCard } from "./_components/ai-settings-card";
import { DeleteDataCard } from "./_components/delete-data-card";
import { SignOutButton } from "./_components/sign-out-button";

export const metadata = { title: "Profile – Kugelblitz" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingIndicatorView />}>
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  const user = await getSession();
  if (!user) redirect("/login");
  const aiConfig = await getUserAiConfigPublic(user.id);
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Nav user={user} />
      <main className="flex-1 overflow-y-auto p-3.5 pt-16 sm:p-6 sm:pb-20 sm:pt-24">
        <div className="w-full space-y-4 sm:space-y-6">
          <div>
            <h1 className="text-lg font-normal sm:text-xl">Your profile</h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
              Manage your connected GitHub account and AI analysis credentials.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:gap-4 sm:p-5">
            <div className="flex items-center gap-3 sm:gap-4">
              <UserAvatar githubId={user.githubId} size={44} />
              <div>
                <p className="text-sm font-normal sm:text-base">{user.githubLogin}</p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">GitHub account</p>
              </div>
            </div>
            <SignOutButton />
          </div>

          <AiSettingsCard initialConfig={aiConfig} />
          <DeleteDataCard githubLogin={user.githubLogin} />
        </div>
      </main>
    </div>
  );
}

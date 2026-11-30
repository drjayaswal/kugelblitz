import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Nav } from "@/components/nav";
import { LoadingIndicatorView } from "@/components/loading-indicator-view";
import { getSession } from "@/lib/auth";
import { getUserAiConfigPublic } from "@/lib/ai-config";
import { UserAvatar } from "@/components/user-avatar";
import { AiSettingsCard } from "./_components/ai-settings-card";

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
      <main className="flex-1 overflow-y-auto p-6 pt-24">
        <div className="mx-auto max-w-2xl space-y-6">
          <div>
            <h1 className="text-xl font-normal">Your profile</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage your connected GitHub account and AI analysis credentials.
            </p>
          </div>
          <div className="flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-4">
              <UserAvatar githubId={user.githubId} size={56} />
              <div>
                <p className="font-normal">{user.githubLogin}</p>
                <p className="text-xs text-muted-foreground">GitHub account</p>
              </div>
            </div>
            <form action="/auth/logout" method="post">
              <button
                type="submit"
                className="rounded-xl border border-dashed px-4 py-2 text-sm"
              >
                Sign out
              </button>
            </form>
          </div>

          <AiSettingsCard initialConfig={aiConfig} />
        </div>
      </main>
    </div>
  );
}

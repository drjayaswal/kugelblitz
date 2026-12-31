import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { AuthError } from "./auth-error";
import { ClearClientData } from "./clear-client-data";
import { SignInLink } from "./sign-in-link";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background p-4">
      <ClearClientData />
      <div className="w-full max-w-sm space-y-4 sm:space-y-6">
        <div className="text-center">
          <Image
            src="/kugelblitz.png"
            alt=""
            width={1000}
            height={1000}
            className="mx-auto mb-2 size-14 object-contain sm:size-20"
            priority
          />
          <h1 className="text-xl font-normal tracking-tight sm:text-2xl">Kugelblitz</h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Your connected repository workspace
          </p>
        </div>

        <Suspense fallback={null}>
          <LoginError searchParams={searchParams} />
        </Suspense>

        <div className="overflow-hidden border bg-card shadow-sm">
          <div className="p-4 sm:p-6">
            <p className="text-center text-xs text-muted-foreground sm:text-sm">
              Sign in with your GitHub account to get started.
              <br />
              We only request the minimum permissions needed to identify you.
            </p>
          </div>
          <SignInLink>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden
            >
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
          </SignInLink>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          Repository access is requested separately after sign-in.
        </p>
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="underline underline-offset-2">Privacy</Link>
          {" · "}
          <Link href="/terms" className="underline underline-offset-2">Terms</Link>
        </p>
      </div>
    </div>
  );
}

async function LoginError({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return error ? <AuthError error={error} /> : null;
}

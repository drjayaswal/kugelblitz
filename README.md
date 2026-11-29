# Kugelblitz

Kugelblitz is a GitHub repository activity dashboard. Sign in with GitHub, separately grant repository access, connect repositories, and manage account-specific Markdown skills.

## Setup

1. Install Node.js and dependencies with `npm install` or `bun install`.
2. In Supabase, open **Connect** and copy the PostgreSQL connection string. For an IPv4 network, use the session pooler; for serverless deployments, use the transaction pooler. Download the project's database CA certificate from its database settings.
3. Copy `.env.example` to `.env.local`. Set `DATABASE_URL` to the connection string and add `sslmode=verify-full` and `sslrootcert` pointing to the CA certificate (URL-encode the certificate path). Set the application URL, GitHub OAuth credentials, and a stable, randomly generated 32-byte hexadecimal `TOKEN_ENCRYPTION_KEY`.
4. Run `psql "$DATABASE_URL" -f db/schema.sql` with the same database URL loaded in your shell, or run `db/schema.sql` in the Supabase SQL Editor. This creates the application tables and denies public Data API roles access to them. The app uses a trusted server-side PostgreSQL connection and its existing GitHub sign-in; it does not use Supabase Auth.
5. Create a GitHub OAuth app with homepage `http://localhost:3000` and callback `http://localhost:3000/auth/callback`. Replace the origin for deployment.
6. Run `npm run dev` or `bun dev` and visit http://localhost:3000.

The database connection string and CA certificate are server configuration. Do not put the connection string in a `NEXT_PUBLIC_` variable or commit it. A fresh Supabase database does not contain data from Neon; transfer existing data separately if needed. The database role used by the app must own these tables or have appropriate privileges and bypass row-level security, since user authorization is enforced by the app.

GitHub sign-in requests profile access. Connecting repositories separately requests GitHub's OAuth `repo` scope, which grants broad access to private repositories; the user then chooses which repositories to display. GitHub OAuth apps do not restrict this scope to individual selected repositories. Tokens are encrypted with AES-256-GCM using `TOKEN_ENCRYPTION_KEY`; keep this key safe and stable, as changing it makes existing tokens unreadable. Users must reconnect after rotating the key.

Connected repository details, recent commits, branches, and contributors are fetched from GitHub and saved as snapshots per connected account. Disconnecting preserves those snapshots; reconnecting the same repository restores its association. Skills are stored per account and can be exported as Markdown.

## Existing data

The `.data/.kugelblitz` directory and existing local data are retained. After signing in and connecting the intended repository, a local administrator can import reviews using `npm run import:legacy -- github-login owner/repository frontend` (or `backend`). Add `--include-shared-todos` only when the shared legacy todos belong to that repository. Add `--include-test-evidence` only when all files in `.data/testing/test-evidence` belong to that repository; these files can contain sensitive data and will be accessible to that account. The import runs in one transaction, preserves raw records, and can be rerun without replacing earlier imports. Testing reviews appear under Testing; other reviews and findings appear under Reviews. The local-only `/kugelblitz` routes are disabled because their files are not scoped to an authenticated user.

## Checks

Run `npm run lint`, `npx tsc --noEmit`, and `npm run build`. GitHub sign-in and repository access require a configured OAuth app and database for an end-to-end check.

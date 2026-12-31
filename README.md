# Kugelblitz

Kugelblitz is a GitHub repository activity dashboard. Sign in with GitHub, separately grant repository access, connect repositories, and manage account-specific Markdown skills.

## Setup

1. Install Node.js 22+ and [Bun](https://bun.sh), then run `bun install`. Bun is the only supported package manager.
2. Create a Neon project and copy its PostgreSQL connection string.
3. Copy `.env.example` to `.env.local` and set every value. Generate `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY` separately, each with `openssl rand -hex 32`. The app refuses to sign anyone in with the example `SESSION_SECRET` or one shorter than 32 characters.
4. New database: run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.sql`. Existing database: see [Upgrading](#upgrading-an-existing-database).
5. Create a GitHub OAuth app with homepage `http://localhost:3000` and callback `http://localhost:3000/auth`. GitHub accepts any path below the callback, and the app uses both `/auth/callback` and `/auth/connect/callback`. Replace the origin for deployment.
6. Run `bun dev` and visit http://localhost:3000.

The database connection string is server configuration. Do not put it in a `NEXT_PUBLIC_` variable or commit it. The schema enables row-level security with no policies, so only the role that owns the tables can read them. Run the SQL files and the app with the same role.

## Upgrading an existing database

Take a backup (or a Neon branch), then run this as the role the app connects with and deploy the new version straight away:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/001_security_hardening.sql
```

Everyone has to sign in again afterwards. The migration keeps only the newest GitHub snapshot of each kind and can be run more than once.

## Security notes

- Sessions last 7 days and are stored in `user_sessions`, so signing out revokes them on the server.
- Rate limits are stored in Postgres and defined in `src/lib/rate-limit.ts`. Sign-in limits use the last `X-Forwarded-For` address, so run the app behind a proxy or host that sets it.
- In production, a custom AI Base URL must be a public `https://` address on the default port. Local model servers work only in development.
- Users can delete their data or their whole account from their profile. Both withdraw the app's GitHub access.
- `/privacy` and `/terms` are drafts. Have them approved before launch.

GitHub sign-in requests profile access. Connecting repositories separately requests GitHub's OAuth `repo` scope, which grants broad access to private repositories; the user then chooses which repositories to display. GitHub OAuth apps do not restrict this scope to individual selected repositories. Tokens are encrypted with AES-256-GCM using `TOKEN_ENCRYPTION_KEY`; keep this key safe and stable, as changing it makes existing tokens unreadable. Users must reconnect after rotating the key.

Connected repository details, recent commits, branches, and contributors are fetched from GitHub and saved as snapshots per connected account. Disconnecting preserves the latest snapshots; reconnecting the same repository restores its association. Skills are stored per account and can be exported as Markdown.

## Existing data

The `.data/.kugelblitz` directory and existing local data are retained. After signing in and connecting the intended repository, a local administrator can import reviews using `bun run import:legacy github-login owner/repository frontend` (or `backend`). Add `--include-shared-todos` only when the shared legacy todos belong to that repository. Add `--include-test-evidence` only when all files in `.data/testing/test-evidence` belong to that repository; these files can contain sensitive data and will be accessible to that account. The import runs in one transaction, preserves raw records, and can be rerun without replacing earlier imports. Testing reviews appear under Testing; other reviews and findings appear under Reviews. The local-only `/kugelblitz` routes are disabled because their files are not scoped to an authenticated user.

## Checks

Run `bun run lint`, `bun run typecheck`, `bun run test` and `bun run build`. The integration tests attack the production build using stand-ins for GitHub and the AI provider. They erase the database they use, so its name must end in `_test`:

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/kugelblitz_test bun run test:integration
```

GitHub sign-in and repository access require a configured OAuth app and database for an end-to-end check.

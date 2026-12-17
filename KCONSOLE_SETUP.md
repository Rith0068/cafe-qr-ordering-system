# Deployed on KOOMPI Cloud

People sign in to this app with their KOOMPI ID, through KOOMPI Cloud.

## OAuth Configuration

The following credentials are automatically injected as environment variables at build time:

- `NEXT_PUBLIC_KOOMPI_PROVIDER_CLIENT_ID`: Your OAuth client ID
- `KOOMPI_PROVIDER_CLIENT_SECRET`: Your OAuth client secret (server only: it swaps the sign-in code for the tokens)
- `NEXT_PUBLIC_KOOMPI_PROVIDER_REDIRECT_URI`: Your callback URL

**Note:** The `NEXT_PUBLIC_` prefix is what lets Next.js give a variable to the browser. The client secret has none: only the app's server reads it.

## Authentication Flow

1. User clicks "Login with KOOMPI ID" (a popup; in the same tab where popups are blocked)
2. The app opens: `${NEXT_PUBLIC_KOOMPI_API_BASE_URL}/api/provider/auth/${NEXT_PUBLIC_KOOMPI_PROVIDER_CLIENT_ID}?state=...&response_type=code`
3. User authenticates with KOOMPI ID
4. Callback to: `NEXT_PUBLIC_KOOMPI_PROVIDER_REDIRECT_URI` with a one-time code and the app's own state, never the tokens
5. The app's server swaps the code (within 2 minutes, once) at `POST ${NEXT_PUBLIC_KOOMPI_API_BASE_URL}/api/provider/token` with its client secret, and checks the token with KOOMPI ID

## Database

This app uses KOOMPI Cloud's **managed SQLite (libSQL)**, backed up for you.

Injected automatically by KOOMPI Cloud:

- `DATABASE_URL` — its URL, `https://…` or `libsql://…` (use it as given)
- `DATABASE_AUTH_TOKEN` — its token

A database connected later (connect_database) comes as `KOOMPI_DATABASE_URL` and `KOOMPI_DATABASE_TOKEN`, and `lib/db.ts` uses it first.

The schema is created automatically as the app starts (`instrumentation.ts`, or else on its first request) and via `npm run db:init`.
Each query is a network trip, so `lib/db.ts` says how to keep requests to few of them (one shared client, batches, `RETURNING`, indexes).
No persistent volume is required — data lives in the managed database.

## Object Storage

Image uploads use KOOMPI Cloud object storage via presigned URLs, for signed-in people only (`app/api/upload` answers 401 otherwise), each person's files under `users/<their id>/`:

- `KCONSOLE_STORAGE_URL`
- `KCONSOLE_STORAGE_KEY`

The storage key can delete any file in the app's storage and the files are public, so the server decides, never the browser:

- What may be uploaded is in `lib/upload-rules.ts` (pictures only, 10 MB, 50 uploads a person a day) and `app/api/upload/token` enforces it. Never allow `text/html`, `image/svg+xml` or scripts.
- A file key sent by the browser is kept or deleted only when `isFileOf()` in `lib/storage.ts` says it is in the signed-in person's own folder.

`npm test` checks both.

## Stack

- **Framework**: Next.js 16 with App Router
- **Database**: managed SQLite / libSQL (`@libsql/client`)
- **UI**: shadcn/ui + Tailwind CSS v4
- **Runtime**: Node.js 24 (LTS)
- **Deployment**: Docker (standalone output)

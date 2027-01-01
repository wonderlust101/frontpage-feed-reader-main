# Deploying

The API on Railway, the site on Vercel, the staging pair, and what the server logs.

Deploy the **backend first**, because the frontend needs its URL.

### Backend → Railway

1. Railway → **New Project → Deploy from GitHub repo** → pick this repo.
2. In the service's **Settings**:

    | Setting            | Value                                                                       | Why                                                                                                                 |
    | ------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
    | Root Directory     | _(empty: repo root)_                                                        | The backend needs `packages/shared` and the root `bun.lock`                                                         |
    | Build Command      | `bun run build:backend`                                                     | Typechecks the backend. Without it Railpack would run the root `build`, which builds the frontend                   |
    | Start Command      | `bun run start:backend`                                                     | Runs `bun src/server.ts` inside `backend/`                                                                          |
    | Watch Paths        | `/backend/**`, `/packages/**`, `/package.json`, `/bun.lock`, `/bunfig.toml` | Frontend-only commits don't redeploy the backend                                                                    |
    | Healthcheck Path   | `/api/health`                                                               | Railway waits for this before switching traffic                                                                     |
    | Pre-deploy Command | `bun run db:migrate`                                                        | _Only once `DATABASE_URL` is set and you use migration files_                                                       |
    | Networking         | **Custom Domain** `api.readfrontpage.com`                                   | Add the CNAME Railway shows at your DNS provider (on Cloudflare, "DNS only": another proxy would hide readers' IPs) |

    Railpack detects Bun from `packageManager` in the root `package.json` and installs the whole workspace. Railway injects `PORT`.

3. **Variables:** only `NODE_ENV=production`, `AUTH_SECRET`, `GUEST_SERVER_KEY`, the database URLs and the email settings. The URLs come from the environment's row in `deployments.ts`; Railway's environment must be named `production` (or `staging`). Don't set `WEB_ORIGIN`, `AUTH_URL`, `AUTH_COOKIE_DOMAIN` or `AUTH_COOKIE_PREFIX` unless you mean to override the map; a stale one wins over it. The API refuses to start in production without `AUTH_SECRET` and a resolved `AUTH_URL`, `WEB_ORIGIN` and `AUTH_COOKIE_DOMAIN`. Add `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=10`: a server that is replaced then gets 10 seconds to finish its requests, the feeds it is reading and the emails on their way. Without it Railway stops it at once.

### Frontend → Vercel

1. Vercel → **Add New → Project** → import this repo.
2. Set **Root Directory** to `frontend`, and keep **Include files outside the root directory in the Build Step** enabled (Settings → Build and Deployment), so the build can see `packages/shared` and the root `bun.lock`. Next.js is detected; `frontend/vercel.json` pins the Bun install and build commands. `bun install` run inside `frontend/` installs from the workspace root.
3. **Domains** (Settings → Domains): add `www.readfrontpage.com`, and `readfrontpage.com` redirecting to it, so the site has one origin.
4. **Environment Variables:** only `GUEST_SERVER_KEY` (see [Environment variables](development.md#environment-variables)). `next.config.ts` reads `VERCEL_ENV` at build time and fixes the production or staging URLs into the build (the browser bundle and the CSP's `connect-src`). Keep **Automatically expose System Environment Variables** on (the default), and remove any old `API_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` or `AUTH_COOKIE_PREFIX`, since a set variable overrides the map.

To skip Vercel builds for backend-only commits, add an `ignoreCommand` to `frontend/vercel.json` that also watches the shared code: `git diff --quiet HEAD^ HEAD -- . ../packages ../package.json ../bun.lock`.

**Releasing to `main`:** set `GUEST_SERVER_KEY` to one new random value (`openssl rand -base64 32`) on both Vercel (Production) and Railway (production), and a different one on staging's pair. After the migrations run, run `bun run seed:guest --apply` against production (dry run first), or the guest pages stay empty. After migration 0015, run `bun run backfill:link-only --apply` once on each database (dry run first): items still in their feed get the flag on their next refresh, older ones only from it. Without it nothing breaks; older link-only rows open the reader, which says where the article is. Migration 0016 fills every category's and subscription's slug and every item's short id itself (about 150 ms for 6,500 items).

**Migrating while the old version runs.** Railway migrates before it starts the new version, so the old one is still answering and refreshing feeds. For a release that changes `items`, set `FEED_REFRESH_ENABLED=false` first, so no refresh waits on the same rows. Add a required column in two releases: first one that may be empty, then the rule that it can't be. Otherwise everything the old version stores in between fails.

### Staging (auth on a preview)

Sign-in doesn't work on `*.vercel.app` preview addresses: they aren't on `readfrontpage.com`, so the browser drops the API's cookie. Ordinary previews are still fine for layout and signed-out pages. To test auth before production there is a full pair on the domain. Its API follows `development`: a merge there that touches the backend deploys it by itself, migrations included.

|                                                | Production                                              | Staging                                                                           |
| ---------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Site (Vercel)                                  | `www.readfrontpage.com`                                 | `staging.readfrontpage.com` (Settings → Domains; its Git branch is set there)     |
| API (Railway)                                  | `api.readfrontpage.com`                                 | `api.staging.readfrontpage.com` (Railway's staging environment, on `development`) |
| URLs, allowed origin, cookie domain and prefix | the `production` row of `deployments.ts`                | the `staging` row (picked automatically; nothing to set)                          |
| Railway environment name                       | `production`                                            | `staging`                                                                         |
| Railway variables                              | `NODE_ENV=production`, its own secrets, database, email | `NODE_ENV=production`, different secrets, a Neon staging branch, email            |
| Vercel variables                               | `GUEST_SERVER_KEY` (Production)                         | `GUEST_SERVER_KEY` (Preview: every preview, staging included)                     |
| Vercel Deployment Protection                   | n/a                                                     | turn **Vercel Authentication** off for previews, or only your team can open it    |

**`GUEST_SERVER_KEY` on staging first:** before releasing to `main`, set one random value (`openssl rand -base64 32`) on staging's Railway environment and the same value on Vercel's Preview variables, redeploy both, and check a guest page on `staging.readfrontpage.com` loads. Production then gets its own, different value (Releasing to `main`). "Secrets" in the table means `AUTH_SECRET` and `GUEST_SERVER_KEY`.

Keep `NODE_ENV=production` on staging so it enforces the same startup checks and full rate limits. The API sits under `staging.` so its cookie covers only the staging hosts. The cookie prefix is needed because production's cookie, set for all of `readfrontpage.com`, also reaches `staging.`.

**Cloudflare DNS:** CNAMEs for `staging` (to Vercel) and `api.staging` (to Railway), plus the production `www`, root and `api` records, all **DNS only** (grey cloud). A proxied API record would put Cloudflare's IP in `X-Real-IP` and share one rate limit among everyone, and Cloudflare's free certificate doesn't cover proxied two-level names like `api.staging`.

## Logging

The backend logs through one pino logger (`backend/src/config/logger.ts`, built by `lib/logger.ts`). `no-console` is a lint error in `backend/src/`, except the CLI scripts in `src/scripts/`.

- **Levels:** `debug`, `info`, `warn`, `error`. `LOG_LEVEL` sets the lowest one written (default `info`, any case); `silent` writes nothing, and the tests run that way.
- **Production:** one JSON line per event on stdout, with `level`, `message`, `time` and the event's fields, so Railway can filter: `@level:error`, `@feedId:<id>`. Nothing goes to stderr, since Railway marks every stderr line as an error. Locally the same lines are readable text.
- **Request ids:** every response carries `X-Request-Id`, and every line about that request has the same `requestId`. Railway filter: `@requestId:<id>`. An id the client sends is ignored.
- **Access log:** one line per request when it closes: method, path, status, `durationMs`, the reader's `userId` on signed-in routes, and `aborted` when the client hung up first. Image requests log at `debug`: a page sends one per icon, and Railway drops lines past 500 a second.
- **500s:** logged once by the error handler with the request id, method, path, reader and the error described. 4xx answers aren't logged.
- **Never logged:** SQL values or Postgres messages, query strings (they can carry a private feed token), the password-reset token in `/api/auth/reset-password/<token>` (logged as `:token`), cookies, request headers, request bodies, and full feed URLs (the host only).
- **Errors:** pass `describeError(err)`. As a safety net, the logger also describes any raw `Error` it's given: as the first argument, as a field (up to 4 levels deep in plain objects and arrays) or as a format argument. An error nothing caught is logged described too, then the server exits (`exitOnCrash`), so Bun never prints one whole.

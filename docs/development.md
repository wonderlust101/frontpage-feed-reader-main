# Working on it

Running the project on your machine, its scripts, its tests and its settings. The first steps are in the [README](../README.md#run-it-yourself). Bun is the package manager and script runner everywhere.

## Running everything in Docker

`docker-compose.yml` runs the whole stack locally with hot reload: a **local Postgres 17** container (not Neon), the API (`bun --watch`), and the frontend (`next dev`). `backend/`, `frontend/` and `packages/` are bind-mounted into the containers, so edits on your machine reload immediately. Images build from the repo root so they can see the workspace lockfile and `packages/shared`.

```bash
bun run docker:up                   # build + start (also refreshes container node_modules)
bun run docker:logs                 # follow logs
bun run docker:down                 # stop (docker compose down -v also wipes the database)
docker compose run --rm migrate     # apply new migrations (after editing *.schema.ts, write one first: bun run db:generate)
```

| Service    | URL                                                       | Notes                                                   |
| ---------- | --------------------------------------------------------- | ------------------------------------------------------- |
| `frontend` | http://localhost:3000                                     | `next dev`; calls the API at `http://backend:4000`      |
| `backend`  | http://localhost:4000                                     | `bun --watch`                                           |
| `db`       | `postgres://frontpage:frontpage@localhost:5432/frontpage` | Data persists in the `frontpage_db-data` volume         |
| `mailpit`  | http://localhost:8025                                     | Local test inbox: every email the API sends lands here  |
| `migrate`  | —                                                         | Runs once: `drizzle-kit migrate`, before the API starts |

- **Dependencies:** `node_modules` lives inside the containers, not on the bind mount. After `bun add`, run `bun run docker:up` again to reinstall.
- **Neon stays untouched:** because of the bind mount, `backend/.env` is visible in the containers. Bun runs with `--no-env-file`, and compose sets every database variable explicitly, so the stack only talks to the local Postgres. Keep it that way if you edit `docker-compose.yml`.
- **File names:** the images are built from `backend/Dockerfile.local` and `frontend/Dockerfile.local`. They're named `.local` so Railway keeps building the backend with Railpack instead of picking up a `Dockerfile`.
- **Testing on other devices:** open `http://<your machine's LAN IP>:3000` on a phone or another computer on the same network (`ip -4 addr` shows the IP). `allowedDevOrigins` in `frontend/next.config.ts` lets `192.168.*.*` load the dev scripts; without it the page renders but isn't interactive. It affects `next dev` only. Sign-in calls the API from the browser, so for auth on another device also set `NEXT_PUBLIC_API_URL=http://<LAN IP>:4000` for the frontend and add `http://<LAN IP>:3000` to the backend's `WEB_ORIGIN`. The database and Mailpit answer on this computer only.
- **Stale CSS:** file-change events from the bind mount occasionally don't reach the frontend container, so a CSS edit doesn't show up. `docker restart frontpage-frontend-1` picks it up.

## Running the code outside Docker

Keep the database and the inbox in Docker and run the rest on your machine:

```bash
# The inbox, the database (it starts with the migrations) and its tables
docker compose up -d mailpit
docker compose run --rm migrate

# Then set both database addresses in backend/.env, see below
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local

# The API on :4000, the site on :3000
bun dev
```

In `backend/.env`, set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to `postgres://frontpage:frontpage@localhost:5432/frontpage`. Without an address the API refuses to start. If the whole stack ran in Docker before, run `bun run docker:down` and `rmdir frontend/.next` first: Docker made that folder, so the site can't write to it.

## Scripts (repo root)

| Command                                                     | What it runs                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------- |
| `bun dev`                                                   | Both dev servers in parallel                                                |
| `bun run dev:frontend` / `dev:backend`                      | One dev server                                                              |
| `bun run build`                                             | Production build of the frontend                                            |
| `bun run build:backend`                                     | Type-check the backend (Railway's build step; the backend runs from source) |
| `bun run start:frontend` / `start:backend`                  | Production servers                                                          |
| `bun run typecheck`                                         | Type-check frontend, backend and shared                                     |
| `bun run test`                                              | Backend, frontend and shared tests (`bun test` in each)                     |
| `bun run test:e2e`                                          | Browser tests (Playwright; see Automated tests)                             |
| `bun run test:watch`                                        | Backend tests, re-run on save                                               |
| `bun run lint`                                              | Lint frontend, backend and shared (ESLint, including code layout)           |
| `bun run format`                                            | Format everything: Prettier (CSS, JSON, Markdown…) then `eslint --fix` (TS) |
| `bun run db:generate` / `db:migrate` / `db:studio`          | Drizzle Kit; the last two use the database in `backend/.env` (see Neon)     |
| `bun run seed:guest` / `seed:guest --apply`                 | Show / write what makes `starter_feeds` match the guest catalogue           |
| `bun run backfill:link-only` / `backfill:link-only --apply` | Show / write which stored items have nothing to read (once, after 0015)     |
| `bun run docker:up` / `docker:down` / `docker:logs`         | Local Docker stack (see above)                                              |

You can also `cd frontend` or `cd backend` and use their own scripts directly. To add a dependency, run `bun add <pkg>` **inside** the folder that needs it.

## Testing the API locally

### Automated tests

```bash
bun run test            # from the repo root (or `bun test` inside backend/)
bun run test:watch      # re-run on save
bun run test:live       # opt-in: hit the real curated feeds over the network (weekly on GitHub)
bun run fixtures:feeds  # re-download the curated feed snapshots used by the tests
```

- Tests live in `backend/test/` and use Bun's built-in runner (`bun:test`). No extra dependencies. The folder mirrors `backend/src/` (the test for `src/x/y.ts` is `test/x/y.test.ts`). See [`backend/test/README.md`](../backend/test/README.md) for the layout rules, which `test/structure.test.ts` enforces in CI.
- `startTestApp()` (`backend/test/helpers/test-app.ts`) starts the real app (`createApp`) on a random free port with its own in-memory database, so tests call it with plain `fetch`; `signUp(url)` returns a client that sends a new reader's session cookie. You don't need `bun dev` running.
- Shared tests live in `packages/shared/test/`: every request schema's rules (what each accepts, cleans and refuses) and `isReadableName`. The backend tests only that `parseInput` turns any refusal into a 400.
- Frontend tests live in `frontend/test/` (also `bun:test`, mirroring `frontend/src/`). Most draw a component or a hook in happy-dom and use it as a reader would, with a stand-in for the API that fails on any request the test didn't plan (`stubApi()`). `bun run test` runs all three suites.
- Browser tests live in `frontend/e2e/` (`*.e2e.ts`, Playwright) and cover what `bun test` can't see: scrolling, touch, the keyboard's path, and pages kept for Back, on the landing, in the app and in the welcome. Few on purpose: each asks whether a visitor could get stuck, not whether a detail looks right. All run in Chromium; the ones tagged `EVERY_BROWSER` (scrolling, the keyboard, touch) also in Firefox and WebKit (Safari's engine). Open the landing with `openLanding`, which waits for its last part, and scroll until something has happened, never for a number of seconds: GitHub's machines are slow. `bun run test:e2e` builds the site and serves it on port 3219; it needs no API or database: `frontend/e2e/reader-api.ts` (port 3220) answers for a signed-in reader with one article. Get the browsers once with `cd frontend && bunx playwright install`. CI runs them as their own job, `e2e`.
- WebKit doesn't start on every Linux (Arch lacks the libraries it wants). Run it in Playwright's own image, with the same version as in `frontend/package.json`, while `bun run --cwd frontend start --port 3219` serves a build: `docker run --rm --init --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work:ro" -w /work/frontend mcr.microsoft.com/playwright:v1.66.1-noble npx playwright test --project=webkit --output=/tmp/results`.
- Database tests use `createTestDb()` (`backend/test/helpers/test-db.ts`): an in-memory Postgres (PGlite) built from the committed migrations, so they need no database server. `startFeedServer()` (`backend/test/helpers/feed-server.ts`) is a local fake feed server for fetch and ingestion tests; `serve(path, body)` changes what a path returns between fetches.
- `backend/test/setup.ts` runs before every test file (via `backend/bunfig.toml`). It blanks `DATABASE_URL` and pins `WEB_ORIGIN`, so tests behave the same on every machine and never touch your real Neon database, even though `bun test` auto-loads `backend/.env`.

Template for a new endpoint test, e.g. `backend/test/modules/feeds/feeds.routes.test.ts`:

```ts
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { signUp, startTestApp, type TestApp } from '../../helpers/test-app';

let server: TestApp;
beforeAll(async () => {
    server = await startTestApp();
});
afterAll(async () => {
    await server.close();
});

test('GET /api/feeds signed out → 401', async () => {
    expect((await fetch(`${server.url}/api/feeds`)).status).toBe(401);
});

test('GET /api/feeds signed in returns a list', async () => {
    const reader = await signUp(server.url);
    const res = await reader.get('/api/feeds');
    expect(res.status).toBe(200);
});
```

### Manual requests

Start the backend (`bun run dev:backend`), then call it, e.g. `curl -i http://localhost:4000/api/health`.

## Environment variables

Each project has an `.env.example` (committed) documenting every variable, and a local copy that git ignores:

| Project  | Local file            | Production                                              |
| -------- | --------------------- | ------------------------------------------------------- |
| Backend  | `backend/.env`        | Railway → backend service → **Variables**               |
| Frontend | `frontend/.env.local` | Vercel → Project → **Settings → Environment Variables** |

**Deployment URLs are not variables.** The site and API address, the allowed origin, and the session cookie's domain and prefix for production, staging and local live in one committed map, `packages/shared/src/deployments.ts`. Each side picks its row from what its platform already says:

- the frontend (`next.config.ts`, at build time) from Vercel's `VERCEL_ENV`: production, or staging for every preview,
- the backend (`backend/src/config/env.ts`) from Railway's `RAILWAY_ENVIRONMENT_NAME`: `production` or `staging`.

Anywhere else, Docker and `bun dev` included, gets the local row. A variable that is set still overrides its value. An unknown Vercel or Railway environment stops the build or start rather than falling back to localhost. The dashboards hold only secrets:

- **Backend:** Neon (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`), `AUTH_SECRET`, email (`RESEND_API_KEY`, `EMAIL_FROM`; local-only `MAILPIT_URL`), `GUEST_SERVER_KEY` (below), `NODE_ENV=production`, and optional feed tuning (`FEED_*`). Read and checked at start-up by `backend/src/config/env.ts` (see [Backend modules](architecture.md#backend-modules), Settings). In production the server refuses to start without `RESEND_API_KEY` and `EMAIL_FROM`: sign-ups would get no code, and nothing would say so.
- **Frontend:** only `GUEST_SERVER_KEY` (server-only, never `NEXT_PUBLIC_`). `API_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `AUTH_COOKIE_DOMAIN` and `AUTH_COOKIE_PREFIX` are optional local overrides (`frontend/.env.example`).
- **`GUEST_SERVER_KEY`, the same value on both sides:** the site's server reads every guest's uncached pages from one address, so it sends this key in `X-Guest-Server-Key` and `/api/guest` skips its per-IP limits (300 a minute, 30 for `/discover`) for it. At least 32 random characters. Unset on either side, the limits apply to the server's reads as to anyone's.

Generate production secrets with `openssl rand -base64 32`, and don't reuse your local ones.

### Neon (database)

`backend/` is linked to the Neon project **Frontpage Feed Reader** (`long-mode-29061688`), branch `production`:

- `backend/.neon`: org/project/branch the CLI is linked to (git-ignored by `backend/.gitignore`)
- `backend/neon.ts`: Neon infrastructure-as-code (Postgres only for now; new non-default branches auto-expire after 7 days)
- `backend/.env`: `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct), `NEON_BRANCH`, `NEON_BRANCH_ID` and `NEON_FUNCTION_HOST_SUFFIX`, written by the CLI

The server gives up on a query after 30 seconds (`QUERY_TIMEOUT_MS` in `server.ts`), so a database that goes silent can't stop the feed refresh for good. Migrations and the seed and backfill scripts have no such limit.

Common commands (run inside `backend/`):

```bash
bunx neon@latest deploy                    # apply neon.ts and re-pull env into .env
bunx neon@latest env pull                  # refresh .env from the linked branch
bunx neon@latest checkout dev --create     # work on a throwaway dev branch (switches .env to it)
```

The backend connects with **node-postgres** (`pg`): one shared pool over the pooled `DATABASE_URL`, reused across requests, because the backend is a long-running server. Drizzle Kit migrations use the direct `DATABASE_URL_UNPOOLED`. Change the schema with `bun run db:generate` + `db:migrate`, never with `db:push`: it writes to the database without a migration, so the data steps are skipped and the next deploy's migrations fail.

Without `DATABASE_URL` the backend refuses to start and says so. When the database fails, `/api/health` answers 503 with `error`, so Railway doesn't switch to a deploy that can't reach it, and the details go only to the server log, since the endpoint is public.

## Planning and tracking

Planned work, bugs and open decisions live in Jira, project **FRR** ([open the project](https://sergeiborja.atlassian.net/browse/FRR)), not in Markdown. Each epic follows a part of the challenge spec; dependencies are "blocks" links. Bugs use the Bug issue type; work waiting on a product choice is labelled `decision-needed`. Name branches after the issue (e.g. `feat/FRR-7-reading-experience`) so Jira links them.

A design is worked out in its issue and pull request. These documents describe what came out of it, and why.

**Definition of done**, for every issue:

- Looks right at 1440, 1024, 390 and 320px wide, in light and dark mode, with no horizontal scroll.
- Works with the keyboard alone, with a visible focus ring; one `h1` per page.
- `bun run format:check && bun run typecheck && bun run lint && bun run test` pass, and `bun run --cwd frontend build` succeeds.
- A new endpoint has a route test (`startTestApp()`, signed out and signed in with `signUp()`), its request body as a schema in `packages/shared/src/requests.ts` (parsed with `parseInput`) and its response type in `packages/shared/src/api.ts`, and a typed controller (`ApiRequest<…>`, `Response<…>`).
- Tests and manual checks run against local resources only, never Neon (see [Testing the API locally](#testing-the-api-locally)).

## Ignore files

| File                    | Read by                        | Purpose                                                                                                                                                            |
| ----------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.gitignore`            | Git                            | Dependencies, builds, env files and secrets, IDE files, local AI settings, challenge reference docs                                                                |
| `.claude/settings.json` | Claude Code                    | Local, not committed (`.claude/` is git-ignored): `permissions.deny` stops Claude from reading env files and secrets, or printing them via the Vercel/Railway CLIs |
| `.cursorignore`         | Cursor                         | Hides secrets and generated noise from indexing and AI                                                                                                             |
| `.aiignore`             | JetBrains AI Assistant / Junie | Same list as `.cursorignore`                                                                                                                                       |

The AI ignore lists deliberately **don't** hide `docs/`, `AGENTS.md` or `CLAUDE.md`. Git ignores those, but AI tools need them. GitHub Copilot has no ignore file: configure content exclusion in the repository's GitHub settings.

# Where the code lives

The folders, what belongs in each, and the rules between them.

## Project structure

The repo is a **Bun workspace** with four packages: `frontend/`, `backend/`, `packages/shared/` and `packages/eslint-config/`. Each has its own `package.json`, but there is one `bun.lock` and one (hoisted) `node_modules` at the root. Run `bun install` from the root; add a dependency inside the package that needs it (`cd backend && bun add x`).

`packages/shared` (`@frontpage/shared`) holds code both sides use: the API response types (`api.ts`) and every request body as a Zod schema (`requests.ts`) with its type inferred from it. Backend and frontend import the types the same way (`import type { HealthResponse } from "@frontpage/shared"`), so the API contract is defined once. Only the backend imports the schemas themselves (`@frontpage/shared/requests`): `index.ts` re-exports their types with `export type`, so the browser never loads those schemas. The sign-in and account forms have small ones of their own, in `zod/mini` (`features/auth/schemas.ts`).

```
.
├── packages/
│   ├── shared/               # @frontpage/shared: code used by both sides
│   │   ├── src/api.ts        #   API response types and limits (the backend ↔ frontend contract)
│   │   ├── src/requests.ts   #   request bodies as Zod schemas; their types are inferred and re-exported type-only
│   │   └── test/             #   bun:test tests for the schemas and shared rules
│   └── eslint-config/        # @frontpage/eslint-config: the ESLint Stylistic code style every package lints with
├── frontend/                 # Next.js → Vercel (Root Directory: frontend)
│   ├── vercel.json
│   ├── .env.example
│   ├── test/                 # bun:test tests mirroring src/ file for file (logic, stores, hooks and components); structure.test.ts checks the folder rules
│   └── src/
│       ├── proxy.ts          # sends signed-out visitors from /settings, /discover and /welcome to sign-in
│       ├── app/              # routes, layout, globals.css, icons; code only one route uses sits beside it in _components/, _hooks/, _lib/, _data/, _assets/
│       │   ├── (marketing)/  #   the landing page, /; the home for /help
│       │   ├── (auth)/       #   sign-in, sign-up, verify-email, forgot/reset-password
│       │   ├── (app)/        #   the app shell, shared by readers and guests (each layout and page picks its version from the session cookie): /all, /category/[slug], /feed/[slug], each with [article], /discover (readers only), settings/subscriptions, settings/reading, settings/account; _components/reader-shell.tsx and guest-shell.tsx; _hooks/use-reader-library.ts joins the features
│       │   └── design-system/  # /design-system: the living design system page (_components/sections/ and demos/; demo-only data in _data/)
│       ├── features/         # one folder per backend module (auth, categories, items, pins, preferences, subscriptions), plus guest, discover, welcome and hints; a feature never imports another (lint)
│       │   └── <domain>/     #   components/, hooks/ (every use-*.ts), <domain>-query.ts (browser read), <domain>-server.ts (server read), reader-<domain>.ts (cached list and its reducer), <domain>-errors.ts
│       ├── components/       # shared, feature-agnostic, in four groups: ui/ primitives (the popover and row menus too), brand/ (logo, stickers), feedback/ (toast store, queue and Toast), app-shell/ (shell-context.tsx, the header and the toast; sidebar/, category-list/, search/ and arrange/ for drag and drop)
│       ├── lib/              # app plumbing with no UI: api/ (server.ts, browser.ts), query/ (the reader's query cache), hooks/ (shared hooks), preferences/, breakpoints.ts, routes.ts (paths code uses), failure-message.ts (the offline, no-answer and fallback lines every feature's errors share), store-context.tsx
│       ├── types/            # ambient .d.ts files (env variables, CSS custom properties in style={…})
│       └── styles/           # tokens.css (design tokens), components.css (component layer; what one page alone draws has a stylesheet beside it: landing.css, discover.css, Settings')
├── backend/                  # Express → Railway (built from the repo root)
│   ├── .env.example
│   ├── drizzle.config.ts
│   ├── neon.ts               # Neon infrastructure-as-code (linked via .neon)
│   ├── bunfig.toml           # bun test config (preloads test/setup.ts)
│   ├── data/                 # the guest catalogue as an OPML file, for import tests (the JSON both sides read is in packages/shared/data)
│   ├── test/                 # bun:test tests mirroring src/ (see backend/test/README.md)
│   └── src/
│       ├── server.ts         # composition root: creates the database, auth and app, then starts the server and the background jobs (PORT, graceful shutdown)
│       ├── background.ts     # startBackgroundJobs(): one loop for the feed refresh, the icons and the page summaries
│       ├── server-lifecycle.ts # shutdown(): stop the background jobs and the server, close the database, then exit (1 if closing fails)
│       ├── app.ts            # createApp({ db, auth }): global middleware + mounts module routers
│       ├── middleware/       # shared by all modules: error handling, the auth guard, rate limits and turns
│       │   ├── error-handler.ts      # errorHandler: every thrown error → the standard JSON error body
│       │   ├── not-found-handler.ts  # notFoundHandler: unknown routes → 404
│       │   ├── request-logger.ts     # one log line per request, and its X-Request-Id
│       │   ├── require-auth.ts       # createRequireAuth(auth): 401 without a session; currentUser(res) and currentSessionId(res) in controllers
│       │   ├── rate-limit.ts         # perUserRateLimit and perIpRateLimit: 429 + Retry-After past N requests
│       │   └── in-turn.ts            # inTurn(handler): a reader's writes run two at a time, the rest wait
│       ├── errors.ts         # the error classes thrown by services and lib: HttpError + BadRequestError (400) … GatewayTimeoutError (504)
│       ├── config/env.ts     # the settings: environment variables checked with Zod at start-up
│       ├── modules/          # one folder per feature; each owns its routes, logic and tables
│       │   ├── auth/         #   /api/auth/* (Better Auth; email templates in auth.emails.ts) + "users", "sessions", "accounts", "verifications" tables
│       │   ├── health/       #   GET /api/health (routes → controller)
│       │   ├── feeds/        #   every download (feeds.fetch.ts: per-host limit), ingestion (feeds.ingest.ts, redirects in feeds.merge.ts), health rule (feeds.health.ts), background refresh (feeds.refresh.ts, feeds.backoff.ts; feeds.blurbs.ts reads articles' pages) + "feeds", "starter_feeds" tables
│       │   ├── items/        #   /api/items (routes → controller → validation + cursor → service, read-state writes; read rule and counts in items.queries.ts) + "items", "item_read_states" tables
│       │   ├── categories/   #   /api/categories (routes → controller → validation → service; deleting several and Undo in categories.batch.ts; ownership checks in categories.queries.ts) + "categories" table
│       │   ├── subscriptions/#   /api/subscriptions (routes → controller → validation → service; batch move, remove and restore in subscriptions.batch.ts; following catalogue feeds in subscriptions.catalogue.ts; finding a site's feed in subscriptions.discover.ts; follow check in subscriptions.queries.ts) + "subscriptions" table
│       │   ├── guest/        #   /api/guest (routes → controller → validation → service): the guest catalogue's feeds, articles, counts and Discover answer, no sign-in; the catalogue sync behind `seed:guest` (guest.catalogue.ts)
│       │   ├── images/       #   /api/images (routes → controller → validation → service): article pictures and feed icons through our own server; the icon pass (images.icons.ts) and picture sizes (images.sizes.ts) + "feed_icons", "image_thumbnails", "image_sizes" tables
│       │   ├── pins/         #   /api/pins (routes → controller → service; the pin lock in pins.queries.ts); no table: a pin_position column on "categories" and "subscriptions"
│       │   ├── preferences/  #   "user_preferences" table
│       │   ├── devices/      #   /api/devices (routes → controller → validation → service; a browser's name in devices.name.ts); no table: reads and deletes "sessions"
│       │   ├── email-undo/   #   /api/email-undo (routes → controller): the old address takes the account back; the work is in auth/auth.email-undo.ts
│       │   └── bookmarks/    #   "bookmarks" table
│       ├── db/               # createDatabase() (index.ts), the database clock (time.ts) + schema registry (schema.ts re-exports every module's tables)
│       ├── lib/              # framework-free helpers used across modules: feed/ (fetch, decode, raw-xml scans, normalize, sanitize, text), images/, side-process.ts (slow or hostile work in a process of its own), work-limiter.ts (how many jobs run at once, in all, per host and per visitor), email, logger, slugs and short ids, validation (parseInput, requireId)
│       ├── types/            # backend-only types shared across modules, e.g. api-request.ts (ApiRequest); API types go in packages/shared
│       └── scripts/          # one-off scripts run with `bun src/scripts/<name>.ts` (e.g. seeding)
├── docs/                     # how it works and why (start at the README), and reports/ on feed quality; the challenge's spec, guidance and brief stay local (git-ignored)
├── package.json              # workspace definition + root scripts
├── bun.lock · bunfig.toml    # single lockfile; hoisted node_modules
├── AGENTS.md / CLAUDE.md     # AI collaboration context
└── .gitignore · .cursorignore · .aiignore
```

### Frontend folders

The frontend follows Next.js's "split project files by feature or route": shared code lives outside `app/`, and code only one route uses sits beside that route in private (`_`) folders. Each file lives in the deepest folder that holds every file using it. The same three kinds of folder repeat at every level:

| Level                            | Components                                          | Hooks (`use-*.ts`) | Everything else                       |
| -------------------------------- | --------------------------------------------------- | ------------------ | ------------------------------------- |
| One route (`app/<route>/`)       | `_components/`                                      | `_hooks/`          | `_lib/`, plus `_data/` and `_assets/` |
| One feature (`features/<name>/`) | `components/`                                       | `hooks/`           | the feature's root files              |
| Shared                           | `components/ui`, `brand`, `feedback` or `app-shell` | `lib/hooks/`       | `lib/`                                |

A file that creates a context or a store exports the hook that reads it (`shell-context.tsx` → `useShell`). Lint keeps the layers apart (shared code never imports a feature or a route, and features never import each other); `test/structure.test.ts` checks the rest: hooks in hooks folders, the private folder names, the four `components/` groups, a route's private folders imported only inside it, no file over 450 lines, and a test beside every source file it names.

### Backend modules

Each feature lives in `backend/src/modules/<feature>/`, with files named after the feature:

| File                      | Holds                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<feature>.routes.ts`     | Express `Router`, mounted in `app.ts` (`app.use("/api/<feature>", router)`). Only maps URL + method → controller                                        |
| `<feature>.controller.ts` | HTTP in/out: takes `ApiRequest<Params>` and `Response<ResBody>`, parses the request input, calls the service, sets status/headers. Never catches errors |
| `<feature>.validation.ts` | Backend-only checks: query-string schemas and URL ids (404); request bodies are schemas in `packages/shared/src/requests.ts`                            |
| `<feature>.service.ts`    | Business logic and database queries; controllers call this. Never touches `req`/`res`                                                                   |
| `<feature>.queries.ts`    | What other modules need from this one: ownership checks and shared query pieces. Imports only schemas, `db/`, `errors.ts` and other `*.queries.ts`      |
| `<feature>.schema.ts`     | Drizzle table definitions; **also export it from `src/db/schema.ts`** so drizzle-kit and the db client see it                                           |
| `<feature>.types.ts`      | Types used only inside this module                                                                                                                      |

Requests flow **routes → controller → service**: keep handler bodies out of routes files and HTTP details out of services, so services stay reusable (e.g. by background jobs) and testable without Express. Only create the files a module needs: `health/` has routes + controller; `feeds/` has routes, controller, validation, service, types and its tables, plus `feeds.fetch.ts` (every download), `feeds.ingest.ts` (stores fetched feeds), `feeds.merge.ts` (permanent redirects) and `feeds.health.ts` (the pure feed-health rule). A module may split out a file like this when one file would hold two unrelated jobs.

**Wiring.** Nothing is created when a file is imported. `server.ts` creates the database (`createDatabase`), Better Auth (`createAuth`) and the app (`createApp({ db, auth })`); routers and controllers are functions that receive what they need (`itemsRouter(db, requireAuth)`, `listItemsController(db)`), so tests build the same app on an in-memory database.

**Imports between modules.** A module may import another module's leaf files (`*.schema.ts`, `*.queries.ts`, `*.types.ts`) freely; any other import across modules must flow one way (`subscriptions → feeds`, say, so never `feeds → subscriptions`). `test/structure.test.ts` enforces this, along with no import cycles.

**Errors.** Every API error has the same shape, whatever the status:

```json
{ "error": { "code": "feed_not_found", "message": "Feed not found", "retryable": false } }
```

- Services **throw** the class for the status they mean, from `src/errors.ts`: `BadRequestError` (400), `UnauthorizedError` (401), `NotFoundError` (404), `ConflictError` (409), `PayloadTooLargeError` (413, only for a request body over its limit: `payload_too_large`), `UnprocessableEntityError` (422: something we got but can't use, such as a page that isn't a feed or a feed over 5 MB), `TooManyRequestsError` (429), `BadGatewayError` (502), `GatewayTimeoutError` (504), e.g. `throw new NotFoundError('feed_not_found', 'Feed not found')`. 5xx, 408 and 429 are retryable unless you pass `{ retryable: false }`.
- **One code per situation.** Each kind of record has its own 404 code (`category_not_found`, `feed_not_found`, `subscription_not_found`, `item_not_found`), the same for one that doesn't exist and one that isn't the reader's, so ids can't be probed; `not_found` means the route itself doesn't exist.
- **A method a path doesn't support answers 404 `not_found`** (e.g. `DELETE /api/categories/:id`), like an unknown route. That's Express's default, and HTTP allows it: a 405 must list the allowed methods in an `Allow` header, which would only help someone exploring the API, and the site never sends an unsupported method. Revisit with a second client, like `/api/v1`.
- **Retry headers:** a 429 from our routes carries the standard `Retry-After` and the same value as `X-Retry-After`. New code reads `Retry-After`. `X-Retry-After` stays while Better Auth's own 429s send only that header, so a client can read one name on every route; drop it from our routes once Better Auth sends `Retry-After`.
- Controllers **don't catch**. Express 5 forwards thrown errors to `src/middleware/error-handler.ts`, the only place error JSON is built. Unknown errors become a logged, generic 500.
- **Logs never hold query values.** Every error is logged with `describeError(err)` (`src/lib/error-code.ts`), never raw or as `errorMessage(err)`: a failed query shows only `DrizzleQueryError` and a Postgres error only its SQLSTATE code and table, column and constraint names, so SQL values, Postgres messages and details (emails, tokens) never reach the logs. Better Auth's own log lines go through it too.
- A new kind of error needs no registration: throw the right class with a new code, and add the code to `ApiErrorCode` in `packages/shared/src/api.ts` so the frontend knows it. A new status is a small subclass in `src/errors.ts` (copy one of the others).

**Validation.** Every request is checked with Zod before any service code runs:

- A request body has a schema in `packages/shared/src/requests.ts` (e.g. `createCategoryBody`), with its type inferred from it (`CreateCategoryRequest`). The controller calls `parseInput(createCategoryBody, req.body)`; a failure is a 400 `bad_request` naming the first bad field (`"name: has hidden characters or nothing visible"`), and Zod's issue list never reaches the client. Unknown fields are dropped.
- An id in the URL goes through `requireId` (or a module's `parseCategoryId`, `parseSubscriptionId`): one that can't be a UUID is a 404, the same answer as another reader's id. Every 400 is found before any 404.
- A controller is a factory returning `ApiHandler<ResBody, Params>`: its handler's request is an `ApiRequest<Params>` (body and query are `unknown` until parsed) and its response a `Response<ResBody>` (so `res.json` is checked against the shared type; `ApiHandler<void>` for no body). Lint enforces that controllers pass `req.body`, `req.query` and `req.params` straight to a parse function.
- Shared schemas may trim, lowercase or default a value, never change its type, so the type the frontend sends is the type the backend gets. `index.ts` re-exports their types with `export type` only and the frontend never imports `@frontpage/shared/requests` (both lint-enforced), so the browser never loads them.
- Category names and feed titles need at least one visible character and no control characters (`isReadableName` in `api.ts`, which the forms check too). Postgres also refuses control characters in those columns (CHECK constraints), whatever writes them; lengths and "visible" stay app rules, since they may change.

**Settings.** `src/config/env.ts` reads every environment variable once, at start-up, with a Zod schema (`parseEnv`). A bad value stops the server with every problem listed (`Invalid environment:` then one line each): a number that isn't whole (`PORT=abc`), a tick or timeout of 0, a boolean other than `true` / `false`, an unknown `NODE_ENV`, an `AUTH_URL` with a path. In production it also requires `AUTH_URL`, a `WEB_ORIGIN`, a 32+ character `AUTH_SECRET` and `AUTH_COOKIE_DOMAIN`, and refuses `FEED_ALLOW_LOOPBACK=true`. On Railway these checks always run, and any other `NODE_ENV` is refused, so a forgotten one stops the deploy instead of switching them off. Variables it doesn't know are ignored. A new setting is one line in the schema and one in `.env.example`.

**Security headers.** `helmet` runs first in `createApp`: `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, no framing, and no `X-Powered-By`. They tell browsers how to treat a response; the site's own calls are governed by CORS, which is unchanged, and the resource policy is `same-site` (helmet's default `same-origin` would block the site, another origin on the same site). Tests check the site's credentialed reads and writes still pass, and a browser run (sign up, create, rename and list a category from the site's origin) confirmed it.

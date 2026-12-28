# Frontpage

A customizable RSS/Atom feed reader — a [Frontend Mentor](https://www.frontendmentor.io) Product Challenge. The original challenge brief lives in [`docs/challenge-brief.md`](docs/challenge-brief.md). The guest experience, for the challenge submission, is at `/all`.

## Stack

| Part     | Tech                                                              | Hosted on |
| -------- | ----------------------------------------------------------------- | --------- |
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 | Vercel    |
| Backend  | Express 5 · TypeScript · Bun runtime                              | Railway   |
| Database | Neon Postgres · Drizzle ORM                                       | Neon      |

Bun is the package manager and script runner everywhere.

**Browser support:** Chrome and Edge 117+, Firefox 128+, Safari 17.4+ (`browserslist` in `frontend/package.json`). The code sets these floors: menus use the native popover (Safari 17, Chrome 114), the reader's lists use `Map.groupBy` and `AbortSignal.any` and moving focus uses `checkVisibility` (Safari 17.4, Chrome 117), and Tailwind CSS v4 needs Firefox 128. An older browser still loads the site, but menus or list updates can fail there.

## Project structure

The repo is a **Bun workspace** with four packages: `frontend/`, `backend/`, `packages/shared/` and `packages/eslint-config/`. Each has its own `package.json`, but there is one `bun.lock` and one (hoisted) `node_modules` at the root. Run `bun install` from the root; add a dependency inside the package that needs it (`cd backend && bun add x`).

`packages/shared` (`@frontpage/shared`) holds code both sides use: the API response types (`api.ts`) and every request body as a Zod schema (`requests.ts`) with its type inferred from it. Backend and frontend import the types the same way (`import type { HealthResponse } from "@frontpage/shared"`), so the API contract is defined once. Only the backend imports the schemas themselves (`@frontpage/shared/requests`): `index.ts` re-exports their types with `export type`, so the browser never loads Zod.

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
│       ├── proxy.ts          # sends signed-out visitors from /settings and /discover to sign-in
│       ├── app/              # routes, layout, globals.css, icons; code only one route uses sits beside it in _components/, _hooks/, _lib/, _data/, _assets/
│       │   ├── (marketing)/  #   the landing page, /; the home for /help
│       │   ├── (auth)/       #   sign-in, sign-up, verify-email, forgot/reset-password
│       │   ├── (app)/        #   the app shell, shared by readers and guests (each layout and page picks its version from the session cookie): /all, /category/[slug], /feed/[slug], each with [article], settings/subscriptions, settings/reading, settings/account; _components/reader-shell.tsx and guest-shell.tsx; _hooks/use-reader-library.ts joins the features
│       │   └── design-system/  # /design-system: the living design system page (_components/sections/ and demos/; demo-only data in _data/)
│       ├── features/         # one folder per backend module (auth, categories, items, pins, preferences, subscriptions); a feature never imports another (lint)
│       │   └── <domain>/     #   components/, hooks/ (every use-*.ts), <domain>-query.ts (browser read), <domain>-server.ts (server read), reader-<domain>.ts (cached list and its reducer), <domain>-errors.ts
│       ├── components/       # shared, feature-agnostic, in four groups: ui/ primitives (the popover and row menus too), brand/ (logo, stickers), feedback/ (toast store, queue and Toast), app-shell/ (shell-context.tsx, the header and the toast; sidebar/, category-list/, search/ and arrange/ for drag and drop)
│       ├── lib/              # app plumbing with no UI: api/ (server.ts, browser.ts), query/ (the reader's query cache), hooks/ (shared hooks), preferences/, breakpoints.ts, routes.ts (paths code uses), failure-message.ts (the offline, no-answer and fallback lines every feature's errors share), store-context.tsx
│       ├── types/            # ambient .d.ts files (env variables, CSS custom properties in style={…})
│       └── styles/           # tokens.css (design tokens), components.css (component layer; the landing's is in (marketing)/landing.css)
├── backend/                  # Express → Railway (built from the repo root)
│   ├── .env.example
│   ├── drizzle.config.ts
│   ├── neon.ts               # Neon infrastructure-as-code (linked via .neon)
│   ├── bunfig.toml           # bun test config (preloads test/setup.ts)
│   ├── data/                 # sample feeds (JSON + OPML) for the guest experience
│   ├── test/                 # bun:test tests mirroring src/ (see backend/test/README.md)
│   ├── requests/             # .http files for manual API requests
│   └── src/
│       ├── server.ts         # composition root: creates the database, auth and app, then starts the server and the background feed refresh (PORT, graceful shutdown)
│       ├── server-lifecycle.ts # shutdown(): stop the feed refresh and the server, close the database, then exit (1 if closing fails)
│       ├── app.ts            # createApp({ db, auth }): global middleware + mounts module routers
│       ├── middleware/       # shared by all modules: error handling, the auth guard and rate limits
│       │   ├── error-handler.ts      # errorHandler: every thrown error → the standard JSON error body
│       │   ├── not-found-handler.ts  # notFoundHandler: unknown routes → 404
│       │   ├── require-auth.ts       # createRequireAuth(auth): 401 without a session; currentUser(res) and currentSessionId(res) in controllers
│       │   └── rate-limit.ts         # perUserRateLimit: 429 + Retry-After past N requests per signed-in user
│       ├── errors.ts         # the error classes thrown by services and lib: HttpError + BadRequestError (400) … GatewayTimeoutError (504)
│       ├── config/env.ts     # the settings: environment variables checked with Zod at start-up
│       ├── modules/          # one folder per feature; each owns its routes, logic and tables
│       │   ├── auth/         #   /api/auth/* (Better Auth; email templates in auth.emails.ts) + "users", "sessions", "accounts", "verifications" tables
│       │   ├── health/       #   GET /api/health (routes → controller)
│       │   ├── feeds/        #   GET /api/fetch (routes → controller → validation → service), every download (feeds.fetch.ts: per-host limit), ingestion (feeds.ingest.ts, redirects in feeds.merge.ts), health rule (feeds.health.ts), background refresh (feeds.scheduler.ts, feeds.backoff.ts) + "feeds", "starter_feeds" tables
│       │   ├── items/        #   /api/items (routes → controller → validation + cursor → service, read-state writes; read rule and counts in items.queries.ts) + "items", "item_read_states" tables
│       │   ├── categories/   #   /api/categories (routes → controller → validation → service; ownership checks in categories.queries.ts) + "categories" table
│       │   ├── subscriptions/#   /api/subscriptions (routes → controller → validation → service; batch move, remove and restore in subscriptions.batch.ts; following catalogue feeds in subscriptions.catalogue.ts; follow check in subscriptions.queries.ts) + "subscriptions" table
│       │   ├── guest/        #   /api/guest (routes → controller → validation → service): the guest catalogue's feeds, articles, counts and Discover answer, no sign-in; the catalogue sync behind `seed:guest` (guest.catalogue.ts)
│       │   ├── pins/         #   /api/pins (routes → controller → service; the pin lock in pins.queries.ts); no table: a pin_position column on "categories" and "subscriptions"
│       │   ├── preferences/  #   "user_preferences" table
│       │   ├── devices/      #   /api/devices (routes → controller → validation → service; a browser's name in devices.name.ts); no table: reads and deletes "sessions"
│       │   └── bookmarks/    #   "bookmarks" table
│       ├── db/               # createDatabase() (index.ts), the database clock (time.ts) + schema registry (schema.ts re-exports every module's tables)
│       ├── lib/              # framework-free helpers used across modules: feed/ (fetch, decode, raw-xml scans, normalize, sanitize), email, validation (parseInput, requireId)
│       ├── types/            # backend-only types shared across modules, e.g. api-request.ts (ApiRequest); API types go in packages/shared
│       └── scripts/          # one-off scripts run with `bun src/scripts/<name>.ts` (e.g. seeding)
├── docs/                     # spec, guidance, brief (local, git-ignored); planned work and decisions are in Jira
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

**Imports between modules.** A module may import another module's leaf files (`*.schema.ts`, `*.queries.ts`, `*.types.ts`) freely; any other import across modules must keep them flowing one way (today `items → feeds`, `subscriptions → feeds` and `subscriptions → categories`), never in a loop. `test/structure.test.ts` enforces this, along with no import cycles.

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
- Shared schemas may trim, lowercase or default a value, never change its type, so the type the frontend sends is the type the backend gets. `index.ts` re-exports their types with `export type` only and the frontend never imports `@frontpage/shared/requests` (both lint-enforced), so the browser never loads Zod.
- Category names and feed titles need at least one visible character and no control characters (`isReadableName` in `api.ts`, which the forms check too). Postgres also refuses control characters in those columns (CHECK constraints), whatever writes them; lengths and "visible" stay app rules, since they may change.

**Settings.** `src/config/env.ts` reads every environment variable once, at start-up, with a Zod schema (`parseEnv`). A bad value stops the server with every problem listed (`Invalid environment:` then one line each): a number that isn't whole (`PORT=abc`), a tick or timeout of 0, a boolean other than `true` / `false`, an unknown `NODE_ENV`, an `AUTH_URL` with a path. In production it also requires `AUTH_URL`, a `WEB_ORIGIN`, a 32+ character `AUTH_SECRET` and `AUTH_COOKIE_DOMAIN`, and refuses `FEED_ALLOW_LOOPBACK=true`. Variables it doesn't know are ignored. A new setting is one line in the schema and one in `.env.example`.

**Security headers.** `helmet` runs first in `createApp`: `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, no framing, and no `X-Powered-By`. They tell browsers how to treat a response; the site's own calls are governed by CORS, which is unchanged, and the resource policy is `same-site` (helmet's default `same-origin` would block the site, another origin on the same site). Tests check the site's credentialed reads and writes still pass, and a browser run (sign up, create, rename and list a category from the site's origin) confirmed it.

The sample feeds live in `backend/data/` because only the backend reads them.

### Code style

ESLint formats TypeScript (`.ts`, `.tsx`, `.mjs`) with ESLint Stylistic (`packages/eslint-config`); Prettier formats everything else (CSS, JSON, Markdown, YAML). `bun run format` runs both, and `bun run lint` fails on any layout the formatter would change. Prettier skips TS files because it would pull a brace-free `if` body up onto the `if` line. The backend and `packages/shared` also run typescript-eslint's recommended rules (syntax-only: the backend's TypeScript 7 has no JS API for type-aware rules), and backend `src/` warns past complexity 20, nesting depth 3, 5 parameters or 400 lines, limits set above today's code so they only flag new outliers.

**Layout:**

- Braces are optional for a single statement. Without braces, the body goes on the next line, indented. Use braces for several statements, every branch of an `if`/`else` chain, and wherever leaving them out reads worse.
- A blank line separates steps: after imports and groups of declarations, around `if`/`for`/`while`/`switch`/`try`, and before `return` (the linter enforces these). Inside a component, group the hooks, the derived values, the handlers and the JSX, and leave a blank line between large JSX sections.
- Prefer early returns to nesting, and `if`/`else` to nested ternaries.

<!-- prettier-ignore -->
```ts
if (!user)
    return null;

for (const item of items)
    processItem(item);
```

**File order, top to bottom:**

1. Purpose comment, if the file needs one (see Comments), then a blank line
2. Imports
3. Types
4. Constants, then module state (`let` variables, caches)
5. Exported functions, the file's main one first
6. Private helpers, in the order the functions above call them

You meet a file's main function first and read down into the details. Write helpers as `function` declarations, not `const helper = () => …`: functions are hoisted, so a constant near the top (like `const ISO = pattern(…)` in `dates.ts`) can use a helper defined further down. Test files are the exception: their setup and helpers go above the tests.

**Types and names** (backend and `packages/shared`, lint-enforced where marked):

- Object shapes are `interface`s (lint, the frontend too); `type` is for unions, function types and types derived from others (`ReturnType<…>`, `z.infer<…>`). An interface that adds to another `extends` it instead of `A & {…}`.
- Every exported backend function declares its return type (lint). `createAuth` is the one exception: its type follows Better Auth's config.
- A function that does something starts with a verb (`readCache`, `classifyInsertConflict`); one that returns a value may be named for it (`itemsRouter`, `categoryNotFoundError`). Booleans read as yes/no (`isTooLargeToUndo`, `canKeepPins`).
- Several arguments of the same kind, or a bare `true` / `false`, go in an options object (`fetchForIngest(db, url, stored, { now, manual })`).
- async/await throughout; no `.then()` chains.

All three packages compile with the same strict checks (`strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`), and the frontend turns on `typedRoutes`, so every link's path is checked against the real routes.

**Comments.** A comment says _why_, not _what_, and names come first: if code needs a comment to be understood, rename the variable or extract a named constant instead (`MAX_OFFSET_HOURS = 14`, not `14 // max offset`). Roadmap notes and to-dos go in Jira, not in comments.

In the **backend**, every function has TSDoc, and lint enforces it (`eslint-plugin-jsdoc`):

<!-- prettier-ignore -->
```ts
/**
 * One sentence from the caller's view: what it does or returns.
 *
 * @remarks Only a rule the caller must know that the signature can't show (lock order, side effects, limits).
 * @param userId - The signed-in reader; every query is scoped to them.
 * @returns What comes back, including when it's null or empty.
 * @throws {NotFoundError} `category_not_found` (404) when the category isn't the reader's.
 * @example
 * truncate('The quick brown fox jumps', 12) // → 'The quick…'
 */
```

- **Every function** gets a block: function declarations, top-level arrow functions, classes and their constructors, in `src/` and `test/helpers/`. A handler returned by a controller factory is documented on the factory (`@returns The handler; it answers with …`).
- `@param` for every parameter, without a type (TypeScript has it); `@returns` unless it returns nothing; `@throws {Class}` with the code and status for every error thrown on purpose; `@example` only where a format isn't obvious, and every example must be true. No blank line between tags.
- **Other comments only when they're necessary**, that is, when a careful reader would otherwise make a mistake the code can't stop: a security reason, a lock or concurrency rule, a library, runtime or database quirk being worked around, or a number whose source isn't in the code. A file header stays only for a rule every function in the file follows (e.g. the lock order in `items.read-state.ts`); otherwise it goes into the TSDoc of the function it describes.
- **Tables:** a `/** */` line above each `pgTable(...)` saying what the table is for (two for complex tables), and on a column only when its meaning isn't in its name.

The **frontend** and `packages/shared` keep `//` comments: 0–2 lines at the top of a file, one line on a function when its name doesn't say what a caller needs, and a one-line _why_ next to a regex, a workaround or an accessibility decision. `frontend/test/structure.test.ts` checks the file-top limit.

**Editor setup:** run ESLint's fix on save for TS and restrict Prettier to the other files. WebStorm: Settings → Prettier → "Run for files" `**/*.{css,json,md,yml,yaml,html}`, and Settings → ESLint → "Run eslint --fix on save". VS Code: `"editor.codeActionsOnSave": { "source.fixAll.eslint": "explicit" }`, with Prettier as the formatter only for those file types.

## Planning and tracking

Planned work, bugs and open decisions live in Jira, project **FRR** ([open the project](https://sergeiborja.atlassian.net/browse/FRR)), not in Markdown. Each epic follows a part of the challenge spec; dependencies are "blocks" links. Bugs use the Bug issue type; work waiting on a product choice is labelled `decision-needed`. Name branches after the issue (e.g. `feat/FRR-7-reading-experience`) so Jira links them.

Design decisions are recorded in the issue and its pull request, not in Markdown files.

**Definition of done**, for every issue:

- Looks right at 1440, 1024, 390 and 320px wide, in light and dark mode, with no horizontal scroll.
- Works with the keyboard alone, with a visible focus ring; one `h1` per page.
- `bun run format:check && bun run typecheck && bun run lint && bun run test` pass, and `bun run --cwd frontend build` succeeds.
- A new endpoint has a route test (`startTestApp()`, signed out and signed in with `signUp()`), its request body as a schema in `packages/shared/src/requests.ts` (parsed with `parseInput`) and its response type in `packages/shared/src/api.ts`, and a typed controller (`ApiRequest<…>`, `Response<…>`).
- Tests and manual checks run against local resources only, never Neon (see "Testing the API locally").

## Getting started

```bash
bun install                                  # installs every workspace package from the root
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
bun dev                                      # backend :4000 + frontend :3000 in parallel
```

Open http://localhost:3000. The page shows the API and database status.

### Running everything in Docker

`docker-compose.yml` runs the whole stack locally with hot reload: a **local Postgres 17** container (not Neon), the API (`bun --watch`), and the frontend (`next dev`). `backend/`, `frontend/` and `packages/` are bind-mounted into the containers, so edits on your machine reload immediately. Images build from the repo root so they can see the workspace lockfile and `packages/shared`.

```bash
bun run docker:up                   # build + start (also refreshes container node_modules)
bun run docker:logs                 # follow logs
bun run docker:down                 # stop (docker compose down -v also wipes the database)
docker compose run --rm migrate     # re-sync the Drizzle schema after editing *.schema.ts
```

| Service    | URL                                                       | Notes                                                                   |
| ---------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `frontend` | http://localhost:3000                                     | `next dev`; calls the API at `http://backend:4000`                      |
| `backend`  | http://localhost:4000                                     | `bun --watch`                                                           |
| `db`       | `postgres://frontpage:frontpage@localhost:5432/frontpage` | Data persists in the `frontpage_db-data` volume                         |
| `mailpit`  | http://localhost:8025                                     | Local test inbox: every email the API sends lands here                  |
| `migrate`  | —                                                         | One-shot `drizzle-kit push` that syncs the schema before the API starts |

- **Dependencies:** `node_modules` lives inside the containers, not on the bind mount. After `bun add`, run `bun run docker:up` again to reinstall.
- **Neon stays untouched:** because of the bind mount, `backend/.env` is visible in the containers. Bun runs with `--no-env-file`, and compose sets every database variable explicitly, so the stack only talks to the local Postgres. Keep it that way if you edit `docker-compose.yml`.
- **File names:** the images are built from `backend/Dockerfile.local` and `frontend/Dockerfile.local`. They're named `.local` so Railway keeps building the backend with Railpack instead of picking up a `Dockerfile`.
- **Testing on other devices:** open `http://<your machine's LAN IP>:3000` on a phone or another computer on the same network (`ip -4 addr` shows the IP). `allowedDevOrigins` in `frontend/next.config.ts` lets `192.168.*.*` load the dev scripts; without it the page renders but isn't interactive. It affects `next dev` only. Sign-in calls the API from the browser, so for auth on another device also set `NEXT_PUBLIC_API_URL=http://<LAN IP>:4000` for the frontend and add `http://<LAN IP>:3000` to the backend's `WEB_ORIGIN`.
- **Stale CSS:** file-change events from the bind mount occasionally don't reach the frontend container, so a CSS edit doesn't show up. `docker restart frontpage-frontend-1` picks it up.

## Design system

The living reference is **`/design-system`** (`frontend/src/app/design-system/`): every token and component, working, in both themes. Tokens are in `frontend/src/styles/tokens.css`, component CSS in `components.css` (the landing page's own in `app/(marketing)/landing.css` and Discover's in `app/(app)/discover/discover.css`, so no other page waits for them), and Tailwind's theme mapping plus the type-role, `rule-t`/`rule-b` and focus rules in `src/app/globals.css`.

Decisions worth knowing before changing it:

- **Type leads, color maps.** Bricolage Grotesque for anything scanned, Onest for reading. Color has one job: Lemon (`#ffd000`, the same in both themes) is Frontpage's own, and seven vivid fields (Coral, Sky, Leaf, Lilac, Tangerine, Aqua, Rose) mark categories. Ink text on every field is 7.5:1 or better. No shadows, no gradients.
- **Category colors are the reader's choice.** Any category can take any field, several can share one, and a new category starts on **No color**, a neutral stone field that behaves exactly like the others. Guests' choices are kept in `localStorage` (`frontpage-category-fields`, via `useCategoryFields` in `features/categories/hooks/use-category-fields.ts`); signed-in users will need a color column on `categories`. In the reader the article's category is the one colour (the line under its byline and the trail's dot); the list's "In {list}" window and "Next in {list}" are ink, so Front Page’s Lemon never meets a category's colour there.
- **Every color is written once** with `light-dark()`; the theme switch only sets `color-scheme`. Fields keep their full color in dark mode.
- **Lemon means go; the slab means press.** The primary button is Lemon, one per action context, a solid block: a 2px ink edge on a 3px side (`shadow-block`), ink in light and, in dark, the button's own colour in shadow (an ink side would vanish on charcoal); the deep-red confirm shares it. Under a pointer it lifts onto 4px and pressing sinks it flat; menus, dialogs and toasts keep the 2px `shadow-slab`, the one other shadow there is; a disabled one gives up its Lemon. Error red is status (text, edges and the soft diamond icon) and fills only a destructive dialog's confirm. Everything pressable shows the hand cursor again (a base rule in `globals.css`; Tailwind 4 dropped it from buttons).
- **On is Lemon; a dialog's main button comes first.** Segments, switches and the Unread capsule fill Lemon when on, each with a cue beyond colour (an inner ring or a check). Every dialog's buttons share `components/ui/action-row.ts`: the main one first in the code (on top on phones), Cancel taking focus in a confirm. Unknown addresses (`app/not-found.tsx`) and a failed root layout (`app/global-error.tsx`, which never shows the error's message) use the reader's error page frame, `PageNotice`.
- **Round means category, square means feed.** A category's (and Front Page’s) list header opens with a round `CategorySticker` in its field at -8°, with a paper glint outlined in ink (dropped where the sticker carries an icon, Front Page and Uncategorized, and in high contrast and forced colours); the title's counts sit under it, and one toolbar follows: the Unread filter and the layout, then Mark N as read at the end; a feed's page keeps its square `FeedSticker`. A feed sticker leans by its `seed`, the article's id wherever an article is shown, so it leans the same in the list, the card and the reader (six tilts, nothing stored). A card has no box at rest: under a pointer its picture rises onto the slab as its title underlines. A day's unread count is bold text after its date ("Friday, Dec 11 · 7 unread").
- **A status you only see is one pill; an empty list is a sticker run-off.** `components/ui/status-pill.tsx` is the outlined pill, tilted -2° with a disc for its mark, for every status that is only seen: Copied over an article's ⋯ for two seconds (announced "Link copied"; no toast), Missing on a gone article, a feed's broken or quiet label on its rule. It is hidden from assistive tech, so the same words are always said beside it. A list with nothing unread says so in its header's counts line ("All caught up · 214 articles"); the sidebar has no caught-up mark of its own. An empty list is left-aligned text beside a run-off of the page's stickers (never in its own colour); a calm one (caught up, all filed, waiting) a peeled sheet with its pill. The toast sits on the slab: done leads with a round Lemon sticker and keeps its timer line; an error takes a red edge and waits.
- **Motion is quiet where you read, snappy where you work, springy where you play.** Curves are tokens (`--ease-out`; `--ease-spring` and `--spring-press` for Play only). Buttons, capsules and menu items press in; the read dot shrinks as it fades, counts roll, status pills stamp on; the layout switcher's Lemon slides (`layout-switcher.tsx`). Dialogs grow in and shrink out, toasts rise, a dropped chip lands where it was let go, and rows that come and go slide the rest into place (`lib/hooks/use-row-motion.ts`, data changes only). Pages arrive from `app/(app)/template.tsx` once their content lands (Next streams it in after the page's frame): lists fade and rise 8px, articles slide 24px; Add feed's screens slide and its height glides (`use-screen-motion.ts`). Stickers on empty and calm lists and the sign-in panel are pressed on, a pill or two stamps on, and reaching zero unread stamps "All caught up" and hops the logo's dot. Only arrivals move, so nothing holds up a click; under reduced motion everything fades instead.
- **Accessibility is designed in, not bolted on.** Two-tone focus rings (ink outline over a ground halo) that show on any field, while text inputs thicken their own edge instead; a high-contrast tier (system `prefers-contrast` or the reader settings) that raises supporting text to 7:1 and thickens rules; forced-colors fallbacks; 44px hit areas on small controls; state never shown by color alone (check marks, line styles, labels).
- **Readers tune the column.** Text size (90, 100, 125, 150 or 200%), line height, reading width, density, typeface, theme, contrast and motion are reader settings (on `/design-system` for now; their home in the app comes later). Text size scales the whole page, not only the column, through `--text-scale`, so the shell holds up at 200%. They are saved in `localStorage` and copied onto `<html>` as data attributes before the first paint, and again when another tab changes them (one list in `src/lib/preferences/saved-preferences.ts`); `tokens.css` maps them to CSS custom properties. Motion Reduced does exactly what the device's reduced-motion setting does: a new `prefers-reduced-motion` CSS block needs its `:where(:root[data-motion='reduce'])` twin in the same layer (`frontend/test/styles/components.test.ts` checks), and JS asks `isMotionReduced()` (`src/lib/preferences/reduced-motion.ts`), never the media query.
- **The app shell is a header over a sidebar.** The header holds the sections, the current category and search; the 20rem sidebar holds the categories and collapses away (`[`). Both frame the lighter workspace you read in, and the selected category's color shows in its row, the header and the title. Search is a Ctrl/Cmd + K palette.
- **Quiet, consistent edges.** 1.5px ink for controls and the rule that opens a list; a 1px `fill-edge` hairline (ink at 40%) inside small color fills so pale fields keep an edge; hover never changes an element's size.

- **One set of health words.** They come from one place, `feedStatus().pill` (`app/(app)/_lib/feed-status.ts`): "Can't reach", "Address broken", "Stopped working" and "Quiet lately". `HealthMark` takes the words as its label (the add-feed card's quiet feed passes "Quiet since June", so it says it once).
- **One set of health symbols.** A broken feed is the `error` icon wherever it shows (`HealthMark` in the byline and Settings, the sidebar row, the page rule's pill), a quiet one is `quiet`, a working one `healthy`. Only the problem box's own tab, headline and chip say "Can't reach" with `cloud-off`.
- **A broken feed shows where you already are.** In the article byline, as an alert glyph after the name on the feed's sidebar row and on a folded category's row (the words in its tooltip and for screen readers; a red cross there read as "remove"), as a "N feeds need attention" line on Front Page, and as the problem box on the feed's page.
- **The problem box leads with what to do.** `feedStatus()` gives each broken feed a main action (`primary`) and says whether a new address may help (`offersNewAddress`). Retry leads while it may help; **Add new address…** leads when it can't, and opens the add-feed dialog with the feed's site filled in and selected (Settings can't edit a feed's address, so the fix is a new feed, then unsubscribing from the old one); **Manage in Settings** leads only for a passing problem the server stopped retrying. "Open website ↗" shows only where Add new address… doesn't. The main action comes first in the code: on top on phones, on the right from 34em.

    | The feed                                                                                         | Main action        | Then                                                                 |
    | ------------------------------------------------------------------------------------------------ | ------------------ | -------------------------------------------------------------------- |
    | Failing, and Retry may fix it (a timeout, no connection, a 5xx, a broken feed body, a slow-down) | Retry              | Manage in Settings, Open website ↗ (http and https sites only)       |
    | Failing, Retry offered, but a new address may help too (a retryable 403)                         | Retry              | Manage in Settings, Add new address…                                 |
    | Stopped working, or the address is broken, Retry offered                                         | Retry              | Manage in Settings, Add new address…, Unsubscribe…                   |
    | A passing problem the server stopped retrying                                                    | Manage in Settings | Add new address…                                                     |
    | Retry can't help (not a feed, gone, too big, blocked, private, refused)                          | Add new address…   | Manage in Settings, Unsubscribe… (stopped working or address broken) |

- **A new address can replace the broken feed.** From the problem box, the add-feed dialog shows a ticked "Replace {feed}" box under the address; once the new feed is added, the card says "Replaces {feed} when you close this." The dialog only records the choice (the card's Undo cancels it; an already-followed or refused address records none), and the reader shell runs it after the dialog closes (`app/(app)/_lib/replace-feed.ts`), so the "Unsubscribed" toast and its Undo are reachable outside the modal. Only if the unsubscribe succeeds, Start reading wasn't chosen and you're still on the old feed's page does it move to the new feed's page and focus its heading. Past 500 read marks the server can't undo it, and the toast says so.
- **Answers take their line's place.** Retry's answer and the offline strip's "Reconnect, then try again." are stacked in the same grid cell as the line they replace (every child `col-start-1 row-start-1`), with, in the problem box, an invisible copy of the longest answer holding the height, so neither box moves or keeps an empty band. The live line is never hidden, so each answer is read.
- **A recovered feed keeps its box for the visit.** When Retry brings a feed back, "This feed is back." takes the box's place over an invisible, inert copy of the broken box (folded or open as it was, with no ids or live region), and the page rule keeps its pill's line the same way, so nothing below moves. The next visit has no box.
- **A quiet feed says nothing is broken.** A feed that works but hasn't posted for a while shows a slim note in the offline strip's shape: "Nothing is broken." and why, with "Manage in Settings". Settings marks it "Quiet lately" in the Feeds and All items views, but the "Needs attention" filter leaves it out.
- **Phones fold the box's details.** Below the box's 34em the two columns fold behind "Why, and what to do", so the dates and the actions come up within the first screen; from 34em they always show.
- **"Manage in Settings" highlights, it doesn't select.** It opens the Feeds view with the feed's row tinted, centred and its "⋯" focused, nothing ticked and the toolbar kept; the tint goes once focus leaves the row, or on a tick, search, sort, filter or view change.
- **Rows read time first.** In every density the time sits on its own line above the title (on touch, a linked row's time ends in a ↗). Under the title the byline is a stack: the feed line (sticker and name), then a health line if the feed has one, then the category line; a long category name wraps flush left under its dot. The byline lets taps through to the title link, so tapping a feed name opens the article; only the category link is its own click (the feed name can't be text-selected in rows). Compact differs from comfortable only by spacing and by dropping the excerpt (and, on wide rows, padding the byline clear of the sticker). From 34em the rows keep their time column, with the title and the stacked byline beside it.
- **From 60em the byline gets its own column.** A list 60em or wider (1280 with the sidebar closed, 1920 open; 1280 and 1440 with it open stay stacked) puts the byline in a 15rem column on the right, beside the title and excerpt, and the "Open" sticker moves to its left. The title column stays 26em or more in its own text size. A feed's own page has no byline, so it keeps the stack (`has-[[data-byline]:not(:empty)]`); the skeleton shares the row's classes. At 1440×900 with the sidebar closed, a screen holds about 6.9 rows in comfortable and 10.8 in compact, against 4.7 and 7.8 stacked (what 1440 with the sidebar open shows).
- **Load more loads itself.** The list's end button loads the next page as it nears the viewport and still works as a button. A failed load stops the auto-loading until you press Try again. While the button has keyboard focus it waits for Enter, so tabbing onto it doesn't load, and the first new row takes focus.
- **An open list says when it is missing articles.** While a reader's list is on screen, the sidebar's counts are read again every 15 minutes, about as often as the server collects feeds (`useArticleCheck`; never while the tab is hidden or a write is saving). When the reader's articles have grown in number, the list's first page is read once on the side and compared (`useNewArticles`), and "Show 5 New Articles" comes up: on the first day's line, or at the foot of the screen on a phone and where large text leaves no room beside the day. Show puts the new ones in their places with no further request, keeps what was loaded, and marks each New until it is read (each one, not a line under them: articles sort by when they were published, so a new one can land below an older one). The list never moves by itself, and nothing here makes the server fetch a feed. × keeps the button away until that list is read again. That side read takes 100 articles, not a page: a late one can belong well down the list. One further down than the list is loaded takes the list as far as the side read goes, so Show puts in as many as it says. A list loaded further than that ends where the side read does and loads on from there, so "Mark all as read" never covers an article nobody was told of. What a list knows of its new articles lives in the reader's nav store (`listNews`), not in the page: opening an article takes the page away. "Mark N as Read" leaves out the articles still behind the button, since marking leaves them unread, and Ctrl K offers Show while the button is up. The page read on the side has a query key of its own, `new-items`, not one under `items`: there, "Mark all as read" could take its newer time and mark articles nobody has seen.
- **A list opened from a link is as fresh as its count.** A link to a list, or search jumping to one, marks it out of date (`useOpenFresh`), so it is read again as it shows, or at once if it is already on screen. Back is left alone: its list keeps the reader's place.

### Type scale and the text-size check

- **Sizes come only from the tokens**, defined in `frontend/src/styles/tokens.css` and mapped to utilities in `frontend/src/app/globals.css`: `text-meta|small|ui|field|body|title|headline|display|specimen` and `type-*`. Each slides from its phone size (390px and below) to its desktop size (1440px and up) and is multiplied by `--text-scale`. An `em` size relative to a component is fine too.
- **Phone floors hold at the default text size** (meta 14px, UI and small 15px, body 16px, title 18px, headline 24px). A reader who picks 90% has chosen smaller text.
- **Fields use `text-field`**, never less than 16px, so iOS doesn't zoom on focus. The search palette's field reads at body size through `.palette-input`, held at 16px the same way.
- **List components lay out by container, in `em`** (the day's `<ul>` is `@container`), so their breakpoints follow the reader's text size. Don't add `sm:` layouts to new list work.
- **Before a PR that touches type or layout,** run the matrix: 320, 390, 1024 and 1440px, reader text at 100% and 200%, browser text at 16, 24 and 32px (DevTools "Font size", or CDP `Page.setFontSizes`). No sideways scroll, nothing clipped.
- **CI enforces the token rules** (`frontend/test/structure.test.ts`, `describe('type')`). The matrix is a manual or scripted check.

## Auth

Accounts use [Better Auth](https://www.better-auth.com) on the backend (`backend/src/modules/auth/`) and its React client on the frontend (`frontend/src/features/auth/`).

| Route                            | What it does                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/sign-in`                       | Email and password. `?next=` (same-site paths only) says where to go after; `?reset=1` greets a reader back from a password reset and fills in their email                            |
| `/sign-up`                       | Name, email and password, then `/verify-email`                                                                                                                                        |
| `/verify-email`                  | The 6-digit code from the email (it asks for the address first when no code was sent yet); the right code signs the reader in and opens `/all`; signed-in readers can do it later     |
| `/forgot-password`               | Emails a reset link; always answers the same, so it never reveals who has an account                                                                                                  |
| `/reset-password`                | Opened from the link: choose a new password (the API then signs every session out)                                                                                                    |
| `/settings/account`              | Signed in: the name, email and whether it is verified, changing the password, the reader's devices (sign out one or all), deleting the account                                        |
| `/`                              | The landing page, with the three ways in (sign in, sign up, guest)                                                                                                                    |
| `/all`, `/category/…`, `/feed/…` | Readers and guests share these addresses (and `…/<article>`) inside the app shell; a guest, with no session cookie, gets the 97-feed catalogue (see Guest mode)                       |
| `/discover`                      | Signed in: the catalogue's feeds by mood (see Discover)                                                                                                                               |
| `/signed-out`                    | Where an invalid session goes (`?next=` says where): it ends the session through the API's sign-out, then loads `next` as a guest; a second visit within 10 s goes to sign-in instead |

Decisions worth knowing:

- **The browser calls the API directly, on a shared domain.** The site is `https://www.readfrontpage.com` (Vercel) and the API `https://api.readfrontpage.com` (Railway). Being subdomains of one site, they can share the session cookie: the API sets it for all of `readfrontpage.com` (`AUTH_COOKIE_DOMAIN`), so `src/proxy.ts` and `requireUser` on the site see it. `authClient` calls `NEXT_PUBLIC_API_URL` with credentials; CORS allows `WEB_ORIGIN`, caches preflights for 2 hours and exposes `Retry-After` and `X-Retry-After` (the wait shown after too many tries; our routes send both, Better Auth only `X-Retry-After`). Locally, `localhost:3000` and `:4000` already share cookies, since cookies ignore the port. With no proxy in between, Railway's edge sees each reader, so Better Auth reads their IP from `X-Real-IP` and every reader gets their own rate limits. Session checks (`/get-session`) are never rate-limited: signed-in pages make them from Vercel's servers, which share a few IPs.
- **A Content Security Policy guards every page outside development.** `next.config.ts` sends it with the other security headers. Everything the app loads is on its own site, and the browser calls only one other origin, the API, so the policy allows `'self'` plus the API origin for requests (`connect-src`): scripts from other sites, requests to any other site, forms posting elsewhere, a planted `<base>` tag and framing are all blocked. It is a fixed header rather than per-request nonces, because nonces need every page rendered on each request, which would switch off the static shells Cache Components prerenders. Those shells carry inline Next scripts, so `script-src` keeps `'unsafe-inline'`, and `style-src` does too for React's `style={…}` attributes. The dev server (`next dev`) sends no policy at all, so dev tools and scripts injected while working (such as the design detector's overlay) can load; every build sends it. It never allows eval, so Zod runs `jitless` (`features/auth/schemas.ts`). A new third-party script, font, image host or API origin must be added to the policy, or the browser blocks it.
- **Two checks guard signed-in pages.** `src/proxy.ts` guards only `/settings` and `/discover` (the rest of the app is shared with guests) and only looks for the session cookie, so signed-out visitors loading a page never see it flash (a click from a page left open after the session ended may show the loading skeleton for a moment first); `requireUser` (`features/auth/require-user.ts`) asks the API whether the session is valid, inside `<Suspense>` as Cache Components requires. If the API can't answer, the page shows its `error.tsx` (a temporary placeholder) instead of treating the reader as signed out. If the cookie is there but the session is invalid, the page sends the visitor through `/signed-out?next=…`, and a browser 401 ends the session the same way.
- **Signing in or out starts the page afresh.** The proxy skips prefetch requests (its matcher's `missing` headers): a link prefetched while signed out would otherwise keep the redirect to `/sign-in`, and Next would replay it after sign-in. Sign-in and email verification land with a full page load (`lib/full-page-load.ts`), as sign-out and an expired session do, so nothing cached while signed out, and no previous reader's hidden pages, survive.
- **Forms** use React Hook Form with the Zod schemas in `features/auth/schemas.ts`; `auth-errors.ts` turns Better Auth's error codes into one sentence each. Signing in, signing up and resetting a password clear it after a failure, and it is never put back; changing a password clears only a wrong current one, so a lost connection never means typing both again. Every form also has `method="post"`: before React takes over (a slow connection, a script that failed to load), the browser submits the form itself, and without it that would put the password in the URL, and from there in history and server logs.
- **Settings › Account is where a reader changes who they are** (`app/(app)/settings/account/`): one row per fact, each edited where it sits. Changing the password asks for the current one but not for a recent sign-in, because knowing it is the proof (FRR-39). Changing the password and deleting the account share 10 tries at it in 5 minutes per reader (`auth.routes.ts`), and `/verify-password`, Better Auth's other way to check it, is switched off.
- **Devices have an API of their own** (`backend/src/modules/devices/`), not Better Auth's. Its list refuses sessions over a day old, and we leave that switch (`freshAge`) on: deleting the account doesn't lean on it, because it always asks for the password. That list also sends the browser every session's token and raw user agent. Ours sends what a row shows. A browser's name is only ever one from Bowser's own lists, because a user agent is any text its sender likes.
- **One session per browser.** When a browser that already has a session is given a new one (signing in again, switching accounts, confirming the email), the old one ends (`hooks.after` in `auth.service.ts`). It would otherwise be listed as another device for up to 30 days.
- **The Account page says whose it is.** Saving the name, changing the password, deleting the account and every devices request carry `?reader=`, the id of the reader the page shows. When somebody else has signed in since, in another tab of the same browser, the API answers 401 (`requireShownReader`) and the page loads afresh, instead of changing their account and saying it worked. An address that Better Auth would read differently from our router (`/api/auth/./delete-user`) answers 404, because it would otherwise skip these checks (`requireSameAddress` in `auth.routes.ts`).
- **Deleting an account** happens inside Better Auth's `beforeDelete` hook, not in a module of our own: `deleteReader` (`auth.deletion.ts`) removes the reader's unused codes, reset links and user row in one transaction, and everything else of theirs cascades, so a failure halfway leaves the account whole. Only the call that removed the user sends the goodbye email (to a verified address), not the library's `afterDelete` hook, so two tabs deleting at once send one.
- **What a user record accepts is checked on the record, not per route** (`checkUser` in `auth.service.ts`, through Better Auth's database hooks): a readable name of up to 100 characters, and no picture, which every session check would load.
- **The signed-in reader is in the query cache** (`useSessionUser`). It starts from the server's session read and is never requested, so a saved name shows in the header, on the Settings home and on the Account page at once.
- **Email verification is by 6-digit code, and optional.** Sign-up emails a code (Better Auth's email-OTP plugin, codes stored hashed, 10 minutes, 3 tries); the right code verifies the email and signs the reader in. Unverified readers can still sign in ("Do this later"). The plugin's other code flows (sign-in, password reset and email change by code) are switched off. Password and code limits live once in `packages/shared/src/auth.ts`.

### Testing auth emails with Mailpit

Without `RESEND_API_KEY`, nothing reaches a real inbox. Outside production the backend sends every email to **Mailpit**, a local test inbox, when `MAILPIT_URL` is set (Docker sets it); otherwise it prints the email to its console. Production never uses Mailpit.

1. `bun run docker:up`, then open `http://localhost:3000/sign-up` and create an account.
2. Open Mailpit at `http://localhost:8025`, copy the 6-digit code, and enter it: you land on `/all`, signed in and verified.
3. For a password reset, use `http://localhost:3000/forgot-password`, open the link from Mailpit (it lands on `/reset-password`), and set a new password. Opening the same link again shows the expired state.

Running with `bun dev` instead of Docker: start only Mailpit with `docker compose up -d mailpit`, and set `MAILPIT_URL=http://localhost:8025` in `backend/.env` (the local URLs come from `deployments.ts`). Reset links open on the API, which sends the reader on to `http://localhost:3000/reset-password`.

Every email uses one branded template (`backend/src/lib/email-template.ts`, HTML plus plain text). Besides the code and the reset link, a verified reader gets a "Password changed" notice after a reset or a change in the app, and a goodbye when they delete their account. To see them all without signing up: `bun run --cwd backend email:preview` sends each one, with sample data, to Mailpit; `--to <inbox> --site <public site>` sends them to a real inbox through Resend instead (needs `RESEND_API_KEY` and `EMAIL_FROM`; the images load from `--site`, so it must be a deployment anyone can reach). The images live in `frontend/public/brand/email/` and are redrawn with `bun run --cwd frontend email:art`; sent emails keep loading them, so new sticker wording takes a new file name.

## Feed ingestion

`ingestFeed(db, url)` (`backend/src/modules/feeds/feeds.ingest.ts`) fetches one feed and stores it: one `feeds` row per URL, one `items` row per `(feed_id, guid)`. The scheduler, subscribing and manual retry all go through it; `GET /api/fetch` stays a preview that stores nothing.

- **Only changes are written.** Before writing, it reads the stored `content_hash` of the fetched items (a SHA-256 of every stored field) and sends only new or edited items, in one `INSERT … ON CONFLICT`. An unchanged feed sends no item rows, so the database isn't asked to rewrite up to 500 articles and their search index on every fetch. An edited article keeps its `id` and `first_seen_at`, so it never looks new again; articles that drop out of the feed are kept.
- **The fetch runs outside the transaction**, so a slow feed never holds one open. Every database write of one ingest runs in a single transaction.
- **Fetch bookkeeping:** every fetch sets `last_fetched_at`. A success (a 304 counts) sets `last_success_at`, resets `consecutive_failures` and clears the last error. A failure records the error code, message and upstream status and adds one to `consecutive_failures`, as a single atomic update. Both set `next_fetch_at` (see [Background refresh](#background-refresh)); a busy host (429 from our own limit) records nothing. A URL we don't store yet whose first fetch fails stores nothing: the caller gets the error.
- **Feed URLs are at most 2048 characters**, typed (`invalid_url`) or redirected to (`blocked_url`): `feeds.url` has a unique index, and a longer URL wouldn't fit in its index row, so storing it would fail as a 500.
- **Permanent redirects** (301 or 308 on every hop) on the same site (the same hostname, ignoring a leading `www.`) move `feeds.url`. If another feed already has the new URL, the two are merged: items, subscriptions, bookmarks, read states and the starter-feed entry move onto that feed (its own copy wins where both have one), and the old row is deleted. A permanent redirect to another site changes nothing stored: the feed keeps its URL and follows the redirect on each fetch. The feed's server decides where it redirects, so otherwise a reader could add a feed from their own server, point it at a popular feed, and merge their articles into it.
- **Summaries come from the first real paragraph** (`lib/feed/normalize.ts`): the description, else the content, skipping section headings, link-only lines, a short kicker, a leading label or byline ("EXCLUSIVE:", "by Maria Popova."), a copy of the title, an image caption (`media:description`) and stubs ("See what's new."). A sentence or label most of a fetch's summaries share is dropped (`lib/feed/repeats.ts`).
- **The preview flag** (`hasFullContent`) is false for content that ends in a cut ("…", "[…]") or a "read more" link, or that is under 1,500 characters and not at least 20% longer than the description; with no description, under 300 characters. An item the feed sends only as a description is judged on it: whole from 1,500 characters. In a feed of previews (80% of 5 or more items), an item only a little longer than the previews is one too, unless the feed marks every preview's cut: then an item without the mark is whole.
- **Theme clutter is dropped at ingest** by class name (sharing buttons, related posts, newsletter forms, recipe-card buttons, KaTeX's hidden MathML), and each fetch stores the blocks most of its articles share (`feeds.repeated_blocks`) for the reader to drop.
- **Trying it by hand:** `docker compose run --rm --no-deps backend bun run ingest:feed <url>` ingests one feed into the local Docker database and prints what changed. The script refuses any database host but `localhost` or `db`, so it can't write to Neon.

## Background refresh

`backend/src/modules/feeds/feeds.scheduler.ts` keeps stored feeds fresh without a reader waiting. It runs inside the API server (`server.ts` starts it) on Railway and in Docker. On the host it is off unless `FEED_REFRESH_ENABLED=true`, because `bun dev` there loads `backend/.env`, which points at Neon.

- **Bursts, not a steady tick.** Every `FEED_REFRESH_TICK_MINUTES` (15) a burst refreshes every feed due before the next burst, then the scheduler sleeps. Between bursts nothing queries the database, so Neon can scale to zero; a query every minute would keep its compute awake around the clock. A feed can be fetched up to one tick early, so a healthy feed is refreshed about every 15 minutes.
- **Only feeds someone reads.** A burst takes feeds with a subscription or a `starter_feeds` row (the guest catalog). A feed nobody follows any more stays stored but isn't fetched; subscribing to it again fetches it if its last success is over 15 minutes old.
- **Claims make it safe to run twice.** A worker takes one due feed at a time with `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED) RETURNING`, which also moves that feed's `next_fetch_at` just past the burst's window. While a deploy briefly runs the old and new server side by side, each feed is still fetched once, and a feed whose fetch never finished (a crash, or a busy host) comes back next burst. A burst also skips feeds it has already fetched: with jitter, a refreshed feed can be due again inside the window.
- **One slow feed never holds up the others.** Five workers run at once, each feed takes at most the 10-second fetch timeout, and each feed is ingested in its own short transaction with the fetch outside it (an item's `first_seen_at` is its transaction's start time, so long transactions would let "mark all as read" cover items no reader has seen yet).
- **Backoff.** Every delay gets ±10% jitter so feeds drift apart, and none is longer than 24 hours, so even a dead feed is checked daily and recovers by itself. "Dead" stays derived from the fetch columns, not stored (`subscriptions.health.ts`). A reader's manual retry records its result but never counts toward the backoff, so one reader's clicks can't push the refresh back for everyone following the feed.

    | After                                                                         | Next fetch in                       |
    | ----------------------------------------------------------------------------- | ----------------------------------- |
    | A success or a 304                                                            | 15 min (`FEED_MIN_REFETCH_MINUTES`) |
    | A temporary failure (5xx, 408, 429, timeout, dropped connection)              | 30 min, 1 h, 2 h, 4 h … 24 h        |
    | A permanent failure (other 4xx, not a feed, too large, unknown host, blocked) | 6 h, 12 h, 24 h                     |

- **After each burst, two smaller passes.** The icon pass (`images.icons.ts`, half a tick at most) looks for the icons of followed and guest catalog feeds not checked in 7 days. The page summary pass (`feeds.blurbs.ts`, a quarter tick at most) gives items whose feed sent no usable summary (Hacker News, Hugging Face) the description their article's page gives for link previews: up to 30 items first seen in the last 7 days, 3 at a time, the first 256 KB of each page. What the pass finds is a row's excerpt only: the reader never shows text read from the page. An item whose feed sent nothing to read (`items.is_link_only`, from `lib/feed/nothing-to-read.ts`) opens its site from the list instead of the reader. Each item is stamped in `items.page_checked_at` when claimed, so its page is read once; one the pass didn't reach is unstamped for the next. Neither pass touches a feed's health.
- **Logs:** one summary line per burst that found work. A failing feed logs its id, host and error code, never its full URL, which can carry a private token.
- **Shutdown:** SIGTERM stops claiming at once and waits for the burst in progress before the database closes. If the process is killed first, the unfinished transaction rolls back and the claim brings the feed back next burst.

## Logging

The backend logs through one pino logger (`backend/src/config/logger.ts`, built by `lib/logger.ts`). `no-console` is a lint error in `backend/src/`, except the CLI scripts in `src/scripts/`.

- **Levels:** `debug`, `info`, `warn`, `error`. `LOG_LEVEL` sets the lowest one written (default `info`, any case); `silent` writes nothing, and the tests run that way.
- **Production:** one JSON line per event on stdout, with `level`, `message`, `time` and the event's fields, so Railway can filter: `@level:error`, `@feedId:<id>`. Nothing goes to stderr, since Railway marks every stderr line as an error. Locally the same lines are readable text.
- **Request ids:** every response carries `X-Request-Id`, and every line about that request has the same `requestId`. Railway filter: `@requestId:<id>`. An id the client sends is ignored.
- **Access log:** one line per request when it closes: method, path, status, `durationMs`, the reader's `userId` on signed-in routes, and `aborted` when the client hung up first. Image requests log at `debug`: a page sends one per icon, and Railway drops lines past 500 a second.
- **500s:** logged once by the error handler with the request id, method, path, reader and the error described. 4xx answers aren't logged.
- **Never logged:** SQL values or Postgres messages, query strings (`/api/fetch?url=…` can carry a private feed token), the password-reset token in `/api/auth/reset-password/<token>` (logged as `:token`), cookies, request headers, request bodies, and full feed URLs (the host only).
- **Errors:** pass `describeError(err)`. As a safety net, the logger also describes any raw `Error` it's given: as the first argument, as a field (up to 4 levels deep in plain objects and arrays) or as a format argument. An error nothing caught is logged described too, then the server exits (`exitOnCrash`), so Bun never prints one whole.

## Fetch limits

Every feed download, whether a preview, a subscribe or ingestion, goes through `fetchUpstream()` (`backend/src/modules/feeds/feeds.fetch.ts`), so these limits apply to all of them:

- **Per feed host, at most 2 downloads at once, started at least 1 second apart** (`FEED_HOST_MAX_CONCURRENT`, `FEED_HOST_MIN_INTERVAL_MS`; `backend/src/lib/feed/host-limiter.ts`), so a burst of feeds on one site never floods it. A download waits up to 5 seconds for a slot; if none frees up, the request answers 429 `rate_limited` with `Retry-After: 5`, and nothing is recorded against the feed, since the feed didn't fail. The host is the one in the URL we ask for: a redirect to another host isn't limited separately.
- **`GET /api/fetch` needs a session and allows 30 calls per reader per 10 minutes**, like subscribing. It makes the server download any URL the caller names, so left public it was a free fetch proxy. Per-IP limits would have kept it open to guests, but nothing in the site calls it today, so sign-in is the simpler and safer choice. Its responses are `Cache-Control: private`, so shared caches never keep a signed-in answer.
- **The `/api/fetch` cache keeps at most 50 URLs, and only feeds up to 512 KB** (`feeds.service.ts`), so its memory stays around 50 MB at worst. A bigger feed is answered but downloaded in full each time.
- Both limits live in the server's memory: they reset on restart, which is enough for the one Railway server.

## Items API

`backend/src/modules/items/` serves a signed-in reader's articles: a page of a list, the sidebar counts, and one article for the reader view.

- **Pages use a cursor, not an offset.** Each page ends with `nextCursor`, which marks where it stopped (its last item's sort time and id). The next page asks for "the items after this one", so page 50 costs the same as page 1, and marking items read while scrolling never skips or repeats one. `nextCursor` is null exactly when there is nothing more.
- **No query sorts all of a reader's articles.** For each followed feed, a `LATERAL` subquery reads only that feed's next page from the `items_feed_id_sort_at_idx` index; the outer query keeps the best page of those. A reader with 100 feeds reads at most 100 × (page size + 1) rows.
- **The cursor keeps microseconds.** Postgres stores times to the microsecond and a JS `Date` only to the millisecond, so the cursor's time is read from Postgres as text and sent back as text. Rounding it would skip items that share a millisecond.
- **One read rule.** An item is read if the reader marked it, either way; otherwise if it was first seen before their subscription's `read_cutoff` ("mark all as read"). Lists, counts and the single item all use the same SQL fragment (`IS_READ` in `items.service.ts`), so the unread numbers always match the unread lists.
- **A new feed doesn't bury the reader.** Subscribing sets the subscription's `read_cutoff` to Postgres's `now()` and marks its newest 10 articles unread (exceptions in `item_read_states`), in one transaction, so adding a blog with a long back catalogue adds at most 10 unread. Asking for several catalogue feeds at once (`POST /api/subscriptions/catalogue`) marks 3 of each instead. A cutoff alone can't do it: a feed's first fetch stores every article with the same `first_seen_at`. A remove's Undo keeps the subscription's old cutoff and marks.
- **Only the reader's data.** Every query starts from the reader's own subscriptions, so another reader's feeds, categories and read marks never appear. A feed, category or article that isn't theirs gets the same 404 as one that doesn't exist. Because rows only come from their subscriptions, a non-empty page already proves a feed or category filter is theirs: only an empty page runs the extra ownership check.
- **Opening an article doesn't mark it read.** Marking read and unread is a separate API.
- **An article of a feed the reader doesn't follow** comes from the public guest API, as these endpoints only answer for followed feeds. Its page (`/discover/…`) keeps those answers in a query cache of its own, apart from the reader's lists, and sends a read mark only if the reader follows the feed.
- **The article is cleaned as it is read** (`lib/feed/article-cleanup.ts`, from `prepareArticleHtml`), so a fix reaches stored articles too: the feed's sign-off and "read more" links at the end (a link back to the article, a "published on <site>" note even when run into the text, a closing run of "Tag:" or "Points:" lines), a byline at the start that names the author shown above the article, a journal's "Published online: …; doi:" line, related-link lists at either edge, "Read:" lines, clutter lines ("Advertisement", "Share"), a paragraph repeated right after itself, a heading's link to its own section and the feed's repeated blocks. The last block and blocks with images stay, so an article is never emptied; a body left with no text opens with the summary. An embedded tweet or Reddit post keeps its text and gets a card to the post.

## Addresses

Pages are named with words, not ids: `/all`, `/category/tech-news`, `/feed/the-verge`, and an article as its list plus its short id (`/feed/the-verge/x7Kp2mQa`). An article opened from Discover is at `/discover/<feed>/<short id>`, for signed-in readers: the feed's slug is the catalogue's there, which a feed of the reader's own may also have under `/feed`.

- **Slugs** name categories and feeds. A category's comes from its name, a feed's from the title the reader sees (their custom title, else the feed's own). Lowercase `a–z`, `0–9` and single dashes, at most 60 characters (`slugify` in `packages/shared/src/slug.ts`). When one of the reader's own already has it, the next gets `-2`, `-3` …. They are unique per reader, and `uncategorized` is kept for the Uncategorized page.
- **Slugs follow renames,** and the old one is simply not found: no history is kept. A feed renaming itself upstream never changes the reader's slug. Guest feeds take theirs from the catalogue title (the 97 titles give 97 slugs; a test checks it).
- **Short ids** name articles: 8 random base58 characters (no `0 O I l`), made on insert by the column's default and never changed, not even when the article is edited. 58^8 is about 128 trillion, so a clash is rare; when one happens the unique index refuses it and the insert runs again with fresh ids, at most three times (`retryOnClash` in `lib/error-code.ts`).
- **UUIDs stay the identity.** Caches, device storage and every request body use ids. Only three reads also accept the new forms: `GET /api/categories/:id` (an id or a slug) and `GET /api/items/:id` and `GET /api/guest/items/:id` (an id or a short id). Changes always take the id.
- **Existing rows** got their slugs and short ids from migration 0016, which fills them while it adds the columns: there is no script to run.

## Guest catalogue

The feeds a signed-out visitor can try live in one file, `packages/shared/data/frontpage-sample-feeds.json` (categories, then feeds in order). The frontend and backend read it through `@frontpage/shared/catalogue`; the database holds it as `starter_feeds` rows, which the refresher fetches like any followed feed and `/api/guest` serves. Each feed has a `rank` (1 is the best in its category). `MOODS` in `catalogue.ts` lists each mood's categories in the order Discover shows them; it is the only place that ties a category to a mood, so a new category goes there too.

- **Discover.** `GET /api/guest/discover` (`guest.discover.ts`) gives the categories in the moods' order, feeds by rank, with stories from the last 30 days. A feed with 5 failed checks in a row is left out, so the next in rank leads. A card's story is picked from the feed's newest 6: a photo and a summary first, then a summary, then the newest.
- **Seed after every edit.** `bun run seed:guest` prints the database host and what would change (new feeds, starter rows to write, rows to remove) and writes nothing; `bun run seed:guest --apply` prints the same, then writes it in one transaction. Run it on local, staging and production whenever the JSON changes. It never deletes a feed or its articles, only starter rows.
- **Icons.** The icon pass finds a feed's icon on its site. A feed whose site refuses the reader, or whose icon is tiny or hard to recognize, gets an `iconUrl` in the JSON instead (its official profile picture, say); the pass tries that first and stores its own copy.
- **Final URLs only.** Feeds match by exact URL, and a refresh moves a feed that permanently redirects (301/308) to its new address, so a catalogue URL that redirects would be planned as a new feed on every run. Put the address it ends at in the JSON; `bun run test:live` fails on one that permanently redirects.

## Discover

`/discover` shows readers the catalogue's feeds, grouped by mood, so they can see what a feed writes before they follow it. It is the second section: the header has a tab for it from lg, the drawer a row below that, and the page itself both, side by side.

- **The page needs an account, its data doesn't.** The page awaits `requireUser` first, then reads the public `GET /api/guest/discover` through Next's cache (`features/discover/discover-server.ts`), the same answer for every reader for a minute.
- **Nothing in the header moves.** Guests have one section and no tabs, but their header and the loading shell keep the tabs' room (`tabRoom` in `shell-header.tsx`), as the header's end keeps a guest's, so search stays where it is when a reader's shell arrives.
- **No sidebar.** Its place, at its width, is for the list of categories, so Discover's feeds line up with the front page's list. The drawer keeps the reader's own list.

## Guest mode

Signed-out visitors open `/all` and read the guest catalogue (97 feeds in 16 categories) with no sign-in. Readers and guests share the pages (`/all`, `/category/<slug>`, `/feed/<slug>`, and their `…/<article>` pages); the session cookie picks which shell loads.

- **What a guest gets.** The category sidebar, lists in all three layouts, the reader, search and the last 30 days of articles. A feed with nothing in that window shows the "Quiet lately" state. A list ends with an offer of what an account adds once every article in it is loaded (an empty list shows none), and every article has it after its "Next in …"; a guest's ⋯ menus say the same in one line.
- **Where the data comes from.** The public `/api/guest` endpoints (API table below). The site's server caches each page's first articles (`'use cache'`); everything else is read by the browser without cookies, so a guest request never touches a session. `GUEST_SERVER_KEY` (Environment variables) lets the server past the endpoints' per-IP limit.
- **Read state stays on the device.** Read marks and "mark all read" cut-offs are in `localStorage` (`frontpage-guest-read-marks`); an article is unread when it first appeared after the cut-off that applies to it (the first visit minus 24 hours, or a later "mark all read"), unless a mark says otherwise. Marks older than 30 days are dropped.
- **Layouts stay on the device too.** Each page's layout is in the `frontpage-guest-layouts` cookie (a year, the newest 60 pages) so the server draws a page's first paint in its layout; category colours are in `localStorage`. Clearing site data resets all of it.
- **What an account adds.** Following any site with RSS, your own categories (rename, pin, reorder), and read marks and layouts that follow you to every device.
- **If a session ends.** An invalid session goes through `/signed-out` back to the same address as a guest, with a toast offering Sign in.

## Batch actions

The Settings page moves and removes many feeds, and deletes many categories, in one request each (`POST /api/categories/delete`, `PUT /api/subscriptions/category`, `POST /api/subscriptions/delete`).

- **All or nothing, except Undo.** A batch runs in one transaction: if any id isn't the reader's, the answer is 404 and nothing changes. Undo (`…/restore`) is the exception: it puts back what it can and names the rest in `failed` with the reason, because one category whose name was taken since shouldn't block the others.
- **One lock order.** Every write that locks several rows locks categories before subscriptions, and subscriptions in feed order (`ORDER BY feed_id … FOR UPDATE`). Two requests that lock the same rows in opposite orders would each wait for the other (a deadlock), and Postgres would cancel one of them with a 500. A move locks its target category with `FOR KEY SHARE`, so the category can't be deleted halfway through; a rename isn't blocked.
- **Following catalogue feeds fetches nothing.** `POST /api/subscriptions/catalogue` only takes feeds in `starter_feeds`, whose articles the refresher keeps stored, and puts each in the reader's category named after its topic. One reader's follows take turns, behind a per-reader advisory lock that undoing a category delete takes too (after the pin lock, before any row), so a double press finds what the first one added. Subscribing by address and creating or renaming a category don't take it: a clash with one of those on a unique index runs the follow again (`retryOnClash`).
- **Undo is held by the client and checked again.** A delete answers with what it removed; the client posts it back unchanged to undo. The server checks every field again and only ever writes the reader's own rows: a category that isn't theirs becomes Uncategorized, and read marks only go back on the feeds being restored. Restoring categories goes from the highest position to the lowest (two that share a position: the most recent delete first), so several come back in their original order.
- **Undo sizes are capped.** Every undo holds at most 500 entries (`MAX_UNDO_ENTRIES`); past that the answer has no undo. JSON bodies are limited to 100 KB, except `POST /api/subscriptions/restore`, whose largest undo is about half a megabyte and which takes up to 1 MB. The limit is per route because the body is read before sign-in is checked.

## Scripts (repo root)

| Command                                                        | What it runs                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `bun dev`                                                      | Both dev servers in parallel                                                |
| `bun run dev:frontend` / `dev:backend`                         | One dev server                                                              |
| `bun run build`                                                | Production build of the frontend                                            |
| `bun run build:backend`                                        | Type-check the backend (Railway's build step; the backend runs from source) |
| `bun run start:frontend` / `start:backend`                     | Production servers                                                          |
| `bun run typecheck`                                            | Type-check frontend, backend and shared                                     |
| `bun run test`                                                 | Backend, frontend and shared tests (`bun test` in each)                     |
| `bun run test:e2e`                                             | Browser tests of the landing (Playwright; see Automated tests)              |
| `bun run test:watch`                                           | Backend tests, re-run on save                                               |
| `bun run lint`                                                 | Lint frontend, backend and shared (ESLint, including code layout)           |
| `bun run format`                                               | Format everything: Prettier (CSS, JSON, Markdown…) then `eslint --fix` (TS) |
| `bun run db:generate` / `db:migrate` / `db:push` / `db:studio` | Drizzle Kit (backend)                                                       |
| `bun run seed:guest` / `seed:guest --apply`                    | Show / write what makes `starter_feeds` match the guest catalogue           |
| `bun run backfill:link-only` / `backfill:link-only --apply`    | Show / write which stored items have nothing to read (once, after 0015)     |
| `bun run docker:up` / `docker:down` / `docker:logs`            | Local Docker stack (see above)                                              |

You can also `cd frontend` or `cd backend` and use their own scripts directly. To add a dependency, run `bun add <pkg>` **inside** the folder that needs it.

## Testing the API locally

### Automated tests

```bash
bun run test            # from the repo root (or `bun test` inside backend/)
bun run test:watch      # re-run on save
bun run test:live       # opt-in: hit the real curated feeds over the network
bun run fixtures:feeds  # re-download the curated feed snapshots used by the tests
```

- Tests live in `backend/test/` and use Bun's built-in runner (`bun:test`). No extra dependencies. The folder mirrors `backend/src/` (the test for `src/x/y.ts` is `test/x/y.test.ts`). See [`backend/test/README.md`](backend/test/README.md) for the layout rules, which `test/structure.test.ts` enforces in CI.
- `startTestApp()` (`backend/test/helpers/test-app.ts`) starts the real app (`createApp`) on a random free port with its own in-memory database, so tests call it with plain `fetch`; `signUp(url)` returns a client that sends a new reader's session cookie. You don't need `bun dev` running.
- Shared tests live in `packages/shared/test/`: every request schema's rules (what each accepts, cleans and refuses) and `isReadableName`. The backend tests only that `parseInput` turns any refusal into a 400.
- Frontend tests live in `frontend/test/` (also `bun:test`, mirroring `frontend/src/`) and cover pure logic: the auth form schemas, the post-sign-in redirect guard, the error messages, the auth request wrapper, the email hand-off storage and the sign-in greeting. `bun run test` runs all three suites.
- Browser tests live in `frontend/e2e/` (`*.e2e.ts`, Playwright) and cover what `bun test` can't see. Few on purpose: each asks whether a visitor could get stuck, not whether a detail looks right. All run in Chromium; the ones tagged `EVERY_BROWSER` (scrolling, the keyboard, touch) also in Firefox and WebKit (Safari's engine). Open the landing with `openLanding`, which waits for its last part, and scroll until something has happened, never for a number of seconds: GitHub's machines are slow. `bun run test:e2e` builds the site and serves it on port 3219; it needs no API or database. Get the browsers once with `cd frontend && bunx playwright install`. CI runs them as their own job, `e2e`.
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

- **Backend:** Neon (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`), `AUTH_SECRET`, email (`RESEND_API_KEY`, `EMAIL_FROM`; local-only `MAILPIT_URL`), `GUEST_SERVER_KEY` (below), `NODE_ENV=production`, and optional feed tuning (`FEED_*`). Read and checked at start-up by `backend/src/config/env.ts` (see Backend modules › Settings).
- **Frontend:** only `GUEST_SERVER_KEY` (server-only, never `NEXT_PUBLIC_`). `API_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` and `AUTH_COOKIE_PREFIX` are optional local overrides (`frontend/.env.example`).
- **`GUEST_SERVER_KEY`, the same value on both sides:** the site's server reads every guest's uncached pages from one address, so it sends this key in `X-Guest-Server-Key` and `/api/guest` skips its per-IP limits (300 a minute, 30 for `/discover`) for it. At least 32 random characters. Unset on either side, the limits apply to the server's reads as to anyone's.

Generate production secrets with `openssl rand -base64 32`, and don't reuse your local ones.

### Neon (database)

`backend/` is linked to the Neon project **Frontpage Feed Reader** (`long-mode-29061688`), branch `production`:

- `backend/.neon`: org/project/branch the CLI is linked to (git-ignored by `backend/.gitignore`)
- `backend/neon.ts`: Neon infrastructure-as-code (Postgres only for now; new non-default branches auto-expire after 7 days)
- `backend/.env`: `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct), `NEON_BRANCH`, `NEON_BRANCH_ID` and `NEON_FUNCTION_HOST_SUFFIX`, written by the CLI

Common commands (run inside `backend/`):

```bash
bunx neon@latest deploy                    # apply neon.ts and re-pull env into .env
bunx neon@latest env pull                  # refresh .env from the linked branch
bunx neon@latest checkout dev --create     # work on a throwaway dev branch (switches .env to it)
```

The backend connects with **node-postgres** (`pg`): one shared pool over the pooled `DATABASE_URL`, reused across requests, because the backend is a long-running server. Drizzle Kit migrations use the direct `DATABASE_URL_UNPOOLED`. Push the schema with `bun run db:push` (or `db:generate` + `db:migrate`).

Without `DATABASE_URL` the backend refuses to start and says so. When the database fails, `/api/health` reports `error` and the details go only to the server log, since the endpoint is public.

## Deploying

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

3. **Variables:** only `NODE_ENV=production`, `AUTH_SECRET`, `GUEST_SERVER_KEY`, the database URLs and the email settings. The URLs come from the environment's row in `deployments.ts`; Railway's environment must be named `production` (or `staging`). Don't set `WEB_ORIGIN`, `AUTH_URL`, `AUTH_COOKIE_DOMAIN` or `AUTH_COOKIE_PREFIX` unless you mean to override the map; a stale one wins over it. The API refuses to start in production without `AUTH_SECRET` and a resolved `AUTH_URL`, `WEB_ORIGIN` and `AUTH_COOKIE_DOMAIN`.

### Frontend → Vercel

1. Vercel → **Add New → Project** → import this repo.
2. Set **Root Directory** to `frontend`, and keep **Include files outside the root directory in the Build Step** enabled (Settings → Build and Deployment), so the build can see `packages/shared` and the root `bun.lock`. Next.js is detected; `frontend/vercel.json` pins the Bun install and build commands. `bun install` run inside `frontend/` installs from the workspace root.
3. **Domains** (Settings → Domains): add `www.readfrontpage.com`, and `readfrontpage.com` redirecting to it, so the site has one origin.
4. **Environment Variables:** only `GUEST_SERVER_KEY` (see Environment variables). `next.config.ts` reads `VERCEL_ENV` at build time and fixes the production or staging URLs into the build (the browser bundle and the CSP's `connect-src`). Keep **Automatically expose System Environment Variables** on (the default), and remove any old `API_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` or `AUTH_COOKIE_PREFIX`, since a set variable overrides the map.

To skip Vercel builds for backend-only commits, add an `ignoreCommand` to `frontend/vercel.json` that also watches the shared code: `git diff --quiet HEAD^ HEAD -- . ../packages ../package.json ../bun.lock`.

**Releasing to `main`:** set `GUEST_SERVER_KEY` to one new random value (`openssl rand -base64 32`) on both Vercel (Production) and Railway (production), and a different one on staging's pair. After the migrations run, run `bun run seed:guest --apply` against production (dry run first), or the guest pages stay empty. After migration 0015, run `bun run backfill:link-only --apply` once on each database (dry run first): items still in their feed get the flag on their next refresh, older ones only from it. Without it nothing breaks; older link-only rows open the reader, which says where the article is. Migrate while no feed refresh is running: adding the columns takes a brief lock on `items`. Migration 0016 fills every category's and subscription's slug and every item's short id itself (about 150 ms for 6,500 items); migrate it while no feed refresh is running too.

### Staging (auth on a preview)

Sign-in doesn't work on `*.vercel.app` preview addresses: they aren't on `readfrontpage.com`, so the browser drops the API's cookie. Ordinary previews are still fine for layout and signed-out pages. To test auth before production, merge into a `staging` branch, which deploys a full pair on the domain:

|                                                | Production                                              | Staging                                                                         |
| ---------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Site (Vercel)                                  | `www.readfrontpage.com`                                 | `staging.readfrontpage.com` (Settings → Domains, Git branch `staging`)          |
| API (Railway)                                  | `api.readfrontpage.com`                                 | `api.staging.readfrontpage.com` (a staging environment on the `staging` branch) |
| URLs, allowed origin, cookie domain and prefix | the `production` row of `deployments.ts`                | the `staging` row (picked automatically; nothing to set)                        |
| Railway environment name                       | `production`                                            | `staging`                                                                       |
| Railway variables                              | `NODE_ENV=production`, its own secrets, database, email | `NODE_ENV=production`, different secrets, a Neon staging branch, email          |
| Vercel variables                               | `GUEST_SERVER_KEY` (Production)                         | `GUEST_SERVER_KEY` (Preview: every preview, `staging` included)                 |
| Vercel Deployment Protection                   | n/a                                                     | turn **Vercel Authentication** off for previews, or only your team can open it  |

**`GUEST_SERVER_KEY` on staging first:** before releasing to `main`, set one random value (`openssl rand -base64 32`) on staging's Railway environment and the same value on Vercel's Preview variables, redeploy both, and check a guest page on `staging.readfrontpage.com` loads. Production then gets its own, different value (Releasing to `main`). "Secrets" in the table means `AUTH_SECRET` and `GUEST_SERVER_KEY`.

Keep `NODE_ENV=production` on staging so it enforces the same startup checks and full rate limits. The API sits under `staging.` so its cookie covers only the staging hosts. The cookie prefix is needed because production's cookie, set for all of `readfrontpage.com`, also reaches `staging.`.

**Cloudflare DNS:** CNAMEs for `staging` (to Vercel) and `api.staging` (to Railway), plus the production `www`, root and `api` records, all **DNS only** (grey cloud). A proxied API record would put Cloudflare's IP in `X-Real-IP` and share one rate limit among everyone, and Cloudflare's free certificate doesn't cover proxied two-level names like `api.staging`.

## Ignore files

| File                    | Read by                        | Purpose                                                                                                                                                            |
| ----------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.gitignore`            | Git                            | Dependencies, builds, env files and secrets, IDE files, local AI settings, challenge reference docs                                                                |
| `.claude/settings.json` | Claude Code                    | Local, not committed (`.claude/` is git-ignored): `permissions.deny` stops Claude from reading env files and secrets, or printing them via the Vercel/Railway CLIs |
| `.cursorignore`         | Cursor                         | Hides secrets and generated noise from indexing and AI                                                                                                             |
| `.aiignore`             | JetBrains AI Assistant / Junie | Same list as `.cursorignore`                                                                                                                                       |

The AI ignore lists deliberately **don't** hide `docs/`, `AGENTS.md` or `CLAUDE.md`. Git ignores those, but AI tools need them. GitHub Copilot has no ignore file: configure content exclusion in the repository's GitHub settings.

## Pins

A reader pins categories and feeds to the top of the sidebar, as one ordered list (`POST /api/pins`, `POST /api/pins/delete`, `PUT /api/pins/order`).

- **A pin lives on its row.** `categories.pin_position` and `subscriptions.pin_position` (null = not pinned; lowest first, ties by type then id) share one numbering, so there is no pins table to keep in step: deleting a category or unfollowing a feed unpins it, and its Undo puts the pin back: in its old place if no pin holds it now, otherwise after the last pin (`restoredPinPositions`), so no two pins ever share a place.
- **One writer at a time per reader.** Every pin write, and every Undo that brings a pin back, first takes a per-reader advisory lock (`pg_advisory_xact_lock`), then locks rows in the usual order. A lock on rows alone can't work when nothing is pinned yet: two first pins would both get position 0.
- **Limits.** At most 50 pins (`MAX_PINS`): one more → 409 `pin_limit_reached`; an Undo that wouldn't fit brings its rows back unpinned. At most 2000 followed feeds (`MAX_SUBSCRIPTIONS`), which keeps the subscription list the app loads on every page bounded: one more → 409 `subscription_limit_reached`, checked before the feed is fetched.
- **Reorder sends the whole list.** Like `PUT /api/categories/order`, it must be exactly what is pinned; anything else (another tab changed it) → 409 `pins_changed`, and the client reloads.

## Settings › Subscriptions

`/settings/subscriptions` manages every category and feed in one place, as three views of the same rows: **All items** (categories with their feeds nested), **Categories** and **Feeds**. The sidebar keeps the quick changes; Settings has the bulk work.

- **One copy of the library, in a query cache.** The app layout reads categories and subscriptions at the same time, and `ReaderSession` (`app/(app)/_components/reader-session.tsx`) puts them in a TanStack Query cache, one per tab and reader, so nothing loads twice. The hooks in `features/*/hooks` read and change that cache, and `useReaderLibrary` (`app/(app)/_hooks/use-reader-library.ts`) joins them; the sidebar and Settings each call it, so a rename in one shows in the other at once. A list is read again after 30 seconds (on a return to the tab, on reconnect, or when a page shows it), never while a write is in flight; every write goes through `useListWrite`, which stops older reads of its lists from landing (`lib/query/client.ts`, `lib/hooks/use-list-write.ts`). Sign-out and an expired session load the next page in full, so no reader's lists stay in memory.
- **UI state lives in small stores, made per reader.** Zustand stores, each created by a provider (never at module level, which the server would share across requests; lint forbids `create`): the toasts and announcements (`components/feedback/feedback-store.tsx`), the sidebar's forms, folds, dialogs and Saved flash (`app/(app)/_lib/sidebar-store.ts`), and Settings' search, selection and forms (`settings/subscriptions/_lib/settings-store.ts`). Async work reads a store with `getState()`, so it acts on the state as it is when it finishes. State one component uses stays `useState`; settings kept on the device stay `useSyncExternalStore`.
- **One toast, the newest wins.** `components/feedback/toast-queue.ts` holds the rules as plain, tested data, applied by the feedback store: a new action's toast replaces the last; an error never takes an Undo away (the undoable toast waits behind it and comes back with the time it had left); deletes, and unsubscribes, made while their toast shows join it.
- **What you look at is in the URL; what you select is not.** `?view=feeds&category=…&status=attention&sort=subscribed&dir=asc` (parsed and written by `settings/subscriptions/_lib/manager-view.ts`), so Back and Forward work and "4 feeds" on the Categories view is a plain link. Selection is keyed by row: a row deleted in another tab drops out and the rest stay selected, and rows leave the selection only once the server agrees.
- **"Move feeds here" lands ready to move.** An empty category's page links to the Feeds view with `into=<category>` (and the Uncategorized filter when Uncategorized has feeds). `into` is read only on that view and never written back: it shows a slim note, "Tick the feeds to move into {name}, then use Move to." (on phones it starts "Choose Select,"), with Clear, which drops it and focuses the heading. A move into that category, or any change of view or filter, drops it too, and the loading skeleton reserves its line.
- **The toolbar offers only what fits the selection.** Feeds move or unsubscribe; categories delete (FRR-77), saying how many feeds move to Uncategorized; a mix can only be pinned. Past 1,000 feeds (`MAX_SUBSCRIPTION_BATCH`) it explains the limit instead of offering buttons that would fail. Select all takes the rows the view shows.
- **Destructive actions ask, then offer Undo.** The same dialogs (`DeleteCategoriesDialog`, `UnsubscribeDialog`) in the sidebar and Settings say what goes and what stays, and when Undo won't be possible.
- **One compact menu.** `RowActions` (`components/ui/row-actions.tsx`) draws every row's "⋯" from one list of items: a popover with a mouse, a bottom sheet on a touch screen. Reorder › (in your order only), Pin, Rename, Change color, Mark all as read and Delete are the same wherever a category's menu opens.
- **Pins sit at the top of the sidebar.** A Pinned group lists pinned categories and feeds in one order (a feed with its letter tile, its category's color and its own unread count); pinned categories leave the Categories list below it. Reorder › on a pinned row moves it among the pins. A pinned feed opens its own page, `/f/[feedId]`, a placeholder until the article lists (FRR-30) land.
- **Focus never drops to the page.** Clear returns to the last row you ticked, Select all and Alt+A move to the selection's first action, and a rename, Undo or move refocuses the rows it changed (`app/(app)/settings/subscriptions/_lib/focus-library-row.ts`). The selection count is announced once, with the Alt+A hint.
- **Search and sort run in the browser** over the loaded lists (up to 100 categories and 2,000 feeds), deferred while typing. There is no virtual list: off-screen groups in All items and off-screen rows in Feeds skip rendering (`content-visibility`; each Feeds row is its own grid, since table rows can't), rows are memoised with only their tint and box redrawn on a tick, and the selection bar sizes the toast from its own anchor rather than restyling the page. Selecting all of 1,000 feeds stays under 150ms on a 4× slowed CPU.
- **Each list is one Tab stop**, like the sidebar: the arrow keys move between rows (keeping the column) and a row's controls, Home and End jump to the ends, and Tab leaves the list (`settings/subscriptions/_hooks/use-row-keys.ts`, the rule in `row-keys.ts` beside it).
- **Feeds show a letter tile, not their own icon.** Feed icons come from any site: loading them would mean widening the Content Security Policy's `img-src` and sending each reader's address to every feed host. That decision belongs with article images (FRR-30).

## The sidebar

The signed-in sidebar (22rem) organises as well as navigates, so a reader can arrange what they follow without leaving what they read.

- **Pinned, then Categories.** Pins sit in their own group, in the reader's order. The categories follow the ⇅ sort, which lives in a cookie (`frontpage-sidebar-sort`, read by the app layout) so the server draws them in that order and nothing jumps on load; Most and Fewest unread, A–Z and Z–A are views and never change Your order. The sort is per device for now (`features/categories/sidebar-sort.ts`). Uncategorized is the first folder under Categories while it has feeds, in every sort: its inbox icon and count, it unfolds, it takes dropped feeds, but it has no menu and never moves (sorts, Alt+↑/↓ and drags act only below it). Once shown (it held feeds, or its page was open) it stays, at 0, until the next full page load, so filing its last feed moves nothing below it but that feed's own row when the folder is open; its page then says "Everything's filed". In a narrow list, where a row's count sits under its name, a row at 0 keeps that line empty, so reading a row to 0 moves nothing either.
- **Read and unread in the browser.** Every read write changes every cached list, article and sidebar count at once, then the server's per-feed counts settle the sidebar; writes run one at a time, so two quick presses end on the last, and a failure puts the rows back with Try again. "Mark all as read" sends the list's first page `asOf`, so articles that arrived since stay unread. The reader's other tabs follow over a `BroadcastChannel` named per reader (ids and counts only, each message checked before use). Opening an article marks it read from the page's effect, so a prefetch or the server's render never does. The "Unread" filter is a per-device cookie (`frontpage-unread-only`) the list pages read, so the first page draws filtered; the filtered list has its own cache entry.
- **One library in the shell.** `useReaderLibrary` runs once, in the shell, and goes to the screens inside it through `SharedLibraryContext`; each screen binds its own focus with `withFocus` (the sidebar's rows, or Settings' table), so an action's focus lands on the screen that made it.
- **Categories unfold to their feeds**, each with its own unread count and its own page (`/feed/[slug]`). A feed's page opens its category (Uncategorized too). → and ← open and close a category from the keyboard.
- **The list is one Tab stop.** Tab lands on the current row (or the last one focused); ↑/↓, Home and End move between rows; → and ← show and hide a category's feeds (← from a feed goes up to its category); typing a name's first letters jumps to it; Shift+F10 or the Menu key opens a row's "⋯" (which has no Tab stop of its own); F2 renames; Alt+↑/↓ moves a pin or a category. These keys are the list's screen-reader description (`category-list/category-list.tsx`), decided in `category-list/list-keys.ts` (tested) and run by `category-list/hooks/use-list-keys.ts`; a visible hint is still to be designed (FRR-47).
- **Renames show at once.** A name the server would refuse anyway (taken, unreadable, too long) stays in the field with the reason; any other closes the field and shows straight away. If the server still refuses, the old name comes back and the field reopens with what was typed and why, unfolding its category or opening the drawer first; when another form or dialog is open by then, a toast says so and its Try again reopens the field.
- **Arranging is the same move three ways:** Reorder › in a row's menu, Alt+↑/↓ on the row, or a drag of the row itself. Drag uses `@dnd-kit` with the listeners on the row's link: a mouse picks a row up once it moves 6px (a click still opens it, and the click that ends a drag is cancelled), a touch once it is held for 250ms (a swipe still scrolls). A grip shows on hover with a mouse; the sort menu's Your order says how to arrange on each kind of screen. Typing a name's first letters jumps to its row. New category is the "+" beside the Categories label, and its form opens there. A reorder has no toast (a screen reader hears where the row went; moving it back undoes it); filing a feed in another category shows a toast with Undo, and that category shows "✓ Filed" for a moment. Dropping a feed on a category moves it there with no toast: that category's row offers Undo in place (`components/app-shell/row-undo.tsx`: the undo sticker and an Undo button in the count's place for 10 seconds, paused on hover and focus, and Ctrl+Z). Dragging a category or feed into Pinned pins it where it's dropped (as the drag starts, a "Drop to pin it here" slot opens after the last pin, or with a Pinned heading when there are none, and the drag measures its places again), and dragging a pin out below Pinned unpins it; a pinned feed dropped on a category row is filed there and stays pinned. Pins and categories reorder through the same store calls as the menu (`movedOrder` takes a drop index too). Categories move only in Your order; under any other sort they hold still (no toast), and Reorder › says why and offers to switch back.
- **A drop lands where the pointer points.** While a category or pin is carried, unfolded feed lists fold away and come back on the drop; on touch, the arrange tip goes at the first pickup. When rows shift like this, the drag is held at the pointer, so the row lands on whatever is under it. Letting go within 12px of the pickup counts as no move ("… stays where it was"). After a drop, the list scrolls so the row sits where it was let go, and focus stays on it. The wheel scrolls the list mid-drag (`arrange/arrange-area.tsx`).
- **Rows fit any width.** Names wrap to four lines (six in a list narrower than 17rem), and in a list narrower than 19rem the unread count goes under the name. Below lg (1024px) only the drawer draws the list, and an unfolded category's feeds are drawn in an interruptible pass.
- **Drag code ships only to readers.** The list takes its drag pieces from a context (`components/app-shell/arrange/arrange-kit.ts`); the signed-in shell provides the real ones (`arrange/drag-kit.ts`), so guests load none of it. Rows call them through fixed hooks (`arrange/hooks/use-arrange-kit.ts`), since the React Compiler won't compile a component that calls a hook taken from a context value (+19 KB gzipped, readers only).
- **The shell takes data and regions.** `AppShell` takes the shell's data (home, sections, categories, pins) and its regions: `nav` (what the sidebar and the drawer list: the page passes `<ShellCategoryList … />`, or Settings' nav), `foot`, `headerEnd`, `account` and `feedback` (`<ShellToast … />`). The list owns its settings; fields that only work together come as one group (`rename`, `expansion`, a row's `drag`). `ShellFrame` is the same shell without reading the URL, for a fallback that mustn't suspend on it.
- **The React Compiler memoizes components and hooks** (`reactCompiler: true`), so the code holds no hand-written `memo`, `useMemo` or `useCallback` unless a measurement shows the need (the one left is `useListWrite`, whose file Next's build doesn't compile). The compiler skips, without an error, code it can't analyse; the `react-hooks` lint rules catch some of it, not all. Declare a function before the code that uses it, write an action that retries itself as an arrow function, and build an object a child receives as its own value rather than inside JSX.

## Layouts

Every list page (Front Page, Uncategorized, a category, a feed) draws its articles in one of three layouts:

- **List**: the time, the title, the byline (the feed, and on Front Page the category) and a two-line summary (none in compact). Wide lists keep the time in its own column.
- **Media**: List with the article's picture. From a 34em-wide list the picture is a 150px 3:2 box between the time and the text; narrower, it is a 3:1 band above the title, and an article with no picture is text only.
- **Cards**: a grid of cards, as many columns as fit cards at least 170px wide (17rem from a 40em-wide list): a 3:2 picture, the title, the feed, a short summary, then the read dot, time and ⋯. On the page of a feed that rarely has pictures (fewer than half of its newest 20 articles have one), the cards swap the picture for a short pattern band and a longer summary.

Media and Cards never leave a hole: an article with no picture, or one that fails to load, shows a quiet pattern in its category's colour with the feed's sticker, in the same box, so nothing moves.

- **List is the default.** A new reader starts on List: it works for every feed, with or without pictures, and fits the most articles on a screen, which suits a reader scanning for what's new. Media and Cards are for the pages where pictures carry the story.
- **A page uses its own layout, or else its parent's.** A feed follows its category (or Uncategorized), and a category or Uncategorized follows Front Page. Front Page is the reader's default, so changing it changes every page that has no layout of its own. A page that follows says whose layout it uses ("Uses Front Page’s layout (Cards)"), and its menu offers "Same as <parent> (<layout>)" to go back to following.
- **Where to change it.** The Layout switcher in the header's toolbar (not on phones, where the layout is a set-once setting), the page's ⋯ › Layout (a group in the phone sheet), or Ctrl K ("Layout for <page>: Cards"). The page changes at once and keeps the reader's place; a screen reader hears what changed, with no toast (the old layout is one press away).
- **Layouts follow you.** They are saved to your account (`user_preferences`, `categories.layout`, `subscriptions.layout`), not to the device, so a page looks the same on your phone and your laptop. The server reads them with the lists, so a page's first paint, skeleton included, is already in its layout.

## API

| Method | Path                            | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`                   | `{ api: "ok", database: "connected" \| "error" }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| GET    | `/api/preferences`              | Signed in: `{ preferences }` (`PreferencesResponse`): `layout` (Front Page; `list` by default) and `uncategorizedLayout` (null = same as Front Page)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| PATCH  | `/api/preferences`              | Signed in: `{ layout?, uncategorizedLayout? }` (at least one; `list`, `media` or `cards`; `uncategorizedLayout` may be null) saves them → 200 `{ preferences }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| GET    | `/api/devices`                  | Signed in: `{ devices }` (`DeviceListResponse`): the browsers the reader is signed in on, this one first, 100 at most; a browser we don't know has `name` null; `lastActiveAt` is accurate to a day; never cached. All three need `?reader=`, the id of the reader the page shows: when somebody else has signed in since, in another tab, they answer 401                                                                                                                                                                                                                                                                                                                                                                                   |
| DELETE | `/api/devices/:id`              | Signed in: signs one other device out → 204; one that isn't the reader's, this one or an unknown id → 404 `device_not_found`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| DELETE | `/api/devices`                  | Signed in: signs every device out but this one → 204                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| GET    | `/api/fetch`                    | Signed in: `?url=` fetches and normalizes one feed (`FetchFeedResponse`) without storing it; passes ETag / Last-Modified through, so an unchanged feed is a 304; 30 per reader per 10 min                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| \*     | `/api/auth/*`                   | Better Auth: sign-up, sign-in, sign-out, session, email verification by code, password reset and change, and deleting the account (`POST /api/auth/delete-user?reader=<id>` with `{ password }`; see [Auth](#auth))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GET    | `/api/subscriptions`            | Signed in: the reader's subscriptions (`SubscriptionListResponse`) with each feed's health (active / stale / error / dead) `pinPosition` and `layout`, sorted by title; no feed `description` (a single subscription has it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| POST   | `/api/subscriptions`            | Signed in: `{ url, categoryId? }` fetches and checks the feed, then subscribes → 201 `{ subscription, foundOn }` (`SubscribeResponse`); a web page's `<link rel="alternate">` RSS/Atom feed is followed once, or for a page with none its body's feed links on the same site (up to 3), its site's `/feed`, `/rss`, `/feed.xml`, `/rss.xml`, `/atom`, `/atom.xml`, `/index.xml`, `/feed/rss/`, then its body's links to other sites are tried (5 s each, 10 s in all), and `foundOn` is the page (else `null`); 409 `already_subscribed`, or `subscription_limit_reached` at 2000 feeds (before any fetch); a cancelled request stops the fetch and saves nothing; past 30 s → 504 `timeout`; 30 per reader per 10 min (a 409 doesn't count) |
| POST   | `/api/subscriptions/catalogue`  | Signed in: `{ feedIds }` (1–200 catalogue feeds) follows all of them or none, without fetching any → 200 `{ subscriptions, newCategoryIds, newSubscriptionIds }` (`FollowCatalogueResponse`, in the order asked; a feed already followed comes back as it is and isn't listed as new, so a repeat is fine); each goes in the category named after its topic, made if missing; one that isn't in the catalogue → 404 `feed_not_found`; 409 `subscription_limit_reached` or `category_limit_reached`; 120 per reader per 10 min                                                                                                                                                                                                                |
| PATCH  | `/api/subscriptions/:id`        | Signed in: `{ customTitle?, categoryId?, layout? }` renames (up to 200 characters, at least one visible and no control characters) and/or moves it (`null` = clear / Uncategorized), and/or sets its page layout (`list`, `media` or `cards`; `null` = use its category's, or Uncategorized's); another reader's id → 404                                                                                                                                                                                                                                                                                                                                                                                                                    |
| POST   | `/api/subscriptions/:id/retry`  | Signed in: fetches a failing feed now → 200 with the updated subscription, even if it still fails (`lastError` has the code, `upstreamStatus` and `retryable`); a healthy feed isn't fetched; 10 per reader per 10 min; busy host → 429 + `Retry-After`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| PUT    | `/api/subscriptions/category`   | Signed in: `{ ids, categoryId }` (1–1000 ids; `categoryId` null = Uncategorized) moves all of them or none → 204; one that isn't the reader's → 404                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| POST   | `/api/subscriptions/delete`     | Signed in: `{ ids, emptyCategoryIds? }` (1–1000 ids) unsubscribes all of them or none, read marks included, then deletes those of `emptyCategoryIds` (up to 16, for undoing a follow) that are the reader's and hold no feed → 200 `{ undo }` (`RemoveSubscriptionsResponse`; null past 500 feeds or marks); one that isn't the reader's → 404                                                                                                                                                                                                                                                                                                                                                                                               |
| POST   | `/api/subscriptions/restore`    | Signed in: send a remove's `undo` back unchanged → 200 `{ subscriptions, failed }`: same ids, titles, categories, read cutoffs and marks; pins come back too (unpinned if 50 are pinned by then); ones that can't come back are in `failed` (`already_subscribed`, `feed_not_found`, `subscription_exists`); past 2000 feeds → 409, nothing restored; safe to repeat; the only route that takes bodies up to 1 MB                                                                                                                                                                                                                                                                                                                            |
| GET    | `/api/items`                    | Signed in: one page of articles (`ItemListResponse`), newest first; `?feed=` or `?category=` (`uncategorized` too), `unread=true`, `order=oldest`, `limit=` (1–100, default 30), `cursor=` (from `nextCursor`); `asOf` is the database time the page was read; a feed's first page also has `hasPictures` (do its newest 20 articles have usable image addresses), else null                                                                                                                                                                                                                                                                                                                                                                 |
| GET    | `/api/items/counts`             | Signed in: item and unread counts per feed, per category (empty ones included, Uncategorized last) and in total (`ItemCountsResponse`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| PUT    | `/api/items/read`               | Signed in: `{ itemIds, isRead }` (1–100 ids) marks items read or unread; ids outside the reader's feeds are skipped (`MarkItemsReadResponse`: `updated`, and `counts` for just the touched feeds)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| POST   | `/api/items/mark-all-read`      | Signed in: `{ feed? \| category?, asOf? }` marks everything, a feed or a category read up to `asOf` (send the list's `asOf`; capped at the database's now); returns `undo` (null past 500 feeds or marks) and `counts` for the scoped feeds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| POST   | `/api/items/mark-all-read/undo` | Signed in: send a mark-all's `undo` back unchanged to restore it exactly; skips what isn't the reader's; `counts` for the touched feeds (`UndoMarkAllReadResponse`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GET    | `/api/items/:id`                | Signed in: one article with its sanitized `contentHtml` (`ItemResponse`); doesn't mark it read; a feed the reader doesn't follow → 404                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| GET    | `/api/categories`               | Signed in: the reader's categories in sidebar order with `layout` and unread counts (same rule as `/api/items/counts`), `uncategorized` (null when every feed has a category), each feed's unread count (`feeds`) and `unreadTotal` (`CategoryListResponse`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| POST   | `/api/categories`               | Signed in: `{ name, color? }` (1–50 characters after trimming, at least one visible and no control characters; a brand color or null) → 201 + `Location` (`/api/categories/:id`), last in the list; 409 `category_name_taken` (any case) or `category_limit_reached` (100)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| PATCH  | `/api/categories/:id`           | Signed in: `{ name?, color?, layout? }` renames, recolors and/or sets its page layout (`list`, `media` or `cards`; `null` = use the default); 409 `category_name_taken`; another reader's id → 404                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| PUT    | `/api/categories/order`         | Signed in: `{ ids }`, every category id in the new order → 204; a list that isn't exactly the reader's → 409 `categories_changed` (reload and retry)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| POST   | `/api/categories/delete`        | Signed in: `{ ids }` (1–100) deletes all of them or none, their feeds moving to Uncategorized → 200 `{ undo: { deleted } }` (null past 500 feeds in total); one that isn't the reader's → 404                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| POST   | `/api/categories/restore`       | Signed in: send a delete's `undo` back unchanged (one category's as `{ deleted: [undo] }`) → 200 `{ categories, failed }`: same ids and places, in their original order, feeds moved back unless moved since; pins come back too (unpinned if 50 are pinned by then); a name taken since → in `failed`; over 100 categories → 409, nothing restored; safe to repeat                                                                                                                                                                                                                                                                                                                                                                          |
| POST   | `/api/pins`                     | Signed in: `{ pins: [{ type: "category" \| "feed", id }] }` (1–50; a feed by its subscription id) pins them after the last pin, in that order → 204; already pinned keeps its place; over 50 in all → 409 `pin_limit_reached`; one that isn't the reader's → 404, nothing pinned                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| POST   | `/api/pins/delete`              | Signed in: `{ pins }` unpins them → 204; already unpinned is fine; one that isn't the reader's → 404, nothing unpinned                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| PUT    | `/api/pins/order`               | Signed in: `{ pins }`, every pin in the new order → 204; a list that isn't exactly what is pinned → 409 `pins_changed` (reload and retry)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET    | `/api/guest/feeds`              | No sign-in: the catalogue's feeds in catalogue order (`GuestFeedListResponse`: `id`, catalogue `title`, `categoryId` slug, `siteUrl`, content-addressed `iconUrl`, the catalogue's `description`, `isFailing` after 5 failed checks in a row); cacheable for 5 minutes                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| GET    | `/api/guest/discover`           | No sign-in: every catalogue category (`DiscoverResponse`: `mood`, `name`, `color`) with its working feeds by rank, each with `isBusy` (over 100 articles a day, averaged over 7 days), the `featured` story and the `newest` 3 (empty `summary`); cacheable for 5 minutes, errors `no-store`; 30 requests a minute per IP                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET    | `/api/guest/items`              | No sign-in: one page of the guest catalogue's articles from the last 30 days (`ItemListResponse`, all unread), with the same `feed=` / `category=` (a catalogue slug), `order=`, `limit=` and `cursor=` as `/api/items`; cacheable for 5 minutes, errors `no-store`; 300 requests a minute per IP                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| GET    | `/api/guest/items/counts`       | No sign-in: `?since=` (ISO date and time) → the catalogue's counts (`ItemCountsResponse`), "unread" being first seen since then (floored to the minute, at most 30 days back); floor `since` to the minute in the URL so answers share a cache entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| GET    | `/api/guest/items/:id`          | No sign-in: one catalogue article from the last 30 days (`ItemResponse`), `feed=` / `category=` for its neighbours; anything else → 404 `item_not_found`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| GET    | `/api/images/*`                 | No sign-in, links built by the API: `icons/:feedId/:hash` (a feed's stored 96×96 WebP icon), `thumbnail` (≤640 px) and `full` (≤1600 px); 2 jobs at once, 300 per minute per IP                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Every error is `{ error: { code, message, retryable } }` (see Backend modules › Errors): each kind of record has its own 404 code (`category_not_found`, `feed_not_found`, `subscription_not_found`, `item_not_found`; `not_found` is an unknown route), a feed server's own status comes as `upstreamStatus`, 413 `payload_too_large` is a request body over its limit, and a 429 carries `Retry-After` (and `X-Retry-After`, as Better Auth's do). An unexpected crash inside `/api/auth/*` (e.g. sign-in with the database down) answers the same 500 `internal_error`; errors Better Auth answers itself keep its `{ code, message }` body: its 4xx (e.g. a wrong password) and the 500s of routes that catch their own failure (e.g. `get-session`).

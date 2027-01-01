# Backend tests

Tests use `bun:test` and run without a database server or network. Tests that need Postgres use `createTestDb()` (in-memory PGlite, built from the committed migrations); route tests run the real app on one with `startTestApp()` and sign in with `signUp()`. Run them from the repo root:

| Command                                                                                            | What it runs                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run test`                                                                                     | Every offline test (what CI runs)                                                                                                                                                                                   |
| `bun run test:live`                                                                                | Only `live/`: hits the real curated feeds over the network (weekly on GitHub, `live-feeds.yml`)                                                                                                                     |
| `RACE_TEST_DATABASE_URL=postgres://frontpage:frontpage@localhost:5432/frontpage bun run test:race` | Only the race tests: two requests at once (read state, lock order, catalogue follows, keeping somebody out of an account, deleting a feed somebody takes) on the local Docker Postgres, never Neon. CI's job `race` |
| `bun run fixtures:feeds`                                                                           | Re-downloads the curated feed snapshots into `fixtures/feeds/curated/`                                                                                                                                              |
| `bun run fixtures:quality`                                                                         | Re-downloads the problem feeds listed in `fixtures/feeds/quality/feeds.json`                                                                                                                                        |
| `bun test test/quality/ --update-snapshots`                                                        | Rewrites the reader-text snapshot: read its diff first, it's what readers will see change                                                                                                                           |

## Layout

The test tree **mirrors `src/`**: the test for `src/<path>/<name>.ts` is `test/<path>/<name>.test.ts`.

```
test/
├── README.md               ← this file
├── setup.ts                ← preloaded by bunfig.toml: pins env (no DB, local-only fetching)
├── structure.test.ts       ← enforces this layout in CI
├── *.test.ts               ← src/*.ts: app (CORS, JSON 404, error handler, body limits), errors, server-lifecycle
├── <folder>/               ← src/<folder>/ for config, db, middleware, lib and types (lib/feed/ is the feed engine)
├── modules/<feature>/      ← src/modules/<feature>/: HTTP routes via startTestApp() (signed out and signed in), services via createTestDb()
├── live/*.live.test.ts     ← real network; skipped unless LIVE_FEEDS=1
├── quality/                ← snapshot of what readers see (summary, preview flag, body edges) for every curated and quality feed
├── helpers/                ← shared test code, no tests
│   ├── test-app.ts         ← startTestApp(): the real API (createApp) on a random port with its own PGlite; signUp(url): a client with a new reader's session
│   ├── test-server.ts      ← startTestServer(app): any Express app on a random port
│   ├── feed-server.ts      ← fake upstream feed server (redirects, 304, timeouts, 4xx/5xx); serve() swaps a path's body
│   ├── errors.ts           ← httpErrorFrom() / httpErrorThrownBy(): the HttpError a call rejects or throws with
│   ├── factories.ts        ← newUser(db), newCategory(db, …) and SAMPLE_UUID, shared by the database tests
│   ├── fixtures.ts         ← readFixture(), curatedFixtures
│   ├── serve-app.ts        ← the real API on an in-memory database, for the site's browser test of a whole journey
│   └── test-db.ts          ← createTestDb(): in-memory Postgres (PGlite) with every migration applied
└── fixtures/feeds/
    ├── curated/            ← byte-exact snapshots of the 19 curated feeds + manifest.json
    ├── odd/                ← hand-written broken/edge-case feeds, one problem per file
    └── quality/            ← 5-item snapshots of 12 feeds with messy text (feeds.json lists them) + manifest.json
```

## Rules

`structure.test.ts` enforces these, so a misplaced file fails CI:

1. **Mirror `src/`.** A test for `src/modules/feeds/feeds.routes.ts` goes in `test/modules/feeds/feeds.routes.test.ts`. A test whose mirrored source file doesn't exist fails.
2. **Helpers are not tests.** Shared setup goes in `helpers/`, and nothing in it ends in `.test.ts`.
3. **Network tests are opt-in.** Anything that needs the internet goes in `live/`, is named `*.live.test.ts`, and is wrapped in `describe.skipIf(!process.env.LIVE_FEEDS)`. CI must never depend on someone else's server. The race tests are there too, as they need a real Postgres; CI starts one for them.
4. **Fixtures are data, not code.** `fixtures/` is byte-exact (`.gitattributes`: `-text`). Don't open these files in an editor that re-saves them, and don't run Prettier on them.
5. **No orphan fixtures.** Every file in `fixtures/feeds/odd/` must be referenced by a test, and `curated/` must match `manifest.json` exactly.
6. **`src/` imports flow one way.** No import cycles. Leaf files (`*.schema.ts`, `*.queries.ts`, `*.types.ts`, `config/`, `db/`, `lib/`, `errors.ts`) import only other leaf files and packages. Modules may use each other's leaf files freely, but their other imports must not loop (e.g. `subscriptions → feeds` is fine; `feeds → subscriptions` would then be a cycle). `lib/` imports only `lib/`, `errors.ts` and packages. Type-only imports don't count.

## Adding things

- **A new module or endpoint:** add `test/modules/<feature>/<feature>.routes.test.ts` using `startTestApp()`, with a signed-out (401) and a signed-in (`signUp()`) test per route.
- **A new feed edge case:** add one file to `fixtures/feeds/odd/` named after the problem (e.g. `atom-xhtml-content.xml`) and assert on it in `lib/feed/normalize.test.ts`.
- **A changed curated feed list** (`packages/shared/data/frontpage-sample-feeds.json`): run `bun run fixtures:feeds`, then `bun run test`.

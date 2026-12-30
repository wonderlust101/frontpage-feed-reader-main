# Code style

How the code is written, formatted and commented. The linters and `test/structure.test.ts` on both sides check most of it.

ESLint formats TypeScript (`.ts`, `.tsx`, `.mjs`) with ESLint Stylistic (`packages/eslint-config`); Prettier formats everything else (CSS, JSON, Markdown, YAML). `bun run format` runs both, and `bun run lint` fails on any layout the formatter would change. Prettier skips TS files because it would pull a brace-free `if` body up onto the `if` line. The backend and `packages/shared` also run typescript-eslint's recommended rules (syntax-only: the backend's TypeScript 7 has no JS API for type-aware rules), and backend `src/` warns past complexity 20, nesting depth 3, 5 parameters or 400 lines, so a new outlier stands out without stopping the build.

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

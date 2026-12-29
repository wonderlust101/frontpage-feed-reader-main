import { DrizzleQueryError } from 'drizzle-orm';

// Three clashes in a row means something other than bad luck is wrong.
const CLASH_ATTEMPTS = 3;

/** The fields of a Postgres server error that name things and never quote values. */
interface PostgresErrorFields {
    code: string;
    severity: string;
    table?: string;
    column?: string;
    constraint?: string;
}

/** How many errors of a `.cause` chain a description shows (a chain may loop). */
const MAX_CAUSE_LEVELS = 5;

/**
 * A thrown value described in one string that is safe to log: the error, then each `.cause` on a `caused by:` line.
 *
 * @remarks Never logs SQL values, Postgres messages or detail: a Drizzle query error shows only its class, and a
 * Postgres error only its SQLSTATE code and the table, column and constraint names. Other errors show their name,
 * message, string `code` and stack frames.
 * @param err - What was thrown; it need not be an Error.
 * @returns The description, at most five errors deep. Never throws: a level that can't be read (a throwing getter, an
 * object without a prototype) is shown as `(this error could not be described)`.
 * @example `DrizzleQueryError (query and values hidden)\ncaused by: PostgresError [23505] table=users constraint=users_email_unique`
 */
export function describeError(err: unknown): string {
    const levels: string[] = [];

    // It runs inside error handlers and catch blocks, where a throw would lose the error and could stop the scheduler.
    try {
        let level = err;

        levels.push(describeLevel(level));

        while (level instanceof Error && level.cause !== undefined && levels.length < MAX_CAUSE_LEVELS) {
            level = level.cause;
            levels.push(describeLevel(level));
        }
    } catch {
        levels.push('(this error could not be described)');
    }

    return levels.join('\ncaused by: ');
}

/**
 * A thrown value's message, for logs and error messages.
 *
 * @param err - What was thrown; it need not be an Error.
 * @returns The Error's message, or the value as a string.
 */
export function errorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

/**
 * Whether a thrown value carries this `code`, as Node's system errors (and some libraries') do.
 *
 * @param err - What was thrown.
 * @param code - The code to look for, e.g. ENOTFOUND.
 * @returns True when `err.code` is `code`.
 */
export function hasCode(err: unknown, code: string): boolean {
    return typeof err === 'object' && err !== null && 'code' in err && err.code === code;
}

/**
 * Whether a thrown value is a Postgres unique or foreign key error on this constraint.
 *
 * @remarks Drizzle wraps the driver's error, so the constraint is often on `cause`; both are checked.
 * @param err - What was thrown.
 * @param constraint - The constraint's or index's name.
 * @returns True when it names `constraint`.
 */
export function isConstraintViolation(err: unknown, constraint: string): boolean {
    return hasConstraint(err, constraint) || (err instanceof Error && hasConstraint(err.cause, constraint));
}

/**
 * Whether Postgres refused the values themselves (a character it can't store, a text too long for an index), so the same
 * write fails every time.
 *
 * @remarks SQLSTATE classes 22 (data exception) and 54 (program limit exceeded). Drizzle wraps the driver's error, so
 * the code is often on `cause`; both are checked.
 * @param err - What was thrown.
 * @returns False for any other error: a lost connection, a clash with another write, a bug.
 */
export function isRefusedValue(err: unknown): boolean {
    return [err, err instanceof Error ? err.cause : undefined].some((level) => isPostgresError(level) && /^(?:22|54)/.test(level.code));
}

/**
 * Runs a write, and runs it again after a clash on one of these unique indexes: for values picked before the write (a
 * free slug, a random short id) that another write took first, or that came up twice.
 *
 * @param write - The write; each run must pick its value afresh.
 * @param constraints - The unique indexes whose clash is worth another try.
 * @returns What the write returned.
 * @throws {unknown} The last clash after three, or any other error at once.
 */
export async function retryOnClash<T>(write: () => Promise<T>, ...constraints: string[]): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await write();
        } catch (err) {
            if (attempt === CLASH_ATTEMPTS || !constraints.some((constraint) => isConstraintViolation(err, constraint)))
                throw err;
        }
    }
}

/**
 * One error of a `.cause` chain, described without SQL, values or Postgres messages.
 *
 * @param level - The error, or what was thrown in its place.
 * @returns Its description, stack frames included for an Error that isn't a database error.
 */
function describeLevel(level: unknown): string {
    if (level instanceof DrizzleQueryError)
        return 'DrizzleQueryError (query and values hidden)';

    if (isPostgresError(level)) {
        const names = Object.entries({ table: level.table, column: level.column, constraint: level.constraint })
            .filter(([, name]) => name)
            .map(([field, name]) => ` ${field}=${name}`);

        return `PostgresError [${level.code}]${names.join('')}`;
    }

    if (!(level instanceof Error))
        return String(level);

    const code = 'code' in level && typeof level.code === 'string' ? ` [${level.code}]` : '';
    const frames = level.stack?.split('\n').filter((line) => line.startsWith('    at ')) ?? [];

    return [`${level.name}: ${level.message}${code}`, ...frames].join('\n');
}

/**
 * Whether a value is an error the Postgres server reported, as both `pg` and PGlite build them.
 *
 * @param value - The error, or what was thrown in its place.
 * @returns True when it has a string `severity` and a five-character SQLSTATE `code`.
 */
function isPostgresError(value: unknown): value is PostgresErrorFields {
    return typeof value === 'object' && value !== null && 'severity' in value && typeof value.severity === 'string' &&
        'code' in value && typeof value.code === 'string' && value.code.length === 5;
}

/**
 * Whether an error object names this constraint, as Postgres errors do.
 *
 * @param err - The error (or its cause).
 * @param constraint - The constraint's or index's name.
 * @returns True when `err.constraint` is `constraint`.
 */
function hasConstraint(err: unknown, constraint: string): boolean {
    return typeof err === 'object' && err !== null && 'constraint' in err && err.constraint === constraint;
}

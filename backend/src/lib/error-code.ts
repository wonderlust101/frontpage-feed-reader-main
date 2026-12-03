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
 * Whether an error object names this constraint, as Postgres errors do.
 *
 * @param err - The error (or its cause).
 * @param constraint - The constraint's or index's name.
 * @returns True when `err.constraint` is `constraint`.
 */
function hasConstraint(err: unknown, constraint: string): boolean {
    return typeof err === 'object' && err !== null && 'constraint' in err && err.constraint === constraint;
}

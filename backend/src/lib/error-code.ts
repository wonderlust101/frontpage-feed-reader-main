// For logs and messages: a thrown value need not be an Error.
export function errorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

// Node's system errors (and some libraries') carry a string `code`, e.g. ENOTFOUND.
export function hasCode(err: unknown, code: string): boolean {
    return typeof err === 'object' && err !== null && 'code' in err && err.code === code;
}

// A Postgres unique or foreign key error on `constraint`. Drizzle wraps the driver's error, so it is often on `cause`.
export function isConstraintViolation(err: unknown, constraint: string): boolean {
    return hasConstraint(err, constraint) || (err instanceof Error && hasConstraint(err.cause, constraint));
}

function hasConstraint(err: unknown, constraint: string): boolean {
    return typeof err === 'object' && err !== null && 'constraint' in err && err.constraint === constraint;
}

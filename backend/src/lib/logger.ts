import pino, { type DestinationStream, type Logger, type LoggerOptions } from 'pino';
import pretty from 'pino-pretty';
import { describeError } from './error-code';

export type { Logger };

/** How much is logged: `silent` logs nothing (tests). */
export type LogLevel = (typeof LOG_LEVELS)[number];

interface LoggerSettings {
    level: LogLevel;
    /** Readable one-line text for a terminal instead of JSON. */
    isPretty: boolean;
}

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error', 'silent'] as const;

// How deep the safety net looks for errors inside fields; also stops it on a cyclic object.
const MAX_ERROR_DEPTH = 4;

/**
 * Builds a logger: one JSON line per event on stdout (`level` as a word, `message`, `time`, then the fields), or
 * readable text for a terminal.
 *
 * @remarks Writes synchronously, so a line logged just before `process.exit` is never lost; at this server's volume that
 * costs nothing. pino-pretty runs as a stream in this thread, not as a worker transport. Any `Error` in a call's
 * arguments (first, a field at any depth up to 4 in plain objects and arrays, or a format argument) is replaced by
 * `describeError(err)` first: a safety net, since pino's own error output copies the message and every property, and a
 * Drizzle query error holds the SQL and its values there. Callers still pass `describeError(err)` themselves.
 * @param settings - The lowest level written, and whether to write readable text.
 * @param destination - Where the lines go; defaults to stdout. Tests pass one that collects them.
 * @returns The logger.
 * @example
 * createLogger({ level: 'info', isPretty: false }).info({ feedId }, 'Feed refreshed') // {"level":"info","time":"…","feedId":"…","message":"Feed refreshed"}
 */
export function createLogger({ level, isPretty }: LoggerSettings, destination?: DestinationStream): Logger {
    const options: LoggerOptions = {
        level,
        messageKey: 'message',
        base: undefined,
        timestamp: pino.stdTimeFunctions.isoTime,
        formatters: { level: (label) => ({ level: label }) },
        hooks: {
            logMethod(args, method) {
                const [first, ...rest] = args;
                const fields = first instanceof Error ? { err: describeError(first) } : withErrorsDescribed(first);

                // pino types args as its string-first overload; the values pass through unchanged in kind.
                method.apply(this, [fields, ...rest.map((arg) => withErrorsDescribed(arg))] as Parameters<typeof method>);
            },
        },
    };
    const output = destination ?? (isPretty ? pretty({ sync: true, singleLine: true, colorize: true }) : pino.destination({ sync: true }));

    return pino(options, output);
}

/**
 * A log argument with every error in it described: the value itself, or inside plain objects and arrays.
 *
 * @remarks Other objects (a Date, a class instance) are left as they are, for pino to write as it always does.
 * @param value - A log argument or one of its fields.
 * @param depth - How deep this value sits; the search stops at {@link MAX_ERROR_DEPTH}.
 * @returns The value with each Error replaced by its description.
 */
function withErrorsDescribed(value: unknown, depth = 0): unknown {
    if (value instanceof Error)
        return describeError(value);

    if (depth >= MAX_ERROR_DEPTH)
        return value;

    if (Array.isArray(value))
        return value.map((item) => withErrorsDescribed(item, depth + 1));

    if (!isPlainObject(value))
        return value;

    return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, withErrorsDescribed(field, depth + 1)]));
}

/**
 * Whether a value is a plain object (`{ … }`), not a Date, a class instance or null.
 *
 * @param value - Any value.
 * @returns True for an object whose prototype is Object's, or none.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null)
        return false;

    const prototype: unknown = Object.getPrototypeOf(value);

    return prototype === Object.prototype || prototype === null;
}

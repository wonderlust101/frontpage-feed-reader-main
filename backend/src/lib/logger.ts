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

/**
 * Builds a logger: one JSON line per event on stdout (`level` as a word, `message`, `time`, then the fields), or
 * readable text for a terminal.
 *
 * @remarks Writes synchronously, so a line logged just before `process.exit` is never lost; at this server's volume that
 * costs nothing. pino-pretty runs as a stream in this thread, not as a worker transport. Any `Error` passed as the first
 * argument or as a top-level field is replaced by `describeError(err)` first: a safety net, since pino's own error
 * output copies the message and every property, and a Drizzle query error holds the SQL and its values there.
 * Callers still pass `describeError(err)` themselves.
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

                method.apply(this, [describeErrors(first), ...rest] as Parameters<typeof method>);
            },
        },
    };
    const output = destination ?? (isPretty ? pretty({ sync: true, singleLine: true, colorize: true }) : pino.destination({ sync: true }));

    return pino(options, output);
}

/**
 * A log call's first argument with every error in it described.
 *
 * @param value - What was passed first: an Error, a fields object, or the message.
 * @returns `{ err: description }` for an Error, the fields with each top-level Error described, or the value unchanged.
 */
function describeErrors(value: unknown): unknown {
    if (value instanceof Error)
        return { err: describeError(value) };

    if (typeof value !== 'object' || value === null)
        return value;

    return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, field instanceof Error ? describeError(field) : field]));
}

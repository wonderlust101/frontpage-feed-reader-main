// createLogger: the production JSON line Railway reads, levels and silent, and the safety net that describes raw errors.

import { describe, expect, test } from 'bun:test';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import { createLogger, type LogLevel } from '../../src/lib/logger';

const SECRET = 'secret@example.com';

// A production logger writing into an array, one entry per line.
function captureLogger(level: LogLevel = 'debug') {
    const lines: string[] = [];
    const logger = createLogger({ level, isPretty: false }, { write: (line: string) => lines.push(line) });

    return { logger, lines };
}

// A failed query whose SQL and values hold a reader's email, as Drizzle throws it.
function failedQuery(): DrizzleQueryError {
    return new DrizzleQueryError(`select * from users where email = $1 -- ${SECRET}`, [SECRET], new Error('connection refused'));
}

describe('createLogger in production', () => {
    test('writes one JSON line with level, message, time and fields, and no pid or hostname', () => {
        const { logger, lines } = captureLogger();

        logger.info({ feedId: 'f1' }, 'Feed refreshed');

        expect(lines).toHaveLength(1);
        expect(lines[0]?.endsWith('\n')).toBe(true);
        expect(lines[0]?.trimEnd()).not.toContain('\n');

        const line = JSON.parse(lines[0] ?? '');

        expect(line).toMatchObject({ level: 'info', message: 'Feed refreshed', feedId: 'f1' });
        expect(typeof line.time).toBe('string');
        expect(line).not.toHaveProperty('pid');
        expect(line).not.toHaveProperty('hostname');
    });

    test('drops lines below its level', () => {
        const { logger, lines } = captureLogger('warn');

        logger.info('hidden');
        logger.warn('shown');

        expect(lines).toHaveLength(1);
        expect(JSON.parse(lines[0] ?? '')).toMatchObject({ level: 'warn', message: 'shown' });
    });

    test('silent writes nothing', () => {
        const { logger, lines } = captureLogger('silent');

        logger.error('hidden');

        expect(lines).toHaveLength(0);
    });
});

describe('createLogger safety net', () => {
    test('describes an Error passed first, keeping no SQL, values or message from it', () => {
        const { logger, lines } = captureLogger();

        logger.error(failedQuery(), 'Query failed');

        expect(lines[0]).not.toContain(SECRET);
        expect(lines[0]).not.toContain('params');
        expect(JSON.parse(lines[0] ?? '')).toMatchObject({ message: 'Query failed', err: expect.stringContaining('DrizzleQueryError') });
    });

    test('describes an Error in any top-level field', () => {
        const { logger, lines } = captureLogger();

        logger.error({ err: failedQuery() }, 'As err');
        logger.error({ cause: failedQuery(), feedId: 'f1' }, 'As cause');

        expect(lines.join('')).not.toContain(SECRET);
        expect(JSON.parse(lines[1] ?? '')).toMatchObject({ feedId: 'f1', cause: expect.stringContaining('DrizzleQueryError') });
    });

    test('describes an Error nested in a field or held in an array', () => {
        const { logger, lines } = captureLogger();

        logger.error({ context: { err: failedQuery() }, failures: [failedQuery()] }, 'Nested');

        expect(lines[0]).not.toContain(SECRET);
        expect(JSON.parse(lines[0] ?? '')).toMatchObject({
            context: { err: expect.stringContaining('DrizzleQueryError') },
            failures: [expect.stringContaining('DrizzleQueryError')],
        });
    });

    test('describes an Error passed as a format argument', () => {
        const { logger, lines } = captureLogger();

        logger.error('Query failed: %o', failedQuery());

        expect(lines[0]).not.toContain(SECRET);
        expect(lines[0]).toContain('DrizzleQueryError');
    });

    test('leaves other values as pino writes them, a Date included', () => {
        const { logger, lines } = captureLogger();
        const at = new Date('2026-12-22T10:00:00.000Z');

        logger.info({ at, counts: { fetched: 2 } }, 'Burst');

        expect(JSON.parse(lines[0] ?? '')).toMatchObject({ at: '2026-12-22T10:00:00.000Z', counts: { fetched: 2 } });
    });
});

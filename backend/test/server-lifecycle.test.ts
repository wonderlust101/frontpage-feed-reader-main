import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { DrizzleQueryError } from 'drizzle-orm';
import { logger } from '../src/config/logger';
import { exitOnCrash, shutdown } from '../src/server-lifecycle';

// A server whose close() finishes at once, as Node's does once open requests end.
const server = { close: (done: () => void) => done() };

// Runs shutdown and resolves with the exit code it chose.
function exitCodeOf(closeDatabase: () => Promise<void>, stopJobs?: () => Promise<void>): Promise<number> {
    return new Promise((resolve) => {
        shutdown(server, { stopJobs, closeDatabase }, resolve);
    });
}

afterEach(() => {
    mock.restore();
});

describe('shutdown', () => {
    test('exits with 0 once the database is closed', async () => {
        const closeDatabase = mock(() => Promise.resolve());

        expect(await exitCodeOf(closeDatabase)).toBe(0);
        expect(closeDatabase).toHaveBeenCalledTimes(1);
    });

    test('still exits, with 1, when closing the database fails', async () => {
        const logged = spyOn(logger, 'error');

        expect(await exitCodeOf(() => Promise.reject(new Error('pool already ended')))).toBe(1);
        expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('Error: pool already ended') }, 'Shutdown failed');
    });

    test('resolves only once it has chosen the exit code', async () => {
        const exit = mock((_code: number) => {});

        await shutdown(server, { closeDatabase: () => Promise.resolve() }, exit);

        expect(exit).toHaveBeenCalledWith(0);
    });

    test('never rejects, even when closing the database fails', async () => {
        const exit = mock((_code: number) => {});

        expect(await shutdown(server, { closeDatabase: () => Promise.reject(new Error('pool already ended')) }, exit)).toBeUndefined();
        expect(exit).toHaveBeenCalledWith(1);
    });

    test('stops the scheduler at once, and closes the database only after its burst has finished', async () => {
        let finishBurst = () => {};
        const stopJobs = mock(() => new Promise<void>((resolve) => {
            finishBurst = resolve;
        }));
        const closeDatabase = mock(() => Promise.resolve());
        const exitCode = exitCodeOf(closeDatabase, stopJobs);

        expect(stopJobs).toHaveBeenCalledTimes(1);

        await Bun.sleep(10);
        expect(closeDatabase).not.toHaveBeenCalled();

        finishBurst();

        expect(await exitCode).toBe(0);
        expect(closeDatabase).toHaveBeenCalledTimes(1);
    });
});

describe('shutdown with an email on its way', () => {
    test('waits for it once the last request is answered, and only then closes the database', async () => {
        const steps: string[] = [];
        const lastRequest = Promise.withResolvers<void>();
        const email = Promise.withResolvers<void>();
        const busyServer = { close: (done: () => void) => void lastRequest.promise.then(done) };
        const closing = shutdown(busyServer, {
            finishEmails: () => {
                steps.push('emails');

                return email.promise;
            },
            closeDatabase: async () => void steps.push('database'),
        }, () => void steps.push('exit'));

        await Bun.sleep(5);
        expect(steps).toEqual([]);

        lastRequest.resolve();
        await Bun.sleep(5);
        expect(steps).toEqual(['emails']);

        email.resolve();
        await closing;
        expect(steps).toEqual(['emails', 'database', 'exit']);
    });
});

describe('exitOnCrash', () => {
    test('logs an error nothing caught, described, and exits with 1', () => {
        const logged = spyOn(logger, 'error');
        const exit = mock((_code: number) => {});

        exitOnCrash(new DrizzleQueryError('select * from users where email = $1', ['secret@example.com'], new Error('boom')), exit);

        expect(logged).toHaveBeenCalledWith({ error: expect.stringContaining('DrizzleQueryError') }, 'Crashed: nothing caught this error');
        expect(JSON.stringify(logged.mock.calls)).not.toContain('secret@example.com');
        expect(exit).toHaveBeenCalledWith(1);
    });
});

import { expect } from 'bun:test';
import { HttpError } from '../../src/errors';

/**
 * Awaits a call that must fail, so the test can check the error's status and code.
 *
 * @param call - The promise that must reject.
 * @returns The HttpError it rejected with.
 * @throws {Error} When it resolves, or rejects with something else.
 */
export async function httpErrorFrom(call: Promise<unknown>): Promise<HttpError> {
    const err = await call.then(
        () => null,
        (thrown: unknown) => thrown,
    );

    expect(err).toBeInstanceOf(HttpError);

    return err as HttpError;
}

/**
 * Runs a call that must throw, so the test can check the error's status and code.
 *
 * @param call - The function that must throw.
 * @returns The HttpError it threw.
 * @throws {Error} When it returns, or throws something else.
 */
export function httpErrorThrownBy(call: () => unknown): HttpError {
    try {
        call();
    } catch (err) {
        if (err instanceof HttpError)
            return err;

        throw err;
    }

    throw new Error('expected the call to throw');
}

import type { Database } from '../../src/db';

/**
 * Starts a request and holds its next query of a kind, as a slow moment would, so a test can let something else happen first.
 * A query inside a transaction isn't held, and a request that never asks it just ends.
 *
 * @param db - The test app's database.
 * @param isHeld - Whether to hold this query.
 * @param start - Starts the request.
 * @returns `release`, which lets the query go and answers with the request's result.
 */
export async function holdNextQuery<T>(
    db: Database,
    isHeld: (text: string, values: unknown[]) => boolean,
    start: () => Promise<T>,
): Promise<{ release: () => Promise<T> }> {
    const { $client: client } = db as unknown as { $client: { query: (text: string, values: unknown[], options: unknown) => Promise<unknown> } };
    const original = client.query;
    const gate = Promise.withResolvers<void>();
    const reached = Promise.withResolvers<void>();

    client.query = async (text, values, options) => {
        if (isHeld(text, values ?? [])) {
            client.query = original;
            reached.resolve();
            await gate.promise;
        }

        return original.call(client, text, values, options);
    };

    const running = start();

    await Promise.race([reached.promise, running]);

    return {
        release: () => {
            gate.resolve();

            return running;
        },
    };
}

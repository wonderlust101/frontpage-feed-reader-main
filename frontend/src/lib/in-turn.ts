// Runs tasks that share a key one after another, in the order they were asked for; other keys run alongside. One queue
// for the tab, so two screens saving the same row still take turns.

const running = new Map<string, Promise<unknown>>();

// Several keys: it waits for the last task of each, and holds them all.
export async function inTurn<T>(key: string | string[], task: () => Promise<T>): Promise<T> {
    const keys = [key].flat();
    const before = keys.map((one) => running.get(one));
    const turn = (async () => {
        // A task before failing is its caller's to handle; this one runs regardless.
        for (const one of before)
            await one?.catch(() => undefined);

        return task();
    })();

    for (const one of keys)
        running.set(one, turn);

    try {
        return await turn;
    } finally {
        for (const one of keys) {
            if (running.get(one) === turn)
                running.delete(one);
        }
    }
}

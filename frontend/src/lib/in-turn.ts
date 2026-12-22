// Runs tasks that share a key one after another, in the order they were asked for; other keys run alongside. One queue
// for the tab, so two screens saving the same row still take turns.

const running = new Map<string, Promise<unknown>>();

export async function inTurn<T>(key: string, task: () => Promise<T>): Promise<T> {
    const before = running.get(key);
    const turn = (async () => {
        // The task before failing is its caller's to handle; this one runs regardless.
        await before?.catch(() => undefined);

        return task();
    })();

    running.set(key, turn);

    try {
        return await turn;
    } finally {
        if (running.get(key) === turn)
            running.delete(key);
    }
}

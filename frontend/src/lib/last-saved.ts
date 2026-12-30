// What the server last took for a row (a name, a color, a category) while changes to it are on their way. A refused one goes
// back to that: the row on screen may already show another change that was refused too.

export interface LastSaved<T> {
    // A change of the row begins; `shown` is its value before it, which is the saved one if no other change is on its way.
    begin: (id: string, shown: T) => void;
    // The change was saved as `value`.
    saved: (id: string, value: T) => void;
    // The change was refused: what the row is saved as.
    refused: (id: string) => T;
}

export function createLastSaved<T>(): LastSaved<T> {
    const rows = new Map<string, { value: T; waiting: number }>();

    function end(id: string): { value: T } {
        const row = rows.get(id)!;

        row.waiting -= 1;

        if (row.waiting === 0)
            rows.delete(id);

        return row;
    }

    return {
        begin: (id, shown) => {
            const row = rows.get(id) ?? { value: shown, waiting: 0 };

            row.waiting += 1;
            rows.set(id, row);
        },
        saved: (id, value) => {
            end(id).value = value;
        },
        refused: (id) => end(id).value,
    };
}

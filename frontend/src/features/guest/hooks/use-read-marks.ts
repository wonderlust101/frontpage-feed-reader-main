// A guest's read marks, kept in localStorage. Saves reach every user of the hook and other open tabs; blocked storage
// falls back to an in-memory copy for the visit.

import 'client-only';
import { useSyncExternalStore } from 'react';
import { parseReadMarks, READ_MARKS_KEY, type ReadMarks } from '../read-marks';

const listeners = new Set<() => void>();

let memoryRaw: string | null = null;

let cached: { raw: string | null; state: ReadMarks } | null = null;

// False once a save fails (a full quota): storage then holds an older value, so memory is the truth until a save works.
let storageWritable = true;

// null until the browser's copy is read (on the server and in the first paint), so rows paint unread first.
export function useReadMarks(): ReadMarks | null {
    return useSyncExternalStore(subscribe, readMarks, () => null);
}

function subscribe(listener: () => void) {
    listeners.add(listener);

    function onStorage(event: StorageEvent) {
        if (event.key === READ_MARKS_KEY || event.key === null)
            listener();
    }

    window.addEventListener('storage', onStorage);

    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
}

// The current state, the same object until it changes; a changed read (a first visit, pruned marks) is saved at once.
export function readMarks(): ReadMarks {
    let raw = memoryRaw;

    try {
        raw = localStorage.getItem(READ_MARKS_KEY);
    } catch {
        // Blocked storage: this visit's in-memory copy stands in.
    }

    if (cached && (raw === cached.raw || !storageWritable))
        return cached.state;

    const state = parseReadMarks(raw, new Date());

    if (JSON.stringify(state) !== raw)
        return write(state);

    cached = { raw, state };

    return state;
}

export function saveReadMarks(state: ReadMarks): void {
    write(state);
    listeners.forEach((listener) => listener());
}

function write(state: ReadMarks): ReadMarks {
    memoryRaw = JSON.stringify(state);
    cached = { raw: memoryRaw, state };

    try {
        localStorage.setItem(READ_MARKS_KEY, memoryRaw);
        storageWritable = true;
    } catch {
        // Storage can be unavailable in private windows or full; the in-memory copy still holds for this visit.
        storageWritable = false;
    }

    return state;
}

// The current time for date text: null on the server and while hydrating, then a stored date that moves each minute.

import { useSyncExternalStore } from 'react';

const MINUTE = 60_000;

// One stored date for the page: a new Date per read would make React redraw forever.
let current = new Date();
const listeners = new Set<() => void>();
let interval: ReturnType<typeof setInterval> | undefined;

function tick() {
    current = new Date();
    listeners.forEach((listener) => listener());
}

function syncInterval() {
    clearInterval(interval);
    interval = document.visibilityState === 'visible' ? setInterval(tick, MINUTE) : undefined;
}

function onVisibility() {
    if (document.visibilityState === 'visible') {
        tick();
    }

    syncInterval();
}

function subscribe(listener: () => void) {
    // A list shown again after hours hidden is never behind.
    current = new Date();

    if (listeners.size === 0) {
        document.addEventListener('visibilitychange', onVisibility);
        syncInterval();
    }

    listeners.add(listener);

    return () => {
        listeners.delete(listener);

        if (listeners.size === 0) {
            document.removeEventListener('visibilitychange', onVisibility);
            clearInterval(interval);
            interval = undefined;
        }
    };
}

export function useNow(): Date | null {
    return useSyncExternalStore(
        subscribe,
        () => current,
        () => null,
    );
}

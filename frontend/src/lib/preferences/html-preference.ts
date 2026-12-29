// A saved preference as a hook. Each call makes its own store, so create one hook per preference and share it: two
// hooks for one setting would not update each other.

import 'client-only';
import { useEffect, useSyncExternalStore } from 'react';
import type { SavedPreference } from './saved-preferences';

const blockedListeners = new Set<() => void>();
let isStorageBlocked = false;

export function createHtmlPreference<const Preference extends SavedPreference>({ key: storageKey, attribute, values }: Preference) {
    type Choice = Preference['values'][number] | 'auto';

    const listeners = new Set<() => void>();
    let memoryChoice: Choice = 'auto';
    let cached: Choice | undefined;

    function subscribe(listener: () => void) {
        if (listeners.size === 0)
            window.addEventListener('storage', onStorage);

        listeners.add(listener);

        return () => {
            listeners.delete(listener);

            if (listeners.size > 0)
                return;

            window.removeEventListener('storage', onStorage);

            // Another tab's change now goes unheard, so the next reader looks again. A choice that can't be saved is only here.
            if (!isStorageBlocked)
                cached = undefined;
        };
    }

    // Another tab changed storage; a null key means it cleared everything.
    function onStorage(event: StorageEvent) {
        if (event.key !== storageKey && event.key !== null)
            return;

        cached = undefined;
        listeners.forEach((listener) => listener());
    }

    function read(): Choice {
        cached ??= readStorage();

        return cached;
    }

    function readStorage(): Choice {
        try {
            const stored = localStorage.getItem(storageKey);

            return values.find((value) => value === stored) ?? 'auto';
        } catch {
            setStorageBlocked(true);

            return memoryChoice;
        }
    }

    function store(choice: Choice) {
        memoryChoice = choice;
        cached = choice;

        try {
            if (choice === 'auto') {
                localStorage.removeItem(storageKey);
            } else {
                localStorage.setItem(storageKey, choice);
            }

            setStorageBlocked(false);
        } catch {
            // Private windows and full storage refuse the write; the cached choice still holds for this visit.
            setStorageBlocked(true);
        }

        listeners.forEach((listener) => listener());
    }

    return function usePreference(): [Choice, (choice: Choice) => void] {
        const choice = useSyncExternalStore<Choice>(subscribe, read, () => 'auto');

        useEffect(() => {
            if (choice === 'auto') {
                delete document.documentElement.dataset[attribute];
            } else {
                document.documentElement.dataset[attribute] = choice;
            }
        }, [choice]);

        return [choice, store];
    };
}

// True while this browser refuses to save: choices then last only for this visit.
export function useStorageBlocked(): boolean {
    return useSyncExternalStore(subscribeBlocked, isStorageBlockedNow, () => false);
}

// The same, read at once: right after a write, before the hook's render catches up.
export function isStorageBlockedNow(): boolean {
    return isStorageBlocked;
}

function setStorageBlocked(isBlocked: boolean) {
    if (isStorageBlocked === isBlocked)
        return;

    isStorageBlocked = isBlocked;
    // Later, since a read can find storage blocked mid-render, and React forbids updating another component then.
    queueMicrotask(() => blockedListeners.forEach((listener) => listener()));
}

function subscribeBlocked(listener: () => void) {
    blockedListeners.add(listener);

    return () => blockedListeners.delete(listener);
}

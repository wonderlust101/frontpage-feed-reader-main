// Whether a media query matches, kept current: the page's width (the sidebar from lg) or the pointer (touch menus).

import { useSyncExternalStore } from 'react';

interface Watcher {
    matches: () => boolean;
    subscribe: (onChange: () => void) => () => void;
}

// One per query for the page's life: every row's menu reads it on each render, and the same functions each time mean
// React never subscribes again. The list is made on first use, which is never on the server.
const watchers = new Map<string, Watcher>();

function watcherFor(query: string): Watcher {
    let watcher = watchers.get(query);

    if (!watcher) {
        let list: MediaQueryList | undefined;
        const open = () => (list ??= matchMedia(query));

        watcher = {
            matches: () => open().matches,
            subscribe: (onChange) => {
                const opened = open();

                opened.addEventListener('change', onChange);

                return () => opened.removeEventListener('change', onChange);
            },
        };
        watchers.set(query, watcher);
    }

    return watcher;
}

// `serverValue`: what the server draws, before the page knows the screen.
export function useMediaQuery(query: string, serverValue: boolean): boolean {
    const { matches, subscribe } = watcherFor(query);

    return useSyncExternalStore(subscribe, matches, () => serverValue);
}

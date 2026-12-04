// Media queries a test can switch (setMedia), installed by the preload before any code reads one, since useMediaQuery
// keeps one list per query for the page's life. A query nobody set answers as happy-dom does.

const overrides = new Map<string, boolean>();
const lists = new Map<string, EventTarget>();

export function installMedia() {
    const real = window.matchMedia.bind(window);

    // One list per query, so a change reaches every listener on it; its answer is read at the time it is asked.
    function matchMedia(query: string): MediaQueryList {
        let list = lists.get(query);

        if (!list) {
            list = Object.defineProperties(new EventTarget(), {
                media: { value: query },
                matches: { get: () => overrides.get(query) ?? real(query).matches },
            });
            lists.set(query, list);
        }

        return list as MediaQueryList;
    }

    Object.assign(globalThis, { matchMedia });
    window.matchMedia = matchMedia;
}

export function setMedia(query: string, matches: boolean) {
    overrides.set(query, matches);
    lists.get(query)?.dispatchEvent(new Event('change'));
}

// Every query back to happy-dom's answer; each one that was set says it changed.
export function resetMedia() {
    const changed = [...overrides.keys()];

    overrides.clear();
    changed.forEach((query) => lists.get(query)?.dispatchEvent(new Event('change')));
}

// The reader whose pages this tab shows, by id. Every tab of a browser shares one session cookie, so each request says whose
// page it is from: once somebody else has signed in, in another tab, the API answers 401 instead of changing their lists.

const LEFT_KEY = 'frontpage-left-reader';

let shownId: string | null = null;

// Null when the pages are nobody's, or the server couldn't say whose.
export function showReader(id: string | null): void {
    shownId = id;
}

// `path` naming that reader, unless it names one already.
export function fromShownReader(path: string): string {
    if (!shownId || path.includes('reader='))
        return path;

    return `${path}${path.includes('?') ? '&' : '?'}reader=${shownId}`;
}

// Kept across the full load that leaves these pages, so the next one can say when it is somebody else's.
export function rememberLeftReader(): void {
    if (!shownId)
        return;

    try {
        sessionStorage.setItem(LEFT_KEY, shownId);
    } catch {
        // No notice, nothing else lost.
    }
}

// The reader whose page was left, once.
export function takeLeftReader(): string | null {
    try {
        const id = sessionStorage.getItem(LEFT_KEY);

        sessionStorage.removeItem(LEFT_KEY);

        return id;
    } catch {
        return null;
    }
}

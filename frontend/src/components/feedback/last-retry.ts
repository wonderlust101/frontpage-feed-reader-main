// The last Try Again on an error page, kept outside it: a retry that fails makes the error boundary draw a fresh page, which
// reads it here. Only a browser click sets it, so a server render always starts idle.

export interface Retry {
    at: Date;
    tries: number;
}

let lastRetry: (Retry & { path: string }) | null = null;

// shortcut: any error on the same address within 30 s of a click reads as that retry failing; a real "retry done" signal
// from Next would replace this.
const RETRY_WINDOW_MS = 30_000;

export function rememberRetry(retry: Retry) {
    lastRetry = { ...retry, path: window.location.pathname };
}

export function recentRetry(): Retry | null {
    const recent = typeof window !== 'undefined' && lastRetry && lastRetry.path === window.location.pathname && Date.now() - lastRetry.at.getTime() < RETRY_WINDOW_MS;

    return recent ? lastRetry : null;
}

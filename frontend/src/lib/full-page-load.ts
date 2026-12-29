// Leaving the reader's pages with a full load, not a client navigation: Next keeps visited routes alive in hidden
// <Activity> trees, so only a fresh page drops the last reader's cached lists and drafts from memory.

import 'client-only';
import { signedOutHref } from './routes';
import { rememberLeftReader } from './shown-reader';

export function loadPage(url: string): void {
    window.location.assign(url);
}

// The session is gone, or somebody else's now: end a dead one, and come back to this page as whoever is there.
export function endSession(): void {
    rememberLeftReader();
    loadPage(signedOutHref(window.location.pathname + window.location.search));
}

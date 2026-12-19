// Leaving the reader's pages with a full load, not a client navigation: Next keeps visited routes alive in hidden
// <Activity> trees, so only a fresh page drops the last reader's cached lists and drafts from memory.

import 'client-only';
import { signedOutHref } from './routes';

export function loadPage(url: string): void {
    window.location.assign(url);
}

// The session is gone: end it and come back to this page as a guest.
export function endSession(): void {
    loadPage(signedOutHref(window.location.pathname + window.location.search));
}

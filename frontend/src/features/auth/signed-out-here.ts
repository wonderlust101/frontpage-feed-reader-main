// Signing out on this device without the server: without its page key the session cookie opens nothing (docs/auth.md). A
// full load would need a connection, so the reader's pages are taken down where they stand, in every tab.

import 'client-only';
import { pageKeyCookie } from '@frontpage/shared';
import { useSyncExternalStore } from 'react';
import { apiRequest } from '@/lib/api/browser';
import { readBrowserCookie, siteCookie } from '@/lib/browser-cookie';
import { forgetEmailChange, forgetPendingEmail, forgetSignInEmail } from './forget-emails';

const PAGE_KEY = pageKeyCookie(process.env.AUTH_COOKIE_PREFIX);

// Whether this browser was signed in as the page loaded.
const wasSignedIn = hasPageKey();

let isSignedOut = false;
let otherTabs: BroadcastChannel | null = null;
const listeners = new Set<() => void>();

// False when it is still there: then the session cookie works, and nobody may be told they are signed out.
export function dropPageKey(): boolean {
    const domain = process.env.AUTH_COOKIE_DOMAIN;

    // The API sets the key for the domain it shares with the site, and only the same domain deletes it.
    document.cookie = siteCookie(PAGE_KEY, '', 0) + (domain ? `; domain=${domain}` : '');

    if (hasPageKey())
        return false;

    reachOtherTabs()?.postMessage(null);

    return true;
}

export function closeReaderPages(isClosed = true): void {
    isSignedOut = isClosed;
    listeners.forEach((listener) => listener());
}

export function useSignedOutHere(): boolean {
    return useSyncExternalStore(subscribe, () => isSignedOut, () => false);
}

// Online, the server ends the session, which leaves the reader's devices. Not once there is a page key again: somebody has
// signed in since. A failure is left to this browser's next visit, which ends it too. False when nothing answered.
export async function finishSignOut(): Promise<boolean> {
    if (hasPageKey())
        return true;

    const { failure } = await apiRequest('POST', '/api/auth/sign-out', {});

    return failure?.status !== 0;
}

// Somebody signed in in another tab since this page loaded. Never true of a page key that was there by then, though the server
// saw a guest: loading the page again for that one would go on for ever.
export function hasSignedInSince(): boolean {
    return !wasSignedIn && hasPageKey();
}

function hasPageKey(): boolean {
    return Boolean(readBrowserCookie(PAGE_KEY));
}

function subscribe(listener: () => void) {
    reachOtherTabs();
    listeners.add(listener);

    return () => void listeners.delete(listener);
}

// Opened once and kept: a page that Next keeps hidden doesn't listen, and must be closed when it comes back.
function reachOtherTabs(): BroadcastChannel | null {
    if (!otherTabs && typeof BroadcastChannel !== 'undefined') {
        otherTabs = new BroadcastChannel('frontpage-signed-out');
        otherTabs.onmessage = () => {
            forgetEmailChange();
            forgetPendingEmail();
            forgetSignInEmail();
            closeReaderPages();
        };
        // A page the browser put away whole, for its Back button, heard nothing meanwhile.
        window.addEventListener('pageshow', ({ persisted }) => {
            if (persisted && !hasPageKey())
                closeReaderPages();
        });
    }

    return otherTabs;
}

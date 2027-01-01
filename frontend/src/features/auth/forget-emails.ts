// Forgetting the addresses a browser holds between auth steps. Apart from email-storage.ts, which brings zod along: signing out,
// on every page of the reader's, has to work without downloading more code.

import { siteCookie } from '@/lib/browser-cookie';

export const PENDING_KEY = 'frontpage-pending-email';

export const CHANGE_KEY = 'frontpage-email-change';

export const SIGN_IN_KEY = 'frontpage-sign-in-email';

// Whose code is waiting, never for which address: the server can't see sessionStorage, and draws the form open by this.
export const EMAIL_CHANGE_COOKIE = 'frontpage-email-change';

export function forgetPendingEmail(): void {
    tryStorage(() => sessionStorage.removeItem(PENDING_KEY), undefined);
}

export function forgetEmailChange(): void {
    tryStorage(() => {
        sessionStorage.removeItem(CHANGE_KEY);
        document.cookie = siteCookie(EMAIL_CHANGE_COOKIE, '', 0);
    }, undefined);
}

export function forgetSignInEmail(): void {
    tryStorage(() => localStorage.removeItem(SIGN_IN_KEY), undefined);
}

export function tryStorage<T>(action: () => T, fallback: T): T {
    try {
        return action();
    } catch {
        return fallback;
    }
}

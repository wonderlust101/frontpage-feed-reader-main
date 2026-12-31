// Hands the reader's email between auth steps, never in a URL the server sees: same tab via sessionStorage, a reset link's
// new tab via localStorage (while the link lasts), and an email's link via its #fragment, which browsers never send on.

import { CODE_LIFETIME_MINUTES, RESET_TOKEN_MINUTES } from '@frontpage/shared';
import { siteCookie } from '@/lib/browser-cookie';
import { emailSchema } from './schemas';

interface EmailChange { readerId: string; email: string; savedAt: number; isNewCode: boolean }

const PENDING_KEY = 'frontpage-pending-email';

const SIGN_IN_KEY = 'frontpage-sign-in-email';

const CHANGE_KEY = 'frontpage-email-change';

// Whose code is waiting, never for which address: the server can't see sessionStorage, and draws the form open by this.
export const EMAIL_CHANGE_COOKIE = 'frontpage-email-change';

const PENDING_MAX_AGE_MS = CODE_LIFETIME_MINUTES * 60 * 1000;

const SIGN_IN_MAX_AGE_MS = RESET_TOKEN_MINUTES * 60 * 1000;

export function rememberPendingEmail(email: string): void {
    tryStorage(() => sessionStorage.setItem(PENDING_KEY, JSON.stringify({ email, savedAt: Date.now() })), undefined);
}

// null when there is none, its code has expired, or storage is unavailable.
export function readPendingEmail(): string | null {
    return tryStorage(() => readFreshEmail(sessionStorage.getItem(PENDING_KEY), PENDING_MAX_AGE_MS), null);
}

export function forgetPendingEmail(): void {
    tryStorage(() => sessionStorage.removeItem(PENDING_KEY), undefined);
}

// The address a signed-in reader is moving to, while its code lasts. `isNewCode`: an earlier code was sent before it.
export function rememberEmailChange(readerId: string, email: string, isNewCode = false): void {
    tryStorage(() => saveEmailChange({ readerId, email, savedAt: Date.now(), isNewCode }), undefined);
}

// null too for anyone but the reader who saved it.
export function readEmailChange(readerId: string): string | null {
    return tryStorage(() => readFreshEmail(sessionStorage.getItem(CHANGE_KEY), PENDING_MAX_AGE_MS, readerId), null);
}

// About the change readEmailChange just gave.
export function isNewCodeRemembered(): boolean {
    return tryStorage(() => (JSON.parse(sessionStorage.getItem(CHANGE_KEY) ?? 'null') as { isNewCode?: unknown } | null)?.isNewCode === true, false);
}

export function forgetEmailChange(): void {
    tryStorage(() => {
        sessionStorage.removeItem(CHANGE_KEY);
        document.cookie = siteCookie(EMAIL_CHANGE_COOKIE, '', 0);
    }, undefined);
}

// Forgets the change while its code is being checked. The answer puts it back, with its own time so it never outlives the
// code, unless a newer one is remembered by then.
export function takeEmailChange(): () => void {
    const saved = tryStorage(() => sessionStorage.getItem(CHANGE_KEY), null);

    forgetEmailChange();

    return function putBack() {
        tryStorage(() => {
            if (saved && !sessionStorage.getItem(CHANGE_KEY))
                saveEmailChange(JSON.parse(saved) as EmailChange);
        }, undefined);
    };
}

export function rememberSignInEmail(email: string): void {
    tryStorage(() => localStorage.setItem(SIGN_IN_KEY, JSON.stringify({ email, savedAt: Date.now() })), undefined);
}

// Clears the saved address as it reads it.
export function takeSignInEmail(): string | null {
    const email = readSignInEmail();

    tryStorage(() => localStorage.removeItem(SIGN_IN_KEY), undefined);

    return email;
}

// The address an email's link carries as "#email=…", or null when there is none or it isn't an address.
export function readLinkedEmail(): string | null {
    const email = new URLSearchParams(window.location.hash.slice(1)).get('email');

    return email && emailSchema.safeParse({ email }).success ? email : null;
}

// Reads without clearing (forgot-password only peeks).
export function readSignInEmail(): string | null {
    return tryStorage(() => readFreshEmail(localStorage.getItem(SIGN_IN_KEY), SIGN_IN_MAX_AGE_MS), null);
}

function saveEmailChange(change: EmailChange): void {
    const msLeft = change.savedAt + PENDING_MAX_AGE_MS - Date.now();

    sessionStorage.setItem(CHANGE_KEY, JSON.stringify(change));
    document.cookie = siteCookie(EMAIL_CHANGE_COOKIE, encodeURIComponent(change.readerId), Math.max(0, Math.ceil(msLeft / 1000)));
}

function tryStorage<T>(action: () => T, fallback: T): T {
    try {
        return action();
    } catch {
        return fallback;
    }
}

// Throws on invalid JSON; tryStorage turns that into null.
function readFreshEmail(saved: string | null, maxAgeMs: number, readerId?: string): string | null {
    if (!saved)
        return null;

    const parsed: unknown = JSON.parse(saved);

    if (typeof parsed !== 'object' || parsed === null || !('email' in parsed) || !('savedAt' in parsed))
        return null;

    if (readerId !== undefined && (!('readerId' in parsed) || parsed.readerId !== readerId))
        return null;

    const { email, savedAt } = parsed;
    const fresh = typeof savedAt === 'number' && Date.now() - savedAt < maxAgeMs;

    return fresh && typeof email === 'string' ? email : null;
}

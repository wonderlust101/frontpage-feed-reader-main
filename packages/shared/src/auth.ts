// Auth rules both sides must agree on: the API enforces them (Better Auth) and the frontend forms check and show them.
// Change them here only, so the forms never promise something the API rejects.

export const MAX_NAME_LENGTH = 100;

export const MIN_PASSWORD_LENGTH = 8;

export const MAX_PASSWORD_LENGTH = 128;

export const CODE_LENGTH = 6;

// Long enough for a slow inbox or a switch from phone to laptop.
export const CODE_LIFETIME_MINUTES = 10;

export const RESET_TOKEN_MINUTES = 60;

// How long the old address can take back an account that was moved to another email: a holiday without reading mail, and no
// longer, as an inbox the reader gave up keeps this power meanwhile.
export const EMAIL_UNDO_DAYS = 7;

// How long an address the account left is remembered, to know which of two is the older one.
export const OLD_EMAIL_DAYS = 30;

// The second key of a sign-in: the session cookie opens nothing without it, and the site's page can delete it, so signing
// out works with no connection. `prefix`: the session cookie's own (AUTH_COOKIE_PREFIX), which keeps staging's apart.
export function pageKeyCookie(prefix?: string): string {
    return `${prefix || 'frontpage'}-page-key`;
}

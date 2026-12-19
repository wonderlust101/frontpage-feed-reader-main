// A guest's page layouts, kept per device in a cookie the server reads, so a list's first paint has its layout. Compact
// (`all:c,c/world-news:m,f/<uuid>:l`) and capped at 60 pages, oldest first out, to stay well under 4 KB.

import type { PageLayout } from '@frontpage/shared';
import type { ItemScope } from '@/lib/query/keys';
import { parseScopeKey, scopeKey, type ScopeKey } from './guest-scope';

export const GUEST_LAYOUTS_COOKIE = 'frontpage-guest-layouts';

const MAX_ENTRIES = 60;

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

const CODES: Record<PageLayout, string> = { list: 'l', media: 'm', cards: 'c' };

const LAYOUTS: Record<string, PageLayout> = { l: 'list', m: 'media', c: 'cards' };

// Page key → layout, oldest first. A page that isn't there shows its default.
export type GuestLayouts = ReadonlyMap<ScopeKey, PageLayout>;

// Unknown pages and layouts are dropped, so a bad cookie falls back to the defaults.
export function parseGuestLayouts(value: string | undefined): GuestLayouts {
    const layouts = new Map<ScopeKey, PageLayout>();

    for (const entry of (value ?? '').split(',')) {
        const [key = '', code = '', ...rest] = entry.split(':');
        const scope = parseScopeKey(key);
        const layout = Object.hasOwn(LAYOUTS, code) ? LAYOUTS[code] : undefined;

        if (!scope || !layout || rest.length > 0)
            continue;

        layouts.delete(scopeKey(scope));
        layouts.set(scopeKey(scope), layout);
    }

    return layouts;
}

// The page's layout as the newest entry, the oldest dropped past 60.
export function withGuestLayout(layouts: GuestLayouts, scope: ItemScope, layout: PageLayout): GuestLayouts {
    const next = new Map(layouts);

    next.delete(scopeKey(scope));
    next.set(scopeKey(scope), layout);

    return new Map([...next].slice(-MAX_ENTRIES));
}

// The Set-Cookie string for document.cookie, keeping the newest 60 entries; Secure on https.
export function guestLayoutsCookie(layouts: GuestLayouts): string {
    const value = [...layouts].slice(-MAX_ENTRIES).map(([key, layout]) => `${key}:${CODES[layout]}`).join(',');

    const secure = location.protocol === 'https:' ? '; secure' : '';

    return `${GUEST_LAYOUTS_COOKIE}=${value}; path=/; max-age=${A_YEAR_IN_SECONDS}; samesite=lax${secure}`;
}

// The browser's copy of the cookie; empty on the server, which reads the request's.
export function readGuestLayouts(): GuestLayouts {
    if (typeof document === 'undefined')
        return new Map();

    const entry = document.cookie.split('; ').find((part) => part.startsWith(`${GUEST_LAYOUTS_COOKIE}=`));

    return parseGuestLayouts(entry?.slice(GUEST_LAYOUTS_COOKIE.length + 1));
}

// The page back on its parent's layout ("Same as …").
export function withoutGuestLayout(layouts: GuestLayouts, scope: ItemScope): GuestLayouts {
    const next = new Map(layouts);

    next.delete(scopeKey(scope));

    return next;
}

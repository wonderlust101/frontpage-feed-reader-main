// Hrefs identify the entries a reader can open, so those are unique; a view with a `preview` is account-only (never
// current) and its href is where its Create account button leads, so several share one and view lists key on label.

import type { IconName } from '@/components/ui/icon';

export type ShellView = {
    href: string;
    label: string;
    icon: IconName;
    count?: number | null;
    preview?: string;
};

// An entry with an `icon` is built in (the reader's Uncategorized): it is drawn with the icon instead of a field dot,
// comes first and is ruled off from the categories the reader made.
export type ShellCategory = {
    href: string;
    name: string;
    color: string;
    count?: number | null;
    icon?: IconName;
    // Just saved: the row says so for a moment, in the count's place.
    saved?: boolean;
};

export type ShellPlace = { view: string | null; category: string | null };

// Views (and "All items") are drawn in Lemon, Frontpage's own field.
export const VIEW_COLOR = 'var(--color-field-lemon)';

const MAX_SHOWN_COUNT = 99;

// Both shells put their category pages under `<home>/c/`.
const CATEGORY_PAGES = '/c/';

// The longest href that is the pathname or its parent, so /user matches /user/saved but never /username; else null.
export function findCurrentHref(pathname: string, hrefs: readonly string[]): string | null {
    let longest: string | null = null;

    for (const href of hrefs) {
        const isPathOrParent = pathname === href || pathname.startsWith(`${href}/`);

        if (isPathOrParent && (longest === null || href.length > longest.length))
            longest = href;
    }

    return longest;
}

// The view is null inside a category, so the rail and the panel never mark two places. A category page for a category
// that isn't listed (deleted, or a wrong link) is no place at all, rather than All items.
export function shellPlace(pathname: string, homeHref: string, viewHrefs: readonly string[], categoryHrefs: readonly string[]): ShellPlace {
    const inCategory = findCurrentHref(pathname, categoryHrefs);

    if (inCategory)
        return { view: null, category: inCategory };

    if (pathname.startsWith(`${homeHref}${CATEGORY_PAGES}`))
        return { view: null, category: null };

    const atHome = pathname === homeHref;

    return { view: findCurrentHref(pathname, viewHrefs), category: atHome ? homeHref : null };
}

export function formatCount(count: number | null | undefined): string | null {
    if (!count)
        return null;

    return count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : String(count);
}

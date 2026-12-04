// Hrefs identify the entries a reader can open, so those are unique; a view with a `preview` is account-only (never
// current) and its href is where its Create account button leads, so several share one and view lists key on label.

import type { Route } from 'next';
import type { IconName } from '@/components/ui/icon';

export interface ShellView {
    href: Route;
    label: string;
    icon: IconName;
    count?: number | null;
    preview?: string;
    // Other words the search finds it by ("subscriptions" for Settings).
    keywords?: string[];
}

// An account-only view a guest sees as a locked row: it opens its `preview` instead of navigating.
export interface ShellPreview extends ShellView { preview: string }

// An entry with an `icon` is built in (the reader's Uncategorized): it is drawn with the icon instead of a field dot,
// comes first and is ruled off from the categories the reader made.
export interface ShellCategory {
    href: Route;
    name: string;
    color: string;
    count?: number | null;
    icon?: IconName;
    // A feed rather than a category: its letter on the field (`color`) takes the dot's place.
    tile?: string;
    // Just saved, or a feed just filed under it: the word the row shows for a moment in the count's place ("Saved", "Filed").
    saved?: string;
    // A category's feeds, which it unfolds to (a pinned feed is listed here too, as well as among the pins).
    feeds?: ShellCategory[];
}

// Every row a reader can land on: the categories, the feeds they unfold to, and the pins (a feed's page is a place too,
// so its row and its tag show like a category's).
export function shellEntries(categories: ShellCategory[], pinned: ShellCategory[]): ShellCategory[] {
    return [...categories, ...categories.flatMap((category) => category.feeds ?? []), ...pinned];
}

// `section` is the header tab; `category` is the sidebar row (the home href on the home page).
export interface ShellPlace { section: string | null; category: string | null }

// Views (and "All items") are drawn in Lemon, Frontpage's own field.
export const VIEW_COLOR = 'var(--color-field-lemon)';

const MAX_SHOWN_COUNT = 99;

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

// Home is the feed section, so category pages fall under it. A category page for a category that isn't listed
// (deleted, or a wrong link) marks no row, rather than All items.
export function shellPlace(pathname: string, homeHref: string, sectionHrefs: readonly string[], categoryHrefs: readonly string[]): ShellPlace {
    const section = findCurrentHref(pathname, sectionHrefs);
    const category = findCurrentHref(pathname, categoryHrefs);

    if (category)
        return { section, category };

    return { section, category: pathname === homeHref ? homeHref : null };
}

// The category the header names after its section: none on home, or on an unlisted category's page.
export function shellCrumb(place: ShellPlace, homeHref: string, categories: readonly ShellCategory[]): ShellCategory | null {
    if (place.category === null || place.category === homeHref)
        return null;

    return categories.find((category) => category.href === place.category) ?? null;
}

// Section tabs (header) and the drawer's Sections group appear only once there is a choice: with Feed alone they would
// just repeat All items.
export function showsSectionTabs(sections: readonly ShellView[]): boolean {
    return sections.length > 1;
}

export function formatCount(count: number | null | undefined): string | null {
    if (!count)
        return null;

    return count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : String(count);
}

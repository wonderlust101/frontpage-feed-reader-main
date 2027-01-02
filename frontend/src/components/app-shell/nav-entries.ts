// Hrefs identify the entries a reader can open, so those are unique; a view with a `preview` is account-only (never
// current) and its href is where its Create account button leads, so several share one and view lists key on label.

import type { Route } from 'next';
import type { HealthMarkState } from '@/components/ui/health-mark';
import type { ReactNode } from 'react';
import type { IconName } from '@/components/ui/icon';

export interface ShellView {
    href: Route;
    label: string;
    icon: IconName;
    count?: number | null;
    // On its tab's corner, placed by itself, so it takes no room.
    sticker?: ReactNode;
    preview?: string;
    // What the search shows under the label, in place of "View" (what a Settings page holds).
    detail?: string;
    // Other words the search finds it by ("subscriptions" for Settings).
    keywords?: string[];
}

// An account-only view a guest sees as a locked row: it opens its `preview` instead of navigating.
export interface ShellPreview extends ShellView { preview: string }

// An entry with an `icon` is built in (the reader's Uncategorized): it is drawn with the icon instead of a field dot,
// comes first among the categories and stays there, and has no menu.
export interface ShellCategory {
    // What names the row from one render to the next (its React key, whether it is open), when its href can change: a
    // reader's category or feed, whose address follows a rename. A row without one is named by its href.
    id?: string;
    href: Route;
    name: string;
    color: string;
    count?: number | null;
    icon?: IconName;
    // A feed rather than a category: its letter on the field (`color`) takes the dot's place.
    tile?: string;
    // That feed's icon link, when it has one.
    iconUrl?: string | null;
    // Just saved, or a feed just filed under it: the word the row shows for a moment in the count's place ("Saved", "Filed").
    saved?: string;
    // A dropped feed's Undo, offered on the row it landed on for the undo window from `since` (then `onEnd`).
    undo?: { onUndo: () => void; onEnd: () => void; since: number };
    // A broken feed, or a category holding some: the mark after the name, and its words ("Stopped working").
    health?: { state: HealthMarkState; label: string };
    // A category's feeds, which it unfolds to (a pinned feed is listed here too, as well as among the pins).
    feeds?: ShellCategory[];
}

export function rowId(row: Pick<ShellCategory, 'id' | 'href'>): string {
    return row.id ?? row.href;
}

// A place in the closed sidebar's rail: its icon, or its name's first letter on its colour (also its current row's tint).
export type RailPlace = Pick<ShellCategory, 'href' | 'name' | 'color' | 'icon'>;

// Every row a reader can land on: the categories, the feeds they unfold to, and the pins (a feed's page is a place too,
// so its row and its tag show like a category's).
export function shellEntries(categories: ShellCategory[], pinned: ShellCategory[]): ShellCategory[] {
    return [...categories, ...categories.flatMap((category) => category.feeds ?? []), ...pinned];
}

// `section` is the header tab; `category` is the sidebar row (the home href on the home page).
export interface ShellPlace { section: string | null; category: string | null }

const MAX_SHOWN_COUNT = 99;

// The longest href that is the pathname or its parent, so /all matches /all/x7Kp2mQa but never /allowed; else null.
export function findCurrentHref(pathname: string, hrefs: readonly string[]): string | null {
    let longest: string | null = null;

    for (const href of hrefs) {
        const isPathOrParent = pathname === href || pathname.startsWith(`${href}/`);

        if (isPathOrParent && (longest === null || href.length > longest.length))
            longest = href;
    }

    return longest;
}

// Home is the feed section, so category and feed pages fall under it. A category page for a category that isn't listed
// (deleted, or a wrong link) marks no row, rather than All Items. An article opened from home (`<home>/<id>`) is still
// in home's list, so All Items stays marked while it is read.
export function shellPlace(pathname: string, homeHref: string, sectionHrefs: readonly string[], categoryHrefs: readonly string[]): ShellPlace {
    // A category or feed page lives outside home's address but is its section's.
    const section = findCurrentHref(pathname, sectionHrefs) ?? (/^\/(category|feed)\//.test(pathname) ? homeHref : null);
    const category = findCurrentHref(pathname, categoryHrefs);

    if (category)
        return { section, category };

    return { section, category: pathname === homeHref || pathname.startsWith(`${homeHref}/`) ? homeHref : null };
}

// Section tabs (header) and the drawer's Sections group appear only once there is a choice: with the home section alone they would
// just repeat the sidebar's home row.
export function showsSectionTabs(sections: readonly ShellView[]): boolean {
    return sections.length > 1;
}

export function formatCount(count: number | null | undefined): string | null {
    if (!count)
        return null;

    return count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : String(count);
}

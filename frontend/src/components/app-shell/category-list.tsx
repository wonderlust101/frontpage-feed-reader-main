'use client';

// The category navigation shared by the desktop panel and the phone drawer. "All items" is a permanent view, not a
// category: a neutral icon in the dot's place, marked in Lemon (Frontpage's own field) when current. Built-in entries
// (with an icon) come next, and a soft rule sets them apart from the reader's own categories. The whole panel is the
// navigation landmark, its heading, + New and inline form included, so nothing in it sits outside a landmark.
// The rows are one tab stop: Tab enters on the current row (or the last one focused), the arrow keys, Home and End move
// between rows, Shift+F10 or the Menu key opens a row's "⋯" (which has no tab stop of its own), and F2 renames it.

import { useId, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { VIEW_COLOR, type ShellCategory } from './nav-entries';
import { FeedTile, FieldDot, NavRow } from './nav-row';

export type RowMenu = (category: ShellCategory) => ReactNode;

// `heading` names the panel ("Categories" unless given); `action` sits beside it and `form` under it; `notice` replaces
// the default empty text under the list (loading, failure, empty). `rowEditor` replaces a row while it is edited in
// place, and `onRowRename` is what F2 on a row does. `hasItems: false` holds back "All caught up" from a reader with
// nothing to read yet.
export type PanelSlots = {
    heading?: string;
    action?: ReactNode;
    form?: ReactNode;
    notice?: ReactNode;
    rowEditor?: (category: ShellCategory) => ReactNode;
    onRowRename?: (category: ShellCategory) => void;
    hasItems?: boolean;
};

type CategoryListProps = {
    homeHref: string;
    categories: ShellCategory[];
    // Pinned categories and feeds, in their order, above the categories under a "Pinned" label. A pinned category is
    // left out of the categories below, so each row shows once.
    pinned?: ShellCategory[];
    currentHref: string | null;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

// `currentHref` is the current category's href, or `homeHref` on the home page.
export function CategoryList({ homeHref, categories, pinned = [], currentHref, rowMenu, panel }: CategoryListProps) {
    const labelId = useId();
    const hintId = useId();
    const pinnedId = useId();
    const ownId = useId();
    const [focusedHref, setFocusedHref] = useState<string | null>(null);
    const pinnedHrefs = new Set(pinned.map((entry) => entry.href));
    const builtIn = categories.filter((category) => category.icon);
    const own = categories.filter((category) => !category.icon && !pinnedHrefs.has(category.href));
    const rows = [...builtIn, ...pinned, ...own];
    const isCaughtUp = (panel?.hasItems ?? true) && rows.length > 0 && rows.every((category) => category.count === 0);
    // The rows a reader can land on; one being edited in place has no link.
    const rowHrefs = [homeHref, ...rows.filter((category) => !panel?.rowEditor?.(category)).map((category) => category.href)];
    const fallbackHref = currentHref && rowHrefs.includes(currentHref) ? currentHref : homeHref;
    const tabStopHref = focusedHref && rowHrefs.includes(focusedHref) ? focusedHref : fallbackHref;

    function categoryRow(category: ShellCategory) {
        const editor = panel?.rowEditor?.(category);

        if (editor)
            return <li key={category.href}>{editor}</li>;

        const onRowRename = panel?.onRowRename;

        return (
            <li key={category.href}>
                <NavRow
                    href={category.href}
                    label={category.name}
                    lead={rowLead(category)}
                    color={category.color}
                    isCurrent={category.href === currentHref}
                    count={category.count}
                    menu={rowMenu?.(category)}
                    onRename={onRowRename && !category.icon && !category.tile ? () => onRowRename(category) : undefined}
                    saved={category.saved}
                    isTabStop={category.href === tabStopHref}
                    onFocus={() => setFocusedHref(category.href)}
                />
            </li>
        );
    }

    return (
        <nav aria-labelledby={labelId} aria-describedby={hintId} data-category-list onKeyDown={moveBetweenRows} onContextMenu={keepMenuKeyQuiet}>
            <p id={hintId} className="sr-only">
                {rowMenu
                    ? "Arrow keys move between categories. Shift+F10 opens a category's actions; F2 renames it."
                    : 'Arrow keys move between categories.'}
            </p>
            <div className="flex items-center justify-between gap-2 pb-3 pl-3">
                <h2 id={labelId} className="font-display text-title leading-none font-bold tracking-[-0.02em]">
                    {panel?.heading ?? 'Categories'}
                </h2>
                {panel?.action}
            </div>
            {panel?.form}
            <ul className="flex flex-col gap-0.5">
                <li>
                    <NavRow
                        href={homeHref}
                        label="All items"
                        lead={<Icon name="all-items" className="-mx-px" />}
                        color={VIEW_COLOR}
                        isCurrent={currentHref === homeHref}
                        isTabStop={homeHref === tabStopHref}
                        onFocus={() => setFocusedHref(homeHref)}
                    />
                </li>
                {builtIn.map(categoryRow)}
                {pinned.length === 0 && own.length > 0 && <li aria-hidden="true" className="mx-3 my-1.5 border-t border-rule-soft" />}
            </ul>
            {pinned.length > 0 && (
                <>
                    <h3 id={pinnedId} className={GROUP_LABEL}>
                        Pinned
                    </h3>
                    <ul aria-labelledby={pinnedId} className="flex flex-col gap-0.5">
                        {pinned.map(categoryRow)}
                    </ul>
                </>
            )}
            {own.length > 0 && (
                <>
                    {pinned.length > 0 && (
                        <h3 id={ownId} className={GROUP_LABEL}>
                            Categories
                        </h3>
                    )}
                    <ul aria-labelledby={pinned.length > 0 ? ownId : undefined} className="flex flex-col gap-0.5">
                        {own.map(categoryRow)}
                    </ul>
                </>
            )}
            {panel?.notice ??
                (rows.length === 0 && (
                    <p className="mt-3 px-3 text-meta text-muted">Your categories line up here, colors and all, once you add feeds.</p>
                ))}
            {isCaughtUp && <p className="mt-3 px-3 text-meta text-muted">All caught up. Go stretch your legs.</p>}
        </nav>
    );
}

// A group's quiet label (Pinned, Categories), in the meta tone so it never reads as a row.
const GROUP_LABEL = 'px-3 pt-4 pb-1.5 text-meta font-semibold text-muted';

const ROW_LINK = 'a[data-row-link]';

// A built-in row's icon, a feed's letter tile, or a category's dot.
function rowLead(category: ShellCategory) {
    if (category.icon)
        return <Icon name={category.icon} className="-mx-px" />;

    if (category.tile)
        return <FeedTile initial={category.tile} color={category.color} />;

    return <FieldDot color={category.color} />;
}

function moveBetweenRows(event: KeyboardEvent<HTMLElement>) {
    const link = event.target instanceof HTMLElement ? event.target.closest<HTMLAnchorElement>(ROW_LINK) : null;

    if (!link)
        return;

    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
        event.preventDefault();
        link.parentElement?.querySelector<HTMLButtonElement>('[popovertarget]')?.click();

        return;
    }

    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(ROW_LINK));
    const index = links.indexOf(link);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: links.length - 1 }[event.key];

    if (next === undefined || next < 0 || next >= links.length)
        return;

    event.preventDefault();
    links[next]?.focus();
}

// The Menu key and Shift+F10 open the row's own menu (above), so the browser's context menu stays away; a right-click
// (button 2) keeps it.
function keepMenuKeyQuiet(event: MouseEvent<HTMLElement>) {
    if (event.button === 0 && event.target instanceof HTMLElement && event.target.closest(ROW_LINK))
        event.preventDefault();
}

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
import { FieldDot, NavRow } from './nav-row';

export type RowMenu = (category: ShellCategory) => ReactNode;

// `action` sits beside the heading and `form` under it; `notice` replaces the default empty text under the list
// (loading, failure, empty). `rowEditor` replaces a row while it is edited in place, and `onRowRename` is what F2 on a
// row does. `hasItems: false` holds back "All caught up" from a reader with nothing to read yet.
export type PanelSlots = {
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
    currentHref: string | null;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

// `currentHref` is the current category's href, or `homeHref` on the home page.
export function CategoryList({ homeHref, categories, currentHref, rowMenu, panel }: CategoryListProps) {
    const labelId = useId();
    const hintId = useId();
    const [focusedHref, setFocusedHref] = useState<string | null>(null);
    const isCaughtUp = (panel?.hasItems ?? true) && categories.length > 0 && categories.every((category) => category.count === 0);
    const builtIn = categories.filter((category) => category.icon);
    const own = categories.filter((category) => !category.icon);
    // The rows a reader can land on; one being edited in place has no link.
    const rowHrefs = [homeHref, ...categories.filter((category) => !panel?.rowEditor?.(category)).map((category) => category.href)];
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
                    lead={category.icon ? <Icon name={category.icon} className="-mx-px" /> : <FieldDot color={category.color} />}
                    color={category.color}
                    isCurrent={category.href === currentHref}
                    count={category.count}
                    menu={rowMenu?.(category)}
                    onRename={onRowRename && !category.icon ? () => onRowRename(category) : undefined}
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
                    Categories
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
                {own.length > 0 && <li aria-hidden="true" className="mx-3 my-1.5 border-t border-rule-soft" />}
                {own.map(categoryRow)}
            </ul>
            {panel?.notice ??
                (categories.length === 0 && (
                    <p className="mt-3 px-3 text-meta text-muted">Your categories line up here, colors and all, once you add feeds.</p>
                ))}
            {isCaughtUp && <p className="mt-3 px-3 text-meta text-muted">All caught up. Go stretch your legs.</p>}
        </nav>
    );
}

const ROW_LINK = 'a[data-row-link]';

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

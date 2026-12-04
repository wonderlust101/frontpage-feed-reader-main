'use client';

// The signed-in panel organised: pins above the categories, the ⇅ sort, a category unfolded to its feeds, and drag to
// arrange, all working on a local copy (nothing is saved). Drag a row to reorder, or a feed onto a category to move it.

import { useState } from 'react';
import { ArrangeKitContext, type Arrange } from '@/components/app-shell/arrange/arrange-kit';
import { CategoryList } from '@/components/app-shell/category-list/category-list';
import type { ShellCategory } from '@/components/app-shell/nav-entries';
import { DRAG_KIT } from '@/components/app-shell/arrange/drag-kit';
import { movedOrder } from '@/features/categories/reader-categories';
import { SortMenu } from '@/features/categories/components/sort-menu';
import { sortedRows, type SidebarSort } from '@/features/categories/sidebar-sort';
import { orderWithPinAt } from '@/features/pins/pins';

const HOME = '#organised';

const field = (name: string) => `var(--color-field-${name})`;

const feed = (slug: string, name: string, color: string, count = 0): ShellCategory => ({ href: `${HOME}-f-${slug}`, name, color, count, tile: name.charAt(0) });

const START: { pinned: ShellCategory[]; categories: ShellCategory[] } = {
    pinned: [feed('nng', 'Nielsen Norman Group', field('coral'), 1), { href: `${HOME}-c-letters`, name: 'Newsletters I actually read', color: field('lilac'), count: 9 }],
    categories: [
        { href: `${HOME}-c-design`, name: 'Design', color: field('coral'), count: 4, feeds: [feed('ala', 'A List Apart', field('coral'), 2), feed('sidebar', 'Sidebar.io', field('coral'), 1)] },
        { href: `${HOME}-c-world`, name: 'World news', color: field('none'), count: 23, feeds: [feed('bbc', 'BBC News', field('none'), 23)] },
        { href: `${HOME}-c-film`, name: 'Film and television', color: field('rose') },
    ],
};

export function OrganisedPanelDemo() {
    const [pinned, setPinned] = useState(START.pinned);
    const [categories, setCategories] = useState(START.categories);
    const [sort, setSort] = useState<SidebarSort>('yours');
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set([`${HOME}-c-design`]));
    const shown = sortedRows(categories.map((category) => ({ ...category, unread: category.count ?? 0 })), sort);

    function reordered<T extends { href: string }>(rows: T[], row: ShellCategory, to: 'up' | 'down' | number): T[] {
        const order = movedOrder(rows.map((entry) => entry.href), row.href, to);

        return order.map((href) => rows.find((entry) => entry.href === href)!);
    }

    function toggle(href: string) {
        const next = new Set(expanded);

        if (!next.delete(href))
            next.add(href);

        setExpanded(next);
    }

    const arrange: Arrange = {
        pinned: true,
        categories: sort === 'yours',
        onMove: (row, group, to) => (group === 'pinned' ? setPinned(reordered(pinned, row, to)) : setCategories(reordered(categories, row, to))),
        onDropFeed: (moved, onto) =>
            setCategories(
                categories.map((category) => {
                    const feeds = (category.feeds ?? []).filter((entry) => entry.href !== moved.href);

                    return { ...category, feeds: category.href === onto.href ? [...feeds, { ...moved, color: category.color }] : feeds };
                }),
            ),
        onPin: (row, index) => {
            const byHref = new Map([...pinned.map((entry): [string, ShellCategory] => [entry.href, entry]), [row.href, row]]);

            setPinned(orderWithPinAt(pinned.map((entry) => entry.href), row.href, index).map((href) => byHref.get(href)!));
        },
        onUnpin: (row) => {
            setPinned(pinned.filter((entry) => entry.href !== row.href));

            // A category pinned from the start has no place below yet: it joins the end.
            if (!row.tile && !categories.some((category) => category.href === row.href))
                setCategories([...categories, row]);
        },
    };

    return (
        <figure className="flex w-80 flex-col gap-2">
            <div className="rounded-panel border border-edge bg-panel px-2.5 pt-5 pb-5">
                <ArrangeKitContext value={DRAG_KIT}>
                    <CategoryList
                        homeHref={HOME}
                        categories={shown}
                        pinned={pinned}
                        currentHref={`${HOME}-c-design`}
                        panel={{
                            heading: 'Feeds',
                            expanded,
                            onToggleExpanded: toggle,
                            sort: <SortMenu sort={sort} onChange={setSort} />,
                            arrange,
                        }}
                    />
                </ArrangeKitContext>
            </div>
            <figcaption className="text-meta text-muted">Organised: drag a row, or a feed onto a category</figcaption>
        </figure>
    );
}

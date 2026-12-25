'use client';

// A missing category's Missing state (DESIGN.md, Reader view "Not found"): the category header with its sticker peeled
// off, and the reader's categories four at a time in place of the newest articles, Shuffle showing four others.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useId, useState } from 'react';
import { formatCount } from '@/components/app-shell/nav-entries';
import { Icon } from '@/components/ui/icon';
import type { ItemScope } from '@/features/items/items-query';
import { readerCategoryHref } from '@/lib/routes';
import { useLibrarySource } from '../_lib/library-source';
import { BAR, NewestIn } from './missing-stage';
import { WINDOW_HEADING, WINDOW_ROW } from './neighbour-window';

const SHOWN = 4;
const ALL_ITEMS: ItemScope = { kind: 'all' };

// The list header's round sticker as a dashed die-cut at its tilt, ghost name and count, and the page rule dashed.
export function PeeledHeader() {
    return (
        <div aria-hidden="true" data-peeled="category" className="gone-row relative mx-auto mb-7 max-w-[35rem] text-left">
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-4">
                <span className="size-16 -rotate-8 rounded-full border-2 border-dashed border-ink bg-ground" />
                <span className="flex flex-col gap-2.5">
                    <span className={`${BAR} h-5 w-[62%]`} />
                    <span className={`${BAR} h-3 w-[34%]`} />
                </span>
            </div>
            <div className="mt-5 border-t-[3px] border-dashed border-ink" />
        </div>
    );
}

// Up to n of the list, picked at random.
function sample<T>(list: T[], n: number): T[] {
    const pool = [...list];
    const picked: T[] = [];

    while (pool.length > 0 && picked.length < n)
        picked.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));

    return picked;
}

export function CategoryPicks() {
    const source = useLibrarySource();
    const headingId = useId();
    const { data } = useQuery(source.categories);
    const [shownIds, setShownIds] = useState<string[] | null>(null);
    const categories = data?.categories ?? [];
    const shown = shownIds ? categories.filter((category) => shownIds.includes(category.id)) : categories.slice(0, SHOWN);

    // With no categories there's nothing to offer here, so the newest articles stay.
    if (data && categories.length === 0)
        return <NewestIn scope={ALL_ITEMS} />;

    if (shown.length === 0)
        return null;

    const shuffle = () => {
        const others = sample(categories.filter((category) => !shown.includes(category)), SHOWN);

        // Fewer than four others: the rest come back from those just shown.
        setShownIds([...others, ...sample(shown, SHOWN - others.length)].map((category) => category.id));
    };

    return (
        <section aria-labelledby={headingId} className="relative mx-auto mt-10 max-w-[35rem] text-left">
            <div className={WINDOW_HEADING}>
                {/* A guest catalogue's categories aren't the guest's own. */}
                <h2 id={headingId}>{source.isGuest ? 'Categories' : 'Your Categories'}</h2>
                {categories.length > SHOWN && (
                    <button
                        type="button"
                        onClick={shuffle}
                        className="-my-1 -mr-3 ml-auto flex h-8 items-center gap-1.5 rounded-toggle px-2 font-body font-semibold text-ink-2 hover:bg-ink/8 hover:text-ink pointer-coarse:h-11"
                    >
                        <Icon name="shuffle" size="inline" />
                        Shuffle
                    </button>
                )}
            </div>
            {/* Polite, so a screen reader hears the four that Shuffle brings in. */}
            <ul aria-labelledby={headingId} aria-live="polite">
                {shown.map((category) => {
                    const count = formatCount(category.unread);

                    return (
                        <li key={category.id} className={`${WINDOW_ROW} transition-colors hover:bg-ground-2`}>
                            <Link href={readerCategoryHref(category.slug)} className="flex items-center gap-3 px-4 py-3 text-ui font-semibold">
                                <span
                                    aria-hidden="true"
                                    className="field-dot fill-edge size-3 flex-none rounded-full"
                                    style={{ background: source.categoryColor(category) }}
                                />
                                <span className="min-w-0 flex-1 truncate">{category.name}</span>
                                {count && (
                                    <span className="min-w-11 flex-none rounded-full bg-ink/8 px-2 text-center font-display text-meta leading-6 font-semibold text-ink-2">
                                        {count}
                                        <span className="sr-only"> unread</span>
                                    </span>
                                )}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

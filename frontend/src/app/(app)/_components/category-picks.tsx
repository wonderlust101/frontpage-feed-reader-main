'use client';

// Under a missing category: the reader's categories four at a time in place of the newest articles, Shuffle showing four
// others.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useId, useState } from 'react';
import { formatCount } from '@/components/app-shell/nav-entries';
import { Icon } from '@/components/ui/icon';
import type { ItemScope } from '@/features/items/items-query';
import { readerCategoryHref } from '@/lib/routes';
import { useLibrarySource } from '../_lib/library-source';
import { INSTEAD_HEADING, INSTEAD_ROW, NewestIn } from './newest-in';

const SHOWN = 4;
const ALL_ITEMS: ItemScope = { kind: 'all' };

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
        <section aria-labelledby={headingId}>
            <div className={INSTEAD_HEADING}>
                {/* A guest catalogue's categories aren't the guest's own. */}
                <h2 id={headingId}>{source.isGuest ? 'Other Categories' : 'Your Other Categories'}</h2>
                {categories.length > SHOWN && (
                    <button
                        type="button"
                        onClick={shuffle}
                        className="-my-2 ml-auto flex h-9 items-center gap-1.5 rounded-toggle px-2 font-sans text-ui font-semibold tracking-normal text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:h-11"
                    >
                        <Icon name="shuffle" size="inline" />
                        Shuffle
                    </button>
                )}
            </div>
            {/* Polite, so a screen reader hears the four that Shuffle brings in. */}
            <ul aria-labelledby={headingId} aria-live="polite" className="grid grid-cols-1 gap-x-10 @min-[36em]:grid-cols-2">
                {shown.map((category) => {
                    const count = formatCount(category.unread);

                    return (
                        <li key={category.id} className={`${INSTEAD_ROW} transition-colors hover:bg-ground-2`}>
                            <Link href={readerCategoryHref(category.slug)} className="flex min-h-12 items-center gap-3 font-semibold">
                                <span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: source.categoryColor(category) }} />
                                <span dir="auto" className="min-w-0 flex-1 truncate text-left">{category.name}</span>
                                {count && (
                                    <span className="min-w-11 flex-none rounded-full bg-ink/8 px-2 text-center font-display text-meta leading-6 font-semibold text-ink-2">
                                        {count}
                                        <span className="sr-only"> unread</span>
                                    </span>
                                )}
                                <Icon name="forward" size="inline" />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

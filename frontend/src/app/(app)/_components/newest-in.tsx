'use client';

// A list's three newest articles, offered where a link led nowhere.

import type { ItemSummary } from '@frontpage/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useId } from 'react';
import { TITLE_FOCUS, TITLE_LINK } from '@/features/items/components/article-row';
import { readerDayOptions, timeOf } from '@/features/items/day-groups';
import type { ItemScope } from '@/features/items/items-query';
import { inList } from '@/lib/home-name';
import { useNow } from '@/lib/hooks/use-now';
import { readerArticleHref } from '@/lib/routes';
import { useReaderList } from '../_hooks/use-reader-list';
import { useLibrarySource } from '../_lib/library-source';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';

const NEWEST_SHOWN = 3;

// The heading over what to read instead, and one row's line under it.
export const INSTEAD_HEADING = 'flex items-center border-b-[1.5px] border-rule pb-3 type-state-row';
export const INSTEAD_ROW = 'border-b border-edge';

// `missing`: the missing article's short id, left out if the list's cache still holds it.
export function NewestIn({ scope, missing }: { scope: ItemScope; missing?: string }) {
    const source = useLibrarySource();
    const list = useReaderList(scope);
    const headingId = useId();
    const { data: items } = useInfiniteQuery(source.items(scope, null));
    const newest = items?.filter((item) => item.shortId !== missing).slice(0, NEWEST_SHOWN) ?? [];

    if (newest.length === 0)
        return null;

    return (
        <section aria-labelledby={headingId}>
            <h2 id={headingId} className={INSTEAD_HEADING}>Newest {inList(list.name)}</h2>
            <ul>
                {newest.map((item) => <NewestRow key={item.id} item={item} scope={scope} />)}
            </ul>
        </section>
    );
}

function NewestRow({ item, scope }: { item: ItemSummary; scope: ItemScope }) {
    const now = useNow();
    const readerNav = useReaderNavStore();

    return (
        <li className={`${INSTEAD_ROW} group relative grid py-3 transition-colors hover:bg-ground-2 @min-[36em]:grid-cols-[6.875rem_minmax(0,1fr)] @min-[36em]:gap-x-6 @min-[36em]:py-3.5 ${TITLE_FOCUS}`}>
            <p className="min-h-[1lh] text-meta text-ink-2">{now && <time dateTime={item.sortAt}>{timeOf(item.sortAt, now, readerDayOptions()).label}</time>}</p>
            <h3 dir="auto" className="font-display leading-[1.35] font-bold wrap-anywhere">
                {/* A step, as Next is: it replaces the missing page's history entry, so Back still leads to the list. */}
                <Link
                    href={readerArticleHref(scope, item.shortId)}
                    replace
                    onClick={(event) => isPlainClick(event) && readerNav.getState().setSteppedTo(item.shortId)}
                    className={TITLE_LINK}
                >
                    {item.title}
                </Link>
            </h3>
        </li>
    );
}

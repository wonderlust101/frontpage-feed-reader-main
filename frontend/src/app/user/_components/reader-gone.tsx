'use client';

// An article link that leads nowhere (the feed dropped it, or it was never the reader's): a ghost row marked Missing,
// why, the way to its list, and that list's two newest articles, read in the browser.

import type { ItemSummary } from '@frontpage/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useId } from 'react';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { buttonClassName } from '@/components/ui/button';
import { TITLE_FOCUS, TITLE_LINK } from '@/features/items/components/article-row';
import { readerDayOptions, timeOf } from '@/features/items/day-groups';
import { itemsQuery, type ItemScope } from '@/features/items/items-query';
import { useNow } from '@/lib/hooks/use-now';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { useReaderList } from '../_hooks/use-reader-list';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { CLAMP, RowTwin, STACKED, WINDOW_HEADING, WINDOW_ROW, WINDOW_ROW_PADDING, WINDOW_ROW_TITLE, WINDOW_TIME_LINE } from './neighbour-window';
import { ReaderBackRow } from './reader-back-row';

// Wide only, the sticker fields' own rule: below lg the field is a short band and Poof collided with Missing.
const POOF: Sticker = { shape: 'square', field: 'var(--color-field-lemon)', label: 'Poof!', size: '4.25rem', x: 'calc(100% - 5.5rem)', y: '1rem', tilt: 9, drift: ['-0.25rem', '0.25rem'], wideOnly: true };
const MISSING: Sticker = { shape: 'pill', field: 'var(--color-field-lemon)', icon: 'search', label: 'Missing', size: '1rem', x: 'calc(100% - 7rem)', y: '-1.1rem', tilt: 7, drift: ['0.25rem', '0.25rem'] };

const BAR = 'ghost-bar block rounded-tag bg-skeleton';
const NEWEST_SHOWN = 2;

export function ReaderGone({ scope, itemId }: { scope: ItemScope; itemId: string }) {
    const list = useReaderList(scope);
    const headingId = useId();
    const { data: items } = useInfiniteQuery(itemsQuery(scope, null));
    // The list cache can still hold the missing article itself.
    const newest = items?.filter((item) => item.id !== itemId).slice(0, NEWEST_SHOWN) ?? [];

    return (
        <div className="flex flex-col gap-6">
            <ReaderBackRow scope={scope} itemId={itemId} />
            <div className="sticker-field relative rounded-stage border-(length:--rule-width) border-dashed border-rule-soft px-6 pt-12 pb-10 text-center">
                <Stickers stickers={[POOF]} className="rounded-stage" />
                <div aria-hidden="true" className="relative mx-auto mb-7 grid max-w-[35rem] grid-cols-[7em_1fr] rounded-control border-2 border-dashed border-ink bg-ground text-left">
                    <span className="border-r border-dashed border-ink px-3 py-3.5">
                        <span className={`${BAR} h-2.5 w-3/4`} />
                    </span>
                    <span className="flex flex-col gap-2 px-3 py-3.5">
                        <span className={`${BAR} h-3.5 w-4/5`} />
                        <span className={`${BAR} h-2.5 w-1/2`} />
                    </span>
                    <Stickers stickers={[MISSING]} className="stickers-pile" />
                </div>
                <div className="relative mx-auto flex max-w-measure flex-col items-center gap-3">
                    <h1 className="type-headline text-balance">This article isn’t here</h1>
                    <p className="-mb-1.5 text-ui font-semibold">We couldn’t open this link.</p>
                    <p className="text-ui text-ink-2">Its feed may have dropped it, or you unsubscribed from the feed. Everything else is where you left it.</p>
                    <Link href={readerListHref(scope)} className={buttonClassName('secondary', 'mt-2')}>
                        Go to {list.name}
                    </Link>
                </div>
                {newest.length > 0 && (
                    <div className="relative mx-auto mt-10 max-w-[35rem] text-left">
                        <section aria-labelledby={headingId} className="day-group">
                            <h2 id={headingId} className={WINDOW_HEADING} style={{ borderBottomColor: list.color }}>
                                Newest in {list.name}
                            </h2>
                            <ul className="@container">
                                {newest.map((item) => (
                                    <NewestRow key={item.id} item={item} scope={scope} />
                                ))}
                            </ul>
                        </section>
                    </div>
                )}
            </div>
        </div>
    );
}

function NewestRow({ item, scope }: { item: ItemSummary; scope: ItemScope }) {
    const now = useNow();
    const readerNav = useReaderNavStore();

    return (
        // The window's row form (time above the title), so the same thing looks the same in the reader.
        <li className={`${WINDOW_ROW} group grid transition-colors hover:bg-ground-2 ${TITLE_FOCUS}`}>
            <RowTwin />
            <div className={`${STACKED} self-center ${WINDOW_ROW_PADDING}`}>
                <p className={WINDOW_TIME_LINE}>{now && <time dateTime={item.sortAt}>{timeOf(item.sortAt, now, readerDayOptions()).label}</time>}</p>
                <h3 dir="auto" className={`${WINDOW_ROW_TITLE} font-semibold`}>
                    {/* A step, as Next is: it replaces the missing article's history entry, so Back still leads to the list. */}
                    <Link
                        href={readerArticleHref(scope, item.id)}
                        replace
                        onClick={(event) => isPlainClick(event) && readerNav.getState().setSteppedTo(item.id)}
                        className={`${TITLE_LINK} ${CLAMP}`}
                    >
                        {item.title}
                    </Link>
                </h3>
            </div>
        </li>
    );
}

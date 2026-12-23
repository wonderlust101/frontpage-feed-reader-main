'use client';

// The calm Missing state for a link that leads nowhere (DESIGN.md, Reader view "Not found"): a dashed stage with a ghost of
// what's gone (the ghost row unless the page brings its own), the Missing pill, what and why, the way on, and what to try.

import type { ItemSummary } from '@frontpage/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Route } from 'next';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { StatusPill } from '@/components/ui/status-pill';
import { TextLink } from '@/components/ui/text-link';
import { TITLE_FOCUS, TITLE_LINK } from '@/features/items/components/article-row';
import { readerDayOptions, timeOf } from '@/features/items/day-groups';
import type { ItemScope } from '@/features/items/items-query';
import { useNow } from '@/lib/hooks/use-now';
import { readerArticleHref } from '@/lib/routes';
import { useReaderList } from '../_hooks/use-reader-list';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { CLAMP, RowTwin, STACKED, WINDOW_HEADING, WINDOW_ROW, WINDOW_ROW_PADDING, WINDOW_ROW_TITLE, WINDOW_TIME_LINE } from './neighbour-window';
import { useLibrarySource } from '../_lib/library-source';

export const BAR = 'ghost-bar block rounded-tag bg-skeleton';
const NEWEST_SHOWN = 2;

interface MissingStageProps {
    title: string;
    why: string;
    link: { href: Route; label: string };
    ghost?: ReactNode;
    // Under the way on: what to try instead.
    children: ReactNode;
}

export function MissingStage({ title, why, link, ghost = <GhostRow />, children }: MissingStageProps) {
    return (
        <div className="relative rounded-stage border-(length:--rule-width) border-dashed border-rule-soft px-6 pt-12 pb-10 text-center">
            {ghost}
            <div className="relative mx-auto flex max-w-measure flex-col items-center gap-3">
                <StatusPill icon="search" disc="var(--color-field-sky)" className="stamp-pill mb-2">
                    Missing
                </StatusPill>
                <h1 className="type-headline text-balance">{title}</h1>
                <p className="-mb-1.5 text-ui font-semibold">We couldn’t open this link.</p>
                <p className="text-ui text-ink-2">{why}</p>
                <TextLink href={link.href} standalone className="text-ui">
                    {link.label}
                </TextLink>
            </div>
            {children}
        </div>
    );
}

// An article row's dashed outline, its peeled sticker.
function GhostRow() {
    return (
        <div
            aria-hidden="true"
            className="gone-row relative mx-auto mb-5 grid max-w-[35rem] grid-cols-[7em_1fr] rounded-control border-2 border-dashed border-ink bg-ground text-left"
        >
            <span className="border-r border-dashed border-ink px-3 py-3.5">
                <span className={`${BAR} h-2.5 w-3/4`} />
            </span>
            <span className="flex flex-col gap-2 px-3 py-3.5">
                <span className={`${BAR} h-3.5 w-4/5`} />
                <span className={`${BAR} h-2.5 w-1/2`} />
            </span>
        </div>
    );
}

// A list's two newest articles, leaving out the missing article (its short id) if the list cache still holds it.
export function NewestIn({ scope, missing }: { scope: ItemScope; missing?: string }) {
    const source = useLibrarySource();
    const list = useReaderList(scope);
    const headingId = useId();
    const { data: items } = useInfiniteQuery(source.items(scope, null));
    const newest = items?.filter((item) => item.shortId !== missing).slice(0, NEWEST_SHOWN) ?? [];

    if (newest.length === 0)
        return null;

    return (
        <div className="relative mx-auto mt-10 max-w-[35rem] text-left">
            <section aria-labelledby={headingId} className="day-group">
                <h2 id={headingId} className={WINDOW_HEADING}>
                    Newest in {list.name}
                </h2>
                <ul className="@container">
                    {newest.map((item) => (
                        <NewestRow key={item.id} item={item} scope={scope} />
                    ))}
                </ul>
            </section>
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
                        href={readerArticleHref(scope, item.shortId)}
                        replace
                        onClick={(event) => isPlainClick(event) && readerNav.getState().setSteppedTo(item.shortId)}
                        className={`${TITLE_LINK} ${CLAMP}`}
                    >
                        {item.title}
                    </Link>
                </h3>
            </div>
        </li>
    );
}

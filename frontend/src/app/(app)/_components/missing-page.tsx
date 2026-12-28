'use client';

// A link inside the app that leads nowhere: what isn't here and why, the way to its list, the search, and something to read
// instead. It never names what was asked for: that would tell anyone guessing an address what is behind it.

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ArtKind } from '@/components/feedback/state-art';
import { StatePage } from '@/components/feedback/state-page';
import { buttonClassName } from '@/components/ui/button';
import type { ItemScope } from '@/features/items/items-query';
import { useReaderList } from '../_hooks/use-reader-list';
import { useLibrarySource } from '../_lib/library-source';
import { NewestIn } from './newest-in';

const ALL_ITEMS: ItemScope = { kind: 'all' };

const WHY: Record<ArtKind, string> = {
    article: 'It may be older than 30 days, or its feed let it go.',
    category: 'The link may be old, or a typo snuck in.',
    feed: 'The link may be old, or a typo snuck in.',
    page: 'The link may be old, or a typo snuck in.',
};

interface MissingPageProps {
    kind: ArtKind;
    // The list the way on leads to.
    scope?: ItemScope;
    // What to read instead of that list's newest articles.
    children?: ReactNode;
    isFramed?: boolean;
}

export function MissingPage({ kind, scope = ALL_ITEMS, children, isFramed }: MissingPageProps) {
    const { places } = useLibrarySource();
    const list = useReaderList(scope);

    return (
        <StatePage tone="missing" kind={kind} line={WHY[kind]} more={children ?? <NewestIn scope={scope} />} isFramed={isFramed}>
            <div className="flex flex-wrap items-center gap-x-5.5 gap-y-2">
                <Link href={places.list(scope)} className={buttonClassName('primary', 'justify-center max-sm:w-full', 'grow')}>
                    Go to {places.back ?? list.name}
                </Link>
                {/* shortcut: presses the header's own search button, which every page with a shell has; share its opener if a
                    page without one needs this. */}
                <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => document.getElementById('shell-search')?.click()}
                    className="inline-flex min-h-11 items-center font-semibold underline decoration-1 underline-offset-4 hover:decoration-2"
                >
                    Search Instead
                </button>
            </div>
        </StatePage>
    );
}

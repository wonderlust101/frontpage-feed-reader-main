'use client';

// The error pages' shared copy and their two frames: the run-off pile inside a shell, or on a page of its own with the
// logo (nothing else there says where the reader is). True whatever broke, since an error page never learns the cause.

import { useState, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import type { Sticker } from '@/components/brand/stickers';
import { DocumentTitle } from '@/components/ui/document-title';
import { field, RUN_OFF, RunOffEmpty } from './run-off';
import { mountedAfterRetry } from './retry-actions';

// The run-off's room. Below 47.5rem it is short at the top, so Try again stays above the fold on a 320px phone at 200%
// text, and deep at the bottom for the pill moved there. Wider, it is tall enough for the whole pile (35rem) when the
// screen has the room, else as tall as the screen leaves (7rem is the header or logo above it), so the decals end whole
// or run off the page's real bottom edge, never along a line in mid-page.
export const ERROR_ROOM =
    'px-6 pt-12 pb-20 @min-[47.5rem]:min-h-[clamp(26.25rem,calc(100dvh-7rem),35rem)] @min-[47.5rem]:justify-center @min-[47.5rem]:p-14';

// The run-off placed around the error copy, which is taller than an empty state's and grows with the text size: the
// rose circle keeps left of the message's column and every other decal right of it (the column ends at 29.5rem), and on
// phones the corner decals keep above the heading, with the pill moved to the bottom corner.
export const ERROR_PILE = {
    wide: RUN_OFF.map((sticker) => ({ ...sticker, x: sticker.icon === 'mark-unread' ? '-4.5rem' : `max(${sticker.x}, 30.5rem)` })),
    mini: [
        { shape: 'circle', field: field('coral'), icon: 'feed', size: '4.875rem', x: '-1.625rem', y: '-2.75rem', tilt: 12, drift: ['6px', '5px'] },
        { shape: 'pill', field: field('aqua'), icon: 'website', label: 'Any website', size: '1rem', x: '-1.25rem', y: 'calc(100% - 3.25rem)', tilt: 4, drift: ['7px', '-4px'] },
        { shape: 'square', field: field('leaf'), icon: 'add-feed', size: '5.375rem', x: 'calc(100% - 3.625rem)', y: 'calc(100% - 3.875rem)', tilt: -8, drift: ['-5px', '-6px'] },
    ],
} satisfies { wide: Sticker[]; mini: Sticker[] };

export const ERROR_PAGE_HEADING = {
    title: 'This page didn’t load',
    description: 'That’s a hiccup on our side. Try again in a moment.',
};

// Only a signed-in reader has feeds and settings to worry about.
export const READER_ERROR_DESCRIPTION = 'That’s a hiccup on our side. Your feeds and settings are safe; try again in a moment.';

interface ErrorMessageProps {
    description?: string;
    // The page's RetryActions.
    children: ReactNode;
}

function ErrorMessage({ description = ERROR_PAGE_HEADING.description, children }: ErrorMessageProps) {
    const [retried] = useState(mountedAfterRetry);

    return (
        <RunOffEmpty room={ERROR_ROOM} pile={ERROR_PILE} arrive={!retried}>
            <DocumentTitle title={ERROR_PAGE_HEADING.title} />
            <h1 className="type-headline text-balance">{ERROR_PAGE_HEADING.title}</h1>
            <p className="text-ui text-ink-2">{description}</p>
            <div className="mt-1">{children}</div>
        </RunOffEmpty>
    );
}

// Inside the reader's or the guest's shell, in the place the page would have filled.
export function ShellErrorPage({ description, children }: ErrorMessageProps) {
    return (
        <div className="mx-auto w-full max-w-page px-gutter pt-2 pb-6 sm:pt-6">
            <ErrorMessage description={description}>{children}</ErrorMessage>
        </div>
    );
}

// A page of its own (the landing page, the app-wide safety net, the root layout's crash page).
export function FullPageError({ children }: { children: ReactNode }) {
    return (
        <main id="main" className="flex flex-1 flex-col gap-2 px-gutter pt-6 pb-12">
            <Logo size="md" />
            <ErrorMessage>{children}</ErrorMessage>
        </main>
    );
}

// The dashed outline of what isn't on a page (an article, a category, a feed, a browser page) with three stickers on it: red
// when it failed to load, ink when it isn't there. Pure decoration; sized by its StatePage, whose container it reads.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { StickerArrival } from './sticker-arrival';

export type ArtKind = 'article' | 'category' | 'feed' | 'page';
export type ArtTone = 'error' | 'missing';

// The corner square's picture when the thing is missing; a failure has its plug there.
const SUBJECT: Record<ArtKind, IconName> = { article: 'article', category: 'categories', feed: 'feed', page: 'website' };

const DASHED = 'border-2 border-dashed border-current';
const ROW = 'mt-4.5 flex items-center gap-3.5';
// Ink round a sticker on a light page, paper on a dark one.
const STICKER = 'absolute grid place-items-center border-[2.5px] border-[light-dark(var(--color-on-field),var(--color-on-ink))]';

// `isPeeking`: on a phone it shows beside the headline, running off the page's edge, so its stickers sit further in.
export function StateArt({ kind, tone, isPeeking = false }: { kind: ArtKind; tone: ArtTone; isPeeking?: boolean }) {
    const isError = tone === 'error';

    const picture = (
        <>
            <div className={`rotate-2 rounded-stage bg-workspace p-5.5 ${DASHED}`}>{OUTLINES[kind]}</div>
            <span
                data-sticker="cloud"
                className={`${STICKER} size-21 rotate-8 rounded-full border-3 bg-field-lemon text-on-field @min-[48em]:-top-18 @min-[48em]:-right-10 @min-[48em]:left-auto @min-[48em]:size-31 ${isPeeking ? '-top-8.5 left-21.5' : '-top-11.5 -right-4'}`}
            >
                <Icon name={isError ? 'cloud-off' : 'search'} className="size-[46%]!" />
            </span>
            <span
                data-sticker="plug"
                className={`${STICKER} size-14.5 -rotate-9 rounded-[20%] @min-[48em]:-bottom-10 @min-[48em]:-left-7.5 @min-[48em]:size-20 ${isError ? 'bg-destructive text-on-ink' : 'bg-on-ink text-on-field'} ${isPeeking ? '-bottom-5.5 -left-5.5' : '-bottom-7.5 -left-2'}`}
            >
                <Icon name={isError ? 'unplugged' : SUBJECT[kind]} className="size-[46%]!" />
            </span>
            <span
                data-sticker="refresh"
                className={`${STICKER} size-12 rotate-10 rounded-full bg-on-ink @min-[48em]:right-11.5 @min-[48em]:-bottom-8.5 @min-[48em]:left-auto @min-[48em]:size-15.5 ${isError ? 'text-destructive' : 'text-on-field'} ${isPeeking ? '-bottom-5 left-23' : 'right-8.5 -bottom-6.5'}`}
            >
                <Icon name={isError ? 'refresh' : 'broken-link'} className="size-[46%]!" />
            </span>
        </>
    );

    return isError ? (
        <StickerArrival className="relative text-error [--art-bar:20%]">{picture}</StickerArrival>
    ) : (
        <div aria-hidden="true" className="relative text-muted [--art-bar:11%]">{picture}</div>
    );
}

// A line of text, as a soft bar in the outline's colour; forced colours, which drop fills, outline it.
function Bar({ width, className }: { width: string; className: string }) {
    return <span className={`ghost-bar block rounded-tag bg-[color-mix(in_srgb,currentColor_var(--art-bar),transparent)] ${className}`} style={{ width }} />;
}

function CategoryRow({ width }: { width: string }) {
    return (
        <div className={ROW}>
            <span className={`size-3.5 flex-none rounded-full ${DASHED}`} />
            <span className="flex-1"><Bar width={width} className="h-3.5" /></span>
            <span className={`h-5 w-10.5 flex-none rounded-full ${DASHED}`} />
        </div>
    );
}

const OUTLINES: Record<ArtKind, ReactNode> = {
    article: (
        <div className="flex gap-4">
            <span className="w-16 flex-none"><Bar width="100%" className="mt-1 h-3" /></span>
            <span className="flex-none border-l-2 border-dashed border-current" />
            <span className="flex-1">
                <Bar width="94%" className="h-5" />
                <Bar width="62%" className="mt-2 h-5" />
                <Bar width="100%" className="mt-4 h-2.5" />
                <Bar width="92%" className="mt-2.25 h-2.5" />
                <Bar width="54%" className="mt-2.25 h-2.5" />
            </span>
        </div>
    ),
    category: (
        <>
            <div className="flex items-center gap-4">
                <span className={`size-13 flex-none rounded-full ${DASHED}`} />
                <span className="flex-1">
                    <Bar width="70%" className="h-5" />
                    <Bar width="38%" className="mt-2.25 h-2.5" />
                </span>
            </div>
            <CategoryRow width="82%" />
            <CategoryRow width="64%" />
            <CategoryRow width="74%" />
        </>
    ),
    feed: (
        <>
            <div className="flex items-center gap-4">
                <span className={`grid size-13 flex-none place-items-center rounded-panel ${DASHED}`}>
                    <Icon name="feed" size="nav" />
                </span>
                <span className="flex-1">
                    <Bar width="78%" className="h-5" />
                    <Bar width="46%" className="mt-2.25 h-2.5" />
                </span>
            </div>
            <div className="mt-4.5 border-t-2 border-dashed border-current" />
            <Bar width="82%" className="mt-4.5 h-3.5" />
            <Bar width="64%" className="mt-4.5 h-3.5" />
        </>
    ),
    page: (
        <>
            <div className="flex items-center gap-1.75">
                {[0, 1, 2].map((dot) => <span key={dot} className={`size-3 flex-none rounded-full ${DASHED}`} />)}
                <span className={`ml-2 h-6 flex-1 rounded-full ${DASHED}`} />
            </div>
            <div className="-mx-5.5 mt-4 border-t-2 border-dashed border-current" />
            <Bar width="74%" className="mt-5 h-5.5" />
            <Bar width="82%" className="mt-4.5 h-3.5" />
            <Bar width="64%" className="mt-4.5 h-3.5" />
            <Bar width="74%" className="mt-4.5 h-3.5" />
        </>
    ),
};

// What a list with no articles shows: why, in the list's own name, and the way to fill it. Where you act, decals run off
// the empty area's edges; a calm state (caught up, all filed, waiting, quiet) shows its status pill and the peeled sheet.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { field, FIELD, MESSAGE, MINI_RUN_OFF, RUN_OFF, RUN_OFF_ROOM } from '@/components/feedback/run-off';
import { buttonClassName } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { StatusPill } from '@/components/ui/status-pill';
import { SUBSCRIPTIONS_PAGE, subscriptionsMoveIntoHref } from '@/lib/routes';
import { isWebUrl, siteHost } from '@/lib/web-url';
import { PeeledSheet } from './peeled-sheet';

// `caught-up`: the "Unread" filter is on and nothing is unread. `quiet`: a guest's feed with nothing in the 30 days guest
// pages show.
export type EmptyKind = 'no-feeds' | 'empty-category' | 'all-filed' | 'waiting' | 'caught-up' | 'quiet';

interface ListEmptyProps {
    // The Add feed button, which the empty states that ask for a feed draw (the reader's own, passed in).
    addFeed?: ReactNode;
    kind: EmptyKind;
    name: string;
    // The page's colour as CSS: no decal wears it, so none can pass for the category.
    pageColor: string;
    // A feed's own site, offered while it waits for articles; only an http(s) address becomes a link.
    siteUrl?: string | null;
    // A feed that can't be read: the problem box above has the way out, so no timing promise and no second site link.
    isBroken?: boolean;
    // A real category's id: "Move feeds here" then opens Settings ready to move feeds into it. Never Uncategorized's.
    categoryId?: string;
    // Whether Uncategorized holds feeds, so that link can show just those.
    hasUncategorized?: boolean;
    // Turns the "Unread" filter off (caught up).
    onShowAll?: () => void;
    // A guest's list: the catalogue's feeds, so waiting never talks of feeds just added.
    isGuest?: boolean;
}

// The one field no decal uses: it stands in for a decal that would wear the page's colour.
const SPARE = field('lilac');

const SITE_LINK = 'inline-flex min-h-11 items-center gap-1 font-semibold text-ui underline decoration-1 underline-offset-4 hover:decoration-2';

// Each calm state's pill and the one sticker left on its sheet.
const CALM: Partial<Record<EmptyKind, { label: string; field: string; icon: IconName }>> = {
    'caught-up': { label: 'All caught up', field: field('tangerine'), icon: 'caught-up' },
    'all-filed': { label: 'All filed', field: field('sky'), icon: 'categories' },
    waiting: { label: 'Auto-refresh', field: field('leaf'), icon: 'refresh' },
    quiet: { label: 'Quiet lately', field: field('tangerine'), icon: 'caught-up' },
};

function awayFrom(pageColor: string, stickers: Sticker[]): Sticker[] {
    return stickers.map((sticker) => (sticker.field === pageColor ? { ...sticker, field: SPARE } : sticker));
}

export function ListEmpty({
    addFeed, kind, name, pageColor, siteUrl, isBroken = false, categoryId, hasUncategorized = false, onShowAll, isGuest,
}: ListEmptyProps) {
    const calm = CALM[kind];
    const calmField = calm && (calm.field === pageColor ? SPARE : calm.field);
    const site = isWebUrl(siteUrl) ? siteHost(siteUrl) : null;
    const waitingLine = isGuest ? 'New articles will show up here as their sites post them.' : `No articles from ${name} yet. New feeds can take a few minutes; we check about every 15 minutes.`;

    return (
        <div className="@container/empty mt-6">
            <div className={`${FIELD} ${calm ? '@min-[47.5rem]:min-h-80 @min-[47.5rem]:justify-center @min-[47.5rem]:p-14' : RUN_OFF_ROOM}`}>
                {calm && calmField ? (
                    <PeeledSheet field={calmField} icon={calm.icon} />
                ) : (
                    <>
                        <Stickers stickers={awayFrom(pageColor, RUN_OFF)} className="stickers-arrive @max-[47.5rem]/empty:hidden" />
                        <Stickers stickers={awayFrom(pageColor, MINI_RUN_OFF)} className="stickers-arrive @min-[47.5rem]/empty:hidden" />
                    </>
                )}
                <div className={`${MESSAGE} ${calm ? 'pt-4 @min-[47.5rem]:pt-0' : ''}`}>
                    {calm && calmField && (
                        <StatusPill icon={calm.icon} disc={calmField} className="stamp-pill mb-2 [animation-delay:120ms]">
                            {calm.label}
                        </StatusPill>
                    )}
                    {kind === 'no-feeds' && (
                        <>
                            <h2 className="type-headline text-balance">Nothing to read yet</h2>
                            <p className="text-ui text-ink-2">Add a feed from any site with RSS and its articles land here.</p>
                            <div className="mt-3">{addFeed}</div>
                        </>
                    )}
                    {kind === 'empty-category' && (
                        <>
                            <h2 className="type-headline text-balance">No feeds in {name} yet</h2>
                            <p className="text-ui text-ink-2">Add a feed, or move some here from Settings.</p>
                            {/* Add feed first, as Tab reaches it: on top when stacked on a phone, on the left wider. */}
                            <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap">
                                {addFeed}
                                <Link href={categoryId ? subscriptionsMoveIntoHref(categoryId, { onlyUncategorized: hasUncategorized }) : SUBSCRIPTIONS_PAGE} className={buttonClassName('secondary')}>
                                    Move feeds here
                                </Link>
                            </div>
                        </>
                    )}
                    {kind === 'all-filed' && (
                        <>
                            <h2 className="type-headline text-balance">Everything&apos;s filed</h2>
                            <p className="text-ui text-ink-2">Every feed is in a category.</p>
                        </>
                    )}
                    {kind === 'caught-up' && (
                        <>
                            <h2 className="type-headline text-balance">You&apos;re all caught up</h2>
                            <p className="text-ui text-ink-2">Nothing unread in {name}. New articles will show up here.</p>
                            {onShowAll && (
                                <button type="button" onClick={onShowAll} className={`mt-1 ${buttonClassName('quiet')}`}>
                                    Show read articles
                                </button>
                            )}
                        </>
                    )}
                    {kind === 'waiting' && (
                        <>
                            <h2 className="type-headline text-balance">No articles yet</h2>
                            <p className="text-ui text-ink-2">
                                {isBroken ? 'Once this feed works again, its articles will show up here.' : waitingLine}
                            </p>
                            {!isBroken && isWebUrl(siteUrl) && (
                                <a href={siteUrl} target="_blank" rel="noopener noreferrer" className={SITE_LINK}>
                                    Open website
                                    <span className="sr-only"> (opens in new tab)</span>
                                    <Icon name="open-original" size="inline" />
                                </a>
                            )}
                        </>
                    )}
                    {kind === 'quiet' && (
                        <>
                            <h2 className="type-headline text-balance">Nothing in the last 30 days</h2>
                            <p className="text-ui text-ink-2">{name} hasn&apos;t posted in the last 30 days, which is as far back as guest pages go. Its next article will show up here.</p>
                            {site && isWebUrl(siteUrl) && (
                                <a href={siteUrl} target="_blank" rel="noopener noreferrer" className={SITE_LINK}>
                                    Open {site}
                                    <span className="sr-only"> (opens in new tab)</span>
                                    <Icon name="open-original" size="inline" />
                                </a>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

// What a list with no articles shows: why, in the list's own name, and the way to fill it. Where you act, decals run off
// the empty area's edges; a calm state (caught up, all filed, waiting) shows its status pill and the peeled sticker sheet.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { buttonClassName } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { StatusPill } from '@/components/ui/status-pill';
import { SUBSCRIPTIONS_PAGE, subscriptionsMoveIntoHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import type { EmptyKind } from '../_lib/empty-kind';
import { AddFeedButton } from './add-feed';
import { PeeledSheet } from './peeled-sheet';

interface ListEmptyProps {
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
}

const field = (name: string) => `var(--color-field-${name})`;
// The one field no decal uses: it stands in for a decal that would wear the page's colour.
const SPARE = field('lilac');
const PAPER = 'var(--color-paper)';

// Decals run off the area's edges and are clipped by it, so nothing scrolls sideways. Their edge contrasts the ground:
// ink in light, paper in dark.
const FIELD = 'sticker-field relative flex flex-col overflow-clip [--sticker-edge-color:light-dark(var(--color-on-field),var(--color-paper))]';
const RUN_OFF_ROOM = 'px-6 py-18 @min-[47.5rem]:min-h-[26.25rem] @min-[47.5rem]:justify-center @min-[47.5rem]:p-14';
const MESSAGE = 'relative flex max-w-[26rem] flex-col items-start gap-3 text-left';

// The run-off pile: about eight big decals, never Lemon (the "New!" square is paper). Phones and a narrow empty area get
// the mini run-off, three decals at about 60% tucked into the corners. Both ask the outer box (empty), as the room's size
// does: the field is a container too, but its padding makes it 7rem narrower.
const RUN_OFF: Sticker[] = [
    { shape: 'circle', field: field('coral'), icon: 'feed', size: '11.875rem', x: '84%', y: '-4.375rem', tilt: 12, drift: ['-6px', '5px'] },
    { shape: 'pill', field: field('aqua'), icon: 'website', label: 'Any website', size: '1.375rem', x: '52%', y: '2.5rem', tilt: -6, drift: ['7px', '-3px'] },
    { shape: 'square', field: field('leaf'), icon: 'add-feed', size: '8.125rem', x: '88%', y: '10.625rem', tilt: -8, drift: ['-4px', '-7px'] },
    { shape: 'pill', field: field('sky'), icon: 'newsletter', label: 'Newsletters', size: '1.25rem', x: '58%', y: '15.625rem', tilt: 5, drift: ['5px', '6px'] },
    { shape: 'circle', field: field('tangerine'), icon: 'caught-up', size: '14.375rem', x: '70%', y: '20rem', tilt: 10, drift: ['-8px', '-4px'] },
    { shape: 'square', field: PAPER, label: 'New!', size: '5.75rem', x: '46%', y: '22.5rem', tilt: -9, drift: ['4px', '-6px'] },
    { shape: 'circle', field: field('rose'), icon: 'mark-unread', size: '7.5rem', x: '-2.5rem', y: '21.875rem', tilt: 6, drift: ['9px', '3px'] },
    { shape: 'circle', field: field('sky'), icon: 'refresh', size: '4.375rem', x: '74%', y: '8.125rem', tilt: -12, drift: ['-5px', '8px'] },
];

const MINI_RUN_OFF: Sticker[] = [
    { shape: 'circle', field: field('coral'), icon: 'feed', size: '4.875rem', x: '-1.625rem', y: '-1.875rem', tilt: 12, drift: ['6px', '5px'] },
    { shape: 'pill', field: field('aqua'), icon: 'website', label: 'Any website', size: '1rem', x: 'calc(100% - 9rem)', y: '0.875rem', tilt: -6, drift: ['-7px', '4px'] },
    { shape: 'square', field: field('leaf'), icon: 'add-feed', size: '5.375rem', x: 'calc(100% - 3.625rem)', y: 'calc(100% - 3.875rem)', tilt: -8, drift: ['-5px', '-6px'] },
];

// Each calm state's pill and the one sticker left on its sheet.
const CALM: Partial<Record<EmptyKind, { label: string; field: string; icon: IconName }>> = {
    'caught-up': { label: 'All caught up', field: field('tangerine'), icon: 'caught-up' },
    'all-filed': { label: 'All filed', field: field('sky'), icon: 'categories' },
    waiting: { label: 'Auto-refresh', field: field('leaf'), icon: 'refresh' },
};

function awayFrom(pageColor: string, stickers: Sticker[]): Sticker[] {
    return stickers.map((sticker) => (sticker.field === pageColor ? { ...sticker, field: SPARE } : sticker));
}

export function ListEmpty({ kind, name, pageColor, siteUrl, isBroken = false, categoryId, hasUncategorized = false, onShowAll }: ListEmptyProps) {
    // The empty state is its own action context, so its Add feed is the Lemon primary at every width.
    const addFeed = <AddFeedButton />;
    const calm = CALM[kind];
    const calmField = calm && (calm.field === pageColor ? SPARE : calm.field);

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
                                {isBroken ? 'Once this feed works again, its articles will show up here.' : `No articles from ${name} yet. New feeds can take a few minutes; we check about every 15 minutes.`}
                            </p>
                            {!isBroken && isWebUrl(siteUrl) && (
                                <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-ui underline decoration-1 underline-offset-4 hover:decoration-2">
                                    Open website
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

// The run-off with a message of its own, for an empty state where you act outside the article lists (Settings with no
// feeds or categories), whose action is already on its page.
export function RunOffEmpty({ children }: { children: ReactNode }) {
    return (
        <div className="@container/empty">
            <div className={`${FIELD} ${RUN_OFF_ROOM}`}>
                <Stickers stickers={RUN_OFF} className="stickers-arrive @max-[47.5rem]/empty:hidden" />
                <Stickers stickers={MINI_RUN_OFF} className="stickers-arrive @min-[47.5rem]/empty:hidden" />
                <div className={MESSAGE}>{children}</div>
            </div>
        </div>
    );
}

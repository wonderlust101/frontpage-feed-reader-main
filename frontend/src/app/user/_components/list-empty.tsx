// What a list with no articles shows: why it's empty, in the list's own name, and the way to fill it when there is
// one. Its few small stickers keep to the box's corners, clear of the text and the actions.

import Link from 'next/link';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SUBSCRIPTIONS_PAGE, subscriptionsMoveIntoHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import type { EmptyKind } from '../_lib/empty-kind';
import { AddFeedButton } from './add-feed';

interface ListEmptyProps {
    kind: EmptyKind;
    name: string;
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

const PILL: Pick<Sticker, 'shape' | 'size' | 'drift'> = { shape: 'pill', size: '1rem', drift: ['0.25rem', '0.25rem'] };

const ANY_WEBSITE: Sticker = { ...PILL, field: 'var(--color-field-aqua)', icon: 'website', label: 'Any website', x: '1rem', y: '1.25rem', tilt: -6 };

// The Newsletters pill sits in the bottom corner, so it shows only where the box is wide enough to keep it off the button.
const STICKERS: Record<EmptyKind, Sticker[]> = {
    'no-feeds': [
        ANY_WEBSITE,
        { shape: 'square', field: 'var(--color-field-lemon)', label: 'New!', size: '4.25rem', x: 'calc(100% - 5.5rem)', y: '1rem', tilt: 9, drift: ['-0.25rem', '0.25rem'] },
        { ...PILL, field: 'var(--color-field-sky)', icon: 'newsletter', label: 'Newsletters', x: 'calc(100% - 12rem)', y: 'calc(100% - 4.75rem)', tilt: 5, wideOnly: true },
    ],
    'empty-category': [ANY_WEBSITE],
    'all-filed': [{ ...PILL, field: 'var(--color-field-lemon)', icon: 'categories', label: 'All filed', x: '1rem', y: '1.25rem', tilt: -6 }],
    'caught-up': [{ ...PILL, field: 'var(--color-field-lemon)', icon: 'caught-up', label: 'All caught up', x: '1rem', y: '1.25rem', tilt: -6 }],
    waiting: [{ ...PILL, field: 'var(--color-field-lemon)', icon: 'refresh', label: 'Auto-refresh', x: '1rem', y: '1.25rem', tilt: -6 }],
};

// Add feed starts on the page's category (the dialog reads it from the page). It is the solid primary on phones; from lg
// up the header's Add feed is, so this one is outlined there.
const OUTLINED_FROM_LG = 'lg:border-control-edge lg:bg-transparent lg:text-ink lg:hover:border-ink lg:hover:bg-ground-2';

export function ListEmpty({ kind, name, siteUrl, isBroken = false, categoryId, hasUncategorized = false, onShowAll }: ListEmptyProps) {
    const addFeed = <AddFeedButton className={OUTLINED_FROM_LG} />;

    return (
        <div className="sticker-field relative mt-6 rounded-stage border-(length:--rule-width) border-dashed border-rule-soft px-6 pt-28 pb-24 text-center">
            <Stickers stickers={STICKERS[kind]} className="rounded-stage" />
            <div className="relative mx-auto flex max-w-measure flex-col items-center gap-3">
                {kind === 'no-feeds' && (
                    <>
                        <h2 className="type-headline text-balance">Nothing to read yet</h2>
                        <p className="text-ui text-ink-2">Add a feed from any site with RSS and its articles land here.</p>
                        <div className="mt-3">{addFeed}</div>
                    </>
                )}
                {kind === 'empty-category' && (
                    <>
                        <h2 className="type-title font-semibold text-balance">No feeds in {name} yet</h2>
                        <p className="text-ui text-ink-2">Add a feed, or move some here from Settings.</p>
                        {/* Add feed first, as Tab reaches it: on top when stacked on a phone, on the right wider. */}
                        <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row-reverse sm:flex-wrap sm:justify-center">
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
                            <button type="button" onClick={onShowAll} className={`mt-3 ${buttonClassName('quiet')}`}>
                                Show read articles
                            </button>
                        )}
                    </>
                )}
                {kind === 'waiting' && (
                    <>
                        <h2 className="type-title font-semibold text-balance">No articles yet</h2>
                        <p className="text-ui text-ink-2">
                            {isBroken ? 'Once this feed works again, its articles will show up here.' : `No articles from ${name} yet. New feeds can take a few minutes; we check about every 15 minutes.`}
                        </p>
                        {!isBroken && isWebUrl(siteUrl) && (
                            <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold text-ui underline decoration-1 underline-offset-4 hover:decoration-2">
                                Open website
                                <span className="sr-only"> (opens in new tab)</span>
                                <Icon name="open-original" size="inline" />
                            </a>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

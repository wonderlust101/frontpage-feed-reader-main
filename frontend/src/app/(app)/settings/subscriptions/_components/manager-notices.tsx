// What the page says instead of rows: nothing here yet, a search or filter with no match, and lists that didn't load.

import { UNCATEGORIZED } from '@frontpage/shared';
import Link from 'next/link';
import { EmptyPage } from '@/components/feedback/empty-page';
import { FailedParts, type Part } from '@/components/feedback/failed-rows';
import type { TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { Button, buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { subscriptionsMoveIntoHref } from '@/lib/routes';
import { AddFeedButton } from '../../../_components/add-feed';
import { focusWhenShown } from '../../../_lib/focus-when-shown';
import { isPlainClick } from '../../../_lib/plain-click';
import type { ManagerQuery } from '../_lib/manager-view';

const ACTION = 'justify-center max-sm:w-full';

// `filters`: the Feeds filters also narrowing the list ("Needs attention"), which may be what hides the feed. `rows`: what the
// view lists.
export function NoResults({ search, filters, rows, onClear }: { search: string; filters: string[]; rows: 'feeds' | 'categories'; onClear: () => void }) {
    const hasFilters = filters.length > 0;
    const where = hasFilters ? ` in ${filters.join(', ')}` : '';

    return (
        <EmptyPage
            title={`Nothing${where} Matches “${search.trim()}”`}
            line={`Check the spelling, or clear the search${hasFilters ? ' and filters' : ''} to see all your ${rows}.`}
            icon="search"
            color="sky"
            squareColor="lilac"
        >
            <Button variant="secondary" size="grow" onClick={onClear} className={ACTION}>
                {hasFilters ? 'Clear Search and Filters' : 'Clear Search'}
            </Button>
        </EmptyPage>
    );
}

export type FailedList = 'feeds' | 'categories';

const PARTS = {
    feeds: { name: 'Feeds', icon: 'feed' },
    categories: { name: 'Categories', icon: 'categories' },
} satisfies Record<FailedList, Part>;

// Which of the two lists didn't load. With both gone they are named under the words, as nothing else on the page is.
export function LoadFailed({ lists, retry, onTryAgain }: { lists: FailedList[]; retry: TryAgainState; onTryAgain: () => void }) {
    const only = lists.length === 1 ? lists[0] : undefined;

    return (
        <LoadErrorCard
            what={only ? `Your ${PARTS[only].name}` : 'Your Feeds and Categories'}
            line="That’s a hiccup on our side. Nothing’s lost, so try again and we’ll go find them."
            retry={retry}
            onTryAgain={onTryAgain}
            className="mt-11 sm:mt-15"
        >
            {!only && <FailedParts parts={lists.map((list) => PARTS[list])} className="mt-5 -mb-3.5" />}
        </LoadErrorCard>
    );
}

interface EmptyFeedsProps {
    query: ManagerQuery;
    // The one it is filtered to, by name; none for a category that is gone.
    category?: string;
    hasFeeds: boolean;
    // Whether Uncategorized holds feeds, so "Move Feeds Here" can show just those.
    hasUncategorized: boolean;
    onShowAll: () => void;
}

// The Feeds view with nothing to show: why, and the way on.
export function EmptyFeeds({ query, category, hasFeeds, hasUncategorized, onShowAll }: EmptyFeedsProps) {
    if (!hasFeeds) {
        return (
            // On a phone the header's own Add Feed is just above.
            <EmptyPage title="No Feeds Yet" line="The feeds you follow will show up here." icon="feed" color="coral" hasRows>
                <AddFeedButton variant="secondary" className="max-sm:hidden" />
            </EmptyPage>
        );
    }

    const showEvery = (
        <Button variant="secondary" onClick={onShowAll} className={ACTION}>
            Show Every Feed
        </Button>
    );

    // Both filters count: a feed elsewhere may be broken, or pinned.
    const inCategory = query.category ? `in ${category ?? 'This Category'} ` : '';

    if (query.status === 'attention')
        return <EmptyPage title={`Every Feed ${inCategory}Is Working`} line="Nothing needs fixing. Enjoy it." icon="mark-read" color="leaf">{showEvery}</EmptyPage>;

    if (query.status === 'pinned')
        return <EmptyPage title={`No Pinned Feeds ${inCategory}Yet`} line="Pin your favorites from the ⋯ menu to keep them at the top of the sidebar." icon="favorites" color="tangerine">{showEvery}</EmptyPage>;

    // Feeds can be moved into a real category only.
    if (query.category && category && query.category !== UNCATEGORIZED) {
        return (
            <EmptyPage title={`No Feeds in ${category} Yet`} line="Move a few over from your other categories." icon="categories" color="lilac">
                {/* The link goes with this page, so its focus moves to the note that takes its place (2 s for a slow answer). */}
                <Link
                    href={subscriptionsMoveIntoHref(query.category, { onlyUncategorized: hasUncategorized })}
                    onClick={(event) => isPlainClick(event) && focusWhenShown(['[data-move-note]'], { frames: 120 })}
                    className={buttonClassName('secondary', ACTION, 'grow')}
                >
                    Move Feeds Here
                </Link>
            </EmptyPage>
        );
    }

    return <EmptyPage title={`No Feeds in ${category ?? 'This Category'} Yet`} line="Add a feed, or move a few over from another category." icon="categories" color="lilac">{showEvery}</EmptyPage>;
}

// Nothing at all: the page's two ways to start, in place of the header's.
export function EmptyLibrary({ isCreating, onCreate }: { isCreating: boolean; onCreate: () => void }) {
    return (
        <EmptyPage title="Nothing to Manage Yet" line="Add your first feed, and it’ll line up here." icon="subscriptions" color="sky" squareColor="rose" hasRows>
            <AddFeedButton className={ACTION} />
            <NewCategory isCreating={isCreating} onCreate={onCreate} />
        </EmptyPage>
    );
}

// Feeds but no categories: the sidebar's words, at the page's size.
export function EmptyCategories({ isCreating, onCreate }: { isCreating: boolean; onCreate: () => void }) {
    return (
        <EmptyPage title="A Clean Desk" line="Make a category to sort your feeds into piles." icon="folder-plus" color="lilac" hasRows>
            <NewCategory isCreating={isCreating} onCreate={onCreate} />
        </EmptyPage>
    );
}

function NewCategory({ isCreating, onCreate }: { isCreating: boolean; onCreate: () => void }) {
    return (
        <Button variant="secondary" aria-expanded={isCreating} onClick={onCreate} className={ACTION}>
            <Icon name="add-feed" size="inline" />
            New Category
        </Button>
    );
}

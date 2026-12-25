// What the page says instead of rows: nothing here yet, a search or filter with no match, and lists that didn't load.

import { EmptyPage } from '@/components/feedback/empty-page';
import { FailedParts, type Part } from '@/components/feedback/failed-rows';
import type { TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { AddFeedButton } from '../../../_components/add-feed';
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

// The Feeds view with nothing to show: why, and the way on. `category`: the one it is filtered to, by name.
export function EmptyFeeds({ query, category, hasFeeds, onShowAll }: { query: ManagerQuery; category?: string; hasFeeds: boolean; onShowAll: () => void }) {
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

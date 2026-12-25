// What the page says instead of rows: a search with no match, a Feeds view its filters leave empty, and lists that
// didn't load.

import { FailedParts, type Part } from '@/components/feedback/failed-rows';
import type { TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import type { ManagerQuery } from '../_lib/manager-view';

// `filters`: the Feeds filters also narrowing the list ("Needs attention"), which may be what hides the feed.
export function NoResults({ search, filters, onClear }: { search: string; filters: string[]; onClear: () => void }) {
    const where = filters.length === 0 ? '' : ` in ${filters.join(', ')}`;

    return (
        <EmptyState
            icon="no-results"
            title={`Nothing${where} matches “${search.trim()}”`}
            action={
                <Button variant="secondary" onClick={onClear}>
                    {filters.length === 0 ? 'Clear Search' : 'Clear Search and Filters'}
                </Button>
            }
        >
            {filters.length === 0 ? 'Try another name, or clear the search to see everything.' : 'Try another name, or clear the search and filters to see every feed.'}
        </EmptyState>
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

// The Feeds view with nothing to show under its filters: why, and the way back to every feed.
export function EmptyFeeds({ query, hasFeeds, onShowAll }: { query: ManagerQuery; hasFeeds: boolean; onShowAll: () => void }) {
    if (!hasFeeds) {
        return (
            <EmptyState icon="feed" title="You don't follow any feeds yet">
                Feeds you subscribe to line up here, with their category and how they&rsquo;re doing.
            </EmptyState>
        );
    }

    const isAttention = query.status === 'attention';
    const action = (
        <Button variant="secondary" onClick={onShowAll}>
            Show Every Feed
        </Button>
    );

    if (isAttention && !query.category) {
        return (
            <EmptyState icon="healthy" title="Every Feed Is Healthy" action={action}>
                None of your feeds are failing right now.
            </EmptyState>
        );
    }

    return (
        <EmptyState icon="empty-folder" title={query.status === 'pinned' ? 'No pinned feeds here' : 'No feeds here'} action={action}>
            {query.status === 'pinned' ? 'Pin a feed from its ⋯ menu to keep it at the top of the sidebar.' : 'Move a feed here from its ⋯ menu, or pick another category.'}
        </EmptyState>
    );
}

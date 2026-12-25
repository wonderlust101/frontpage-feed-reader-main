// What the page says instead of rows: a search with no match, a Feeds view its filters leave empty, and lists that
// didn't load.

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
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

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
    return (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-control border-[1.5px] border-error px-4 py-3">
            <Icon name="error" className="text-error" />
            <p className="min-w-0 flex-1 font-semibold">Some of your feeds and categories didn&rsquo;t load.</p>
            <Button variant="secondary" onClick={onRetry}>
                <Icon name="refresh" size="inline" />
                Try Again
            </Button>
        </div>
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

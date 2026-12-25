import { Icon } from '@/components/ui/icon';

interface NoResultsProps {
    query: string;
    scopeHref: string | null;
    canSearchArticles: boolean;
    // Part of what it searches didn't load, as the row above says: only the rest has no match.
    isPartial?: boolean;
    onSearchEverywhere: () => void;
}

// Says what to type before a query, or why nothing matched, with a way to widen a scoped search.
export function NoResults({ query, scopeHref, canSearchArticles, isPartial = false, onSearchEverywhere }: NoResultsProps) {
    let title: string;
    let hint: string;

    if (!query) {
        title = 'Jump Anywhere';
        hint = canSearchArticles
            ? 'Type a view, a category, an article or a feed.'
            : 'Type a view, a category or a feed.';
    } else {
        title = `${isPartial ? 'Nothing Else' : 'Nothing'} Matches “${query}”`;
        hint = isPartial ? '' : scopeHref ? 'Try every category, or fewer letters.' : 'Try fewer letters, or another word.';
    }

    return (
        <div role="status" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <Icon name="search" size="nav" className="text-ink-2" />
            <p className="type-title wrap-anywhere">{title}</p>
            {hint && <p className="max-w-80 text-ui text-ink-2">{hint}</p>}
            {query && scopeHref && (
                <button type="button" onClick={onSearchEverywhere} className="tool-button mt-2">
                    Search Every Category
                </button>
            )}
        </div>
    );
}

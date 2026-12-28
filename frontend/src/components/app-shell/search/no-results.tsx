import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { DISCOVER_PAGE } from '@/lib/routes';

interface NoResultsProps {
    query: string;
    scopeHref: string | null;
    canSearchArticles: boolean;
    // What of the reader's own didn't load, as the row above says ("feeds"): the match may be in there.
    notSearched?: string;
    onSearchEverywhere: () => void;
    // Given to a reader, who has Discover to go to.
    onBrowseDiscover?: () => void;
}

// Says what to type before a query, or why nothing matched, with a way to widen a scoped search.
export function NoResults({ query, scopeHref, canSearchArticles, notSearched, onSearchEverywhere, onBrowseDiscover }: NoResultsProps) {
    let title: string;
    let hint: string;

    if (!query) {
        title = 'Jump Anywhere';
        hint = canSearchArticles
            ? 'Type a view, a category, an article or a feed.'
            : 'Type a view, a category or a feed.';
    } else {
        title = `Nothing Matches “${query}”${notSearched ? ' So Far' : ''}`;

        if (notSearched)
            hint = `It could be one of your ${notSearched}, which didn’t load.`;
        else if (scopeHref)
            hint = 'Try every category, or fewer letters.';
        else
            hint = onBrowseDiscover ? 'Try fewer letters, or see what’s on Discover.' : 'Try fewer letters, or another word.';
    }

    return (
        <div role="status" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <Icon name="search" size="nav" className="text-ink-2" />
            <p className="type-title wrap-anywhere">{title}</p>
            {hint && <p className="max-w-80 text-ui text-balance text-ink-2">{hint}</p>}
            {query && scopeHref && (
                <button type="button" onClick={onSearchEverywhere} className="tool-button mt-2">
                    Search Every Category
                </button>
            )}
            {query && !scopeHref && !notSearched && onBrowseDiscover && (
                <Link href={DISCOVER_PAGE} onClick={onBrowseDiscover} className="tool-button mt-2">
                    Browse Discover
                </Link>
            )}
        </div>
    );
}

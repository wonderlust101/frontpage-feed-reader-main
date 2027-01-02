import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { DISCOVER_PAGE } from '@/lib/routes';

interface Nothing {
    query: string;
    scopeHref: string | null;
    canSearchArticles: boolean;
    // What of the reader's own didn't load, as the row above says ("feeds"): the match may be in there.
    notSearched?: string;
    // A reader has Discover to go to.
    hasDiscover: boolean;
}

interface NoResultsProps extends Nothing { onSearchEverywhere: () => void; onBrowseDiscover: () => void }

// What to type before a query, or why nothing matched. The palette's status says it aloud: one that arrives with its words already
// in it mostly isn't read out.
export function nothingWords({ query, scopeHref, canSearchArticles, notSearched, hasDiscover }: Nothing): { title: string; hint: string } {
    if (!query)
        return { title: 'Jump Anywhere', hint: canSearchArticles ? 'Type a view, a category, an article or a feed.' : 'Type a view, a category or a feed.' };

    const title = `Nothing Matches “${query}”${notSearched ? ' So Far' : ''}`;

    if (notSearched)
        return { title, hint: `It could be one of your ${notSearched}, which didn’t load.` };

    if (scopeHref)
        return { title, hint: 'Try every category, or fewer letters.' };

    return { title, hint: hasDiscover ? 'Try fewer letters, or see what’s on Discover.' : 'Try fewer letters, or another word.' };
}

// Shows them, with a way to widen a scoped search.
export function NoResults({ onSearchEverywhere, onBrowseDiscover, ...nothing }: NoResultsProps) {
    const { query, scopeHref, notSearched, hasDiscover } = nothing;
    const { title, hint } = nothingWords(nothing);

    return (
        <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <Icon name="search" size="nav" className="text-ink-2" />
            <p className="type-title wrap-anywhere">{title}</p>
            <p className="max-w-80 text-ui text-balance text-ink-2">{hint}</p>
            {query && scopeHref && (
                <button type="button" onClick={onSearchEverywhere} className="tool-button mt-2">
                    Search Every Category
                </button>
            )}
            {query && !scopeHref && !notSearched && hasDiscover && (
                <Link href={DISCOVER_PAGE} onClick={onBrowseDiscover} className="tool-button mt-2">
                    Browse Discover
                </Link>
            )}
        </div>
    );
}

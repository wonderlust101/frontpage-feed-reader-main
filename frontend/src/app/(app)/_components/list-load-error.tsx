// When an article list's first page (or an article) couldn't load. The header's rule above it stays whole.

import { FailedArticleRows, FailedParts, type Part } from '@/components/feedback/failed-rows';
import type { TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { RequestError, type RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';

// A read that failed without a RequestError (it never got an answer).
const NO_ANSWER: RequestFailure = { status: 0, retryable: true };

export function readFailure(error: Error | null): RequestFailure {
    return error instanceof RequestError ? error.failure : NO_ANSWER;
}

interface ListLoadErrorProps {
    // What didn't load: "Your Articles", or "This Article" where the error is the whole page (its h1).
    what?: 'Your Articles' | 'This Article';
    failure: RequestFailure;
    retry: TryAgainState;
    onTryAgain: () => void;
}

export function ListLoadError({ what = 'Your Articles', failure, retry, onTryAgain }: ListLoadErrorProps) {
    const isPage = what === 'This Article';
    const line = failureMessage(failure, {}, `That’s a hiccup on our side. Try again and we’ll go find ${isPage ? 'it' : 'them'}.`);

    return (
        <LoadErrorCard what={what} headingAs={isPage ? 'h1' : 'h2'} line={line} retry={retry} onTryAgain={onTryAgain} className="mt-11 sm:mr-2">
            <FailedArticleRows className="mt-5.5 -mb-4" />
        </LoadErrorCard>
    );
}

interface EverythingLoadErrorProps {
    // The lists still missing: one that comes in while Try Again waits for the rest says so.
    missing: { categories: boolean; feeds: boolean };
    failure: RequestFailure;
    retry: TryAgainState;
    onTryAgain: () => void;
}

// Nothing loaded at all: one card for the articles and the sidebar's two lists, and the page's one Try Again.
export function EverythingLoadError({ missing, failure, retry, onTryAgain }: EverythingLoadErrorProps) {
    const parts: Part[] = [
        { name: 'Articles', icon: 'feed' },
        { name: 'Categories', icon: 'categories', isLoaded: !missing.categories },
        { name: 'Feeds', icon: 'website', isLoaded: !missing.feeds },
    ];
    const loaded = parts.filter((part) => part.isLoaded).length;
    const line = failureMessage(failure, {}, 'That’s a hiccup on our side. Your feeds and categories are safe.');

    return (
        <LoadErrorCard what="Frontpage" size="page" label={`${loaded} of ${parts.length} Loaded`} line={line} retry={retry} onTryAgain={onTryAgain} className="mt-11 sm:mr-2">
            <FailedParts parts={parts} className="mt-5.5 -mb-3" />
        </LoadErrorCard>
    );
}

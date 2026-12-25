// When an article list's first page couldn't load. The header's rule above it stays whole.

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
    // Set when the sidebar's two lists are gone too, so nothing loaded at all: the one card speaks for the three. A list that
    // comes in while Try Again waits for the rest says so.
    missing?: { categories: boolean; feeds: boolean };
    failure: RequestFailure;
    retry: TryAgainState;
    onTryAgain: () => void;
}

// One card for both, so its Try Again keeps the focus when some of it comes in.
export function ListLoadError({ missing, failure, retry, onTryAgain }: ListLoadErrorProps) {
    const parts: Part[] = missing
        ? [
                { name: 'Articles', icon: 'feed' },
                { name: 'Categories', icon: 'categories', isLoaded: !missing.categories },
                { name: 'Feeds', icon: 'website', isLoaded: !missing.feeds },
            ]
        : [];
    const loaded = parts.filter((part) => part.isLoaded).length;
    const hiccup = missing ? 'That’s a hiccup on our side. Your feeds and categories are safe.' : 'That’s a hiccup on our side. Try again and we’ll go find them.';

    return (
        <LoadErrorCard
            what={missing ? 'Frontpage' : 'Your Articles'}
            size={missing ? 'page' : 'card'}
            label={missing ? `${loaded} of ${parts.length} Loaded` : undefined}
            line={failureMessage(failure, {}, hiccup)}
            isOffline={failure.offline}
            retry={retry}
            onTryAgain={onTryAgain}
            className="mt-11 sm:mr-2"
        >
            {missing ? <FailedParts parts={parts} className="mt-5.5 -mb-3" /> : <FailedArticleRows isTrying={retry.isBusy} className="mt-5.5 -mb-4" />}
        </LoadErrorCard>
    );
}

// When an article list's first page (or an article) couldn't load. The header's rule above it stays whole.

import { FailedArticleRows } from '@/components/feedback/failed-rows';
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

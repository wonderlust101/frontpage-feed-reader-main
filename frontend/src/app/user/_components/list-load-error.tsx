// When an article list's first page (or an article) couldn't load: what failed, why, and Try again, with when it was
// last tried. The header's rule above it stays whole.

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { RequestError, type RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { LocalTime } from './local-time';

export interface ShownFailure {
    failure: RequestFailure;
    failedAt: string;
}

// A read that failed without a RequestError (it never got an answer).
const NO_ANSWER: RequestFailure = { status: 0, retryable: true };

export function shownFailure(error: Error | null, errorUpdatedAt: number): ShownFailure {
    const failure = error instanceof RequestError ? error.failure : NO_ANSWER;

    return { failure, failedAt: new Date(errorUpdatedAt).toISOString() };
}

interface ListLoadErrorProps {
    heading?: ReactNode;
    // h1 where the error is the whole page (an article that didn't load); a list's error sits under the list's own h1.
    headingAs?: 'p' | 'h1';
    failure: RequestFailure;
    failedAt: string;
    // While the list is read again: "Trying again…", busy but never disabled, so focus stays on the button.
    busy: boolean;
    onTryAgain: () => void;
}

export function ListLoadError({ heading = "Couldn't load your articles.", headingAs: Heading = 'p', failure, failedAt, busy, onTryAgain }: ListLoadErrorProps) {
    return (
        <div className="mt-10 flex flex-col items-center gap-3 text-center">
            {/* Only what failed and why is announced; the button's busy label and the time stay out of the live region. */}
            <div role="alert" className="flex flex-col items-center gap-3">
                <Heading className="type-title font-semibold text-error">{heading}</Heading>
                <p className="max-w-measure text-ui text-ink-2">{failureMessage(failure, {})}</p>
            </div>
            <div className="mt-2 flex w-full items-center gap-4">
                <span aria-hidden="true" className="flex-1 border-t border-rule-soft" />
                <Button variant="secondary" aria-busy={busy || undefined} className="w-full max-w-60 justify-center" onClick={busy ? undefined : onTryAgain}>
                    {busy && <Icon name="loading" className="motion-safe:animate-spin" />}
                    {busy ? 'Trying again…' : 'Try again'}
                </Button>
                <span aria-hidden="true" className="flex-1 border-t border-rule-soft" />
            </div>
            <p className="text-meta text-muted">
                Tried <LocalTime iso={failedAt} style="clock" />
            </p>
        </div>
    );
}

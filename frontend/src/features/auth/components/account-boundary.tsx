'use client';

// A route's error.tsx doesn't wrap its own layout, so without this boundary an API outage while loading the account
// would escape the shell. retry() renders the slot again; redirect() and notFound() pass straight through.

import { catchError, type ErrorInfo } from 'next/error';
import { useId, useTransition } from 'react';
import { Icon } from '@/components/ui/icon';

export const AccountBoundary = catchError(AccountRetry);

// The missing picture, and Try Again beside it. The header has no room for the words, so they show under it on hover and
// focus; the drawer's row writes them out.
function AccountRetry(_props: Record<string, unknown>, { retry }: ErrorInfo) {
    const wordsId = useId();
    const [isBusy, startRetry] = useTransition();

    return (
        <div className="group/account relative flex items-center gap-x-4 gap-y-1 in-data-[account=row]:flex-wrap">
            <span aria-hidden="true" className="relative order-last grid size-11 flex-none place-items-center rounded-full border-2 border-dashed border-muted text-muted in-data-[account=row]:order-first">
                <Icon name="guest" />
                <Icon name="error" className="absolute -right-1.75 -bottom-1.25 rounded-tag bg-panel text-error" />
            </span>
            <p
                id={wordsId}
                className="pointer-events-none absolute top-full right-0 z-30 mt-1 w-max max-w-sm rounded-control border-[1.5px] border-control-edge bg-workspace px-3 py-2 text-meta font-medium opacity-0 shadow-slab transition-opacity duration-150 group-focus-within/account:opacity-100 group-hover/account:opacity-100 in-data-[account=row]:static in-data-[account=row]:mt-0 in-data-[account=row]:w-auto in-data-[account=row]:min-w-0 in-data-[account=row]:flex-[1_1_8.5em] in-data-[account=row]:border-0 in-data-[account=row]:bg-transparent in-data-[account=row]:p-0 in-data-[account=row]:opacity-100 in-data-[account=row]:shadow-none"
            >
                <span className="in-data-[account=row]:block in-data-[account=row]:text-ui in-data-[account=row]:font-semibold">
                    Your account didn&rsquo;t load<span className="in-data-[account=row]:hidden">.</span>
                </span>{' '}
                <span className="in-data-[account=row]:text-ink-2">You can keep reading.</span>
            </p>
            <button
                type="button"
                aria-describedby={wordsId}
                aria-busy={isBusy || undefined}
                onClick={isBusy ? undefined : () => startRetry(() => retry())}
                className="min-h-11 text-ui font-semibold whitespace-nowrap underline decoration-1 underline-offset-4 hover:decoration-2"
            >
                Try Again
            </button>
        </div>
    );
}

'use client';

// The page key goes first, so the reader is out from the press on, whatever the server answers. Once it has, the page loads
// afresh: a client navigation would keep the reader's cached lists in the routes Next keeps alive.

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { apiRequest } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { loadPage } from '@/lib/full-page-load';
import { forgetEmailChange, forgetPendingEmail, forgetSignInEmail } from '../forget-emails';
import { closeReaderPages, dropPageKey } from '../signed-out-here';

export function SignOutButton() {
    const [signingOut, setSigningOut] = useState(false);
    // `tries`: a new alert for each failure, so the same words twice running are read again.
    const [problem, setProblem] = useState<{ message: string; tries: number } | null>(null);

    async function signOut() {
        // The last failure stays until this try's answer is in.
        setSigningOut(true);

        dropPageKey();

        // Better Auth's own route, without its client: that is big, and downloading it on the press could fail.
        const { failure } = await apiRequest('POST', '/api/auth/sign-out', {});

        // Once more: a request that left before the press may have renewed the session, which brings the key back.
        if (failure && !dropPageKey()) {
            setSigningOut(false);
            setProblem((last) => ({ message: failureMessage(failure, {}), tries: (last?.tries ?? 0) + 1 }));

            return;
        }

        // Storage outlives the page: the next reader of this tab shouldn't find the last one's addresses.
        forgetEmailChange();
        forgetPendingEmail();
        forgetSignInEmail();

        // No answer at all: the landing page wouldn't load either.
        if (failure?.status === 0)
            closeReaderPages();
        else
            loadPage('/');
    }

    return (
        <div className="flex flex-col items-start gap-2">
            <Button variant="quiet" onClick={signingOut ? undefined : signOut} aria-busy={signingOut || undefined}>
                <Icon name={signingOut ? 'loading' : 'sign-out'} className={signingOut ? 'motion-safe:animate-spin' : ''} />
                {signingOut ? 'Signing Out…' : 'Sign Out'}
            </Button>
            {problem && (
                <p key={problem.tries} role="alert" className="flex items-start gap-1.5 text-meta font-semibold text-error">
                    <Icon name="error" size="inline" className="mt-0.5" />
                    {problem.message}
                </p>
            )}
        </div>
    );
}

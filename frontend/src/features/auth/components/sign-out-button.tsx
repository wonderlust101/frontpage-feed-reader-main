'use client';

// If signing out fails the reader is still signed in, so the button comes back with the reason under it. Once it works,
// the page loads afresh: a client navigation would keep the reader's cached lists in the routes Next keeps alive.

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { loadPage } from '@/lib/full-page-load';
import { authRequest } from '../auth-request';

export function SignOutButton() {
    const [signingOut, setSigningOut] = useState(false);
    // `tries`: a new alert for each failure, so the same words twice running are read again.
    const [problem, setProblem] = useState<{ message: string; tries: number } | null>(null);

    async function signOut() {
        // The last failure stays until this try's answer is in.
        setSigningOut(true);

        // Loaded on the press: the auth client and its checks (Better Auth, zod) stay out of every reader page's bundle.
        const [{ authClient }, { authErrorMessage }, { forgetEmailChange, forgetPendingEmail }] = await Promise.all([
            import('../auth-client'),
            import('../auth-errors'),
            import('../email-storage'),
        ]);
        const { failure } = await authRequest((fetchOptions) => authClient.signOut({ fetchOptions }));

        if (failure) {
            setSigningOut(false);
            setProblem((last) => ({ message: authErrorMessage(failure), tries: (last?.tries ?? 0) + 1 }));

            return;
        }

        // Storage outlives the page: the next reader of this tab shouldn't find the last one's addresses.
        forgetEmailChange();
        forgetPendingEmail();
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

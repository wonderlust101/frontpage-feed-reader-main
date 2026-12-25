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
    const [error, setError] = useState<string | null>(null);

    async function signOut() {
        setSigningOut(true);
        setError(null);

        // Loaded on the press: the auth client and its checks (Better Auth, zod) stay out of every reader page's bundle.
        const [{ authClient }, { authErrorMessage }] = await Promise.all([import('../auth-client'), import('../auth-errors')]);
        const { failure } = await authRequest((fetchOptions) => authClient.signOut({ fetchOptions }));

        if (failure) {
            setSigningOut(false);
            setError(authErrorMessage(failure));

            return;
        }

        loadPage('/');
    }

    return (
        <div className="flex flex-col items-start gap-2">
            <Button variant="quiet" onClick={signOut} disabled={signingOut} aria-busy={signingOut || undefined}>
                <Icon name={signingOut ? 'loading' : 'sign-out'} className={signingOut ? 'motion-safe:animate-spin' : ''} />
                {signingOut ? 'Signing Out…' : 'Sign Out'}
            </Button>
            {error && (
                <p role="alert" className="flex items-start gap-1.5 text-meta font-semibold text-error">
                    <Icon name="error" size="inline" className="mt-0.5" />
                    {error}
                </p>
            )}
        </div>
    );
}

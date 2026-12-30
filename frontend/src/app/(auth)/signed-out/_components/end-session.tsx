'use client';

// Where an expired or invalid session ends: sign out (clears a dead cookie), then load `next` as a guest. A second visit
// within LOOP_MS means the guest page sent the visitor back here, so it goes to sign-in instead and can never loop.

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { authRequest } from '@/features/auth/auth-request';
import { safeNextPath } from '@/features/auth/redirect-target';
import { setSignedOutFlag } from '@/features/auth/signed-out-flag';
import { loadPage } from '@/lib/full-page-load';
import { isSignedInOnlyPath, sessionEndedHref, signInHref } from '@/lib/routes';
import { takeLeftReader } from '@/lib/shown-reader';

const LOOP_MS = 10_000;
const VISIT_KEY = 'frontpage-signed-out-at';

// Without working sessionStorage the guard can't work, so it answers true: sign-in is the safe end.
function visitedJustNow(): boolean {
    try {
        const last = Number(sessionStorage.getItem(VISIT_KEY));
        const looping = Date.now() - last < LOOP_MS;

        if (looping)
            sessionStorage.removeItem(VISIT_KEY);
        else
            sessionStorage.setItem(VISIT_KEY, String(Date.now()));

        return looping;
    } catch {
        return true;
    }
}

// True only when a dead session was ended. A live one (this page was reached by mistake) is left alone.
async function endDeadSession(): Promise<boolean> {
    try {
        const { authClient } = await import('@/features/auth/auth-client');
        const session = await authRequest((fetchOptions) => authClient.getSession(undefined, fetchOptions));

        // No answer isn't "nobody": the session may be alive.
        if (session.failure || session.data?.user)
            return false;

        // Nobody is signed in, so the next page has nobody else to name.
        takeLeftReader();

        const { failure } = await authRequest((fetchOptions) => authClient.signOut({ fetchOptions }));

        return !failure;
    } catch {
        // Offline or refused: the page still loads.
        return false;
    }
}

export function EndSession({ hasSessionCookie }: { hasSessionCookie: boolean }) {
    const next = safeNextPath(useSearchParams().get('next'));
    const started = useRef(false);

    useEffect(() => {
        // Strict Mode runs effects twice in development; the second run would look like a loop.
        if (started.current)
            return;

        started.current = true;

        // A link here sent to someone never signed in: nothing to end, and no notice to give.
        if (!hasSessionCookie) {
            takeLeftReader();
            loadPage(next);

            return;
        }

        if (visitedJustNow()) {
            takeLeftReader();
            loadPage(signInHref(next));

            return;
        }

        void endDeadSession().then((ended) => {
            // A guest can't see that page, and Sign In would come up in its place without a word.
            if (ended && isSignedInOnlyPath(next)) {
                loadPage(sessionEndedHref(next));

                return;
            }

            if (ended)
                setSignedOutFlag();

            loadPage(next);
        });
    }, [next, hasSessionCookie]);

    return (
        <p role="status" className="text-meta text-muted">
            Signing you out…
        </p>
    );
}

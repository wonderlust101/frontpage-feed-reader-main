'use client';

// Where an expired or invalid session ends: sign out (clears a dead cookie), then load `next` as a guest. A second visit
// within LOOP_MS means the guest page sent the visitor back here, so it goes to sign-in instead and can never loop.

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { safeNextPath } from '@/features/auth/redirect-target';
import { loadPage } from '@/lib/full-page-load';
import { signInHref } from '@/lib/routes';

const LOOP_MS = 10_000;
const VISIT_KEY = 'frontpage-signed-out-at';
// A later stage reads this once to tell the visitor they were signed out.
const FLAG_KEY = 'frontpage-signed-out';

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

function setFlag(): void {
    try {
        sessionStorage.setItem(FLAG_KEY, '1');
    } catch {
        // Blocked storage only loses the notice.
    }
}

async function signOut(): Promise<void> {
    try {
        const { authClient } = await import('@/features/auth/auth-client');

        await authClient.signOut();
    } catch {
        // Offline or refused: the page still loads.
    }
}

export function EndSession() {
    const next = safeNextPath(useSearchParams().get('next'));
    const started = useRef(false);

    useEffect(() => {
        // Strict Mode runs effects twice in development; the second run would look like a loop.
        if (started.current)
            return;

        started.current = true;

        if (visitedJustNow()) {
            loadPage(signInHref(next));

            return;
        }

        void signOut().then(() => {
            setFlag();
            loadPage(next);
        });
    }, [next]);

    return (
        <p role="status" className="text-meta text-muted">
            Signing you out…
        </p>
    );
}

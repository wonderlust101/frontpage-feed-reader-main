// The real sign-in check (proxy.ts only looks for a cookie). Call it inside <Suspense>: with Cache Components,
// reading headers outside one is a build error. If the API can't answer it throws, so error.tsx shows.

import 'server-only';
import type { SessionResponse, SessionUser } from '@frontpage/shared';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getSession } from '@/lib/api/server';
import { signedOutHref } from '@/lib/routes';

// Private, so a prefetched page's sign-in check (an article's) is ready on the click.
// shortcut: a prefetched page may be reused for up to 60s ('reader' stale time) without a fresh server check.
const readSession = cache(async (): Promise<SessionResponse> => {
    'use cache: private';

    cacheLife('reader');

    return getSession((await headers()).get('cookie') ?? '');
});

// Redirects to /signed-out?next=<returnTo> when there is no valid session: it signs out and returns to the guest page.
export async function requireUser(returnTo: string): Promise<SessionUser> {
    const user = await currentUser();

    if (!user)
        redirect(signedOutHref(returnTo));

    return user;
}

// Never redirects, for a layout that can't know the page's path; it renders inside its own error boundary.
export async function currentUser(): Promise<SessionUser | null> {
    const session = await readSession();

    return session?.user ?? null;
}

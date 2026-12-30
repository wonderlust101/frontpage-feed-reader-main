// The end of an invalid session: sign out, remember it for the notice, load `next` as a guest; never loop, never leave the site.

import { withDom } from '../../../../helpers/dom';
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { authServer, authSession } from '../../../../helpers/auth-client';
import { fullLoads, search, trackNavigations } from '../../../../helpers/navigation';

const { authClient } = await import('../../../../../src/features/auth/auth-client');
const { EndSession } = await import('../../../../../src/app/(auth)/signed-out/_components/end-session');

withDom();

beforeEach(() => {
    trackNavigations();
    sessionStorage.clear();
    authServer.answer = { data: { success: true }, error: null };
    authSession.answer = { data: null, error: null };
});

// `hasSessionCookie`: what the server saw in the request (SessionEnd); a visit sent here with a session has one.
function visit(next: string | null, hasSessionCookie = true) {
    search.params = new URLSearchParams(next === null ? '' : { next });

    return render(<EndSession hasSessionCookie={hasSessionCookie} />);
}

describe('EndSession', () => {
    test('says it is working', () => {
        expect(visit('/all').getByRole('status').textContent).toContain('Signing you out');
    });

    test('signs out, sets the flag, loads next', async () => {
        visit('/category/design?x=1');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design?x=1']));
        expect(sessionStorage.getItem('frontpage-signed-out')).toBe('1');
    });

    test('does not set the flag when signing out fails', async () => {
        authServer.answer = { data: null, error: { status: 500 } };
        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
        expect(sessionStorage.getItem('frontpage-signed-out')).toBeNull();
    });

    // The guest page's notice would never be seen.
    test.each(['/settings', '/settings/reading?x=1', '/settings/account'])('goes to a sign-in that says why when next (%p) needs an account', async (next) => {
        visit(next);

        await waitFor(() => expect(fullLoads).toEqual([`/sign-in?next=${encodeURIComponent(next)}&ended=1`]));
        expect(sessionStorage.getItem('frontpage-signed-out')).toBeNull();
    });

    test('says nothing of the kind when the session turns out to be alive', async () => {
        authSession.answer = { data: { user: { id: 'u1' } }, error: null };
        visit('/settings/account');

        await waitFor(() => expect(fullLoads).toEqual(['/settings/account']));
    });

    // Whoever's page it was is told on the next one only when somebody else is signed in there.
    test.each([
        ['a live session', { user: { id: 'u1' } }, 'ada'],
        ['a dead session', null, null],
    ])('%s: the reader whose page was left is %p', async (_session, data, left) => {
        sessionStorage.setItem('frontpage-left-reader', 'ada');
        authSession.answer = { data, error: null };
        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
        expect(sessionStorage.getItem('frontpage-left-reader')).toBe(left);
    });

    test('a live session is kept: no sign-out, no flag, next loads', async () => {
        authSession.answer = { data: { user: { id: 'u1' } }, error: null };
        authServer.answer = { data: { success: true }, error: null };

        const signOut = spyOn(authClient, 'signOut');

        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
        expect(signOut).not.toHaveBeenCalled();
        expect(sessionStorage.getItem('frontpage-signed-out')).toBeNull();
    });

    // No answer isn't "nobody": the session may well be alive.
    test('a session that can’t be checked is kept: next loads, and nobody is signed out', async () => {
        authSession.answer = { data: null, error: { status: 429 } };

        const signOut = spyOn(authClient, 'signOut');

        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
        expect(signOut).not.toHaveBeenCalled();
        expect(sessionStorage.getItem('frontpage-signed-out')).toBeNull();
        signOut.mockRestore();
    });

    test('neither question waits longer than any other request', async () => {
        const signOut = spyOn(authClient, 'signOut');

        visit('/category/design');

        await waitFor(() => expect(fullLoads).toHaveLength(1));
        expect(authSession.limit).toBeInstanceOf(AbortSignal);
        expect(signOut.mock.calls[0]?.[0]).toHaveProperty('fetchOptions.signal');
        signOut.mockRestore();
    });

    test.each([
        ['without a session cookie', false],
        ['on a second visit within seconds', true],
    ])('%s nobody\'s page is remembered', async (_when, hasSessionCookie) => {
        sessionStorage.setItem('frontpage-left-reader', 'ada');
        sessionStorage.setItem('frontpage-signed-out-at', String(Date.now()));
        visit('/category/design', hasSessionCookie);

        await waitFor(() => expect(fullLoads).toHaveLength(1));
        expect(sessionStorage.getItem('frontpage-left-reader')).toBeNull();
    });

    // A link to /signed-out sent to someone never signed in: nothing to end, and no "Signed out" notice.
    test('without a session cookie: no sign-out, no flag, next loads', async () => {
        const signOut = spyOn(authClient, 'signOut');

        visit('/category/design', false);

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
        expect(signOut).not.toHaveBeenCalled();
        expect(sessionStorage.getItem('frontpage-signed-out')).toBeNull();
        signOut.mockRestore();
    });

    test('without a session cookie, next is still checked', async () => {
        visit('//evil.com', false);

        await waitFor(() => expect(fullLoads).toEqual(['/all']));
    });

    test.each(['//evil.com', '/\\evil.com', 'https://evil.com', '/.//evil.com', null])('refuses %p, loads the reader home', async (next) => {
        visit(next);

        await waitFor(() => expect(fullLoads).toEqual(['/all']));
    });

    test('loads next even when signing out fails', async () => {
        authServer.answer = { data: null, error: { status: 500 } };
        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
    });

    test('a second visit within 10 seconds goes to sign-in instead', async () => {
        sessionStorage.setItem('frontpage-signed-out-at', String(Date.now() - 2000));
        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/sign-in?next=%2Fcategory%2Fdesign']));
        expect(sessionStorage.getItem('frontpage-signed-out-at')).toBeNull();
    });

    test('a visit long after the last one is a fresh start', async () => {
        sessionStorage.setItem('frontpage-signed-out-at', String(Date.now() - 60_000));
        visit('/category/design');

        await waitFor(() => expect(fullLoads).toEqual(['/category/design']));
    });

    test('blocked sessionStorage goes to sign-in', async () => {
        const real = Object.getOwnPropertyDescriptor(window, 'sessionStorage');

        Object.defineProperty(window, 'sessionStorage', {
            configurable: true,
            get: () => {
                throw new Error('blocked');
            },
        });

        try {
            visit('/category/design');
            await waitFor(() => expect(fullLoads).toEqual(['/sign-in?next=%2Fcategory%2Fdesign']));
        } finally {
            Object.defineProperty(window, 'sessionStorage', real!);
        }
    });
});

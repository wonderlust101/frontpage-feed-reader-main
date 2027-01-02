// Front Page's reminder to verify the email, once the email was changed, and so verified, elsewhere in the tab. When it goes
// before the tour's note is told in tour-note.test.tsx.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { ReaderVerifyNotice } from '../../../../src/app/(app)/_components/reader-verify-notice';
import { sessionUserKey } from '../../../../src/lib/query/keys';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: false, image: null, updatedAt: '2026-12-01T00:00:00.000Z' };

withDom();

const isShown = () => screen.queryByRole('region', { name: 'Email confirmation' }) !== null;

// Another part of the tab, which changes the email.
function ChangeEmail() {
    const client = useQueryClient();

    return <button type="button" onClick={() => client.setQueryData<SessionUser>(sessionUserKey(ADA.id), { ...ADA, email: 'new@example.com', emailVerified: true })}>Change Email</button>;
}

test('it is in the server’s HTML, and makes room for the next note once the reader is verified, though the page’s copy is older', async () => {
    const lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: { preferences: { ...PREFERENCES.preferences, seen: ['tour-front-page' as const] } } };
    const page = (
        <ReaderScreen lists={lists} verifyFor={ADA.id}>
            <ChangeEmail />
            <ReaderVerifyNotice user={ADA} next={<p>What Comes Next</p>} />
        </ReaderScreen>
    );

    expect(renderToString(page)).toContain('Confirm your email');
    render(page);
    expect(isShown()).toBe(true);
    expect(screen.queryByText('What Comes Next')).toBeNull();

    act(() => screen.getByRole('button', { name: 'Change Email' }).click());

    await waitFor(() => expect(isShown()).toBe(false));
    screen.getByText('What Comes Next');
});

test('what comes next is drawn once as it is closed, so it never blinks', () => {
    let mounts = 0;

    function Next() {
        useEffect(() => void (mounts += 1), []);

        return <p>What Comes Next</p>;
    }

    const lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: { preferences: { ...PREFERENCES.preferences, seen: ['tour-front-page' as const] } } };

    render(<ReaderScreen lists={lists} verifyFor={ADA.id}><ReaderVerifyNotice user={ADA} next={<Next />} /></ReaderScreen>);
    act(() => screen.getByRole('button', { name: 'Dismiss email reminder' }).click());

    expect(isShown()).toBe(false);
    screen.getByText('What Comes Next');
    expect(mounts).toBe(1);
    document.cookie = 'frontpage-verify-dismissed=; max-age=0; path=/';
});

// The header's account menu and the Settings home's sticker sheet, after the reader's name is saved elsewhere.

import { withDom } from '../../../helpers/dom';
import type { SessionUser } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { ReaderAccountMenu } from '../../../../src/app/(app)/_components/reader-account-menu';
import { ReaderIdentity } from '../../../../src/app/(app)/settings/_components/reader-identity';
import { createQueryClient } from '../../../../src/lib/query/client';
import { sessionUserKey } from '../../../../src/lib/query/keys';

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, image: null };

withDom();

test('the menu leads to Settings alone: the password is changed there', () => {
    render(
        <QueryClientProvider client={createQueryClient()}>
            <ReaderAccountMenu user={ADA} settingsHref="/settings" />
        </QueryClientProvider>,
    );

    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Settings']);
});

test('both show the new name and initials at once', async () => {
    const client = createQueryClient();

    render(
        <QueryClientProvider client={client}>
            <ReaderAccountMenu user={ADA} settingsHref="/settings" />
            <section aria-label="Sheet"><ReaderIdentity user={ADA} /></section>
        </QueryClientProvider>,
    );

    expect(screen.getByRole('button', { name: /Account menu for Ada Lovelace/ })).toBeTruthy();

    await act(async () => {
        client.setQueryData<SessionUser>(sessionUserKey(ADA.id), { ...ADA, name: 'Grace Hopper' });
    });

    expect((await screen.findByRole('button', { name: /Account menu for Grace Hopper/ })).textContent).toContain('GH');
    expect(screen.getByRole('region', { name: 'Sheet' }).textContent).toContain('GH');
    expect(screen.getByRole('region', { name: 'Sheet' }).textContent).toContain('Grace Hopper');
    expect(document.body.textContent).not.toContain('Ada Lovelace');
});

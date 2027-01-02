// The header's account menu and the Settings home's sticker sheet, after the reader's name is saved elsewhere.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { SessionUser } from '@frontpage/shared';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderAccountMenu } from '../../../../src/app/(app)/_components/reader-account-menu';
import { ReaderIdentity } from '../../../../src/app/(app)/settings/_components/reader-identity';
import { TourStoreProvider, useTourState } from '../../../../src/app/(app)/_lib/tour-store';
import { createQueryClient } from '../../../../src/lib/query/client';
import { sessionUserKey } from '../../../../src/lib/query/keys';

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, image: null, updatedAt: '2026-12-01T00:00:00.000Z' };

withDom();

function Session({ client = createQueryClient(), children }: { client?: QueryClient; children: ReactNode }) {
    return (
        <QueryClientProvider client={client}>
            <TourStoreProvider init={null}>{children}</TourStoreProvider>
        </QueryClientProvider>
    );
}

function ShownTour() {
    const tour = useTourState((state) => state.tour);

    return <output>{tour.kind === 'running' ? `${tour.page}, step ${tour.step}` : tour.kind}</output>;
}

test('the menu leads to the tour and to Settings alone: the password is changed there', () => {
    render(<Session><ReaderAccountMenu user={ADA} settingsHref="/settings" /></Session>);

    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Take the Tour', 'Settings']);
});

test('Take the Tour leads to the front page and starts the tour there, whatever page this is', () => {
    render(
        <Session>
            <ReaderAccountMenu user={ADA} settingsHref="/settings" />
            <ShownTour />
        </Session>,
    );

    const link = screen.getByRole('link', { name: 'Take the Tour' });

    expect(link.getAttribute('href')).toBe('/all');
    expect(screen.getByRole('status').textContent).toBe('idle');

    // Opened in a new tab: this one stays as it is.
    for (const key of ['ctrlKey', 'metaKey'])
        fireEvent.click(link, { [key]: true });

    expect(screen.getByRole('status').textContent).toBe('idle');
    fireEvent.click(link);
    expect(screen.getByRole('status').textContent).toBe('front-page, step 0');
});

test('both show the new name and initials at once', async () => {
    const client = createQueryClient();

    render(
        <Session client={client}>
            <ReaderAccountMenu user={ADA} settingsHref="/settings" />
            <section aria-label="Sheet"><ReaderIdentity user={ADA} /></section>
        </Session>,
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

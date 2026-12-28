// The Account page's rows in a reader's session, with the header's menu beside them; what was announced and the toast shown
// can be read back. `leave` hides the page the way Next keeps a left one alive.

import './auth-client';
import './navigation';
import type { Device, SessionUser } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { Activity } from 'react';
import { ReaderAccountMenu } from '../../src/app/(app)/_components/reader-account-menu';
import { TourStoreProvider } from '../../src/app/(app)/_lib/tour-store';
import { FeedbackProvider, useFeedback } from '../../src/components/feedback/feedback-store';
import { createQueryClient } from '../../src/lib/query/client';
import { DEVICES_KEY } from '../../src/lib/query/keys';

// Loaded after the stub above, or the rows would hold the real auth client.
const { AccountLedger } = await import('../../src/app/(app)/settings/account/_components/account-ledger');

export const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, image: null };

export const THIS_DEVICE: Device = { id: 'here', name: 'Firefox on Linux', kind: 'computer', ipAddress: '203.0.113.7', lastActiveAt: '2026-12-25T09:00:00.000Z', isCurrent: true };

// `devices`: what the list already holds; null reads it from the API, which the test then stubs.
export function renderAccountPage({ devices = [THIS_DEVICE] }: { devices?: Device[] | null } = {}) {
    const client = createQueryClient();

    if (devices)
        client.setQueryData(DEVICES_KEY, { devices });

    const said: string[] = [];
    const toast: { shown: string | null } = { shown: null };

    function Said() {
        const { message, count } = useFeedback((state) => state.said);
        const shown = useFeedback((state) => state.queue.shown);

        toast.shown = shown && `${shown.tone}: ${shown.lead}. ${shown.message}`;

        if (count > said.length)
            said.push(message);

        return null;
    }

    function page(isShown: boolean) {
        return (
            <QueryClientProvider client={client}>
                <FeedbackProvider>
                    <TourStoreProvider>
                        <ReaderAccountMenu user={ADA} settingsHref="/settings" />
                    </TourStoreProvider>
                    <Said />
                    <Activity mode={isShown ? 'visible' : 'hidden'}>
                        <AccountLedger user={ADA} />
                    </Activity>
                </FeedbackProvider>
            </QueryClientProvider>
        );
    }

    const view = render(page(true));

    return { client, said, toast, unmount: view.unmount, leave: () => view.rerender(page(false)), comeBack: () => view.rerender(page(true)) };
}

export function row(name: string) {
    return screen.getByRole('region', { name });
}

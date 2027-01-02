// The Account page's rows in a reader's session, with the header's menu beside them; what was announced and the toast shown
// can be read back. `leave` hides the page the way Next keeps a left one alive.

import './auth-client';
import './navigation';
import type { Device, SessionUser } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { Activity } from 'react';
import { renderToString } from 'react-dom/server';
import { ReaderAccountMenu } from '../../src/app/(app)/_components/reader-account-menu';
import { TourStoreProvider } from '../../src/app/(app)/_lib/tour-store';
import { FeedbackProvider, useFeedback } from '../../src/components/feedback/feedback-store';
import { EMAIL_CHANGE_COOKIE } from '../../src/features/auth/email-storage';
import { readBrowserCookie } from '../../src/lib/browser-cookie';
import { createQueryClient } from '../../src/lib/query/client';
import { DEVICES_KEY } from '../../src/lib/query/keys';

// Loaded after the stub above, or the rows would hold the real auth client.
const { AccountLedger } = await import('../../src/app/(app)/settings/account/_components/account-ledger');

export const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, image: null, updatedAt: '2026-12-01T00:00:00.000Z' };

export const THIS_DEVICE: Device = { id: 'here', name: 'Firefox on Linux', kind: 'computer', ipAddress: '203.0.113.7', signedInAt: '2026-12-01T09:00:00.000Z', lastActiveAt: '2026-12-25T09:00:00.000Z', isCurrent: true };

interface AccountPageOptions {
    // What the list already holds; null reads it from the API, which the test then stubs.
    devices?: Device[] | null;
    user?: SessionUser;
    // The page as a reload brings it: the server's HTML first (`html`), then the browser takes over.
    isReloaded?: boolean;
}

export function renderAccountPage({ devices = [THIS_DEVICE], user = ADA, isReloaded = false }: AccountPageOptions = {}) {
    const client = createQueryClient();

    if (devices)
        client.setQueryData(DEVICES_KEY, { devices });

    // As the page reads it on the server (page.tsx).
    const isCodeWaiting = readBrowserCookie(EMAIL_CHANGE_COOKIE) === user.id;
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
                    <TourStoreProvider init={null}>
                        <ReaderAccountMenu user={user} settingsHref="/settings" />
                    </TourStoreProvider>
                    <Said />
                    <Activity mode={isShown ? 'visible' : 'hidden'}>
                        <AccountLedger user={user} isCodeWaiting={isCodeWaiting} />
                    </Activity>
                </FeedbackProvider>
            </QueryClientProvider>
        );
    }

    const container = document.body.appendChild(document.createElement('div'));
    const html = isReloaded ? renderToString(page(true)) : '';

    container.innerHTML = html;

    const view = render(page(true), { container, hydrate: isReloaded });

    return { client, said, toast, html, unmount: view.unmount, leave: () => view.rerender(page(false)), comeBack: () => view.rerender(page(true)) };
}

export function row(name: string) {
    return screen.getByRole('region', { name });
}

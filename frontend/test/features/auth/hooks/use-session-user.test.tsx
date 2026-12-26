// The signed-in reader, shared: the server's copy at first, then every place shows what one of them saved.

import { withDom } from '../../../helpers/dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import type { SessionUser } from '@frontpage/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { useSessionUser } from '../../../../src/features/auth/hooks/use-session-user';
import { sessionUserKey } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, image: null };

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

function Session({ children }: { children: ReactNode }) {
    return <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>{children}</ReaderSession>;
}

function Name({ place, user = ADA }: { place: string; user?: SessionUser }) {
    const { name, emailVerified } = useSessionUser(user);

    return <p aria-label={place}>{`${name}${emailVerified ? '' : ', not verified'}`}</p>;
}

function Rename() {
    const client = useQueryClient();

    return <button onClick={() => client.setQueryData<SessionUser>(sessionUserKey(ADA.id), { ...ADA, name: 'Ada King' })}>Rename</button>;
}

describe('useSessionUser', () => {
    test('starts from the server’s copy and never asks for it', () => {
        render(<Name place="header" />, { wrapper: Session });

        expect(screen.getByLabelText('header').textContent).toBe('Ada Lovelace');
        expect(api.requests).toHaveLength(0);
    });

    test('one save reaches every place that shows the reader, even one drawn later from the server’s old copy', () => {
        const { rerender } = render(<><Name place="header" /><Rename /></>, { wrapper: Session });

        fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
        rerender(<><Name place="header" /><Rename /><Name place="settings" /></>);

        expect(screen.getByLabelText('header').textContent).toBe('Ada King');
        expect(screen.getByLabelText('settings').textContent).toBe('Ada King');
        expect(api.requests).toHaveLength(0);
    });

    test('another account signed in from another tab is never shown under this one’s name', () => {
        render(<><Name place="old header" /><Name place="new page" user={{ ...ADA, id: 'user-2', name: 'Grace Hopper' }} /></>, { wrapper: Session });

        expect(screen.getByLabelText('old header').textContent).toBe('Ada Lovelace');
        expect(screen.getByLabelText('new page').textContent).toBe('Grace Hopper');
    });

    test('an email verified in another tab counts as soon as the server says so', () => {
        const unverified = { ...ADA, emailVerified: false };
        const { rerender } = render(<Name place="header" user={unverified} />, { wrapper: Session });

        expect(screen.getByLabelText('header').textContent).toBe('Ada Lovelace, not verified');
        rerender(<><Name place="header" user={unverified} /><Name place="account" /></>);

        expect(screen.getByLabelText('account').textContent).toBe('Ada Lovelace');
    });

    test('a saved name is kept while nothing on screen shows it (the shell hidden behind another page)', async () => {
        const client = new QueryClient({ defaultOptions: { queries: { gcTime: 1 } } });
        const page = (isShown: boolean) => <QueryClientProvider client={client}><Rename />{isShown && <Name place="header" />}</QueryClientProvider>;
        const { rerender } = render(page(true));

        fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
        rerender(page(false));
        await new Promise((resolve) => setTimeout(resolve, 30));
        rerender(page(true));

        expect(screen.getByLabelText('header').textContent).toBe('Ada King');
    });
});

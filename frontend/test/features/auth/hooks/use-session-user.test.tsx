// The signed-in reader, shared: the server's copy at first, then every place shows what one of them saved.

import { withDom } from '../../../helpers/dom';
import { useQueryClient } from '@tanstack/react-query';
import type { SessionUser } from '@frontpage/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { useSessionUser } from '../../../../src/features/auth/hooks/use-session-user';
import { SESSION_USER_KEY } from '../../../../src/lib/query/keys';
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

function Name({ place }: { place: string }) {
    return <p aria-label={place}>{useSessionUser(ADA).name}</p>;
}

function Rename() {
    const client = useQueryClient();

    return <button onClick={() => client.setQueryData<SessionUser>(SESSION_USER_KEY, { ...ADA, name: 'Ada King' })}>Rename</button>;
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
});

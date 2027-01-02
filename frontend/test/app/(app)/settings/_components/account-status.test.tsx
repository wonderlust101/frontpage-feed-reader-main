// The Account tile's live line.

import { withDom } from '../../../../helpers/dom';
import type { SessionUser } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { AccountStatus } from '../../../../../src/app/(app)/settings/_components/account-status';
import { createQueryClient } from '../../../../../src/lib/query/client';
import { sessionUserKey } from '../../../../../src/lib/query/keys';

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, image: null, updatedAt: '2026-12-01T00:00:00.000Z' };

const NOT_VERIFIED = { ...ADA, emailVerified: false };

withDom();

function renderStatus(user: SessionUser, client = createQueryClient()) {
    return render(<AccountStatus user={user} />, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}

test('a verified email is said plainly', () => {
    const { container } = renderStatus(ADA);

    expect(container.textContent).toBe('Email confirmed');
    expect(container.querySelector('.text-warning')).toBeNull();
});

test('an unverified one is said in the warning tone, with its icon', () => {
    renderStatus(NOT_VERIFIED);

    const line = screen.getByText('Email not confirmed');

    expect(line.classList.contains('text-warning')).toBe(true);
    expect(line.querySelector('svg') !== null).toBe(true);
});

// Next shows a page it kept from before the change.
test('an email changed, and so verified, in this tab counts over the page’s older copy', () => {
    const client = createQueryClient();

    client.setQueryData<SessionUser>(sessionUserKey(ADA.id), { ...ADA, email: 'new@example.com' });

    expect(renderStatus(NOT_VERIFIED, client).container.textContent).toBe('Email confirmed');
});

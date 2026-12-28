// Front Page's reminder to verify the email, once the email was changed, and so verified, elsewhere in the tab.

import { withDom } from '../../../helpers/dom';
import type { SessionUser } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { ReaderVerifyNotice } from '../../../../src/app/(app)/_components/reader-verify-notice';
import { createQueryClient } from '../../../../src/lib/query/client';
import { sessionUserKey } from '../../../../src/lib/query/keys';

const ADA: SessionUser = { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: false, image: null };

withDom();

const isShown = () => screen.queryByRole('region', { name: 'Email verification' }) !== null;

test('it is in the server’s HTML, and makes room for the next note once the reader is verified, though the page’s copy is older', async () => {
    const client = createQueryClient();
    const page = <QueryClientProvider client={client}><ReaderVerifyNotice user={ADA} next={<p>What Comes Next</p>} /></QueryClientProvider>;

    expect(renderToString(page)).toContain('Verify your email');
    render(page);
    expect(isShown()).toBe(true);
    expect(screen.queryByText('What Comes Next')).toBeNull();

    act(() => void client.setQueryData<SessionUser>(sessionUserKey(ADA.id), { ...ADA, email: 'new@example.com', emailVerified: true }));

    await waitFor(() => expect(isShown()).toBe(false));
    screen.getByText('What Comes Next');
});

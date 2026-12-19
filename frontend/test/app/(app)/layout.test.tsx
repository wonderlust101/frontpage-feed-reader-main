// Neither the reader's nor the guest's pages are for search engines (noindex, nofollow); the shell is the guest's
// without a session cookie and the reader's with one.

import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import '../../helpers/navigation';
import { request } from '../../helpers/request-headers';

mock.module('server-only', () => ({}));

const { default: AppLayout, metadata } = await import('../../../src/app/(app)/layout');
const { GuestShell } = await import('../../../src/app/(app)/_components/guest-shell');

afterEach(() => {
    request.cookie = '';
});

// The layout is a <Suspense> around the part that reads the cookie; that part answers the shell it picked.
async function shellFor() {
    const frame = AppLayout({ children: null } as never) as ReactElement<{ children: ReactElement<object, (props: object) => Promise<ReactElement>> }>;
    const visitor = frame.props.children;

    return visitor.type(visitor.props);
}

describe('app layout', () => {
    test('is noindex, nofollow', () => {
        expect(metadata.robots).toEqual({ index: false, follow: false });
    });

    test('draws the guest shell without a session cookie', async () => {
        expect((await shellFor()).type).toBe(GuestShell);
    });

    test('draws the reader shell with one', async () => {
        request.cookie = 'better-auth.session_token=abc';

        const shell = await shellFor();

        expect(shell.type === GuestShell).toBe(false);
        expect((shell.type as { name: string }).name).toBe('Reader');
    });
});

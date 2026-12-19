// A guest on a feed's address: not found until the guest feed pages are built.

import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement, ReactNode } from 'react';
import '../../../../helpers/navigation';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const { default: FeedPage } = await import('../../../../../src/app/(app)/f/[feedId]/page');

afterEach(() => {
    request.cookie = '';
});

describe('feed page, for a guest', () => {
    test('is not found', async () => {
        const frame = FeedPage({ params: Promise.resolve({ feedId: 'f1' }) } as never) as ReactElement<{ children: ReactElement<{ children: ReactElement }> }>;
        const inner = frame.props.children.props.children as ReactElement<object, (props: object) => Promise<ReactNode>>;

        await expect(inner.type(inner.props)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });
});

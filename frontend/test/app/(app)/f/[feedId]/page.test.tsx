// A feed's address: not found for a guest (until the guest feed pages are built); an ended session goes through
// /signed-out and back.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import '../../../../helpers/navigation';
import { renderPageBody } from '../../../../helpers/page-body';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: FeedPage } = await import('../../../../../src/app/(app)/f/[feedId]/page');

afterEach(() => {
    request.cookie = '';
});

function open(feedId: string) {
    return renderPageBody(FeedPage({ params: Promise.resolve({ feedId }) } as never) as never);
}

describe('feed page, for a guest', () => {
    test('is not found', async () => {
        await expect(open('f1')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    });
});

describe('feed page, for a reader', () => {
    let api: ApiStub;

    beforeEach(() => {
        api = stubApi();
        request.cookie = 'better-auth.session_token=abc';
    });

    afterEach(() => api.restore());

    test('with an ended session, redirects through /signed-out and back', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });
        api.answer('GET', /.*/, ...Array.from({ length: 6 }, () => ({ status: 401 })));

        const error = await open('f1').catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Ff%2Ff1');
    });
});

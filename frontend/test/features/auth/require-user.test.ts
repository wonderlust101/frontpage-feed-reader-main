// With no valid session, a reader page ends in /signed-out, which returns to the same address as a guest.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../helpers/api';
import '../../helpers/navigation';
import { request } from '../../helpers/request-headers';

mock.module('server-only', () => ({}));

// cacheLife() refuses to run outside a Cache Components build.
const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { requireUser } = await import('../../../src/features/auth/require-user');

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    request.cookie = 'session=abc';
});

afterEach(() => {
    api.restore();
    request.cookie = '';
});

describe('requireUser', () => {
    test('redirects to /signed-out with the address to come back to', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });

        const error = await requireUser('/category/design?x=1').catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Fcategory%2Fdesign%3Fx%3D1');
    });
});

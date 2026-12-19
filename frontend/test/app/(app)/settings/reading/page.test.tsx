// Settings › Reading checks the session on the server: an ended one goes through /signed-out and back here.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import '../../../../helpers/navigation';
import { request } from '../../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: ReadingPage } = await import('../../../../../src/app/(app)/settings/reading/page');

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    request.cookie = 'session=abc';
});

afterEach(() => {
    api.restore();
    request.cookie = '';
});

describe('reading page', () => {
    test('with an ended session, redirects through /signed-out', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });

        const page = ReadingPage() as ReactElement<{ children: ReactElement<{ children: ReactElement }>[] }>;
        const check = page.props.children[0]!.props.children as ReactElement<object, (props: object) => Promise<null>>;
        const error = await check.type(check.props).catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Fsettings%2Freading');
    });
});

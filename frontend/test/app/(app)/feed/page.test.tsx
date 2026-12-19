// The /feed address: a guest sees the placeholder; an ended session goes through /signed-out and back.

import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { withDom } from '../../../helpers/dom';
import '../../../helpers/link';
import '../../../helpers/navigation';
import { renderPageBody } from '../../../helpers/page-body';
import { request } from '../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: AllItemsPage } = await import('../../../../src/app/(app)/feed/page');

withDom();

afterEach(() => {
    request.cookie = '';
});

describe('feed page, for a guest', () => {
    test('shows the placeholder', async () => {
        const view = render(<>{await renderPageBody(AllItemsPage())}</>);

        expect(view.getByRole('heading', { level: 1 }).textContent).toBe('Guest page (placeholder)');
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

        const error = await renderPageBody(AllItemsPage()).catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Ffeed');
    });
});

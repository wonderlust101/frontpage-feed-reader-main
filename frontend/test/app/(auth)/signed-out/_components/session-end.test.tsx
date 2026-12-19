// SessionEnd: tells the browser step whether the request carried a session cookie (only the server can see it).

import { afterEach, describe, expect, test } from 'bun:test';
import { request } from '../../../../helpers/request-headers';

const { SessionEnd } = await import('../../../../../src/app/(auth)/signed-out/_components/session-end');

afterEach(() => {
    request.cookie = '';
});

describe('SessionEnd', () => {
    test('with a session cookie, the step ends the session', async () => {
        request.cookie = 'better-auth.session_token=abc';

        expect((await SessionEnd()).props.hasSessionCookie).toBeTrue();
    });

    test('without one, the step only loads next', async () => {
        expect((await SessionEnd()).props.hasSessionCookie).toBeFalse();
    });
});

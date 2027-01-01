// The last picture shows an account at work, so a mouse can click it to make one. Everyone else has the big buttons below.

import { request } from '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';
import { afterEach, describe, expect, test } from 'bun:test';
import { AccountPictureLink } from '../../../../src/app/(marketing)/_components/account-picture-link';

afterEach(() => {
    request.cookie = '';
});

describe('AccountPictureLink', () => {
    test('signed out, leads to an account, never by Tab or to a screen reader', async () => {
        const [link, ...others] = (await renderPage(<AccountPictureLink />)).querySelectorAll('a');

        expect(others).toHaveLength(0);
        expect([link?.textContent.replace('Opening…', ''), link?.getAttribute('href')]).toEqual(['Create Account', '/sign-up']);
        expect([link?.tabIndex, link?.getAttribute('aria-hidden')]).toEqual([-1, 'true']);
    });

    test('signed in, offers no account to someone who has one', async () => {
        request.cookie = 'better-auth.session_token=any; frontpage-page-key=any';

        const page = await renderPage(<AccountPictureLink />);

        expect([...page.querySelectorAll('a')].filter((link) => !link.closest('[inert]'))).toHaveLength(0);
    });
});

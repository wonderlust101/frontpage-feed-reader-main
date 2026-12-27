// The page's footer: the ways in once more, and who made it.

import { request } from '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';
import { afterEach, describe, expect, test } from 'bun:test';
import { LandingFooter } from '../../../../src/app/(marketing)/_components/landing-footer';
import { READER_HOME } from '../../../../src/lib/routes';

afterEach(() => {
    request.cookie = '';
});

const CREDITS = [
    ['Sergei Borja', 'https://sergei-borja.dev'],
    ['Source Code', 'https://github.com/wonderlust101/frontpage-feed-reader-main'],
];

describe('LandingFooter', () => {
    test('signed out, has the ways in, and says who made it and where the code is', async () => {
        expect(linksIn(await renderPage(<LandingFooter />))).toEqual([['', '#content'], ['Try It Now', READER_HOME], ['Sign In', '/sign-in'], ...CREDITS]);
    });

    test('signed in, has the reader’s own page instead', async () => {
        request.cookie = 'better-auth.session_token=any';

        expect(linksIn(await renderPage(<LandingFooter />))).toEqual([['', '#content'], ['Your Front Page', READER_HOME], ...CREDITS]);
    });
});

function linksIn(page: Element) {
    return [...page.querySelectorAll('a')].map((link) => [link.textContent.replace('Opening…', '').replace(/^Frontpage$/, ''), link.getAttribute('href')]);
}

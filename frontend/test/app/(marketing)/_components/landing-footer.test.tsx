// The page's footer: the way back in, who made it, and the privacy page.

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
    ['Privacy', '/privacy'],
];

describe('LandingFooter', () => {
    test('signed out, has the way back in, and says who made it, where the code is and what we keep', async () => {
        expect(linksIn(await renderPage(<LandingFooter />))).toEqual([['', '#content'], ['Sign In', '/sign-in'], ...CREDITS]);
    });

    test('signed in, has the reader’s own page instead', async () => {
        request.cookie = 'better-auth.session_token=any; frontpage-page-key=any';

        expect(linksIn(await renderPage(<LandingFooter />))).toEqual([['', '#content'], ['Your Front Page', READER_HOME], ...CREDITS]);
    });
});

function linksIn(page: Element) {
    return [...page.querySelectorAll('a')].map((link) => [link.textContent.replace('Opening…', '').replace(/^Frontpage$/, ''), link.getAttribute('href')]);
}

// The top of the landing: the name leads and links home, the promise is the page's one h1, and the ways in follow the session.

import { request } from '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';
import { afterEach, describe, expect, test } from 'bun:test';
import { Hero } from '../../../../src/app/(marketing)/_components/hero';
import { READER_HOME } from '../../../../src/lib/routes';

afterEach(() => {
    request.cookie = '';
});

describe('Hero', () => {
    test('has the promise as its one h1, under a name that links home', async () => {
        const page = await renderPage(<Hero />);
        const headings = [...page.querySelectorAll('h1')].map((heading) => heading.textContent);

        expect(headings).toEqual(['All the News You Asked For.']);
        expect(page.querySelector('.landing-name a')?.getAttribute('href')).toBe('/');
        expect(page.querySelector('.landing-name')?.textContent).toBe('Frontpage');
    });

    test('says what Frontpage is', async () => {
        const page = await renderPage(<Hero />);

        expect(page.textContent).toContain('a feed reader');
        expect(page.textContent).not.toContain('—');
    });

    test('signed out, offers a look around and an account', async () => {
        const page = await renderPage(<Hero />);

        expect(waysIn(page)).toEqual([
            ['Try It Now', READER_HOME],
            ['Create Account', '/sign-up'],
        ]);
    });

    test('signed in, offers the reader’s own page alone', async () => {
        request.cookie = 'better-auth.session_token=any; frontpage-page-key=any';

        const page = await renderPage(<Hero />);

        expect(waysIn(page)).toEqual([['Open Your Front Page', READER_HOME]]);
    });
});

// The links that can be reached, less the "Opening…" that waits hidden inside Try It Now.
function waysIn(page: Element) {
    const links = [...page.querySelectorAll('.landing-buttons a')].filter((link) => !link.closest('[inert]'));

    return links.map((link) => [link.textContent.replace('Opening…', ''), link.getAttribute('href')]);
}

// The page's header: Sign In at the top, and the bar that carries the name and the ways in once the big name is gone.

import { request } from '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';
import { afterEach, describe, expect, test } from 'bun:test';
import { LandingHeader } from '../../../../src/app/(marketing)/_components/landing-header';
import { READER_HOME } from '../../../../src/lib/routes';

afterEach(() => {
    request.cookie = '';
});

describe('LandingHeader', () => {
    test('signed out, the bar has the name, Sign In and Try It Now', async () => {
        const page = await renderPage(<LandingHeader />);

        expect(linksIn(page, '.landing-bar')).toEqual([['Sign In', '/sign-in']]);
        expect(linksIn(page, '.landing-sticky')).toEqual([
            ['Frontpage', '#content'],
            ['Sign In', '/sign-in'],
            ['Try It Now', READER_HOME],
        ]);
    });

    test('signed in, the bar has the name and the reader’s own page', async () => {
        request.cookie = 'better-auth.session_token=any; frontpage-page-key=any';

        const page = await renderPage(<LandingHeader />);

        expect(linksIn(page, '.landing-bar')).toEqual([['Your Front Page', READER_HOME]]);
        expect(linksIn(page, '.landing-sticky')).toEqual([
            ['Frontpage', '#content'],
            ['Your Front Page', READER_HOME],
        ]);
    });

    test('is one banner, with the bar waiting out of sight', async () => {
        const page = await renderPage(<LandingHeader />);

        expect(page.querySelectorAll('header')).toHaveLength(1);
        expect(page.querySelector<HTMLElement>('.landing-sticky')?.dataset.shown).toBeUndefined();
    });
});

function linksIn(page: Element, part: string) {
    const links = [...page.querySelectorAll(`${part} a`)].filter((link) => !link.closest('[inert]'));

    return links.map((link) => [link.textContent.replace('Opening…', ''), link.getAttribute('href')]);
}

// The end of the landing: two big buttons, each one link with its line inside, or one for a reader who is signed in.

import { request } from '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';
import { afterEach, describe, expect, test } from 'bun:test';
import { Closing } from '../../../../src/app/(marketing)/_components/closing';
import { READER_HOME } from '../../../../src/lib/routes';

afterEach(() => {
    request.cookie = '';
});

describe('Closing', () => {
    test('signed out, has a door for a look around and one for an account', async () => {
        const page = await renderPage(<Closing />);

        expect(doors(page)).toEqual([
            { name: 'Try It Now', href: READER_HOME, hasLine: true },
            { name: 'Create Account', href: '/sign-up', hasLine: true },
        ]);
    });

    test('signed in, has one door, to the reader’s own page', async () => {
        request.cookie = 'better-auth.session_token=any; frontpage-page-key=any';

        const page = await renderPage(<Closing />);

        expect(doors(page)).toEqual([{ name: 'Open Your Front Page', href: READER_HOME, hasLine: true }]);
    });

    test('has one heading, whoever is looking', async () => {
        const page = await renderPage(<Closing />);

        expect([...page.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual(['Enough About Us. Go Read Something.']);
    });
});

function doors(page: Element) {
    return [...page.querySelectorAll('.landing-door')]
        .filter((door) => !door.closest('[inert]'))
        .map((door) => ({
            name: door.querySelector('strong')?.textContent.replace('Opening…', ''),
            href: door.getAttribute('href'),
            hasLine: Boolean(door.querySelector('small')?.textContent),
        }));
}

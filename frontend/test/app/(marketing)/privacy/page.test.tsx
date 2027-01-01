// The privacy page: what it says about the app has to stay true, and it has to say how to delete an account.

import '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';
import { UNUSED_FEED_DAYS } from '@frontpage/shared';
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Privacy, { metadata } from '../../../../src/app/(marketing)/privacy/page';
import { READER_HOME } from '../../../../src/lib/routes';

// What the content security policy lets an article load straight from another site, and what people call it.
const EMBEDS: Record<string, string> = {
    'www.youtube-nocookie.com': 'YouTube',
    'player.vimeo.com': 'Vimeo',
    'codepen.io': 'CodePen',
    'codesandbox.io': 'CodeSandbox',
};

describe('the privacy page', () => {
    test('names every site an article may load something from', async () => {
        const config = readFileSync(join(import.meta.dir, '../../../../next.config.ts'), 'utf8');
        const hosts = [...config.match(/"frame-src [^"]*"/)![0].matchAll(/https:\/\/([\w.-]+)/g)].map((match) => match[1]!);
        const section = await partOf('Pictures, Videos and Links');

        expect(hosts.length).toBeGreaterThan(0);

        for (const host of hosts)
            expect(section, host).toContain(EMBEDS[host] ?? `a name for ${host}`);
    });

    test('says how to delete an account, and promises no reply', async () => {
        const page = await renderPage(<Privacy />);

        expect(page.querySelectorAll('a[href^="mailto:"]').length).toBe(0);
        expect(await partOf('Delete It All')).toContain('Settings, then Account');
    });

    test('says how long a feed outlives the account, and which emails need a confirmed address', async () => {
        expect(await partOf('The Feeds You Add')).toContain(`nobody else follows it, we delete it about ${UNUSED_FEED_DAYS} days later`);
        expect(await partOf('Emails From Us')).toContain('Those last two only go to an address you’ve confirmed.');
    });

    test('has one title, and a heading over every part', async () => {
        const page = await renderPage(<Privacy />);

        expect([...page.querySelectorAll('h1')].map((title) => title.textContent)).toEqual(['Privacy in Plain Words']);
        expect([...page.querySelectorAll('main section')].map((part) => part.querySelector('h2')?.textContent).filter(Boolean)).toEqual([
            'The Short Version',
            'Reading Without an Account',
            'When You Make an Account',
            'The Feeds You Add',
            'Pictures, Videos and Links',
            'Cookies',
            'Emails From Us',
            'Who Helps Us Run It',
            'Delete It All',
            'If This Page Changes',
        ]);
        expect(metadata.title).toBe('Privacy');
        expect(metadata.alternates?.canonical).toBe('/privacy');
    });

    // Signed in it is the landing's own (landing-header.test.tsx).
    test('its bar leads home, and to the same ways in as the landing’s', async () => {
        const links = [...(await renderPage(<Privacy />)).querySelectorAll('header a')].filter((link) => !link.closest('[inert]'));

        expect(links.map((link) => [link.textContent.replace('Opening…', ''), link.getAttribute('href')])).toEqual([
            ['Frontpage', '/'],
            ['Sign In', '/sign-in'],
            ['Try It Now', READER_HOME],
        ]);
    });
});

async function partOf(title: string) {
    const parts = [...(await renderPage(<Privacy />)).querySelectorAll('main section')];

    return parts.find((part) => part.querySelector('h2')?.textContent === title)?.textContent ?? '';
}

// The sitemap lists the four public pages, as absolute addresses on the site.

import { afterEach, describe, expect, test } from 'bun:test';
import sitemap from '../../src/app/sitemap';

const savedSite = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
    process.env.NEXT_PUBLIC_SITE_URL = savedSite ?? '';
});

describe('sitemap', () => {
    test('lists the home, guest, sign-up and sign-in pages on the site', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://frontpage.test';

        expect(sitemap().map((entry) => entry.url)).toEqual([
            'https://frontpage.test/',
            'https://frontpage.test/guest',
            'https://frontpage.test/sign-up',
            'https://frontpage.test/sign-in',
        ]);
    });
});

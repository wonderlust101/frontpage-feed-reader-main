// robots.txt: production lets search engines read the public pages only; any other deployment keeps them all out.

import { afterEach, describe, expect, test } from 'bun:test';
import robots from '../../src/app/robots';

const saved = { vercel: process.env.VERCEL_ENV, site: process.env.NEXT_PUBLIC_SITE_URL };

afterEach(() => {
    process.env.VERCEL_ENV = saved.vercel ?? '';
    process.env.NEXT_PUBLIC_SITE_URL = saved.site ?? '';
});

describe('robots', () => {
    test('in production, allows the public pages, keeps out /settings and /account, and points at the sitemap', () => {
        process.env.VERCEL_ENV = 'production';
        process.env.NEXT_PUBLIC_SITE_URL = 'https://frontpage.test';

        expect(robots()).toEqual({
            rules: { userAgent: '*', allow: '/', disallow: ['/settings', '/account'] },
            sitemap: 'https://frontpage.test/sitemap.xml',
        });
    });

    test('on a preview deployment, keeps everything out', () => {
        process.env.VERCEL_ENV = 'preview';

        expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
    });

    test('outside Vercel (a local build), keeps everything out', () => {
        process.env.VERCEL_ENV = '';

        expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
    });
});

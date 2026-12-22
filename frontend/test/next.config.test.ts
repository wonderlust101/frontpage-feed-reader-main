// bun test runs with NODE_ENV=test, so the config reads the production Content Security Policy.

import { describe, expect, test } from 'bun:test';
import nextConfig, { securityHeaders, vercelDeployment } from '../next.config';

// Returns the CSP directives sent for every path, keyed by name, e.g. { 'script-src': "'self' 'unsafe-inline'" }.
async function readPolicy(): Promise<Record<string, string>> {
    const rules = (await nextConfig.headers?.()) ?? [];
    const policy = rules.find((rule) => rule.source === '/:path*')?.headers.find((header) => header.key === 'Content-Security-Policy');

    if (!policy)
        throw new Error('No Content-Security-Policy header on /:path*');

    return Object.fromEntries(
        policy.value.split('; ').map((directive) => {
            const [name = '', ...sources] = directive.split(' ');

            return [name, sources.join(' ')];
        }),
    );
}

describe('Content Security Policy', () => {
    test('is sent on every path', async () => {
        expect(await readPolicy()).toHaveProperty('default-src', "'self'");
    });

    test('is left out on the dev server, keeping the other headers', () => {
        const keys = securityHeaders(true).map((header) => header.key);

        expect(keys).not.toContain('Content-Security-Policy');
        expect(keys).toContain('X-Frame-Options');
    });

    test('never allows eval', async () => {
        expect((await readPolicy())['script-src']).toBe("'self' 'unsafe-inline'");
    });

    test('lets the browser call only this site and the API origin, with no wildcard', async () => {
        const [self, api, ...others] = (await readPolicy())['connect-src']?.split(' ') ?? [];

        expect(self).toBe("'self'");
        expect(api).toMatch(/^https?:\/\/[^/*]+$/);
        expect(others).toEqual([]);
    });

    test('img-src allows the API origin and nothing else outside', async () => {
        const policy = await readPolicy();
        const [, api = ''] = policy['connect-src']?.split(' ') ?? [];

        expect(policy['img-src']?.split(' ')).toEqual(["'self'", 'blob:', 'data:', api]);
    });

    test('allows frames from exactly the four embed hosts', async () => {
        expect((await readPolicy())['frame-src']).toBe("'self' https://www.youtube-nocookie.com https://player.vimeo.com https://codepen.io https://codesandbox.io");
    });

    test('media-src stays self', async () => {
        expect((await readPolicy())['media-src']).toBeUndefined();
        expect((await readPolicy())['default-src']).toBe("'self'");
    });

    test.each([
        ['form-action', "'self'"],
        ['base-uri', "'self'"],
        ['object-src', "'none'"],
        ['frame-ancestors', "'none'"],
    ])('limits %s to %s', async (directive, sources) => {
        expect((await readPolicy())[directive]).toBe(sources);
    });
});

describe('Referrer-Policy', () => {
    // Next applies every matching rule in order, and the last value of a key wins.
    async function policyFor(path: string): Promise<string | undefined> {
        const rules = (await nextConfig.headers?.()) ?? [];

        return rules
            .filter((rule) => rule.source === '/:path*' || rule.source === path)
            .flatMap((rule) => rule.headers)
            .findLast((header) => header.key === 'Referrer-Policy')?.value;
    }

    test('other sites get only the origin', async () => {
        expect(await policyFor('/sign-in')).toBe('strict-origin-when-cross-origin');
    });

    // Its metadata streams into <body>, so the page's own no-referrer meta comes too late for the first requests.
    test('the reset page sends no Referer from the first byte, so its token never leaves in one', async () => {
        expect(await policyFor('/reset-password')).toBe('no-referrer');
    });
});

describe('vercelDeployment', () => {
    test('builds off Vercel (local, Docker, CI) are local', () => {
        expect(vercelDeployment(undefined)).toBe('local');
        expect(vercelDeployment('development')).toBe('local');
    });

    test('production is production, and previews (the staging branch included) use staging', () => {
        expect(vercelDeployment('production')).toBe('production');
        expect(vercelDeployment('preview')).toBe('staging');
    });

    test('refuses a value it does not know rather than guessing', () => {
        expect(() => vercelDeployment('something-new')).toThrow('Unknown VERCEL_ENV');
    });
});

describe('the guest cache profile', () => {
    // useFreshOnReturn reads a list again when its data is over 5 minutes old: a guest's first page must never be.
    test('never serves an entry older than the 5 minutes a list counts as fresh', () => {
        const guest = nextConfig.cacheLife?.guest;

        expect(guest).toEqual({ stale: 60, revalidate: 60, expire: 180 });
        expect(((guest?.expire ?? Infinity) + (guest?.stale ?? Infinity)) * 1000).toBeLessThan(5 * 60_000);
    });
});

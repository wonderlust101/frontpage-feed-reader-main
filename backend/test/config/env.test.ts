// parseEnv: defaults, the values it refuses, production's required settings; deploymentDefaults: which committed
// deployment (packages/shared deployments.ts) a Railway environment gets.

import { describe, expect, test } from 'bun:test';
import { DEPLOYMENTS } from '@frontpage/shared';
import { deploymentDefaults, parseEnv } from '../../src/config/env';

// What production needs, as Railway would set it, plus Railway's own variables, which parseEnv ignores.
const PRODUCTION = {
    NODE_ENV: 'production',
    RAILWAY_ENVIRONMENT_NAME: 'production',
    RAILWAY_PROJECT_ID: 'b1f3c0de-0000-4000-8000-000000000000',
    RAILWAY_PUBLIC_DOMAIN: 'api.readfrontpage.com',
    PORT: '8080',
    DATABASE_URL: 'postgres://user:secret@ep-example.neon.tech/frontpage',
    AUTH_SECRET: 'a-long-enough-secret-for-production-0123456789',
    RESEND_API_KEY: 're_example',
    EMAIL_FROM: 'Frontpage <hello@readfrontpage.com>',
};

// The message parseEnv throws for `source`, or undefined when it parses.
function problemsWith(source: Record<string, string | undefined>): string | undefined {
    try {
        parseEnv(source);
    } catch (err) {
        return (err as Error).message;
    }

    return undefined;
}

describe('parseEnv defaults', () => {
    test('an empty environment gets the local development settings', () => {
        expect(parseEnv({})).toMatchObject({
            NODE_ENV: 'development',
            PORT: 4000,
            WEB_ORIGINS: ['http://localhost:3000'],
            AUTH_URL: 'http://localhost:4000',
            FEED_FETCH_TIMEOUT_MS: 10_000,
            FEED_USER_AGENT: 'Frontpage/0.1 (RSS reader)',
            FEED_MIN_REFETCH_MINUTES: 15,
            FEED_ALLOW_LOOPBACK: false,
            FEED_REFRESH_ENABLED: false,
            FEED_REFRESH_TICK_MINUTES: 15,
            FEED_HOST_MAX_CONCURRENT: 2,
            FEED_HOST_MIN_INTERVAL_MS: 1000,
        });
    });

    test('an empty or blank value counts as unset, and values are trimmed', () => {
        expect(parseEnv({ PORT: '', AUTH_SECRET: '   ', WEB_ORIGIN: ' https://a.example , https://b.example ' })).toMatchObject({
            PORT: 4000,
            AUTH_SECRET: undefined,
            WEB_ORIGINS: ['https://a.example', 'https://b.example'],
        });
    });

    test('LOG_LEVEL defaults to info and ignores case and spaces', () => {
        expect(parseEnv({}).LOG_LEVEL).toBe('info');
        expect(parseEnv({ LOG_LEVEL: ' WARN ' }).LOG_LEVEL).toBe('warn');
        expect(parseEnv({ LOG_LEVEL: 'silent' }).LOG_LEVEL).toBe('silent');
    });

    test('LOG_LEVEL refuses an unknown level', () => {
        expect(problemsWith({ LOG_LEVEL: 'loud' })).toContain('LOG_LEVEL');
    });

    test('on Railway the background refresh is on by default; anywhere else it is off', () => {
        expect(parseEnv(PRODUCTION).FEED_REFRESH_ENABLED).toBe(true);
        expect(parseEnv({ ...PRODUCTION, FEED_REFRESH_ENABLED: 'false' }).FEED_REFRESH_ENABLED).toBe(false);
        expect(parseEnv({ FEED_REFRESH_ENABLED: 'true' }).FEED_REFRESH_ENABLED).toBe(true);
    });

    test('staging gets its own URLs and cookie prefix', () => {
        expect(parseEnv({ ...PRODUCTION, RAILWAY_ENVIRONMENT_NAME: 'staging' })).toMatchObject({
            WEB_ORIGINS: ['https://staging.readfrontpage.com'],
            AUTH_URL: 'https://api.staging.readfrontpage.com',
            AUTH_COOKIE_DOMAIN: 'staging.readfrontpage.com',
            AUTH_COOKIE_PREFIX: 'frontpage-staging',
        });
    });
});

describe('GUEST_SERVER_KEY', () => {
    test('is optional, and kept when it is long enough', () => {
        expect(parseEnv({}).GUEST_SERVER_KEY).toBeUndefined();
        expect(parseEnv({ GUEST_SERVER_KEY: 'k'.repeat(32) }).GUEST_SERVER_KEY).toBe('k'.repeat(32));
    });
});

describe('parseEnv refuses', () => {
    test.each([
        ['PORT', 'abc'],
        ['PORT', '1.5'],
        ['FEED_FETCH_TIMEOUT_MS', '-1'],
        ['FEED_FETCH_TIMEOUT_MS', '0'],
        ['FEED_REFRESH_TICK_MINUTES', '0'],
        ['FEED_HOST_MAX_CONCURRENT', '0'],
        ['FEED_MIN_REFETCH_MINUTES', '0'],
        ['FEED_ALLOW_LOOPBACK', 'yes'],
        ['FEED_REFRESH_ENABLED', '1'],
        ['NODE_ENV', 'staging'],
        ['AUTH_URL', 'https://api.example.com/api/auth'],
        ['AUTH_URL', 'ftp://api.example.com'],
        ['GUEST_SERVER_KEY', 'too-short'],
    ])('%s=%s, naming the variable', (name, value) => {
        expect(problemsWith({ [name]: value })).toStartWith(`Invalid environment:\n- ${name}: `);
    });

    test('lists every bad value at once', () => {
        expect(problemsWith({ PORT: 'abc', FEED_ALLOW_LOOPBACK: 'yes' })).toBe('Invalid environment:\n- PORT: must be a whole number\n- FEED_ALLOW_LOOPBACK: must be true or false');
    });
});

describe('parseEnv in production', () => {
    test('a production environment from Railway parses, ignoring the variables it doesn\'t know', () => {
        expect(parseEnv(PRODUCTION)).toMatchObject({
            NODE_ENV: 'production',
            PORT: 8080,
            WEB_ORIGINS: ['https://www.readfrontpage.com'],
            AUTH_URL: 'https://api.readfrontpage.com',
            AUTH_COOKIE_DOMAIN: 'readfrontpage.com',
            FEED_REFRESH_ENABLED: true,
        });
    });

    test('lists every missing auth setting at once', () => {
        const problems = problemsWith({ NODE_ENV: 'production', RAILWAY_ENVIRONMENT_NAME: 'pr-42' });

        expect(problems).toContain('AUTH_URL is required in production');
        expect(problems).toContain('WEB_ORIGIN is required in production');
        expect(problems).toContain('AUTH_SECRET is required in production');
        expect(problems).toContain('AUTH_COOKIE_DOMAIN is required in production');
    });

    test.each([
        ['AUTH_URL', 'AUTH_URL is required in production'],
        ['AUTH_SECRET', 'AUTH_SECRET is required in production'],
        ['AUTH_COOKIE_DOMAIN', 'AUTH_COOKIE_DOMAIN is required in production'],
    ])('refuses to start without %s', (name, message) => {
        expect(problemsWith({ ...PRODUCTION, RAILWAY_ENVIRONMENT_NAME: 'pr-42', AUTH_URL: 'https://api.example.com', WEB_ORIGIN: 'https://www.example.com', AUTH_COOKIE_DOMAIN: 'example.com', [name]: '' })).toContain(message);
    });

    test('a slash after the site\'s address is dropped: browsers send it without, and every call would be refused', () => {
        expect(parseEnv({ WEB_ORIGIN: 'https://www.example.com/, http://localhost:3000/' }).WEB_ORIGINS).toEqual(['https://www.example.com', 'http://localhost:3000']);
        // Browsers send it in small letters.
        expect(parseEnv({ WEB_ORIGIN: 'https://WWW.Example.com' }).WEB_ORIGINS).toEqual(['https://www.example.com']);
    });

    test.each(['www.example.com', 'https://www.example.com/app', 'https://www.example.com?x=1', 'ftp://example.com', '*'])('refuses %s as a site\'s address', (origin) => {
        expect(problemsWith({ WEB_ORIGIN: `https://fine.example,${origin}` })).toContain('WEB_ORIGIN');
    });

    test('refuses a refresh more than a day apart: a timer past 24.8 days would fire at once, over and over', () => {
        expect(problemsWith({ FEED_REFRESH_TICK_MINUTES: '40000' })).toContain('FEED_REFRESH_TICK_MINUTES');
        expect(parseEnv({ FEED_REFRESH_TICK_MINUTES: '1440' }).FEED_REFRESH_TICK_MINUTES).toBe(1440);
    });

    test('refuses to start without an allowed site (WEB_ORIGIN)', () => {
        expect(problemsWith({ ...PRODUCTION, RAILWAY_ENVIRONMENT_NAME: 'pr-42', AUTH_URL: 'https://api.example.com', AUTH_COOKIE_DOMAIN: 'example.com' })).toContain('WEB_ORIGIN is required');
    });

    test.each(['RESEND_API_KEY', 'EMAIL_FROM'])('refuses to start without %s: nobody would get a code or a reset link', (name) => {
        expect(problemsWith({ ...PRODUCTION, [name]: '' })).toContain(`${name} is required in production`);
    });

    test('refuses an AUTH_SECRET shorter than 32 characters', () => {
        expect(problemsWith({ ...PRODUCTION, AUTH_SECRET: 'too-short' })).toContain('AUTH_SECRET is required in production and must be at least 32 characters');
    });

    test('refuses FEED_ALLOW_LOOPBACK=true, the SSRF guard\'s test-only opening', () => {
        expect(problemsWith({ ...PRODUCTION, FEED_ALLOW_LOOPBACK: 'true' })).toContain('FEED_ALLOW_LOOPBACK must not be true in production');
    });

    test('the same gaps are fine on somebody\'s own computer', () => {
        expect(problemsWith({ FEED_ALLOW_LOOPBACK: 'true' })).toBeUndefined();
    });

    test.each([undefined, 'development', 'test'])('on Railway NODE_ENV=%p is refused, and the other gaps are listed with it', (nodeEnv) => {
        const problems = problemsWith({ NODE_ENV: nodeEnv, RAILWAY_ENVIRONMENT_NAME: 'staging' });

        expect(problems).toContain('NODE_ENV must be production on Railway');
        expect(problems).toContain('AUTH_SECRET is required in production');
        expect(problemsWith({ ...PRODUCTION, NODE_ENV: nodeEnv })).toContain('NODE_ENV must be production on Railway');
    });
});

describe('deploymentDefaults', () => {
    test('uses the local URLs off Railway', () => {
        expect(deploymentDefaults(undefined)).toBe(DEPLOYMENTS.local);
        expect(deploymentDefaults('')).toBe(DEPLOYMENTS.local);
    });

    test('maps the production and staging Railway environments to their rows', () => {
        expect(deploymentDefaults('production')?.apiUrl).toBe('https://api.readfrontpage.com');
        expect(deploymentDefaults('staging')?.siteUrl).toBe('https://staging.readfrontpage.com');
        expect(deploymentDefaults('staging')?.cookiePrefix).toBe('frontpage-staging');
    });

    test('gives an unknown Railway environment no defaults, so production checks stop it', () => {
        expect(deploymentDefaults('pr-42')).toBeUndefined();
        expect(deploymentDefaults('local')).toBeUndefined();
    });
});

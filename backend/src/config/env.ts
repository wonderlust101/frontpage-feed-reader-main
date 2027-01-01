import { DEPLOYMENTS, type Deployment } from '@frontpage/shared';
import { z } from 'zod';
import { DEFAULT_TIMEOUT_MS, DEFAULT_USER_AGENT } from '../lib/feed/fetch';
import { LOG_LEVELS, type LogLevel } from '../lib/logger';

// ============================================================================
// Types
// ============================================================================

/** The server's settings, read from environment variables (each documented in backend/.env.example). */
export interface Env {
    NODE_ENV: 'development' | 'test' | 'production';
    PORT: number;
    WEB_ORIGINS: string[];
    DATABASE_URL: string | undefined;
    AUTH_SECRET: string | undefined;
    AUTH_URL: string | undefined;
    AUTH_COOKIE_DOMAIN: string | undefined;
    AUTH_COOKIE_PREFIX: string | undefined;
    RESEND_API_KEY: string | undefined;
    EMAIL_FROM: string | undefined;
    MAILPIT_URL: string | undefined;
    FEED_FETCH_TIMEOUT_MS: number;
    FEED_USER_AGENT: string;
    FEED_MIN_REFETCH_MINUTES: number;
    FEED_ALLOW_LOOPBACK: boolean;
    FEED_REFRESH_ENABLED: boolean;
    FEED_REFRESH_TICK_MINUTES: number;
    FEED_HOST_MAX_CONCURRENT: number;
    FEED_HOST_MIN_INTERVAL_MS: number;
    GUEST_SERVER_KEY: string | undefined;
    LOG_LEVEL: LogLevel;
}

// ============================================================================
// Constants
// ============================================================================

const MIN_SECRET_LENGTH = 32;

const RAILWAY_HINT = '(set it, or add this Railway environment to packages/shared/src/deployments.ts)';

// ============================================================================
// Schema
// ============================================================================

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: wholeNumber(0, 4000),
    WEB_ORIGIN: z.string().transform(readOrigins).optional(),
    RAILWAY_ENVIRONMENT_NAME: z.string().optional(),
    DATABASE_URL: z.string().optional(),
    AUTH_SECRET: z.string().optional(),
    // Better Auth treats a path as where its routes live, so every /api/auth/* request would 404.
    AUTH_URL: z
        .url({ protocol: /^https?$/, error: 'must be an http(s) URL' })
        .refine((url) => new URL(url).pathname === '/', 'must be the API\'s address with no path, e.g. https://api.example.com')
        .optional(),
    AUTH_COOKIE_DOMAIN: z.string().optional(),
    AUTH_COOKIE_PREFIX: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    MAILPIT_URL: z.string().optional(),
    FEED_FETCH_TIMEOUT_MS: wholeNumber(1, DEFAULT_TIMEOUT_MS),
    FEED_USER_AGENT: z.string().default(DEFAULT_USER_AGENT),
    FEED_MIN_REFETCH_MINUTES: wholeNumber(1, 15),
    FEED_ALLOW_LOOPBACK: trueOrFalse().default(false),
    FEED_REFRESH_ENABLED: trueOrFalse().optional(),
    // A day at most: past 24.8 days a timer overflows and fires at once.
    FEED_REFRESH_TICK_MINUTES: wholeNumber(1, 15, 24 * 60),
    FEED_HOST_MAX_CONCURRENT: wholeNumber(1, 2),
    FEED_HOST_MIN_INTERVAL_MS: wholeNumber(0, 1000),
    GUEST_SERVER_KEY: z.string().min(MIN_SECRET_LENGTH, `must be at least ${MIN_SECRET_LENGTH} characters`).optional(),
    // Lowercased, so `INFO` typed into Railway doesn't stop a deploy.
    LOG_LEVEL: z.string().toLowerCase().pipe(z.enum(LOG_LEVELS, { error: `must be one of ${LOG_LEVELS.join(', ')}` })).default('info'),
});

// ============================================================================
// Public API
// ============================================================================

/**
 * Reads and checks the server's settings. Values are trimmed and an empty value counts as unset; variables it doesn't
 * know (Railway sets many) are ignored.
 *
 * @remarks Deployment URLs (`WEB_ORIGINS`, `AUTH_URL`, the cookie domain and prefix) default from
 * {@link deploymentDefaults}, and the background refresh is on by default only on Railway. In production the auth settings
 * are required and `FEED_ALLOW_LOOPBACK` is refused; on Railway any other `NODE_ENV` is refused too.
 * @param source - The environment variables, e.g. `process.env`.
 * @returns The typed settings, with defaults filled in.
 * @throws {Error} "Invalid environment:" followed by one line per problem, all of them at once.
 * @example
 * parseEnv({ PORT: '8080' }).PORT // → 8080
 * parseEnv({ PORT: 'abc' }) // throws "Invalid environment:\n- PORT: must be a whole number"
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
    const result = envSchema.safeParse(withoutBlanks(source));

    if (!result.success)
        throw invalidEnvironmentError(result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));

    const raw = result.data;
    const deployment = deploymentDefaults(raw.RAILWAY_ENVIRONMENT_NAME);
    const env: Env = {
        NODE_ENV: raw.NODE_ENV,
        PORT: raw.PORT,
        WEB_ORIGINS: raw.WEB_ORIGIN ?? (deployment ? [deployment.siteUrl] : []),
        DATABASE_URL: raw.DATABASE_URL,
        AUTH_SECRET: raw.AUTH_SECRET,
        AUTH_URL: raw.AUTH_URL ?? deployment?.apiUrl,
        AUTH_COOKIE_DOMAIN: raw.AUTH_COOKIE_DOMAIN ?? deployment?.cookieDomain,
        AUTH_COOKIE_PREFIX: raw.AUTH_COOKIE_PREFIX ?? deployment?.cookiePrefix,
        RESEND_API_KEY: raw.RESEND_API_KEY,
        EMAIL_FROM: raw.EMAIL_FROM,
        MAILPIT_URL: raw.MAILPIT_URL,
        FEED_FETCH_TIMEOUT_MS: raw.FEED_FETCH_TIMEOUT_MS,
        FEED_USER_AGENT: raw.FEED_USER_AGENT,
        FEED_MIN_REFETCH_MINUTES: raw.FEED_MIN_REFETCH_MINUTES,
        FEED_ALLOW_LOOPBACK: raw.FEED_ALLOW_LOOPBACK,
        // On by default on Railway only: `bun dev` on the host loads backend/.env, which points at Neon.
        FEED_REFRESH_ENABLED: raw.FEED_REFRESH_ENABLED ?? Boolean(raw.RAILWAY_ENVIRONMENT_NAME),
        FEED_REFRESH_TICK_MINUTES: raw.FEED_REFRESH_TICK_MINUTES,
        FEED_HOST_MAX_CONCURRENT: raw.FEED_HOST_MAX_CONCURRENT,
        FEED_HOST_MIN_INTERVAL_MS: raw.FEED_HOST_MIN_INTERVAL_MS,
        GUEST_SERVER_KEY: raw.GUEST_SERVER_KEY,
        LOG_LEVEL: raw.LOG_LEVEL,
    };
    // Railway runs nothing but public servers, so a forgotten NODE_ENV must not switch these checks off.
    const problems = env.NODE_ENV === 'production' || raw.RAILWAY_ENVIRONMENT_NAME ? productionProblems(env) : [];

    if (problems.length > 0)
        throw invalidEnvironmentError(problems);

    return env;
}

/**
 * The committed URLs (packages/shared deployments.ts) for a Railway environment.
 *
 * @param name - Railway's `RAILWAY_ENVIRONMENT_NAME`; unset means the server runs locally.
 * @returns The local URLs off Railway, production's or staging's on those environments, and `undefined` for any other
 * Railway environment (e.g. a PR environment), so production's checks stop it.
 */
export function deploymentDefaults(name: string | undefined): Deployment | undefined {
    if (!name)
        return DEPLOYMENTS.local;

    return name === 'production' || name === 'staging' ? DEPLOYMENTS[name] : undefined;
}

/** The server's settings, checked once when this file is first imported. Tests may change a field to act as production. */
export const env: Env = parseEnv(process.env);

// ============================================================================
// Schema Helpers
// ============================================================================

/**
 * A setting that must be a whole number.
 *
 * @param min - The smallest value allowed.
 * @param fallback - The value when the variable is unset.
 * @param max - The largest value allowed.
 * @returns A schema that turns digits into a number and refuses anything else ("1.5", "-1", "abc").
 */
function wholeNumber(min: number, fallback: number, max = Number.MAX_SAFE_INTEGER) {
    return z.string().regex(/^\d+$/, 'must be a whole number').transform(Number).pipe(z.int().min(min).max(max)).default(fallback);
}

/**
 * The sites that may call the API, from a comma-separated list, in small letters and without a slash at the end: browsers
 * send a site's address that way, and it is compared letter for letter.
 *
 * @param list - The list as written.
 * @param ctx - Where a wrong address is reported.
 * @returns The addresses.
 */
function readOrigins(list: string, ctx: z.RefinementCtx): string[] {
    const addresses = list
        .split(',')
        .map((address) => address.trim().replace(/\/$/, '').toLowerCase())
        .filter(Boolean);
    const wrong = addresses.filter((address) => !/^https?:$/.test(URL.parse(address)?.protocol ?? '') || URL.parse(address)?.origin !== address);

    if (wrong.length > 0)
        ctx.addIssue({ code: 'custom', message: `must be sites' addresses with no path, e.g. https://www.example.com (not ${wrong.join(', ')})` });

    return addresses;
}

/**
 * A setting that is exactly `true` or `false`.
 *
 * @returns A schema that turns "true" / "false" into a boolean and refuses anything else ("yes", "1").
 */
function trueOrFalse() {
    return z.stringbool({ truthy: ['true'], falsy: ['false'], error: 'must be true or false' });
}

/**
 * The environment with every value trimmed and empty values removed, so `PORT=` counts as unset.
 *
 * @param source - The raw environment variables.
 * @returns A copy without blank values.
 */
function withoutBlanks(source: Record<string, string | undefined>): Record<string, string> {
    return Object.fromEntries(Object.entries(source).flatMap(([name, value]) => (value?.trim() ? [[name, value.trim()]] : [])));
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * What production must have, beyond what every environment checks: a missing one would leave it quietly broken or unsafe.
 *
 * @param env - The parsed settings.
 * @returns One message per problem; empty when production is configured.
 */
function productionProblems(env: Env): string[] {
    const problems: string[] = [];

    // Anything else prints emails with their codes to the log and shortens the rate limits.
    if (env.NODE_ENV !== 'production')
        problems.push('NODE_ENV must be production on Railway');

    // Without a fixed base URL, Better Auth builds reset links from the request's Host header, which a client controls.
    if (!env.AUTH_URL)
        problems.push(`AUTH_URL is required in production: password-reset links are built from it ${RAILWAY_HINT}`);

    // The browser's CORS check and Better Auth's origin check would refuse every sign-in.
    if (env.WEB_ORIGINS.length === 0)
        problems.push(`WEB_ORIGIN is required in production: the site that may call the API ${RAILWAY_HINT}`);

    // The secret signs session cookies: a missing or short one would let someone forge a sign-in.
    if ((env.AUTH_SECRET?.length ?? 0) < MIN_SECRET_LENGTH)
        problems.push(`AUTH_SECRET is required in production and must be at least ${MIN_SECRET_LENGTH} characters`);

    // Without it the cookie belongs to the API's host only, and the site's pages would never see anyone signed in.
    if (!env.AUTH_COOKIE_DOMAIN)
        problems.push(`AUTH_COOKIE_DOMAIN is required in production: the site and the API share the session cookie through it ${RAILWAY_HINT}`);

    // Without them every email fails, unseen by the reader: no code, no reset link.
    for (const name of ['RESEND_API_KEY', 'EMAIL_FROM'] as const) {
        if (!env[name])
            problems.push(`${name} is required in production: codes and reset links are sent by email`);
    }

    // It lets the server fetch 127.0.0.1 and ::1, which the SSRF guard otherwise refuses.
    if (env.FEED_ALLOW_LOOPBACK)
        problems.push('FEED_ALLOW_LOOPBACK must not be true in production: it lets feed fetches reach this server\'s own loopback address');

    return problems;
}

/**
 * The error that stops start-up.
 *
 * @param problems - One line per problem.
 * @returns An Error whose message lists every problem.
 */
function invalidEnvironmentError(problems: string[]): Error {
    return new Error(`Invalid environment:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
}

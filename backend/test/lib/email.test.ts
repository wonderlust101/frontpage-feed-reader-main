// sendEmail through Resend (its API stubbed with a fake fetch, no network), its no-API-key paths (Mailpit, log, skip) and
// escapeHtml. Mailpit is a local stub server that records what it receives.

import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { escapeHtml, sendEmail } from '../../src/lib/email';
import { createLogger } from '../../src/lib/logger';

// sendEmail logs through the logger it's given; tests spy on this one.
const quietLogger = createLogger({ level: 'silent', isPretty: false });

const EMAIL = { to: 'a@example.com', subject: 'Hello', text: 'Hi there', html: '<p>Hi there</p>' };

let mailpit: ReturnType<typeof Bun.serve>;
let mailpitStatus = 200;
const mailpitRequests: { path: string; body: unknown }[] = [];

beforeAll(() => {
    mailpit = Bun.serve({
        port: 0,
        async fetch(req) {
            mailpitRequests.push({ path: new URL(req.url).pathname, body: await req.json() });

            return Response.json({ ID: 'stub' }, { status: mailpitStatus });
        },
    });
});

// Runs even when an assertion fails, so a spy or a refusing Mailpit never leaks into the next test.
afterEach(() => {
    mock.restore();
    mailpitStatus = 200;
});

afterAll(async () => {
    await mailpit.stop(true);
});

describe('sendEmail through Resend (API key and EMAIL_FROM set)', () => {
    const RESEND = { apiKey: 're_test_key', from: 'Frontpage <hi@example.com>', production: true, logger: quietLogger };

    test('posts the email to Resend with the API key, a timeout, and answers "sent"', async () => {
        const send = spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ id: 'email_1' }));

        expect(await sendEmail(EMAIL, RESEND)).toBe('sent');

        const [url, init] = send.mock.calls[0]!;

        expect(String(url)).toBe('https://api.resend.com/emails');
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('authorization')).toBe('Bearer re_test_key');
        expect(JSON.parse(String(init?.body))).toEqual({ from: RESEND.from, to: 'a@example.com', subject: 'Hello', text: 'Hi there', html: '<p>Hi there</p>' });
        expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    test('throws with Resend\'s status and answer when it refuses the email', async () => {
        spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"message":"invalid from"}', { status: 422 }));

        await expect(sendEmail(EMAIL, RESEND)).rejects.toThrow('Resend answered 422: {"message":"invalid from"}');
    });

    test.each([
        ['too many at once', () => Promise.resolve(new Response('{"name":"rate_limit_exceeded"}', { status: 429 }))],
        ['a failure of its own', () => Promise.resolve(new Response('', { status: 503 }))],
        ['no answer', () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))],
    ])('after %s it tries once more, in a way that can never send the email twice', async (_why, failOnce) => {
        const pause = spyOn(Bun, 'sleep').mockResolvedValue();
        const send = spyOn(globalThis, 'fetch').mockImplementationOnce(failOnce as unknown as typeof fetch).mockResolvedValueOnce(Response.json({ id: 'email_3' }));

        expect(await sendEmail(EMAIL, RESEND)).toBe('sent');

        const keys = send.mock.calls.map(([, init]) => new Headers(init?.headers).get('idempotency-key'));

        expect(keys).toEqual([expect.stringMatching(/.{20}/), keys[0]!]);
        expect(pause).toHaveBeenCalledTimes(1);
    });

    test('two emails never share that key, and a second failure is the end of it', async () => {
        spyOn(Bun, 'sleep').mockResolvedValue();

        const send = spyOn(globalThis, 'fetch').mockImplementation((async () => new Response('down', { status: 503 })) as unknown as typeof fetch);

        await expect(sendEmail(EMAIL, RESEND)).rejects.toThrow('Resend answered 503: down');
        await expect(sendEmail(EMAIL, RESEND)).rejects.toThrow('Resend answered 503: down');

        const keys = send.mock.calls.map(([, init]) => new Headers(init?.headers).get('idempotency-key'));

        expect(keys).toHaveLength(4);
        expect(new Set(keys).size).toBe(2);
    });

    test('a refusal is not asked again', async () => {
        const send = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"message":"invalid from"}', { status: 422 }));

        await expect(sendEmail(EMAIL, RESEND)).rejects.toThrow('Resend answered 422');
        expect(send).toHaveBeenCalledTimes(1);
    });

    test('is used in development too when a key is set, never Mailpit', async () => {
        const send = spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ id: 'email_2' }));

        expect(await sendEmail(EMAIL, { ...RESEND, production: false, mailpitUrl: 'http://127.0.0.1:1' })).toBe('sent');
        expect(String(send.mock.calls[0]?.[0])).toBe('https://api.resend.com/emails');
    });
});

describe('sendEmail to Mailpit (no API key, MAILPIT_URL set)', () => {
    test('posts the email to the send API outside production', async () => {
        const result = await sendEmail(EMAIL, { apiKey: undefined, from: 'Frontpage <hi@example.com>', production: false, mailpitUrl: mailpit.url.href, logger: quietLogger });

        expect(result).toBe('captured');
        expect(mailpitRequests.at(-1)).toEqual({
            path: '/api/v1/send',
            body: { From: { Email: 'hi@example.com' }, To: [{ Email: 'a@example.com' }], Subject: 'Hello', Text: 'Hi there', HTML: '<p>Hi there</p>' },
        });
    });

    test('uses a local sender address when EMAIL_FROM is unset', async () => {
        await sendEmail(EMAIL, { apiKey: undefined, from: undefined, production: false, mailpitUrl: mailpit.url.href, logger: quietLogger });
        expect(mailpitRequests.at(-1)?.body).toMatchObject({ From: { Email: 'frontpage@localhost' } });
    });

    test('is never used in production', async () => {
        const before = mailpitRequests.length;

        expect(await sendEmail(EMAIL, { apiKey: undefined, from: 'x@example.com', production: true, mailpitUrl: mailpit.url.href, logger: quietLogger })).toBe('skipped');
        expect(mailpitRequests.length).toBe(before);
    });

    test('throws when Mailpit refuses the email', async () => {
        mailpitStatus = 400;

        const sending = sendEmail(EMAIL, { apiKey: undefined, from: undefined, production: false, mailpitUrl: mailpit.url.href, logger: quietLogger });

        await expect(sending).rejects.toThrow('Mailpit answered 400');
    });
});

describe('sendEmail without an API key', () => {
    test('logs the email outside production', async () => {
        const log = spyOn(quietLogger, 'info');

        expect(await sendEmail(EMAIL, { apiKey: undefined, from: 'x@example.com', production: false, logger: quietLogger })).toBe('logged');
        expect(JSON.stringify(log.mock.calls[0])).toContain('Hi there');
    });

    test('skips with a warning in production', async () => {
        const warn = spyOn(quietLogger, 'warn');

        expect(await sendEmail(EMAIL, { apiKey: undefined, from: 'x@example.com', production: true, logger: quietLogger })).toBe('skipped');
        expect(warn).toHaveBeenCalledWith({ subject: EMAIL.subject }, 'Email not sent: RESEND_API_KEY or EMAIL_FROM missing');
    });
});

describe('escapeHtml', () => {
    test('escapes the characters that matter in HTML', () => {
        expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;');
    });
});

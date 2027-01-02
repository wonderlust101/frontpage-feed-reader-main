import { afterAll, beforeAll, describe, expect, jest, test } from 'bun:test';
import { createServer, type AddressInfo } from 'node:net';
import { HttpError } from '../../../src/errors';
import { fetchFeed, parseFeedUrl, type FetchFeedOptions } from '../../../src/lib/feed/fetch';
import { ETAG, LAST_MODIFIED, startFeedServer } from '../../helpers/feed-server';
import { httpErrorFrom, httpErrorThrownBy } from '../../helpers/errors';

let upstream: ReturnType<typeof startFeedServer>;
const fetchOptions: FetchFeedOptions = { allowLoopback: true, timeoutMs: 2_000 };

beforeAll(() => {
    upstream = startFeedServer();
});

afterAll(async () => {
    await upstream.stop();
});

// Asserts the promise rejects with an HttpError of this `code` (and `retryable`, if given) and returns the error for further checks.
async function expectError(promise: Promise<unknown>, code: HttpError['code'], retryable?: boolean) {
    const err = await httpErrorFrom(promise);

    expect(err.code).toBe(code);

    if (retryable !== undefined)
        expect(err.retryable).toBe(retryable);

    return err;
}

describe('fetchFeed', () => {
    test('returns the body, content type and final URL', async () => {
        const res = await fetchFeed(`${upstream.url}/feed.xml`, fetchOptions);

        expect(res.notModified).toBe(false);

        if (res.notModified)
            return;

        expect(new TextDecoder().decode(res.bytes)).toContain('<rss');
        expect(res.contentType).toContain('application/rss+xml');
        expect(res.finalUrl).toBe(`${upstream.url}/feed.xml`);
        expect(res.redirect).toBeNull();
    });

    test('sends a User-Agent and a feed-friendly Accept header', async () => {
        await fetchFeed(`${upstream.url}/feed.xml`, { ...fetchOptions, userAgent: 'TestAgent/1.0' });

        const headers = upstream.lastHeaders['/feed.xml']!;

        expect(headers.get('user-agent')).toBe('TestAgent/1.0');
        expect(headers.get('accept')).toContain('application/rss+xml');
    });

    test('follows a chain of permanent redirects and reports it as permanent', async () => {
        const res = await fetchFeed(`${upstream.url}/moved-permanently`, fetchOptions);

        expect(res.finalUrl).toBe(`${upstream.url}/feed.xml`);
        expect(res.redirect).toEqual({
            permanent: true,
            from: `${upstream.url}/moved-permanently`,
            to: `${upstream.url}/feed.xml`,
        });
    });

    test('a temporary hop makes the whole redirect temporary', async () => {
        const res = await fetchFeed(`${upstream.url}/moved-temporarily`, fetchOptions);

        expect(res.finalUrl).toBe(`${upstream.url}/feed.xml`);
        expect(res.redirect?.permanent).toBe(false);
    });

    test('gives up on redirect loops', async () => {
        await expectError(fetchFeed(`${upstream.url}/loop`, fetchOptions), 'network', false);
    });

    test('refuses redirects to URLs with credentials', async () => {
        await expectError(fetchFeed(`${upstream.url}/redirect-with-credentials`, fetchOptions), 'blocked_url', false);
    });

    test('refuses a redirect to a URL longer than 2048 characters, which the feeds.url index could not store', async () => {
        await expectError(fetchFeed(`${upstream.url}/redirect-too-long`, fetchOptions), 'blocked_url', false);
    });

    test('a redirect without a Location header is a network error', async () => {
        const err = await expectError(fetchFeed(`${upstream.url}/redirect-without-location`, fetchOptions), 'network');

        expect(err.message).toBe('Redirect (301) without a Location header');
    });

    test('refuses redirects to non-http protocols', async () => {
        await expectError(fetchFeed(`${upstream.url}/redirect-to-file`, fetchOptions), 'blocked_url');
    });

    test('sends If-None-Match / If-Modified-Since and reports 304s', async () => {
        const first = await fetchFeed(`${upstream.url}/cached.xml`, fetchOptions);

        expect(first.validators).toEqual({ etag: ETAG, lastModified: LAST_MODIFIED });

        const second = await fetchFeed(`${upstream.url}/cached.xml`, { ...fetchOptions, ...first.validators });

        expect(second.notModified).toBe(true);

        const headers = upstream.lastHeaders['/cached.xml']!;

        expect(headers.get('if-none-match')).toBe(ETAG);
        expect(headers.get('if-modified-since')).toBe(LAST_MODIFIED);
    });

    test('times out slow responses', async () => {
        const started = Date.now();

        await expectError(fetchFeed(`${upstream.url}/slow`, { ...fetchOptions, timeoutMs: 200 }), 'timeout', true);
        expect(Date.now() - started).toBeLessThan(900);
    });

    test('the timeout also covers a slow body', async () => {
        await expectError(fetchFeed(`${upstream.url}/slow-body`, { ...fetchOptions, timeoutMs: 200 }), 'timeout', true);
    });

    test("a caller's abort stops the download and rejects with its reason, not a timeout", async () => {
        const cancel = new AbortController();
        const started = Date.now();
        const fetching = fetchFeed(`${upstream.url}/slow`, { ...fetchOptions, signal: cancel.signal });

        setTimeout(() => cancel.abort(new Error('cancelled')), 50);

        await expect(fetching).rejects.toThrow('cancelled');
        expect(Date.now() - started).toBeLessThan(900);
    });

    test.each([
        ['/missing', 'http_4xx', 404, false],
        ['/gone', 'http_4xx', 410, false],
        ['/rate-limited', 'http_4xx', 429, true],
        ['/error', 'http_5xx', 500, true],
    ] as const)('maps %s to %s', async (path, code, status, retryable) => {
        const err = await expectError(fetchFeed(`${upstream.url}${path}`, fetchOptions), code, retryable);

        expect(err.upstreamStatus).toBe(status);
    });

    test.each(['/gzip', '/deflate', '/brotli'])('decompresses %s responses', async (path) => {
        const res = await fetchFeed(`${upstream.url}${path}`, fetchOptions);

        if (res.notModified)
            throw new Error('unexpected 304');

        expect(new TextDecoder().decode(res.bytes)).toStartWith('<?xml');
        expect(upstream.lastHeaders[path]?.get('accept-encoding')).toContain('gzip');
    });

    test('caps the decompressed size (zip bombs)', async () => {
        await expectError(fetchFeed(`${upstream.url}/zip-bomb`, fetchOptions), 'too_large');
    });

    test('caps the body size', async () => {
        await expectError(fetchFeed(`${upstream.url}/huge`, { ...fetchOptions, maxBytes: 1_024 }), 'too_large');
    });

    test('readAtMost returns the first bytes of a bigger body instead of failing', async () => {
        const res = await fetchFeed(`${upstream.url}/huge`, { ...fetchOptions, readAtMost: 1_000 });

        expect(res.notModified ? null : res.bytes.byteLength).toBe(1_000);
    });

    test('readAtMost also stops a zip bomb at that many decompressed bytes', async () => {
        const res = await fetchFeed(`${upstream.url}/zip-bomb`, { ...fetchOptions, readAtMost: 4_096 });

        expect(res.notModified ? null : res.bytes.byteLength).toBe(4_096);
    });

    test('reports unreachable hosts as network errors', async () => {
        await expectError(fetchFeed('http://127.0.0.1:1/feed.xml', fetchOptions), 'network', true);
    });
});

const PRIVATE_ADDRESSES = [
    ['loopback', '127.0.0.1'],
    ['private 10.x', '10.1.2.3'],
    ['private 172.16.x', '172.16.0.1'],
    ['private 192.168.x', '192.168.1.1'],
    ['cloud metadata', '169.254.169.254'],
    ['carrier-grade NAT', '100.64.0.1'],
    ['unspecified', '0.0.0.0'],
    ['multicast', '224.0.0.1'],
    ['documentation range 1', '192.0.2.1'],
    ['documentation range 2', '198.51.100.1'],
    ['IPv6 loopback', '[::1]'],
    ['IPv6 private', '[fd00::1]'],
    ['IPv6 link-local', '[fe80::1]'],
    ['IPv4-mapped loopback', '[::ffff:127.0.0.1]'],
    ['IPv4-mapped private', '[::ffff:10.0.0.1]'],
    ['IPv6 documentation range', '[2001:db8::1]'],
    ['NAT64 form of 127.0.0.1', '[64:ff9b::7f00:1]'],
] as const;

describe('SSRF protection', () => {
    test('blocks localhost and private addresses by default', async () => {
        await expectError(fetchFeed(`${upstream.url}/feed.xml`), 'blocked_url', false);
        await expectError(fetchFeed('http://localhost/feed.xml'), 'blocked_url');
        await expectError(fetchFeed('http://[::1]/feed.xml'), 'blocked_url');
        await expectError(fetchFeed('http://169.254.169.254/latest/meta-data'), 'blocked_url');
    });

    // Each scheme has a connection agent of its own.
    test.each(PRIVATE_ADDRESSES.flatMap(([label, host]) => ['http', 'https'].map((scheme) => [label, scheme, host] as const)))('blocks %s (%s://%s)', async (_label, scheme, host) => {
        await expectError(fetchFeed(`${scheme}://${host}/feed.xml`, { timeoutMs: 2_000 }), 'blocked_url', false);
    });

    test('checks every redirect hop, not just the first URL', async () => {
        await expectError(fetchFeed(`${upstream.url}/redirect-to-private`, fetchOptions), 'blocked_url', false);
    });

    test('allowLoopback only opens loopback, not other private ranges', async () => {
        await expectError(fetchFeed('http://10.1.2.3/feed.xml', fetchOptions), 'blocked_url');
        await expectError(fetchFeed('http://169.254.169.254/latest/meta-data', fetchOptions), 'blocked_url');
    });
});

// A server that sends exactly these bytes and keeps the connection open.
async function rawServer(answer: string) {
    const server = createServer((socket) => {
        socket.on('error', () => {});
        socket.once('data', () => socket.write(answer));
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/feed`, close: () => server.close() };
}

// Sent as they are, in UTF-8, or in the Latin-1 of an older server. Browsers go to the same addresses.
test.each([
    ['UTF-8', 'utf8', '/café/日本', '/caf%c3%a9/%e6%97%a5%e6%9c%ac'],
    ['Latin-1', 'latin1', '/café', '/caf%e9'],
] as const)('a redirect with letters that aren’t encoded (%s) goes where it says', async (_, encoding, location, address) => {
    const asked: string[] = [];
    const server = createServer((socket) => {
        socket.on('error', () => {});
        socket.once('data', (data) => {
            asked.push(data.toString('latin1').split(' ')[1]!);
            socket.end(Buffer.from(asked.length === 1 ? `HTTP/1.1 302 Found\r\nLocation: ${location}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n` : 'HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok', encoding));
        });
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    await fetchFeed(`http://127.0.0.1:${(server.address() as AddressInfo).port}/old`, fetchOptions);
    server.close();

    expect(asked).toEqual(['/old', address]);
});

describe('connections to other servers', () => {
    // Answers every request with "ok" and keeps its connections open. One that is used again can be closed instead, before the
    // answer or in the middle of it.
    async function keepAliveServer(hangsUp?: 'before' | 'midway') {
        const state = { connections: 0, open: 0, requests: 0 };
        const server = createServer((socket) => {
            let requests = 0;

            state.connections += 1;
            state.open += 1;
            socket.on('error', () => {});
            socket.on('close', () => {
                state.open -= 1;
            });
            socket.on('data', () => {
                requests += 1;
                state.requests += 1;

                if (!hangsUp || requests === 1)
                    socket.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: keep-alive\r\n\r\nok');
                else if (hangsUp === 'midway')
                    socket.end('HTTP/1.1 200 OK\r\nContent-Length: 200\r\n\r\nok');
                else
                    socket.destroy();
            });
        });

        await new Promise<void>((resolve) => {
            server.listen(0, '127.0.0.1', resolve);
        });

        return { state, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, close: () => server.close() };
    }

    test('one is used again, and closed once nobody has needed it for a few seconds', async () => {
        const { state, url, close } = await keepAliveServer();

        jest.useFakeTimers();

        try {
            await fetchFeed(url, fetchOptions);
            jest.advanceTimersByTime(3_000);
            await fetchFeed(url, fetchOptions);
            // The seconds count from its last use, not its first.
            jest.advanceTimersByTime(3_000);
            await fetchFeed(url, fetchOptions);
            expect(state).toEqual({ connections: 1, open: 1, requests: 3 });

            jest.advanceTimersByTime(5_000);
            jest.useRealTimers();

            for (let tries = 0; tries < 200 && state.open > 0; tries++)
                await Bun.sleep(5);

            expect(state.open).toBe(0);
        } finally {
            jest.useRealTimers();
            close();
        }
    });

    test('a request that finds its connection just closed is sent again over a new one', async () => {
        const { state, url, close } = await keepAliveServer('before');

        try {
            for (let i = 0; i < 3; i++) {
                const { bytes } = (await fetchFeed(url, fetchOptions)) as { bytes: Uint8Array };

                expect(new TextDecoder().decode(bytes)).toBe('ok');
            }

            expect(state.connections).toBe(3);
        } finally {
            close();
        }
    });

    test('once the answer has begun, a closed connection is an error, and nothing is sent again', async () => {
        const { state, url, close } = await keepAliveServer('midway');

        try {
            await fetchFeed(url, fetchOptions);
            await expectError(fetchFeed(url, fetchOptions), 'network');
            expect(state).toMatchObject({ connections: 1, requests: 2 });
        } finally {
            close();
        }
    });
});

describe('an answer that switches protocols', () => {
    test('ends the download at once, as a network error', async () => {
        const server = await rawServer('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n');

        try {
            const unanswered = Bun.sleep(3_000).then(() => 'still waiting');

            expect(await Promise.race([expectError(fetchFeed(server.url, fetchOptions), 'network', true), unanswered])).not.toBe('still waiting');
        } finally {
            server.close();
        }
    });
});

describe('a body sent in countless tiny pieces', () => {
    test.each([
        ['a whole body', {}],
        ['only the start', { readAtMost: 5_000_000 }],
    ])('is refused while its bytes are still few, reading %s', async (_what, options) => {
        const server = await rawServer(`HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n${'1\r\na\r\n'.repeat(150_000)}`);

        try {
            await expectError(fetchFeed(server.url, { ...fetchOptions, ...options }), 'too_large', false);
        } finally {
            server.close();
        }
    });
});

describe('parseFeedUrl', () => {
    test('adds https:// to bare hosts and drops fragments', () => {
        expect(parseFeedUrl('example.com/feed#top').href).toBe('https://example.com/feed');
    });

    test.each([[''], ['   '], [undefined], ['ftp://example.com/feed'], ['http://user:pw@example.com/'], ['http://']])('rejects %p', (input) => {
        expect(() => parseFeedUrl(input)).toThrow(HttpError);
    });

    test('takes a URL of up to 2048 characters, which the feeds.url unique index can store, and rejects a longer one', () => {
        const base = 'https://example.com/';

        expect(parseFeedUrl(`${base}${'a'.repeat(2048 - base.length)}`).href).toHaveLength(2048);
        expect(httpErrorThrownBy(() => parseFeedUrl(`${base}${'a'.repeat(2049 - base.length)}`))).toMatchObject({ status: 400, code: 'invalid_url' });
    });
});

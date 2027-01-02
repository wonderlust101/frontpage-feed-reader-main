import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { pipeline, type Duplex, type Readable, type Transform } from 'node:stream';
import zlib from 'node:zlib';
import { RequestFilteringHttpAgent, RequestFilteringHttpsAgent } from 'request-filtering-agent';
import type { FeedCacheValidators, FeedRedirect } from '@frontpage/shared';
import { HttpError, BadGatewayError, BadRequestError, GatewayTimeoutError, UnprocessableEntityError, isRetryableStatus } from '../../errors';
import { WEB_PROTOCOLS } from './urls';
import { hasCode } from '../error-code';

export interface FetchFeedOptions extends Partial<FeedCacheValidators> {
    timeoutMs?: number;
    userAgent?: string;
    maxRedirects?: number;
    maxBytes?: number;
    /** Read only this many bytes (once decompressed) and return them, instead of failing past `maxBytes`: a page's head. */
    readAtMost?: number;
    allowLoopback?: boolean;
    /** Stops the download (e.g. a reader cancelled); it then rejects with the signal's reason, not a `timeout`. */
    signal?: AbortSignal;
}

interface FetchedFrom {
    finalUrl: string;
    redirect: FeedRedirect | null;
    validators: FeedCacheValidators;
}

export type FetchFeedResult =
    | (FetchedFrom & { notModified: true })
    | (FetchedFrom & {
        notModified: false;
        bytes: Uint8Array;
        contentType: string | null;
        /** False when the server said nothing of the length: a download that was cut off then looks complete. */
        isEndKnown: boolean;
    });

interface Agents {
    http: http.Agent;
    https: https.Agent;
}

/** What every request of one fetch shares: headers, SSRF-safe agents, and one timeout that covers all hops and the body. */
interface RequestContext {
    headers: Record<string, string>;
    agents: Agents;
    signal: AbortSignal;
    timeoutMs: number;
}

interface Arrival {
    res: IncomingMessage;
    url: URL;
    redirect: FeedRedirect | null;
}

export const DEFAULT_TIMEOUT_MS = 10_000;

export const DEFAULT_USER_AGENT = 'Frontpage/0.1 (RSS reader)';

export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

const DEFAULT_MAX_REDIRECTS = 5;

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const ACCEPT = 'application/rss+xml, application/atom+xml, application/rdf+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5';

const ACCEPT_ENCODING = 'gzip, deflate, br';

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const PERMANENT_REDIRECT_STATUSES = new Set([301, 308]);

const DECOMPRESSORS: Record<string, () => Transform> = {
    gzip: zlib.createGunzip,
    'x-gzip': zlib.createGunzip,
    deflate: zlib.createInflate,
    br: zlib.createBrotliDecompress,
};

const LOOPBACK = ['127.0.0.1', '::1'];

// A connection is kept for the next download: opening one takes longer than a small picture. Under the 5 seconds after which
// many servers close it.
const IDLE_CONNECTION_MS = 4_000;

// Each piece of a body is an object of its own in memory: 10 MB sent byte by byte took over 1 GB. A real 10 MB file comes in
// under 10,000.
const MAX_PIECES = 100_000;

// feeds.url has a unique index, and a btree row can't hold much past 2.7 KB (a longer URL fails the insert: a 500).
const MAX_FEED_URL_LENGTH = 2048;

let publicAgents: Agents | undefined;
let loopbackAgents: Agents | undefined;

/**
 * Turns a feed URL as a reader typed it into a URL, adding `https://` when there's no scheme and dropping any `#fragment`.
 *
 * @param input - The URL as typed.
 * @returns The URL to fetch.
 * @throws {BadRequestError} `invalid_url` (400) when it's empty, invalid, not http(s), has a user or password, or is
 * longer than 2048 characters.
 * @example
 * parseFeedUrl('blog.example/feed').href // → 'https://blog.example/feed'
 */
export function parseFeedUrl(input: string | undefined | null): URL {
    const raw = input?.trim();

    if (!raw)
        throw new BadRequestError('invalid_url', 'A feed URL is required');

    let url: URL;

    try {
        url = new URL(HAS_SCHEME.test(raw) ? raw : `https://${raw}`);
    } catch {
        throw new BadRequestError('invalid_url', `Not a valid URL: ${raw}`);
    }

    if (!WEB_PROTOCOLS.has(url.protocol))
        throw new BadRequestError('invalid_url', 'Only http and https URLs are supported');

    if (url.username || url.password)
        throw new BadRequestError('invalid_url', 'URLs with credentials are not allowed');

    url.hash = '';

    if (url.href.length > MAX_FEED_URL_LENGTH)
        throw new BadRequestError('invalid_url', `Feed URLs can be at most ${MAX_FEED_URL_LENGTH} characters`);

    return url;
}

/**
 * Downloads one feed safely: one timeout for every hop and the body, redirects followed by hand (to report permanent
 * moves), validators sent so an unchanged feed is a 304, the body decompressed and capped.
 *
 * @remarks request-filtering-agent checks the IP of every connection it opens, each redirect hop included, so DNS
 * rebinding can't reach a private address.
 * @param input - The feed URL; a string is checked with {@link parseFeedUrl} first.
 * @param options - The validators from the last fetch, plus limits (timeout, user agent, redirects, size, loopback for
 * tests), and a signal to stop it.
 * @returns `notModified: true` for a 304, else the body's bytes and Content-Type; both with the final URL, the
 * redirect to report (null when none) and the response's validators.
 * @throws {HttpError} A feed error for every failure: `invalid_url` / `blocked_url` (400), `too_large` (422),
 * `http_4xx` / `http_5xx` / `network` (502) or `timeout` (504).
 */
export async function fetchFeed(input: string | URL, options: FetchFeedOptions = {}): Promise<FetchFeedResult> {
    const {
        timeoutMs = DEFAULT_TIMEOUT_MS,
        userAgent = DEFAULT_USER_AGENT,
        maxRedirects = DEFAULT_MAX_REDIRECTS,
        maxBytes = DEFAULT_MAX_BYTES,
        allowLoopback = false,
    } = options;
    const context: RequestContext = {
        headers: requestHeaders(userAgent, options),
        agents: agentsFor(allowLoopback),
        signal: options.signal ? AbortSignal.any([AbortSignal.timeout(timeoutMs), options.signal]) : AbortSignal.timeout(timeoutMs),
        timeoutMs,
    };
    const startUrl = typeof input === 'string' ? parseFeedUrl(input) : input;

    try {
        const { res, url, redirect } = await followRedirects(startUrl, context, maxRedirects);
        const status = res.statusCode ?? 0;
        const fetchedFrom: FetchedFrom = {
            finalUrl: url.href,
            redirect,
            validators: { etag: readHeader(res, 'etag'), lastModified: readHeader(res, 'last-modified') },
        };

        if (status === 304) {
            res.destroy();

            return { ...fetchedFrom, notModified: true };
        }

        if (status < 200 || status >= 300) {
            res.destroy();
            throw new BadGatewayError(status >= 500 ? 'http_5xx' : 'http_4xx', `The feed server responded with ${status}`, {
                upstreamStatus: status,
                retryable: isRetryableStatus(status),
            });
        }

        const bytes = options.readAtMost ? await readStart(res, options.readAtMost) : await readBody(res, maxBytes);

        const isEndKnown = readHeader(res, 'content-length') !== null || readHeader(res, 'transfer-encoding') !== null;

        return { ...fetchedFrom, notModified: false, bytes, contentType: readHeader(res, 'content-type'), isEndKnown };
    } catch (err) {
        options.signal?.throwIfAborted();
        // Connection errors were already mapped per hop in requestHop(); this catches body, decompression and timeout errors.
        throw toFetchError(err, startUrl, context);
    }
}

/**
 * The headers sent on every request of a fetch.
 *
 * @param userAgent - Who we are.
 * @param validators - The last ETag / Last-Modified, so an unchanged feed answers 304.
 * @returns User-Agent, Accept and Accept-Encoding, plus If-None-Match / If-Modified-Since when known.
 */
function requestHeaders(userAgent: string, validators: Partial<FeedCacheValidators>): Record<string, string> {
    const headers: Record<string, string> = {
        'User-Agent': userAgent,
        Accept: ACCEPT,
        'Accept-Encoding': ACCEPT_ENCODING,
    };

    if (validators.etag)
        headers['If-None-Match'] = validators.etag;

    if (validators.lastModified)
        headers['If-Modified-Since'] = validators.lastModified;

    return headers;
}

/**
 * The process's shared HTTP agents, created on first use.
 *
 * @param allowLoopback - Also allow 127.0.0.1 and ::1 (tests only).
 * @returns Agents that refuse private and reserved addresses.
 */
function agentsFor(allowLoopback: boolean): Agents {
    if (allowLoopback) {
        loopbackAgents ??= createAgents(LOOPBACK);

        return loopbackAgents;
    }

    publicAgents ??= createAgents([]);

    return publicAgents;
}

/**
 * Creates HTTP and HTTPS agents that refuse private or reserved IP addresses, and keep a connection for IDLE_CONNECTION_MS.
 *
 * @param allowIPAddressList - Exact addresses to allow anyway.
 * @returns The two agents.
 */
function createAgents(allowIPAddressList: string[]): Agents {
    return {
        http: closeIdle(new RequestFilteringHttpAgent({ keepAlive: true, allowIPAddressList })),
        https: closeIdle(new RequestFilteringHttpsAgent({ keepAlive: true, allowIPAddressList })),
    };
}

/**
 * Makes an agent close a connection that nobody has used for IDLE_CONNECTION_MS: it would stay open for as long as the other
 * server likes. Not the agent's own `timeout`, which also ends a request that waits for a slow answer.
 *
 * @param agent - The agent.
 * @returns The same agent.
 */
function closeIdle<Agent extends http.Agent>(agent: Agent): Agent {
    const keep = agent.keepSocketAlive.bind(agent);
    const reuse = agent.reuseSocket.bind(agent);
    const timers = new WeakMap<Duplex, NodeJS.Timeout>();

    agent.keepSocketAlive = (socket) => {
        timers.set(socket, setTimeout(() => socket.destroy(), IDLE_CONNECTION_MS).unref());

        return keep(socket);
    };
    agent.reuseSocket = (socket, request) => {
        clearTimeout(timers.get(socket));
        reuse(socket, request);
    };

    return agent;
}

/**
 * Requests the URL and follows redirects until a response that isn't one.
 *
 * @param startUrl - The URL asked for.
 * @param context - What every request of this fetch shares.
 * @param maxRedirects - How many redirects to follow at most.
 * @returns The final response, its URL, and the redirect to report: permanent only if every hop was 301 or 308.
 * @throws {BadGatewayError} `network` (502) after too many redirects or one without a Location.
 * @throws {BadRequestError} `blocked_url` (400) when a redirect points somewhere {@link nextRedirectUrl} refuses.
 */
async function followRedirects(startUrl: URL, context: RequestContext, maxRedirects: number): Promise<Arrival> {
    let url = startUrl;
    let allPermanent = true;

    for (let hops = 0; ; hops++) {
        const res = await requestHop(url, context);
        const status = res.statusCode ?? 0;

        if (!REDIRECT_STATUSES.has(status)) {
            const redirect = hops > 0 ? { permanent: allPermanent, from: startUrl.href, to: url.href } : null;

            return { res, url, redirect };
        }

        res.destroy();

        if (hops === maxRedirects)
            throw new BadGatewayError('network', 'Too many redirects', { retryable: false });

        url = nextRedirectUrl(res, url);
        allPermanent &&= PERMANENT_REDIRECT_STATUSES.has(status);
    }
}

/**
 * Sends one GET of the redirect chain.
 *
 * @remarks A `101 Switching Protocols` answer raises neither `response` nor `error`, and then even the request's own
 * signal doesn't end it. So that answer is an error of its own, and the signal is listened to here as well: whatever a
 * server sends, nobody waits past the timeout. A connection kept from an earlier request may have been closed just as this one
 * went out: then it goes out again, and fails only over a new one.
 * @param url - The URL of this hop.
 * @param context - What every request of this fetch shares.
 * @returns The response, once its headers arrive.
 */
function requestHop(url: URL, context: RequestContext): Promise<IncomingMessage> {
    const [client, agent] = url.protocol === 'https:' ? [https, context.agents.https] : [http, context.agents.http];

    return new Promise<IncomingMessage>((resolve, reject) => {
        const fail = (err: unknown) => reject(toFetchError(err, url, context));

        context.signal.addEventListener('abort', () => fail(context.signal.reason), { once: true });

        const request = client.get(url, { headers: context.headers, agent, signal: context.signal }, resolve);

        request
            // Once the answer has begun, its own stream has the error, not the request.
            .on('error', (err) => {
                if (request.reusedSocket && !context.signal.aborted)
                    resolve(requestHop(url, context));
                else
                    fail(err);
            })
            .on('upgrade', (_res, socket) => {
                socket.destroy();
                fail(new BadGatewayError('network', 'The feed server switched to another protocol'));
            });
    });
}

/**
 * Reads one response header as a single string (Node gives repeated headers as an array).
 *
 * @param res - The response.
 * @param name - The header's name, in lowercase.
 * @returns Its first value, or null when it's missing.
 */
function readHeader(res: IncomingMessage, name: string): string | null {
    const value = res.headers[name];

    return (Array.isArray(value) ? value[0] : value) ?? null;
}

/**
 * Where a redirect points, checked like the first URL.
 *
 * @param res - The redirect response.
 * @param currentUrl - The URL that answered it, for a relative Location.
 * @returns The next URL, without its `#fragment`.
 * @throws {BadGatewayError} `network` (502) when there's no Location.
 * @throws {BadRequestError} `blocked_url` (400) when it isn't http(s), has a user or password, or is longer than 2048
 * characters.
 */
function nextRedirectUrl(res: IncomingMessage, currentUrl: URL): URL {
    const location = readHeader(res, 'location');

    if (!location)
        throw new BadGatewayError('network', `Redirect (${res.statusCode}) without a Location header`);

    // Letters sent as they are come as one character per byte, which Node makes of a header. Browsers ask for those bytes.
    const next = new URL(location.replace(/[\x80-\xFF]/g, (byte) => `%${byte.charCodeAt(0).toString(16)}`), currentUrl);

    if (!WEB_PROTOCOLS.has(next.protocol))
        throw new BadRequestError('blocked_url', 'Redirected to an unsupported protocol');

    if (next.username || next.password)
        throw new BadRequestError('blocked_url', 'Redirected to a URL with credentials');

    next.hash = '';

    if (next.href.length > MAX_FEED_URL_LENGTH)
        throw new BadRequestError('blocked_url', `Redirected to a URL longer than ${MAX_FEED_URL_LENGTH} characters`);

    return next;
}

/**
 * Reads the whole body, decompressed, and stops as soon as it passes the cap, so huge responses and zip bombs can't
 * fill memory.
 *
 * @param res - The response.
 * @param maxBytes - The most it may hold once decompressed.
 * @returns The body's bytes.
 * @throws {UnprocessableEntityError} `too_large` (422) past `maxBytes`, declared or read, or past MAX_PIECES.
 */
async function readBody(res: IncomingMessage, maxBytes: number): Promise<Uint8Array> {
    const declared = Number(readHeader(res, 'content-length'));

    if (Number.isFinite(declared) && declared > maxBytes) {
        res.destroy();
        throw new UnprocessableEntityError('too_large', `Feed is larger than ${maxBytes} bytes`);
    }

    const body = decompress(res);
    const chunks: Buffer[] = [];
    let total = 0;

    for await (const chunk of piecesOf(body)) {
        total += chunk.byteLength;

        if (total > maxBytes) {
            body.destroy();
            res.destroy();
            throw new UnprocessableEntityError('too_large', `Feed is larger than ${maxBytes} bytes`);
        }

        chunks.push(chunk);
    }

    return new Uint8Array(Buffer.concat(chunks, total));
}

/**
 * Reads the start of a body and stops: for a web page's `<head>`, where a big page isn't an error.
 *
 * @param res - The response.
 * @param limit - How many bytes to keep, once decompressed.
 * @returns At most `limit` bytes from the start of the body.
 * @throws {UnprocessableEntityError} `too_large` (422) past MAX_PIECES.
 */
async function readStart(res: IncomingMessage, limit: number): Promise<Uint8Array> {
    const body = decompress(res);
    const chunks: Buffer[] = [];
    let total = 0;

    for await (const chunk of piecesOf(body)) {
        chunks.push(chunk);
        total += chunk.byteLength;

        if (total >= limit)
            break;
    }

    body.destroy();
    res.destroy();

    return new Uint8Array(Buffer.concat(chunks, total).subarray(0, limit));
}

/**
 * The pieces of a body as they arrive, refusing one sent in countless tiny ones.
 *
 * @param body - The body; closed when the reading stops, whatever stops it.
 * @yields {Buffer} Each piece.
 * @throws {UnprocessableEntityError} `too_large` (422) past MAX_PIECES.
 */
async function* piecesOf(body: Readable): AsyncGenerator<Buffer> {
    let count = 0;

    for await (const piece of body as AsyncIterable<Buffer>) {
        if (++count > MAX_PIECES)
            throw new UnprocessableEntityError('too_large', 'The answer comes in too many small pieces');

        yield piece;
    }
}

/**
 * The response body, decompressed: unlike fetch, node:http leaves gzip, deflate and brotli bodies compressed.
 *
 * @param res - The response.
 * @returns A stream of the decompressed body (the response itself when it isn't compressed).
 */
function decompress(res: IncomingMessage): Readable {
    const encoding = readHeader(res, 'content-encoding')?.trim().toLowerCase() ?? '';
    const decoder = DECOMPRESSORS[encoding]?.();

    // pipeline() forwards errors and aborts from the response into the decoder.
    return decoder ? pipeline(res, decoder, () => {}) : res;
}

/**
 * Turns any error from a fetch into a feed error.
 *
 * @param err - What was thrown.
 * @param url - The URL being fetched, for the message.
 * @param context - The fetch's context, to tell a timeout from other aborts.
 * @returns The error as it is when it's already an HttpError; else `blocked_url` (400), `timeout` (504), or `network`
 * (502) for an unknown host or another network failure.
 */
function toFetchError(err: unknown, url: URL, context: RequestContext): HttpError {
    if (err instanceof HttpError)
        return err;

    // request-filtering-agent refuses private addresses with a plain Error, recognizable only by its message.
    if (err instanceof Error && /^DNS lookup .* is not allowed/.test(err.message))
        return new BadRequestError('blocked_url', 'That host is not allowed');

    if (context.signal.aborted || (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')))
        return new GatewayTimeoutError('timeout', `The feed took longer than ${context.timeoutMs / 1000}s to respond`);

    if (hasCode(err, 'ENOTFOUND'))
        return new BadGatewayError('network', `Could not resolve host ${url.hostname}`, { retryable: false });

    return new BadGatewayError('network', `Could not reach the feed: ${err instanceof Error ? err.message : 'unknown error'}`);
}

import type { NormalizedFeed, NormalizedItem } from '@frontpage/shared';
import { UnprocessableEntityError, WebPageError, type HttpError } from '../../errors';
import { createSideProcess, SideProcessStoppedError } from '../side-process';
import type { NormalizeOptions } from './normalize';

export interface FeedDownload extends NormalizeOptions {
    bytes: Uint8Array;
    contentType: string | null;
    /** The clock for dates in the future: this process's, which tests can set. */
    now: number;
}

/** A feed as read, with what storing it needs to know: worked out where it is read, since it takes reading every article again. */
export interface ReadFeed extends Omit<NormalizedFeed, 'items'> {
    items: ReadItem[];
    /** Fingerprints of the blocks most of its articles share ({@link findRepeatedBlocks}). */
    repeatedBlocks: string[];
    /** How long reading it took, in milliseconds, without the wait for its turn. */
    readMs: number;
}

export interface ReadItem extends NormalizedItem {
    /** It has a picture its feed gave no alt text for ({@link undescribedImageKeys}). */
    hasUndescribedImages: boolean;
}

export type FeedReading =
    | { feed: ReadFeed }
    | { page: { url: string; feedLink: string | null; bodyLinks: readonly string[] } }
    | { refusal: { code: HttpError['code']; message: string } };

// Reading stops by itself after 2 seconds, between items (normalize.ts); this is for one item that doesn't end.
const READ_LIMIT_MS = 10_000;

// shortcut: one process for everybody, so a reader adding a feed waits for the few the background refresh has handed in;
// give them one each if that ever shows.
const reader = createSideProcess<FeedDownload, FeedReading>(new URL('./feed-reader.process.ts', import.meta.url), { limitMs: READ_LIMIT_MS });

/**
 * Reads a downloaded feed in a process of its own, so a huge or hostile one never holds up the server.
 *
 * @param download - The bytes and Content-Type as downloaded, and what {@link normalizeFeed} needs to know.
 * @returns The feed.
 * @throws {WebPageError} `not_a_feed` (422) for a web page, with the feeds it links to.
 * @throws {UnprocessableEntityError} `not_a_feed` / `parse_error` / `too_large` (422) from {@link normalizeFeed};
 * `parse_error` for a feed that takes too much time or memory.
 */
export async function readFeed(download: FeedDownload): Promise<ReadFeed> {
    const reading = await reader.run(download).catch((err: unknown) => {
        throw err instanceof SideProcessStoppedError ? new UnprocessableEntityError('parse_error', 'The feed takes too much time or memory to read') : err;
    });

    if ('page' in reading)
        throw new WebPageError(reading.page.url, reading.page.feedLink, { bodyLinks: reading.page.bodyLinks });

    if ('refusal' in reading)
        throw new UnprocessableEntityError(reading.refusal.code, reading.refusal.message);

    return reading.feed;
}

import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import { env } from '../../config/env';
import { HttpError, NotFoundError } from '../../errors';
import { fetchFeed } from '../../lib/feed';
import { prepareFullImage, prepareStillImage, prepareThumbnail } from '../../lib/images/process';
import { isPhoto } from '../../lib/images/svg-content';
import { createWorkLimiter } from '../../lib/work-limiter';
import { feeds } from '../feeds/feeds.schema';
import { feedIcons, imageThumbnails } from './images.schema';
import { hashSource, rememberImageSize } from './images.sizes';

export interface ReadThumbnailOptions {
    /** The time of this view; the current time by default. */
    now?: Date;
    /** The cache's size cap in bytes; {@link THUMBNAIL_CACHE_BYTES} by default (tests pass a small one). */
    capBytes?: number;
    /** A smaller width than the default 640 px; stored as its own entry. */
    width?: number;
    /** Who asks, so one visitor can't take every download slot. */
    visitor?: string;
}

interface DownloadRequest { sourceUrl: string; sourceHash: string; visitor: string | undefined }

type Prepare = (source: Uint8Array) => Promise<Buffer>;

export const THUMBNAIL_CACHE_BYTES = 250 * 1024 * 1024;

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

// A thumbnail's last view is written at most once a day, so serving it rarely writes.
const TOUCH_AFTER_MS = 24 * 60 * 60 * 1000;

const MISSING_TTL_MS = 60 * 60 * 1000;

// A host that didn't answer in time held a slot for 10 s, so the same picture waits a moment before it may again. Short, as
// it may be back soon and a reader can press Try Again; one that refuses at once holds nothing up and isn't remembered. So
// does one that may have been cut off.
const SLOW_TTL_MS = 30 * 1000;

const MISSING_MAX_ENTRIES = 1000;

// The source's answers that mean the image is gone; a 429 (or any 5xx) is temporary.
const GONE_STATUSES = new Set([404, 410]);

const NOT_FOUND_MESSAGE = 'Image not found';

// At most 6 downloads at once across all visitors (each up to 10 MB, kept until it is decoded) and 2 from one host, so
// one that stops answering holds up only its own pictures; up to 200 more wait up to 20 s. One visitor has at most 4 of the 6,
// and half the places to wait, which leaves the rest for somebody else's.
const downloads = createWorkLimiter({ maxActive: 6, maxPerHost: 2, maxPerVisitor: 4, maxWaiting: 200, maxWaitingPerVisitor: 100, maxWaitMs: 20_000 });

// At most 2 of them are decoded at once: that is what takes the memory. The other 4 wait at most as long as 2 decodes last
// (10 s each, PROCESS_TIMEOUT).
const decodes = createWorkLimiter({ maxActive: 2, maxWaiting: 4, maxWaitMs: 30_000 });

// A drawing can take seconds of its own process (lib/images/drawings.ts), so drawings wait for each other, after their
// download has given its place back: no photo waits for one. One visitor fills at most half the places to wait.
const drawings = createWorkLimiter({ maxActive: 1, maxWaiting: 40, maxWaitingPerVisitor: 20, maxWaitMs: 30_000 });

// Sources not worth asking for again yet (source hash → until when): gone or not images, or a host that didn't answer.
const missing = new Map<string, number>();

/**
 * A feed's stored icon, if `hash` is still its current one.
 *
 * @param db - Database to read.
 * @param feedId - The feed's id.
 * @param hash - The icon hash the link carries.
 * @returns The 96×96 WebP.
 * @throws {NotFoundError} `image_not_found` (404) when the feed has no icon or a newer one.
 */
export async function readIcon(db: Database, feedId: string, hash: string): Promise<Buffer> {
    const [row] = await db
        .select({ image: feedIcons.image })
        .from(feedIcons)
        .innerJoin(feeds, eq(feeds.id, feedIcons.feedId))
        .where(and(eq(feedIcons.feedId, feedId), eq(feeds.iconHash, hash)));

    if (!row)
        throw new NotFoundError('image_not_found', NOT_FOUND_MESSAGE);

    return row.image;
}

/**
 * An article image's thumbnail, made and stored on first request; storing past the cap evicts the least recently
 * viewed.
 *
 * @param db - Database to read and write.
 * @param sourceUrl - The image's address, from a signed link.
 * @param options - The time of this view and the cache's cap.
 * @returns The WebP, at most 640 px wide (or `width`).
 * @throws {HttpError} See {@link readFullImage}.
 */
export async function readThumbnail(db: Database, sourceUrl: string, options: ReadThumbnailOptions = {}): Promise<Buffer> {
    const { now = new Date(), capBytes = THUMBNAIL_CACHE_BYTES, width, visitor } = options;
    // Each size is its own entry: the default keeps the plain address's hash, so stored thumbnails stay valid.
    const sourceHash = hashSource(width ? `${sourceUrl}\n${width}` : sourceUrl);
    const [stored] = await db
        .select({ image: imageThumbnails.image, lastViewedAt: imageThumbnails.lastViewedAt })
        .from(imageThumbnails)
        .where(eq(imageThumbnails.sourceHash, sourceHash));

    if (stored) {
        if (now.getTime() - stored.lastViewedAt.getTime() >= TOUCH_AFTER_MS)
            await db.update(imageThumbnails).set({ lastViewedAt: now }).where(eq(imageThumbnails.sourceHash, sourceHash));

        return stored.image;
    }

    const image = await download({ sourceUrl, sourceHash, visitor }, (source) => prepareThumbnail(source, width));

    // Two visitors can make the same thumbnail at once; the first insert wins and both get an image.
    await db.insert(imageThumbnails).values({ sourceHash, image, byteSize: image.byteLength, lastViewedAt: now }).onConflictDoNothing();
    await db.execute(sql`
        DELETE FROM image_thumbnails WHERE source_hash IN (
            SELECT source_hash FROM (
                SELECT source_hash, SUM(byte_size) OVER (ORDER BY last_viewed_at DESC, source_hash) AS running FROM image_thumbnails
            ) t WHERE running > ${capBytes}
        )`);

    return image;
}

/**
 * An article image for the reader, fetched on each request and never stored; only its size is.
 *
 * @param db - Database to write the size to.
 * @param sourceUrl - The image's address, from a signed link.
 * @param options - `still` keeps only the first frame of an animation; `visitor` is who asks.
 * @returns The WebP, at most 1600 px wide, animation kept unless `still`.
 * @throws {HttpError} `image_not_found` (404) when the source is gone (any 4xx but 429) or remembered as missing;
 * `not_an_image` / `too_large` (422); `blocked_url` (400); `http_4xx` / `http_5xx` / `network` (502); `timeout`
 * (504); `busy` (503) when too many images wait.
 */
export async function readFullImage(db: Database, sourceUrl: string, { still, visitor }: { still: boolean; visitor?: string }): Promise<Buffer> {
    const image = await download({ sourceUrl, sourceHash: hashSource(sourceUrl), visitor }, still ? prepareStillImage : prepareFullImage);

    // Not waited for: the picture is here.
    void rememberImageSize(db, sourceUrl, image);

    return image;
}

/**
 * Downloads and prepares an image, a photo in one limiter slot, remembering sources that are gone or not images.
 *
 * @param request - The image's address, its sha256 (the missing cache's key) and who asks.
 * @param prepare - Makes the WebP.
 * @returns The WebP.
 * @throws {HttpError} As {@link readFullImage} lists.
 */
async function download({ sourceUrl, sourceHash, visitor }: DownloadRequest, prepare: Prepare): Promise<Buffer> {
    if ((missing.get(sourceHash) ?? 0) > Date.now())
        throw new NotFoundError('image_not_found', NOT_FOUND_MESSAGE);

    // Without its length, a picture that was cut off looks like one that is over.
    let mayBeCutOff = false;

    try {
        const { photo, drawing } = await downloads.run<{ photo: Buffer; drawing?: undefined } | { photo?: undefined; drawing: Uint8Array }>(async () => {
            const source = await fetchFeed(sourceUrl, {
                maxBytes: IMAGE_MAX_BYTES,
                timeoutMs: env.FEED_FETCH_TIMEOUT_MS,
                allowLoopback: env.FEED_ALLOW_LOOPBACK,
                userAgent: env.FEED_USER_AGENT,
            });

            mayBeCutOff = !source.notModified && !source.isEndKnown;

            // No validators are sent, so a 304 can't happen; empty bytes would answer not_an_image.
            const bytes = source.notModified ? new Uint8Array() : source.bytes;

            return isPhoto(bytes) ? { photo: await decodes.run(() => prepare(bytes)) } : { drawing: bytes };
        }, { host: new URL(sourceUrl).hostname, visitor });

        return photo ?? (await drawings.run(() => prepare(drawing), { visitor }));
    } catch (err) {
        if (!(err instanceof HttpError))
            throw err;

        const upstreamStatus = err.upstreamStatus ?? 0;

        if (GONE_STATUSES.has(upstreamStatus) || (err.code === 'not_an_image' && !mayBeCutOff) || err.code === 'too_large')
            rememberMissing(sourceHash, MISSING_TTL_MS);
        else if (err.code === 'timeout' || err.code === 'not_an_image')
            rememberMissing(sourceHash, SLOW_TTL_MS);

        // The source's own 4xx (but a 429) means the image is gone, not that our gateway failed.
        if (err.code === 'http_4xx' && upstreamStatus !== 429)
            throw new NotFoundError('image_not_found', NOT_FOUND_MESSAGE);

        throw err;
    }
}

/**
 * Remembers not to ask for a source again for a while, dropping the oldest entry past 1 000.
 *
 * @param sourceHash - The source's sha256.
 * @param ttlMs - For how long.
 */
function rememberMissing(sourceHash: string, ttlMs: number): void {
    missing.delete(sourceHash);
    missing.set(sourceHash, Date.now() + ttlMs);

    if (missing.size > MISSING_MAX_ENTRIES)
        missing.delete(missing.keys().next().value!);
}

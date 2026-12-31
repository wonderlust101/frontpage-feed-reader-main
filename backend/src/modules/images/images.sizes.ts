import { createHash } from 'node:crypto';
import { inArray, ne, or } from 'drizzle-orm';
import { decode } from 'html-entities';
import { DomUtils, type parseDocument } from 'htmlparser2';
import type { Database } from '../../db';
import { logger } from '../../config/logger';
import { describeError } from '../../lib/error-code';
import { resolveUrl } from '../../lib/feed/urls';
import { frameSize, type FrameSize } from '../../lib/images/process';
import { imageSizes } from './images.schema';

/**
 * How many of an article's pictures are shown: each costs two signatures as the article is opened. The most in 1,865 real
 * articles is 44.
 */
const ARTICLE_MAX_PICTURES = 500;

/**
 * Drops an article's pictures past the most we show.
 *
 * @param document - The parsed article, changed in place.
 */
export function dropExtraPictures(document: ReturnType<typeof parseDocument>): void {
    // From the last one, which its parent finds at once.
    for (const extra of DomUtils.getElementsByTagName('img', document).slice(ARTICLE_MAX_PICTURES).reverse())
        DomUtils.removeElement(extra);
}

/**
 * The key a picture's address is stored under.
 *
 * @param sourceUrl - The address.
 * @returns Its SHA-256, in hex.
 */
export function hashSource(sourceUrl: string): string {
    return createHash('sha256').update(sourceUrl).digest('hex');
}

/**
 * Remembers the size of an article picture we just made, for the next reader who opens the article. A failure is only
 * logged: the picture is here, and must be sent.
 *
 * @param db - Database to write.
 * @param sourceUrl - The picture's address.
 * @param image - The WebP the reader gets.
 */
export async function rememberImageSize(db: Database, sourceUrl: string, image: Buffer): Promise<void> {
    try {
        const size = await frameSize(image);

        await db
            .insert(imageSizes)
            .values({ sourceHash: hashSource(sourceUrl), ...size })
            .onConflictDoUpdate({
                target: imageSizes.sourceHash,
                set: size,
                setWhere: or(ne(imageSizes.width, size.width), ne(imageSizes.height, size.height)),
            });
    } catch (err) {
        logger.warn(`Storing the size of a picture failed: ${describeError(err)}`);
    }
}

/**
 * The sizes we know of an article's pictures, for those whose feed gave none.
 *
 * @param db - Database to read.
 * @param html - The article's HTML as stored, so as sanitize-html writes it.
 * @returns Each size by the picture's address; empty, without a query, when the feed gave them all.
 */
export async function readImageSizes(db: Database, html: string): Promise<Map<string, FrameSize>> {
    const urls = new Map<string, string>();

    for (const [tag] of html.matchAll(/<img\s[^<>]*>/g)) {
        if (urls.size === ARTICLE_MAX_PICTURES)
            break;

        const url = /\s(?:width|height)="/.test(tag) ? null : resolveUrl(decode(/\ssrc="([^"]*)"/.exec(tag)?.[1]));

        if (url)
            urls.set(hashSource(url), url);
    }

    if (urls.size === 0)
        return new Map();

    const rows = await db.select().from(imageSizes).where(inArray(imageSizes.sourceHash, [...urls.keys()]));

    return new Map(rows.map(({ sourceHash, width, height }) => [urls.get(sourceHash)!, { width, height }]));
}

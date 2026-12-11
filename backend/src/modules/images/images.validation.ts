/** The image routes' inputs: a signed link's query and a stored icon's params. Each bad input answers 404 image_not_found. */

import { z } from 'zod';
import { NotFoundError } from '../../errors';
import { requireId } from '../../lib/validation';
import { SMALL_THUMBNAIL_WIDTH } from '../../lib/images/process';
import { hasValidSignature, type ProxiedKind } from './images.links';

export interface IconParams {
    feedId: string;
    hash: string;
}

// The longest source address proxiedLink signs (resolveUrl's cap).
const MAX_URL_LENGTH = 2048;

const ICON_HASH = /^[0-9a-f]{16}$/;

const NOT_FOUND_MESSAGE = 'Image not found';

export const proxiedImageQuery = z.object({ url: z.string().max(MAX_URL_LENGTH), sig: z.string() });

/**
 * Checks a proxied image link's query, before anything is fetched.
 *
 * @remarks The signature is checked against `url` exactly as Express decoded it: proxiedLink signed the normalised
 * `href`, which is what the decoded value already is, so it is never normalised again here.
 * @param kind - The route's kind; a link signed for the other kind is refused.
 * @param query - `req.query`, unchecked.
 * @returns The source address.
 * @throws {NotFoundError} `image_not_found` (404) when `url` or `sig` is missing, repeated or too long, or the
 * signature doesn't match: the same answer as a missing image, so links can't be probed.
 */
export function requireSignedUrl(kind: ProxiedKind, query: unknown): string {
    const result = proxiedImageQuery.safeParse(query);

    if (!result.success || !hasValidSignature(kind, result.data.url, result.data.sig))
        throw new NotFoundError('image_not_found', NOT_FOUND_MESSAGE);

    return result.data.url;
}

/**
 * Reads a thumbnail link's optional `w`, the one smaller size a page may ask for. Unsigned: the only choice is a
 * smaller copy of an image the signature already allows.
 *
 * @param query - `req.query`, unchecked.
 * @returns 320 (SMALL_THUMBNAIL_WIDTH), or undefined for the default size.
 * @throws {NotFoundError} `image_not_found` (404) when `w` is any other value.
 */
export function parseThumbnailWidth(query: unknown): number | undefined {
    const w = (query as { w?: unknown } | null)?.w;

    if (w === undefined)
        return undefined;

    if (w !== String(SMALL_THUMBNAIL_WIDTH))
        throw new NotFoundError('image_not_found', NOT_FOUND_MESSAGE);

    return SMALL_THUMBNAIL_WIDTH;
}

/**
 * Checks a stored icon's params, so a malformed one never reaches Postgres.
 *
 * @param params - `req.params`.
 * @returns The feed id (lowercased) and the hash.
 * @throws {NotFoundError} `image_not_found` (404) when the feed id isn't a UUID or the hash isn't 16 lowercase hex
 * characters.
 */
export function parseIconParams({ feedId, hash }: IconParams): IconParams {
    if (!ICON_HASH.test(hash))
        throw new NotFoundError('image_not_found', NOT_FOUND_MESSAGE);

    return { feedId: requireId(feedId, 'image_not_found', NOT_FOUND_MESSAGE), hash };
}

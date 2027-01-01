import type { Response } from 'express';
import type { Database } from '../../db';
import { visitorOf } from '../../middleware/rate-limit';
import type { ApiHandler } from '../../types/api-request';
import { readFullImage, readIcon, readThumbnail } from './images.service';
import { parseIconParams, parseThumbnailWidth, requireSignedUrl, type IconParams } from './images.validation';

// An icon link carries its content hash, so a browser may keep it for good.
const ICON_CACHE_CONTROL = 'public, max-age=31536000, immutable';

// A proxied image may be kept for a week.
const PROXIED_CACHE_CONTROL = 'public, max-age=604800';

/**
 * GET /api/images/icons/:feedId/:hash: a feed's stored icon.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the WebP, or 404 `image_not_found` for a malformed, unknown or stale link.
 */
export function iconController(db: Database): ApiHandler<Buffer, IconParams> {
    return async (req, res) => {
        const { feedId, hash } = parseIconParams(req.params);

        sendImage(res, await readIcon(db, feedId, hash), ICON_CACHE_CONTROL);
    };
}

/**
 * GET /api/images/thumbnail?url&sig[&w=320]: an article image's stored thumbnail, 640 px wide or (`w`) 320.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the WebP, or 404 `image_not_found` (bad signature or gone source), 422, 502,
 * 503 or 504.
 */
export function thumbnailController(db: Database): ApiHandler<Buffer> {
    return async (req, res) => {
        const url = requireSignedUrl('thumbnail', req.query);
        const width = parseThumbnailWidth(req.query);

        sendImage(res, await readThumbnail(db, url, { width, visitor: visitorOf(req) }), PROXIED_CACHE_CONTROL);
    };
}

/**
 * GET /api/images/full?url&sig: an article image at reading size, never stored.
 *
 * @param db - Database to write its size to.
 * @returns The handler; it answers like {@link thumbnailController}.
 */
export function fullImageController(db: Database): ApiHandler<Buffer> {
    return async (req, res) => {
        const url = requireSignedUrl('full', req.query);

        sendImage(res, await readFullImage(db, url, { still: false, visitor: visitorOf(req) }), PROXIED_CACHE_CONTROL);
    };
}

/**
 * GET /api/images/still?url&sig: the first frame of an article image at reading size, for reduced motion; never stored.
 *
 * @param db - Database to write its size to.
 * @returns The handler; it answers like {@link thumbnailController}.
 */
export function stillImageController(db: Database): ApiHandler<Buffer> {
    return async (req, res) => {
        const url = requireSignedUrl('still', req.query);

        sendImage(res, await readFullImage(db, url, { still: true, visitor: visitorOf(req) }), PROXIED_CACHE_CONTROL);
    };
}

/**
 * Sends a WebP that any site may embed: the cross-origin resource policy overrides helmet's same-site for these
 * responses only (helmet already sends nosniff).
 *
 * @param res - The response.
 * @param image - The WebP's bytes.
 * @param cacheControl - How long browsers may keep it.
 */
function sendImage(res: Response<Buffer>, image: Buffer, cacheControl: string): void {
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': cacheControl, 'Cross-Origin-Resource-Policy': 'cross-origin' }).send(image);
}

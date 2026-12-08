import { Router } from 'express';
import type { Database } from '../../db';
import { perIpRateLimit } from '../../middleware/rate-limit';
import { fullImageController, iconController, thumbnailController } from './images.controller';

/**
 * The router for /api/images: stored feed icons and signed links to outside images.
 *
 * @remarks No sign-in: images load as plain `<img>` requests from the site, and a proxied link only works with the
 * server's signature. Limited to 300 requests per minute per IP address (counted per app).
 * @param db - Database the controllers use.
 * @returns The router.
 */
export function imagesRouter(db: Database): Router {
    const router = Router();
    const imagesRateLimit = perIpRateLimit({
        limit: 300,
        windowMs: 60_000,
        message: 'Too many image requests. Try again in a minute.',
    });

    router.use(imagesRateLimit);
    router.get('/icons/:feedId/:hash', iconController(db));
    router.get('/thumbnail', thumbnailController(db));
    router.get('/full', fullImageController());

    return router;
}

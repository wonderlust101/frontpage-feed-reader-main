import { Router } from 'express';
import type { Database } from '../../db';
import { perIpRateLimit } from '../../middleware/rate-limit';
import { fullImageController, iconController, stillImageController, thumbnailController } from './images.controller';

/**
 * The router for /api/images: stored feed icons and signed links to outside images.
 *
 * @remarks No sign-in: images load as plain `<img>` requests from the site, and a proxied link only works with the
 * server's signature. Thumbnails, full images and stills are limited to 300 requests per minute per IP address, icons to 3 000 (a
 * long subscription list loads one icon per row); counted per app.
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

    const iconsRateLimit = perIpRateLimit({
        limit: 3000,
        windowMs: 60_000,
        message: 'Too many image requests. Try again in a minute.',
    });

    router.use('/icons', iconsRateLimit);
    router.use(['/thumbnail', '/full', '/still'], imagesRateLimit);
    router.get('/icons/:feedId/:hash', iconController(db));
    router.get('/thumbnail', thumbnailController(db));
    router.get('/full', fullImageController(db));
    router.get('/still', stillImageController(db));

    return router;
}

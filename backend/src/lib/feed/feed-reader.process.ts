// The other side of feed-reader.ts.

import { HttpError, WebPageError } from '../../errors';
import { answerJobs } from '../side-process';
import { findRepeatedBlocks } from './article-cleanup';
import { decodeFeed } from './decode';
import type { FeedDownload, FeedReading } from './feed-reader';
import { undescribedImageKeys } from './image-keys';
import { normalizeFeed } from './normalize';

answerJobs(({ bytes, contentType, ...options }: FeedDownload): FeedReading => {
    const startedAt = performance.now();

    try {
        const feed = normalizeFeed(decodeFeed(bytes, contentType), options);

        return {
            feed: {
                ...feed,
                items: feed.items.map((item) => ({ ...item, hasUndescribedImages: undescribedImageKeys(item.contentHtml).length > 0 })),
                repeatedBlocks: findRepeatedBlocks(feed.items.map((item) => item.contentHtml)),
                readMs: performance.now() - startedAt,
            },
        };
    } catch (err) {
        // An error loses its class on the way, so what the caller needs to know goes as plain values.
        if (err instanceof WebPageError)
            return { page: { url: err.pageUrl, feedLink: err.feedLink, bodyLinks: err.bodyLinks } };

        if (err instanceof HttpError)
            return { refusal: { code: err.code, message: err.message } };

        throw err;
    }
});

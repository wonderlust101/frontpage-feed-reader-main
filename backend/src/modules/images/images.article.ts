import { hasNothingToRead } from '../../lib/feed/nothing-to-read';
import { createWorkLimiter } from '../../lib/images/work-limiter';
import { createSideProcess, SideProcessStoppedError } from '../../lib/side-process';
import { prepareArticleHtml, type ReaderOptions } from './images.links';

export interface PreparedArticle {
    html: string;
    readingMinutes: number;
    /** Nothing is left to read, so the article is only a way to its page ({@link hasNothingToRead}). */
    isLinkOnly: boolean;
}

export interface ArticleJob {
    storedHtml: string;
    options: ReaderOptions;
}

// An article this long takes at most about 0.1 s, whatever is in it. 8 of 1,865 real ones are longer.
const PREPARED_HERE_MAX = 50_000;

// The site gives up on the API after 5 seconds.
const PREPARE_LIMIT_MS = 4_000;

const preparer = createSideProcess<ArticleJob, PreparedArticle>(new URL('./images.article.process.ts', import.meta.url), { limitMs: PREPARE_LIMIT_MS });

// Only long articles wait here, one after the other.
const turns = createWorkLimiter({ maxActive: 1, maxWaiting: 20, maxWaitMs: PREPARE_LIMIT_MS });

/**
 * Gets a stored article ready to send ({@link prepareArticleHtml}): a long one in a process of its own, so opening it
 * never holds up the server.
 *
 * @param storedHtml - The article HTML as stored.
 * @param options - What its cleanup knows about it.
 * @returns The article; without its text when that takes too much time or memory, as for one nested too deep.
 * @throws {ServiceUnavailableError} `busy` (503) when too many long articles are being opened.
 */
export async function prepareArticle(storedHtml: string, options: ReaderOptions): Promise<PreparedArticle> {
    if (storedHtml.length <= PREPARED_HERE_MAX)
        return prepareHere(storedHtml, options);

    return turns
        .run(() => preparer.run({ storedHtml, options }))
        .catch((err: unknown) => {
            if (err instanceof SideProcessStoppedError)
                return prepareHere('', options);

            throw err;
        });
}

/**
 * Gets a stored article ready in the process it is called from.
 *
 * @param storedHtml - The article HTML as stored.
 * @param options - What its cleanup knows about it.
 * @returns The article.
 */
export function prepareHere(storedHtml: string, options: ReaderOptions): PreparedArticle {
    const prepared = prepareArticleHtml(storedHtml, options);

    return { ...prepared, isLinkOnly: hasNothingToRead(prepared.html) };
}

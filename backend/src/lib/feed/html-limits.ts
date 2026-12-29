import { Parser } from 'htmlparser2';

// DEV Community's longest real articles are 0.8 MB.
const HTML_MAX_CHARS = 1_000_000;

// The deepest of 18,921 real articles nests 29 elements. Past this, reading costs the square of the depth, and the
// functions that walk the tree run out of stack.
const MAX_DEPTH = 200;

const CHUNK_CHARS = 8 * 1024;

/**
 * A feed's HTML, unless reading it could stall the server for everyone: longer than 1 MB, or nested too deep
 * ({@link isNestedTooDeep}).
 *
 * @param html - The HTML as the feed sent it.
 * @returns The same HTML, or null when it is missing, too long or too deep.
 */
export function withinLimits(html: string | null | undefined): string | null {
    return html && html.length <= HTML_MAX_CHARS && !isNestedTooDeep(html) ? html : null;
}

/**
 * Whether HTML nests elements deeper than any real article does, found without building the tree: reading stops at the
 * first element past the limit.
 *
 * @param html - The HTML.
 * @returns True past 200 levels.
 */
export function isNestedTooDeep(html: string): boolean {
    let depth = 0;
    let isTooDeep = false;
    const parser = new Parser({
        onopentagname() {
            depth++;

            if (depth > MAX_DEPTH) {
                isTooDeep = true;
                parser.pause();
            }
        },
        onclosetag() {
            depth--;
        },
    });

    for (let start = 0; start < html.length && !isTooDeep; start += CHUNK_CHARS)
        parser.write(html.slice(start, start + CHUNK_CHARS));

    return isTooDeep;
}

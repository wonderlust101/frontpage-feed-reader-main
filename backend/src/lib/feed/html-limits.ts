import { Parser } from 'htmlparser2';

// DEV Community's longest real articles are 0.8 MB.
const HTML_MAX_CHARS = 1_000_000;

// The deepest of 18,921 real articles nests 29 elements. Past this, reading costs the square of the depth, and the
// functions that walk the tree run out of stack.
export const MAX_DEPTH = 200;

const CHUNK_CHARS = 8 * 1024;

// A picture written into the HTML itself, which saving drops: it can be a megabyte of an otherwise short article.
const INLINE_FILE = /\bdata:[^\s"'<>]{100,}/gi;

const FORMATTING_TAG = /<\/?(?:b|big|em|font|i|small|span|strong|u)(?:\s[^<>]*)?>/gi;

/**
 * A feed's HTML, unless reading it could stall the server for everyone: longer than 1 MB (not counting pictures written
 * into it), or nested too deep ({@link withinDepth}).
 *
 * @param html - The HTML as the feed sent it.
 * @returns The HTML to read, or null when it is missing, too long or too deep.
 */
export function withinLimits(html: string | null | undefined): string | null {
    if (!html)
        return null;

    const text = html.length > HTML_MAX_CHARS ? html.replace(INLINE_FILE, '') : html;

    return text.length > HTML_MAX_CHARS ? null : withinDepth(text);
}

/**
 * HTML that is safe to read as a tree. Old pages open a `<font>` or a `<b>` in every paragraph and never close it, so
 * each nests in the last: past the limit, those tags go and the words stay.
 *
 * @param html - The HTML.
 * @returns The same HTML, or without its formatting tags when they nest too deep, or null when it is still too deep.
 */
export function withinDepth(html: string): string | null {
    if (!isNestedTooDeep(html))
        return html;

    const plain = html.replace(FORMATTING_TAG, '');

    return isNestedTooDeep(plain) ? null : plain;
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

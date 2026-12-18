import { DomUtils, parseDocument } from 'htmlparser2';

/** The longest alt text kept from a page; a longer one is cut. */
export const IMAGE_ALT_MAX = 300;
/** The most undescribed pictures of one article looked up on its page. */
export const IMAGE_ALTS_MAX = 100;

// What differs between a feed's copy of a picture and the page's: the extension, and WordPress's size ("-1024x683").
const EXTENSION = /\.(?:jpe?g|png|webp|gif|avif|svg)$/i;
const SIZE_SUFFIX = /-\d+x\d+$/;

/**
 * A picture's key: its address's file name, lowercased, without the extension or a WordPress size suffix, so one picture
 * matches across its sizes and hosts (a feed's CDN copy and the page's own).
 *
 * @param src - The image's address, absolute or relative to a page.
 * @returns The key, or null when the address has no file name.
 * @example
 * imageKey('https://a.test/up/Chart-1024x683.png') // → 'chart'
 */
export function imageKey(src: string): string | null {
    const name = URL.parse(src, 'https://key.invalid')?.pathname.split('/').pop() ?? '';

    return name.replace(EXTENSION, '').replace(SIZE_SUFFIX, '').toLowerCase() || null;
}

/**
 * The keys ({@link imageKey}) of an article's images that have no alt attribute at all, in order, at most 100. A key two
 * different pictures share is left out: a page's alt for it could describe the other one.
 *
 * @param html - The article's stored HTML.
 * @returns The keys to look up on its page.
 */
export function undescribedImageKeys(html: string): string[] {
    // Each key's address, or null once a second, different address has it.
    const sources = new Map<string, string | null>();
    const undescribed = new Set<string>();

    for (const img of DomUtils.getElementsByTagName('img', parseDocument(html).children)) {
        const src = img.attribs.src;
        const key = src ? imageKey(src) : null;

        if (!key)
            continue;

        sources.set(key, sources.has(key) && sources.get(key) !== src ? null : src!);

        if (img.attribs.alt === undefined)
            undescribed.add(key);
    }

    return [...undescribed].filter((key) => sources.get(key) !== null).slice(0, IMAGE_ALTS_MAX);
}

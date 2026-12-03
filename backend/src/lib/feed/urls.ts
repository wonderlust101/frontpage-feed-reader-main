export const WEB_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);
// Links inside article HTML may also be email links.
export const LINK_PROTOCOLS: ReadonlySet<string> = new Set([...WEB_PROTOCOLS, 'mailto:']);

const URL_MAX = 2_048;

/**
 * Makes a URL taken from an untrusted feed absolute, and keeps it only if its protocol is safe, so `javascript:`,
 * `data:`, `file:` and broken URLs never reach the client.
 *
 * @param value - The URL as the feed wrote it, possibly relative.
 * @param base - What a relative URL is resolved against (the feed's or the item's page).
 * @param protocols - The protocols to keep: web links by default; article HTML also allows `mailto:`.
 * @returns The absolute URL, or null when it's blank, longer than 2048 characters, invalid, or another protocol.
 * @example
 * resolveUrl('/post/1', 'https://blog.example/feed.xml') // → 'https://blog.example/post/1'
 * resolveUrl('javascript:alert(1)') // → null
 */
export function resolveUrl(value: string | null | undefined, base?: string, protocols: ReadonlySet<string> = WEB_PROTOCOLS): string | null {
    const trimmed = value?.trim();

    if (!trimmed || trimmed.length > URL_MAX)
        return null;

    try {
        const url = new URL(trimmed, base);

        return protocols.has(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}

/**
 * The icon to show beside a feed.
 *
 * @param imageUrl - The feed's own image, if it has one.
 * @param siteUrl - The feed's website, if known.
 * @returns The feed's image, else the site's `/favicon.ico` (unchecked: it may not exist), or null when it has neither.
 */
export function feedIconUrl(imageUrl: string | null, siteUrl: string | null): string | null {
    return imageUrl ?? resolveUrl('/favicon.ico', siteUrl ?? undefined);
}

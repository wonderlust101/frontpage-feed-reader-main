import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import sanitize from 'sanitize-html';
import { DEPLOYMENTS } from '@frontpage/shared';
import { env } from '../../config/env';
import { resolveUrl } from '../../lib/feed/urls';

export type ProxiedKind = 'thumbnail' | 'full';

const API_BASE = env.AUTH_URL ?? DEPLOYMENTS.local.apiUrl;

// 16 bytes of HMAC, base64url: enough to make a link unguessable, short enough for a URL.
const SIGNATURE_LENGTH = 22;

// A separate key derived from AUTH_SECRET, so image links never share a key with sessions. The fallback only applies locally.
const KEY = Buffer.from(hkdfSync('sha256', env.AUTH_SECRET ?? 'local-image-links', '', 'frontpage-image-links', 32));

/**
 * The link to a feed's stored icon.
 *
 * @param feedId - The feed's id.
 * @param iconHash - The icon's content hash, or null when the feed has none.
 * @returns The absolute link, or null without a hash.
 */
export function iconLink(feedId: string, iconHash: string | null): string | null {
    return iconHash ? new URL(`/api/images/icons/${feedId}/${iconHash}`, API_BASE).href : null;
}

/**
 * The signed link through which the client loads an outside image.
 *
 * @param kind - A small stored thumbnail, or the full image fetched on demand.
 * @param sourceUrl - The image's address as the feed wrote it.
 * @returns The absolute link, or null when the source is missing or not an http(s) URL.
 */
export function proxiedLink(kind: ProxiedKind, sourceUrl: string | null): string | null {
    const url = resolveUrl(sourceUrl);

    if (!url || url.length > 2048)
        return null;

    const link = new URL(`/api/images/${kind}`, API_BASE);

    link.searchParams.set('url', url);
    link.searchParams.set('sig', sign(kind, url));

    return link.href;
}

/**
 * Checks that a link was made by {@link proxiedLink}, so the routes never fetch an address a visitor made up.
 *
 * @param kind - The kind the link was asked for.
 * @param sourceUrl - The `url` the link carries.
 * @param sig - The `sig` the link carries.
 * @returns True when the signature matches; false for any other signature, of any length.
 */
export function hasValidSignature(kind: ProxiedKind, sourceUrl: string, sig: string): boolean {
    const expected = Buffer.from(sign(kind, sourceUrl));
    const given = Buffer.from(sig);

    // timingSafeEqual throws on unequal lengths.
    return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Points every image in stored article HTML at the proxy, so reading an article never contacts the feed's servers.
 *
 * @remarks Run it once, at read time, on stored HTML already cleaned by `sanitizeFeedHtml` at ingest. Never run it on
 * its own output (a second pass wraps our links again) or on raw feed HTML (it lets every tag through).
 * @param html - Article HTML that was already sanitized when it was stored.
 * @returns The HTML with each `img` src and `video` poster signed; srcset and sizes removed; images without a usable
 * source dropped.
 */
export function proxyArticleImages(html: string): string {
    return sanitize(html, {
        allowedTags: false,
        allowedAttributes: false,
        // The HTML was sanitized when it was stored; this pass only rewrites image addresses.
        allowVulnerableTags: true,
        transformTags: {
            img: (tagName, attribs) => {
                return { tagName, attribs: { ...withoutSrcset(attribs), src: proxiedLink('full', attribs.src ?? null) ?? '' } };
            },
            // An empty <source> inside <picture> is inert; inside <video>/<audio> it keeps playing.
            source: (tagName, attribs) => {
                return { tagName, attribs: withoutSrcset(attribs) };
            },
            video: (tagName, attribs) => {
                const { poster, ...rest } = attribs;
                const link = proxiedLink('full', poster ?? null);

                return { tagName, attribs: link ? { ...rest, poster: link } : rest };
            },
        },
        exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
    });
}

/**
 * Removes the attributes that would make the browser pick and load an outside image by itself.
 *
 * @param attribs - A tag's attributes.
 * @returns A copy without `srcset` and `sizes`.
 */
function withoutSrcset(attribs: sanitize.Attributes): sanitize.Attributes {
    const rest = { ...attribs };

    delete rest.srcset;
    delete rest.sizes;

    return rest;
}

/**
 * Signs a link's kind and source.
 *
 * @param kind - The link kind.
 * @param sourceUrl - The image's absolute address.
 * @returns The first 22 base64url characters of the versioned HMAC.
 */
function sign(kind: ProxiedKind, sourceUrl: string): string {
    return createHmac('sha256', KEY).update(`v1\n${kind}\n${sourceUrl}`).digest('base64url').slice(0, SIGNATURE_LENGTH);
}

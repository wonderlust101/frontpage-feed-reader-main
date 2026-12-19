// Addresses from feeds are untrusted: only http(s) ones become links, never javascript:, data: or a scheme-relative //.
export function isWebUrl(url: string | null | undefined): url is string {
    return !!url && /^https?:\/\//i.test(url);
}

// A web address's site as a reader names it: its host without "www.". Null for one that doesn't parse ("https://"), which
// isWebUrl's prefix check lets through. new URL, not URL.parse: that came in Chrome 126 and Safari 18.
export function siteHost(url: string): string | null {
    try {
        return new URL(url).hostname.replace(/^www\./, '') || null;
    } catch {
        return null;
    }
}

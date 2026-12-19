// Addresses from feeds are untrusted: only http(s) ones become links, never javascript:, data: or a scheme-relative //.
export function isWebUrl(url: string | null | undefined): url is string {
    return !!url && /^https?:\/\//i.test(url);
}

// A web address's site as a reader names it: its host without "www.". Null for one that doesn't parse ("https://"), which
// isWebUrl's prefix check lets through.
export function siteHost(url: string): string | null {
    return URL.parse(url)?.hostname.replace(/^www\./, '') || null;
}

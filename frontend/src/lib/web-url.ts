// Addresses from feeds are untrusted: only http(s) ones become links, never javascript:, data: or a scheme-relative //.
export function isWebUrl(url: string | null | undefined): url is string {
    return !!url && /^https?:\/\//i.test(url);
}

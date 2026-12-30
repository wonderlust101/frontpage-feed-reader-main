// Only paths on this site are followed, so a crafted "/sign-in?next=//evil.com" link can't redirect off-site.

import { READER_HOME } from '@/lib/routes';

const SAME_SITE_BASE = 'https://frontpage.invalid';

// The URL parser reads "//evil.com", "/\evil.com" and "/<tab>/evil.com" as another site, as browsers do. It also folds
// dot-segments, so "/.//evil.com" passes that check but comes out as "//evil.com": that result is refused too.
export function safeNextPath(next: string | null | undefined): string {
    if (!next?.startsWith('/'))
        return READER_HOME;

    let url: URL;

    try {
        url = new URL(next, SAME_SITE_BASE);
    } catch {
        // "//[" is no address at all.
        return READER_HOME;
    }

    if (url.origin !== SAME_SITE_BASE || url.pathname.startsWith('//'))
        return READER_HOME;

    return `${url.pathname}${url.search}${url.hash}`;
}

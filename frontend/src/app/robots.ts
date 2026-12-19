// Search engines may read the public pages of production; every other deployment (staging, previews, a local build) is
// kept out of search results entirely.

import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
    if (process.env.VERCEL_ENV !== 'production')
        return { rules: { userAgent: '*', disallow: '/' } };

    return {
        rules: { userAgent: '*', allow: '/', disallow: ['/settings', '/account'] },
        sitemap: new URL('/sitemap.xml', process.env.NEXT_PUBLIC_SITE_URL).href,
    };
}

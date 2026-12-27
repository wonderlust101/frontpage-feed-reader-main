// The public pages a search engine should know about.

import type { MetadataRoute } from 'next';

const PUBLIC_PATHS = ['/', '/sign-up', '/sign-in', '/privacy'];

export default function sitemap(): MetadataRoute.Sitemap {
    return PUBLIC_PATHS.map((path) => ({ url: new URL(path, process.env.NEXT_PUBLIC_SITE_URL).href }));
}

// Sends visitors without a session cookie from Settings, Discover and the welcome to /sign-in (guests read the rest). Only
// checks the cookie exists (pages check it is valid), and skips prefetches: Next would replay their redirect after sign-in.

import { NextResponse, type NextRequest } from 'next/server';
import { signInHref } from '@/lib/routes';
import { hasSessionCookie } from '@/lib/session-cookie';

// Literal objects, as Next reads this config when it builds; the `missing` headers are its documented prefetch markers.
// `:path*` matches zero segments too, so '/settings/:path*' covers /settings itself.
export const config = {
    matcher: [
        {
            source: '/settings/:path*',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
        {
            source: '/discover/:path*',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
        {
            source: '/welcome',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
    ],
};

export function proxy(request: NextRequest) {
    if (hasSessionCookie(request))
        return NextResponse.next();

    return NextResponse.redirect(new URL(signInHref(`${request.nextUrl.pathname}${request.nextUrl.search}`), request.url));
}

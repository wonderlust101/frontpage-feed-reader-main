// Only checks that a session cookie exists (pages check it is valid). Never sends signed-in visitors away from /sign-in
// (an expired cookie would bounce forever), and skips prefetches: Next would replay their redirect after sign-in.

import { NextResponse, type NextRequest } from 'next/server';
import { signInHref } from '@/lib/routes';
import { hasSessionCookie } from '@/lib/session-cookie';

// Literal objects, as Next reads this config when it builds; the `missing` headers are its documented prefetch markers.
export const config = {
    matcher: [
        {
            source: '/feed/:path*',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
        {
            source: '/c/:path*',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
        {
            source: '/f/:path*',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
        {
            source: '/settings/:path*',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
        {
            source: '/account/:path*',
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

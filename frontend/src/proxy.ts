// Only checks that a session cookie exists (pages check it is valid). Never sends signed-in visitors away from /sign-in
// (an expired cookie would bounce forever), and skips prefetches: Next would replay their redirect after sign-in.

import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// Staging names its cookie differently (AUTH_COOKIE_PREFIX, the API's own setting) so production's never counts here.
const COOKIE_PREFIX = process.env.AUTH_COOKIE_PREFIX || undefined;

// Literal objects, as Next reads this config when it builds; the `missing` headers are its documented prefetch markers.
export const config = {
    matcher: [
        {
            source: '/user/:path*',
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
    if (getSessionCookie(request, { cookiePrefix: COOKIE_PREFIX }))
        return NextResponse.next();

    const signIn = new URL('/sign-in', request.url);

    signIn.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`);

    return NextResponse.redirect(signIn);
}

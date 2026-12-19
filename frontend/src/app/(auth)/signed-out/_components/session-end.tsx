// Only the server sees the request's cookies: without a session cookie there is no session to end, and no notice to give.

import { headers } from 'next/headers';
import { hasSessionCookie } from '@/lib/session-cookie';
import { EndSession } from './end-session';

export async function SessionEnd() {
    return <EndSession hasSessionCookie={hasSessionCookie(await headers())} />;
}

// Reader or guest, by the session cookie alone (the reader's pages check it is valid). Call it inside <Suspense>: with
// Cache Components, reading headers outside one is a build error.

import 'server-only';
import { headers } from 'next/headers';
import { hasSessionCookie } from '@/lib/session-cookie';

export async function readVisitor(): Promise<'reader' | 'guest'> {
    return hasSessionCookie(await headers()) ? 'reader' : 'guest';
}

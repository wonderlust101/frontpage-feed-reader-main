// The welcome, where a new reader picks their first feeds. Any reader without feeds can open it, seen before or not (Pick My
// Moods, on the empty front page); /all decides who is sent here.

import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { readDiscover } from '@/features/discover/discover-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { PICKS_COOKIE, readPicks } from '@/features/welcome/picks-cookie';
import { welcomeDiscover } from '@/features/welcome/welcome-discover';
import { READER_HOME, WELCOME_PAGE } from '@/lib/routes';
import { WelcomeScreen } from './_components/welcome-screen';

export const metadata: Metadata = { title: 'Welcome' };

export default function WelcomePage() {
    // The welcome's own ground, so its color doesn't change as it arrives.
    return (
        <Suspense fallback={<div className="fixed inset-0 bg-workspace" />}>
            <NewReader />
        </Suspense>
    );
}

async function NewReader() {
    const user = await requireUser(WELCOME_PAGE);
    const own = await readSubscriptions();

    if (own?.subscriptions.length) {
        // Asked anew each time, as /all does.
        await connection();
        redirect(READER_HOME);
    }

    const discover = await readDiscover().then(welcomeDiscover).catch(() => null);
    const startingPicks = readPicks((await cookies()).get(PICKS_COOKIE)?.value, user.id);
    const [firstName] = user.name.trim().split(/\s+/);

    return <WelcomeScreen userId={user.id} readerName={firstName ?? user.name} discover={discover} startingPicks={startingPicks} />;
}

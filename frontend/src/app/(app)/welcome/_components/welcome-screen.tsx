'use client';

// The welcome with what it saves: the picks for this browser, and that the reader has seen it.

import type { DiscoverResponse } from '@frontpage/shared';
import { useRouter } from 'next/navigation';
import { useSeen } from '@/features/preferences/hooks/use-seen';
import { Welcome, type WelcomeFailure } from '@/features/welcome/components/welcome';
import type { Picks } from '@/features/welcome/picks';
import { readOwnPicks, writePicks } from '@/features/welcome/picks-cookie';
import { failureMessage } from '@/lib/failure-message';
import { READER_HOME } from '@/lib/routes';

interface WelcomeScreenProps {
    userId: string;
    readerName: string;
    discover: DiscoverResponse | null;
    startingPicks: Picks;
}

export function WelcomeScreen({ userId, readerName, discover, startingPicks }: WelcomeScreenProps) {
    const router = useRouter();
    const { mark } = useSeen();

    async function skip(): Promise<WelcomeFailure | null> {
        const failure = await mark('welcome');

        if (failure)
            return { title: 'Couldn’t Skip the Welcome', reason: failureMessage(failure, {}) };

        router.push(READER_HOME);

        return null;
    }

    return (
        <Welcome
            readerName={readerName}
            discover={discover}
            startingPicks={readOwnPicks(userId) ?? startingPicks}
            onPicksChange={(picks) => {
                document.cookie = writePicks(picks, userId);
            }}
            onFollow={async () => null}
            onSkip={skip}
        />
    );
}

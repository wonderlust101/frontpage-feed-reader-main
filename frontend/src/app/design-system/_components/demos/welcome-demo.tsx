'use client';

// The whole welcome on made-up feeds, nothing saved. Follow and Skip fail the first time, to show their message, and then come
// back to the design system.

import type { DiscoverResponse } from '@frontpage/shared';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { Welcome, type WelcomeFailure } from '@/features/welcome/components/welcome';
import { NO_PICKS } from '@/features/welcome/picks';

export function WelcomeDemo({ discover }: { discover: DiscoverResponse }) {
    const router = useRouter();
    const hasFailed = useRef(false);

    async function pretend(title: string): Promise<WelcomeFailure | null> {
        await new Promise((resolve) => setTimeout(resolve, 600));

        if (!hasFailed.current) {
            hasFailed.current = true;

            return { title, reason: 'You’re offline, but your picks are safe. Reconnect, then try again.' };
        }

        router.push('/design-system#patterns');

        return null;
    }

    return (
        <Welcome
            readerName="Sam"
            discover={discover}
            startingPicks={NO_PICKS}
            onPicksChange={() => {}}
            onFollow={() => pretend('Couldn’t Follow Those Feeds')}
            onSkip={() => pretend('Couldn’t Skip the Welcome')}
        />
    );
}

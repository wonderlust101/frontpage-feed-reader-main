'use client';

import { useEffect } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';

const SLOW_MS = 1000;

// Says aloud what a button is busy with once it takes this long: its label isn't read out, and focus may be elsewhere.
export function useSaySlow(isBusy: boolean, words: string): void {
    const { announce } = useFeedbackActions();

    useEffect(() => {
        if (!isBusy)
            return;

        const timer = setTimeout(() => announce(words), SLOW_MS);

        return () => clearTimeout(timer);
    }, [isBusy, words, announce]);
}

// A Try Again's own state: whether it is running, how many tries have failed and when the last one started. It lives in
// the component that stays while the read runs, so the count survives the error being drawn again.

import { useState } from 'react';
import { busyAtLeast } from '@/lib/min-busy';

export interface TryAgainState {
    isBusy: boolean;
    failedTries: number;
    lastTriedAt: Date | null;
}

const UNTRIED: TryAgainState = { isBusy: false, failedTries: 0, lastTriedAt: null };

// `hasFailed`: the error is what the read last gave. Once it isn't, the count starts over for the next one.
export function useTryAgain(hasFailed: boolean) {
    const [state, setState] = useState(UNTRIED);

    if (!hasFailed && !state.isBusy && state !== UNTRIED)
        setState(UNTRIED);

    // `read` settles once the answer is in, good or bad.
    const run = (read: () => Promise<unknown>) => {
        const startedAt = new Date();

        setState((now) => ({ ...now, isBusy: true }));
        void busyAtLeast(read()).finally(() => setState(({ failedTries }) => ({ isBusy: false, failedTries: failedTries + 1, lastTriedAt: startedAt })));
    };

    return { state, run };
}

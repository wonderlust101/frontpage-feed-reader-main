'use client';

// Signing out one device, or all but this one. A device already signed out elsewhere (404) counts; a failure is said here
// and aloud, or in a toast once the page was left.

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { failureMessage } from '@/lib/failure-message';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { DEVICES_ONLY } from '@/lib/query/keys';
import { devicesPath, isSignedOut, markSignedOut, type SignOutTarget } from '../_lib/devices-query';
import { useHasLeft } from '@/lib/hooks/use-has-left';
import { useSaySlow } from './use-say-slow';

interface SignOutOptions {
    readerId: string;
    target: SignOutTarget;
    // What failed, naming the device, for the toast and the screen reader.
    lead: string;
}

export function useSignOutDevices({ readerId, target, lead }: SignOutOptions) {
    const client = useQueryClient();
    const send = useListWrite(DEVICES_ONLY);
    const { announce, show } = useFeedbackActions();
    const hasLeft = useHasLeft();
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useSaySlow(isBusy, 'Signing out…');

    // Whether it worked.
    async function signOut(): Promise<boolean> {
        setIsBusy(true);

        const { failure } = await send('DELETE', devicesPath(readerId, target === 'others' ? undefined : target.id));

        setIsBusy(false);

        // This session is over, or somebody else's now: useListWrite is already leaving the page.
        if (failure?.status === 401)
            return false;

        if (failure && failure.code !== 'device_not_found' && !(target !== 'others' && isSignedOut(client, target.id))) {
            const message = failureMessage(failure, {});

            if (hasLeft()) {
                show({ tone: 'error', lead, message });
            } else {
                setError(message);
                announce(`${lead}. ${message}`);
            }

            return false;
        }

        setError(null);
        markSignedOut(client, target);

        return true;
    }

    return { signOut, isBusy, error };
}

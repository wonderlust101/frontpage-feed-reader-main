'use client';

// Signing out one device, or all but this one. A device already signed out elsewhere (404) counts; a failure is said here
// and aloud, or in a toast once the page was left.

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { failureMessage } from '@/lib/failure-message';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { DEVICES_ONLY } from '@/lib/query/keys';
import { markSignedOut, type SignOutTarget } from '../_lib/devices-query';
import { useHasLeft } from './use-has-left';
import { useSaySlow } from './use-say-slow';

// `lead`: what failed, naming the device, for the toast and the screen reader.
export function useSignOutDevices(target: SignOutTarget, lead: string) {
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

        const { failure } = await send('DELETE', target === 'others' ? '/api/devices' : `/api/devices/${target.id}`);

        setIsBusy(false);

        // This session is over: useListWrite is already leaving the page.
        if (failure?.status === 401)
            return false;

        if (failure && failure.code !== 'device_not_found') {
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

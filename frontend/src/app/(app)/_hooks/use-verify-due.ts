// Whether the reader still has the "Verify your email" notice to close, and whether they have had it yet (see dueHint).

import type { SessionUser } from '@frontpage/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { isVerifyDismissedInBrowser } from '@/features/auth/verify-dismissed';
import type { VerifyNotice } from '@/features/hints/due-hint';
import { useSeen } from '@/features/preferences/hooks/use-seen';
import { subscribeToNothing } from '@/lib/hooks/use-is-hydrated';
import { sessionUserKey } from '@/lib/query/keys';
import { useTourState } from '../_lib/tour-store';

export function useVerifyDue(): VerifyNotice | null {
    const verifyFor = useTourState((state) => state.verifyFor);
    const notice = useTourState((state) => state.verifyNotice);
    const isAnsweredNow = useTourState((state) => state.ended.includes('tour-front-page'));
    const { has } = useSeen();
    // Only what this tab has saved, never asked for: changing the email in Settings verifies it without a new page load.
    const { data: saved } = useQuery<SessionUser>({ queryKey: sessionUserKey(verifyFor ?? ''), queryFn: skipToken });
    // Read again on every render: nothing tells that a cookie changed.
    const isDismissed = useSyncExternalStore(subscribeToNothing, () => verifyFor !== null && isVerifyDismissedInBrowser(verifyFor), () => false);

    // A page Next kept is drawn again as it shows, so what was decided meanwhile is there from its first frame.
    usePathname();

    if (verifyFor === null || saved?.emailVerified || isDismissed)
        return null;

    // The front page's offer was answered on an earlier visit: the notice counts as had, though it stands on the front page
    // alone and the reader may not have been there since.
    return notice ?? (has('tour-front-page') && !isAnsweredNow ? 'up' : 'new');
}

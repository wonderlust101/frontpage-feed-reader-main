'use client';

// The tour's note on top of Subscriptions. Its offer waits for the email notice, and isn't made to a reader who came to do a
// job; a tour left halfway is offered again either way.

import { TourNote } from '../../../_components/tour-note';
import { useVerifyDue } from '../../../_hooks/use-verify-due';
import { useTourState } from '../../../_lib/tour-store';
import { useHasJob } from '../_hooks/use-has-job';

// `hasJob`: false where the address isn't known yet, so the note's place is kept while the page loads.
export function TourOffer({ hasJob }: { hasJob: boolean }) {
    const isLeft = useTourState((state) => state.tour.kind === 'paused');
    const isVerifyDue = useVerifyDue();

    return !isVerifyDue && (isLeft || !hasJob) && <TourNote page="subscriptions" />;
}

export function ArrivedOffer() {
    return <TourOffer hasJob={useHasJob()} />;
}

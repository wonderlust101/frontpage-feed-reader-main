'use client';

// The tour's note on top of Subscriptions, for a reader who didn't come to do a job.

import { TourNote } from '../../../_components/tour-note';
import { useHasJob } from '../_hooks/use-has-job';

export function TourOffer() {
    return <TourNote page="subscriptions" hasJob={useHasJob()} />;
}

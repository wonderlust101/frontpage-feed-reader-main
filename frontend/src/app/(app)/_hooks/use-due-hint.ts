// What a page of the tour has to show right now, as dueHint decides.

import { useQuery } from '@tanstack/react-query';
import { dueHint, type DueHint } from '@/features/hints/due-hint';
import { HINT_OF, TOUR_STEPS, type TourPage } from '@/features/hints/tour-steps';
import { useLibrarySource } from '../_lib/library-source';
import { useTour } from './use-tour';
import { useVerifyDue } from './use-verify-due';

// What a page is taken to have until it has settled.
export const EVERY_CONTROL: readonly string[] = Object.values(TOUR_STEPS).flat().map((step) => step.target);

interface Page {
    page: TourPage;
    hasJob?: boolean;
    controls?: readonly string[] | null;
}

export function useDueHint({ page, hasJob, controls }: Page): DueHint | null {
    const { subscriptions } = useLibrarySource();
    const { data } = useQuery(subscriptions);
    const { tour, isSeen } = useTour();
    const verify = useVerifyDue();
    const seen = isSeen(HINT_OF[page]) ? [HINT_OF[page]] : [];

    return dueHint({ verify, tour, seen, page, feeds: data?.subscriptions.length ?? 0, controls: controls ?? EVERY_CONTROL, hasJob });
}

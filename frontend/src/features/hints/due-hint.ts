// The one place that decides who shows, so there are never two at once. A tour under way goes first, as the reader asked
// for it; then the email notice, before anything the app brings up by itself.

import type { Hint } from '@frontpage/shared';
import { stepsLeft, type TourState } from './tour-state';
import { HINT_OF, type HintPage, type TourPage } from './tour-steps';

export type DueHint = 'verify' | 'tour' | 'resume' | 'offer' | 'tip';

interface HintMoment {
    // The "Verify your email" notice is up.
    verify: boolean;
    tour: TourState;
    seen: readonly Hint[];
    page: HintPage;
    // How many feeds the reader follows.
    feeds: number;
    // The `data-tour` names on the page right now.
    controls: readonly string[];
    // The reader came to Subscriptions to do something ("Move Feeds Here", a feed's own link), so its tour isn't offered.
    hasJob?: boolean;
}

// How many feeds a page's tour needs to have something to show.
export const FEEDS_NEEDED: Record<TourPage, number> = { 'front-page': 1, article: 0, subscriptions: 2 };

export function dueHint({ verify, tour, seen, page, feeds, controls, hasJob }: HintMoment): DueHint | null {
    if (tour.kind !== 'idle' && tour.kind !== 'paused')
        return 'tour';

    if (verify)
        return 'verify';

    if (tour.kind === 'paused' && tour.page === page)
        return stepsLeft(page, tour.step, controls).length > 0 ? 'resume' : null;

    if (seen.includes(HINT_OF[page]))
        return null;

    if (!isTourPage(page))
        return 'tip';

    if (page === 'subscriptions' && hasJob)
        return null;

    // A tour left halfway waits on its own page; until it is finished or ended, no other one is offered.
    const canOffer = tour.kind === 'idle' && feeds >= FEEDS_NEEDED[page] && stepsLeft(page, 0, controls).length > 0;

    return canOffer ? 'offer' : null;
}

function isTourPage(page: HintPage): page is TourPage {
    return page in FEEDS_NEEDED;
}

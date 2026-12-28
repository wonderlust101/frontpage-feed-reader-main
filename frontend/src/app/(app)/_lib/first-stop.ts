// Where a signed-in reader's front page leads: a new one to the welcome, once. When an answer is missing nobody is sent
// anywhere, so a reader who has feeds never sees the welcome by mistake.

import type { PreferencesResponse, SubscriptionListResponse } from '@frontpage/shared';
import { READER_HOME, WELCOME_PAGE } from '@/lib/routes';

type FirstStop = typeof READER_HOME | typeof WELCOME_PAGE;

export function firstStop(preferences: PreferencesResponse | null, subscriptions: SubscriptionListResponse | null): FirstStop {
    const hasNoFeeds = subscriptions?.subscriptions.length === 0;
    // An older API doesn't say what was seen.
    const isUnseen = preferences?.preferences.seen?.includes('welcome') === false;

    return hasNoFeeds && isUnseen ? WELCOME_PAGE : READER_HOME;
}

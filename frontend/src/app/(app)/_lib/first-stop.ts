// Where a signed-in reader's front page leads: a new one to the welcome, once. When an answer is missing nobody is sent
// anywhere, so a reader who has feeds never sees the welcome by mistake.

import type { PreferencesResponse, SubscriptionListResponse } from '@frontpage/shared';
import { READER_HOME, WELCOME_PAGE } from '@/lib/routes';

type FirstStop = typeof READER_HOME | typeof WELCOME_PAGE;

export async function firstStop(preferences: PreferencesResponse | null, readOwn: () => Promise<SubscriptionListResponse | null>): Promise<FirstStop> {
    // Only a welcome known to be unseen can be due: an older API doesn't say what was seen.
    if (preferences?.preferences.seen?.includes('welcome') !== false)
        return READER_HOME;

    return (await readOwn())?.subscriptions.length === 0 ? WELCOME_PAGE : READER_HOME;
}

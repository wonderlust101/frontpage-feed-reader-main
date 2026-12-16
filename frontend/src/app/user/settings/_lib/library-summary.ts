// What the library holds, as Settings counts it on the home's Subscriptions tile and the Subscriptions header.

import type { Subscription } from '@frontpage/shared';
import { needsAttention } from '../../_lib/feed-status';

export interface LibrarySummary {
    feeds: number;
    categories: number;
    attention: number;
}

export function librarySummary(subscriptions: readonly Subscription[], categories: readonly { id: string }[]): LibrarySummary {
    return { feeds: subscriptions.length, categories: categories.length, attention: subscriptions.filter(needsAttention).length };
}

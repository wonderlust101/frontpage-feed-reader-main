'use client';

// Subscriptions' live line on Settings' home, from the lists the shell already has: what the library holds and how many
// feeds need attention (the tile is the link). Empty until both lists are in (the tile reserves the line), then fades in.

import { useState } from 'react';
import { NO_FOCUS, useScreenLibrary } from '../../_lib/shared-library';
import { librarySummary } from '../_lib/library-summary';
import { plural } from '../_lib/plural';
import { AttentionNote } from './attention-link';

export function SubscriptionsStatus() {
    const { categories, subscriptions } = useScreenLibrary(NO_FOCUS);
    const isReady = categories.state.status === 'ready' && subscriptions.state.status === 'ready';
    // Only a status that had to wait lands (data-lands); one already cached arrives with the page.
    const [hasWaited] = useState(!isReady);

    if (categories.state.status !== 'ready' || subscriptions.state.status !== 'ready')
        return null;

    const { feeds, categories: categoryCount, attention } = librarySummary(subscriptions.state.subscriptions, categories.state.categories);

    return (
        <span data-lands={hasWaited ? '' : undefined} className="inline-block">
            {/* Each "·" keeps to the word before it, so a wrapped line never starts with one. */}
            {feeds === 0 && categoryCount === 0 ? 'No feeds or categories yet' : `${feeds === 0 ? 'No feeds yet' : plural(feeds, 'feed', 'feeds')}\u00a0· ${plural(categoryCount, 'category', 'categories')}`}
            {attention.count > 0 && (
                <>
                    {'\u00a0· '}
                    <AttentionNote attention={attention} />
                </>
            )}
        </span>
    );
}

'use client';

// Subscriptions' live line on Settings' home: what the library holds, and how many feeds need attention, from the lists
// the shell already has. Empty until both lists are in (the tile reserves the line), then the status fades in.

import { useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { attentionLabel } from '../../_lib/feed-status';
import { NO_FOCUS, useScreenLibrary } from '../../_lib/shared-library';
import { librarySummary } from '../_lib/library-summary';
import { plural } from '../_lib/plural';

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
            {feeds === 0 ? 'No feeds yet' : plural(feeds, 'feed', 'feeds')} · {plural(categoryCount, 'category', 'categories')}
            {attention > 0 && (
                <>
                    {' '}
                    ·{' '}
                    <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-warning">
                        <Icon name="info" size="inline" />
                        {attentionLabel(attention)}
                    </span>
                </>
            )}
        </span>
    );
}

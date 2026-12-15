'use client';

// Subscriptions' line on Settings' home: what the library holds, and how many feeds need attention, from the lists the
// shell already has. Until both lists are in, the section's own description holds the line, and the status fades in.

import { useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { attentionLabel, needsAttention } from '../../_lib/feed-status';
import { NO_FOCUS, useScreenLibrary } from '../../_lib/shared-library';
import { plural } from '../_lib/plural';

export function SubscriptionsStatus({ description }: { description: string }) {
    const { categories, subscriptions } = useScreenLibrary(NO_FOCUS);
    const isReady = categories.state.status === 'ready' && subscriptions.state.status === 'ready';
    // Only a status that replaces the description lands (data-lands); one already cached arrives with the page.
    const [hasWaited] = useState(!isReady);

    if (categories.state.status !== 'ready' || subscriptions.state.status !== 'ready')
        return description;

    const feeds = subscriptions.state.subscriptions;
    const attention = feeds.filter(needsAttention).length;

    return (
        <span data-lands={hasWaited ? '' : undefined} className="block">
            {feeds.length === 0 ? 'No feeds yet' : plural(feeds.length, 'feed', 'feeds')} · {plural(categories.state.categories.length, 'category', 'categories')}
            {attention > 0 && (
                <>
                    {' '}
                    ·{' '}
                    <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-error">
                        <Icon name="error" size="inline" />
                        {attentionLabel(attention)}
                    </span>
                </>
            )}
        </span>
    );
}

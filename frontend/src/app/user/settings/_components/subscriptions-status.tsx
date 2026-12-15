'use client';

// Subscriptions' line on Settings' home: what the library holds, and how many feeds need attention, from the lists the
// shell already has. Until both lists are in, the section's own description holds the line.

import { Icon } from '@/components/ui/icon';
import { attentionLabel, needsAttention } from '../../_lib/feed-status';
import { NO_FOCUS, useScreenLibrary } from '../../_lib/shared-library';
import { plural } from '../_lib/plural';

export function SubscriptionsStatus({ description }: { description: string }) {
    const { categories, subscriptions } = useScreenLibrary(NO_FOCUS);

    if (categories.state.status !== 'ready' || subscriptions.state.status !== 'ready')
        return description;

    const feeds = subscriptions.state.subscriptions;
    const attention = feeds.filter(needsAttention).length;

    return (
        <>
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
        </>
    );
}

// A quiet feed's note over its articles: since when, that nothing is broken, and the feed's place in Settings.

import { QUIET_ACTION, QuietBar } from '@/components/feedback/quiet-bar';
import { TextLink } from '@/components/ui/text-link';
import type { ItemScope } from '@/features/items/items-query';
import { subscriptionFeedHref } from '@/lib/routes';
import { useNewestArticle } from '../_hooks/use-newest-article';
import { LocalTime } from './local-time';

export function QuietNote({ subscriptionId, scope }: { subscriptionId: string; scope: ItemScope }) {
    const newest = useNewestArticle(scope);

    return (
        <QuietBar
            icon="feed"
            title={newest ? <>Quiet since <LocalTime iso={newest} style="long-day" />.</> : 'Quiet lately.'}
            action={<TextLink href={subscriptionFeedHref(subscriptionId)} className={QUIET_ACTION}>Manage in Settings</TextLink>}
            className="mt-4 mb-5"
        >
            Nothing’s broken, and we’ll keep checking.
        </QuietBar>
    );
}

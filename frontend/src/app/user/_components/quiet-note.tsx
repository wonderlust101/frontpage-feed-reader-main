// A quiet feed's note over its articles, in the offline strip's slim shape with a warning spine: nothing is broken, the
// site just hasn't posted, and the feed's place in Settings.

import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { subscriptionFeedHref } from '@/lib/routes';
import type { FeedStatus } from '../_lib/feed-status';

export function QuietNote({ subscriptionId, status }: { subscriptionId: string; status: FeedStatus }) {
    return (
        <div className="@container my-4">
            <div className="flex flex-col gap-x-6 gap-y-1 rounded-panel border border-l-4 border-rule-soft border-l-warning bg-ground px-4 py-2 @min-[34em]:flex-row @min-[34em]:items-center @min-[34em]:pl-5">
                <p className="flex flex-1 items-start gap-3 py-1 text-ui">
                    {/* The quiet mark keeps the meaning when forced colours drop the warning tone. */}
                    <span className="flex h-[1.5em] items-center text-warning">
                        <Icon name="quiet" />
                    </span>
                    <span>
                        <strong className="font-semibold">Nothing is broken.</strong> <span className="text-ink-2">{status.what}</span>
                    </span>
                </p>
                <TextLink standalone href={subscriptionFeedHref(subscriptionId)} className="self-start pl-8 @min-[34em]:self-auto @min-[34em]:pl-0">
                    Manage in Settings
                </TextLink>
            </div>
        </div>
    );
}

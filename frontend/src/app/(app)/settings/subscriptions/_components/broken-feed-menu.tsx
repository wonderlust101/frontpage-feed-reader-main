'use client';

// A broken feed's ⋯ in Settings leads with its problem box's fixes (Check Again, Find New Address…), the first saying why it broke
// (touch and keys get no tooltip), then the box itself (See what's wrong). Retry answers in a toast: the row has no box.

import type { Subscription } from '@frontpage/shared';
import { use, type ComponentProps } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { RowAction } from '@/components/ui/row-actions';
import { FeedRowMenu } from '@/features/subscriptions/components/feed-row-menu';
import { readerFeedHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import { AddFeedContext } from '../../../_components/add-feed';
import { useRetryFeed, type RetryOutcome } from '../../../_hooks/use-retry-feed';
import { retryWaitMessage, type FeedStatus } from '../../../_lib/feed-status';

type BrokenFeedMenuProps = ComponentProps<typeof FeedRowMenu> & { subscription: Subscription; status: FeedStatus };

export function BrokenFeedMenu({ subscription, status, ...menu }: BrokenFeedMenuProps) {
    const toasts = useFeedbackActions();
    const openAddFeed = use(AddFeedContext);
    const { state, retry } = useRetryFeed(subscription.id, report);

    function report(outcome: RetryOutcome) {
        if (outcome.kind === 'back') {
            // A plain check: the healthy mark's circled one doubles the toast's round sticker.
            toasts.show({ tone: 'done', icon: 'mark-read', lead: 'Feed is back', name: subscription.title });
        } else if (outcome.kind === 'still-failing') {
            toasts.show({ tone: 'error', label: 'Didn’t Load', lead: 'Still a no-show', name: subscription.title, onRetry: () => void retry() });
        } else {
            toasts.show({ tone: 'error', label: 'Didn’t Load', lead: "Couldn't check the feed", name: subscription.title, message: retryWaitMessage(outcome.reason) });
        }
    }

    const addNewAddress: RowAction = {
        kind: 'item',
        key: 'new-address',
        icon: 'website',
        label: 'Find New Address…',
        opensDialog: true,
        onSelect: () =>
            openAddFeed({
                categoryId: subscription.categoryId,
                address: isWebUrl(subscription.siteUrl) ? subscription.siteUrl : '',
                replaces: { subscriptionId: subscription.id, title: subscription.title },
            }),
    };
    const isBusy = state.kind === 'retrying' || state.kind === 'waiting';
    const retryItem: RowAction = { kind: 'item', key: 'retry', icon: 'refresh', label: state.kind === 'retrying' ? 'Checking…' : 'Check Again', disabled: isBusy, onSelect: () => void retry() };
    const [first, ...rest] = [...(status.offersRetry ? [retryItem] : []), ...(status.offersNewAddress ? [addNewAddress] : [])];
    const fixes: RowAction[] = [
        ...(first?.kind === 'item' ? [{ ...first, hint: status.what }, ...rest] : []),
        { kind: 'link', key: 'problem', icon: 'info', label: "See What's Wrong", href: readerFeedHref(subscription.slug) },
    ];

    return <FeedRowMenu {...menu} fixes={fixes} />;
}

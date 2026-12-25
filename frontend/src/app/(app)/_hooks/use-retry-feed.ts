'use client';

// Retry for a broken feed: what the retry is doing, for the feed's problem box, and how to start one.

import type { Subscription, SubscriptionResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { readerSubscriptionsReducer } from '@/features/subscriptions/reader-subscriptions';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { failureMessage } from '@/lib/failure-message';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { reloadList } from '@/lib/query/client';
import { ITEM_COUNTS_KEY, ITEMS_KEY, SUBSCRIPTIONS_KEY, SUBSCRIPTIONS_ONLY } from '@/lib/query/keys';
import type { RetryWaitReason } from '../_lib/feed-status';

export type RetryState =
    | { kind: 'idle' }
    | { kind: 'retrying' }
    | { kind: 'still-failing'; triedAt: string }
    // 429: Retry stays off until `until` (a ms timestamp); `reason` says whose limit it was.
    | { kind: 'waiting'; until: number; reason: RetryWaitReason }
    | { kind: 'recovered' };

export interface RetryControl {
    state: RetryState;
    retry: () => Promise<void>;
    // Closes "This Feed Is Back".
    dismiss: () => void;
}

// How a retry ended, for a caller with no problem box to show it (Settings' rows).
export type RetryOutcome = { kind: 'back' } | { kind: 'still-failing' } | { kind: 'waiting'; reason: RetryWaitReason };

// The backend may wait 5 s for the feed's host, then 10 s for the feed itself.
const RETRY_TIMEOUT_MS = 20_000;

// A 429 without Retry-After waits this long.
const DEFAULT_WAIT_SECONDS = 60;

// A busy feed host always asks for 5 seconds; the reader's own limit asks for anything from 1 to 600.
const BUSY_SITE_SECONDS = 5;

const IDLE: RetryState = { kind: 'idle' };

// The state is the page's own, so it survives the page being hidden and shown again. `report`, where given, is told how
// each retry ended in place of the box's live line and the "This feed is back." announcement.
export function useRetryFeed(subscriptionId: string, report?: (outcome: RetryOutcome) => void): RetryControl {
    const client = useQueryClient();
    const router = useRouter();
    const toasts = useFeedbackActions();
    const send = useListWrite(SUBSCRIPTIONS_ONLY);
    const [state, setState] = useState<RetryState>(IDLE);
    // A press while a retry runs (the toast's Try again included) sends nothing: one POST at a time.
    const inFlight = useRef(false);

    // Working means no error left, even when the feed is stale: it works, it's just quiet.
    function settle(subscription: Subscription) {
        if (subscription.lastError === null) {
            // Every article list, this feed's included: bylines elsewhere show its health.
            void reloadList(client, ITEMS_KEY);
            void reloadList(client, ITEM_COUNTS_KEY);
            setState({ kind: 'recovered' });

            if (report) {
                report({ kind: 'back' });
            } else {
                toasts.announce('This feed is back.');
            }

            return;
        }

        // The box's live Retry line says so; announcing it too would read it twice.
        setState({ kind: 'still-failing', triedAt: subscription.lastFetchedAt ?? new Date().toISOString() });
        report?.({ kind: 'still-failing' });
    }

    // Too many retries, by this reader or at the feed's host: Retry stays off for as long as the API asked.
    function wait(retryAfterSeconds: number | undefined) {
        const seconds = retryAfterSeconds ?? DEFAULT_WAIT_SECONDS;
        const reason = seconds > BUSY_SITE_SECONDS ? 'limit' : 'busy';
        const until = Date.now() + seconds * 1000;

        setState({ kind: 'waiting', until, reason });
        report?.({ kind: 'waiting', reason });
        // The box also checks the clock, for a timer a hidden tab ran late. Only this wait's own timer ends it.
        setTimeout(() => setState((current) => (current.kind === 'waiting' && current.until === until ? IDLE : current)), seconds * 1000);
    }

    // Unsubscribed in another tab: the page's notFound() says so.
    async function gone() {
        await reloadList(client, SUBSCRIPTIONS_KEY);
        router.refresh();
    }

    async function attempt() {
        setState({ kind: 'retrying' });

        const { data, failure } = await send<SubscriptionResponse>('POST', `/api/subscriptions/${subscriptionId}/retry`, undefined, { timeoutMs: RETRY_TIMEOUT_MS });

        if (data) {
            client.setQueryData(subscriptionsQuery.queryKey, (list) => list && readerSubscriptionsReducer(list, { type: 'retried', subscription: data.subscription }));
            settle(data.subscription);

            return;
        }

        if (failure.status === 429)
            return wait(failure.retryAfterSeconds);

        // The browser gave up first, but the server may have finished: its list says how the retry went. Retry stays busy
        // until it does.
        if (failure.status === 0 && !failure.offline) {
            await reloadList(client, SUBSCRIPTIONS_KEY);

            const isFresh = client.getQueryState(SUBSCRIPTIONS_KEY)?.isInvalidated === false;
            const entry = client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.find((candidate) => candidate.id === subscriptionId);

            if (isFresh && entry)
                return settle(entry);

            if (isFresh) {
                setState(IDLE);

                return router.refresh();
            }
        }

        setState(IDLE);

        if (failure.status === 404)
            return gone();

        toasts.fail(failure, { label: 'Didn’t Load', lead: "Couldn't check the feed", reason: failureMessage(failure, {}), retry: () => void retry() });
    }

    const retry = async () => {
        if (inFlight.current)
            return;

        inFlight.current = true;

        try {
            await attempt();
        } finally {
            inFlight.current = false;
        }
    };

    return { state, retry, dismiss: () => setState(IDLE) };
}

'use client';

// The welcome with what it saves: the picks in this browser, the feeds the reader follows, and that they have seen it. It
// leaves for the front page once that has its list, so the page never shows empty first.

import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { redirect, useRouter } from 'next/navigation';
import { useState } from 'react';
import { itemsQuery } from '@/features/items/items-query';
import { readUnreadOnlyCookie } from '@/features/items/unread-only';
import { useSeen } from '@/features/preferences/hooks/use-seen';
import { useCatalogueFollows } from '@/features/subscriptions/hooks/use-catalogue-follows';
import { subscriptionErrorMessage } from '@/features/subscriptions/subscription-errors';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import { Welcome, type WelcomeFailure } from '@/features/welcome/components/welcome';
import { openFrontPage } from '@/features/welcome/front-page-opening';
import type { Picks } from '@/features/welcome/picks';
import { clearPicks, readOwnPicks, writePicks } from '@/features/welcome/picks-cookie';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { reloadCounts } from '@/lib/query/client';
import { ITEMS_KEY } from '@/lib/query/keys';
import { READER_HOME } from '@/lib/routes';
import { useFollowStore } from '../../_lib/follow-store';
import type { WelcomeDiscover } from '@/features/welcome/welcome-discover';

interface WelcomeScreenProps {
    userId: string;
    readerName: string;
    discover: WelcomeDiscover | null;
    startingPicks: Picks;
}

// The front page can load the rest itself.
const LONGEST_WAIT_MS = 3000;

export function WelcomeScreen({ userId, readerName, discover, startingPicks }: WelcomeScreenProps) {
    const router = useRouter();
    const client = useQueryClient();
    const { mark } = useSeen();
    const { follow } = useCatalogueFollows(client);
    const follows = useFollowStore();
    // Back after Follow: Next draws this page from memory, without asking the server where the reader belongs.
    const [hadFeeds] = useState(() => (client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.length ?? 0) > 0);

    if (hadFeeds)
        redirect(READER_HOME);

    async function followAll(feedIds: string[]): Promise<WelcomeFailure | null> {
        const { data, failure } = await follow(feedIds);

        if (failure)
            return problem('Couldn’t Follow Those Feeds', failure, subscriptionErrorMessage(failure));

        follows.getState().actions.followed(data);
        document.cookie = clearPicks();
        // A "seen" that can't be saved does no harm: with feeds, the welcome isn't due.
        await atMost(LONGEST_WAIT_MS, [readFrontPage(client), mark('welcome')]);
        router.replace(READER_HOME, { transitionTypes: openFrontPage() });

        return null;
    }

    async function skip(): Promise<WelcomeFailure | null> {
        const failure = await mark('welcome');

        if (failure)
            return problem('Couldn’t Skip the Welcome', failure, failureMessage(failure, {}));

        router.push(READER_HOME);

        return null;
    }

    return (
        <Welcome
            readerName={readerName}
            discover={discover}
            startingPicks={readOwnPicks(userId) ?? startingPicks}
            onPicksChange={(picks) => {
                document.cookie = writePicks(picks, userId);
            }}
            onFollow={followAll}
            onSkip={skip}
        />
    );
}

// None when the session has ended: the reader is on the way to sign in.
function problem(title: string, failure: RequestFailure, reason: string): WelcomeFailure | null {
    return failure.status === 401 ? null : { title, reason };
}

// The sidebar's categories and the list's first page. An empty list from before, after Skip, goes first.
async function readFrontPage(client: QueryClient): Promise<void> {
    client.removeQueries({ queryKey: ITEMS_KEY });

    await Promise.all([reloadCounts(client), client.prefetchInfiniteQuery(itemsQuery({ kind: 'all' }, null, readUnreadOnlyCookie()))]);
}

async function atMost(ms: number, tasks: Promise<unknown>[]): Promise<void> {
    await Promise.race([Promise.all(tasks), new Promise((resolve) => setTimeout(resolve, ms))]);
}

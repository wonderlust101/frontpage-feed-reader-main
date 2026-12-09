// An article read in a feed's list, with its neighbours there. The feed check (the reader's subscriptions, shared with
// the shell) runs beside the article's read; a feed they don't follow is not found.

import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { Suspense } from 'react';
import { readItem } from '@/features/items/items-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { READER_FRAME, ReaderRoute } from '../../../../_components/reader-route';

type Props = PageProps<'/user/f/[feedId]/a/[itemId]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { feedId, itemId } = await params;

    return { title: (await readItem('feed', feedId, itemId))?.item.title ?? 'Article not found' };
}

export default function FeedArticlePage({ params }: Props) {
    return (
        <div className={READER_FRAME}>
            <Suspense>
                <FeedArticle params={params} />
            </Suspense>
        </div>
    );
}

async function FeedArticle({ params }: Pick<Props, 'params'>) {
    const { feedId, itemId } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    const response = readItem('feed', feedId, itemId);
    const isTheirs = readSubscriptions().then((subscriptions) => {
        // The API didn't answer: error.tsx says so, rather than calling a followed feed missing.
        if (!subscriptions)
            throw new Error('Subscriptions could not be read');

        return subscriptions.subscriptions.some((entry) => entry.feedId === feedId);
    });

    return <ReaderRoute scope={{ kind: 'feed', id: feedId }} itemId={itemId} response={response} isTheirs={isTheirs} />;
}

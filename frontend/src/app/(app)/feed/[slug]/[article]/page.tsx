// An article read in a feed's list, by the feed's slug and the article's short id, with its neighbours there. The feed
// comes from the reader's subscriptions or the guest catalogue; one they don't follow is not found.

import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { Suspense } from 'react';
import { stateTitle } from '@/components/feedback/state-page';
import { readVisitor } from '@/features/auth/read-visitor';
import { readGuestFeedAt, readGuestItem } from '@/features/guest/guest-server';
import type { ItemScope } from '@/features/items/items-query';
import { readItem } from '@/features/items/items-server';
import { readFeedAt } from '@/features/subscriptions/subscriptions-server';
import { readerArticleHref } from '@/lib/routes';
import { GuestReaderRoute, READER_FRAME, ReaderRoute } from '../../../_components/reader-route';

type Props = PageProps<'/feed/[slug]/[article]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug, article } = await params;
    const isGuest = (await readVisitor()) === 'guest';
    // A failed read leaves the page itself to show the error.
    const scope = await feedScope(slug, isGuest).catch(() => null);
    const response = scope && (await (isGuest ? readGuestItem(scope, article) : readItem('feed', scope.id, article)).catch(() => null));

    return { title: response?.item.shortId === article ? response.item.title : stateTitle('missing', 'article') };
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
    const { slug, article } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    const isGuest = (await readVisitor()) === 'guest';
    const scope = feedScope(slug, isGuest);

    if (isGuest)
        return <GuestReaderRoute href={readerArticleHref({ kind: 'feed', slug }, article)} scope={scope} shortId={article} />;

    const response = scope.then((found) => found && readItem('feed', found.id, article));

    return <ReaderRoute href={readerArticleHref({ kind: 'feed', slug }, article)} scope={scope} shortId={article} response={response} />;
}

// The feed the address names: a catalogue feed for a guest, else one the reader follows.
async function feedScope(slug: string, isGuest: boolean): Promise<Extract<ItemScope, { kind: 'feed' }> | null> {
    if (isGuest) {
        const feed = await readGuestFeedAt(slug);

        return feed && { kind: 'feed', id: feed.id, slug };
    }

    const feed = await readFeedAt(slug);

    return feed && { kind: 'feed', id: feed.feedId, slug };
}

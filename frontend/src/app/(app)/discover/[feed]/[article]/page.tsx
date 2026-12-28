// An article of a catalogue feed, opened from Discover, whether or not the reader follows the feed. The page is a signed-in
// reader's; what it reads is the public catalogue's.

import { SHORT_ID_PATTERN } from '@frontpage/shared';
import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { stateTitle } from '@/components/feedback/state-page';
import { requireUser } from '@/features/auth/require-user';
import { readGuestFeedAt, readGuestFirstPage, readGuestItem, readGuestWeekCount } from '@/features/guest/guest-server';
import { discoverArticleHref } from '@/lib/routes';
import { READER_FRAME } from '../../../_components/reader-route';
import { paceOf } from '../../../_lib/pace';
import { DiscoverLoading, UnfollowedReader } from '../../_components/unfollowed-reader';

type Props = PageProps<'/discover/[feed]/[article]'>;

const MORE_SHOWN = 3;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { feed: slug, article } = await params;
    // A failed read leaves the page itself to show the error.
    const feed = await readGuestFeedAt(slug).catch(() => null);
    const response = feed && (await readGuestItem({ kind: 'feed', id: feed.id }, article).catch(() => null));

    const isThisFeeds = response?.item.shortId === article && response.item.feed.id === feed?.id;

    return { title: isThisFeeds ? response.item.title : stateTitle('missing', 'article') };
}

export default function DiscoverArticlePage({ params }: Props) {
    return (
        <div className={READER_FRAME}>
            <Suspense>
                <DiscoverArticle params={params} />
            </Suspense>
        </div>
    );
}

async function DiscoverArticle({ params }: Pick<Props, 'params'>) {
    const { feed, article } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    return (
        <Suspense fallback={<DiscoverLoading shortId={article} />}>
            <CheckedArticle slug={feed} shortId={article} />
        </Suspense>
    );
}

async function CheckedArticle({ slug, shortId }: { slug: string; shortId: string }) {
    await requireUser(discoverArticleHref(slug, shortId));

    if (!SHORT_ID_PATTERN.test(shortId))
        notFound();

    const feed = await readGuestFeedAt(slug);

    if (!feed)
        notFound();

    const scope = { kind: 'feed', id: feed.id } as const;
    const [response, lastWeek, list] = await Promise.all([
        // A read the API couldn't answer goes to the browser to try again, as in the reader's lists.
        readGuestItem(scope, shortId).catch(() => undefined),
        // The page does without these two.
        readGuestWeekCount(feed.id).catch(() => null),
        readGuestFirstPage(scope).catch(() => null),
    ]);
    const more = list?.items.filter((item) => item.shortId !== shortId).slice(0, MORE_SHOWN) ?? [];

    // The API finds an article whichever feed the address names, but Follow must stand beside its own feed.
    if (response && (response.item.shortId !== shortId || response.item.feed.id !== feed.id))
        notFound();

    const pace = lastWeek === null ? null : paceOf(lastWeek);

    return <UnfollowedReader feed={feed} shortId={shortId} response={Promise.resolve(response)} pace={pace} more={more} />;
}

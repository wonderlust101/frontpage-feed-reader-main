// A feed's own page and its articles, as a category page is. The feed comes from the reader's subscriptions (read once per
// request, shared with the shell) or the guest catalogue's feeds, so a feed that isn't there is not found.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import { readCategories } from '@/features/categories/categories-server';
import { findGuestCategory, guestCategoryColor } from '@/features/categories/guest-categories';
import { readGuestFeeds, readGuestFirstPage } from '@/features/guest/guest-server';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { readerFeedHref } from '@/lib/routes';
import { GuestListPage } from '../../_components/guest-list-page';
import { ReaderListPage } from '../../_components/reader-list-page';

export async function generateMetadata({ params }: PageProps<'/f/[feedId]'>): Promise<Metadata> {
    const { feedId } = await params;

    // A failed read leaves the page itself to show the error.
    if ((await readVisitor()) === 'guest')
        return { title: (await readGuestFeeds().catch(() => null))?.feeds.find((entry) => entry.id === feedId)?.title ?? 'Feed not found' };

    const feed = (await readSubscriptions())?.subscriptions.find((entry) => entry.feedId === feedId);

    return { title: feed?.title ?? 'Feed not found' };
}

export default function FeedPage({ params }: PageProps<'/f/[feedId]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <FeedItems params={params} />
            </Suspense>
        </div>
    );
}

async function FeedItems({ params }: Pick<PageProps<'/f/[feedId]'>, 'params'>) {
    const { feedId } = await params;

    if ((await readVisitor()) === 'guest') {
        // A failed read of the feeds throws to the error page (FR-10), rather than calling a catalogue feed missing.
        const feed = (await readGuestFeeds()).feeds.find((entry) => entry.id === feedId);

        if (!feed)
            notFound();

        const scope = { kind: 'feed', id: feedId } as const;
        const category = findGuestCategory(feed.categoryId);
        const unreadOnly = await readUnreadOnly();

        // With Unread only, the server can't know the device's read marks: the browser fills the skeleton in.
        const firstPage = unreadOnly ? Promise.resolve(null) : readGuestFirstPage(scope);
        const color = category ? guestCategoryColor(category) : NO_FIELD.color;

        return <GuestListPage scope={scope} title={feed.title} color={color} firstPage={firstPage} unreadOnly={unreadOnly} />;
    }

    const firstPage = readFirstPage('feed', feedId);
    const [, subscriptions, categories] = await Promise.all([requireUser(readerFeedHref(feedId)), readSubscriptions(), readCategories()]);

    // The API didn't answer: error.tsx says so, rather than calling a followed feed missing.
    if (!subscriptions)
        throw new Error('Subscriptions could not be read');

    const feed = subscriptions.subscriptions.find((entry) => entry.feedId === feedId);

    if (!feed)
        notFound();

    const category = categories?.categories.find((entry) => entry.id === feed.categoryId);

    return <ReaderListPage scope={{ kind: 'feed', id: feedId }} title={feed.title} color={fieldOrNone(category?.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

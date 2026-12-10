// A feed's own page and its articles, as a category page is. The feed comes from the reader's subscriptions, read once
// per request and shared with the shell, so a feed they don't follow is not found.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategories } from '@/features/categories/categories-server';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { readerFeedHref } from '@/lib/routes';
import { ListPage } from '../../_components/list-page';

export async function generateMetadata({ params }: PageProps<'/user/f/[feedId]'>): Promise<Metadata> {
    const { feedId } = await params;
    const feed = (await readSubscriptions())?.subscriptions.find((entry) => entry.feedId === feedId);

    return { title: feed?.title ?? 'Feed not found' };
}

export default function UserFeedPage({ params }: PageProps<'/user/f/[feedId]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <UserFeed params={params} />
            </Suspense>
        </div>
    );
}

async function UserFeed({ params }: Pick<PageProps<'/user/f/[feedId]'>, 'params'>) {
    const { feedId } = await params;
    const firstPage = readFirstPage('feed', feedId);
    const [, subscriptions, categories] = await Promise.all([requireUser(readerFeedHref(feedId)), readSubscriptions(), readCategories()]);

    // The API didn't answer: error.tsx says so, rather than calling a followed feed missing.
    if (!subscriptions)
        throw new Error('Subscriptions could not be read');

    const feed = subscriptions.subscriptions.find((entry) => entry.feedId === feedId);

    if (!feed)
        notFound();

    const category = categories?.categories.find((entry) => entry.id === feed.categoryId);

    return <ListPage scope={{ kind: 'feed', id: feedId }} title={feed.title} color={fieldOrNone(category?.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

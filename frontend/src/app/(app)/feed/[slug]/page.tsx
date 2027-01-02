// A feed's own page and its articles, by the feed's slug. The feed comes from the reader's subscriptions (shared with
// the shell) or the guest catalogue's feeds, so a feed that isn't there is not found.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { SectionSwitch } from '@/components/app-shell/section-switch';
import { stateTitle } from '@/components/feedback/state-page';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone, NO_FIELD } from '@/features/categories/fields';
import { readCategories } from '@/features/categories/categories-server';
import { findGuestCategory, guestCategoryColor } from '@/features/categories/guest-categories';
import { readGuestFeedAt, readGuestFirstPage } from '@/features/guest/guest-server';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readFeedAt } from '@/features/subscriptions/subscriptions-server';
import { readerFeedHref } from '@/lib/routes';
import { GuestListPage } from '../../_components/guest-list-page';
import { ReaderListPage } from '../../_components/reader-list-page';

export async function generateMetadata({ params }: PageProps<'/feed/[slug]'>): Promise<Metadata> {
    const { slug } = await params;
    // A failed read leaves the page itself to show the error.
    const feed = await ((await readVisitor()) === 'guest' ? readGuestFeedAt(slug) : readFeedAt(slug)).catch(() => null);

    return { title: feed?.title ?? stateTitle('missing', 'feed') };
}

export default function FeedPage({ params }: PageProps<'/feed/[slug]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <SectionSwitch className="-mt-9" />
            <Suspense>
                <FeedItems params={params} />
            </Suspense>
        </div>
    );
}

async function FeedItems({ params }: Pick<PageProps<'/feed/[slug]'>, 'params'>) {
    const { slug } = await params;

    if ((await readVisitor()) === 'guest') {
        const feed = await readGuestFeedAt(slug);

        if (!feed)
            notFound();

        const scope = { kind: 'feed', id: feed.id, slug } as const;
        const category = findGuestCategory(feed.categoryId);
        const unreadOnly = await readUnreadOnly();

        // With Unread only, the server can't know the device's read marks: the browser fills the skeleton in.
        const firstPage = unreadOnly ? Promise.resolve(null) : readGuestFirstPage(scope);
        const color = category ? guestCategoryColor(category) : NO_FIELD.color;

        return <GuestListPage scope={scope} title={feed.title} color={color} firstPage={firstPage} unreadOnly={unreadOnly} />;
    }

    const reads = Promise.all([readFeedAt(slug), readCategories()]);

    // With an ended session these are refused too, and may fail first: the sign-in check goes before them.
    reads.catch(() => {});
    await requireUser(readerFeedHref(slug));

    const [feed, categories] = await reads;

    if (!feed)
        notFound();

    const firstPage = readFirstPage('feed', feed.feedId);
    const category = categories?.categories.find((entry) => entry.id === feed.categoryId);

    return <ReaderListPage scope={{ kind: 'feed', id: feed.feedId, slug }} title={feed.title} color={fieldOrNone(category?.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

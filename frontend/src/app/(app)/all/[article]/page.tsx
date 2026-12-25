// An article read in All Items, by its short id. Its read starts with the sign-in check; the tab is titled with the
// article's title.

import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { Suspense } from 'react';
import { stateTitle } from '@/components/feedback/state-page';
import { readVisitor } from '@/features/auth/read-visitor';
import { readGuestItem } from '@/features/guest/guest-server';
import { readItem } from '@/features/items/items-server';
import { readerArticleHref } from '@/lib/routes';
import { GuestReaderRoute, READER_FRAME, ReaderRoute } from '../../_components/reader-route';

type Props = PageProps<'/all/[article]'>;

const ALL_ITEMS = { kind: 'all' } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { article } = await params;
    // A failed read leaves the page itself to show the error.
    const response = await ((await readVisitor()) === 'guest' ? readGuestItem(ALL_ITEMS, article) : readItem('all', null, article)).catch(() => null);

    return { title: response?.item.shortId === article ? response.item.title : stateTitle('missing', 'article') };
}

export default function AllItemsArticlePage({ params }: Props) {
    return (
        <div className={READER_FRAME}>
            <Suspense>
                <AllItemsArticle params={params} />
            </Suspense>
        </div>
    );
}

async function AllItemsArticle({ params }: Pick<Props, 'params'>) {
    const { article } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    if ((await readVisitor()) === 'guest')
        return <GuestReaderRoute href={readerArticleHref(ALL_ITEMS, article)} scope={Promise.resolve(ALL_ITEMS)} shortId={article} />;

    return <ReaderRoute href={readerArticleHref(ALL_ITEMS, article)} scope={Promise.resolve(ALL_ITEMS)} shortId={article} response={readItem('all', null, article)} />;
}

// An article read in All items. Its read starts with the sign-in check; the tab is titled with the article's title.

import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { Suspense } from 'react';
import { readItem } from '@/features/items/items-server';
import { READER_FRAME, ReaderRoute } from '../../../_components/reader-route';

export async function generateMetadata({ params }: PageProps<'/feed/a/[itemId]'>): Promise<Metadata> {
    const { itemId } = await params;

    return { title: (await readItem('all', null, itemId))?.item.title ?? 'Article not found' };
}

export default function AllItemsArticlePage({ params }: PageProps<'/feed/a/[itemId]'>) {
    return (
        <div className={READER_FRAME}>
            <Suspense>
                <AllItemsArticle params={params} />
            </Suspense>
        </div>
    );
}

async function AllItemsArticle({ params }: Pick<PageProps<'/feed/a/[itemId]'>, 'params'>) {
    const { itemId } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    return <ReaderRoute scope={{ kind: 'all' }} itemId={itemId} response={readItem('all', null, itemId)} isTheirs={Promise.resolve(true)} />;
}

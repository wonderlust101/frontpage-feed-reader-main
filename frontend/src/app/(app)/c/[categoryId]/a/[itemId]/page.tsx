// An article read in a category, with its neighbours there. The category check runs beside the article's read; a
// category that isn't the reader's is not found. The tab is titled with the article's title.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { Suspense } from 'react';
import { readVisitor } from '@/features/auth/read-visitor';
import { readCategory } from '@/features/categories/categories-server';
import { readGuestItem } from '@/features/guest/guest-server';
import { readItem } from '@/features/items/items-server';
import { GuestReaderRoute, READER_FRAME, ReaderRoute } from '../../../../_components/reader-route';

type Props = PageProps<'/c/[categoryId]/a/[itemId]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { categoryId, itemId } = await params;

    // A failed read leaves the page itself to show the error.
    if ((await readVisitor()) === 'guest')
        return { title: (await readGuestItem({ kind: 'category', id: categoryId }, itemId).catch(() => null))?.item.title ?? 'Article not found' };

    return { title: (await readItem('category', categoryId, itemId))?.item.title ?? 'Article not found' };
}

export default function CategoryArticlePage({ params }: Props) {
    return (
        <div className={READER_FRAME}>
            <Suspense>
                <CategoryArticle params={params} />
            </Suspense>
        </div>
    );
}

async function CategoryArticle({ params }: Pick<Props, 'params'>) {
    const { categoryId, itemId } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    if ((await readVisitor()) === 'guest')
        return <GuestReaderRoute scope={{ kind: 'category', id: categoryId }} itemId={itemId} />;

    const response = readItem('category', categoryId, itemId);
    const isTheirs = categoryId === UNCATEGORIZED ? Promise.resolve(true) : readCategory(categoryId).then(Boolean);

    return <ReaderRoute scope={{ kind: 'category', id: categoryId }} itemId={itemId} response={response} isTheirs={isTheirs} />;
}

// An article read in a category, by the category's slug and the article's short id, with its neighbours there. The
// category is found first (the read needs its id); one that isn't the reader's is not found.

import type { Metadata } from 'next';
import { prefetch } from 'next/cache';
import { Suspense } from 'react';
import { stateTitle } from '@/components/feedback/state-page';
import { readVisitor } from '@/features/auth/read-visitor';
import { readCategoryAt } from '@/features/categories/categories-server';
import { findGuestCategory } from '@/features/categories/guest-categories';
import { readGuestItem } from '@/features/guest/guest-server';
import type { ItemScope } from '@/features/items/items-query';
import { readItem } from '@/features/items/items-server';
import { readerArticleHref } from '@/lib/routes';
import { GuestReaderRoute, READER_FRAME, ReaderRoute } from '../../../_components/reader-route';

type Props = PageProps<'/category/[slug]/[article]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug, article } = await params;
    const isGuest = (await readVisitor()) === 'guest';
    // A failed read leaves the page itself to show the error.
    const scope = await categoryScope(slug, isGuest).catch(() => null);
    const response = scope && (await (isGuest ? readGuestItem(scope, article) : readItem('category', scope.id, article)).catch(() => null));

    return { title: response?.item.shortId === article ? response.item.title : stateTitle('missing', 'article') };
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
    const { slug, article } = await params;

    // The reads below are this one link's: a <Link prefetch> runs them, the shared shell doesn't.
    await prefetch();

    const isGuest = (await readVisitor()) === 'guest';
    const scope = categoryScope(slug, isGuest);

    if (isGuest)
        return <GuestReaderRoute href={readerArticleHref({ kind: 'category', slug }, article)} scope={scope} shortId={article} />;

    const response = scope.then((found) => found && readItem('category', found.id, article));

    return <ReaderRoute href={readerArticleHref({ kind: 'category', slug }, article)} scope={scope} shortId={article} response={response} />;
}

// The category the address names: a guest's catalogue category (its id is its slug), or one of the reader's.
async function categoryScope(slug: string, isGuest: boolean): Promise<Extract<ItemScope, { kind: 'category' }> | null> {
    if (isGuest)
        return findGuestCategory(slug) ? { kind: 'category', id: slug, slug } : null;

    const category = await readCategoryAt(slug);

    return category && { kind: 'category', id: category.id, slug };
}

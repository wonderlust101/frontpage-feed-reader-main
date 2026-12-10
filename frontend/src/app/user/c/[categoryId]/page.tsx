// A reader's category page and its articles. The id is checked here, on the server (notFound only works there), with a
// cheap one-category read rather than the shell's counted list, while the first page's read is already under way.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategory } from '@/features/categories/categories-server';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readerCategoryHref } from '@/lib/routes';
import { ListPage } from '../../_components/list-page';

export async function generateMetadata({ params }: PageProps<'/user/c/[categoryId]'>): Promise<Metadata> {
    const { categoryId: id } = await params;

    if (id === UNCATEGORIZED)
        return { title: UNCATEGORIZED_NAME };

    return { title: (await readCategory(id))?.name ?? 'Category not found' };
}

export default function UserCategoryPage({ params }: PageProps<'/user/c/[categoryId]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <UserCategory params={params} />
            </Suspense>
        </div>
    );
}

async function UserCategory({ params }: Pick<PageProps<'/user/c/[categoryId]'>, 'params'>) {
    const { categoryId: id } = await params;
    const firstPage = readFirstPage('category', id);
    const uncategorized = { name: UNCATEGORIZED_NAME, color: null };
    const [, category] = await Promise.all([requireUser(readerCategoryHref(id)), id === UNCATEGORIZED ? uncategorized : readCategory(id)]);

    if (!category)
        notFound();

    return <ListPage scope={{ kind: 'category', id }} title={category.name} color={fieldOrNone(category.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

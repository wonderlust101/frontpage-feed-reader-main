// A reader's category page: its title now, its articles with FRR-30. The id is checked here, on the server (notFound
// only works there), with a cheap one-category read rather than the shell's counted list.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { requireUser } from '@/features/auth/require-user';
import { CategoryTitle } from '@/features/categories/components/category-title';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategory } from '@/features/categories/categories-server';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { readerCategoryHref } from '@/lib/routes';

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
    const uncategorized = { name: UNCATEGORIZED_NAME, color: null };
    const [, category] = await Promise.all([requireUser(readerCategoryHref(id)), id === UNCATEGORIZED ? uncategorized : readCategory(id)]);

    if (!category)
        notFound();

    return (
        <>
            <CategoryTitle id={id} name={category.name} color={fieldOrNone(category.color ?? undefined).color} />
            <EmptyState icon={id === UNCATEGORIZED ? 'empty-inbox' : 'empty-folder'} title="Nothing to show here yet">
                {id === UNCATEGORIZED ? 'Articles from feeds without a category will appear here.' : 'Articles from this category will appear here.'}
            </EmptyState>
        </>
    );
}

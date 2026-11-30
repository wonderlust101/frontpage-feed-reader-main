// A reader's category page: its title now, its articles with FRR-30. The id is checked here, on the server (notFound
// only works there), against the same list the shell loaded for this request.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { requireUser } from '@/features/auth/require-user';
import { CategoryTitle } from '@/features/categories/components/category-title';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategories } from '@/features/categories/read-categories';

const UNCATEGORIZED_NAME = 'Uncategorized';

export async function generateMetadata({ params }: PageProps<'/user/c/[id]'>): Promise<Metadata> {
    const { id } = await params;

    if (id === UNCATEGORIZED)
        return { title: UNCATEGORIZED_NAME };

    const list = await readCategories();

    return { title: list?.categories.find((category) => category.id === id)?.name ?? 'Category' };
}

export default function UserCategoryPage({ params }: PageProps<'/user/c/[id]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <UserCategory params={params} />
            </Suspense>
        </div>
    );
}

async function UserCategory({ params }: Pick<PageProps<'/user/c/[id]'>, 'params'>) {
    const { id } = await params;
    const [, list] = await Promise.all([requireUser(`/user/c/${id}`), readCategories()]);

    // Without the list the id can't be checked, so error.tsx offers a retry.
    if (!list)
        throw new Error('Categories unavailable');

    const category = id === UNCATEGORIZED ? { name: UNCATEGORIZED_NAME, color: null } : list.categories.find((entry) => entry.id === id);

    if (!category)
        notFound();

    return (
        <>
            <CategoryTitle id={id} name={category.name} color={fieldOrNone(category.color ?? undefined).color} />
            <div className="rule-t">
                <EmptyState icon="all-items" title="Nothing to show here yet">
                    Articles from this category will appear here.
                </EmptyState>
            </div>
        </>
    );
}

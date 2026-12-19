// A category page and its articles: a reader's (the id checked with a cheap one-category read, beside the first page's
// read), or a guest's catalogue category. notFound only works on the server.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategory } from '@/features/categories/categories-server';
import { findGuestCategory, guestCategoryColor } from '@/features/categories/guest-categories';
import { readGuestFirstPage } from '@/features/guest/guest-server';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readerCategoryHref } from '@/lib/routes';
import { GuestListPage } from '../../_components/guest-list-page';
import { ReaderListPage } from '../../_components/reader-list-page';

export async function generateMetadata({ params }: PageProps<'/c/[categoryId]'>): Promise<Metadata> {
    const { categoryId: id } = await params;

    if ((await readVisitor()) === 'guest')
        return { title: findGuestCategory(id)?.name ?? 'Category not found' };

    if (id === UNCATEGORIZED)
        return { title: UNCATEGORIZED_NAME };

    return { title: (await readCategory(id))?.name ?? 'Category not found' };
}

export default function CategoryPage({ params }: PageProps<'/c/[categoryId]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <CategoryItems params={params} />
            </Suspense>
        </div>
    );
}

async function CategoryItems({ params }: Pick<PageProps<'/c/[categoryId]'>, 'params'>) {
    const { categoryId: id } = await params;

    if ((await readVisitor()) === 'guest') {
        const guestCategory = findGuestCategory(id);

        if (!guestCategory)
            notFound();

        const scope = { kind: 'category', id } as const;
        const unreadOnly = await readUnreadOnly();

        // With Unread only, the server can't know the device's read marks: the browser fills the skeleton in.
        const firstPage = unreadOnly ? Promise.resolve(null) : readGuestFirstPage(scope);
        const color = guestCategoryColor(guestCategory);

        return <GuestListPage scope={scope} title={guestCategory.name} color={color} firstPage={firstPage} unreadOnly={unreadOnly} />;
    }

    const firstPage = readFirstPage('category', id);
    const uncategorized = { name: UNCATEGORIZED_NAME, color: null };
    const [, category] = await Promise.all([requireUser(readerCategoryHref(id)), id === UNCATEGORIZED ? uncategorized : readCategory(id)]);

    if (!category)
        notFound();

    return <ReaderListPage scope={{ kind: 'category', id }} title={category.name} color={fieldOrNone(category.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

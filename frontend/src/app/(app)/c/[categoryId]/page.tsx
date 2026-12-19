// A category page: a reader's and its articles (the id checked here with a cheap one-category read, beside the first
// page's read), or for a guest a catalogue category's placeholder. notFound only works on the server.

import { UNCATEGORIZED } from '@frontpage/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { FieldTitle } from '@/components/ui/field-title';
import { Trail } from '@/components/ui/trail';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategory } from '@/features/categories/categories-server';
import { findGuestCategory, guestCategoryColor, type GuestCategory } from '@/features/categories/guest-categories';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { READER_HOME, readerCategoryHref } from '@/lib/routes';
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

        return <GuestPlaceholder category={guestCategory} />;
    }

    const firstPage = readFirstPage('category', id);
    const uncategorized = { name: UNCATEGORIZED_NAME, color: null };
    const [, category] = await Promise.all([requireUser(readerCategoryHref(id)), id === UNCATEGORIZED ? uncategorized : readCategory(id)]);

    if (!category)
        notFound();

    return <ReaderListPage scope={{ kind: 'category', id }} title={category.name} color={fieldOrNone(category.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

function GuestPlaceholder({ category }: { category: GuestCategory }) {
    const color = guestCategoryColor(category);

    return (
        <>
            <Trail home={READER_HOME} category={{ name: category.name, color }} />
            <FieldTitle as="h1" color={color} className="self-start type-headline underline-offset-[0.16em]">
                {category.name}
            </FieldTitle>
            <p>Articles from {category.sources.join(', ')} will load here.</p>
        </>
    );
}

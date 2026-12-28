// A category page and its articles, by the category's slug: a reader's (found with a cheap one-category read, then its
// first page by id), or a guest's catalogue category. notFound only works on the server.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { SectionSwitch } from '@/components/app-shell/section-switch';
import { stateTitle } from '@/components/feedback/state-page';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { fieldOrNone } from '@/features/categories/fields';
import { readCategoryAt } from '@/features/categories/categories-server';
import { findGuestCategory, guestCategoryColor } from '@/features/categories/guest-categories';
import { readGuestFirstPage } from '@/features/guest/guest-server';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readerCategoryHref } from '@/lib/routes';
import { GuestListPage } from '../../_components/guest-list-page';
import { ReaderListPage } from '../../_components/reader-list-page';

export async function generateMetadata({ params }: PageProps<'/category/[slug]'>): Promise<Metadata> {
    const { slug } = await params;

    if ((await readVisitor()) === 'guest')
        return { title: findGuestCategory(slug)?.name ?? stateTitle('missing', 'category') };

    return { title: (await readCategoryAt(slug))?.name ?? stateTitle('missing', 'category') };
}

export default function CategoryPage({ params }: PageProps<'/category/[slug]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <SectionSwitch className="-mt-9" />
            <Suspense>
                <CategoryItems params={params} />
            </Suspense>
        </div>
    );
}

async function CategoryItems({ params }: Pick<PageProps<'/category/[slug]'>, 'params'>) {
    const { slug } = await params;

    if ((await readVisitor()) === 'guest') {
        const guestCategory = findGuestCategory(slug);

        if (!guestCategory)
            notFound();

        // A catalogue category's id is its slug.
        const scope = { kind: 'category', id: slug, slug } as const;
        const unreadOnly = await readUnreadOnly();

        // With Unread only, the server can't know the device's read marks: the browser fills the skeleton in.
        const firstPage = unreadOnly ? Promise.resolve(null) : readGuestFirstPage(scope);
        const color = guestCategoryColor(guestCategory);

        return <GuestListPage scope={scope} title={guestCategory.name} color={color} firstPage={firstPage} unreadOnly={unreadOnly} />;
    }

    const [, category] = await Promise.all([requireUser(readerCategoryHref(slug)), readCategoryAt(slug)]);

    if (!category)
        notFound();

    const firstPage = readFirstPage('category', category.id);

    return <ReaderListPage scope={{ kind: 'category', id: category.id, slug }} title={category.name} color={fieldOrNone(category.color).color} firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

// Prerendered per guest category. The part that reads params sits in <Suspense>, so moving between categories is instant.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { FieldTitle } from '@/components/ui/field-title';
import { Trail } from '@/components/ui/trail';
import { findGuestCategory, GUEST_CATEGORIES, guestCategoryColor } from '@/features/categories/guest-categories';

export function generateStaticParams() {
    return GUEST_CATEGORIES.map((category) => ({ categoryId: category.id }));
}

export async function generateMetadata({ params }: PageProps<'/guest/c/[categoryId]'>): Promise<Metadata> {
    const { categoryId: id } = await params;

    return { title: findGuestCategory(id)?.name ?? 'Guest' };
}

export default function GuestCategoryPage({ params }: PageProps<'/guest/c/[categoryId]'>) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <GuestCategory params={params} />
            </Suspense>
        </div>
    );
}

async function GuestCategory({ params }: Pick<PageProps<'/guest/c/[categoryId]'>, 'params'>) {
    const { categoryId: id } = await params;
    const category = findGuestCategory(id);

    if (!category)
        notFound();

    const color = guestCategoryColor(category);

    return (
        <>
            <Trail home="/guest" category={{ name: category.name, color }} />
            <FieldTitle as="h1" color={color} className="self-start type-headline underline-offset-[0.16em]">
                {category.name}
            </FieldTitle>
            <p>Articles from {category.sources.join(', ')} will load here.</p>
        </>
    );
}

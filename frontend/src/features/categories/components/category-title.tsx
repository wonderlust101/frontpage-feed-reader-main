'use client';

// A category page's heading, read from the shell's live list so a rename shows at once; the server's name until then.

import { use } from 'react';
import { FieldTitle } from '@/components/ui/field-title';
import { CategoriesContext } from '../categories-context';
import { fieldOrNone } from '../fields';

type CategoryTitleProps = {
    id: string;
    name: string;
    color: string;
};

export function CategoryTitle({ id, name, color }: CategoryTitleProps) {
    const category = use(CategoriesContext).find((entry) => entry.id === id);

    return (
        <FieldTitle as="h1" color={category ? fieldOrNone(category.color ?? undefined).color : color} className="self-start type-headline underline-offset-[0.16em]">
            {category?.name ?? name}
        </FieldTitle>
    );
}

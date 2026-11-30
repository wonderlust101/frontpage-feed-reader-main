'use client';

// A category page's heading, read from the shell's live list so a rename shows at once; the server's name until then.

import { use, useEffect } from 'react';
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
    const liveName = category?.name ?? name;

    useEffect(() => {
        // The server titled the tab with the name it had; a rename here updates it too, in the layout's own format.
        if (liveName !== name)
            document.title = `${liveName} · Frontpage`;
    }, [liveName, name]);

    return (
        <FieldTitle as="h1" color={category ? fieldOrNone(category.color ?? undefined).color : color} className="self-start type-headline underline-offset-[0.16em]">
            {liveName}
        </FieldTitle>
    );
}

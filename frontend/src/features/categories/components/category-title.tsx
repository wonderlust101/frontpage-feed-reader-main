'use client';

// A category page's trail and heading, read from the shell's live list so a rename or recolour shows at once; the
// server's name until then.

import { use, useEffect } from 'react';
import { FieldTitle } from '@/components/ui/field-title';
import { CategoriesContext } from '../categories-context';
import { fieldOrNone } from '../fields';
import { CategoryTrail } from './category-trail';

type CategoryTitleProps = {
    homeHref: string;
    id: string;
    name: string;
    color: string;
};

export function CategoryTitle({ homeHref, id, name, color }: CategoryTitleProps) {
    const category = use(CategoriesContext).find((entry) => entry.id === id);
    const liveName = category?.name ?? name;
    const liveColor = category ? fieldOrNone(category.color ?? undefined).color : color;

    useEffect(() => {
        // The server titled the tab with the name it had; a rename here updates it too, in the layout's own format.
        if (liveName !== name)
            document.title = `${liveName} · Frontpage`;
    }, [liveName, name]);

    return (
        <>
            <CategoryTrail homeHref={homeHref} name={liveName} color={liveColor} />
            <FieldTitle as="h1" color={liveColor} className="self-start type-headline underline-offset-[0.16em]">
                {liveName}
            </FieldTitle>
        </>
    );
}

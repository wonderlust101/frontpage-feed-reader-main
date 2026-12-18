'use client';

import { BRAND_FIELD, FIELDS, NO_FIELD } from '@/features/categories/fields';
import { useCategoryFields } from '@/features/categories/hooks/use-category-fields';
import { FIELD_SWATCHES } from '../../_data/field-swatches';
import { CATEGORIES, CATEGORY_IDS, CATEGORY_PRESETS } from '../../_data/sample-data';

export function FieldPalette() {
    const [fields] = useCategoryFields(CATEGORY_IDS, CATEGORY_PRESETS);

    return (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-9">
            {[...FIELDS, NO_FIELD].map((field) => {
                const swatch = FIELD_SWATCHES[field.id];
                const holders = CATEGORIES.filter((category) => fields[category.id]?.id === field.id).map((category) => category.name);

                return (
                    <li key={field.id} className="flex min-h-52 flex-col justify-between p-4 text-on-field" style={{ background: field.color }}>
                        <span className="type-title font-semibold">{field.name}</span>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-meta tabular-nums">
                            <dt className="font-semibold">Light</dt>
                            <dd>
                                {swatch.hex.light} · {swatch.inkContrast.light}
                            </dd>
                            <dt className="font-semibold">Dark</dt>
                            <dd>
                                {swatch.hex.dark} · {swatch.inkContrast.dark}
                            </dd>
                            <dt className="font-semibold">Used by</dt>
                            <dd>{(field.id === BRAND_FIELD.id ? ['Frontpage', ...holders] : holders).join(', ') || 'None yet'}</dd>
                        </dl>
                    </li>
                );
            })}
        </ul>
    );
}

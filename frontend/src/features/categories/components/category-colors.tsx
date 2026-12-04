'use client';

import { useState } from 'react';
import { CategoryTag } from '@/components/ui/tags';
import { categoryFieldById, type FieldChoices, type FieldId } from '../fields';
import { useCategoryFields } from '../hooks/use-category-fields';
import { FieldPicker } from './field-picker';

interface ColorCategory<Id extends string> { id: Id; name: string }

interface CategoryColorsProps<Id extends string> {
    categories: ColorCategory<Id>[];
    presets?: FieldChoices;
}

export function CategoryColors<Id extends string>({ categories, presets }: CategoryColorsProps<Id>) {
    const [fields, choose] = useCategoryFields(
        categories.map((category) => category.id),
        presets,
    );
    const [announcement, setAnnouncement] = useState('');

    function handleChange(category: ColorCategory<Id>, fieldId: FieldId) {
        choose(category.id, fieldId);
        setAnnouncement(fieldId === 'none' ? `${category.name} now has no color.` : `${category.name} now uses ${categoryFieldById(fieldId)?.name}.`);
    }

    return (
        <div>
            <ul className="rule-t">
                {categories.map((category) => (
                    <li key={category.id} className="grid items-center gap-x-6 gap-y-3 border-b border-rule-soft py-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                        <span>
                            <CategoryTag name={category.name} field={fields[category.id]} />
                        </span>
                        <FieldPicker
                            name={`field-${category.id}`}
                            legend={category.name}
                            value={fields[category.id].id}
                            onChange={(fieldId) => handleChange(category, fieldId)}
                        />
                    </li>
                ))}
            </ul>
            <p aria-live="polite" className="mt-3 min-h-6 text-meta text-ink-2">
                {announcement}
            </p>
        </div>
    );
}

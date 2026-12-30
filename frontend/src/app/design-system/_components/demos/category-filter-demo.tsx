'use client';

import { useState } from 'react';
import { Capsule } from '@/components/ui/capsule';
import { CATEGORIES } from '../../_data/sample-data';

export function CategoryFilterDemo() {
    const [selected, setSelected] = useState<string[]>(['programming', 'artificial-intelligence']);

    function toggle(id: string) {
        setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
    }

    return (
        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-3">
            {CATEGORIES.map((category) => (
                <Capsule key={category.id} field={category.field} on={selected.includes(category.id)} onClick={() => toggle(category.id)}>
                    {category.name}
                </Capsule>
            ))}
        </div>
    );
}

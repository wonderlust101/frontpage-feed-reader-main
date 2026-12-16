// A category's name on tape in its own colour (All's headings, the Categories view), and the small tag Feeds puts in
// each row's quiet line. A category without a colour, and Uncategorized, get plain grey tape.

import { Icon } from '@/components/ui/icon';
import { categoryFieldById } from '@/features/categories/fields';

interface CategoryTapeProps {
    name: string;
    // The category's colour id; null for none and for Uncategorized.
    color: string | null;
    isUncategorized?: boolean;
}

export function CategoryTape({ name, color, isUncategorized = false }: CategoryTapeProps) {
    const field = categoryFieldById(color);

    return (
        <span className="lib-tape" data-plain={field ? undefined : ''} style={field ? { '--tape': field.color } : undefined}>
            {isUncategorized && <Icon name="empty-inbox" size="inline" />}
            {name}
        </span>
    );
}

export function CategoryTag({ name, color, isUncategorized = false }: CategoryTapeProps) {
    const field = categoryFieldById(color);

    return (
        <span className="lib-tag" title={name} data-plain={field ? undefined : ''} style={field ? { '--tape': field.color } : undefined}>
            {isUncategorized && <Icon name="empty-inbox" size="inline" />}
            <span className="min-w-0 truncate">{name}</span>
        </span>
    );
}

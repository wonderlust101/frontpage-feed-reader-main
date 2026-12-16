// A category's name on tape in its own colour (All's headings, the Categories view), and the small tag Feeds puts in
// each row's quiet line. A category without a colour, and Uncategorized, get plain grey tape.

import { Icon } from '@/components/ui/icon';
import { MarkedText } from '@/components/app-shell/search/marked-text';
import { categoryFieldById } from '@/features/categories/fields';

// On the tape's own colour the Lemon highlight could vanish (a Lemon category), so a match there is underlined.
const ON_TAPE = 'bg-transparent text-inherit underline decoration-2 underline-offset-2';

interface CategoryTapeProps {
    name: string;
    // The category's colour id; null for none and for Uncategorized.
    color: string | null;
    isUncategorized?: boolean;
    // The list's search, marked where the name matches.
    search?: string;
}

export function CategoryTape({ name, color, isUncategorized = false, search = '' }: CategoryTapeProps) {
    const field = categoryFieldById(color);

    return (
        <span className="lib-tape" data-plain={field ? undefined : ''} style={field ? { '--tape': field.color } : undefined}>
            {isUncategorized && <Icon name="empty-inbox" size="inline" />}
            <MarkedText text={name} query={search} markClassName={ON_TAPE} />
        </span>
    );
}

export function CategoryTag({ name, color, isUncategorized = false, search = '' }: CategoryTapeProps) {
    const field = categoryFieldById(color);

    return (
        <span className="lib-tag" title={name} data-plain={field ? undefined : ''} style={field ? { '--tape': field.color } : undefined}>
            {isUncategorized && <Icon name="empty-inbox" size="inline" />}
            <span className="min-w-0 truncate">
                <MarkedText text={name} query={search} markClassName={ON_TAPE} />
            </span>
        </span>
    );
}

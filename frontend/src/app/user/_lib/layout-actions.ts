// A page's Layout in its ⋯ menu, inline: List, Media and Cards, the one showing checked. On a page that follows its parent
// the checked one says so ("from All items"), and picking it keeps that layout as the page's own (R16); a page with its
// own layout also gets "Same as <parent>" (none on All items), to follow again.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { RowAction } from '@/components/ui/row-actions';
import { LAYOUT_ICONS, layoutName, type ResolvedLayout } from './resolve-layout';

type ChoicesAction = Extract<RowAction, { kind: 'choices' }>;

// `onPick`: null for "Same as …".
export function layoutChoices({ layout, own, parent }: ResolvedLayout, pageName: string, onPick: (layout: PageLayout | null) => void): ChoicesAction {
    const following = own === null ? parent : null;
    const same: ChoicesAction['items'] =
        parent && !following
            ? [{ kind: 'item', key: 'same', icon: LAYOUT_ICONS[parent.layout], label: `Same as ${parent.name} (${layoutName(parent.layout)})`, current: false, onSelect: () => onPick(null) }]
            : [];

    return {
        kind: 'choices',
        key: 'layout',
        icon: LAYOUT_ICONS[layout],
        label: 'Layout',
        sheetLabel: `Layout for ${pageName}`,
        items: [
            ...PAGE_LAYOUTS.map((value) => ({
                kind: 'item' as const,
                key: value,
                icon: LAYOUT_ICONS[value],
                label: layoutName(value),
                current: value === layout,
                hint: value === layout && following ? `from ${following.name}` : undefined,
                onSelect: () => onPick(value),
            })),
            ...same,
        ],
    };
}

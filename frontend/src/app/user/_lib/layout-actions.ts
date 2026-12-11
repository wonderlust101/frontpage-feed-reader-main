// A page's Layout in its ⋯ menu: "Same as <parent>" (none on All items), then List, Media and Cards. Each pick sets the
// page's own value, even the layout it already takes from its parent: that is how a reader keeps it (R16).

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { RowAction } from '@/components/ui/row-actions';
import { LAYOUT_ICONS, layoutName, type ResolvedLayout } from './resolve-layout';

type ChoicesAction = Extract<RowAction, { kind: 'choices' }>;

// `onPick`: null for "Same as …".
export function layoutChoices({ layout, own, parent }: ResolvedLayout, pageName: string, onPick: (layout: PageLayout | null) => void): ChoicesAction {
    const same: ChoicesAction['items'] = parent
        ? [{ kind: 'item', key: 'same', icon: LAYOUT_ICONS[parent.layout], label: `Same as ${parent.name} (${layoutName(parent.layout)})`, current: own === null, onSelect: () => onPick(null) }]
        : [];

    return {
        kind: 'choices',
        key: 'layout',
        icon: LAYOUT_ICONS[layout],
        label: 'Layout',
        sheetLabel: `Layout for ${pageName}`,
        items: [
            ...same,
            ...PAGE_LAYOUTS.map((value) => ({ kind: 'item' as const, key: value, icon: LAYOUT_ICONS[value], label: layoutName(value), current: own === value, onSelect: () => onPick(value) })),
        ],
    };
}

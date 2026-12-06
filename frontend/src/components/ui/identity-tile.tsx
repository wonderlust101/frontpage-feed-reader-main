// The 44px tile that opens a list page's title: Lemon with the list icon for All items, the field colour for a category.

import { Icon, type IconName } from './icon';

const TILE = 'grid size-11 flex-none place-items-center rounded-tag border-[2.5px] border-on-field text-on-field [forced-color-adjust:none]';

export function AllItemsTile() {
    return (
        <span aria-hidden="true" className={TILE} style={{ background: 'var(--color-field-lemon)' }}>
            <Icon name="all-items" size="nav" />
        </span>
    );
}

// A built-in entry (Uncategorized) shows its icon on the tile, as the sidebar does.
export function CategoryTile({ color, icon }: { color: string; icon?: IconName }) {
    return (
        <span aria-hidden="true" className={TILE} style={{ background: color }}>
            {icon && <Icon name={icon} size="nav" />}
        </span>
    );
}

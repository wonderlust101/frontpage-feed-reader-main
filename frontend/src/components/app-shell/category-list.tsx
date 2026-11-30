// The category navigation shared by the desktop panel and the phone drawer. "All items" is always Lemon, Frontpage's
// own field, which a reader can't recolor. A built-in entry (one with an icon) is drawn first and ruled off.

import { useId, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { VIEW_COLOR, type ShellCategory } from './nav-entries';
import { FieldDot, NavRow } from './nav-row';

export type RowMenu = (category: ShellCategory) => ReactNode;

// `action` sits beside the heading; `notice` replaces the default empty text under the list (loading, failure, empty).
// `hasItems: false` holds back "All caught up" from a reader with nothing to read yet.
export type PanelSlots = {
    action?: ReactNode;
    notice?: ReactNode;
    hasItems?: boolean;
};

type CategoryListProps = {
    homeHref: string;
    categories: ShellCategory[];
    currentHref: string | null;
    rowMenu?: RowMenu;
    panel?: PanelSlots;
};

// `currentHref` is the current category's href, or `homeHref` on the home page.
export function CategoryList({ homeHref, categories, currentHref, rowMenu, panel }: CategoryListProps) {
    const labelId = useId();
    const isCaughtUp = (panel?.hasItems ?? true) && categories.length > 0 && categories.every((category) => category.count === 0);

    return (
        <div>
            <div className="flex items-center justify-between gap-2 pb-3 pl-3">
                <h2 id={labelId} className="font-display text-title leading-none font-bold tracking-[-0.02em]">
                    Categories
                </h2>
                {panel?.action}
            </div>
            <nav aria-labelledby={labelId} data-category-list>
                <ul className="flex flex-col gap-0.5">
                    <li>
                        <NavRow
                            href={homeHref}
                            label="All items"
                            lead={<FieldDot color={VIEW_COLOR} />}
                            color={VIEW_COLOR}
                            isCurrent={currentHref === homeHref}
                        />
                    </li>
                    {categories.map((category) => (
                        <li
                            key={category.href}
                            className={category.icon ? 'relative mb-2 pb-2 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-rule-soft' : undefined}
                        >
                            <NavRow
                                href={category.href}
                                label={category.name}
                                lead={category.icon ? <Icon name={category.icon} className="-mx-px" /> : <FieldDot color={category.color} />}
                                color={category.color}
                                isCurrent={category.href === currentHref}
                                count={category.count}
                                menu={rowMenu?.(category)}
                            />
                        </li>
                    ))}
                </ul>
            </nav>
            {panel?.notice ??
                (categories.length === 0 && <p className="mt-3 px-3 text-meta text-muted">Your categories line up here, colors and all, once you add feeds.</p>)}
            {isCaughtUp && <p className="mt-3 px-3 text-meta text-muted">All caught up. Go stretch your legs.</p>}
        </div>
    );
}

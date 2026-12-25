// A list page's identity sticker for a category, All Items included: round (round means category, square means feed),
// in the page's field at -8°, with a paper glint outlined in ink. An icon, high contrast and forced colours drop the glint.

import { Icon, type IconName } from './icon';

// The arc the glint follows, inside the circle's top-left.
const GLINT = 'M12.6 24A12.6 12.6 0 0 1 24 12.6';

// A built-in entry (All Items, Uncategorized) shows its icon, as the sidebar does.
export function CategorySticker({ color, icon }: { color: string; icon?: IconName }) {
    return (
        <span aria-hidden="true" className="relative grid size-11 flex-none -rotate-8 place-items-center text-on-field">
            <svg viewBox="0 0 50 50" className="category-sticker absolute inset-0 size-full">
                <circle cx="25" cy="25" r="20" fill={color} stroke="var(--color-ink)" strokeWidth="3" />
                {/* The glint would cross an icon's top-left corner. */}
                {!icon && (
                    <g className="category-sticker-glint" fill="none" strokeLinecap="round">
                        <path d={GLINT} stroke="var(--color-on-field)" strokeWidth="5.6" />
                        <path d={GLINT} stroke="var(--color-glint)" strokeWidth="3" />
                    </g>
                )}
            </svg>
            {icon && <Icon name={icon} size="action" className="relative" />}
        </span>
    );
}

// A feed's icon on paper, or its letter on its category's color.

import { firstLetter } from '@/lib/first-letter';
import { FeedIcon } from './feed-icon';

const SIZES = {
    // A sidebar row's lead, where a category shows its dot: it takes the dot's 18px, so a pinned feed's name starts where
    // a pinned category's does.
    sm: 'size-5 -mx-px',
    md: 'size-6',
};

// The icon covers the inset fill-edge ring, so a layer on top draws it again.
const ICON_TILE = 'overflow-hidden [forced-color-adjust:none] after:fill-edge after:size-full after:rounded-[inherit] after:[grid-area:1/1]';

export function FeedTile({ initial, color, size, iconUrl, loading }: { initial: string; color: string; size: keyof typeof SIZES; iconUrl?: string | null; loading?: 'eager' | 'lazy' }) {
    return (
        <span
            aria-hidden="true"
            className={`fill-edge grid ${SIZES[size]} flex-none place-items-center rounded-tag font-display text-meta leading-none font-bold text-on-field ${iconUrl ? ICON_TILE : ''}`}
            style={{ background: iconUrl ? 'var(--color-paper)' : color }}
        >
            {iconUrl
                ? <FeedIcon key={iconUrl} src={iconUrl} loading={loading} letter={<span className="grid size-full place-items-center" style={{ background: color }}>{initial}</span>} />
                : initial}
        </span>
    );
}

// The first character of the title, or a dot for a title of only spaces.
export function feedInitial(title: string): string {
    return firstLetter(title) || '·';
}

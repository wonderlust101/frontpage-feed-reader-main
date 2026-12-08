// A feed's icon, or its letter, on a tilted paper decal with an ink edge: print-like, so it looks the same in both themes.

import { FeedIcon } from './feed-icon';
import { feedInitial } from './feed-tile';

const SIZES = {
    // The crumb is in em, so it grows with the text around it (18px and 11px in 16px text). The header keeps the identity
    // tiles' fixed 44px box, with its letter in em (20px in 16px text). The byline's box follows its letter (24px at 16px).
    crumb: 'size-[1.64em] text-[0.6875em]',
    byline: 'size-[1.5em] text-meta',
    header: 'size-11 text-[1.25em]',
};

const TILTS = [-6, -4, 4, 5, 7];

// The same feed always leans the same way, with no stored state.
function tiltFor(feedId: string): number {
    let hash = 0;

    for (const char of feedId)
        hash = (hash * 31 + char.charCodeAt(0)) >>> 0;

    return TILTS[hash % TILTS.length] ?? 0;
}

export function FeedSticker({ feedId, title, size, iconUrl }: { feedId: string; title: string; size: keyof typeof SIZES; iconUrl?: string | null }) {
    return (
        <span
            aria-hidden="true"
            className={`${SIZES[size]} grid flex-none place-items-center rounded-tag border-[2.5px] border-on-field bg-paper font-display leading-none font-bold text-on-field [forced-color-adjust:none] ${iconUrl ? 'overflow-hidden' : ''}`}
            style={{ rotate: `${tiltFor(feedId)}deg` }}
        >
            {iconUrl ? <FeedIcon key={iconUrl} src={iconUrl} letter={feedInitial(title)} loading={size === 'byline' ? 'lazy' : 'eager'} /> : feedInitial(title)}
        </span>
    );
}

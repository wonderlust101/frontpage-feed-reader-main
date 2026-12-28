// A feed's icon, or its letter, on a tilted paper decal with an ink edge: print-like, so it looks the same in both themes.

import { FeedIcon } from './feed-icon';
import { feedInitial } from './feed-tile';

interface FeedStickerProps {
    feedId: string;
    title: string;
    size: keyof typeof SIZES;
    iconUrl?: string | null;
    // What the lean is drawn from: the article's id wherever an article is shown, so its sticker leans the same in the
    // list and the reader; the feed's own id elsewhere (the default).
    seed?: string;
}

const SIZES = {
    // The crumb is in em, so it grows with the text around it (18px and 11px in 16px text). The header keeps the identity
    // tiles' fixed 44px box, with its letter in em (20px in 16px text). The byline's box follows its letter (24px at 16px).
    crumb: 'size-[1.64em] text-[0.6875em]',
    byline: 'size-[1.5em] text-meta',
    header: 'size-11 text-[1.25em]',
    // On a card's picture: a tenth of the card (its container), from the byline's size to half as big again.
    card: 'size-[clamp(1.5em,10cqw,2.25em)] text-meta',
    // Beside Follow on Discover's reading page: at the feed's name, and in the question after the article.
    name: 'size-10 text-[1.15em]',
    ask: 'size-12 text-[1.25em]',
    // A feed to follow in a list of them (Add Feed's topics).
    row: 'size-9 text-[1.035em]',
};

// The ones beside Follow have a thinner edge, and lean alike.
const EDGE = 'rounded-tag border-[2.5px]';
const THIN_EDGE = 'rounded-[22%] border-[1.5px]';
const FOLLOW_TILTS: Partial<Record<keyof typeof SIZES, number>> = { name: -4, ask: -4, row: -2.25 };

const TILTS = [-7, -5, -3, 3, 5, 7];

// The same seed always leans the same way, with no stored state.
export function tiltFor(seed: string): number {
    let hash = 0;

    for (const char of seed)
        hash = (hash * 31 + char.charCodeAt(0)) >>> 0;

    return TILTS[hash % TILTS.length] ?? 0;
}

export function FeedSticker({ feedId, title, size, iconUrl, seed = feedId }: FeedStickerProps) {
    const followTilt = FOLLOW_TILTS[size];

    return (
        <span
            aria-hidden="true"
            className={`${SIZES[size]} ${followTilt ? THIN_EDGE : EDGE} grid flex-none place-items-center border-on-field bg-paper font-display leading-none font-bold text-on-field [forced-color-adjust:none] ${iconUrl ? 'overflow-hidden' : ''}`}
            style={{ rotate: `${followTilt ?? tiltFor(seed)}deg` }}
        >
            {iconUrl ? <FeedIcon key={iconUrl} src={iconUrl} letter={feedInitial(title)} loading={size === 'byline' || size === 'card' ? 'lazy' : 'eager'} /> : feedInitial(title)}
        </span>
    );
}

// A feed's letter on its category's color: feeds' own icons come from any site, which the page doesn't load.

const SIZES = {
    // A sidebar row's lead, where a category shows its dot: it takes the dot's 18px, so a pinned feed's name starts where
    // a pinned category's does.
    sm: 'size-5 -mx-px',
    md: 'size-6',
};

export function FeedTile({ initial, color, size }: { initial: string; color: string; size: keyof typeof SIZES }) {
    return (
        <span
            aria-hidden="true"
            className={`fill-edge grid ${SIZES[size]} flex-none place-items-center rounded-tag font-display text-meta leading-none font-bold text-on-field`}
            style={{ background: color }}
        >
            {initial}
        </span>
    );
}

// The first character of the title, or a dot for a title of only spaces.
export function feedInitial(title: string): string {
    return title.trim().charAt(0).toUpperCase() || '·';
}

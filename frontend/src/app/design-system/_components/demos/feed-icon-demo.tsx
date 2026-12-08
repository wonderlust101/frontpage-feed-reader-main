// A feed's icon as a sticker and as a tile, in each state: solid, transparent, on ink, letter (no icon, too wide, failed) and loading.

import { FeedSticker } from '@/components/ui/feed-sticker';
import { FeedTile } from '@/components/ui/feed-tile';

const ICONS = [
    { label: 'Solid', url: '/design-system/icons/solid.webp', note: 'fills the face' },
    { label: 'Transparent', url: '/design-system/icons/transparent.webp', note: 'on paper, with a margin' },
    { label: 'Light mark', url: '/design-system/icons/ink.webp', note: 'on an ink square' },
    { label: 'Letter', url: null, note: 'no icon, or one wider than 2:1 or under 32 px' },
    { label: 'Failed', url: '/design-system/icons/missing.webp', note: 'the file would not load, so the letter shows' },
] as const;

// Loading is a short moment, so it is drawn still here: plain paper, same box.
const PAPER_STICKER = 'block size-11 rotate-[4deg] rounded-tag border-[2.5px] border-on-field bg-paper';
const PAPER_TILE = 'fill-edge block size-6 rounded-tag bg-paper';

export function FeedIconDemo() {
    return (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
            {ICONS.map(({ label, url, note }) => (
                <li key={label} className="flex flex-col gap-3">
                    <div className="flex items-center gap-4">
                        <FeedSticker feedId={label} title="Figma Blog" size="header" iconUrl={url} />
                        <FeedSticker feedId={label} title="Figma Blog" size="byline" iconUrl={url} />
                        <FeedSticker feedId={label} title="Figma Blog" size="crumb" iconUrl={url} />
                    </div>
                    <div className="flex items-center gap-4">
                        <FeedTile initial="F" color="var(--color-field-lemon)" size="sm" iconUrl={url} />
                        <FeedTile initial="F" color="var(--color-field-lemon)" size="md" iconUrl={url} />
                    </div>
                    <p className="text-meta text-ink-2"><span className="font-semibold text-ink">{label}</span> · {note}</p>
                </li>
            ))}
            <li className="flex flex-col gap-3">
                <div className="flex items-center gap-4">
                    <span className={PAPER_STICKER} />
                </div>
                <div className="flex items-center gap-4">
                    <span className={PAPER_TILE} />
                </div>
                <p className="text-meta text-ink-2"><span className="font-semibold text-ink">Loading</span> · plain paper, then a 150 ms fade</p>
            </li>
        </ul>
    );
}

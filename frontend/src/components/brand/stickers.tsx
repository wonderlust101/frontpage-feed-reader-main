// Die-cut decals on brand fields. Pure decoration: hidden from assistive tech and never focusable. Each is tilted
// with a sticker edge, so none can pass for a capsule, tag or button.

import type { CSSProperties } from 'react';
import { ICONS, type IconName } from '@/components/ui/icon';

export interface Sticker {
    shape: 'circle' | 'square' | 'pill';
    field: string;
    icon?: IconName;
    label?: string;
    size: string;
    x: string;
    y: string;
    tilt: number;
    drift: [string, string];
    // 'outline': only the dashed line of a sticker that isn't there. 'stamp': the torn page on a postage stamp.
    look?: 'outline' | 'stamp';
    wideOnly?: boolean;
    narrowOnly?: boolean;
}

// The stamp's toothed edge.
const STAMP_EDGE = [
    'M12 6L14.4 6.0A3 3 0 0 0 20.4 6.0L25.3 6.0A3 3 0 0 0 31.3 6.0L36.1 6.0A3 3 0 0 0 42.1 6.0L47.0 6.0A3 3 0 0 0 53.0 6.0L57.9 6.0A3 3',
    ' 0 0 0 63.9 6.0L68.7 6.0A3 3 0 0 0 74.7 6.0L79.6 6.0A3 3 0 0 0 85.6 6.0L88 6L88.0 8.5A3 3 0 0 0 88.0 14.5L88.0 19.5A3 3 0 0 0 88.0',
    ' 25.5L88.0 30.5A3 3 0 0 0 88.0 36.5L88.0 41.5A3 3 0 0 0 88.0 47.5L88.0 52.5A3 3 0 0 0 88.0 58.5L88.0 63.5A3 3 0 0 0 88.0 69.5L88.0',
    ' 74.5A3 3 0 0 0 88.0 80.5L88.0 85.5A3 3 0 0 0 88.0 91.5L88 94L85.6 94.0A3 3 0 0 0 79.6 94.0L74.7 94.0A3 3 0 0 0 68.7 94.0L63.9 94.',
    '0A3 3 0 0 0 57.9 94.0L53.0 94.0A3 3 0 0 0 47.0 94.0L42.1 94.0A3 3 0 0 0 36.1 94.0L31.3 94.0A3 3 0 0 0 25.3 94.0L20.4 94.0A3 3 0 0 ',
    '0 14.4 94.0L12 94L12.0 91.5A3 3 0 0 0 12.0 85.5L12.0 80.5A3 3 0 0 0 12.0 74.5L12.0 69.5A3 3 0 0 0 12.0 63.5L12.0 58.5A3 3 0 0 0 12',
    '.0 52.5L12.0 47.5A3 3 0 0 0 12.0 41.5L12.0 36.5A3 3 0 0 0 12.0 30.5L12.0 25.5A3 3 0 0 0 12.0 19.5L12.0 14.5A3 3 0 0 0 12.0 8.5L12 ',
    '6z',
].join('');

interface StickersProps {
    stickers: Sticker[];
    className?: string;
}

// Fills its positioned parent and clips stickers at its edges, like decals run off a page.
export function Stickers({ stickers, className = '' }: StickersProps) {
    return (
        <div aria-hidden="true" className={`stickers ${className}`}>
            {stickers.map((sticker, index) => {
                const Glyph = sticker.icon ? ICONS[sticker.icon] : null;
                const glyph = sticker.look === 'stamp' ? <PageStamp /> : Glyph && <Glyph strokeWidth={2} />;
                const style = {
                    '--sticker-fill': sticker.field,
                    '--sticker-size': sticker.size,
                    '--sticker-tilt': `${sticker.tilt}deg`,
                    '--sticker-dx': sticker.drift[0],
                    '--sticker-dy': sticker.drift[1],
                    '--sticker-order': index,
                    left: sticker.x,
                    top: sticker.y,
                } satisfies CSSProperties;

                return (
                    <span
                        key={`${sticker.shape}-${index}`}
                        className="sticker"
                        data-shape={sticker.shape}
                        data-face={sticker.field === 'var(--color-paper)' ? 'paper' : undefined}
                        data-look={sticker.look}
                        data-wide-only={sticker.wideOnly || undefined}
                        data-narrow-only={sticker.narrowOnly || undefined}
                        style={style}
                    >
                        {sticker.shape === 'pill' ? (
                            <>
                                <span className="sticker-disc">{glyph}</span>
                                {sticker.label}
                            </>
                        ) : (
                            (glyph ?? sticker.label)
                        )}
                    </span>
                );
            })}
        </div>
    );
}

// A web page torn down the middle, on a red postage stamp.
function PageStamp() {
    return (
        <svg viewBox="0 0 100 100">
            <path d={STAMP_EDGE} className="fill-on-ink stroke-on-field" strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="21" y="15" width="58" height="70" rx="3" className="fill-destructive" />
            <g transform="translate(50 50) scale(1.02) translate(-50 -50)" className="fill-none stroke-on-ink" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
                <path d="M29 30h42a3 3 0 0 1 3 3v34a3 3 0 0 1-3 3H29a3 3 0 0 1-3-3V33a3 3 0 0 1 3-3z" />
                <path d="M26 41h48M33 35.5h.1M39 35.5h.1M35 55h8M58 55h8" />
                <path d="M57 23L47 45l8 5-12 27" className="stroke-destructive" strokeWidth="5" strokeLinejoin="miter" strokeLinecap="butt" />
            </g>
        </svg>
    );
}

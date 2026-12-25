// Rows that failed, never rows still loading: pale red bars snapped along a jagged line, each in its own place. Pure
// decoration; the words beside them say what happened.

import type { CSSProperties } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';

// A jagged line down a bar, as [px across, % down]. Both sides of a break are cut along the same one, so they fit.
type Crack = readonly (readonly [number, number])[];

// One piece of a bar: its share of the width, its tilt, how far it dropped, and the crack at its end.
interface Piece { share: number; tilt: number; drop: number; crack?: Crack }

const CRACKS = {
    early: [[20, 0], [7, 30], [15, 46], [2, 100]],
    leaning: [[2, 0], [14, 26], [5, 50], [19, 72], [11, 100]],
    hooked: [[13, 0], [1, 38], [17, 58], [6, 100]],
    fine: [[18, 0], [10, 22], [16, 44], [1, 70], [8, 100]],
} as const satisfies Record<string, Crack>;

// How far the pieces overlap: the widest a crack runs across.
const CRACK_PX = 20;

// Fixed, never random, so nothing moves when the reader tries again.
const TWO_THIRDS: Piece[] = [{ share: 64, tilt: 0, drop: 0, crack: CRACKS.early }, { share: 36, tilt: 2.6, drop: 1 }];
const ONE_THIRD: Piece[] = [{ share: 31, tilt: -1.4, drop: 2, crack: CRACKS.leaning }, { share: 69, tilt: 0, drop: 0 }];
const TWICE: Piece[] = [
    { share: 23, tilt: 0, drop: 0, crack: CRACKS.hooked },
    { share: 46, tilt: 0.7, drop: 2, crack: CRACKS.fine },
    { share: 31, tilt: -2.4, drop: 0 },
];
const NEAR_THE_END: Piece[] = [{ share: 68, tilt: 0, drop: 0, crack: CRACKS.fine }, { share: 32, tilt: 3.5, drop: 1 }];

// Both fade down the list, as an empty page's rows do.
const ARTICLE_ROWS = [
    { pieces: pieceStyles(TWO_THIRDS, 'article'), title: '78%', line: '46%', opacity: 1 },
    { pieces: pieceStyles(ONE_THIRD, 'article'), title: '62%', line: '34%', opacity: 0.6 },
    { pieces: pieceStyles(TWICE, 'article'), title: '70%', line: '40%', opacity: 0.28 },
];

const MENU_ROWS = [
    { pieces: pieceStyles(ONE_THIRD, 'menu'), width: '62%', opacity: 1 },
    { pieces: pieceStyles(TWO_THIRDS, 'menu'), width: '84%', opacity: 0.75 },
    { pieces: pieceStyles(NEAR_THE_END, 'menu'), width: '54%', opacity: 0.5 },
    { pieces: pieceStyles(TWICE, 'menu'), width: '74%', opacity: 0.28 },
];

// Where a list's articles would be.
export function FailedArticleRows({ count = 3, className = '' }: { count?: 2 | 3; className?: string }) {
    return (
        <div aria-hidden="true" className={className}>
            {ARTICLE_ROWS.slice(0, count).map(({ pieces, title, line, opacity }) => (
                <div key={title} className="flex items-center gap-3.5 border-t-[1.5px] border-dashed border-muted py-4 @min-[36em]:gap-5" style={{ opacity }}>
                    <span className="grid size-9.5 flex-none place-items-center rounded-full border-2 border-dashed border-error text-error">
                        <Icon name="feed" className="size-4.75" />
                    </span>
                    <span className="grid flex-1 gap-3">
                        <SnappedBar pieces={pieces} width={title} className="h-4" />
                        <span className="failed-bar h-2.25 rounded-tag" style={{ width: line }} />
                    </span>
                </div>
            ))}
        </div>
    );
}

// Where the menu's categories, or a category's feeds, would be.
export function FailedMenuRows({ count = 4, className = '' }: { count?: 2 | 4; className?: string }) {
    return (
        <div aria-hidden="true" className={className}>
            {MENU_ROWS.slice(0, count).map(({ pieces, width, opacity }) => (
                <div key={width} className="flex h-9.5 items-center gap-3" style={{ opacity }}>
                    <Icon name="error" className="size-4.25 text-error" />
                    <span className="max-w-47.5 flex-1">
                        <SnappedBar pieces={pieces} width={width} className="h-3.25" />
                    </span>
                </div>
            ))}
        </div>
    );
}

// `isLoaded`: it has come in since, while Try Again still waits for the others.
export interface Part { name: string; icon: IconName; isLoaded?: boolean }

// The parts of what failed, by name, each saying whether it loaded.
export function FailedParts({ parts, className = '' }: { parts: readonly Part[]; className?: string }) {
    return (
        <ul className={className}>
            {parts.map(({ name, icon, isLoaded }) => (
                <li key={name} className="flex items-center gap-3 border-t-[1.5px] border-dashed border-muted py-3 @min-[36em]:gap-5">
                    <span aria-hidden="true" className="grid size-11.5 flex-none -rotate-8 place-items-center rounded-full border-[2.5px] border-on-field bg-field-lemon text-on-field">
                        <Icon name={icon} size="nav" />
                    </span>
                    {/* The words go under the name when they don't fit beside it. */}
                    <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
                        <span className="type-title font-bold">{name}</span>{' '}
                        <span className={`inline-flex items-center gap-1.5 text-meta font-semibold whitespace-nowrap ${isLoaded ? 'text-success' : 'text-error'}`}>
                            <Icon name={isLoaded ? 'mark-read' : 'error'} className="size-[1.2em]" />
                            {isLoaded ? 'Loaded' : 'Didn’t Load'}
                        </span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

function SnappedBar({ pieces, width, className }: { pieces: CSSProperties[]; width: string; className: string }) {
    return (
        <span className={`flex ${className}`} style={{ width }}>
            {pieces.map((style, index) => (
                <span key={index} className="failed-bar h-full" style={style} />
            ))}
        </span>
    );
}

// Each piece cut along the crack before it and the one after it; a menu row's thinner bar takes smaller teeth.
function pieceStyles(pieces: Piece[], size: 'article' | 'menu'): CSSProperties[] {
    const { gap, scale } = size === 'article' ? { gap: 6, scale: 1 } : { gap: 4.5, scale: 0.7 };

    return pieces.map(({ share, tilt, drop, crack }, index) => {
        const before = pieces[index - 1]?.crack;
        const end = crack ? crack.map(([x, y]) => `calc(100% - ${CRACK_PX - x * scale}px) ${y}%`) : ['100% 0', '100% 100%'];
        const start = before ? before.map(([x, y]) => `${x * scale + gap}px ${y}%`).reverse() : ['0 100%', '0 0'];

        return {
            flex: `${share} 0 0`,
            marginLeft: before ? -CRACK_PX : 0,
            borderRadius: `${before ? '0' : 'var(--radius-tag)'} ${crack ? '0 0' : 'var(--radius-tag) var(--radius-tag)'} ${before ? '0' : 'var(--radius-tag)'}`,
            rotate: `${tilt}deg`,
            translate: `0 ${drop}px`,
            transformOrigin: tilt > 0 ? '0 0' : '100% 0',
            clipPath: `polygon(${[...end, ...start].join(', ')})`,
        };
    });
}

// What the deleted account leaves in its dialog: a hand waving from the sticker's empty slot, and a leaving card signed by a
// newsletter, an article and a bookmark. They move once (components.css, "farewell"); how they rest is the design.

import type { CSSProperties, ReactNode } from 'react';

interface SignatureProps {
    // The category colour its paper takes.
    field: 'coral' | 'leaf' | 'sky';
    outline: string;
    // What waves, drawn behind the paper: it turns about `shoulder`, `side` first.
    arm?: { path: string; hand: [number, number]; shoulder: [number, number]; side: 1 | -1 };
    face: [number, number];
    // Its own lines. They stop short of the outline, which is light in the dark theme.
    children?: ReactNode;
}

const FINGERS = 'M37 58 30 27M46 54 44 16M57 54 59 17M66 58 73 28M38 74 17 56';
const PALM = 'M40 58H65L62 78H46L38 71Z';

// Its fingers and palm are drawn twice, wide in the edge's colour and then narrower in Lemon, so they join into one shape.
function Hand({ edge, fill }: { edge: string; fill: string }) {
    return (
        <g strokeLinecap="round" strokeLinejoin="round">
            <path d={`${FINGERS}${PALM}`} fill={edge} stroke={edge} strokeWidth={19} />
            <path d={`${FINGERS}${PALM}`} fill={fill} stroke={fill} strokeWidth={12} />
        </g>
    );
}

export function FarewellHand() {
    return (
        <span className="farewell-hand">
            <svg viewBox="0 0 100 100">
                <g className="farewell-palm">
                    <g transform="translate(2.5 2.5)" className="farewell-slab">
                        <Hand edge="var(--color-slab)" fill="var(--color-slab)" />
                    </g>
                    <Hand edge="var(--sheet-edge)" fill="var(--color-field-lemon)" />
                </g>
                <path className="farewell-air" d="M103 1Q113 14 113 30M-13 70Q-9 86 3 97" fill="none" strokeWidth={4} strokeLinecap="round" />
            </svg>
        </span>
    );
}

function Signature({ field, outline, arm, face: [x, y], children }: SignatureProps) {
    return (
        <span>
            <svg viewBox="0 0 100 100" fill="none" stroke="var(--color-on-field)" strokeWidth={4.2} strokeLinecap="round" strokeLinejoin="round">
                {arm && (
                    <g className="farewell-arm" style={{ transformOrigin: `${arm.shoulder[0]}px ${arm.shoulder[1]}px`, '--side': arm.side } as CSSProperties}>
                        <path d={arm.path} stroke="var(--sheet-edge)" strokeWidth={5} />
                        <circle cx={arm.hand[0]} cy={arm.hand[1]} r={8} fill="var(--color-paper)" stroke="var(--sheet-edge)" />
                    </g>
                )}
                <path d={outline} transform="translate(3 3)" className="farewell-slab" fill="var(--color-slab)" stroke="var(--color-slab)" />
                <path d={outline} fill={`var(--color-field-${field})`} stroke="var(--sheet-edge)" />
                {children}
                <g transform={`translate(${x} ${y})`}>
                    <circle cx={-12} r={4.25} fill="var(--color-on-field)" stroke="none" />
                    <circle cx={12} r={4.25} fill="var(--color-on-field)" stroke="none" />
                    <path d="M-6 13.6Q0 18.3 6 13.6" />
                </g>
            </svg>
        </span>
    );
}

export function FarewellCard({ id }: { id: string }) {
    return (
        <div id={id} className="farewell-card">
            <p className="farewell-wish">Happy Reading, Wherever You Go</p>
            <div className="farewell-from">
                <p>Thanks for reading with us.</p>
                <span aria-hidden="true" className="farewell-signed">
                    <Signature
                        field="coral"
                        outline="M8 40 44 9Q50 4 56 9L92 40Q95 43 95 47V84A9 9 0 0 1 86 93H14A9 9 0 0 1 5 84V47Q5 43 8 40Z"
                        arm={{ path: 'M6 62Q-12 56-13 36', hand: [-14, 28], shoulder: [6, 62], side: -1 }}
                        face={[50, 63]}
                    >
                        <path d="M9 45H91" />
                    </Signature>
                    <Signature field="leaf" outline="M24 5H62L84 27V88A7 7 0 0 1 77 95H24A7 7 0 0 1 17 88V12A7 7 0 0 1 24 5Z" face={[49, 44]}>
                        <path d="M64 9V25H80Z" fill="var(--color-paper)" stroke="none" />
                        <path d="M62 9V27H80M31 82H70" />
                    </Signature>
                    <Signature
                        field="sky"
                        outline="M25 5H75A7 7 0 0 1 82 12V95L50 77 18 95V12A7 7 0 0 1 25 5Z"
                        arm={{ path: 'M82 46Q100 40 101 18', hand: [102, 10], shoulder: [82, 46], side: 1 }}
                        face={[50, 32]}
                    />
                </span>
            </div>
        </div>
    );
}

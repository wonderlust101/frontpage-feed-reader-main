// What the deleted account leaves in its dialog: a hand waving from the sticker's empty slot, and a leaving card signed by a
// newsletter, an article and a bookmark. They move once (delete-account.css, "farewell"); how they rest is the design.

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

// The fingers, the thumb and the skin between it and the first finger, each a line as thick as a finger. They run into the palm.
const LIMBS =
    'M36.8 55 29.2 25.5M47.9 52.5 45 14.3M59.2 52.5 62 15.3M69.6 56.5 77.6 29M52.7 79.5C43.7 79.5 33.2 69 16.8 52M22.1 57.5A7.95 7.95 0 0 0 35.5 49.9';
const PALM = 'M36.8 55 47.9 52.5H59.2L69.6 56.5C67.2 65 66 69 64 73.5S59.2 79.5 52.7 79.5L42.2 74Z';
// Between the fingers, up to where they part by themselves.
const GAPS = 'M41.8 50.4 39.4 34.5M53.5 48.7 53.5 29.3M64.9 51.3 67.4 36.3';

function HandShape({ color, width }: { color: string; width: number }) {
    return (
        <>
            <path d={LIMBS} fill="none" stroke={color} strokeWidth={width} />
            <path d={PALM} fill={color} stroke={color} strokeWidth={width} />
        </>
    );
}

// Drawn wide in the edge's colour, then narrower in Lemon, so its parts join into one shape with an even outline.
export function FarewellHand() {
    return (
        <span className="farewell-hand">
            <svg viewBox="0 0 100 100" strokeLinecap="round" strokeLinejoin="round">
                <g className="farewell-palm">
                    <g transform="translate(2.5 2.5)" className="farewell-slab">
                        <HandShape color="var(--color-slab)" width={18.9} />
                    </g>
                    <HandShape color="var(--sheet-edge)" width={18.9} />
                    <HandShape color="var(--color-field-lemon)" width={12.1} />
                    <path d={GAPS} fill="none" stroke="var(--sheet-edge)" strokeWidth={2.5} />
                </g>
                <path className="farewell-air" d="M103 1Q113 14 113 30M-13 70Q-9 86 3 97" fill="none" strokeWidth={4} />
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

// How a feed works, in three drawings that never change, made of the parts Frontpage draws with: paper with ink edges, bars for text,
// round stickers. Sky and Lemon only: no mood wears Sky, so a drawing never reads as a category.

import type { ReactNode } from 'react';
import './how-it-works.css';

interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

const STEPS = [
    { say: 'You follow a site’s feed', Drawing: Site },
    { say: 'It posts something new', Drawing: Story },
    { say: 'It’s on your front page', Drawing: FrontPage },
];

export function HowItWorks() {
    return (
        // The role is spelled out: Safari drops it from a list without numbers.
        <ol role="list" aria-label="How a feed works" className="how-it-works">
            {STEPS.map(({ say, Drawing }) => (
                <li key={say}>
                    <Drawing />
                    <span>{say}</span>
                </li>
            ))}
        </ol>
    );
}

// A site in its browser window, with Following's lemon check on it.
function Site() {
    return (
        <Art>
            <g transform="rotate(-3 66 54)">
                <Sheet x={16} y={14} w={96} h={74} />
                <path d="M16 32h96" className="how-line" />
                {[25, 33, 41].map((x) => <circle key={x} cx={x} cy={23} r={2.4} className="how-ink" />)}
                <Bar x={52} y={19} w={52} h={8} soft />
                <Bar x={26} y={42} w={46} h={7} />
                <Bar x={26} y={56} w={64} soft />
                <Bar x={26} y={65} w={56} soft />
                <Bar x={26} y={74} w={36} soft />
            </g>
            <g transform="rotate(-8 104 82)">
                <circle cx={106.5} cy={84.5} r={16} className="how-slab" />
                <circle cx={104} cy={82} r={16} className="how-sticker" />
                <path d="m96.5 82.5 5 5 10-11" className="how-check" />
            </g>
        </Art>
    );
}

// Its new story, just out: three short strokes of joy at its corner.
function Story() {
    return (
        <Art>
            <g transform="rotate(3 66 56)">
                <Sheet x={26} y={16} w={78} h={80} />
                <Photo x={34} y={24} w={62} h={34} />
                <Bar x={34} y={65} w={54} h={6} />
                <Bar x={34} y={77} w={60} soft />
                <Bar x={34} y={85} w={38} soft />
            </g>
            <path d="M112 21l7-8M115.5 29.5l10-4M104 15l2.5-9.5" className="how-joy" />
        </Art>
    );
}

// The front page: Frontpage's own mark on top, and the same story pressed onto its empty spot.
function FrontPage() {
    return (
        <Art>
            <g transform="rotate(-2 66 54)">
                <Sheet x={16} y={8} w={98} h={90} />
                <svg x={25} y={15} width={15} height={15} viewBox="0 0 32 32">
                    <rect width="32" height="32" rx="7" className="how-lemon" />
                    <g className="how-ink">
                        <rect x="8" y="7" width="5" height="18" rx="1" />
                        <rect x="8" y="7" width="16" height="5" rx="2.5" />
                        <rect x="8" y="14.5" width="10" height="5" rx="2.5" />
                        <circle cx="22.5" cy="17" r="2.5" />
                    </g>
                </svg>
                <Bar x={45} y={19.5} w={42} h={6} />
                <path d="M25 36.5h80" className="how-line" />
                <rect x={26} y={44} width={48} height={44} rx={5} className="how-spot" />
                <Bar x={82} y={46} w={23} soft />
                <Bar x={82} y={55} w={19} soft />
                <Bar x={82} y={64} w={23} soft />
                <Bar x={82} y={73} w={21} soft />
                <Bar x={82} y={82} w={13} soft />
            </g>
            <g className="how-lands">
                <g transform="rotate(4 50 64)">
                    <Sheet x={24} y={43} w={50} h={46} r={6} />
                    <Photo x={29} y={48} w={40} h={22} />
                    <Bar x={29} y={75} w={36} h={4.5} />
                    <Bar x={29} y={82} w={24} h={3} soft />
                </g>
            </g>
        </Art>
    );
}

function Art({ children }: { children: ReactNode }) {
    return (
        <svg viewBox="0 0 132 108" aria-hidden="true" className="how-art">
            {children}
        </svg>
    );
}

function Sheet({ x, y, w, h, r = 8 }: Box & { r?: number }) {
    return (
        <>
            <rect x={x + 3} y={y + 3} width={w} height={h} rx={r} className="how-slab" />
            <rect x={x} y={y} width={w} height={h} rx={r} className="how-paper" />
        </>
    );
}

// A line of text: ink for a headline, soft for the rest.
function Bar({ x, y, w, h = 4, soft = false }: Omit<Box, 'h'> & { h?: number; soft?: boolean }) {
    return <rect x={x} y={y} width={w} height={h} rx={h / 2} className={soft ? 'how-soft' : 'how-ink'} />;
}

// The story's picture: hills under a sun.
function Photo({ x, y, w, h }: Box) {
    return (
        <svg x={x} y={y} width={w} height={h} viewBox="0 0 60 34" preserveAspectRatio="none" overflow="visible">
            <rect width="60" height="34" rx="4" className="how-sky" />
            <circle cx="45" cy="11" r="5" className="how-sun" />
            <path d="M1 30 17 15a3 3 0 0 1 4 0l9 8.5 5.5-5a3 3 0 0 1 4 0L59 32a4 4 0 0 1-3 2H4a4 4 0 0 1-3-4Z" className="how-ink" />
            <rect width="60" height="34" rx="4" className="how-line" />
        </svg>
    );
}

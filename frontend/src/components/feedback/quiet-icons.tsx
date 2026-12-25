// The quiet warnings' four little pictures, in the same colours in both themes: paper and ink with one amber part.

import type { ReactNode } from 'react';

const LINE = { strokeWidth: 2.2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const PAPER = 'fill-on-ink stroke-on-field';
const AMBER = 'fill-quiet-mark stroke-on-field';
const LETTERS = 'fill-on-field font-display font-bold';

const PICTURES = {
    count: (
        <>
            <path d="M4 20l4-10a3 3 0 0 1 3-2h13a3 3 0 0 1 3 2l4 10v8a3.5 3.5 0 0 1-3.5 3.5h-20A3.5 3.5 0 0 1 4 28z" className={PAPER} {...LINE} />
            <path d="M4 20h7l2 4h9l2-4h7" className="fill-none stroke-on-field" {...LINE} />
            <circle cx="26.5" cy="9.5" r="8" className={AMBER} {...LINE} />
            <text x="26.5" y="13.7" textAnchor="middle" fontSize="12" className={LETTERS}>?</text>
        </>
    ),
    pictures: (
        <>
            <rect x="3.5" y="7" width="29" height="23" rx="5" className={PAPER} {...LINE} />
            <path d="M4.5 26.5l8-9 6 6 4-4 9 8a4 4 0 0 1-3.5 2.5H8a4 4 0 0 1-3.5-3.5z" className={AMBER} {...LINE} />
            <circle cx="24" cy="13.5" r="2" className="fill-on-field" />
            <path d="M6 4l25 29" className="stroke-on-ink" strokeWidth="6" strokeLinecap="round" />
            <path d="M6 4l25 29" className="stroke-on-field" {...LINE} strokeWidth="2.6" />
        </>
    ),
    font: (
        <>
            <path d="M6 4.5h17l8 8V28a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6z" className={PAPER} {...LINE} />
            <path d="M23 4.5v5a3 3 0 0 0 3 3h5z" className={AMBER} {...LINE} />
            <text x="17.5" y="26.5" textAnchor="middle" fontSize="14" className={LETTERS}>Aa</text>
        </>
    ),
    feed: (
        <>
            <rect x="5" y="5" width="26" height="26" rx="6" className={PAPER} {...LINE} />
            <path d="M5 13V11a6 6 0 0 1 6-6h14a6 6 0 0 1 6 6v2z" className={AMBER} {...LINE} />
            <text x="18" y="27" textAnchor="middle" fontSize="13" className={LETTERS}>30</text>
        </>
    ),
} satisfies Record<string, ReactNode>;

export type QuietIconName = keyof typeof PICTURES;

export function QuietIcon({ name }: { name: QuietIconName }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 36 36" className="size-8.5 flex-none -rotate-6 overflow-visible">
            {PICTURES[name]}
        </svg>
    );
}

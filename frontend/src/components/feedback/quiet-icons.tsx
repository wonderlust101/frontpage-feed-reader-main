// The quiet bars' little pictures, in the same colours in both themes: paper and ink with one amber part, red for a failure.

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
    // A feed's tile and a magnifying glass that found nothing; its light edge keeps it whole on a dark page.
    search: (
        <>
            <rect x="3.5" y="3.5" width="24" height="24" rx="6" className={PAPER} {...LINE} />
            <path d="M9.5 14.2a7.6 7.6 0 0 1 7.6 7.6M9.5 9a12.8 12.8 0 0 1 12.8 12.8" className="fill-none stroke-on-field" {...LINE} />
            <circle cx="10.4" cy="20.9" r="1.9" className="fill-on-field" />
            <path d="M30.2 30.2l4 4" className="stroke-on-ink" {...LINE} strokeWidth="7.6" />
            <circle cx="25" cy="25" r="7.6" className="stroke-on-ink" {...LINE} strokeWidth="5.6" />
            <path d="M30.2 30.2l4 4" className="stroke-on-field" {...LINE} strokeWidth="4.2" />
            <circle cx="25" cy="25" r="7.6" className="fill-destructive stroke-on-field" {...LINE} />
            <path d="M22.4 22.4l5.2 5.2M27.6 22.4l-5.2 5.2" className="stroke-on-ink" {...LINE} />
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

// A date heading: the day in Bricolage, the date quiet, the unread count as an ink pill on the right, over a 3px stripe in
// the page colour. Sticky under the shell header; its section releases it at the day's end.

import { NO_COLOR } from '@/components/ui/page-rule';
import type { DayGroup } from '../day-groups';

interface DateHeadingProps {
    group: Pick<DayGroup, 'label' | 'range'>;
    // CSS colour: lemon on All items and Uncategorized, else the page colour.
    stripe: string;
    // The pill's text is empty at 0 and its box stays, so marking rows read moves nothing.
    unread: number;
    // What a screen reader hears ("1 unread of 2 articles").
    spokenCount: string;
}

// Under the shell header (4rem); above the rows (z-10) and their menus, below the header (z-20). Its height is --date-heading-h,
// which rows add to the header for their scroll margin (scroll-mt on the row).
export const HEADING_STICKY_TOP = 'top-16';

// "No color" draws the page rule's 1.5px ink line, as the page's own rule does (its pale fill reads as an empty bar); the
// padding takes the other 1.5px, so the heading's box and text stay where a coloured stripe puts them.
const NO_COLOR_STRIPE = { borderBottomColor: 'var(--color-rule)', borderBottomWidth: '1.5px', paddingBottom: 'calc(0.5rem + 1.5px)' };

// The day, the date and the pill share one baseline on a row pinned to the stripe; the pill keeps the last column when
// a day has no date. Its 4px inset keeps the day near flush with the page title above.
export function DateHeading({ group, stripe, unread, spokenCount }: DateHeadingProps) {
    return (
        <h2
            className={`sticky ${HEADING_STICKY_TOP} z-15 grid h-(--date-heading-h) grid-cols-[auto_minmax(0,1fr)_auto] content-end items-baseline gap-x-2.5 border-b-[3px] bg-workspace px-1 pb-2 text-ink`}
            style={stripe === NO_COLOR ? NO_COLOR_STRIPE : { borderBottomColor: stripe }}
        >
            <span className="font-display text-title font-bold whitespace-nowrap">{group.label}</span>
            {group.range && <span className="min-w-0 truncate text-meta text-muted">{group.range}</span>}
            <span className="sr-only">{spokenCount}</span>
            <span aria-hidden="true" className="col-start-3 grid h-6 min-w-6 place-items-center rounded-full bg-ink px-2 text-meta leading-none font-semibold text-ground empty:invisible">
                {unread > 0 ? unread : ''}
            </span>
        </h2>
    );
}

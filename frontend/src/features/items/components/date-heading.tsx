// A date heading: the day in Bricolage, the date quiet, the unread count as an ink pill on the right ("30 unread", the bare
// number on a phone), over a 3px stripe in the page colour. Sticky under the shell header; released at the day's end.

import type { DayGroup } from '../day-groups';
import type { ItemScope } from '../items-query';

interface DateHeadingProps {
    group: Pick<DayGroup, 'label' | 'range'>;
    // CSS colour, from dayStripe.
    stripe: string;
    // The pill's text is empty at 0 and its box stays, so marking rows read moves nothing.
    unread: number;
    // What a screen reader hears ("1 unread of 2 articles").
    spokenCount: string;
}

// A list's day stripe: lemon on All items, else the page colour (Uncategorized's is its stone). The skeleton draws it too.
export function dayStripe(scope: ItemScope, pageColor: string): string {
    return scope.kind === 'all' ? 'var(--color-field-lemon)' : pageColor;
}

// Under the shell header (--shell-header-h); above the rows (z-10) and their menus, below the header (z-20). Its height is --date-heading-h,
// which rows add to the header for their scroll margin (scroll-mt on the row).
const HEADING_STICKY_TOP = 'top-(--shell-header-h)';

// The day, the date and the pill share one baseline on a row pinned to the stripe; the pill keeps the last column when
// a day has no date. Its 4px inset keeps the day near flush with the page title above.
export function DateHeading({ group, stripe, unread, spokenCount }: DateHeadingProps) {
    return (
        <h2
            className={`@container sticky ${HEADING_STICKY_TOP} z-15 grid h-(--date-heading-h) grid-cols-[auto_minmax(0,1fr)_auto] content-end items-baseline gap-x-2.5 border-b-[3px] bg-workspace px-1 pb-2 text-ink`}
            style={{ borderBottomColor: stripe }}
        >
            <span className="font-display text-title font-bold whitespace-nowrap">{group.label}</span>
            {group.range && <span className="min-w-0 truncate text-meta text-muted">{group.range}</span>}
            <span className="sr-only">, {spokenCount}</span>
            <span aria-hidden="true" className="col-start-3 grid min-h-6 min-w-6 place-items-center rounded-full bg-ink px-2 text-meta leading-none font-semibold whitespace-nowrap text-ground empty:invisible">
                {unread > 0 && (
                    <span>
                        {unread.toLocaleString()}
                        <span className="@max-[24em]:hidden"> unread</span>
                    </span>
                )}
            </span>
        </h2>
    );
}

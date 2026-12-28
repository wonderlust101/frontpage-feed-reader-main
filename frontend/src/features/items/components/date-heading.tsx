// A date heading: the day in Bricolage, the date quiet, then the day's unread count in bold ("Friday, Dec 11 · 7 unread"),
// over a 3px stripe in the page colour. Sticky under the shell header; released at the day's end.

import type { ReactNode } from 'react';
import type { ItemScope } from '../items-query';

interface DateHeadingProps {
    // A list's range is text; the landing's is a component that knows the visitor's day.
    group: { label: string; range: ReactNode };
    // CSS colour, from dayStripe.
    stripe: string;
    // Gone at 0; nothing follows it, so marking rows read moves nothing.
    unread: number;
    // What a screen reader hears ("1 unread of 2 articles").
    spokenCount: string;
}

// A list's day stripe: lemon on All Items, else the page colour (Uncategorized's is its stone). The skeleton draws it too.
export function dayStripe(scope: ItemScope, pageColor: string): string {
    return scope.kind === 'all' ? 'var(--color-field-lemon)' : pageColor;
}

// Under the shell header (--shell-header-h); above the rows (z-10) and their menus, below the header (z-20). Its height is
// --date-heading-h (taller only when wrapped), which rows add to the header for their scroll margin (scroll-mt on the row).
const HEADING_STICKY_TOP = 'top-(--shell-header-h)';

// The day, the date and the count share one baseline on a row pinned to the stripe; a long date is cut before the
// count. Where even the count can't sit beside the day (large text on a phone), the date and count drop under it and the
// heading grows to hold both lines. Its 4px inset keeps the day near flush with the page title above.
export function DateHeading({ group, stripe, unread, spokenCount }: DateHeadingProps) {
    return (
        <h2
            className={`@container sticky ${HEADING_STICKY_TOP} z-15 flex min-h-(--date-heading-h) flex-wrap content-end items-baseline gap-x-2.5 border-b-[3px] bg-workspace px-1 pb-2 text-ink`}
            style={{ borderBottomColor: stripe }}
        >
            <span suppressHydrationWarning className="font-display text-title font-bold whitespace-nowrap">{group.label}</span>
            {/* Its basis is 0 and its least width room for a count, kept at 0 unread too: it wraps only where a count
                couldn't sit beside the day, never because one came or went. */}
            <span className="flex min-w-[7em] grow basis-0 text-meta">
                {group.range && <span suppressHydrationWarning className="w-0 max-w-fit grow truncate text-muted">{group.range}</span>}
                {unread > 0 && (
                    <span suppressHydrationWarning aria-hidden="true" className="flex-none font-bold whitespace-pre">
                        {group.range ? ' · ' : ''}
                        {unread.toLocaleString()} unread
                    </span>
                )}
            </span>
            <span className="sr-only">, {spokenCount}</span>
        </h2>
    );
}

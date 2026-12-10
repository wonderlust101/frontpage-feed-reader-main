// A day folder: a tab heading (label, dates, count), solid in the page colour for Today and tinted for older days, over
// a panel whose 4px left spine carries the same colour.

import { useId, type ReactNode } from 'react';
import type { DayGroup } from '../day-groups';

interface DayFolderProps {
    group: Pick<DayGroup, 'label' | 'range'>;
    color: string;
    isToday: boolean;
    // The badge shows `countLabel` ("6", "4 shown"); a screen reader hears `spokenCount` ("6 articles", "4 shown").
    countLabel: string;
    spokenCount: string;
    // The region's name when it must differ from the tab's words (a second folder of the same list on the page).
    name?: string;
    // Beside text being read (the reader's margin window): no tab fill, a plain count and a 2px spine.
    quiet?: boolean;
    // The count as plain text rather than the ink pill (which reads as the sidebar's unread badge); quiet implies it. On a
    // filled tab it is ink-2: meta grey falls under 4.5:1 on a field tint in dark.
    plainCount?: boolean;
    // At the tab line's end, outside the heading: the folder's own action (Mark N as read).
    action?: ReactNode;
    children: ReactNode;
}

// The unread pill: on-field ink on Today's solid field tab; elsewhere the sidebar's ink pill, which turns light in dark mode
// so it stands off a dark tinted tab as the sidebar's does.
const PILL_TONE = { onField: 'bg-on-field text-paper', ink: 'bg-ink text-ground' } as const;

// Shared with the skeleton. The tab sits on the top-left corner, so that one stays square.
export const FOLDER_PANEL = '@container overflow-clip rounded-tr-panel rounded-b-panel border border-l-4 border-edge bg-ground';
export const FOLDER_TAB = 'relative top-px rounded-tr-control border border-b-0 border-l-4 border-edge';

// The quiet form of both: the same shape with no fill and a 2px spine.
const QUIET_PANEL = FOLDER_PANEL.replace('border-l-4', 'border-l-2').replace('bg-ground', 'bg-transparent');
const QUIET_TAB = FOLDER_TAB.replace('border-l-4', 'border-l-2');

export function DayFolder({ group, color, isToday, countLabel, spokenCount, name, quiet = false, plainCount = quiet, action, children }: DayFolderProps) {
    const headingId = useId();
    const tabFill = isToday ? color : `light-dark(color-mix(in srgb, ${color} 25%, transparent), color-mix(in srgb, ${color} 16%, transparent))`;

    return (
        <section aria-labelledby={name ? undefined : headingId} aria-label={name} className="day-folder">
            <div className="flex flex-wrap items-end justify-between gap-x-3">
                <h2
                    id={headingId}
                    className={`${quiet ? QUIET_TAB : FOLDER_TAB} inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3.5 py-1.5 ${isToday ? 'day-tab-today text-on-field' : 'text-ink'}`}
                    style={quiet ? { borderLeftColor: color } : { borderLeftColor: color, background: tabFill }}
                >
                    <span className="font-display text-ui font-bold">{group.label}</span>{' '}
                    {group.range && <span className="text-meta">{group.range}</span>}{' '}
                    <span className="sr-only">{spokenCount}</span>
                    <span
                        aria-hidden="true"
                        className={
                            plainCount
                                ? `h-6 leading-6 empty:invisible text-meta font-medium ${quiet ? 'text-muted' : 'text-ink-2'}`
                                : `grid h-6 min-w-6 place-items-center rounded-full empty:invisible px-2 text-meta leading-none font-semibold ${PILL_TONE[isToday ? 'onField' : 'ink']}`
                        }
                    >
                        {countLabel}
                    </span>
                </h2>
                {action && <span className="flex pb-1.5 text-meta">{action}</span>}
            </div>
            <ul className={quiet ? QUIET_PANEL : FOLDER_PANEL} style={{ borderLeftColor: color }}>
                {children}
            </ul>
        </section>
    );
}

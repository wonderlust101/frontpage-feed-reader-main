// Day folders (Today, Yesterday, weeks, months) and the one time shown per row, all in the reader's own time zone.

import type { ItemSummary } from '@frontpage/shared';

export type DayKind = 'today' | 'yesterday' | 'this-week' | 'last-week' | 'month';

export interface DayGroup {
    key: string;
    kind: DayKind;
    label: string;
    range: string;
    items: ItemSummary[];
}

export interface DayOptions {
    timeZone: string;
    locale: string;
    // 1 = Monday ... 7 = Sunday
    weekStart: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export interface RowTime {
    label: string;
    dateTime: string;
    full: string;
    // Put in by the new articles button, and not read yet.
    isNew?: boolean;
}

const DAY_MS = 86_400_000;
const WEEK_STARTS: DayOptions['weekStart'][] = [1, 2, 3, 4, 5, 6, 7];

// A reader's lists need fewer than ten.
const MAX_FORMATS = 500;

const FORMATS = new Map<string, Intl.DateTimeFormat>();

// Built once per locale, zone and fields: a long list asks for 3 to 5 per row, and building one is slow.
function dateFormat(locale: string, fields: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    const key = `${locale} ${JSON.stringify(fields)}`;
    const known = FORMATS.get(key);

    if (known)
        return known;

    // The server formats for every reader's zone and locale.
    if (FORMATS.size >= MAX_FORMATS)
        FORMATS.clear();

    const format = new Intl.DateTimeFormat(locale, fields);

    FORMATS.set(key, format);

    return format;
}

// A calendar day as a whole number (days since 1970 in the reader's zone). `Date.getDate()` would use the machine's zone.
function dayOf(date: Date, timeZone: string): number {
    const parts = dateFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date);
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);

    return Date.UTC(part('year'), part('month') - 1, part('day')) / DAY_MS;
}

// A day number as a noon-UTC date, so formatting it in UTC always shows that same day.
const dateOfDay = (day: number) => new Date(day * DAY_MS + DAY_MS / 2);

const dayText = (day: number, locale: string, fields: Intl.DateTimeFormatOptions) =>
    dateFormat(locale, { timeZone: 'UTC', ...fields }).format(dateOfDay(day));

function rangeText(first: number, last: number, locale: string): string {
    const start = dayText(first, locale, { month: 'short', day: 'numeric' });

    if (last <= first) {
        return start;
    }

    const sameMonth = dateOfDay(first).getUTCMonth() === dateOfDay(last).getUTCMonth();

    return `${start} – ${sameMonth ? dayText(last, locale, { day: 'numeric' }) : dayText(last, locale, { month: 'short', day: 'numeric' })}`;
}

const yearOf = (day: number) => dateOfDay(day).getUTCFullYear();

export function groupByDay(items: ItemSummary[], now: Date, options: DayOptions): DayGroup[] {
    const { timeZone, locale, weekStart } = options;
    const today = dayOf(now, timeZone);
    const yesterday = today - 1;
    const weekday = dateOfDay(today).getUTCDay() || 7;
    const thisWeek = today - ((weekday - weekStart + 7) % 7);
    const lastWeek = thisWeek - 7;
    // Last week stops before Yesterday when Yesterday falls in it (on a week's first day).
    const lastWeekEnd = Math.min(thisWeek - 1, yesterday - 1);
    const groups = new Map<string, DayGroup>();

    for (const item of items) {
        const day = dayOf(new Date(item.sortAt), timeZone);
        let group: Omit<DayGroup, 'items'>;

        if (day >= today) {
            group = { key: 'today', kind: 'today', label: 'Today', range: dayText(today, locale, { weekday: 'long', month: 'short', day: 'numeric' }) };
        } else if (day === yesterday) {
            group = { key: 'yesterday', kind: 'yesterday', label: 'Yesterday', range: dayText(yesterday, locale, { weekday: 'long', month: 'short', day: 'numeric' }) };
        } else if (day >= thisWeek) {
            group = { key: 'this-week', kind: 'this-week', label: 'This Week', range: rangeText(thisWeek, yesterday - 1, locale) };
        } else if (day >= lastWeek) {
            group = { key: 'last-week', kind: 'last-week', label: 'Last Week', range: rangeText(lastWeek, lastWeekEnd, locale) };
        } else {
            const first = dateOfDay(day);
            const year = first.getUTCFullYear();
            const month = first.getUTCMonth();

            // The label already names the month; a range would say it again.
            group = {
                key: `${year}-${String(month + 1).padStart(2, '0')}`,
                kind: 'month',
                label: dayText(day, locale, year === yearOf(today) ? { month: 'long' } : { month: 'long', year: 'numeric' }),
                range: '',
            };
        }

        const existing = groups.get(group.key);

        if (existing) {
            existing.items.push(item);
        } else {
            groups.set(group.key, { ...group, items: [item] });
        }
    }

    // Items arrive newest first, so insertion order is already newest group first.
    return [...groups.values()];
}

const clockOf = (date: Date, { locale, timeZone }: DayOptions) =>
    dateFormat(locale, { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);

function dayOfDate(date: Date, now: Date, { locale, timeZone }: DayOptions, month: 'short' | 'long' = 'short'): string {
    const sameYear = yearOf(dayOf(date, timeZone)) === yearOf(dayOf(now, timeZone));

    return dateFormat(locale, { timeZone, month, day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) }).format(date);
}

// 'recent' is the clock today, and the day with the clock on any other day.
export function formatDate(iso: string, style: 'clock' | 'day' | 'long-day' | 'recent', now: Date, options: DayOptions): string {
    const date = new Date(iso);

    if (style === 'recent')
        return dayOf(date, options.timeZone) === dayOf(now, options.timeZone) ? clockOf(date, options) : `${dayOfDate(date, now, options)}, ${clockOf(date, options)}`;

    return style === 'clock' ? clockOf(date, options) : dayOfDate(date, now, options, style === 'long-day' ? 'long' : 'short');
}

// A lone article's time, as its row in a list would show it (groupByDay reads only `sortAt`). With no "Yesterday" folder
// above it to give the clock its day, yesterday's time names the day itself: "Yesterday 8:30 PM".
export function timeOf(sortAt: string, now: Date, options: DayOptions): RowTime {
    const [group] = groupByDay([{ sortAt } as ItemSummary], now, options);
    const time = rowTime(sortAt, group?.kind ?? 'month', now, options);

    return group?.kind === 'yesterday' ? { ...time, label: `Yesterday ${time.label}` } : time;
}

// How long ago, in words, beside a full date that already has the day and the time: today as a row says it ("2h ago"),
// then "yesterday", "3 days ago", "last week", "2 months ago" in the reader's locale, so the two never repeat each other.
export function agoOf(iso: string, now: Date, options: DayOptions): string {
    const [group] = groupByDay([{ sortAt: iso } as ItemSummary], now, options);

    if (group?.kind === 'today')
        return rowTime(iso, 'today', now, options).label;

    // Days on the calendar, as the lists' folders count them.
    const days = Math.max(1, dayOf(now, options.timeZone) - dayOf(new Date(iso), options.timeZone));
    const [value, unit]: [number, Intl.RelativeTimeFormatUnit] =
        days < 7 ? [days, 'day'] : days < 30 ? [Math.round(days / 7), 'week'] : days < 365 ? [Math.round(days / 30), 'month'] : [Math.round(days / 365), 'year'];

    return new Intl.RelativeTimeFormat(options.locale, { numeric: 'auto' }).format(-value, unit);
}

export function rowTime(sortAt: string, kind: DayKind, now: Date, options: DayOptions): RowTime {
    const date = new Date(sortAt);
    const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
    let label: string;

    if (kind === 'today') {
        label = minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)}h ago`;
    } else if (kind === 'yesterday') {
        label = clockOf(date, options);
    } else if (kind === 'month') {
        label = dayOfDate(date, now, options);
    } else {
        label = `${dateFormat(options.locale, { timeZone: options.timeZone, weekday: 'short' }).format(date)} ${clockOf(date, options)}`;
    }

    return {
        label,
        dateTime: sortAt,
        full: dateFormat(options.locale, { timeZone: options.timeZone, dateStyle: 'long', timeStyle: 'short' }).format(date),
    };
}

interface WeekInfoLocale {
    getWeekInfo(): { firstDay: number };
}

// `getWeekInfo` isn't in TypeScript's lib, and Firefox lacks it.
function hasWeekInfo(locale: Intl.Locale): locale is Intl.Locale & WeekInfoLocale {
    return 'getWeekInfo' in locale && typeof locale.getWeekInfo === 'function';
}

let readerOptions: DayOptions | undefined;

// Browser only: reads the reader's zone and locale once per page load, since every list and time asks on every render.
export function readerDayOptions(): DayOptions {
    if (readerOptions)
        return readerOptions;

    const { timeZone, locale } = new Intl.DateTimeFormat().resolvedOptions();
    const parsed = new Intl.Locale(locale);
    const firstDay = hasWeekInfo(parsed) ? parsed.getWeekInfo().firstDay : 1;

    readerOptions = { timeZone, locale, weekStart: WEEK_STARTS.find((day) => day === firstDay) ?? 1 };

    return readerOptions;
}

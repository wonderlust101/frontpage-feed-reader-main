// The reader's time zone, locale and first day of the week, kept on the device in a cookie the server reads, so a list comes
// drawn in the reader's own days and times. Until a visit has written it, only the browser can draw them.

import type { DayOptions } from './day-groups';

export const DAY_OPTIONS_COOKIE = 'frontpage-days';

const A_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export function dayOptionsCookie({ timeZone, locale, weekStart }: DayOptions): string {
    return `${DAY_OPTIONS_COOKIE}=${timeZone}|${locale}|${weekStart}; path=/; max-age=${A_YEAR_IN_SECONDS}; samesite=lax`;
}

// null for a missing or edited cookie, and for a zone or a locale this server doesn't know.
export function parseDayOptions(value: string | undefined): DayOptions | null {
    const [, timeZone, locale, weekStart] = value?.match(/^([^|]+)\|([^|]+)\|([1-7])$/) ?? [];

    if (!timeZone || !locale)
        return null;

    try {
        new Intl.DateTimeFormat(locale, { timeZone });

        // The browser's own words for them, never this server's: the browser draws the same list with them.
        return Intl.DateTimeFormat.supportedLocalesOf(locale).length > 0 ? { timeZone, locale, weekStart: Number(weekStart) as DayOptions['weekStart'] } : null;
    } catch {
        return null;
    }
}

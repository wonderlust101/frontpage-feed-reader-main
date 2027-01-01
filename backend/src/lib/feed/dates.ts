interface DateParts {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    millisecond: number;
}

const ISO = pattern(
    /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/, // 2024-10-02
    /(?:(?:\s*T|\s)(?<hour>\d{2}):(?<minute>\d{2})(?::(?<second>\d{2})(?:\.(?<fraction>\d+))?)?)?/, // T15:00:00.123 (optional; seconds optional)
    /\s*(?<zone>Z|[+-]\d{2}(?::?\d{2})?)?/, // Z / +02:00 / +05 (optional)
);

const RFC822 = pattern(
    /(?:[a-z]+,?\s*)?/, // Wed, (optional day name)
    /(?<day>\d{1,2})\s+/, // 2 / 02
    /(?<month>[a-z]+\.?)\s+/, // Oct / October
    /(?<year>\d{2}|\d{4})/, // 24 / 2024
    /(?:\s+(?<hour>\d{1,2}):(?<minute>\d{2})(?::(?<second>\d{2})(?:\.(?<fraction>\d+))?)?)?/, // 15:00:00 / 9:05 / 15:00:00.000 (optional; seconds optional)
    /\s*(?:(?<zone>[a-z]*[+-]\d{1,2}(?::?\d{2})?|[a-z]+)(?:\s*\([^()]*\))?)?/, // GMT / CET / +0000 / GMT+0530 / +0000 (UTC) (optional)
);

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const ZONE_OFFSET_HOURS: Record<string, number> = {
    UT: 0,
    UTC: 0,
    GMT: 0,
    Z: 0,
    EST: -5,
    EDT: -4,
    CST: -6,
    CDT: -5,
    MST: -7,
    MDT: -6,
    PST: -8,
    PDT: -7,
    AKST: -9,
    AKDT: -8,
    HST: -10,
    NST: -3.5,
    NDT: -2.5,
    BRT: -3,
    ART: -3,
    WET: 0,
    WEST: 1,
    CET: 1,
    CEST: 2,
    EET: 2,
    EEST: 3,
    MSK: 3,
    WAT: 1,
    CAT: 2,
    SAST: 2,
    EAT: 3,
    PKT: 5,
    NPT: 5.75,
    WIB: 7,
    HKT: 8,
    SGT: 8,
    JST: 9,
    KST: 9,
    AWST: 8,
    ACST: 9.5,
    ACDT: 10.5,
    AEST: 10,
    AEDT: 11,
    NZST: 12,
    NZDT: 13,
};

// A numeric zone, optionally after GMT/UTC/UT: "+0530", "-05:00", "+05", "GMT+0530".
const NUMERIC_OFFSET = /^(?:GMT|UTC|UT)?(?<sign>[+-])(?<hours>\d{1,2})(?::?(?<minutes>\d{2}))?$/i;

const MAX_OFFSET_HOURS = 14;
const EARLIEST_FEED_TIME = Date.UTC(1995, 0, 1);
const FUTURE_SLACK_MS = 24 * 60 * 60 * 1000;

const TWO_DIGIT_YEAR_PIVOT = 70;

/**
 * Parses a feed date (RFC 822 in RSS, ISO 8601 in Atom) into an ISO 8601 UTC string. It never guesses.
 *
 * @param value - The date as the feed wrote it.
 * @param now - The current time in ms; dates more than a day after it are refused. Tests pass a fixed one.
 * @returns The date in UTC, or null for an unknown format, an ambiguous zone name (IST, BST, AST…), a date that can't
 * exist, or one before 1995 or over a day ahead.
 * @example
 * parseFeedDate('Wed, 02 Oct 2024 15:00:00 +0200') // → '2024-10-02T13:00:00.000Z'
 * parseFeedDate('2024-10-02 15:00 IST') // → null
 */
export function parseFeedDate(value: string | null | undefined, now: number = Date.now()): string | null {
    const input = value?.replace(/\s+/g, ' ').trim() ?? '';
    const groups = input.match(ISO)?.groups ?? input.match(RFC822)?.groups;

    if (!groups)
        return null;

    const parts = toDateParts(groups);
    const offset = toOffsetMinutes(groups.zone);

    if (!parts || offset === undefined)
        return null;

    const time = toEpochMs(parts, offset);

    if (time === null)
        return null;

    // Not before 1995 (older than RSS itself) and at most a day ahead (publishers' clocks and time zones drift).
    const isRealisticPublishTime = time >= EARLIEST_FEED_TIME && time <= now + FUTURE_SLACK_MS;

    if (!isRealisticPublishTime)
        return null;

    return new Date(time).toISOString();
}

/**
 * The matched pieces of a date as numbers.
 *
 * @param groups - The named groups the ISO or RFC 822 pattern matched.
 * @returns The parts, or undefined when the year, day or a real month is missing (e.g. "Octopus").
 */
function toDateParts(groups: Record<string, string | undefined>): DateParts | undefined {
    const month = groups.month && toMonth(groups.month);

    if (!groups.year || !groups.day || !month)
        return undefined;

    return {
        year: toFullYear(groups.year),
        month,
        day: Number(groups.day),
        hour: Number(groups.hour ?? 0),
        minute: Number(groups.minute ?? 0),
        // A leap second is the one before it here: a JavaScript date has no 60.
        second: groups.second === '60' ? 59 : Number(groups.second ?? 0),
        // The first three digits of the fractional second: "5" → 500, "123456" → 123, none → 0.
        millisecond: Number((groups.fraction ?? '').padEnd(3, '0').slice(0, 3)),
    };
}

/**
 * The month's number from digits or an English name.
 *
 * @param value - "10", "Oct", "Sept." or "October".
 * @returns 1–12, or undefined when it isn't a month (a name needs 3+ letters of a real month, so "Octopus" fails).
 */
function toMonth(value: string): number | undefined {
    if (/^\d+$/.test(value))
        return Number(value);

    const name = value.toLowerCase().replace(/\.$/, '');

    if (name.length < 3)
        return undefined;

    const index = MONTHS.findIndex((month) => month.startsWith(name));

    return index >= 0 ? index + 1 : undefined;
}

/**
 * Expands a two-digit year the usual way; four-digit years pass through.
 *
 * @param value - The year as written.
 * @returns The full year: "24" → 2024, "99" → 1999.
 */
function toFullYear(value: string): number {
    const year = Number(value);

    if (year >= 100)
        return year;

    return year < TWO_DIGIT_YEAR_PIVOT ? 2000 + year : 1900 + year;
}

/**
 * A time zone's offset from UTC.
 *
 * @param zone - A zone name or numeric offset; none means UTC.
 * @returns The offset in minutes ("GMT" → 0, "PDT" → -420, "+05:30" → 330), or undefined for an ambiguous name ("IST")
 * or an impossible offset ("+2500").
 */
function toOffsetMinutes(zone: string | undefined): number | undefined {
    if (!zone)
        return 0;

    const namedHours = ZONE_OFFSET_HOURS[zone.toUpperCase()];

    if (namedHours !== undefined)
        return namedHours * 60;

    const numeric = zone.match(NUMERIC_OFFSET)?.groups;

    if (!numeric)
        return undefined;

    const hours = Number(numeric.hours);
    const extraMinutes = Number(numeric.minutes ?? 0);

    if (hours > MAX_OFFSET_HOURS || extraMinutes > 59)
        return undefined;

    const minutes = hours * 60 + extraMinutes;

    return numeric.sign === '-' ? -minutes : minutes;
}

/**
 * Converts date parts in a time zone to a UTC timestamp.
 *
 * @param parts - The date and time as written.
 * @param offsetMinutes - The zone's offset from UTC.
 * @returns Milliseconds since 1970, or null for a date that can't exist, like Feb 31 or 25:00.
 */
function toEpochMs(parts: DateParts, offsetMinutes: number): number | null {
    const utc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.millisecond);
    const date = new Date(utc);

    // Date.UTC silently turns impossible dates like Feb 31 into Mar 2, so check every part is unchanged.
    const isRealDate =
        date.getUTCFullYear() === parts.year &&
        date.getUTCMonth() === parts.month - 1 &&
        date.getUTCDate() === parts.day &&
        date.getUTCHours() === parts.hour &&
        date.getUTCMinutes() === parts.minute &&
        date.getUTCSeconds() === parts.second;

    return isRealDate ? utc - offsetMinutes * 60_000 : null;
}

/**
 * Joins regex parts into one anchored, case-insensitive pattern, so each part of a date format can sit on its own line
 * with an example next to it.
 *
 * @param parts - The pieces, in order.
 * @returns `^…$` over all of them.
 */
function pattern(...parts: RegExp[]) {
    return new RegExp(`^${parts.map((part) => part.source).join('')}$`, 'i');
}

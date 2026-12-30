// groupByDay, rowTime and formatDate: folders and row times in the reader's own time zone, whatever zone the machine is in.

import { describe, expect, spyOn, test } from 'bun:test';
import type { ItemSummary } from '@frontpage/shared';
import { agoOf, formatDate, groupByDay, readerDayOptions, rowTime, timeOf, type DayOptions } from '../../../src/features/items/day-groups';

const edmonton: DayOptions = { timeZone: 'America/Edmonton', locale: 'en-US', weekStart: 1 };
const friday = new Date('2026-12-04T17:00:00Z'); // 10:00 local

function item(sortAt: string): ItemSummary {
    return {
        id: sortAt,
        shortId: sortAt,
        feed: { id: 'f', title: 'Feed', slug: 'f', iconUrl: null, categoryId: null, health: 'active', language: null },
        title: sortAt,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: sortAt,
        sortAt,
        firstSeenAt: sortAt,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

function keysOf(sortAts: string[], now = friday, options = edmonton) {
    return groupByDay(sortAts.map(item), now, options).map((g) => [g.key, g.items.map((i) => i.sortAt)]);
}

describe('groupByDay', () => {
    test('today, the future and yesterday (a different day in UTC)', () => {
        expect(keysOf(['2026-12-04T19:00:00Z', '2026-12-04T15:00:00Z', '2026-12-04T06:30:00Z'])).toEqual([
            ['today', ['2026-12-04T19:00:00Z', '2026-12-04T15:00:00Z']],
            ['yesterday', ['2026-12-04T06:30:00Z']],
        ]);
    });

    test('this week and last week follow the week start', () => {
        const days = ['2026-12-02T20:00:00Z', '2026-11-30T20:00:00Z', '2026-11-29T20:00:00Z'];

        expect(keysOf(days).map(([k]) => k)).toEqual(['this-week', 'last-week']);
        expect(keysOf(days)[0]?.[1]).toHaveLength(2);
        expect(keysOf(days, friday, { ...edmonton, weekStart: 7 })).toEqual([['this-week', days]]);
        expect(keysOf(['2026-11-28T20:00:00Z'], friday, { ...edmonton, weekStart: 6 })[0]?.[0]).toBe('this-week');
    });

    test('on a Monday, Sunday is Yesterday and last week shrinks to match', () => {
        const monday = new Date('2026-11-30T17:00:00Z');
        const groups = groupByDay([item('2026-11-29T20:00:00Z'), item('2026-11-26T20:00:00Z')], monday, edmonton);

        expect(groups.map((g) => g.key)).toEqual(['yesterday', 'last-week']);
        expect(groups[1]?.range).toBe('Nov 23 – 28');
    });

    test('labels and ranges', () => {
        const groups = groupByDay(
            [
                '2026-12-04T15:00:00Z',
                '2026-12-03T20:00:00Z',
                '2026-12-01T20:00:00Z',
                '2026-11-25T20:00:00Z',
                '2026-11-22T20:00:00Z',
                '2025-11-03T20:00:00Z',
            ].map(item),
            friday,
            edmonton,
        );

        expect(groups.map((g) => [g.key, g.kind, g.label, g.range])).toEqual([
            ['today', 'today', 'Today', 'Friday, Dec 4'],
            ['yesterday', 'yesterday', 'Yesterday', 'Thursday, Dec 3'],
            ['this-week', 'this-week', 'This Week', 'Nov 30 – Dec 2'],
            ['last-week', 'last-week', 'Last Week', 'Nov 23 – 29'],
            // A month's tab says the month once: no range under "November".
            ['2026-11', 'month', 'November', ''],
            ['2025-11', 'month', 'November 2025', ''],
        ]);
    });

    test('the clock change on Nov 1 keeps October and November apart', () => {
        expect(keysOf(['2026-11-01T06:30:00Z', '2026-11-01T05:30:00Z'])).toEqual([
            ['2026-11', ['2026-11-01T06:30:00Z']],
            ['2026-10', ['2026-11-01T05:30:00Z']],
        ]);
    });

    test('the same instant is Today in Auckland and Yesterday in Edmonton', () => {
        const now = new Date('2026-12-04T10:30:00Z');
        const at = '2026-12-03T23:30:00Z';

        expect(keysOf([at], now, { ...edmonton, timeZone: 'Pacific/Auckland' })[0]?.[0]).toBe('today');
        expect(keysOf([at], now)[0]?.[0]).toBe('yesterday');
    });
});

describe('rowTime', () => {
    test('one time per row, by folder', () => {
        const at = (iso: string, kind: Parameters<typeof rowTime>[1]) => rowTime(iso, kind, friday, edmonton).label;

        expect(at('2026-12-04T19:00:00Z', 'today')).toBe('Just now');
        expect(at('2026-12-04T16:55:00Z', 'today')).toBe('5 min ago');
        expect(at('2026-12-04T14:59:00Z', 'today')).toBe('2h ago');
        expect(at('2026-12-03T21:05:00Z', 'yesterday')).toBe('2:05 PM');
        expect(at('2026-12-02T21:05:00Z', 'this-week')).toBe('Wed 2:05 PM');
        expect(at('2026-11-28T20:00:00Z', 'month')).toBe('Nov 28');
        expect(at('2025-11-28T20:00:00Z', 'month')).toBe('Nov 28, 2025');
    });

    test('carries the machine time and a full date for hover', () => {
        const time = rowTime('2026-12-03T21:05:00Z', 'yesterday', friday, edmonton);

        expect(time.dateTime).toBe('2026-12-03T21:05:00Z');
        expect(time.full).toContain('December 3, 2026');
    });
});

// The reader shows a lone article with no folder heading above it, so yesterday's clock names its day.
describe('timeOf', () => {
    test("a lone article from yesterday reads 'Yesterday 2:05 PM'; today's and this week's keep the row label", () => {
        expect(timeOf('2026-12-03T21:05:00Z', friday, edmonton).label).toBe('Yesterday 2:05 PM');
        expect(timeOf('2026-12-04T14:59:00Z', friday, edmonton).label).toBe('2h ago');
        expect(timeOf('2026-12-02T21:05:00Z', friday, edmonton).label).toBe('Wed 2:05 PM');
    });
});

describe('agoOf', () => {
    test('says how long ago in words, never a clock time the full date already has', () => {
        expect(agoOf('2026-12-04T14:59:00Z', friday, edmonton)).toBe('2h ago');
        expect(agoOf('2026-12-03T21:05:00Z', friday, edmonton)).toBe('yesterday');
        // Days on the calendar, not blocks of 24 hours: Wednesday at 11 at night, and Thursday just after midnight.
        expect(agoOf('2026-12-03T06:00:00Z', new Date('2026-12-04T15:00:00Z'), edmonton)).toBe('2 days ago');
        expect(agoOf('2026-12-03T07:30:00Z', new Date('2026-12-04T20:00:00Z'), edmonton)).toBe('yesterday');
        expect(agoOf('2026-12-01T21:05:00Z', friday, edmonton)).toBe('3 days ago');
        expect(agoOf('2026-11-27T17:00:00Z', friday, edmonton)).toBe('last week');
        expect(agoOf('2026-10-04T17:00:00Z', friday, edmonton)).toBe('2 months ago');
        expect(agoOf('2025-11-04T17:00:00Z', friday, edmonton)).toBe('last year');
    });
});

describe('formatDate', () => {
    test('clock and day', () => {
        expect(formatDate('2026-11-02T21:52:00Z', 'clock', friday, edmonton)).toBe('2:52 PM');
        expect(formatDate('2026-11-02T21:52:00Z', 'day', friday, edmonton)).toBe('Nov 2');
        expect(formatDate('2025-11-02T21:52:00Z', 'day', friday, edmonton)).toBe('Nov 2, 2025');
    });
});

describe('formatDate recent', () => {
    test('the clock today, the day with the clock on any other day', () => {
        expect(formatDate('2026-12-04T17:30:00Z', 'recent', friday, edmonton)).toBe('10:30 AM');
        expect(formatDate('2026-12-02T17:30:00Z', 'recent', friday, edmonton)).toBe('Dec 2, 10:30 AM');
    });
});

describe('formatters on a long list', () => {
    // A row asks for 3 to 5 formatters; building each one anew cost ~44 ms per render at 300 rows, every minute.
    test('300 rows reuse a handful of formatters', () => {
        const hourly = Array.from({ length: 300 }, (_, index) => new Date(friday.getTime() - index * 3_600_000 * 7).toISOString());
        const items = hourly.map(item);
        const london: DayOptions = { timeZone: 'Europe/London', locale: 'en-GB', weekStart: 1 };
        const built = spyOn(Intl, 'DateTimeFormat');

        try {
            for (const options of [edmonton, london, edmonton]) {
                for (const group of groupByDay(items, friday, options))
                    group.items.forEach((entry) => rowTime(entry.sortAt, group.kind, friday, options));
            }

            // At most one per (zone, locale, fields): a few kinds of row and folder, in two zones. Not one per row.
            expect(built.mock.calls.length).toBeLessThanOrEqual(30);
        } finally {
            built.mockRestore();
        }
    });

    test("the reader's zone and locale are read once, not on every render", () => {
        expect(readerDayOptions()).toBe(readerDayOptions());
    });
});

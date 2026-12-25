// librarySummary: the counts Settings shows for the library, on the home's tile and the Subscriptions header.

import { describe, expect, test } from 'bun:test';
import { librarySummary } from '../../../../../src/app/(app)/settings/_lib/library-summary';
import { subscription } from '../../../../helpers/reader';

const healthy = subscription('s-1', 'f-1', 'One', null);

describe('librarySummary', () => {
    test('an empty library counts nothing', () => {
        expect(librarySummary([], [])).toEqual({ feeds: 0, categories: 0, attention: { count: 0, needsReader: false } });
    });

    test('counts feeds and categories', () => {
        expect(librarySummary([healthy, subscription('s-2', 'f-2', 'Two', 'c-1')], [{ id: 'c-1' }])).toEqual({ feeds: 2, categories: 1, attention: { count: 0, needsReader: false } });
    });

    test('failing and stopped feeds need attention; quiet ones do not', () => {
        const feeds = [{ ...healthy, health: 'error' as const }, { ...healthy, id: 's-3', health: 'dead' as const }, { ...healthy, id: 's-4', health: 'stale' as const }];

        expect(librarySummary(feeds, []).attention).toEqual({ count: 2, needsReader: true });
    });
});

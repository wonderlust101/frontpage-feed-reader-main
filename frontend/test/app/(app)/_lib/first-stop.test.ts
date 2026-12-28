// Where a reader's front page leads: to the welcome while they follow nothing and haven't seen it, and nowhere else when the
// server can't tell.

import { describe, expect, test } from 'bun:test';
import type { Hint, PreferencesResponse, SubscriptionListResponse } from '@frontpage/shared';
import { firstStop } from '../../../../src/app/(app)/_lib/first-stop';
import { SUBSCRIPTION_LIST } from '../../../helpers/reader';

const NO_FEEDS: SubscriptionListResponse = { subscriptions: [] };

function having(...seen: Hint[]): PreferencesResponse {
    return { preferences: { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen } };
}

// Their subscriptions, read only when the answer depends on them.
const readNone = async () => NO_FEEDS;
const neverRead = () => Promise.reject(new Error('read for nothing'));

describe('firstStop', () => {
    test('is the welcome for a reader without feeds who hasn\'t seen it, whatever else they have seen', async () => {
        expect(await firstStop(having(), readNone)).toBe('/welcome');
        expect(await firstStop(having('tip-discover'), readNone)).toBe('/welcome');
    });

    test('is the front page once the welcome was seen, without reading their feeds', async () => {
        expect(await firstStop(having('welcome'), neverRead)).toBe('/all');
    });

    test('is the front page with any feed, or when their feeds can\'t be read', async () => {
        expect(await firstStop(having(), async () => SUBSCRIPTION_LIST)).toBe('/all');
        expect(await firstStop(having(), async () => null)).toBe('/all');
    });

    test('is the front page when what was seen is unknown: no answer, or an older API that doesn\'t say', async () => {
        expect(await firstStop(null, neverRead)).toBe('/all');
        expect(await firstStop({ preferences: { layout: 'list', uncategorizedLayout: null } } as PreferencesResponse, neverRead)).toBe('/all');
    });
});

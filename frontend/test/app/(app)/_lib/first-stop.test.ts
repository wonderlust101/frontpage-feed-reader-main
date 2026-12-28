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

describe('firstStop', () => {
    test('is the welcome for a reader without feeds who hasn\'t seen it, whatever else they have seen', () => {
        expect(firstStop(having(), NO_FEEDS)).toBe('/welcome');
        expect(firstStop(having('tip-discover'), NO_FEEDS)).toBe('/welcome');
    });

    test('is the front page once the welcome was seen, or with any feed', () => {
        expect(firstStop(having('welcome'), NO_FEEDS)).toBe('/all');
        expect(firstStop(having(), SUBSCRIPTION_LIST)).toBe('/all');
    });

    test('is the front page while an answer is missing, or comes from an older API that doesn\'t say', () => {
        expect(firstStop(null, NO_FEEDS)).toBe('/all');
        expect(firstStop(having(), null)).toBe('/all');
        expect(firstStop({ preferences: { layout: 'list', uncategorizedLayout: null } } as PreferencesResponse, NO_FEEDS)).toBe('/all');
    });
});

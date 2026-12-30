// subscriptionErrorMessage: one line of copy for every way a request about the reader's feeds can fail.

import { describe, expect, test } from 'bun:test';
import { subscriptionErrorMessage } from '../../../src/features/subscriptions/subscription-errors';

describe('subscriptionErrorMessage', () => {
    test('blames the connection only when offline, names known codes, and falls back for the rest', () => {
        expect(subscriptionErrorMessage({ status: 0, retryable: true, offline: true })).toContain('You’re offline');
        expect(subscriptionErrorMessage({ status: 0, retryable: true })).toContain('isn’t answering');
        expect(subscriptionErrorMessage({ status: 409, code: 'subscription_limit_reached', retryable: false })).toBe('2000 feeds is the limit. Unsubscribe from one to make room.');
        expect(subscriptionErrorMessage({ status: 409, code: 'category_limit_reached', retryable: false })).toBe('100 categories is the limit. Delete one to make room.');
        expect(subscriptionErrorMessage({ status: 500, retryable: true })).toContain('hiccup on our side');

        for (const code of ['not_found', 'subscription_not_found'] as const)
            expect(subscriptionErrorMessage({ status: 404, code, retryable: false })).toBe('Looks like a feed was removed in another tab.');
    });
});

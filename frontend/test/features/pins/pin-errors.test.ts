// pinErrorMessage: one line of copy for every way a pin request can fail.

import { describe, expect, test } from 'bun:test';
import { pinErrorMessage } from '../../../src/features/pins/pin-errors';

describe('pinErrorMessage', () => {
    test('explains the limit and a pin deleted elsewhere', () => {
        expect(pinErrorMessage({ status: 409, code: 'pin_limit_reached', retryable: false })).toContain('full at 50');
        expect(pinErrorMessage({ status: 404, code: 'category_not_found', retryable: false })).toContain('category was deleted');
        expect(pinErrorMessage({ status: 404, code: 'subscription_not_found', retryable: false })).toContain('feed was removed');
        expect(pinErrorMessage({ status: 0, retryable: true, offline: true })).toContain('You’re offline');
    });
});

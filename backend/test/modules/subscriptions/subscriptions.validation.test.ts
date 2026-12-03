// The subscription id in a URL: any case is accepted and lowercased, and one that can't be a UUID is a 404. The request
// bodies' rules are tested with their schemas in packages/shared/test/requests.test.ts.

import { describe, expect, test } from 'bun:test';
import { parseSubscriptionId } from '../../../src/modules/subscriptions/subscriptions.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

describe('parseSubscriptionId', () => {
    test('accepts a UUID in any case and lowercases it', () => {
        expect(parseSubscriptionId(SAMPLE_UUID)).toBe(SAMPLE_UUID);
        expect(parseSubscriptionId(SAMPLE_UUID.toUpperCase())).toBe(SAMPLE_UUID);
    });

    test.each(['not-a-uuid', '', `${SAMPLE_UUID}x`, '123'])('%p → 404 subscription_not_found, like an id that is not yours', (value) => {
        expect(httpErrorThrownBy(() => parseSubscriptionId(value))).toMatchObject({ status: 404, code: 'subscription_not_found', message: 'Subscription not found' });
    });
});

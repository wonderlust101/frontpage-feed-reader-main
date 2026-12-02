// The category id in a URL: any case is accepted and lowercased, and one that can't be a UUID is a 404. The request
// bodies' rules are tested with their schemas in packages/shared/test/requests.test.ts.

import { describe, expect, test } from 'bun:test';
import { parseCategoryId } from '../../../src/modules/categories/categories.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

describe('parseCategoryId', () => {
    test('accepts a UUID in any case and lowercases it', () => {
        expect(parseCategoryId(SAMPLE_UUID.toUpperCase())).toBe(SAMPLE_UUID);
    });

    test.each(['not-a-uuid', '', 'order'])('%p → 404 category_not_found, like an id that is not yours', (value) => {
        expect(httpErrorThrownBy(() => parseCategoryId(value))).toMatchObject({ status: 404, code: 'category_not_found' });
    });
});

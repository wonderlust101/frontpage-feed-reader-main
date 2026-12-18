// The guest pages ask search engines not to index or follow them.

import { describe, expect, test } from 'bun:test';
import { metadata } from '../../../src/app/guest/layout';

describe('guest layout', () => {
    test('is noindex, nofollow', () => {
        expect(metadata.robots).toEqual({ index: false, follow: false });
    });
});

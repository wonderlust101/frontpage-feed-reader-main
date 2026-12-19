// Neither the reader's nor the guest's pages are for search engines: noindex, nofollow.

import { describe, expect, mock, test } from 'bun:test';

mock.module('server-only', () => ({}));

const { metadata } = await import('../../../src/app/(app)/layout');

describe('app layout', () => {
    test('is noindex, nofollow', () => {
        expect(metadata.robots).toEqual({ index: false, follow: false });
    });
});

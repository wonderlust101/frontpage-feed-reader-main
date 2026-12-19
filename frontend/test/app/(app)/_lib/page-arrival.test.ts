// arrivalOf: an article slides in, a list after an article slides back, other lists rise, the first page holds still.

import { describe, expect, test } from 'bun:test';
import { arrivalOf } from '../../../../src/app/(app)/_lib/page-arrival';

describe('arrivalOf', () => {
    test('the first page of a visit, and the same page again, hold still', () => {
        expect(arrivalOf(null, '/feed')).toBe('none');
        expect(arrivalOf('/c/design', '/c/design')).toBe('none');
    });

    test('opening an article, from a list or the one before it, comes from the right', () => {
        expect(arrivalOf('/c/design', '/c/design/a/item-1')).toBe('forward');
        expect(arrivalOf('/feed/a/item-1', '/feed/a/item-2')).toBe('forward');
    });

    test('a list after an article comes back from the left', () => {
        expect(arrivalOf('/f/feed-1/a/item-1', '/f/feed-1')).toBe('back');
        expect(arrivalOf('/feed/a/item-1', '/settings/subscriptions')).toBe('back');
    });

    test('one list after another fades and rises', () => {
        expect(arrivalOf('/feed', '/c/design')).toBe('rise');
        expect(arrivalOf('/c/design', '/settings')).toBe('rise');
    });
});

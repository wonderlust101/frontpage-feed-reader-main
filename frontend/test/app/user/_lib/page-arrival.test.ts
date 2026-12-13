// arrivalOf: an article slides in, a list after an article slides back, other lists rise, the first page holds still.

import { describe, expect, test } from 'bun:test';
import { arrivalOf } from '../../../../src/app/user/_lib/page-arrival';

describe('arrivalOf', () => {
    test('the first page of a visit, and the same page again, hold still', () => {
        expect(arrivalOf(null, '/user')).toBe('none');
        expect(arrivalOf('/user/c/design', '/user/c/design')).toBe('none');
    });

    test('opening an article, from a list or the one before it, comes from the right', () => {
        expect(arrivalOf('/user/c/design', '/user/c/design/a/item-1')).toBe('forward');
        expect(arrivalOf('/user/a/item-1', '/user/a/item-2')).toBe('forward');
    });

    test('a list after an article comes back from the left', () => {
        expect(arrivalOf('/user/f/feed-1/a/item-1', '/user/f/feed-1')).toBe('back');
        expect(arrivalOf('/user/a/item-1', '/user/settings/subscriptions')).toBe('back');
    });

    test('one list after another fades and rises', () => {
        expect(arrivalOf('/user', '/user/c/design')).toBe('rise');
        expect(arrivalOf('/user/c/design', '/user/settings')).toBe('rise');
    });
});

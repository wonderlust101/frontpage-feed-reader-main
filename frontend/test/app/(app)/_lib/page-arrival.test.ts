// arrivalOf: an article slides in, a list after an article slides back, other lists rise, the first page holds still.

import { describe, expect, test } from 'bun:test';
import { arrivalOf } from '../../../../src/app/(app)/_lib/page-arrival';

describe('arrivalOf', () => {
    test('the first page of a visit, and the same page again, hold still', () => {
        expect(arrivalOf(null, '/all')).toBe('none');
        expect(arrivalOf('/category/design', '/category/design')).toBe('none');
    });

    test('opening an article, from a list or the one before it, comes from the right', () => {
        expect(arrivalOf('/category/design', '/category/design/item-1')).toBe('forward');
        expect(arrivalOf('/all/item-1', '/all/item-2')).toBe('forward');
        expect(arrivalOf('/discover', '/discover/nasa/item-1')).toBe('forward');
    });

    test('a list after an article comes back from the left', () => {
        expect(arrivalOf('/feed/feed-1/item-1', '/feed/feed-1')).toBe('back');
        expect(arrivalOf('/all/item-1', '/settings/subscriptions')).toBe('back');
        expect(arrivalOf('/discover/nasa/item-1', '/discover')).toBe('back');
    });

    test('the welcome holds still, as it has a first look of its own; what follows it rises', () => {
        expect(arrivalOf('/all', '/welcome')).toBe('none');
        expect(arrivalOf('/welcome', '/all')).toBe('rise');
    });

    test('one list after another fades and rises', () => {
        expect(arrivalOf('/all', '/category/design')).toBe('rise');
        expect(arrivalOf('/category/design', '/feed/css-tricks')).toBe('rise');
        expect(arrivalOf('/category/design', '/settings')).toBe('rise');
    });
});

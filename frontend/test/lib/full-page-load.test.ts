// A dead session ends on /signed-out, which brings the visitor back to the page they were on.

import { withDom } from '../helpers/dom';
import { beforeEach, describe, expect, test } from 'bun:test';
import { fullLoads, trackNavigations } from '../helpers/navigation';

const { endSession } = await import('../../src/lib/full-page-load');

withDom();

beforeEach(() => {
    trackNavigations();
});

describe('endSession', () => {
    test('loads /signed-out with this page, path and search, as next', () => {
        window.history.pushState({}, '', '/category/design?filter=unread');

        endSession();

        expect(fullLoads).toEqual(['/signed-out?next=%2Fcategory%2Fdesign%3Ffilter%3Dunread']);
    });
});

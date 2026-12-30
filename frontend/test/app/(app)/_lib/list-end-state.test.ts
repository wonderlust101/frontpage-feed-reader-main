// listEndState: which end the list shows (Load more with its count, loading, failed, or the end).

import { describe, expect, test } from 'bun:test';
import { listEndState } from '../../../../src/app/(app)/_lib/list-end-state';

const IDLE = { hasNextPage: true, isFetchingNextPage: false, isFetchNextPageError: false };

describe('listEndState', () => {
    test('offers a full page when many are left', () => {
        expect(listEndState(IDLE, 30, 214)).toEqual({ kind: 'more', next: 30 });
    });

    test('offers only what is left near the end', () => {
        expect(listEndState(IDLE, 210, 214)).toEqual({ kind: 'more', next: 4 });
    });

    test('offers a full page when the total is unknown', () => {
        expect(listEndState(IDLE, 30, null)).toEqual({ kind: 'more', next: 30 });
    });

    test('offers a full page when more is shown than the total says: articles arrived since it was read', () => {
        expect(listEndState(IDLE, 60, 40)).toEqual({ kind: 'more', next: 30 });
    });

    test('is loading while the next page loads', () => {
        expect(listEndState({ ...IDLE, isFetchingNextPage: true, isFetchNextPageError: true }, 30, 214)).toEqual({ kind: 'loading' });
    });

    test('is failed when the next page failed', () => {
        expect(listEndState({ ...IDLE, isFetchNextPageError: true }, 30, 214)).toEqual({ kind: 'failed' });
    });

    test('is the end with no next page', () => {
        expect(listEndState({ ...IDLE, hasNextPage: false }, 214, 214)).toEqual({ kind: 'end' });
    });
});

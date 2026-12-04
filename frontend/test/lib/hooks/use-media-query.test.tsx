// useMediaQuery: whether a query matches now, a redraw when that changes, and one list per query however many ask.

import { withDom } from '../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useMediaQuery } from '../../../src/lib/hooks/use-media-query';

// happy-dom updates `.matches` on a resize but sends no change event, so each list is a stand-in the test controls.
class StandInList extends EventTarget {
    matches = false;
}

withDom();

const original = globalThis.matchMedia;
let asked: string[] = [];
let lists: Map<string, StandInList>;

beforeEach(() => {
    asked = [];
    lists = new Map();
    globalThis.matchMedia = ((query: string) => {
        asked.push(query);

        const list = new StandInList();

        lists.set(query, list);

        return list as unknown as MediaQueryList;
    }) as typeof matchMedia;
});

afterEach(() => {
    globalThis.matchMedia = original;
});

// The hook keeps one list per query for the page's life, so each test asks its own query.
describe('useMediaQuery', () => {
    test('answers whether the query matches now, and again when it changes', () => {
        const { result } = renderHook(() => useMediaQuery('(min-width: 1px)', false));

        expect(result.current).toBe(false);

        act(() => {
            const list = lists.get('(min-width: 1px)');

            if (list) {
                list.matches = true;
                list.dispatchEvent(new Event('change'));
            }
        });

        expect(result.current).toBe(true);
    });

    test('asks the browser once per query, however many rows read it', () => {
        renderHook(() => [useMediaQuery('(pointer: fine)', false), useMediaQuery('(pointer: fine)', false)]);
        renderHook(() => useMediaQuery('(pointer: fine)', false));

        expect(asked).toEqual(['(pointer: fine)']);
    });
});

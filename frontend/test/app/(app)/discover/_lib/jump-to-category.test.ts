// A jump: the category comes to the middle, or to the top when it is too tall, is marked with its row, and has the focus on
// its name.

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { jumpToCategory } from '../../../../../src/app/(app)/discover/_lib/jump-to-category';
import { createDiscoverStore } from '../../../../../src/features/discover/discover-store';
import { restoreGlobals, setGlobal } from '../../../../helpers/globals';

let scrolls: [string, ScrollIntoViewOptions][];

beforeEach(() => {
    scrolls = [];
    setGlobal('scrollY', 500);
    document.body.innerHTML = ['science', 'design', 'travel'].map((id) => `<section class="discover-panel" id="${id}"><h3 tabindex="-1">${id}</h3></section>`).join('');
    place('science', 100, 400);
    place('design', 600, 300);
    place('travel', 600, 300);
});

afterEach(() => {
    document.body.replaceChildren();
    restoreGlobals();
});

function place(id: string, top: number, height: number) {
    const panel = document.getElementById(id)!;

    panel.getBoundingClientRect = () => ({ top, height }) as DOMRect;
    panel.scrollIntoView = (options) => void scrolls.push([id, options as ScrollIntoViewOptions]);
}

describe('jumpToCategory', () => {
    test('brings it to the middle at once and holds it, with its row', () => {
        const store = createDiscoverStore();

        jumpToCategory(store, 'travel');

        expect(scrolls).toEqual([['travel', { block: 'center', behavior: 'instant' }]]);
        expect(store.getState().current).toEqual(['travel', 'design']);
        expect(store.getState().heldAt).toBe(500);
        expect(document.activeElement?.textContent).toBe('travel');
    });

    test('one taller than the screen starts at its top', () => {
        place('science', 100, window.innerHeight + 10);
        jumpToCategory(createDiscoverStore(), 'science');

        expect(scrolls).toEqual([['science', { block: 'start', behavior: 'instant' }]]);
    });

    test('does nothing for a category that is not on the page', () => {
        const store = createDiscoverStore();

        jumpToCategory(store, 'knitting');

        expect([scrolls.length, store.getState().current.length]).toEqual([0, 0]);
    });
});

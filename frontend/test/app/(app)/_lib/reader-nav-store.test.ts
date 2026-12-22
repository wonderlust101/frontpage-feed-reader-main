// The reader's place across steps: the row a layout change keeps in place is the first one on the list on screen that is
// clear of the shell header and its day's sticky heading, with the row that had focus; it is handed over once, that frame.

import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { createReaderNavStore } from '../../../../src/app/(app)/_lib/reader-nav-store';

// Where each element sits in the window, by its id; anything else is an empty box, as a hidden one is.
const tops = new Map<string, { top: number; height: number }>();
let rects: Mock<Element['getBoundingClientRect']>;

beforeEach(() => {
    // A list scrolled down, as it is when a row sits under the sticky heading.
    Object.defineProperty(window, 'scrollY', { value: 400, configurable: true });
    rects = spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const { top, height } = tops.get(this.id) ?? { top: 0, height: 0 };

        return { top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) };
    });
});

afterEach(() => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    rects.mockRestore();
    document.body.innerHTML = '';
    tops.clear();
});

function row(id: string) {
    return `<li><article id="${id}"><h3><a href="/category/design/${id}">Article ${id}</a></h3></article></li>`;
}

// A list as ArticleList draws it: days, each a sticky heading over its rows.
function list(days: { heading: string; rows: string[] }[]) {
    return `<div data-layout="list">${days.map((day) => `<section><h2 id="${day.heading}">Day</h2><ul>${day.rows.map(row).join('')}</ul></section>`).join('')}</div>`;
}

function place(entries: Record<string, [top: number, height: number]>) {
    for (const [id, [top, height]] of Object.entries(entries))
        tops.set(id, { top, height });
}

describe('reader nav store: the layout anchor', () => {
    test('captures the first row clear of its day\'s sticky heading, by its article id and top', () => {
        const store = createReaderNavStore();

        document.body.innerHTML = list([{ heading: 'today', rows: ['a1', 'a2', 'a3'] }]);
        // The heading is stuck under the shell header (64px), so a1 is partly under it.
        place({ today: [64, 56], a1: [70, 100], a2: [170, 100], a3: [270, 100] });
        store.getState().captureLayoutAnchor();

        expect(store.getState().layoutAnchor).toEqual({ shortId: 'a2', top: 170, focusedId: null, atTop: false });
    });

    test('a day scrolled past gives way to the next day\'s first row below its own heading', () => {
        const store = createReaderNavStore();

        document.body.innerHTML = list([
            { heading: 'today', rows: ['a1'] },
            { heading: 'yesterday', rows: ['b1', 'b2'] },
        ]);
        // Today's heading is pushed up by its day's end; yesterday's sits in the flow below it.
        place({ today: [20, 56], a1: [-40, 100], yesterday: [80, 56], b1: [136, 100], b2: [236, 100] });
        store.getState().captureLayoutAnchor();

        expect(store.getState().layoutAnchor).toEqual({ shortId: 'b1', top: 136, focusedId: null, atTop: false });
    });

    test('takeLayoutAnchor hands the anchor over once', () => {
        const store = createReaderNavStore();

        document.body.innerHTML = list([{ heading: 'today', rows: ['a1'] }]);
        place({ today: [64, 56], a1: [120, 100] });
        store.getState().captureLayoutAnchor();

        expect(store.getState().takeLayoutAnchor()).toEqual({ shortId: 'a1', top: 120, focusedId: null, atTop: false });
        expect(store.getState().takeLayoutAnchor()).toBeNull();
    });

    test('on an article page there is no anchor: the reader\'s own article is no row, and a list Next keeps hidden is empty', () => {
        const store = createReaderNavStore();

        // The list left behind, hidden (every box empty), and the reader's article on screen.
        document.body.innerHTML = `${list([{ heading: 'today', rows: ['a1', 'a2'] }])}<main><article id="reader"><h3><a href="/category/design/a9">Next</a></h3></article></main>`;
        place({ reader: [200, 900] });
        store.getState().captureLayoutAnchor();

        expect(store.getState().layoutAnchor).toBeNull();
    });

    test('the row with focus comes along, so its title can take focus back once the row is drawn again', () => {
        const store = createReaderNavStore();

        document.body.innerHTML = list([{ heading: 'today', rows: ['a1', 'a2', 'a3'] }]);
        place({ today: [64, 56], a1: [70, 100], a2: [170, 100], a3: [270, 100] });
        document.querySelector<HTMLElement>('#a3 a')?.focus();
        store.getState().captureLayoutAnchor();

        expect(store.getState().layoutAnchor).toEqual({ shortId: 'a2', top: 170, focusedId: 'a3', atTop: false });
    });

    test('an anchor no redraw takes is gone a frame later, so a later change (another tab\'s) never moves to it', async () => {
        const store = createReaderNavStore();

        document.body.innerHTML = list([{ heading: 'today', rows: ['a1'] }]);
        place({ today: [64, 56], a1: [120, 100] });
        store.getState().captureLayoutAnchor();

        expect(store.getState().layoutAnchor).not.toBeNull();
        await new Promise(requestAnimationFrame);
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(store.getState().layoutAnchor).toBeNull();
    });

    test('a list still at its top says so, so the list stays at the top rather than keep a row in place', () => {
        const store = createReaderNavStore();

        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
        document.body.innerHTML = list([{ heading: 'today', rows: ['a1', 'a2'] }]);
        place({ today: [300, 56], a1: [360, 100], a2: [460, 100] });
        store.getState().captureLayoutAnchor();

        expect(store.getState().layoutAnchor).toEqual({ shortId: 'a1', top: 360, focusedId: null, atTop: true });
    });
});

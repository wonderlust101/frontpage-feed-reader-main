// The sample deck: named buttons move between the views (wrapping around), the live line says what the front sheet
// shows, the sheets are a picture nobody can reach, and a swipe on the narrow row picks the sheet it lands on.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, resetIntersections } from '../../../helpers/intersection-observer';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { SampleDeck } from '../../../../src/app/(marketing)/_components/sample-deck';
import { SAMPLE_VIEWS, viewSummary } from '../../../../src/app/(marketing)/_data/sample-front-page';

withDom();

// The row's size watcher; resize() runs it as if the row had changed size.
let resize = () => {};

beforeEach(() => {
    setGlobal('IntersectionObserver', FakeIntersectionObserver);
    setGlobal('ResizeObserver', class {
        constructor(callback: () => void) {
            resize = callback;
        }

        observe() {}
        disconnect() {}
    });
});

afterEach(() => {
    delete document.documentElement.dataset.motion;
    restoreGlobals();
    resetIntersections();
});

const VIEWS = SAMPLE_VIEWS.map((view) => ({ key: view.key, name: view.name, field: view.field, icon: null, summary: viewSummary(view) }));

// The row's observer reports one sheet showing that much of itself.
function report(sheetIndex: number, intersectionRatio: number) {
    const observer = FakeIntersectionObserver.made[0]!;
    const entry = { target: observer.targets[sheetIndex], intersectionRatio, isIntersecting: intersectionRatio > 0 } as unknown as IntersectionObserverEntry;

    act(() => observer.callback([entry], observer as unknown as IntersectionObserver));
}

function renderDeck() {
    const { container } = render(<SampleDeck views={VIEWS} sheets={VIEWS.map((view) => <a key={view.key} href="/guest">{view.name} sheet</a>)} />);

    return {
        deck: container.querySelector<HTMLElement>('.landing-deck')!,
        row: container.querySelector<HTMLElement>('.landing-deck-row')!,
        live: container.querySelector('[aria-live="polite"]')!,
    };
}

describe('SampleDeck', () => {
    test('starts on All Items, saying what it shows, with buttons named for the views either side', () => {
        const { deck, live } = renderDeck();

        expect(deck.dataset.view).toBe('all');
        expect(live.textContent).toBe('All Items: 7 unread, from Sunday Skillet, Half Time, Nearby Ledger and Tap-In and Tea.');
        expect(screen.getByRole('button', { name: 'Previous: Football' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Next: Cooking' })).toBeTruthy();
    });

    test('Next brings Cooking up, says what it shows, and renames the buttons', () => {
        const { deck, live } = renderDeck();

        fireEvent.click(screen.getByRole('button', { name: 'Next: Cooking' }));

        expect(deck.dataset.view).toBe('cooking');
        expect(live.textContent).toBe('Cooking: 2 unread, from Sunday Skillet.');
        expect(screen.getByRole('button', { name: 'Previous: All Items' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Next: Football' })).toBeTruthy();
    });

    test('a tab brings its own view up, and says it is the one shown', () => {
        const { deck, live } = renderDeck();
        const pressed = () => screen.getAllByRole('button', { pressed: true }).map((tab) => tab.textContent);

        expect(pressed()).toEqual(['All Items']);

        fireEvent.click(screen.getByRole('button', { name: 'Football' }));

        expect(deck.dataset.view).toBe('football');
        expect(live.textContent).toBe('Football: 2 unread, from Half Time and Tap-In and Tea.');
        expect(pressed()).toEqual(['Football']);
    });

    test('Previous from the first view wraps around to Football', () => {
        const { deck, live } = renderDeck();

        fireEvent.click(screen.getByRole('button', { name: 'Previous: Football' }));

        expect(deck.dataset.view).toBe('football');
        expect(live.textContent).toBe('Football: 2 unread, from Half Time and Tap-In and Tea.');
    });

    test('puts the current sheet in front and the others behind it', () => {
        const { deck } = renderDeck();

        fireEvent.click(screen.getByRole('button', { name: 'Next: Cooking' }));

        const places = [...deck.querySelectorAll('li')].map((sheet) => sheet.dataset.place);

        expect(places).toEqual(['2', '0', '1']);
    });

    test('a click anywhere on the sheets flips to the next one, and round again', () => {
        const { deck, row } = renderDeck();
        const views = [1, 2, 3].map(() => {
            fireEvent.click(row);

            return deck.dataset.view;
        });

        expect(views).toEqual(['cooking', 'football', 'all']);
    });

    test('the sheets are hidden from assistive tech and inert, and the row is never a Tab stop', () => {
        const { row } = renderDeck();
        const sheets = row.querySelector('ul')!;

        expect(sheets.getAttribute('aria-hidden')).toBe('true');
        expect(sheets.inert).toBe(true);
        expect(row.tabIndex).toBe(-1);
    });

    test('a swipe that lands on a sheet in the narrow row brings that view up', () => {
        const { deck, row, live } = renderDeck();

        Object.defineProperty(row, 'scrollWidth', { value: 1000 });
        Object.defineProperty(row, 'clientWidth', { value: 375 });

        report(1, 0.9);

        expect(FakeIntersectionObserver.made[0]?.options?.root === row).toBe(true);
        expect(deck.dataset.view).toBe('cooking');
        expect(live.textContent).toBe('Cooking: 2 unread, from Sunday Skillet.');
    });

    test('a sheet barely in view in the narrow row changes nothing', () => {
        const { deck, row, live } = renderDeck();

        Object.defineProperty(row, 'scrollWidth', { value: 1000 });
        Object.defineProperty(row, 'clientWidth', { value: 375 });

        report(1, 0.2);

        expect(deck.dataset.view).toBe('all');
        expect(live.textContent).toBe('All Items: 7 unread, from Sunday Skillet, Half Time, Nearby Ledger and Tap-In and Tea.');
    });

    test('wide, where the sheets are stacked and the row does not scroll, the observer changes nothing', () => {
        const { deck } = renderDeck();

        report(2, 1);

        expect(deck.dataset.view).toBe('all');
    });

    test("on the narrow row, a button scrolls the row alone to the sheet, less the row's scroll padding", () => {
        const { row } = renderDeck();

        Object.defineProperty(row, 'scrollWidth', { value: 1000 });
        Object.defineProperty(row, 'clientWidth', { value: 375 });
        row.style.scrollPaddingInlineStart = '16px';
        row.getBoundingClientRect = () => ({ left: 0 }) as DOMRect;
        row.querySelectorAll('li')[1]!.getBoundingClientRect = () => ({ left: 351 }) as DOMRect;

        const scrollTo = mock();

        row.scrollTo = scrollTo as unknown as typeof row.scrollTo;
        fireEvent.click(screen.getByRole('button', { name: 'Next: Cooking' }));

        expect(scrollTo.mock.calls).toEqual([[{ left: 335, behavior: 'smooth' }]]);
    });

    test('with Motion Reduced, a step scrolls without smooth', () => {
        document.documentElement.dataset.motion = 'reduce';

        const { row } = renderDeck();

        Object.defineProperty(row, 'scrollWidth', { value: 1000 });
        Object.defineProperty(row, 'clientWidth', { value: 375 });
        row.getBoundingClientRect = () => ({ left: 0 }) as DOMRect;
        row.querySelectorAll('li')[1]!.getBoundingClientRect = () => ({ left: 351 }) as DOMRect;

        const scrollTo = mock();

        row.scrollTo = scrollTo as unknown as typeof row.scrollTo;
        fireEvent.click(screen.getByRole('button', { name: 'Next: Cooking' }));

        expect(scrollTo.mock.calls).toEqual([[{ left: 351, behavior: 'auto' }]]);
    });

    test("during a button's scroll the sheets it passes don't count, until a finger takes the row over", () => {
        const { deck, row } = renderDeck();

        Object.defineProperty(row, 'scrollWidth', { value: 1000 });
        Object.defineProperty(row, 'clientWidth', { value: 375 });
        row.querySelectorAll('li')[2]!.getBoundingClientRect = () => ({ left: 650 }) as DOMRect;
        row.scrollTo = mock() as unknown as typeof row.scrollTo;

        fireEvent.click(screen.getByRole('button', { name: 'Previous: Football' }));
        report(1, 0.9);

        expect(deck.dataset.view).toBe('football');

        fireEvent.touchStart(row);
        report(1, 0.9);

        expect(deck.dataset.view).toBe('cooking');
    });

    test('each button keeps every view name in its box, showing only the one it goes to', () => {
        renderDeck();

        const next = screen.getByRole('button', { name: 'Next: Cooking' });
        const shown = [...next.querySelectorAll('span > span')].filter((name) => !name.className.includes('invisible')).map((name) => name.textContent);

        expect(next.querySelectorAll('span > span')).toHaveLength(3);
        expect(shown).toEqual(['Cooking']);
    });

    test('when the row turns into a scroller, it is brought at once to the sheet the deck is on', () => {
        const { row } = renderDeck();

        fireEvent.click(screen.getByRole('button', { name: 'Previous: Football' }));
        Object.defineProperty(row, 'scrollWidth', { value: 1000 });
        Object.defineProperty(row, 'clientWidth', { value: 375 });
        row.style.scrollPaddingInlineStart = '16px';
        row.getBoundingClientRect = () => ({ left: 0 }) as DOMRect;
        row.querySelectorAll('li')[2]!.getBoundingClientRect = () => ({ left: 650 }) as DOMRect;

        const scrollTo = mock();

        row.scrollTo = scrollTo as unknown as typeof row.scrollTo;
        resize();

        expect(scrollTo.mock.calls).toEqual([[{ left: 634, behavior: 'auto' }]]);
    });

    test('a resize that leaves the row on its sheet scrolls nothing', () => {
        const { row } = renderDeck();
        const scrollTo = mock();

        row.scrollTo = scrollTo as unknown as typeof row.scrollTo;
        resize();

        expect(scrollTo).not.toHaveBeenCalled();
    });
});

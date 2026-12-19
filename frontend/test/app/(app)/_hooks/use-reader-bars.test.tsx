// useReaderBars: which of the reader's three places holds Aa and ⋯ (one at a time), and what holds a place shown.

import { withDom } from '../../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { FocusEvent } from 'react';
import { useReaderBars } from '../../../../src/app/(app)/_hooks/use-reader-bars';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { setMedia } from '../../../helpers/media';

withDom();

const DESKTOP = '(width >= 64rem)';

function renderBars() {
    const title = document.createElement('h1');

    document.body.append(title);

    return renderHook(() => useReaderBars({ current: title }, 'a1'));
}

function scrollTo(y: number) {
    act(() => {
        Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
        window.dispatchEvent(new Event('scroll'));
    });
}

// A blur that leaves the place for somewhere outside it.
function blurEvent(): FocusEvent<HTMLElement> {
    return { currentTarget: document.createElement('nav'), relatedTarget: null } as unknown as FocusEvent<HTMLElement>;
}

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    document.body.replaceChildren(); // the title renderBars appends would join the next test file's page
    scrollTo(0);
    setMedia(DESKTOP, false);
    resetIntersections();
    restoreGlobals();
});

describe('useReaderBars', () => {
    test('at the top the row is active', () => {
        setMedia(DESKTOP, true);

        const { result } = renderBars();

        expect(result.current.active).toBe('row');
        expect(result.current.isDockShown).toBe(false);
        expect(result.current.isTunerOpen).toBe(false);
    });

    test('on desktop the dock takes over once the title is away', () => {
        setMedia(DESKTOP, true);

        const { result } = renderBars();

        act(() => intersect(false));
        expect(result.current.active).toBe('dock');
        expect(result.current.isDockShown).toBe(true);

        act(() => intersect(true));
        expect(result.current.active).toBe('row');
    });

    test('on a phone the phone bar takes over on a scroll up', () => {
        const { result } = renderBars();

        scrollTo(400);
        expect(result.current.active).toBe('row');

        scrollTo(370);
        expect(result.current.active).toBe('phone');
        expect(result.current.phonePlace).toBe('up');
    });

    test('an open tuner holds its bar active while the title comes back', () => {
        setMedia(DESKTOP, true);

        const { result } = renderBars();

        act(() => intersect(false));
        act(() => result.current.setTunerOpen(true));
        act(() => intersect(true));
        expect(result.current.active).toBe('dock');
        expect(result.current.isDockShown).toBe(true);
        expect(result.current.isTunerOpen).toBe(true);

        act(() => result.current.setTunerOpen(false));
        expect(result.current.active).toBe('row');
    });

    test('an open tuner holds the phone bar up while reading down', () => {
        const { result } = renderBars();

        scrollTo(400);
        scrollTo(370);
        act(() => result.current.setTunerOpen(true));
        scrollTo(900);
        expect(result.current.phonePlace).toBe('up');
        expect(result.current.active).toBe('phone');
    });

    // A shown bar always takes the controls: focus left in the row (Done hands it back to the row's Aa) never leaves the
    // bar on screen with only the placeholder.
    test('the dock takes the controls as it shows, and focus in it holds it as the title comes back', () => {
        setMedia(DESKTOP, true);

        const { result } = renderBars();

        act(() => intersect(false));
        expect(result.current.active).toBe('dock');

        act(() => result.current.focusProps('dock').onFocus());
        act(() => intersect(true));
        expect(result.current.active).toBe('dock');

        act(() => result.current.focusProps('dock').onBlur(blurEvent()));
        expect(result.current.active).toBe('row');
    });
});
